"""Build a resumable full-route Visual Lab pack of overlapping 1km scenes.

Only one scene is shown at a time. Adjacent padded scenes share global chainage
and aligned four-metre DTM grids; crossover remains a visual QA hold.
"""
import argparse
import hashlib
import json
import math
import os
import time
from pathlib import Path
from types import SimpleNamespace
from datetime import datetime, timezone
import numpy as np
from pyproj import CRS,Transformer
from world_builder.build import (ROOT,DEFAULT_DEM,BUILDER_VERSION,read_route,
                                 sample_route,terrain_layout,build)

SCHEMA="svift.route-pack/0.1"
CORE=1000.
OVERLAP=120.
GRID_STEP=4.
BUFFER=350.
CRS_BNG=CRS.from_epsg(27700)

def sha(path):
    with open(path,"rb") as f:return hashlib.file_digest(f,"sha256").hexdigest()

def atomic_json(path,obj):
    temp=path.with_suffix(".tmp")
    temp.write_text(json.dumps(obj,indent=2,allow_nan=False),encoding="utf-8")
    for attempt in range(5):
        try:os.replace(temp,path);break
        except PermissionError:
            if attempt==4:raise
            time.sleep(.1*(attempt+1))

def required_tiles(crs,west,north,span):
    w,s,e,n=Transformer.from_crs(crs,4326,always_xy=True).transform_bounds(
        west,north-span,west+span,north,densify_pts=21)
    def tx(lon):return math.floor((lon+180)/360*16384)
    def ty(lat):return math.floor((1-math.asinh(math.tan(math.radians(lat)))/math.pi)/2*16384)
    return [f"data/vt/14/{x}/{y}.pbf" for x in range(tx(w),tx(e)+1) for y in range(ty(n),ty(s)+1)]

def plan_segments(data,crs=CRS_BNG,core=CORE,overlap=OVERLAP):
    total=float(data[1][-1])
    result=[]
    for i in range(math.ceil(total/core)):
        start=i*core;end=min(total,start+core)
        a=max(0,start-overlap);b=min(total,end+overlap)
        route,_,_=sample_route(*data,a,b-a,global_stations=True)
        _,_,span,west,north=terrain_layout(route,GRID_STEP,BUFFER,GRID_STEP)
        key=f"segment_{i+1:04d}"
        result.append(dict(id=i+1,core_start_m=start,core_end_m=end,
            scene_start_m=a,scene_end_m=b,manifest=f"{key}/manifest.json",
            required_tiles=required_tiles(crs,west,north,span),
            origin_xy=[west,north],status="pending"))
    return result

def file_signatures(paths,root=ROOT):
    return {x:sha(root/x) if (root/x).is_file() else None for x in paths}

def record_for(segment,manifest,folder,signatures):
    names={manifest["files"]["mesh"],*manifest["files"].get("context_textures",[]),
           *(r["color"] for r in manifest.get("viewshed",[]))}
    if manifest["files"].get("orthophoto"):names.add(manifest["files"]["orthophoto"])
    hashes={name:sha(folder/name) for name in sorted(names)}
    far_paths={t["ref"] for r in manifest.get("viewshed",[]) for t in r["tiles"]}
    far_paths.update(t for r in manifest.get("viewshed",[]) for t in r.get("missing_tiles",[]))
    far_sig=file_signatures(sorted(far_paths))
    return dict(status="ready",manifest_sha256=sha(folder/"manifest.json"),asset_sha256=hashes,
                far_tile_sha256=far_sig,
                bytes=sum((folder/name).stat().st_size for name in hashes)+(folder/"manifest.json").stat().st_size,
                tile_sha256=signatures,qa=manifest["qa"],viewshed=len(manifest.get("viewshed",[])))

def reusable(record,folder,signatures):
    try:
        return (record["status"]=="ready" and signatures==record["tile_sha256"]
                and file_signatures(record["far_tile_sha256"].keys())==record["far_tile_sha256"]
                and sha(folder/"manifest.json")==record["manifest_sha256"]
                and all(sha(folder/f)==h for f,h in record["asset_sha256"].items()))
    except (OSError,KeyError,TypeError):return False

