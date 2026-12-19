"""Visual corridor grading; not an engineered longitudinal or cross-section survey."""
import numpy as np
import shapely
from shapely.geometry import LineString
from shapely.ops import substring

MAX_CUT_FILL_M=2.0

def smooth_profile(s,y):
    # Local linear regression preserves genuine constant gradients; the
    # endpoints stay anchored. Short sections and sharp DTM noise are bounded.
    out=y.copy()
    for i,t in enumerate(s):
        lo=np.searchsorted(s,t-24);hi=np.searchsorted(s,t+24,side="right")
        x=s[lo:hi]-t;w=np.exp(-.5*(x/8)**2)
        a=w.sum();b=np.dot(w,x);c=np.dot(w,x*x)
        den=a*c-b*b
        if den>1e-10:
            out[i]=(c*np.dot(w,y[lo:hi])-b*np.dot(w*x,y[lo:hi]))/den
    blend=np.clip(np.minimum(s,s[-1]-s)/12,0,1)
    return y+(out-y)*blend

def condition_terrain(grid,step,lines,styles,footprint,sample):
    geoms=[LineString(l) for l in lines]
    tree=shapely.STRtree(geoms)
    widths=np.array([s["width_m"] for s in styles])
    holds=np.array([s["grade_hold"] for s in styles],dtype=bool)
    # All vertices under the road triangles must participate; blend back to
    # the untouched DTM over the verge instead of letting asphalt float.
    pad=step*np.sqrt(2);fade=8.
    z,x=np.indices(grid.shape,dtype=float);x*=step;z*=step
    mask=shapely.intersects_xy(footprint.buffer(pad+fade+0.1),x,z)
    ij=np.where(mask)
    xy=np.column_stack([x[ij],z[ij]])
    if not len(xy):return grid.copy(),{"changed_vertices":0,"max_change_m":0.}
    pts=shapely.points(xy);nearest=tree.nearest(pts)
    d=shapely.distance(np.asarray(geoms,dtype=object)[nearest],pts)
    target=grid[ij].astype(float).copy()
    before=[];after=[]
    for i,g in enumerate(geoms):
        if holds[i] or g.length<4:continue
        s=np.linspace(0,g.length,max(3,int(np.ceil(g.length/2))+1))
        stations=shapely.get_coordinates(shapely.line_interpolate_point(g,s))
        raw=sample(grid,stations[:,0],stations[:,1],step)
        grade=smooth_profile(s,raw)
        before.extend(np.diff(raw,n=2));after.extend(np.diff(grade,n=2))
        sel=np.flatnonzero(nearest==i)
        if not len(sel):continue
        pos=shapely.line_locate_point(g,pts[sel])
        target[sel]=np.interp(pos,s,grade)-.015*np.minimum(d[sel],widths[i]/2)
    weight=np.clip(1-(d-widths[nearest]/2-pad)/fade,0,1)
    weight=weight*weight*(3-2*weight);weight[holds[nearest]]=0
    # Do not modify a grade-held structure's terrain envelope even when a
    # different non-held road is nearest.
    if holds.any():
        protected=shapely.union_all([g.buffer(w/2+pad) for g,w,h in zip(geoms,widths,holds) if h])
        weight[shapely.intersects(protected,pts)]=0
    requested=(target-grid[ij])*weight
    delta=np.clip(requested,-MAX_CUT_FILL_M,MAX_CUT_FILL_M)
    result=grid.copy();result[ij]+=delta
    return result,{"changed_vertices":int(np.count_nonzero(abs(delta)>1e-5)),
                   "max_change_m":float(np.max(abs(delta))),"capped_vertices":int(np.count_nonzero(abs(requested)>MAX_CUT_FILL_M)),
                   "profile_second_difference_rms_before_m":float(np.sqrt(np.mean(np.square(before)))) if before else 0.,
                   "profile_second_difference_rms_target_m":float(np.sqrt(np.mean(np.square(after)))) if after else 0.,
                   "held_lines":int(holds.sum()),"method":"local linear grade, 24m radius, 8m verge blend; visual only"}

def marking_lines(lines,styles,route):
    """Illustrative rural dashed centreline, only near the replay corridor.
    Avoid every mapped line end (including junctions) and grade holds."""
    corridor=LineString(route).buffer(85)
    out=[]
    for line,style in zip(lines,styles):
        if not style["centre_marking"]:continue
        g=LineString(line)
        if not g.intersects(corridor):continue
        for d in np.arange(10,max(10,g.length-13),9):
            dash=substring(g,float(d),float(d+3))
            if dash.within(corridor):out.append(np.asarray(dash.coords))
    return out
