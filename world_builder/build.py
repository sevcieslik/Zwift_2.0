"""SVIFT visual benchmark: GPX + georeferenced DTM -> portable 3D scene."""
import argparse
import hashlib
import json
import math
import struct
import xml.etree.ElementTree as ET
from pathlib import Path

import numpy as np
import rasterio
from rasterio.transform import Affine
from rasterio.vrt import WarpedVRT
from rasterio.enums import Resampling
from pyproj import CRS, Transformer
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_DEM = "https://dmwproductionblob.blob.core.windows.net/cogs/lidar/wales_dtm_32bit_cog.tif"


def route_section(path, crs, start, length, step=2.0):
    root = ET.parse(path).getroot()
    segs = root.findall(".//{*}trkseg")
    if len(segs) > 1:
        raise ValueError("Multiple GPX track segments: split before building; no implicit connections.")
    pts = root.findall(".//{*}trkpt") or root.findall(".//{*}rtept")
    if len(pts) < 2:
        raise ValueError("GPX requires at least two points.")
    ll = np.array([[float(p.attrib["lon"]), float(p.attrib["lat"])] for p in pts])
    if not np.isfinite(ll).all() or (abs(ll[:, 0]) > 180).any() or (abs(ll[:, 1]) > 90).any():
        raise ValueError("Invalid GPX coordinates.")
    t = Transformer.from_crs(4326, crs, always_xy=True)
    e, n = t.transform(ll[:, 0], ll[:, 1])
    xy = np.column_stack((e, n))
    if not np.isfinite(xy).all():
        raise ValueError("GPX cannot be projected.")
    # Remove consecutive GPS jitter/duplicates before measuring chainage.
    keep = [0]
    for i in range(1, len(xy)):
        if np.linalg.norm(xy[i] - xy[keep[-1]]) >= 2:
            keep.append(i)
    if len(keep) < 2:
        raise ValueError("GPX is too short.")
    xy = xy[keep]
    d = np.r_[0.0, np.cumsum(np.linalg.norm(np.diff(xy, axis=0), axis=1))]
    if start < 0 or length <= 0 or start + length > d[-1] + 1e-6:
        raise ValueError(f"Requested section exceeds route length ({d[-1]:.1f} m).")
    chainage = np.linspace(start, start + length, math.ceil(length / step) + 1)
    route = np.column_stack([np.interp(chainage, d, xy[:, k]) for k in range(2)])
    return route, chainage - start, float(d[-1])


def read_grid(source, crs, west, north, step, size, bands=(1,)):
    # Pixel centres coincide with terrain vertices, including boundary vertices.
    transform = Affine(step, 0, west - step / 2, 0, -step, north + step / 2)
    with rasterio.Env(GDAL_HTTP_TIMEOUT="45", GDAL_HTTP_MAX_RETRY="2"):
        with rasterio.open(source) as src:
            if src.crs is None:
                raise ValueError("Raster has no CRS.")
            if max(bands) > src.count:
                raise ValueError("Raster has too few bands.")
            with WarpedVRT(src, crs=crs, transform=transform, width=size, height=size,
                           dtype="float32", nodata=np.nan, resampling=Resampling.bilinear) as vrt:
                return vrt.read(list(bands), masked=True).filled(np.nan)


def sample_surface(grid, x, z, step):
    """Triangle interpolation matching the exported mesh, not bilinear."""
    gx, gz = np.asarray(x) / step, np.asarray(z) / step
    last = grid.shape[0] - 1
    if (gx < -1e-7).any() or (gz < -1e-7).any() or (gx > last + 1e-7).any() or (gz > last + 1e-7).any():
        raise ValueError("Road outside terrain bounds.")
    gx, gz = np.clip(gx, 0, last), np.clip(gz, 0, last)
    i, j = np.minimum(gx.astype(int), last - 1), np.minimum(gz.astype(int), last - 1)
    u, v = gx - i, gz - j
    a, b, c, d = grid[j, i], grid[j, i+1], grid[j+1, i], grid[j+1, i+1]
    return np.where(u + v <= 1, a + u*(b-a) + v*(c-a),
                    d + (1-u)*(c-d) + (1-v)*(b-d))


def terrain_mesh(grid, step):
    size = grid.shape[0]
    z, x = np.mgrid[:size, :size].astype(np.float32)
    p = np.stack([x*step, grid, z*step], axis=-1).reshape(-1, 3)
    uv = np.stack([x/(size-1), z/(size-1)], axis=-1).reshape(-1, 2)
    a = (np.arange(size-1)[:, None]*size + np.arange(size-1)).ravel()
    idx = np.column_stack([a, a+size, a+1, a+1, a+size, a+size+1]).ravel()
    return p, uv, idx


