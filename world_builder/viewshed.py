"""Two optional coarser DTM rings with exact shared boundary vertices."""
import numpy as np
from pathlib import Path
from hashlib import sha256

def make_ring(inner, spacing, inner_factor, inner_offset, outer, ratio=4):
    inner=np.asarray(inner);outer=np.asarray(outer,dtype=float).copy()
    n=inner.shape[0]-1
    if inner.shape!=(n+1,n+1) or n%ratio:raise ValueError("Incompatible inner ring grid")
    cells=n//ratio; margin=(outer.shape[0]-1-cells)//2; end=margin+cells
    if margin<1 or outer.shape!=(2*margin+cells+1,)*2:raise ValueError("Invalid outer ring grid")
    outer[margin,margin:end+1]=inner[0,::ratio]
    outer[end,margin:end+1]=inner[-1,::ratio]
    outer[margin:end+1,margin]=inner[::ratio,0]
    outer[margin:end+1,end]=inner[::ratio,-1]
    use=np.ones_like(outer,dtype=bool);use[margin+1:end,margin+1:end]=False
    missing=int(np.count_nonzero(~np.isfinite(outer[use])))
    if missing:raise ValueError(f"Distant DTM coverage incomplete: {missing} ring vertices missing. Use a smaller --viewshed or a complete local DTM.")
    factor=inner_factor*ratio;offset=inner_offset-margin*factor
    vertices=[];indices=[];cache={}
    def vid(x,z):
        key=(x,z)
        if key in cache:return cache[key]
        gx=(x-inner_offset)//inner_factor;gz=(z-inner_offset)//inner_factor
        if 0<=gx<=n and 0<=gz<=n and (gx in (0,n) or gz in (0,n)):
            h=inner[gz,gx]
        else:h=outer[(z-offset)//factor,(x-offset)//factor]
        idx=len(vertices);cache[key]=idx
        # Precision must match terrain_mesh() stored float32.
        vertices.append((np.float32(x)*np.float32(spacing),h,np.float32(z)*np.float32(spacing)))
        return idx
    for z in range(outer.shape[0]-1):
        for x in range(outer.shape[1]-1):
            if margin<=x<end and margin<=z<end:continue
            a=(offset+x*factor,offset+z*factor)
            corners=[a,(a[0],a[1]+factor),(a[0]+factor,a[1]+factor),(a[0]+factor,a[1])]
            split=None
            if z==margin-1 and margin<=x<end:split=1
            elif z==end and margin<=x<end:split=3
            elif x==margin-1 and margin<=z<end:split=2
            elif x==end and margin<=z<end:split=0
            if split is None:
                ids=[vid(*k) for k in corners]
                indices.extend([ids[0],ids[1],ids[3],ids[3],ids[1],ids[2]])
            else:
                start=(split+2)%4;poly=[]
                for k in range(4):
                    i=(start+k)%4;u=corners[i];v=corners[(i+1)%4];poly.append(u)
                    if i==split:
                        for j in range(1,ratio):
                            poly.append((u[0]+(v[0]-u[0])*j//ratio,u[1]+(v[1]-u[1])*j//ratio))
                ids=[vid(*k) for k in poly]
                for j in range(1,len(ids)-1):indices.extend([ids[0],ids[j],ids[j+1]])
    p=np.asarray(vertices,dtype=np.float32);span=(outer.shape[0]-1)*factor*spacing
    uv=(p[:,[0,2]]-offset*spacing)/span
    return (p,uv,np.asarray(indices,dtype=np.uint32)),outer,factor,offset

def build_viewshed(heights,step,base,west,north,crs,source,synthetic,out,levels,
                   read_grid,synthetic_grid,context_enabled,art_origin=(0.,0.)):
    from world_builder.context import collect,paint_map,save_cover_color,CODE
    from world_builder.osm_alignment import extract_bbox
    meshes=[];records=[];inner=heights;factor=1;offset=0
    for level in range(1,levels+1):
        cells=(inner.shape[0]-1)//4
        margin=cells//2 if level==1 else cells;size=2*margin+cells+1
        new_factor=factor*4;new_offset=offset-margin*new_factor
        new_step=step*new_factor;w=west+new_offset*step;n=north-new_offset*step
        if synthetic:
            z,x=np.mgrid[:size,:size]*new_step+new_offset*step;absolute=synthetic_grid(x,z)
        else:absolute=read_grid(source,crs,w,n,new_step,size)[0]
        mesh,inner,factor,offset=make_ring(inner,step,factor,offset,absolute-base)
        name=f"FarTerrain{level}";span=(size-1)*new_step
        opts=extract_bbox(crs,[w,n-span,w+span,n],True,allow_missing=True) if context_enabled else {"tileSources":[],"context":[],"missingTiles":[]}
        merged,_,_=collect(opts,crs,w,n,span);labels=paint_map(merged,span,1024)
        color_file=f"far-terrain-{level}.jpg"
        save_cover_color(labels,Path(out)/color_file,span,art_origin[0]+new_offset*step,art_origin[1]+new_offset*step)
        meshes.append((name,mesh,[0.30,0.35,0.21,1]))
        records.append(dict(mesh=name,extent_m=span,spacing_m=new_step,offset_m=new_offset*step,
            triangles=len(mesh[2])//3,color=color_file,color_sha256=sha256((Path(out)/color_file).read_bytes()).hexdigest(),
            mapped_fraction=float(np.mean(labels!=CODE["unknown"])),tiles=opts["tileSources"],
            missing_tiles=opts.get("missingTiles",[]),seam="exact fine edge vertices"))
    return meshes,records
