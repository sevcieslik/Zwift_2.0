"""Mapped environment layers for the independent Visual Lab.

OSM/OpenMapTiles gives horizontal context, NOT surveyed heights/tree inventory.
The visual material map and vegetation are explicitly approximate original art.
"""
from collections import Counter, defaultdict
import hashlib
from pathlib import Path

import numpy as np
import shapely
from shapely.geometry import shape, box, LineString, Point
from rasterio.features import rasterize
from rasterio.transform import Affine
from pyproj import Transformer
from PIL import Image
from world_builder.osm_alignment import extract_bbox
from world_builder.surface_art import road_maps, architecture_maps, roadside_maps, ART_FILES

# Stable semantic IDs; unknown remains distinct from mapped grass.
CLASSES = ["unknown", "developed", "quarry", "grass", "heath", "scrub", "woods",
           "wetland", "sand", "scree", "rock", "stream_proxy", "water"]
CODE = {name:i for i,name in enumerate(CLASSES)}
# Muted original artistic palette in sRGB bytes, not aerial imagery.
PALETTE = np.array([[111,120,83],[126,120,107],[123,123,110],[107,128,77],
                    [120,124,84],[93,111,71],[65,89,56],[92,110,82],
                    [169,155,122],[130,131,120],[115,119,114],[45,75,74],
                    [38,69,77]],dtype=np.float32)
ROUGH = np.array([235,212,224,240,235,238,239,226,232,224,205,65,38],dtype=np.uint8)

def polygon_parts(g):
    if g.geom_type=="Polygon" and g.area>0:
        yield g
    elif g.geom_type in ("GeometryCollection","MultiPolygon"):
        for p in g.geoms:
            yield from polygon_parts(p)

def line_parts(g):
    if g.geom_type=="LineString" and g.length>0:
        yield g
    elif g.geom_type in ("GeometryCollection","MultiLineString"):
        for p in g.geoms:
            yield from line_parts(p)

def category(f):
    layer=f["layer"];p=f["properties"];c=p.get("class","");sub=p.get("subclass","")
    if layer=="water":
        return "water" if p.get("intermittent") not in (1,"1",True,"yes") else None
    if layer=="waterway":
        if p.get("brunnel") in ("tunnel","culvert") or p.get("intermittent") in (1,"1",True,"yes"):
            return None
        return "stream_proxy"
    if layer=="landuse":
        if c=="quarry":return "quarry"
        if c in ("residential","commercial","industrial","retail","construction"):return "developed"
        return None
    if layer=="landcover":
        if c=="wood":return "woods"
        if c=="rock":return "scree" if sub=="scree" else "rock"
        if c=="wetland":return "wetland"
        if c=="sand":return "sand"
        if c=="grass":return {"heath":"heath","scrub":"scrub"}.get(sub,"grass")
    return None

WOOD_TYPE={"unknown":0,"broadleaf":1,"needleleaf":2,"mixed":3}

def source_wood_type(properties):
    """Only explicit leaf-type metadata qualifies; forest/wood alone does not."""
    aliases={"broadleaved":"broadleaf","broadleaf":"broadleaf",
             "needleleaved":"needleleaf","needleleaf":"needleleaf","coniferous":"needleleaf",
             "mixed":"mixed"}
    v=properties.get("leaf_type",properties.get("subclass",""))
    return aliases.get(str(v).lower(),"unknown")

def paint_wood_types(merged,labels,span):
    # Independent bit mask: conflicting explicit labels become mixed, not last-writer-wins.
    mask=np.zeros_like(labels)
    for kind,bit in (("broadleaf",1),("needleleaf",2),("mixed",3)):
        geom=merged.get("wood_type_"+kind)
        if geom is not None and not geom.is_empty:
            layer=rasterize([(geom,bit)],out_shape=labels.shape,
                            transform=Affine(span/labels.shape[1],0,0,0,span/labels.shape[0],0),
                            fill=0,dtype="uint8")
            mask|=layer
    mask[labels!=CODE["woods"]]=0
    return mask

def tree_variant(x,z,base,wood_type):
    """Stable proxy mix in untyped wood; spatial patches rather than alternating trees."""
    if wood_type==WOOD_TYPE["broadleaf"]:return int(base)
    if wood_type==WOOD_TYPE["needleleaf"]:return 3+int(base)%2
    # Coherent patches around 50–100m wide, not an actual species map.
    patch=np.sin(x/47+np.sin(z/93))*np.cos(z/61-np.sin(x/82))
    probability=.50 if wood_type==WOOD_TYPE["mixed"] else (.78 if patch>0.06 else .20)
    u=np.sin(x*12.9898+z*78.233)*43758.5453
    return 3+int(base)%2 if (u-np.floor(u))<probability else int(base)