def road_mesh(route, grid, step, width):
    # route is local x east, z south. Use a short tangent baseline.
    delta = np.gradient(route, axis=0)
    norm = np.linalg.norm(delta, axis=1)
    if (norm < 1e-6).any():
        raise ValueError("Degenerate GPX tangent; clean the route.")
    # A left/right pair in travel direction.
    left = np.column_stack([delta[:, 1], -delta[:, 0]]) / norm[:, None] * width / 2
    sides = np.stack([route+left, route-left], axis=1).reshape(-1, 2)
    y = sample_surface(grid, sides[:, 0], sides[:, 1], step) + 0.15
    p = np.column_stack([sides[:, 0], y, sides[:, 1]])
    chain = np.r_[0, np.cumsum(np.linalg.norm(np.diff(route, axis=0), axis=1))]
    uv = np.column_stack([np.tile([0., 1.], len(route)), np.repeat(chain/8, 2)])
    a = np.arange(len(route)-1)*2
    idx = np.column_stack([a, a+1, a+2, a+1, a+3, a+2]).ravel()
    return p, uv, idx


def write_glb(path, meshes):
    """Minimal GLB 2.0, metres, Y up, X east, +Z south; glTF UV origin top-left."""
    blob = bytearray()
    views, accessors, objects, nodes, materials = [], [], [], [], []
    def accessor(values, component, kind, target):
        arr = np.asarray(values, dtype="<f4" if component == 5126 else "<u4")
        pad = (-len(blob)) % 4
        blob.extend(b"\0" * pad)
        offset = len(blob)
        raw = arr.tobytes()
        blob.extend(raw)
        view = len(views)
        views.append(dict(buffer=0, byteOffset=offset, byteLength=len(raw), target=target))
        out = dict(bufferView=view, componentType=component, count=len(arr), type=kind)
        if kind == "VEC3":
            out.update(min=arr.min(axis=0).tolist(), max=arr.max(axis=0).tolist())
        accessors.append(out)
        return len(accessors)-1
    for name, (p, uv, idx), color in meshes:
        p = np.asarray(p, dtype=np.float32)
        idx = np.asarray(idx, dtype=np.uint32)
        faces = idx.reshape(-1, 3)
        v = p[faces]
        normal = np.cross(v[:, 1]-v[:, 0], v[:, 2]-v[:, 0])
        ns = np.zeros_like(p)
        for k in range(3):
            np.add.at(ns, faces[:, k], normal)
        ns /= np.maximum(np.linalg.norm(ns, axis=1, keepdims=True), 1e-12)
        attrs = {"POSITION": accessor(p, 5126, "VEC3", 34962),
                 "NORMAL": accessor(ns, 5126, "VEC3", 34962),
                 "TEXCOORD_0": accessor(uv, 5126, "VEC2", 34962)}
        indices = accessor(idx, 5125, "SCALAR", 34963)
        materials.append(dict(name=name, pbrMetallicRoughness=dict(baseColorFactor=color,
                             metallicFactor=0, roughnessFactor=0.95)))
        objects.append(dict(name=name, primitives=[dict(attributes=attrs, indices=indices,
                            material=len(materials)-1)]))
        nodes.append(dict(name=name, mesh=len(objects)-1))
    doc = dict(asset=dict(version="2.0", generator="SVIFT World Builder 0.1"),
               scene=0, scenes=[dict(nodes=list(range(len(nodes))))], nodes=nodes,
               meshes=objects, materials=materials, buffers=[dict(byteLength=len(blob))],
               bufferViews=views, accessors=accessors)
    j = json.dumps(doc, separators=(",", ":")).encode()
    j += b" " * ((-len(j)) % 4)
    blob.extend(b"\0" * ((-len(blob)) % 4))
    with open(path, "wb") as f:
        f.write(struct.pack("<4sII", b"glTF", 2, 12+8+len(j)+8+len(blob)))
        f.write(struct.pack("<I4s", len(j), b"JSON")); f.write(j)
        f.write(struct.pack("<I4s", len(blob), b"BIN\0")); f.write(blob)


