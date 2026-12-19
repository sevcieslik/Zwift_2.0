"""Lightweight Welsh-inspired roadside art proxies, NOT a mapped wall inventory."""
import numpy as np
import shapely
from shapely.geometry import LineString

def roadside(lines,styles,route,footprint,labels,codes,span,grid,step,sample,buildings,origin):
    # Use all mapped road surfaces and building footprints as exclusion masks.
    road_block=footprint.buffer(.55)
    building_block=shapely.union_all([p for p,_ in buildings]).buffer(1.5) if buildings else None
    corridor=LineString(route).buffer(60)
    allowed={codes[k] for k in ("grass","heath","scrub","unknown")}
    batches={"RoadsideWalls":([],[],[]),"RoadsideHedges":([],[],[])}
    lengths={k:0. for k in batches}
    for line,style in zip(lines,styles):
        if style["grade_hold"] or style["road_class"] not in {"trunk","primary","secondary","tertiary","minor"}:continue
        g=LineString(line)
        if not g.intersects(corridor):continue
        # Regular short sections with shared endpoint offsets. End gaps at
        # all mapped junctions; long-scale world-space variation, not a fence
        # on every road. Omit anything that intersects other paved roads.
        ds=np.arange(12,g.length-12,1.5)
        if len(ds)<2:continue
        xyz=shapely.get_coordinates(shapely.line_interpolate_point(g,ds))
        tang=shapely.get_coordinates(shapely.line_interpolate_point(g,np.minimum(ds+.6,g.length)))-shapely.get_coordinates(shapely.line_interpolate_point(g,np.maximum(ds-.6,0)))
        tang/=np.maximum(np.linalg.norm(tang,axis=1,keepdims=True),1e-8)
        normal=np.column_stack([-tang[:,1],tang[:,0]])
        for side in (-1,1):
            shift=style["width_m"]/2+1.55
            centers=xyz+side*normal*shift
            for i in range(len(ds)-1):
                a,b=centers[i:i+2];mid=(a+b)/2
                X,Z=mid+origin
                field=np.sin(X/43+side)*np.cos(Z/61-side)+.32*np.sin((X+Z)/29)
                if field<-.05:continue
                wall=field>.32
                half=.28 if wall else .53
                # Gaps at parcel accesses and unsupported terrain. The full
                # segment footprint, not just centre, is checked.
                strip=LineString([a,b]).buffer(half,cap_style="flat")
                if not corridor.covers(strip) or road_block.intersects(strip) or (building_block is not None and building_block.intersects(strip)):continue
                points=np.vstack([a,b,mid,a+normal[i]*half,a-normal[i]*half,b+normal[i+1]*half,b-normal[i+1]*half])
                if (points<0).any() or (points>span).any():continue
                ij=np.clip((points*labels.shape[0]/span).astype(int),0,labels.shape[0]-1)
                if not all(v in allowed for v in labels[ij[:,1],ij[:,0]]):continue
                ground=sample(grid,points[:,0],points[:,1],step)
                if np.ptp(ground)>1.1 or abs(ground[0]-ground[1])>.6:continue
                name="RoadsideWalls" if wall else "RoadsideHedges"
                p,u,idx=batches[name]
                sections=[]
                for j,c in enumerate((a,b)):
                    n=normal[i+j]; wx,wz=c+origin
                    variation=.5+.5*np.sin(wx*2.31+wz*1.77)
                    height=(.84+.2*variation) if wall else (1.05+.46*variation)
                    top=half*(.62 if wall else .54)
                    # Bottom slightly buried to avoid floating on TIN facets.
                    ring=np.array([c-n*half,c+n*half,c+n*top,c-n*top])
                    ys=sample(grid,ring[:,0],ring[:,1],step)
                    bottom=min(ys)-.10
                    upper=ground[j]+height
                    sections.append(np.column_stack([ring[:,0],[bottom,bottom,upper,upper],ring[:,1]]))
                # Duplicated per-face vertices give sharp mortar/cap edges,
                # low triangle count (10 per 1.5m slice) and consistent UVs.
                for k,l in ((1,2),(2,3),(3,0)):
                    face=[sections[0][k],sections[1][k],sections[1][l],sections[0][l]]
                    start=len(p);p.extend(face)
                    u.extend([(ds[i]/4,0),(ds[i+1]/4,0),(ds[i+1]/4,.28),(ds[i]/4,.28)])
                    idx.extend([start,start+1,start+2,start,start+2,start+3])
                # End faces (some pieces are deliberately isolated).
                for end,section in enumerate(sections):
                    start=len(p);p.extend(section)
                    u.extend([(0,0),(.18,0),(.18,.28),(0,.28)])
                    idx.extend([start,start+1,start+2,start,start+2,start+3] if end==0 else [start,start+2,start+1,start,start+3,start+2])
                lengths[name]+=float(ds[i+1]-ds[i])
    meshes=[]
    for name,(p,u,idx) in batches.items():
        if p:meshes.append((name,(np.array(p),np.array(u),np.array(idx)),[.38,.39,.34,1] if name=="RoadsideWalls" else [.08,.16,.035,1]))
    return meshes,{"wall_proxy_m":lengths["RoadsideWalls"],"hedge_proxy_m":lengths["RoadsideHedges"],"placement":"artistic only; road/building/landcover exclusions, no mapped barrier inventory"}