def collect(options, crs, west, north, span):
    """Clip tile buffers to owner tile extent before reprojection; preserve rings."""
    to_xy=Transformer.from_crs(4326,crs,always_xy=True)
    def local(x,y,z=None):
        e,n=to_xy.transform(x,y)
        return np.asarray(e)-west,north-np.asarray(n)
    domain=box(0,0,span,span)
    grouped=defaultdict(list); buildings=defaultdict(list)
    stats=Counter()
    for f in options.get("context",[]):
        stats["source_features"]+=1
        c=category(f)
        isbuilding=f["layer"]=="building"
        if not c and not isbuilding:
            stats["ignored_features"]+=1;continue
        g=shape(f["geometry"])
        if not g.is_valid:
            g=shapely.make_valid(g);stats["repaired_features"]+=1
        g=g.intersection(box(*f["tileBounds"]))
        if g.is_empty:continue
        g=shapely.transform(g,local,interleaved=False)
        if not g.is_valid:g=shapely.make_valid(g);stats["repaired_projected_features"]+=1
        g=g.intersection(domain)
        if g.is_empty:continue
        if isbuilding:
            # MVT render_height may be a generalized/default value: not measured.
            try:h=float(f["properties"].get("render_height",5.0))
            except (ValueError,TypeError):h=5.0
            if not np.isfinite(h) or not 1<=h<=100:
                stats["invalid_building_height"]+=1;h=5.0
            buildings[h].extend(polygon_parts(g));stats["building_features"]+=1
        elif c=="stream_proxy":
            grouped[c].extend(line_parts(g));stats["waterway_features"]+=1
        else:
            grouped[c].extend(polygon_parts(g));stats[c+"_features"]+=1
            if c=="woods":
                typ=source_wood_type(f["properties"]);stats["woods_type_"+typ]+=1
                if typ!="unknown":grouped["wood_type_"+typ].extend(polygon_parts(g))
    merged={}
    for c,parts in grouped.items():
        if not parts:continue
        g=shapely.union_all(parts)
        if c=="stream_proxy":
            # Buffered centreline, visual width only. Tags do not supply width.
            g=g.buffer(0.75).intersection(domain)
        if not g.is_valid:g=shapely.make_valid(g)
        merged[c]=g
    # Same-height pieces may join across tile seams. Attached buildings can be
    # merged at this generalized zoom; this is not a cadastral model.
    footprints=[(p,h) for h,parts in buildings.items() for p in polygon_parts(shapely.union_all(parts)) if p.area>=4]
    return merged,footprints,dict(stats)

def paint_map(merged, span, size=2048):
    """Rasterize semantic polygons; coordinate z is south, row zero is north."""
    shapes=[]
    for c in CLASSES[1:]:
        if c in merged and not merged[c].is_empty:
            shapes.append((merged[c],CODE[c]))
    labels=np.zeros((size,size),dtype=np.uint8)
    if shapes:
        labels=rasterize(shapes,out_shape=labels.shape,transform=Affine(span/size,0,0,0,span/size,0),
                         fill=0,dtype="uint8")
    return labels

def random_field(rng, n, size):
    a=rng.integers(0,256,(n,n),dtype=np.uint8)
    return np.asarray(Image.fromarray(a).resize((size,size),Image.Resampling.BICUBIC),dtype=np.float32)/255-0.5

def world_noise(x,z,cell,seed,angle=.53):
    """Non-periodic, rotated smooth value noise; same metre coordinates give
    the same value regardless of raster extent, origin or sampling grid."""
    c,s=np.float32(np.cos(angle)),np.float32(np.sin(angle))
    u=(x*c+z*s)/cell;v=(-x*s+z*c)/cell
    i=np.floor(u).astype(np.int32);j=np.floor(v).astype(np.int32)
    a=(u-i).astype(np.float32);b=(v-j).astype(np.float32)
    a=a*a*(3-2*a);b=b*b*(3-2*b)
    def value(i,j):
        h=(i.astype(np.uint32)*np.uint32(0x9e3779b1)) ^ (j.astype(np.uint32)*np.uint32(0x85ebca77)) ^ np.uint32(seed)
        h=(h^(h>>16))*np.uint32(0x7feb352d)
        h=(h^(h>>15))*np.uint32(0x846ca68b)
        return ((h^(h>>16))>>8).astype(np.float32)/16777216-.5
    return ((1-a)*(1-b)*value(i,j)+a*(1-b)*value(i+1,j)+
            (1-a)*b*value(i,j+1)+a*b*value(i+1,j+1))

