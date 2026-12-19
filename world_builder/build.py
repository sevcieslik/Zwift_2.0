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
import shapely
from shapely.geometry import LineString
from rasterio.transform import Affine
from rasterio.vrt import WarpedVRT
from rasterio.enums import Resampling
from pyproj import CRS, Transformer
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_DEM = "https://dmwproductionblob.blob.core.windows.net/cogs/lidar/wales_dtm_32bit_cog.tif"


def read_route(path, crs):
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
    return xy,d

def sample_route(xy,d,start,length,step=2.0,global_stations=False):
    if start < 0 or length <= 0 or start + length > d[-1] + 1e-6:
        raise ValueError(f"Requested section exceeds route length ({d[-1]:.1f} m).")
    if global_stations:
        end=min(start+length,float(d[-1]))
        inner=np.arange(math.floor(start/step)+1,math.ceil(end/step))*step
        chainage=np.r_[start,inner[(inner>start+1e-8)&(inner<end-1e-8)],end]
    else:
        chainage = np.linspace(start, start + length, math.ceil(length / step) + 1)
    route = np.column_stack([np.interp(chainage, d, xy[:, k]) for k in range(2)])
    return route, chainage - start, float(d[-1])

def route_section(path,crs,start,length,step=2.0):
    return sample_route(*read_route(path,crs),start,length,step)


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


ROAD_CLEARANCE_M = 0.06
BUILDER_VERSION = "R04g"


def smooth_route(route, max_shift=2.0, passes=4):
    """Suppress short GPS zigzags without claiming alignment to a mapped road."""
    original = np.asarray(route, dtype=float)
    adjusted = original.copy()
    for _ in range(passes):
        adjusted[1:-1] = (adjusted[:-2] + 2*adjusted[1:-1] + adjusted[2:])/4
        delta = adjusted-original
        length = np.linalg.norm(delta, axis=1, keepdims=True)
        adjusted = original + delta*np.minimum(1., max_shift/np.maximum(length, 1e-12))
    return adjusted


