"""Mapped visual road surface, independent of GPX station matching.

Baked transportation centreline geometry only; no topology repair, inferred
connectors, measured widths or engineered vertical alignment.
"""
import numpy as np
import shapely
from shapely.geometry import LineString, box
from pyproj import Transformer
from world_builder.osm_alignment import PAVED_CANDIDATES


def line_parts(g):
    if g.geom_type == "LineString" and g.length > .05:
        yield g
    elif g.geom_type in ("MultiLineString", "GeometryCollection"):
        for p in g.geoms:
            yield from line_parts(p)


def mapped_roads(options, crs, west, north, span):
    """Clip tile buffers to owner tile, reproject and clip to terrain domain.

    Access/bicycle restrictions affect route matching, not visual presence.
    Explicit unpaved roads and tunnels are not rendered as surface asphalt.
    Elevated/bridge segments remain flagged DTM-draped visual proxies.
    """
    to_xy=Transformer.from_crs(4326,crs,always_xy=True)
    def local(x,y):
        e,n=to_xy.transform(x,y)
        return np.asarray(e)-west,north-np.asarray(n)
    domain=box(0,0,span,span)
    parts=[];ids=[];grade=[];classes={}
    for f in options["roads"]:
        p=f["properties"];kind=p.get("class")
        if kind not in PAVED_CANDIDATES or p.get("surface") in {"unpaved","gravel","dirt","ground","sand","grass","mud"} or p.get("brunnel")=="tunnel":
            continue
        xy=np.asarray(f["coordinates"],dtype=float)
        if not np.isfinite(xy).all():
            raise ValueError("Invalid mapped road coordinates")
        g=LineString(xy)
        if "tileBounds" in f:
            g=g.intersection(box(*f["tileBounds"]))
        if g.is_empty:continue
        g=shapely.transform(g,local,interleaved=False).intersection(domain)
        lines=list(line_parts(g))
        if not lines:continue
        parts.extend(lines);ids.append(f["id"])
        classes[kind]=classes.get(kind,0)+1
        if p.get("brunnel") or p.get("layer") not in (None,0,"0"):
            grade.append(f["id"])
    if not parts:
        raise ValueError("No mapped paved-road candidates in terrain domain; no GPX asphalt fallback.")
    # Node and union coincident lines, merge degree-two joins, then buffer once.
    # No proximity snapping or guessed connections across actual gaps.
    network=shapely.line_merge(shapely.union_all(parts))
    lines=[np.asarray(g.coords,dtype=float) for g in line_parts(network)]
    if not lines:raise ValueError("Mapped road network is empty after clipping.")
    audit={"source":"baked OpenMapTiles / OSM transportation",
           "tiles":options["tileSources"],"source_feature_ids":ids,
           "source_feature_classes":classes,"grade_hold_feature_ids":grade,
           "line_count":len(lines),"centreline_length_m":float(network.length),
           "limitations":["Constant assumed visual width, not measured. Unknown surface treated as paved proxy.",
                          "No topology or gap repair; tile generalisation may leave small seams.",
                          "Bridge/elevated lines remain draped on DTM; grade hold. Explicit tunnels omitted."]}
    return lines,audit


def road_footprint(lines,width,span=None):
    # One unioned polygon avoids overlapping asphalt/duplicate junction triangles.
    # Round joins and flat ends match prior road art. No centreline connectors.
    polygons=[LineString(line).buffer(width/2,cap_style="flat",join_style="round",quad_segs=8) for line in lines]
    g=shapely.union_all(polygons)
    if span is not None:g=g.intersection(box(0,0,span,span))
    return g


def road_coverage(footprint,raw,played):
    def offsets(points):
        return shapely.distance(footprint,shapely.points(points))
    r,p=offsets(raw),offsets(played)
    return {"raw_off_surface_stations":int(np.count_nonzero(r>1e-6)),
            "candidate_off_surface_stations":int(np.count_nonzero(p>1e-6)),
            "raw_max_off_surface_m":float(r.max()),"candidate_max_off_surface_m":float(p.max()),
            "raw_off_surface_m":r.tolist(),"candidate_off_surface_m":p.tolist()}