def terrain_modulation(x,z,pixel_m):
    """Organic domain-warped octaves; suppress detail smaller than texels."""
    w1=world_noise(x,z,57,241,.39);w2=world_noise(x,z,63,713,1.02)
    u=x+23*w1;v=z+23*w2
    n=.24*world_noise(u,v,68,158,.72)+.16*world_noise(u,v,25,367,1.16)
    # Continuous world coordinates and coarse fields match all ring origins.
    for cell,amp,seed,angle in ((9,.10,1035,.19),(3,.065,273,.96),(1,.025,847,.48)):
        weight=np.clip((cell/pixel_m-1)/3,0,1)
        if weight>0:n+=amp*weight*world_noise(u,v,cell,seed,angle)
    fleck=np.maximum(0,world_noise(u,v,14,497,1.34)+.16)
    return n,fleck

def save_cover_color(labels,path,span,offset_x=0,offset_z=0):
    """Original non-periodic terrain colour, not orthophoto."""
    size=labels.shape[0]
    x=(np.arange(size,dtype=np.float32)+.5)*span/size+offset_x
    z=(np.arange(size,dtype=np.float32)+.5)*span/size+offset_z
    xx,zz=x[None,:],z[:,None]
    n,fleck=terrain_modulation(xx,zz,span/size)
    wet=np.isin(labels,[CODE["water"],CODE["stream_proxy"]]);n[wet]*=.08
    rgb=PALETTE[labels]*(1+n[...,None])
    dry=np.isin(labels,[CODE[k] for k in ("grass","heath","scrub","unknown")])
    rgb+=(fleck*dry)[...,None]*np.array([26,14,-8],dtype=np.float32)
    # No periodic stripe or checker; mapped woodland only.
    canopy=world_noise(xx,zz,5,319,.83)*(labels==CODE["woods"])*min(1.,5/(span/size))
    rgb+=canopy[...,None]*np.array([25,32,20],dtype=np.float32)
    Image.fromarray(np.clip(rgb,0,255).astype(np.uint8)).save(path,quality=92,subsampling=0)

def save_material_maps(labels,out,span=None,art_origin=(0.,0.)):
    save_cover_color(labels,out/"terrain-color.jpg",float(span or labels.shape[0]),*art_origin)
    Image.fromarray(ROUGH[labels]).save(out/"terrain-roughness.png")
    Image.fromarray(labels).save(out/"landcover-class.png")

def periodic_noise(rng,size,frequency):
    # Periodic bilinear interpolation guarantees repeatable tile boundaries.
    coarse=rng.random((frequency,frequency),dtype=np.float32)
    u=np.arange(size,dtype=np.float32)*frequency/size
    a=np.floor(u).astype(int);f=u-a;b=(a+1)%frequency
    return ((1-f[None,:])*(1-f[:,None])*coarse[a[:,None],a[None,:]]+
            f[None,:]*(1-f[:,None])*coarse[a[:,None],b[None,:]]+
            (1-f[None,:])*f[:,None]*coarse[b[:,None],a[None,:]]+
            f[None,:]*f[:,None]*coarse[b[:,None],b[None,:]])

def detail_maps(out,size=512):
    rng=np.random.default_rng(341)
    coarse=periodic_noise(rng,size,24);mid=periodic_noise(rng,size,96)
    fine=periodic_noise(rng,size,256);grain=rng.random((size,size),dtype=np.float32)
    def normal(h,file,strength):
        dx=(np.roll(h,-1,1)-np.roll(h,1,1))*strength
        dy=(np.roll(h,-1,0)-np.roll(h,1,0))*strength
        n=np.stack([-dx,dy,np.ones_like(h)],axis=-1)
        n/=np.linalg.norm(n,axis=-1,keepdims=True)
        Image.fromarray(np.rint((n+1)*127.5).astype(np.uint8)).save(out/file)
    normal(.45*coarse+.30*mid+.15*fine+.10*grain,"terrain-detail-normal.png",4)
    road_maps(out,periodic_noise)
    architecture_maps(out,periodic_noise)
    roadside_maps(out,periodic_noise)
    z,x=np.mgrid[:size,:size]*2*np.pi/size
    ripple=.5*np.sin(19*x+7*z+1.2*np.sin(5*z))+.3*np.sin(11*x-17*z)+.2*np.cos(29*x+11*z)
    normal(ripple,"water-normal.png",.55)
    foliage_texture(out)
    tree_impostor_texture(out)
    conifer_textures(out)

