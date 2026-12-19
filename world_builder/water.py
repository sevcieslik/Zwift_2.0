"""Conservative lake-specific candidate from flat interior DTM samples."""
import numpy as np
import shapely
from shapely.geometry import LineString
from world_builder.context import polygon_parts

def lake_planes(water,grid,step,route,road_width,synthetic=False,road_footprint=None):
    records=[];meshes=[]
    if water is None:return meshes,records
    for i,poly in enumerate(polygon_parts(water)):
        record={"id":i,"area_m2":float(poly.area),"status":"HOLD"}
        records.append(record)
        if synthetic:
            record["reason"]="synthetic DTM is not lake-level evidence";continue
        interior=poly.buffer(-max(2*step,4))
        if interior.is_empty:
            record["reason"]="insufficient interior";continue
        x0,z0,x1,z1=interior.bounds;grid_n=grid.shape[0]
        xa=max(1,int(np.ceil(x0/step)));xb=min(grid_n-2,int(np.floor(x1/step)))
        za=max(1,int(np.ceil(z0/step)));zb=min(grid_n-2,int(np.floor(z1/step)))
        if xb<xa or zb<za:
            record["reason"]="insufficient interior vertices";continue
        z,x=np.mgrid[za:zb+1,xa:xb+1]
        mask=shapely.contains_xy(interior,x*step,z*step)
        h=grid[z[mask],x[mask]];h=h[np.isfinite(h)]
        record["samples"]=len(h)
        if len(h)<30:
            record["reason"]="less than 30 interior samples";continue
        p05,p50,p95=np.percentile(h,[5,50,95]);level=float(p50+.10)
        wet_fraction=float(np.mean(h<=level))
        record.update(p05_m=float(p05),p50_m=float(p50),p95_m=float(p95),
                      spread_m=float(p95-p05),visible_sample_fraction=wet_fraction)
        if p95-p05>.8 or wet_fraction<.75:
            record["reason"]="DTM not reliably level; mapped draped proxy retained";continue
        shape=poly.difference(road_footprint.buffer(1) if road_footprint is not None else LineString(route).buffer(road_width/2+1))
        positions=[];indices=[]
        for piece in polygon_parts(shape):
            for tri in shapely.constrained_delaunay_triangles(piece).geoms:
                xy=np.asarray(tri.exterior.coords)[:3];d=xy[1]-xy[0];e=xy[2]-xy[0]
                cross=d[0]*e[1]-d[1]*e[0]
                if abs(cross)<1e-10:continue
                if cross>0:xy=xy[[0,2,1]]
                start=len(positions);positions.extend(np.column_stack([xy[:,0],np.full(3,level),xy[:,1]]))
                indices.extend(range(start,start+3))
        if not indices:record["reason"]="no polygon after road exclusion";continue
        p=np.asarray(positions,dtype=np.float32);idx=np.asarray(indices,dtype=np.uint32)
        meshes.append((f"LakeSurface{i}",(p,p[:,[0,2]]/8,idx),[0.065,.14,.16,1]))
        record.update(status="CANDIDATE",level_m_local=level,offset_above_median_m=.10,triangles=len(idx)//3)
    return meshes,records
