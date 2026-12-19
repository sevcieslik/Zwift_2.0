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


def road_style(p, default_width=4.6):
    kind=p.get("class")
    width={"motorway":7.2,"trunk":6.6,"primary":6.2,"secondary":5.8,
           "tertiary":5.2,"minor":4.6,"service":3.2}.get(kind,default_width)
    try:
        explicit=float(str(p.get("width","")).removesuffix(" m"))
        if 2.2 <= explicit <= 15:width=explicit
    except ValueError:
        pass
    single=str(p.get("lanes"))=="1" or str(p.get("oneway")).lower() in {"yes","1","true","-1"}
    if single:width=min(width,3.8)
    hold=bool(p.get("brunnel")) or p.get("layer") not in (None,0,"0")
    return (kind,width,kind in {"trunk","primary","secondary","tertiary"} and width>=5 and not single and not hold,hold)


def widths_for(lines,width):
    widths=np.broadcast_to(np.asarray(width,dtype=float),(len(lines),))
    if not np.isfinite(widths).all() or (widths<=0).any():raise ValueError("Invalid road widths")
    return widths


def mapped_roads(options, crs, west, north, span, typed=False, default_width=4.6):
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
    parts=[];ids=[];grade=[];classes={};styles=[]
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
        parts.extend(lines);ids.append(f["id"]);styles.extend([road_style(p,default_width)]*len(lines))
        classes[kind]=classes.get(kind,0)+1
        if p.get("brunnel") or p.get("layer") not in (None,0,"0"):
            grade.append(f["id"])
    if not parts:
        raise ValueError("No mapped paved-road candidates in terrain domain; no GPX asphalt fallback.")
    # Node and union coincident lines, merge degree-two joins, then buffer once.
    # No proximity snapping or guessed connections across actual gaps.
    network=shapely.line_merge(shapely.union_all(parts))
    lines=[np.asarray(g.coords,dtype=float) for g in line_parts(network)]
    if typed:
        # Retain attributes after noding/deduplication. A change in attributes
        # splits a line, not a junction or invented connection.
        tree=shapely.STRtree(parts)
        output=[];line_styles=[]
        for line in lines:
            matches=tree.nearest(shapely.points((line[:-1]+line[1:])/2))
            previous=None;start=0
            for i,j in enumerate(matches):
                st=styles[j]
                if previous is not None and st!=previous:
                    output.append(line[start:i+1]);line_styles.append(previous);start=i
                previous=st
            output.append(line[start:]);line_styles.append(previous)
        lines=output
    if not lines:raise ValueError("Mapped road network is empty after clipping.")
    audit={"source":"baked OpenMapTiles / OSM transportation",
           "tiles":options["tileSources"],"source_feature_ids":ids,
           "source_feature_classes":classes,"grade_hold_feature_ids":grade,
           "line_count":len(lines),"centreline_length_m":float(network.length),
           "limitations":["Constant assumed visual width, not measured. Unknown surface treated as paved proxy.",
                          "No topology or gap repair; tile generalisation may leave small seams.",
                          "Bridge/elevated lines remain draped on DTM; grade hold. Explicit tunnels omitted."]}
    if typed:
        audit["styles"]=[dict(road_class=k,width_m=w,centre_marking=m,grade_hold=h) for k,w,m,h in line_styles]
        audit["limitations"][0]="Class-based assumed widths and illustrative centre markings; not surveyed. Unknown surface treated as paved proxy."
    return lines,audit


def road_footprint(lines,width,span=None):
    # One unioned polygon avoids overlapping asphalt/duplicate junction triangles.
    # Round joins and flat ends match prior road art. No centreline connectors.
    polygons=[LineString(line).buffer(w/2,cap_style="flat",join_style="round",quad_segs=8) for line,w in zip(lines,widths_for(lines,width))]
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
