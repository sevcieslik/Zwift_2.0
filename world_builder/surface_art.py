"""Original procedural detail maps. Colours/materials/markings are artistic,
not an orthophoto, surveyed pavement condition, or building facade inventory."""
import numpy as np
from PIL import Image, ImageDraw

ROAD_REPEAT_M=24.0

def corridor_uv(coords, route, width, repeat_m=ROAD_REPEAT_M):
    """Nearest-segment lateral distance / chainage; never changes geometry.
    U runs across width, V follows geometric centreline at metre scale.
    At overlapping route sections nearest segment wins; geometry QA unchanged.
    """
    return network_uv(coords,[route],width,repeat_m)

def network_uv(coords,lines,width,repeat_m=ROAD_REPEAT_M):
    """Nearest mapped segment; independent chainage per contiguous map line.
    No implicit segment between separate road lines. Junction UVs are approximate.
    """
    coords=np.asarray(coords,dtype=float)
    from world_builder.road_network import widths_for
    starts=[];deltas=[];lens=[];chains=[];segment_widths=[]
    for route,w in zip(lines,widths_for(lines,width)):
        route=np.asarray(route,dtype=float)
        delta=np.diff(route,axis=0);lengths=np.linalg.norm(delta,axis=1)
        if not len(lengths):continue
        starts.append(route[:-1]);deltas.append(delta);lens.append(lengths);segment_widths.append(np.full(len(lengths),w))
        chains.append(np.r_[0.,np.cumsum(lengths[:-1])])
    if not starts:raise ValueError("Empty road network")
    start,delta,lengths,chain=map(np.concatenate,(starts,deltas,lens,chains))
    valid=lengths>1e-8
    if not valid.any() or repeat_m<=0:raise ValueError("Invalid corridor UV parameters")
    start,delta,lengths,chain=start[valid],delta[valid],lengths[valid],chain[valid]
    segment_widths=np.concatenate(segment_widths)[valid]
    out=[]
    for p in np.array_split(coords,max(1,int(np.ceil(len(coords)/256)))):
        diff=p[:,None,:]-start
        t=np.clip(np.sum(diff*delta,axis=2)/lengths**2,0,1)
        residual=diff-t[:,:,None]*delta
        i=np.argmin(np.sum(residual**2,axis=2),axis=1);j=np.arange(len(p))
        v=residual[j,i];d=delta[i];n=lengths[i]
        lateral=(d[:,0]*v[:,1]-d[:,1]*v[:,0])/n
        out.append(np.column_stack([np.clip(.5+lateral/segment_widths[i],0,1),(chain[i]+t[j,i]*n)/repeat_m]))
    return np.concatenate(out,axis=0)

def _normal(h,path,strength,wrap_x=True):
    # V wraps; across-road U clamps when required.
    dx=np.roll(h,-1,1)-np.roll(h,1,1) if wrap_x else np.gradient(h,axis=1)*2
    dy=np.roll(h,-1,0)-np.roll(h,1,0)
    n=np.stack([-dx*strength,dy*strength,np.ones_like(h)],axis=-1)
    n/=np.linalg.norm(n,axis=-1,keepdims=True)
    Image.fromarray(np.rint((n+1)*127.5).astype(np.uint8)).save(path)

def _rgb(gray,tint):
    return np.clip(gray[...,None]*np.asarray(tint),0,255).astype(np.uint8)

