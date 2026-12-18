"""Conservative offline map-match diagnostic for the Visual Lab pilot."""
import json
from pathlib import Path
import subprocess

import numpy as np
from pyproj import Transformer
from shapely.geometry import LineString, Point
from shapely.strtree import STRtree

ROOT = Path(__file__).resolve().parents[1]
MAX_OFFSET_M = 15.0
MIN_COS = 0.8
AMBIGUITY_M = 2.0
# Road class set from OpenMapTiles/legacy game. Paths and tracks are not
# automatically mapped for a road cycling pilot; they remain separate evidence.
PAVED_CANDIDATES = {"motorway", "trunk", "primary", "secondary", "tertiary",
                    "minor", "residential", "unclassified", "living_street",
                    "service", "road", "motorway_link", "trunk_link",
                    "primary_link", "secondary_link", "tertiary_link"}


def extract_candidates(route, crs):
    """Request only local repo tiles covering a buffered route bbox."""
    lo, hi = np.min(route, axis=0)-100, np.max(route, axis=0)+100
    return extract_bbox(crs, [lo[0], lo[1], hi[0], hi[1]])


def extract_bbox(crs, bounds, include_context=False, allow_missing=False):
    """Read the shared offline MVT adapter for a projected area."""
    to_ll = Transformer.from_crs(crs, 4326, always_xy=True)
    bbox = list(to_ll.transform_bounds(*bounds, densify_pts=21))
    run = subprocess.run(["node", str(ROOT/"scripts/export-visual-osm.mjs")],
                         input=json.dumps({"bbox": bbox, "includeContext": include_context, "allowMissing": allow_missing}), text=True, capture_output=True,
                         timeout=30, check=False)
    if run.returncode:
        raise ValueError(run.stderr.strip() or "OSM export failed")
    options = json.loads(run.stdout)
    if options.get("schema") != "svift.osm-road-candidates/0.1":
        raise ValueError("Unsupported OSM candidate schema")
    return options


def match_route(route, crs, options):
    """Select direction-consistent nearby line segments, flag conflicts explicitly.

    Does not infer deck heights, topology, surveyed geometry or widths.
    All input positions and the original progress chainage are preserved.
    """
    route = np.asarray(route, dtype=float)
    from_ll = Transformer.from_crs(4326, crs, always_xy=True)
    starts, ends, meta, geoms = [], [], [], []
    for feature in options["roads"]:
        p = feature["properties"]
        if (p.get("class") not in PAVED_CANDIDATES or p.get("surface") == "unpaved"
                or p.get("access") in {"no", "private"} or p.get("bicycle") == "no"
                or p.get("service") in {"driveway", "parking_aisle"}):
            continue
        ll = np.asarray(feature["coordinates"], dtype=float)
        e, n = from_ll.transform(ll[:,0], ll[:,1])
        xy = np.column_stack([e,n])
        if not np.isfinite(xy).all():
            raise ValueError("Invalid OSM road coordinates")
        for a,b in zip(xy[:-1],xy[1:]):
            if np.linalg.norm(b-a)<0.05:
                continue
            starts.append(a);ends.append(b)
            meta.append({"id":feature["id"],"class":p["class"],
                         "brunnel":p.get("brunnel"),"layer":p.get("layer"),
                         "surface":p.get("surface")})
            geoms.append(LineString([a,b]))
    if not geoms:
        raise ValueError("No eligible road candidates in baked OSM tiles")
    a,b=np.array(starts),np.array(ends)
    delta=b-a
    length=np.linalg.norm(delta,axis=1)
    unit=delta/length[:,None]
    tree=STRtree(geoms)
    chosen=route.copy()
    states=[]
    for i,p in enumerate(route):
        # 5 samples each side: more stable heading than successive GPS points.
        heading=route[min(len(route)-1,i+5)]-route[max(0,i-5)]
        hn=np.linalg.norm(heading)
        candidates=[]
        if hn>1e-6:
            indexes=tree.query(Point(p).buffer(MAX_OFFSET_M))
            for j in indexes:
                if abs(np.dot(unit[j],heading/hn))<MIN_COS:
                    continue
                t=np.clip(np.dot(p-a[j],unit[j]),0,length[j])
                q=a[j]+t*unit[j]
                dist=float(np.linalg.norm(q-p))
                if dist<=MAX_OFFSET_M:
                    candidates.append((dist,int(j),q))
        if not candidates:
            states.append({"status":"unmatched"})
            continue
        candidates.sort(key=lambda r:(r[0],r[1]))
        dist,j,q=candidates[0]
        # Distinguish real lateral alternatives from nearby vertices along
        # the same road and overlapping tile copies. Compare lateral separation
        # in the route's heading frame, not distance along the centreline.
        h=heading/hn
        ambiguous=any(d-dist<AMBIGUITY_M and
                      abs(h[0]*(q[1]-r[1])-h[1]*(q[0]-r[0]))>AMBIGUITY_M
                      for d,_,r in candidates[1:])
        if ambiguous:
            states.append({"status":"ambiguous","nearest_m":dist})
            continue
        chosen[i]=q
        states.append({"status":"matched","offset_m":dist,**meta[j]})
    # Detect implausible jumps between consecutive chosen points. Keep the
    # original track at those stations rather than guessing a connecting road.
    link=np.linalg.norm(np.diff(chosen,axis=0),axis=1)
    orig=np.linalg.norm(np.diff(route,axis=0),axis=1)
    discontinuities=np.flatnonzero(link>orig+5)
    for k in discontinuities:
        for j in (k,k+1):
            if states[j]["status"]=="matched":
                states[j]={**states[j],"status":"discontinuity"}
                chosen[j]=route[j]
    # Blend at gaps; every blended point is explicitly excluded from exact match.
    good=np.array([s["status"]=="matched" for s in states])
    weight=good.astype(float)
    for i in np.flatnonzero(good):
        gaps=np.flatnonzero(~good[max(0,i-5):min(len(good),i+6)])+max(0,i-5)
        if len(gaps):
            weight[i]=min(1,float(np.min(np.abs(gaps-i)))/6)
            states[i]["status"]="transition"
    adjusted=route+(chosen-route)*weight[:,None]
    shifts=np.linalg.norm(adjusted-route,axis=1)
    for i,s in enumerate(states):
        s["applied_shift_m"]=float(shifts[i])
        if s.get("brunnel") or s.get("layer") not in (None,0,"0"):
            s["grade_hold"]=True
    counts={k:sum(s["status"]==k for s in states) for k in
            ("matched","transition","ambiguous","unmatched","discontinuity")}
    return adjusted, {"method":"conservative projected segment fit",
                      "data_source":"baked OpenMapTiles/OSM",
                      "tiles":options["tileSources"],
                      "eligible_segments":len(geoms),
                      "max_offset_m":MAX_OFFSET_M, "heading_min_cos":MIN_COS,
                      "states":states, "counts":counts,
                      "mean_applied_shift_m":float(shifts.mean()),
                      "max_applied_shift_m":float(shifts.max()),
                      "grade_holds":sum(bool(s.get("grade_hold")) for s in states)}