def absolute_points(manifest,stations):
    d=np.asarray(manifest["route"]["distance_m"])+manifest["section"]["start_m"]
    p=np.asarray(manifest["route"]["xyz"],dtype=float)
    v=np.column_stack([np.interp(stations,d,p[:,k]) for k in range(3)])
    o=manifest["origin"];v+=np.array([o["easting"],o["elevation"],-o["northing"]])
    return v

def seam_check(left,right,chainage):
    # Includes camera lookahead, not just a single boundary point.
    station=np.arange(chainage-18,chainage+20,2)
    a,b=absolute_points(left,station),absolute_points(right,station)
    delta=a-b
    return dict(at_m=chainage,max_horizontal_m=float(np.hypot(delta[:,0],delta[:,2]).max()),
                max_vertical_m=float(np.abs(delta[:,1]).max()))

def refresh_summary(index,out):
    ready=[s for s in index["segments"] if s["status"]=="ready"]
    index["ready_count"]=len(ready);index["total_segments"]=len(index["segments"])
    index["ready_km"]=sum(s["core_end_m"]-s["core_start_m"] for s in ready)/1000
    index["bytes"]=sum(s["bytes"] for s in ready)
    index["status"]="complete" if len(ready)==len(index["segments"]) else "partial"
    cached={(s["left_sha256"],s["right_sha256"]):s for s in index.get("seams",[])}
    index["seams"]=[]
    for a,b in zip(index["segments"][:-1],index["segments"][1:]):
        if a["status"]==b["status"]=="ready":
            key=(a["manifest_sha256"],b["manifest_sha256"])
            found=cached.get(key)
            if found is None:
                left=json.loads((out/a["manifest"]).read_text(encoding="utf-8"))
                right=json.loads((out/b["manifest"]).read_text(encoding="utf-8"))
                found=seam_check(left,right,a["core_end_m"])
                found.update(left_sha256=key[0],right_sha256=key[1])
            index["seams"].append(found)
    index["updated_utc"]=datetime.now(timezone.utc).isoformat()
    atomic_json(out/"index.json",index)