def foliage_texture(out,size=512):
    """Original approximately leaf-shaped RGBA cluster image, not a scan."""
    from PIL import ImageDraw
    rng=np.random.default_rng(912)
    im=Image.new("RGBA",(size,size));draw=ImageDraw.Draw(im)
    for k in range(1000):
        a=rng.uniform(0,2*np.pi);r=np.sqrt(rng.random())*size*.46
        x=size/2+r*np.cos(a);y=size/2+r*np.sin(a)
        angle=rng.uniform(0,2*np.pi);length=rng.uniform(8,24);wid=length*rng.uniform(.26,.46)
        dx,dy=np.cos(angle),np.sin(angle);nx,ny=-dy,dx
        color=np.array([78,107,51])+rng.uniform(-28,30)+rng.uniform(-8,8,3)
        col=tuple(np.uint8(np.clip(color,0,255)))+(255,)
        pts=[(x-dx*length/2,y-dy*length/2),(x+nx*wid,y+ny*wid),
             (x+dx*length*.58,y+dy*length*.58),(x-nx*wid,y-ny*wid)]
        draw.polygon(pts,fill=col)
        if k%3==0:draw.line([pts[0],pts[2]],fill=tuple(np.uint8(np.clip(color*1.13,0,255)))+(255,),width=1)
    im.save(out/"foliage.png")

def tree_impostor_texture(out,size=512):
    """Original distant woodland silhouette: clustered crown and visible trunk."""
    from PIL import ImageDraw
    rng=np.random.default_rng(2535)
    im=Image.new("RGBA",(size,size));d=ImageDraw.Draw(im)
    d.polygon([(size*.475,size),(size*.53,size),(size*.505,size*.27),
               (size*.486,size*.27)],fill=(85,70,52,255))
    # Vertical, irregular overlapping canopy with shaded underside.
    for level in range(9):
        y=size*(.76-level*.074);width=size*(.36-.018*level)
        for k in range(16):
            x=size*.5+rng.uniform(-width,width)*(.8+.2*rng.random())
            yy=y+rng.uniform(-.04,.04)*size
            rx=rng.uniform(.045,.10)*size;ry=rx*rng.uniform(.70,1.15)
            shade=rng.uniform(-14,19)+level*1.5
            c=tuple(int(v) for v in np.clip(np.array([65,94,51])+shade,0,255))+(255,)
            d.ellipse((x-rx,yy-ry,x+rx,yy+ry),fill=c)
    im.save(out/"tree-impostor.png")

def conifer_textures(out,size=512):
    """Original alpha-cut spruce-like spray and tapered distant silhouette."""
    from PIL import ImageDraw
    rng=np.random.default_rng(4572)
    # A layered fan of fine evergreen sprays, not broad leaf polygons.
    im=Image.new("RGBA",(size,size));d=ImageDraw.Draw(im)
    for k in range(650):
        a=rng.uniform(0,2*np.pi);r=np.sqrt(rng.random())*size*.43
        x=size/2+r*np.cos(a);y=size/2+r*np.sin(a)*.62
        angle=rng.uniform(-np.pi,np.pi);dx,dy=np.cos(angle),np.sin(angle)
        length=rng.uniform(17,45);shade=rng.uniform(-18,22)
        col=tuple(int(v) for v in np.clip(np.array([53,84,53])+shade,0,255))+(255,)
        d.line((x-dx*length/2,y-dy*length/2,x+dx*length/2,y+dy*length/2),fill=col,width=3)
        for j in range(8):
            t=(j-3.5)/8;xx=x+dx*length*t;yy=y+dy*length*t
            for side in (-1,1):
                w=rng.uniform(7,15)
                d.line((xx,yy,xx+dx*w*.48-dy*side*w,yy+dy*w*.48+dx*side*w),fill=col,width=2)
    im.save(out/"needle-foliage.png")
    im=Image.new("RGBA",(size,size));d=ImageDraw.Draw(im)
    d.polygon([(size*.476,size),(size*.526,size),(size*.508,size*.18),(size*.492,size*.18)],fill=(75,64,48,255))
    # Low-to-high tapered, serrated whorls. The sprite is still a visual proxy.
    for k in range(10):
        y=.82-k*.076;w=.37*(1-k/10)**.9
        pts=[(.5,y-.16)]
        for j in range(7):
            t=j/6
            pts.append((.5-w*t,y-.10*(1-t)+rng.uniform(-.018,.018)))
            pts.append((.5-w*t*.83,y-.04*(1-t)+rng.uniform(-.01,.02)))
        pts.append((.5,y+.045))
        for j in range(6,-1,-1):
            t=j/6
            pts.append((.5+w*t*.86,y-.04*(1-t)+rng.uniform(-.012,.02)))
            pts.append((.5+w*t,y-.10*(1-t)+rng.uniform(-.018,.018)))
        c=tuple(int(v) for v in np.clip(np.array([46,77,49])+k*1.2,0,255))+(255,)
        d.polygon([(int(x*size),int(yy*size)) for x,yy in pts],fill=c)
    im.save(out/"conifer-impostor.png")