def road_maps(out,noise,size=1024):
    """24 m periodic V, bounded U. Markings are separate geometry; no surveyed defects."""
    rng=np.random.default_rng(39041)
    # About 5:1 aspect in world metres; use a rectangular map to avoid
    # stretching aggregate along the 24m chainage repeat.
    width=max(16,size//4)
    u=(np.arange(width,dtype=np.float32)+.5)[None,:]/width
    v=np.arange(size,dtype=np.float32)[:,None]/size*2*np.pi
    grain=rng.random((size,width),dtype=np.float32)
    coarse=noise(rng,size,9)[:,:width];fine=noise(rng,size,128)[:,:width];small=noise(rng,size,256)[:,:width]
    tracks=np.exp(-((u-.27)/.115)**2)+np.exp(-((u-.73)/.115)**2)
    wear=tracks*(.55+.45*np.cos(v*2+.65))
    edge=np.exp(-np.minimum(u,1-u)/.033)*(.70+.30*np.sin(v*13+coarse*3))
    # Variation without fabricated potholes or crisp repetitive fake markings.
    base=118+(coarse-.5)*5+(fine-.5)*9+(small-.5)*13+(grain-.5)*16+wear*5+edge*4
    rgb=_rgb(base,[1.012,1,.975])
    rgb=np.clip(rgb.astype(float)+edge[...,None]*np.array([9,7,1]),0,255).astype(np.uint8)
    Image.fromarray(rgb).save(out/"road-corridor-color.png")
    _normal(.12*coarse+.35*fine+.33*small+.20*grain,out/"road-corridor-normal.png",.65,False)
    rough=np.clip(218+20*edge-19*wear+(fine-.5)*14,0,255).astype(np.uint8)
    Image.fromarray(rough).save(out/"road-corridor-roughness.png")
    # Full-width underlying verge: only outer 0.75m each side visible. Soft
    # irregular alpha edge merges into terrain. U stays clamped to prevent seams.
    dist=np.minimum(u,1-u)
    edge_line=.018+.010*np.sin(v*19+.5)+.007*np.cos(v*37)
    alpha=np.clip((dist-edge_line)/.045,0,1)
    soil=87+(coarse-.5)*35+(fine-.5)*32+(small-.5)*34+(grain-.5)*38
    verge=_rgb(soil,[1.16,1.08,.88])
    green=(1-np.clip(dist/.13,0,1))*(.55+.45*fine)
    verge=np.clip(verge.astype(float)*(1-green[...,None]*.48)+green[...,None]*np.array([29,38,14]),0,255).astype(np.uint8)
    Image.fromarray(np.dstack([verge,np.rint(alpha*255).astype(np.uint8)])).save(out/"verge-corridor.png")
    _normal(.15*coarse+.45*fine+.25*small+.15*grain,out/"verge-corridor-normal.png",2.2,False)

def architecture_maps(out,noise,size=512):
    """4m-wide tileable stone/rough render/slate. Openings use opaque atlas."""
    rng=np.random.default_rng(4902)
    fine=noise(rng,size,96);coarse=noise(rng,size,18);grain=rng.random((size,size),dtype=np.float32)
    # Staggered irregular masonry courses; wrap each row so tiling is seamless.
    yy,xx=np.mgrid[:size,:size]
    y=yy/size*14
    course=np.floor(y).astype(int);fy=y-course
    jitter=rng.uniform(-.12,.12,14)
    x=xx/size*8+(.5*(course%2))+jitter[course]+.06*np.sin(yy/size*2*np.pi*7)
    bx=np.floor(x).astype(int);fx=x-bx
    mortar=(np.minimum(fy,1-fy)<.065)|(np.minimum(fx,1-fx)<.05)
    palette=rng.uniform(-24,24,(14,8));stone=123+palette[course,bx%8]+(fine-.5)*20+(coarse-.5)*17+(grain-.5)*13
    rgb=_rgb(np.where(mortar,92,stone),[1.035,1.01,.92]);Image.fromarray(rgb).save(out/"wall-stone-color.png")
    _normal(np.where(mortar,.05,.65)+.22*fine+.12*grain,out/"wall-stone-normal.png",2.5)
    render=177+(coarse-.5)*24+(fine-.5)*19+(grain-.5)*9
    Image.fromarray(_rgb(render,[1.055,1.02,.93])).save(out/"wall-render-color.png")
    _normal(.55*fine+.45*grain,out/"wall-render-normal.png",.8)
    sy=yy/size*20;row=np.floor(sy).astype(int);yf=sy-row
    sx=xx/size*13+.5*(row%2);col=np.floor(sx).astype(int);xf=sx-col
    tiles=rng.uniform(-12,12,(20,13))
    slate=73+tiles[row,col%13]+(fine-.5)*13+(grain-.5)*9
    seam=(yf<.065)|(np.minimum(xf,1-xf)<.033)
    rgb=_rgb(np.where(seam,slate*.67,slate),[.92,.99,1.08]);Image.fromarray(rgb).save(out/"roof-slate-color.png")
    _normal(np.where(seam,.16,.62)+.13*fine,out/"roof-slate-normal.png",2.1)
    # Original opaque panels (window left; timber door right), procedural shading.
    atlas=Image.new("RGB",(512,512),(115,108,92));d=ImageDraw.Draw(atlas)
    # Window: stone surround, recessed pane, subtle sky reflection, muntins, sill.
    d.rectangle((10,10,246,502),fill=(113,113,106))
    d.rectangle((22,22,234,477),fill=(39,40,35))
    d.rectangle((30,33,226,465),fill=(205,202,182))
    for j in range(420):
        f=j/419;col=(int(65+18*(1-f)),int(78+24*(1-f)),int(81+29*(1-f)))
        d.line((40,41+j,216,41+j),fill=col,width=1)
    d.polygon([(40,65),(183,41),(215,93),(40,183)],fill=(102,120,126))
    d.rectangle((122,36,134,465),fill=(192,190,173));d.rectangle((36,220,220,231),fill=(192,190,173))
    d.rectangle((10,478,246,496),fill=(167,165,151))
    # Door: faded brown painted planks and surround.
    d.rectangle((266,10,502,502),fill=(116,111,101));d.rectangle((281,16,487,502),fill=(47,42,34))
    d.rectangle((290,25,479,502),fill=(87,73,51))
    for x in range(304,480,30):
        d.line((x,30,x,500),fill=(55,48,37),width=3)
    for y in (70,276,455):d.rectangle((293,y,476,y+14),fill=(105,91,65))
    d.ellipse((450,260,463,273),fill=(169,143,90));atlas.save(out/"building-openings.png")

def roadside_maps(out,noise,size=512):
    rng=np.random.default_rng(8904)
    # Original dry-stone pattern: irregular staggered slabs, dark joints,
    # muted slate-grey and green lichen. Tile edges wrap.
    y,x=np.mgrid[:size,:size]
    coarse=noise(rng,size,20);fine=noise(rng,size,130)
    yy=y/size*12+.12*np.sin(x/size*2*np.pi*4)+.18*(coarse-.5)
    row=np.floor(yy).astype(int);fy=yy-row
    xx=x/size*10+.43*(row%2)+.19*np.sin(y/size*2*np.pi*3)+.3*(coarse-.5)
    col=np.floor(xx).astype(int);fx=xx-col
    mortar=(np.minimum(fy,1-fy)<.075)|(np.minimum(fx,1-fx)<.045)
    tone=rng.uniform(-24,24,(12,10))[row%12,col%10]
    height=np.where(mortar,.05,.36+.5*fine)
    grey=np.where(mortar,51,112+tone+24*(fine-.5)+18*(coarse-.5))
    rgb=_rgb(grey,[1.01,1.025,1.0])
    Image.fromarray(rgb).save(out/"roadside-stone.png")
    _normal(height,out/"roadside-stone-normal.png",2.4)
    # Dense leaf clumps, not a solid single-colour green wall.
    leaf=noise(rng,size,100);clump=noise(rng,size,26)
    grey=50+38*clump+26*leaf
    Image.fromarray(_rgb(grey,[.66,1.05,.43])).save(out/"roadside-hedge.png")

ART_FILES=["roadside-stone.png","roadside-stone-normal.png","roadside-hedge.png","road-corridor-color.png","road-corridor-normal.png","road-corridor-roughness.png","verge-corridor.png","verge-corridor-normal.png","wall-stone-color.png","wall-stone-normal.png","wall-render-color.png","wall-render-normal.png","roof-slate-color.png","roof-slate-normal.png","building-openings.png"]
