import * as THREE from 'three';
// Original anatomical surface. Rings share a continuous centreline across
// flexing joints; separate material bands duplicate only the seam vertices.
const lerp=(a,b,t)=>a+(b-a)*t;
const V=(x,y,z)=>new THREE.Vector3(x,y,z);
const LEG=[[0,.094,.106],[.14,.098,.115],[.34,.091,.103],[.55,.078,.086],[.78,.061,.067],[.88,.058,.061],[1,.052,.055],[1.12,.049,.052],[1.28,.057,.068],[1.43,.058,.068],[1.6,.046,.052],[1.78,.034,.041],[2,.028,.031]];
const ARM=[[0,.066,.067],[.13,.065,.073],[.33,.053,.061],[.56,.048,.052],[.72,.043,.045],[1,.036,.040],[1.15,.038,.043],[1.32,.041,.045],[1.52,.036,.040],[1.72,.030,.034],[2,.024,.027]];
function dims(profile,s){
  let i=1;while(i<profile.length-1&&profile[i][0]<s)i++;
  const a=profile[i-1],b=profile[i],k=(s-a[0])/(b[0]-a[0]);return [lerp(a[1],b[1],k),lerp(a[2],b[2],k)];
}
function centre(a,b,c,t,out){
  t=Math.max(0,Math.min(2,t));
  const span=.20;
  if(t<1-span)return out.copy(a).lerp(b,t);
  if(t>1+span)return out.copy(b).lerp(c,t-1);
  // Quadratic blend through the flexion zone; no separate knee sphere.
  const f=(t-(1-span))/(span*2),q=1-f;
  return out.copy(a).multiplyScalar(span*q*q)
    .addScaledVector(b,(1-span)*q*q+2*q*f+(1-span)*f*f).addScaledVector(c,span*f*f);
}
export class AnatomicalLimb{
  constructor(kind,materials,{side=1,segments=20}={}){
    this.kind=kind;this.side=side;this.rings=[];this.profile=kind==='leg'?LEG:ARM;
    const groups=kind==='leg'?[[0,.84,10],[.84,1.43,10],[1.43,2,9]]:[[0,.59,9],[.59,2,19]];
    const pos=[],normal=[],uv=[],idx=[],g=new THREE.BufferGeometry();
    for(const [band,[start,end,n]] of groups.entries()){
      const first=idx.length;
      for(let i=0;i<=n;i++){
        const t=lerp(start,end,i/n),offset=pos.length/3;this.rings.push({t,offset,band});
        for(let k=0;k<=segments;k++){pos.push(0,0,0);normal.push(0,0,1);uv.push(k/segments,i/n);}
        if(i<n)for(let k=0;k<segments;k++){const a=offset+k,b=a+segments+1;idx.push(a,a+1,b,b,a+1,b+1);}
      }
      g.addGroup(first,idx.length-first,band);
    }
    g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('normal',new THREE.Float32BufferAttribute(normal,3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(idx);
    this.mesh=new THREE.Mesh(g,materials);this.mesh.frustumCulled=false;
    this.mesh.castShadow=true;this.segments=segments;
    this.unit=Array.from({length:segments+1},(_,i)=>[Math.sin(i/segments*Math.PI*2),Math.cos(i/segments*Math.PI*2)]);
    for(const ring of this.rings){const [rx,rz]=dims(this.profile,ring.t),sock=this.kind==='leg'&&ring.band===2?1.032:1;ring.rx=rx;ring.rz=rz;ring.sock=sock;}
    this.p=V(0,0,0);this.before=V(0,0,0);this.after=V(0,0,0);this.tan=V(0,0,0);this.forward=V(0,0,0);this.cross=V(0,0,0);
  }
  update(a,b,c){
    const {p,before,after,tan,forward,cross,segments}=this,g=this.mesh.geometry,positions=g.attributes.position,normals=g.attributes.normal;
    for(const {t,offset,rx,rz,sock} of this.rings){
      centre(a,b,c,t,p);centre(a,b,c,t-.012,before);centre(a,b,c,t+.012,after);
      tan.subVectors(after,before).normalize();
      // The lateral axis stays stable through the entire pedal cycle;
      // it does not flip when knee or elbow faces horizontally.
      cross.set(-1,0,0).addScaledVector(tan,tan.x);
      if(cross.lengthSq()<.01)cross.set(0,0,-1).addScaledVector(tan,tan.z);
      cross.normalize();forward.crossVectors(cross,tan).normalize();
      for(let i=0;i<=segments;i++){
        const [s,c]=this.unit[i],k=offset+i;
        const x=cross.x*s*rx*sock+forward.x*c*rz*sock,y=cross.y*s*rx*sock+forward.y*c*rz*sock,z=cross.z*s*rx*sock+forward.z*c*rz*sock;
        positions.setXYZ(k,p.x+x,p.y+y,p.z+z);
        const nx=cross.x*s/rx+forward.x*c/rz,ny=cross.y*s/rx+forward.y*c/rz,nz=cross.z*s/rx+forward.z*c/rz,n=Math.hypot(nx,ny,nz)||1;
        normals.setXYZ(k,nx/n,ny/n,nz/n);
      }
    }
    positions.needsUpdate=true;normals.needsUpdate=true;
  }
}
export function sculptTorso(){
  // Waist, ribcage, broad shoulders and narrow neck, elliptical instead of a lathed tube.
  const profiles=[[0,.127,.093],[.12,.133,.099],[.30,.137,.111],[.48,.148,.120],[.66,.176,.123],[.79,.179,.110],[.88,.144,.089],[.95,.089,.064],[1,.055,.049]];
  const pos=[],uv=[],idx=[],N=32,R=28;
  for(let j=0;j<=R;j++){
    const t=j/R,[rx,rz]=dims(profiles,t);
    for(let i=0;i<=N;i++){
      const a=i/N*2*Math.PI,x=Math.sin(a),z=Math.cos(a);
      // Chest flatter; rounded upper back and asymmetric cloth folds.
      const shape=1+.018*Math.sin(a*5+t*16)*Math.sin(Math.PI*t);
      const back=z<0?1+.15*Math.sin(Math.PI*t):1-.045*Math.cos(a*2);
      pos.push(rx*x*shape,.5*t,rz*z*back*shape-.025*Math.sin(Math.PI*t));uv.push(i/N,t);
      if(j<R&&i<N){const k=j*(N+1)+i;idx.push(k,k+1,k+N+1,k+1,k+N+2,k+N+1);}
    }
  }
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();return g;
}
export function sculptHead(){
  const g=new THREE.SphereGeometry(1,40,30),p=g.attributes.position;
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    const jaw=1-.18*Math.max(0,-y),front=Math.max(0,z),cheek=1+.035*Math.exp(-(((y+.12)/.28)**2));
    let X=x*.093*jaw*cheek,Y=y*.112,Z=z*.103;
    if(z>0){
      // Subtle bridge, nose and mouth shaping instead of glued primitives.
      const nose=.027*Math.exp(-((x/.17)**2+((y+.10)/.20)**2))*front;
      const sockets=-.008*Math.exp(-(((Math.abs(x)-.36)/.22)**2)-((y-.19)/.20)**2)*front;
      Z+=nose+sockets+.006*Math.exp(-((x/.36)**2+((y+.42)/.17)**2))*front;
    }
    if(y<-.35)Z+=(-y-.35)*.015;
    p.setXYZ(i,X,Y,Z);
  }
  p.needsUpdate=true;g.computeVertexNormals();return g;
}
export function shoeSurface(sole=false){
  // Cross sections along heel-to-toe. Local +Z is the upper of the shoe.
  const sections=[[0,.019,.037],[.07,.031,.053],[.22,.036,.056],[.46,.041,.044],[.72,.044,.031],[.91,.036,.023],[1,.009,.014]];
  const pos=[],idx=[],uv=[],N=20;
  for(const [j,[t,w,h]] of sections.entries())for(let i=0;i<=N;i++){
    const a=i/N*2*Math.PI;
    const x=w*Math.sin(a),z=sole?-.016+.008*Math.cos(a):-.006+Math.max(0,Math.cos(a))*h;
    pos.push(x,t,z);uv.push(i/N,t);
    if(j<sections.length-1&&i<N){const k=j*(N+1)+i;idx.push(k,k+1,k+N+1,k+1,k+N+2,k+N+1);}
  }
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();return g;
}