def ground_cover_instances(labels,span,route,road_width,heights,step,sample_surface,footprints,limit=20000,road_footprint=None):
    """Restrict deterministic grass tufts to near-road non-water, non-building pixels."""
    rng=np.random.default_rng(91243)
    d=np.r_[0,np.cumsum(np.linalg.norm(np.diff(route,axis=0),axis=1))]
    if d[-1]<1:return []
    stations=np.arange(0,d[-1],.72)
    p=np.column_stack([np.interp(stations,d,route[:,k]) for k in range(2)])
    tangent=np.gradient(p,axis=0);tangent/=np.maximum(np.linalg.norm(tangent,axis=1,keepdims=True),1e-8)
    across=np.column_stack([-tangent[:,1],tangent[:,0]])
    offsets=np.r_[np.arange(road_width/2+1.15,22,.85),-np.arange(road_width/2+1.15,22,.85)]
    pts=(p[:,None,:]+across[:,None,:]*offsets[None,:,None]).reshape(-1,2)
    pts+=rng.uniform(-.32,.32,pts.shape);pts=pts[np.all((pts>=0)&(pts<span),axis=1)]
    ids=np.floor(pts/.55).astype(np.int32);_,ind=np.unique(ids,axis=0,return_index=True);pts=pts[np.sort(ind)]
    pix=np.minimum(np.floor(pts/span*labels.shape[0]).astype(int),labels.shape[0]-1);cl=labels[pix[:,1],pix[:,0]]
    mask=np.isin(cl,[CODE[c] for c in ("unknown","grass","heath","scrub","woods","wetland")])
    pts=pts[mask];cl=cl[mask]
    geom=LineString(route);distance=shapely.distance(geom,shapely.points(pts))
    mask=(distance>road_width/2+1.15)&(distance<23)
    if road_footprint is not None:mask&=~shapely.intersects(road_footprint.buffer(1.15),shapely.points(pts))
    if footprints:
        blocked=shapely.union_all([p for p,_ in footprints]).buffer(.5)
        mask&=~shapely.intersects(blocked,shapely.points(pts))
    pts=pts[mask];cl=cl[mask];distance=distance[mask]
    # Detail is most noticeable within the first few metres of verge. Beyond
    # that retain an irregular minority; woodland ground uses sparser grass.
    probability=np.where(distance<road_width/2+5,1.0,np.where(distance<13,.58,.22))
    probability*=np.where(cl==CODE["woods"],.55,1.)
    keep=rng.random(len(pts))<probability
    pts=pts[keep];cl=cl[keep];distance=distance[keep]
    if len(pts)>limit:
        ids=np.argsort(distance*.045+rng.random(len(pts)),kind="stable")[:limit];pts=pts[ids];cl=cl[ids]
    y=sample_surface(heights,pts[:,0],pts[:,1],step)
    dx=sample_surface(heights,np.minimum(pts[:,0]+.5,span),pts[:,1],step)-y
    dz=sample_surface(heights,pts[:,0],np.minimum(pts[:,1]+.5,span),step)-y
    keep=np.hypot(dx,dz)<.5
    pts=pts[keep];cl=cl[keep];y=y[keep]
    h=rng.uniform(.10,.31,len(pts));h*=np.where(np.isin(cl,[CODE["heath"],CODE["scrub"]]),1.4,1)
    a=rng.uniform(0,2*np.pi,len(pts))
    return [[round(float(x),3),round(float(v),3),round(float(z),3),round(float(s),3),round(float(r),4),int(i%3)]
            for i,((x,z),v,s,r) in enumerate(zip(pts,y,h,a))]