def build(args):
    crs = CRS.from_user_input(args.crs)
    if not crs.is_projected or any(abs(a.unit_conversion_factor-1) > 1e-8 for a in crs.axis_info[:2]):
        raise ValueError("Choose a projected CRS with metre units.")
    if args.spacing <= 0 or args.buffer < 10 or not 1 <= args.road_width <= 15:
        raise ValueError("Invalid spacing, buffer or road width.")
    route, distances, total = route_section(args.gpx, crs, args.start, args.length)
    size = 505
    extent = max(float(np.ptp(route[:, 0])), float(np.ptp(route[:, 1]))) + 2*args.buffer
    step = max(args.spacing, extent/(size-1))
    span = step*(size-1)
    centre = (route.max(axis=0) + route.min(axis=0))/2
    west, north = float(centre[0]-span/2), float(centre[1]+span/2)
    local = np.column_stack([route[:, 0]-west, north-route[:, 1]])
    source = args.dem or DEFAULT_DEM
    if args.synthetic:
        z, x = np.mgrid[:size, :size]*step
        h = (150 + 20*np.sin(x/320) + 12*np.cos(z/210) + 15*np.sin((x+z)/410)).astype(np.float32)
        source = "SYNTHETIC TEST ONLY"
    else:
        h = read_grid(source, crs, west, north, step, size)[0]
    if not np.isfinite(h).all():
        raise ValueError(f"DTM coverage incomplete: {(~np.isfinite(h)).sum()} missing vertices; no fabricated terrain.")
    base = float(h.min())
    heights = h-base
    terrain = terrain_mesh(heights, step)
    road = road_mesh(local, heights, step, args.road_width)
    # Write manifest last; a failed input cannot silently become a successful real-data build.
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    (out/"manifest.json").unlink(missing_ok=True)
    texture = None
    if args.orthophoto:
        rgb = read_grid(args.orthophoto, crs, west, north, step, size, (1, 2, 3))
        if not np.isfinite(rgb).all() or rgb.min() < 0 or rgb.max() > 255:
            raise ValueError("Orthophoto must provide complete coverage with 8-bit RGB values.")
        texture = "orthophoto.png"
        Image.fromarray(np.rint(rgb).astype(np.uint8).transpose(1, 2, 0)).save(out/texture)
    write_glb(out/"world.glb", [("Terrain", terrain, [0.23, 0.31, 0.15, 1]),
                               ("Road", road, [0.12, 0.12, 0.12, 1])])
    path_y = sample_surface(heights, local[:, 0], local[:, 1], step)+0.15
    # Centreline height is sampled from the terrain; road grading is a future stage.
    route_xyz = np.column_stack([local[:, 0], path_y, local[:, 1]])
    manifest = dict(schema="svift.world/0.1", data_mode="synthetic" if args.synthetic else "real_dtm",
                    source=dict(gpx=Path(args.gpx).name, gpx_sha256=hashlib.sha256(Path(args.gpx).read_bytes()).hexdigest(),
                                dem=source, orthophoto=str(args.orthophoto) if args.orthophoto else None),
                    crs=crs.to_string(), origin=dict(easting=west, northing=north, elevation=base),
                    axes="X=east,Y=up,Z=south; metres", grid=dict(size=size, spacing_m=step, extent_m=span),
                    section=dict(start_m=args.start, length_m=args.length, route_length_m=total, road_width_m=args.road_width),
                    route=dict(distance_m=distances.tolist(), xyz=route_xyz.tolist()),
                    files=dict(mesh="world.glb", orthophoto=texture),
                    qa=dict(dtm_min_m=base, dtm_max_m=float(h.max()), missing_vertices=0,
                            terrain_triangles=int(len(terrain[2])//3), road_triangles=int(len(road[2])//3)),
                    limitations=["Raw GPX horizontal alignment, not OSM-snapped.",
                                 "Road draped on DTM; no bridge, tunnel, camber or engineered road grading.",
                                 "No vegetation, land-cover or buildings yet.",
                                 "Vertical datum inherited from DTM; verify before combining datasets."])
    (out/"manifest.json").write_text(json.dumps(manifest, indent=2, allow_nan=False), encoding="utf-8")
    print(json.dumps(dict(output=str(out), mode=manifest["data_mode"], **manifest["qa"]), indent=2))
    return manifest


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--gpx", type=Path, default=ROOT/"routes/snowdonia-rally.gpx")
    p.add_argument("--out", type=Path, default=ROOT/"public/visual-lab/world")
    p.add_argument("--crs", default="EPSG:27700")
    p.add_argument("--start", type=float, default=0)
    p.add_argument("--length", type=float, default=1000)
    p.add_argument("--spacing", type=float, default=2)
    p.add_argument("--buffer", type=float, default=350)
    p.add_argument("--road-width", type=float, default=4.6)
    dem = p.add_mutually_exclusive_group()
    dem.add_argument("--dem", help="Georeferenced DTM GeoTIFF/COG; default is the Welsh DTM.")
    dem.add_argument("--synthetic", action="store_true", help="Explicit offline smoke test; never real data.")
    p.add_argument("--orthophoto", help="Optional georeferenced RGB GeoTIFF; licensed by the operator.")
    args = p.parse_args()
    try:
        build(args)
    except Exception:
        print('BUILD FAILED. An existing manifest may belong to an earlier successful build; do not benchmark it as new data.')
        raise


if __name__ == "__main__":
    main()
