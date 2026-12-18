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
from shapely.ops import transform
from rasterio.features import rasterize
from rasterio.transform import Affine
from pyproj import Transformer
from PIL import Image
from world_builder.osm_alignment import extract_bbox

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
        g=transform(local,g).intersection(domain)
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

def save_material_maps(labels, out):
    """Make a deterministic non-photographic base color and roughness map."""
    size=labels.shape[0]
    rng=np.random.default_rng(18621)
    variation=(random_field(rng,32,size)*0.32+random_field(rng,128,size)*0.19+
               random_field(rng,512,size)*0.10+(rng.random(labels.shape,dtype=np.float32)-0.5)*0.06)
    # Water should not acquire the same land mottling.
    wet=np.isin(labels,[CODE["water"],CODE["stream_proxy"]])
    variation[wet]*=0.13
    rgb=PALETTE[labels]*(1+variation[...,None])
    Image.fromarray(np.clip(rgb,0,255).astype(np.uint8)).save(out/"terrain-color.jpg",quality=92,subsampling=0)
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

def detail_maps(out,size=256):
    rng=np.random.default_rng(341)
    coarse=periodic_noise(rng,size,16)
    fine=periodic_noise(rng,size,128)
    grain=rng.random((size,size),dtype=np.float32)
    height=0.65*coarse+0.25*fine+0.1*grain
    def normal(h, file, strength):
        dx=(np.roll(h,-1,1)-np.roll(h,1,1))*strength
        dy=(np.roll(h,-1,0)-np.roll(h,1,0))*strength
        n=np.stack([-dx,dy,np.ones_like(h)],axis=-1)
        n/=np.linalg.norm(n,axis=-1,keepdims=True)
        Image.fromarray(np.rint((n+1)*127.5).astype(np.uint8)).save(out/file)
    normal(height,"terrain-detail-normal.png",2.5)
    aggregate=(0.55*fine+0.45*grain)
    gray=57+(aggregate-0.5)*40+(coarse-0.5)*11
    road=np.stack([gray*1.02,gray,gray*0.96],axis=-1)
    Image.fromarray(np.clip(road,0,255).astype(np.uint8)).save(out/"road-color.png")
    normal(aggregate,"road-normal.png",1.25)

def building_meshes(footprints, heights, step, sample_surface):
    """Batched extruded map footprints, simple flat roofs, all heights proxies."""
    buckets={"BuildingsWalls":([],[],[]),"BuildingsRoofs":([],[],[])}
    def append(name,points,indices):
        ps,uv,idx=buckets[name]
        start=len(ps);ps.extend(points);uv.extend([[p[0]/4,p[2]/4] for p in points])
        idx.extend(start+np.asarray(indices).ravel())
    count=0
    for geom,h in footprints:
        poly=shapely.orient_polygons(geom)
        ring=np.asarray(poly.exterior.coords)[:-1]
        if len(ring)<3:continue
        ground=sample_surface(heights,ring[:,0],ring[:,1],step)
        bottom=float(np.min(ground))-0.2;top=float(np.max(ground))+h
        if top-bottom>100:continue
        for tri in shapely.constrained_delaunay_triangles(poly).geoms:
            xy=np.asarray(tri.exterior.coords)[:3]
            cross=(xy[1,0]-xy[0,0])*(xy[2,1]-xy[0,1])-(xy[1,1]-xy[0,1])*(xy[2,0]-xy[0,0])
            if abs(cross)<1e-10:continue
            if cross>0:xy=xy[[0,2,1]]
            append("BuildingsRoofs",np.column_stack([xy[:,0],np.full(3,top),xy[:,1]]),[0,1,2])
        for r in [poly.exterior,*poly.interiors]:
            for a,b in zip(r.coords[:-1],r.coords[1:]):
                if np.linalg.norm(np.asarray(a)-b)<1e-5:continue
                append("BuildingsWalls",[[a[0],bottom,a[1]],[b[0],bottom,b[1]],
                                         [b[0],top,b[1]],[a[0],top,a[1]]],[0,2,1,0,3,2])
        count+=1
    colors={"BuildingsWalls":[0.40,0.38,0.32,1],"BuildingsRoofs":[0.115,0.13,0.14,1]}
    meshes=[(name,(np.asarray(p),np.asarray(uv),np.asarray(idx)),colors[name])
            for name,(p,uv,idx) in buckets.items() if p]
    return meshes,count