def run(args):
    out=Path(args.out);out.mkdir(parents=True,exist_ok=True)
    lock=out/".build.lock"
    try:fd=os.open(lock,os.O_CREAT|os.O_EXCL|os.O_WRONLY)
    except FileExistsError:raise ValueError(f"Build lock {lock} exists. Only remove after confirming no pack process is running.")
    try:
        os.write(fd,str(os.getpid()).encode());os.close(fd)
        gpx=Path(args.gpx);data=read_route(gpx,CRS_BNG)
        dem=str(args.dem or DEFAULT_DEM)
        dem_stat=None
        if args.dem and Path(args.dem).is_file():
            p=Path(args.dem).resolve();dem=str(p);st=p.stat();dem_stat=[st.st_size,st.st_mtime_ns]
        config=dict(builder_version=BUILDER_VERSION,gpx_sha256=sha(gpx),
                    crs="EPSG:27700",dem="SYNTHETIC TEST ONLY" if args.synthetic else dem,
                    dem_stat=dem_stat,viewshed=args.viewshed,core_m=CORE,overlap_m=OVERLAP,
                    grid_step_m=GRID_STEP,buffer_m=BUFFER,road_width_m=4.6)
        segments=plan_segments(data)
        if not 1<=args.from_segment<=len(segments):raise ValueError("Invalid --from-segment")
        if args.limit is not None and args.limit<1:raise ValueError("--limit must be positive")
        index=dict(schema=SCHEMA,config=config,route=gpx.name,length_m=float(data[1][-1]),
                   data_mode="synthetic" if args.synthetic else "real_dtm",segments=segments)
        old=out/"index.json"
        if old.exists():
            previous=json.loads(old.read_text(encoding="utf-8"))
            if previous.get("schema")!=SCHEMA or previous.get("config")!=config:
                raise ValueError("Pack config changed. Choose a new --out directory or archive the previous pack.")
            prev={s["id"]:s for s in previous["segments"]}
            index["seams"]=previous.get("seams",[])
        else:prev={}
        sigs=file_signatures(sorted({p for s in segments for p in s["required_tiles"]}))
        index["missing_near_tiles"]=[p for p,h in sigs.items() if h is None]
        # Revalidate ready scenes once before exposing them to the browser.
        for s in segments:
            signatures={p:sigs[p] for p in s["required_tiles"]}
            missing=[p for p,h in signatures.items() if h is None]
            s["missing_tiles"]=missing
            old_s=prev.get(s["id"],{})
            folder=out/Path(s["manifest"]).parent
            if not missing and reusable(old_s,folder,signatures):
                s.update({k:old_s[k] for k in ("status","manifest_sha256","asset_sha256","bytes","tile_sha256","far_tile_sha256","qa","viewshed")})
            elif missing:s.update(status="blocked",error="Missing required near map tiles")
            elif old_s.get("status")=="failed":s.update(status="failed",error=old_s.get("error","Prior build error"))
        refresh_summary(index,out)
        print(f"{index['length_m']/1000:.3f} km / {len(segments)} segments; "
              f"{index['ready_count']} ready; {len(index['missing_near_tiles'])} missing near tiles",flush=True)
        if args.plan_only:return index
        subset=segments[args.from_segment-1:]
        if args.limit is not None:subset=subset[:args.limit]
        consecutive_failures=0
        for s in subset:
            if s["status"] in ("ready","blocked"):
                print(f"[{s['id']}/{len(segments)}] {s['status']}",flush=True);continue
            folder=out/Path(s["manifest"]).parent
            s.update(status="building");s.pop("error",None);refresh_summary(index,out)
            print(f"[{s['id']}/{len(segments)}] {s['core_start_m']/1000:.1f}–{s['core_end_m']/1000:.1f} km",flush=True)
            try:
                manifest=build(SimpleNamespace(gpx=gpx,out=folder,crs="EPSG:27700",
                    start=s["scene_start_m"],length=s["scene_end_m"]-s["scene_start_m"],
                    spacing=GRID_STEP,fixed_step=GRID_STEP,buffer=BUFFER,road_width=4.6,
                    dem=None if args.synthetic else dem,synthetic=args.synthetic,orthophoto=None,
                    osm_align=True,osm_context=True,viewshed=args.viewshed,route_data=data))
                # Include any actual outer tiles read in the manifest for provenance;
                # near tile fingerprints drive resumable revalidation.
                signatures={p:sigs[p] for p in s["required_tiles"]}
                s.update(record_for(s,manifest,folder,signatures))
                consecutive_failures=0
            except KeyboardInterrupt:
                s.update(status="pending",error="Interrupted; rerun to resume");refresh_summary(index,out);raise
            except Exception as exc:
                consecutive_failures+=1
                s.update(status="failed",error=str(exc));print(f"FAILED segment {s['id']}: {exc}",flush=True)
            refresh_summary(index,out)
            if consecutive_failures>=3 and not getattr(args,"continue_on_error",False):
                print("Stopped after three consecutive build errors; inspect the index and rerun to resume.",flush=True);break
        print(f"PACK {index['status']}: {index['ready_count']}/{len(segments)} ready, {index['ready_km']:.3f} km, {index['bytes']/1e9:.2f} GB. See {out/'index.json'}",flush=True)
        return index
    finally:lock.unlink(missing_ok=True)

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--gpx",type=Path,default=ROOT/"routes/snowdonia-rally.gpx")
    p.add_argument("--out",type=Path,default=ROOT/"public/visual-lab/full-route")
    d=p.add_mutually_exclusive_group()
    d.add_argument("--dem",help="Local georeferenced GeoTIFF or DEM URL; defaults to Wales DTM.")
    d.add_argument("--synthetic",action="store_true",help="Explicit synthetic fixture only.")
    p.add_argument("--viewshed",type=int,choices=[0,1,2],default=1)
    p.add_argument("--limit",type=int,help="Attempt only this many segments, including blocked/ready.")
    p.add_argument("--from-segment",type=int,default=1,help="1-based segment to start from.")
    p.add_argument("--continue-on-error",action="store_true",help="Do not stop after three consecutive actual build errors.")
    p.add_argument("--plan-only",action="store_true",help="Check GPX, map tile presence and prior ready files, without building.")
    args=p.parse_args()
    index=run(args)
    if not args.plan_only:
        selected=index["segments"][args.from_segment-1:]
        if args.limit is not None:selected=selected[:args.limit]
        if any(s["status"]!="ready" for s in selected):raise SystemExit(2)
if __name__=="__main__":main()
