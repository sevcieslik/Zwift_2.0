import {noise} from '../visual-lab/art.mjs';
import {ridgeRelief} from './designed-art.mjs';
export const HALF_WIDTH=3.05;
export const CROSS_FALL=.018;
const clamp=(v,a=0,b=1)=>Math.min(b,Math.max(a,v));
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t);};
const mix=(a,b,t)=>a+(b-a)*t;
export const LAKE={x:1940,z:930,rx:740,rz:240,y:1.1};
const gauss=(x,z,cx,cz,sx,sz)=>Math.exp(-(((x-cx)/sx)**2)-((z-cz)/sz)**2);
export class DesignedCourse{
  constructor(route){
    this.route=route;this.total=route.total;this.n=route.x.length-1;this.step=route.step;this.base=route.minEle-5;
    this.frames=[];this.bins=new Map();this.cell=120;
    for(let i=0;i<this.n;i++){
      const a=(i+this.n-1)%this.n,b=(i+1)%this.n;
      const dx=route.x[b]-route.x[a],dz=-route.y[b]+route.y[a],l=Math.hypot(dx,dz);
      this.frames.push({x:route.x[i],z:-route.y[i],y:route.ele[i]-this.base,dx:dx/l,dz:dz/l,grade:route.grade[i],d:i*this.step});
    }
    this.frames.push({...this.frames[0],d:this.total});
    for(let i=0;i<this.n;i++){
      const a=this.frames[i],b=this.frames[i+1],p=220;
      for(let x=Math.floor((Math.min(a.x,b.x)-p)/this.cell);x<=Math.floor((Math.max(a.x,b.x)+p)/this.cell);x++)
        for(let z=Math.floor((Math.min(a.z,b.z)-p)/this.cell);z<=Math.floor((Math.max(a.z,b.z)+p)/this.cell);z++){
          const key=x+','+z;if(!this.bins.has(key))this.bins.set(key,[]);this.bins.get(key).push(i);
        }
    }
  }
  wrap(s){return ((s%this.total)+this.total)%this.total;}
  frame(d){
    const s=this.wrap(d),i=Math.min(this.n-1,Math.floor(s/this.step)),t=(s-i*this.step)/this.step,a=this.frames[i],b=this.frames[i+1];
    let dx=mix(a.dx,b.dx,t),dz=mix(a.dz,b.dz,t);const l=Math.hypot(dx,dz)||1;
    return {x:mix(a.x,b.x,t),z:mix(a.z,b.z,t),y:mix(a.y,b.y,t),dx:dx/l,dz:dz/l,grade:mix(a.grade,b.grade,t),d:s};
  }
  // Exact road triangle coordinates: use the same four vertices and
  // diagonal as mesh builder. Do not sample landscape for wheel pose.
  node(i,lateral){
    const f=this.frames[(i+this.n)%this.n];
    return [f.x+f.dz*lateral,f.y-CROSS_FALL*Math.abs(lateral),f.z-f.dx*lateral];
  }
  roadPoint(d,lateral=0){
    const s=this.wrap(d),i=Math.floor(s/this.step),u=(s-i*this.step)/this.step;
    const lo=lateral<0?-HALF_WIDTH:0,hi=lateral<0?0:HALF_WIDTH,v=clamp((lateral-lo)/(hi-lo));
    const a=this.node(i,lo),b=this.node(i+1,lo),c=this.node(i,hi),e=this.node(i+1,hi);
    return u+v<=1?a.map((p,k)=>p+u*(b[k]-p)+v*(c[k]-p)):
      e.map((p,k)=>p+(1-u)*(c[k]-p)+(1-v)*(b[k]-p));
  }
  // Height of the actual indexed asphalt triangle at a world (x,z).
  roadHeightAt(x,z,d){
    const station=Math.floor(this.wrap(d)/this.step);
    const hit=(a,b,c)=>{
      const ux=b[0]-a[0],uz=b[2]-a[2],vx=c[0]-a[0],vz=c[2]-a[2],det=ux*vz-uz*vx;
      const px=x-a[0],pz=z-a[2],u=(px*vz-pz*vx)/det,v=(ux*pz-uz*px)/det;
      return u>=-1e-7&&v>=-1e-7&&u+v<=1+1e-7?a[1]+u*(b[1]-a[1])+v*(c[1]-a[1]):NaN;
    };
    for(let j=-2;j<=2;j++)for(const [lo,hi] of [[-HALF_WIDTH,0],[0,HALF_WIDTH]]){
      const i=station+j,a=this.node(i,lo),b=this.node(i+1,lo),c=this.node(i,hi),e=this.node(i+1,hi);
      const y=hit(a,b,c);if(Number.isFinite(y))return y;
      const z=hit(b,e,c);if(Number.isFinite(z))return z;
    }
    return NaN;
  }
  pose(d,lateral=1.35,scale=1){
    const p=this.roadPoint(d,lateral),f=this.frame(d),rear=-.408*scale,front=.585*scale,axle=.335*scale,radius=.3355*scale;
    let grade=f.grade,hr=p[1],hf=p[1];
    for(let i=0;i<3;i++){
      const a=Math.atan(grade),sample=s=>{
        const offset=s*Math.cos(a)-axle*Math.sin(a);
        return this.roadHeightAt(p[0]+f.dx*offset,p[2]+f.dz*offset,d);
      };
      hr=sample(rear);hf=sample(front);
      if(!Number.isFinite(hr)||!Number.isFinite(hf))return {d:this.wrap(d),p,dx:f.dx,dz:f.dz,grade:f.grade};
      grade=(hf-hr)/((front-rear)*Math.cos(a));
    }
    const a=Math.atan(grade),y=(hr+hf)/2+radius-axle*Math.cos(a)-(rear+front)/2*Math.sin(a);
    return {d:this.wrap(d),p:[p[0],y,p[2]],dx:f.dx,dz:f.dz,grade};
  }
  atOffset(s,offset){const f=this.frame(s);return {x:f.x+f.dz*offset,z:f.z-f.dx*offset,y:f.y,d:f.d,dx:f.dx,dz:f.dz};}
  nearest(x,z){
    let best=null,ds=Infinity;const candidates=this.bins.get(Math.floor(x/this.cell)+','+Math.floor(z/this.cell))||[];
    for(const i of candidates){const a=this.frames[i],b=this.frames[i+1],dx=b.x-a.x,dz=b.z-a.z,t=clamp(((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz)),px=a.x+dx*t,pz=a.z+dz*t,q=(px-x)**2+(pz-z)**2;
      if(q<ds){ds=q;best={d:(i+t)*this.step,y:mix(a.y,b.y,t),dist:Math.sqrt(q),side:Math.sign((x-px)*dz-(z-pz)*dx)||1};}}
    return best;
  }
  zone(d){return this.route.design.zones.find(z=>this.wrap(d)>=z.start&&this.wrap(d)<z.end)?.biome||'meadow';}
  natural(x,z){
    // Designed mountain masses inside and outside the pass, with asymmetric
    // rock ridges. They are not a raster, and elevations are entirely fictional.
    const g=(cx,cz,sx,sz,h)=>h*gauss(x,z,cx,cz,sx,sz);
    let y=8+g(2550,-1930,1650,1250,635)+g(4750,-900,1350,1000,470)+g(5750,-3400,1200,680,455)
      +g(1170,-1120,890,730,345)+g(4600,-4900,2100,900,510)+g(6900,900,1150,1000,290)
      +g(3500,2050,1700,650,235)+g(-950,-1500,1300,1200,520)+g(4450,-4500,720,790,170)+g(1800,2650,1300,800,190)+g(-1600,1200,800,1400,285);
    const m=noise(x/450,z/430,31),n=noise(x/140,z/160,77),fine=noise(x/48,z/55,91);
    y+=(m-.5)*(40+y*.12)+(n-.5)*(15+y*.055)+(fine-.5)*(5+y*.018);
    y+=ridgeRelief(x,z,y);
    const e=Math.hypot((x-LAKE.x)/LAKE.rx,(z-LAKE.z)/LAKE.rz);
    if(e<1.25)y=mix(LAKE.y-7+8*clamp(e*e),y,smooth(.94,1.25,e));
    return y;
  }
  terrain(x,z,background=false){
    const n=this.nearest(x,z),raw=this.natural(x,z);if(!n||n.dist>220)return raw;
    const d=n.dist,edge=n.y-CROSS_FALL*HALF_WIDTH;
    const ditch=.31*Math.exp(-(((d-4.85)/.83)**2));
    const verge=edge-.12*Math.min(1,Math.max(0,(d-HALF_WIDTH)/1.2))-ditch;
    // Retain engineer-controlled near-road cross-section. Terrain blends
    // only outside the road; the underlying coarse mesh is depressed to
    // prevent terrain triangles cutting through the road at steep bends.
    let y=mix(verge,raw,smooth(5,155,d));
    if(d<HALF_WIDTH)y=n.y-CROSS_FALL*d-.02;
    if(background)y-=4.2*(1-smooth(40,65,d));
    return y;
  }
}