def road_mesh(route, grid, step, width, mapped_lines=None):
    """Intersect a buffered centreline with each underlying TIN facet.

    Unlike a strip with sampled edge heights, each road triangle lies on exactly
    one terrain triangle, with a small vertical clearance. This is a draped
    surface, NOT surveyed or engineered road grading.
    """
    from world_builder.road_network import road_footprint,widths_for
    lines = [route] if mapped_lines is None else mapped_lines
    footprint = road_footprint(lines,width,(grid.shape[0]-1)*step if mapped_lines is not None else None)
    if footprint.is_empty or not footprint.is_valid:
        raise ValueError("Invalid road footprint.")
    x0, z0, x1, z1 = footprint.bounds
    last = grid.shape[0]-1
    if min(x0, z0) < -1e-7 or max(x1, z1) > last*step + 1e-7:
        raise ValueError("Road outside terrain bounds.")
    # Enumerate cells in each segment's expanded bounding box. The union avoids
    # a giant rectangular search area on diagonal or winding routes.
    cells = set()
    for line,w in zip(lines,widths_for(lines,width)):
        for a, b in zip(line[:-1], line[1:]):
            lo = np.maximum(0, np.floor((np.minimum(a,b)-w/2)/step).astype(int))
            hi = np.minimum(last-1, np.floor((np.maximum(a,b)+w/2)/step).astype(int))
            cells.update((x,z) for z in range(lo[1],hi[1]+1) for x in range(lo[0],hi[0]+1))
    if not cells:
        raise ValueError("No terrain cells intersect the road.")
    cell = np.array(sorted(cells), dtype=float)*step
    a = cell
    b = cell + [step,0]
    c = cell + [0,step]
    d = cell + [step,step]
    # The diagonal and vertex order match terrain_mesh.
    triangles = np.concatenate([np.stack([a,c,b],axis=1),np.stack([b,c,d],axis=1)])
    terrain_facets = shapely.polygons(triangles)
    shapely.prepare(footprint)
    hits = shapely.intersects(footprint,terrain_facets)
    intersections = shapely.intersection(footprint,terrain_facets[hits])
    def polygon_parts(geom):
        if geom.geom_type == "Polygon":
            if geom.area > 1e-10:
                yield geom
        elif geom.geom_type in ("MultiPolygon", "GeometryCollection"):
            for part in geom.geoms:
                yield from polygon_parts(part)
    pieces = [p for geom in intersections for p in polygon_parts(geom)]
    if not pieces:
        raise ValueError("Road has no intersection area with terrain.")
    # Constrained triangulation respects clipped boundaries, concavity and holes.
    result = shapely.constrained_delaunay_triangles(pieces)
    faces = np.array([np.asarray(t.exterior.coords)[:3] for g in result for t in g.geoms])
    if not faces.size:
        raise ValueError("No triangles in road mesh.")
    # Stitch shared XY nodes using the precision actually stored in GLB.
    points=faces.reshape(-1,2).astype(np.float32)
    if mapped_lines is not None:
        # Clipped mapped roads can touch domain boundary. Store the nearest
        # in-bounds float32 coordinate rather than rounding outside the TIN.
        limit=np.float32(last*step)
        if float(limit)>last*step:limit=np.nextafter(limit,np.float32(-np.inf))
        points=np.clip(points,0,limit)
    coords, indices = np.unique(points,axis=0,return_inverse=True)
    coords = coords.astype(float)
    idx = indices.reshape(-1,3)
    v = coords[idx]
    cross = ((v[:,1,0]-v[:,0,0])*(v[:,2,1]-v[:,0,1]) -
             (v[:,1,1]-v[:,0,1])*(v[:,2,0]-v[:,0,0]))
    keep = np.abs(cross)>1e-10
    clockwise_flip = cross[keep]>0
    idx = idx[keep]
    idx[clockwise_flip] = idx[clockwise_flip][:,[0,2,1]]
    if not len(idx):
        raise ValueError("Road only contains degenerate triangles.")
    # Compact to referenced vertices only.
    used, inv = np.unique(idx.ravel(),return_inverse=True)
    coords = coords[used]
    y = sample_surface(grid,coords[:,0],coords[:,1],step)+ROAD_CLEARANCE_M
    p = np.column_stack([coords[:,0],y,coords[:,1]])
    from world_builder.surface_art import network_uv
    return p, network_uv(coords,lines,width), inv.ravel()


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
    doc = dict(asset=dict(version="2.0", generator="SVIFT World Builder "+BUILDER_VERSION),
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


def synthetic_grid(x,z):
    return (150+20*np.sin(x/320)+12*np.cos(z/210)+15*np.sin((x+z)/410)).astype(np.float32)


def terrain_layout(route,spacing,buffer,fixed_step=None):
    """A fixed shared grid is used for route packs; normal Lab remains adaptive."""
    size=505
    extent=max(float(np.ptp(route[:,0])),float(np.ptp(route[:,1])))+2*buffer
    step=float(fixed_step) if fixed_step is not None else max(spacing,extent/(size-1))
    if step<=0 or (fixed_step is not None and extent+2*step>step*(size-1)):
        raise ValueError("Fixed terrain grid cannot fit section and required buffer.")
    span=step*(size-1);centre=(route.max(axis=0)+route.min(axis=0))/2
    west,north=float(centre[0]-span/2),float(centre[1]+span/2)
    if fixed_step is not None:
        west=round(west/step)*step;north=round(north/step)*step
    return size,step,span,west,north

def build(args):
    # Invalidate stale outputs before validation or remote acquisition.
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    (out/"manifest.json").unlink(missing_ok=True)
    crs = CRS.from_user_input(args.crs)
    if not crs.is_projected or any(abs(a.unit_conversion_factor-1) > 1e-8 for a in crs.axis_info[:2]):
        raise ValueError("Choose a projected CRS with metre units.")
    if args.spacing <= 0 or args.buffer < 10 or not 1 <= args.road_width <= 15:
        raise ValueError("Invalid spacing, buffer or road width.")
    fixed_step=getattr(args,"fixed_step",None)
    data=getattr(args,"route_data",None)
    if data is None:data=read_route(args.gpx,crs)
    route,distances,total=sample_route(*data,args.start,args.length,global_stations=fixed_step is not None)
    size,step,span,west,north=terrain_layout(route,args.spacing,args.buffer,fixed_step)
    # Stable metre coordinates across chunk worlds; preserve old Lab placement.
    art_origin=(west,-north) if fixed_step is not None else (0.,0.)
    sx,sz=(west-data[0][0,0],data[0][0,1]-north) if fixed_step is not None else (0.,0.)
    synthetic_surface=lambda x,z:synthetic_grid(x+sx,z+sz)
    raw_local = np.column_stack([route[:, 0]-west, north-route[:, 1]])
    alignment = None
    if getattr(args, "osm_align", False):
        from world_builder.osm_alignment import extract_candidates, match_route
        aligned, alignment = match_route(route, crs, extract_candidates(route, crs))
        local = np.column_stack([aligned[:,0]-west, north-aligned[:,1]])
    else:
        local = smooth_route(raw_local)
    mapped_lines=None;road_network=None;road_options=None;footprint=None;road_width=args.road_width;grade=None
    if getattr(args,"osm_align",False) or getattr(args,"osm_context",False):
        from world_builder.osm_alignment import extract_bbox
        from world_builder.road_network import mapped_roads,road_footprint,road_coverage
        # Road geometry comes from the terrain's map extent, NOT from matched stations.
        road_options=extract_bbox(crs,[west,north-span,west+span,north],getattr(args,"osm_context",False))
        mapped_lines,road_network=mapped_roads(road_options,crs,west,north,span,typed=True,default_width=args.road_width)
        road_width=np.array([s["width_m"] for s in road_network["styles"]])
        footprint=road_footprint(mapped_lines,road_width,span)
        road_network.update(road_coverage(footprint,raw_local,local))
        road_network["area_m2"]=float(footprint.area)
    source = args.dem or DEFAULT_DEM
    if args.synthetic:
        z, x = np.mgrid[:size, :size]*step
        h = synthetic_surface(x,z)
        source = "SYNTHETIC TEST ONLY"
    else:
        h = read_grid(source, crs, west, north, step, size)[0]
    if not np.isfinite(h).all():
        raise ValueError(f"DTM coverage incomplete: {(~np.isfinite(h)).sum()} missing vertices; no fabricated terrain.")
    base = float(h.min())
    heights = h-base
    if mapped_lines is not None:
        from world_builder.road_grade import condition_terrain
        heights,grade=condition_terrain(heights,step,mapped_lines,road_network["styles"],footprint,sample_surface)
        road_network["visual_grade"]=grade
    terrain = terrain_mesh(heights, step)
    road = road_mesh(local, heights, step, road_width,mapped_lines)
    # Write manifest last; a failed input cannot silently become a successful real-data build.
    texture = None
    if args.orthophoto:
        rgb = read_grid(args.orthophoto, crs, west, north, step, size, (1, 2, 3))
        if not np.isfinite(rgb).all() or rgb.min() < 0 or rgb.max() > 255:
            raise ValueError("Orthophoto must provide complete coverage with 8-bit RGB values.")
        texture = "orthophoto.png"
        Image.fromarray(np.rint(rgb).astype(np.uint8).transpose(1, 2, 0)).save(out/texture)
    context=None
    meshes=[("Terrain", terrain, [0.23, 0.31, 0.15, 1]),
            ("Road", road, [0.12, 0.12, 0.12, 1])]
    if mapped_lines is not None:
        from world_builder.road_grade import marking_lines
        dashes=marking_lines(mapped_lines,road_network["styles"],local)
        road_network["illustrative_dash_count"]=len(dashes)
        if dashes:
            # Thin strip on exactly the same graded TIN.
            marks=road_mesh(local,heights,step,.12,dashes)
            marks[0][:,1]+=.018
            meshes.append(("RoadMarkings",marks,[.79,.79,.74,1]))
    if getattr(args,"osm_context",False):
        from world_builder.context import build_context
        context, context_meshes=build_context(crs,west,north,span,local,args.road_width,
                                              heights,step,out,sample_surface,options=road_options,synthetic=args.synthetic,road_footprint=footprint,art_origin=art_origin,road_lines=mapped_lines,road_styles=road_network["styles"] if road_network else None)
        meshes.extend(context_meshes)
        verge=road_mesh(local,heights,step,road_width+1.5,mapped_lines)
        verge[0][:,1]-=.03
        meshes.append(("RoadVerge",verge,[.36,.33,.27,1]))
    context_triangles=int(sum(len(m[1][2])//3 for m in meshes[2:]))
    viewshed=[]
    if getattr(args,"viewshed",0):
        from world_builder.viewshed import build_viewshed
        rings,viewshed=build_viewshed(heights,step,base,west,north,crs,source,args.synthetic,out,args.viewshed,
                                      read_grid,synthetic_surface,bool(context),art_origin=art_origin)
        meshes.extend(rings)
    write_glb(out/"world.glb",meshes)
    path_y = sample_surface(heights, local[:, 0], local[:, 1], step)+ROAD_CLEARANCE_M
    # Replay height follows the conditioned visual surface; GPX chainage unchanged.
    route_xyz = np.column_stack([local[:, 0], path_y, local[:, 1]])
    raw_y = sample_surface(heights, raw_local[:,0], raw_local[:,1], step)+ROAD_CLEARANCE_M
    raw_xyz = np.column_stack([raw_local[:,0],raw_y,raw_local[:,1]])
    if road_network is not None:
        road_network["centreline_xyz"]=[np.column_stack([l[:,0],sample_surface(heights,l[:,0],l[:,1],step)+ROAD_CLEARANCE_M,l[:,1]]).tolist() for l in mapped_lines]
    manifest = dict(schema="svift.world/0.1", builder_version=BUILDER_VERSION, data_mode="synthetic" if args.synthetic else "real_dtm",
                    source=dict(gpx=Path(args.gpx).name, gpx_sha256=hashlib.sha256(Path(args.gpx).read_bytes()).hexdigest(),
                                dem=source, orthophoto=str(args.orthophoto) if args.orthophoto else None),
                    crs=crs.to_string(), origin=dict(easting=west, northing=north, elevation=base),
                    axes="X=east,Y=up,Z=south; metres", grid=dict(size=size, spacing_m=step, extent_m=span),
                    section=dict(start_m=args.start, length_m=args.length, route_length_m=total, road_width_m=args.road_width),
                    route=dict(distance_m=distances.tolist(), xyz=route_xyz.tolist(), raw_xyz=raw_xyz.tolist()),
                    alignment=alignment, road_network=road_network, context=context, viewshed=viewshed,
                    files=dict(mesh="world.glb", orthophoto=texture,
                               context_textures=list(context["texture_sha256"]) if context else []),
                    qa=dict(dtm_min_m=base, dtm_max_m=float(h.max()), missing_vertices=0,
                            terrain_triangles=int(len(terrain[2])//3), road_triangles=int(len(road[2])//3),
                            max_route_smoothing_m=0.0 if alignment else float(np.linalg.norm(local-raw_local,axis=1).max()),
                            alignment_mode="osm_candidate" if alignment else "smoothed_gpx",
                            road_geometry_mode="mapped_osm" if road_network else "gpx_preview_only",
                            mapped_road_lines=road_network["line_count"] if road_network else 0,
                            mapped_road_length_m=road_network["centreline_length_m"] if road_network else 0,
                            candidate_off_surface_stations=road_network["candidate_off_surface_stations"] if road_network else None,
                            max_map_shift_m=alignment["max_applied_shift_m"] if alignment else 0.0,
                            grade_holds=alignment["grade_holds"] if alignment else 0,
                            context_triangles=context_triangles,
                            viewshed_triangles=sum(x["triangles"] for x in viewshed),
                            viewshed_extent_m=viewshed[-1]["extent_m"] if viewshed else span,
                            ground_cover_proxies=context["ground_cover_proxies"] if context else 0,
                            lake_candidates=sum(x["status"]=="CANDIDATE" for x in context["lake_levels"]) if context else 0,
                            building_proxies=context["building_proxies"] if context else 0,
                            tree_proxies=context["tree_proxies"] if context else 0,
                            mapped_fraction=context["mapped_fraction"] if context else 0,
                            road_surface_clearance_m=ROAD_CLEARANCE_M),
                    limitations=["Conservative OSM candidate alignment; unmatched and transition stations explicitly retained."
                                 if alignment else "Lightly smoothed GPX horizontal alignment (max 2 m), not OSM-snapped.",
                                 "Road geometry independent of GPX alignment; candidate replay may leave mapped asphalt. No GPX patch roads."
                                 if road_network else "Unmapped GPX geometry preview only; not a mapped-world build.",
                                 "Mapped road corridor visually graded from DTM, capped at 2 m cut/fill; no surveyed grade, bridge or tunnel engineering. Centre markings are illustrative.",
                                 "Mapped context and proxy structures/vegetation; no surveyed height or actual scanned material."
                                 if context else "No vegetation, land-cover or buildings in this build.",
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
    p.add_argument("--osm-align", action="store_true",
                   help="Use independent baked OSM road geometry and candidate GPX alignment; retain unmatched stations and report grade holds.")
    p.add_argument("--osm-context", action="store_true",
                   help="Use local baked OSM mapped context, proxy trees/buildings and procedural material textures.")
    p.add_argument("--viewshed", type=int, choices=[0,1,2], default=0, help="Additional stitched DTM rings; requires complete real DTM ring coverage.")
    p.add_argument("--orthophoto", help="Optional georeferenced RGB GeoTIFF; licensed by the operator.")
    args = p.parse_args()
    try:
        build(args)
    except Exception:
        print('BUILD FAILED. Manifest invalidated; rebuild before benchmarking.')
        raise


if __name__ == "__main__":
    main()