def building_meshes(footprints, heights, step, sample_surface, route=None):
    """Batched building proxies. Rectangular footprints get a simple pitched roof;
    irregular/hole-bearing polygons retain a flat triangulated roof. No measured roof.
    """
    from shapely.ops import split
    buckets={name:([],[],[]) for name in ("BuildingsWalls","BuildingsRenderWalls","BuildingsRoofs","BuildingsOpenings")}
    course=LineString(route) if route is not None else None
    def append(name,points,indices,tex=None):
        ps,uv,idx=buckets[name];start=len(ps)
        ps.extend(points);uv.extend(tex if tex is not None else [[p[0]/4,p[2]/4] for p in points])
        idx.extend(start+np.asarray(indices).ravel())
    count=0
    for geom,h in footprints:
        poly=shapely.orient_polygons(geom);ring=np.asarray(poly.exterior.coords)[:-1]
        if len(ring)<3:continue
        ground=sample_surface(heights,ring[:,0],ring[:,1],step)
        bottom=float(np.min(ground))-.2;top=float(np.max(ground))+h
        if top-bottom>100:continue
        # Material and facade layout are art proxies, not a measured inventory.
        seed=int(abs(poly.centroid.x*97+poly.centroid.y*63))
        wall_name="BuildingsRenderWalls" if course is not None and seed%4==0 else "BuildingsWalls"
        near=course is not None and poly.distance(course)<150
        roof_parts=[poly];ridge=None
        rect=poly.minimum_rotated_rectangle
        if not poly.interiors and rect.geom_type=="Polygon" and poly.area/rect.area>.88:
            rc=np.asarray(rect.exterior.coords)[:4];vec=np.roll(rc,-1,axis=0)-rc;lengths=np.linalg.norm(vec,axis=1)
            short=float(lengths.min());long=float(lengths.max())
            if short>=2 and long>=3:
                u=vec[np.argmax(lengths)]/long;v=np.array([-u[1],u[0]]);center=rc.mean(axis=0)
                ridge=(center,v,short/2,min(2.8,short*.27))
                cut=LineString([center-u*(long+1),center+u*(long+1)])
                parts=list(polygon_parts(split(poly,cut)))
                if len(parts)>=2:roof_parts=parts
                else:ridge=None
        def roof_y(points):
            points=np.asarray(points)
            if ridge is None:return np.full(len(points),top)
            center,v,half,rise=ridge
            return top+rise*np.clip(1-np.abs((points-center)@v)/half,0,1)
        for part in roof_parts:
            for tri in shapely.constrained_delaunay_triangles(part).geoms:
                xy=np.asarray(tri.exterior.coords)[:3]
                cross=(xy[1,0]-xy[0,0])*(xy[2,1]-xy[0,1])-(xy[1,1]-xy[0,1])*(xy[2,0]-xy[0,0])
                if abs(cross)<1e-10:continue
                if cross>0:xy=xy[[0,2,1]]
                roof_uv=None
                if ridge is not None:
                    center,v,_,_=ridge;u=np.array([v[1],-v[0]])
                    roof_uv=np.column_stack([xy@u,xy@v])/4
                append("BuildingsRoofs",np.column_stack([xy[:,0],roof_y(xy),xy[:,1]]),[0,1,2],roof_uv)
        for r in [poly.exterior,*poly.interiors]:
            for edge_no,(a,b) in enumerate(zip(r.coords[:-1],r.coords[1:])):
                a=np.asarray(a);b=np.asarray(b)
                edge=b-a;length=float(np.linalg.norm(edge))
                if near and r==poly.exterior and length>=2.5 and top-bottom>=2.5:
                    tangent=edge/length;outward=np.array([tangent[1],-tangent[0]])*.025
                    # Doors/windows as thin opaque facade panels, not geometry for interiors.
                    slots=max(1,min(8,int(length/2.8)))
                    floors=max(1,min(3,int((top-float(np.max(ground)))/2.8)))
                    eave_ground=float(np.max(sample_surface(heights,np.array([a[0],b[0]]),np.array([a[1],b[1]]),step)))
                    for floor in range(floors):
                        for slot in range(slots):
                            door=(floor==0 and edge_no==seed%max(1,len(r.coords)-1) and slot==slots//2)
                            width=.95 if door else min(1.1,length/(slots+1)*.60)
                            panel_h=2.05 if door else 1.15
                            base_y=eave_ground+.06 if door else eave_ground+.84+floor*2.7
                            center=length*(slot+1)/(slots+1)
                            if center-width/2<.3 or center+width/2>length-.3 or base_y+panel_h>top-.22:continue
                            aa=a+tangent*(center-width/2)+outward;bb=a+tangent*(center+width/2)+outward
                            # Atlas UV origin top-left; bottom vertices use v near 1.
                            u0,u1=(.525,.978) if door else (.022,.478)
                            append("BuildingsOpenings",[[aa[0],base_y,aa[1]],[bb[0],base_y,bb[1]],
                                   [bb[0],base_y+panel_h,bb[1]],[aa[0],base_y+panel_h,aa[1]]],
                                   [0,2,1,0,3,2],[[u0,.98],[u1,.98],[u1,.02],[u0,.02]])
                pairs=[(a,b)]
                if ridge is not None:
                    center,v,_,_=ridge;da=float((a-center)@v);db=float((b-center)@v)
                    if da*db<-1e-10:
                        mid=a+(b-a)*da/(da-db);pairs=[(a,mid),(mid,b)]
                for a,b in pairs:
                    d=float(np.linalg.norm(a-b))
                    if d<1e-5:continue
                    ya,yb=roof_y([a,b]);u0=float(np.dot(a,(b-a)/d))/4;u1=u0+d/4
                    append(wall_name,[[a[0],bottom,a[1]],[b[0],bottom,b[1]],
                                            [b[0],yb,b[1]],[a[0],ya,a[1]]],
                           [0,2,1,0,3,2],[[u0,bottom/4],[u1,bottom/4],[u1,yb/4],[u0,ya/4]])
        count+=1
    colors={"BuildingsWalls":[.40,.38,.32,1],"BuildingsRenderWalls":[.65,.61,.53,1],"BuildingsRoofs":[.115,.13,.14,1],"BuildingsOpenings":[.4,.4,.4,1]}
    meshes=[(name,(np.asarray(p),np.asarray(uv),np.asarray(idx)),colors[name])
            for name,(p,uv,idx) in buckets.items() if p]
    return meshes,count

WOODLAND_BANDS=((0,70,4.2),(70,180,7.4),(180,520,12.5))

def woodland_instances(labels,span,route,road_width,heights,step,sample_surface,footprints,max_trees=4200,wood_types=None,road_footprint=None):
    """Mapped wood only; close canopy density, increasingly coarse distant proxies."""
    rng=np.random.default_rng(28817);size=labels.shape[0]
    if not np.any(labels==CODE["woods"]):return []
    geom=LineString(route)
    blocked=shapely.union_all([p for p,_ in footprints]).buffer(2) if footprints else None
    road_blocked=road_footprint.buffer(3) if road_footprint is not None else None
    rows=[]
    for near,far,spacing in WOODLAND_BANDS:
        z,x=np.mgrid[spacing/2:span:spacing,spacing/2:span:spacing]
        points=np.column_stack([x.ravel(),z.ravel()])+rng.uniform(-spacing*.32,spacing*.32,(x.size,2))
        points=points[np.all((points>=0)&(points<span),axis=1)]
        pix=np.floor(points*size/span).astype(int)
        points=points[labels[pix[:,1],pix[:,0]]==CODE["woods"]]
        if not len(points):continue
        qp=shapely.points(points);dist=shapely.distance(geom,qp)
        keep=(dist>road_width/2+3)&(dist>=near)&(dist<far)
        if blocked is not None:keep&=~shapely.intersects(blocked,qp)
        if road_blocked is not None:keep&=~shapely.intersects(road_blocked,qp)
        points=points[keep];dist=dist[keep]
        if not len(points):continue
        y=sample_surface(heights,points[:,0],points[:,1],step)
        dx=sample_surface(heights,np.minimum(points[:,0]+1,span),points[:,1],step)-y
        dz=sample_surface(heights,points[:,0],np.minimum(points[:,1]+1,span),step)-y
        keep=np.hypot(dx,dz)<.85
        points=points[keep];dist=dist[keep];y=y[keep]
        h=rng.uniform(11.,20.,len(points));rot=rng.uniform(0,2*np.pi,len(points))
        # Coarser distant models represent groups, not individual measured trees.
        variant=rng.integers(0,3,len(points))
        pix=np.clip(np.floor(np.round(points,3)*size/span).astype(int),0,size-1)
        typ=wood_types[pix[:,1],pix[:,0]] if wood_types is not None else np.zeros(len(points),np.uint8)
        variant=[tree_variant(x,z,k,t) for (x,z),k,t in zip(points,variant,typ)]
        for (x,z),v,a,r,k,m in zip(points,y,h,rot,variant,dist):
            rows.append((float(m),[round(float(x),3),round(float(v),3),round(float(z),3),
                         round(float(a),3),round(float(r),4),int(k)]))
    rows.sort(key=lambda r:r[0])
    return [row for _,row in rows[:max_trees]]

def build_context(crs,west,north,span,route,road_width,heights,step,out,sample_surface,options=None,size=2048,synthetic=False,road_footprint=None,art_origin=(0.,0.),road_lines=None,road_styles=None):
    options=options if options is not None else extract_bbox(crs,[west,north-span,west+span,north],True)
    merged,footprints,stats=collect(options,crs,west,north,span)
    labels=paint_map(merged,span,size)
    save_material_maps(labels,out,span,art_origin);detail_maps(out)
    meshes,count=building_meshes(footprints,heights,step,sample_surface,route)
    wood_types=paint_wood_types(merged,labels,span)
    trees=woodland_instances(labels,span,route,road_width,heights,step,sample_surface,footprints,wood_types=wood_types,road_footprint=road_footprint)
    wood_hist={kind:int(np.count_nonzero((wood_types==value)&(labels==CODE["woods"]))) for kind,value in WOOD_TYPE.items()}
    proxy_hist={"broadleaf":sum(r[5]<3 for r in trees),"conifer":sum(r[5]>=3 for r in trees)}
    proxy_source=Counter()
    for r in trees:
        x,z=np.clip(np.floor(np.array([r[0],r[2]])*size/span).astype(int),0,size-1)
        proxy_source[next(k for k,v in WOOD_TYPE.items() if v==wood_types[z,x])]+=1
    ground=ground_cover_instances(labels,span,route,road_width,heights,step,sample_surface,footprints,road_footprint=road_footprint)
    from world_builder.water import lake_planes
    water,levels=lake_planes(merged.get("water"),heights,step,route,road_width,synthetic,road_footprint=road_footprint)
    meshes.extend(water)
    roadside_qa=None
    if road_lines is not None and road_styles is not None:
        from world_builder.roadside import roadside
        verge_meshes,roadside_qa=roadside(road_lines,road_styles,route,road_footprint,labels,CODE,span,heights,step,sample_surface,footprints,art_origin)
        meshes.extend(verge_meshes)
    openings=sum(len(m[1][2])//6 for m in meshes if m[0]=="BuildingsOpenings")
    # Build enough artefact provenance for later engine comparisons.
    files=["terrain-color.jpg","terrain-roughness.png","landcover-class.png","terrain-detail-normal.png","water-normal.png","foliage.png","tree-impostor.png","needle-foliage.png","conifer-impostor.png"]+ART_FILES
    hist=np.bincount(labels.ravel(),minlength=len(CLASSES))
    context={"source":"baked OpenMapTiles / OpenStreetMap","tiles":options["tileSources"],
             "class_ids":CODE,"map_size":size,"class_pixels":{c:int(hist[i]) for c,i in CODE.items()},
             "mapped_fraction":float(1-hist[0]/labels.size),
             "feature_counts":stats,"roadside":roadside_qa,"building_proxies":count,"building_openings_proxies":openings,"tree_proxies":len(trees),"tree_types":proxy_hist,"wood_type_pixels":wood_hist,"tree_type_source_counts":dict(proxy_source),"trees":trees,"ground_cover":ground,"ground_cover_proxies":len(ground),"lake_levels":levels,"woodland_bands":[list(b) for b in WOODLAND_BANDS],
             "texture_sha256":{f:hashlib.sha256((out/f).read_bytes()).hexdigest() for f in files},
             "limitations":["Mapped horizontal footprint/class only. Unknown cover is generic visual base, not mapped grass.",
                            "Lake planes conditional on flat DTM interior QA; otherwise mapped draped material. Stream width assumed 1.5 m. No surveyed water level or hydraulic model.",
                            "Buildings have simple pitched/flat roof proxies and generalized render_height with 5 m fallback; stone/render walls, slate and openings are unmapped artistic approximations.",
                            "Woodland trees are deterministic visual proxies inside mapped wood; denser 4.2m / 7.4m / 12.5m spacing by route distance bands; distant proxies approximate groups. Placement, height and species not measured. Explicit leaf_type used where available; untyped woods receive deterministic artistic patch mix, not measured species.",
                            "Original procedural textures and verge/foliage artwork, not scanned PBR assets or aerial photography. Road wear and roadside walls/hedges are artistic proxies; no surveyed pavement or barrier inventory."]}
    return context,meshes