def woodland_instances(labels,span,route,road_width,heights,step,sample_surface,footprints,max_trees=1500):
    """Deterministic proxy tree placements only inside mapped wooded pixels."""
    rng=np.random.default_rng(28817);size=labels.shape[0];spacing=8
    if not np.any(labels==CODE["woods"]):return []
    # Candidate positions in metres; jittered coarse grid avoids regular rows.
    z,x=np.mgrid[4:span:spacing,4:span:spacing]
    points=np.column_stack([x.ravel(),z.ravel()])+rng.uniform(-3.1,3.1,(x.size,2))
    points=np.clip(points,0,span-1e-4)
    ix=np.floor(points[:,0]*size/span).astype(int)
    iz=np.floor(points[:,1]*size/span).astype(int)
    points=points[labels[iz,ix]==CODE["woods"]]
    if not len(points):return []
    geom=LineString(route);qp=shapely.points(points)
    dist=shapely.distance(geom,qp)
    keep=(dist>road_width/2+3)&(dist<=320)
    if footprints:
        blocked=shapely.union_all([p for p,_ in footprints]).buffer(2)
        keep&=~shapely.intersects(blocked,qp)
    points=points[keep]
    # Preserve closer trees if capped, rather than random truncation.
    dist=dist[keep];order=np.argsort(dist,kind="stable")[:max_trees]
    points=points[order]
    if not len(points):return []
    y=sample_surface(heights,points[:,0],points[:,1],step)
    # Do not plant on extremely steep faces; height and species are proxies.
    dx=sample_surface(heights,np.clip(points[:,0]+1,0,span),points[:,1],step)-y
    dz=sample_surface(heights,points[:,0],np.clip(points[:,1]+1,0,span),step)-y
    keep=np.hypot(dx,dz)<0.85
    points=points[keep];y=y[keep]
    heights_proxy=rng.uniform(6.5,13.5,len(points));rot=rng.uniform(0,2*np.pi,len(points))
    return [[round(float(x),3),round(float(h),3),round(float(z),3),
             round(float(s),3),round(float(a),4),int(i%3)]
            for i,((x,z),h,s,a) in enumerate(zip(points,y,heights_proxy,rot))]

def build_context(crs,west,north,span,route,road_width,heights,step,out,sample_surface,options=None,size=2048):
    options=options if options is not None else extract_bbox(crs,[west,north-span,west+span,north],True)
    merged,footprints,stats=collect(options,crs,west,north,span)
    labels=paint_map(merged,span,size)
    save_material_maps(labels,out);detail_maps(out)
    meshes,count=building_meshes(footprints,heights,step,sample_surface)
    trees=woodland_instances(labels,span,route,road_width,heights,step,sample_surface,footprints)
    # Build enough artefact provenance for later engine comparisons.
    files=["terrain-color.jpg","terrain-roughness.png","landcover-class.png","terrain-detail-normal.png","road-color.png","road-normal.png"]
    hist=np.bincount(labels.ravel(),minlength=len(CLASSES))
    context={"source":"baked OpenMapTiles / OpenStreetMap","tiles":options["tileSources"],
             "class_ids":CODE,"map_size":size,"class_pixels":{c:int(hist[i]) for c,i in CODE.items()},
             "mapped_fraction":float(1-hist[0]/labels.size),
             "feature_counts":stats,"building_proxies":count,"tree_proxies":len(trees),"trees":trees,
             "texture_sha256":{f:hashlib.sha256((out/f).read_bytes()).hexdigest() for f in files},
             "limitations":["Mapped horizontal footprint/class only. Unknown cover is generic visual base, not mapped grass.",
                            "Water is draped material, stream centreline buffer has assumed 1.5 m width; no water-level or hydraulic model.",
                            "Buildings are flat-roof extrusions using generalized render_height with 5 m fallback; heights not surveyed.",
                            "Woodland trees are deterministic visual proxies inside mapped wood; placement, height and species not measured.",
                            "Textures are original procedural material approximations, not aerial photography or scanned PBR assets."]}
    return context,meshes
