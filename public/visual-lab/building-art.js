import * as THREE from 'three';
// Original runtime architecture from R04g roof triangles. No invented
// individual geospatial footprints, heights or surveyed roof shapes.
const key=(x,z)=>Math.round(x*1000)+','+Math.round(z*1000);
const fullKey=p=>key(p[0],p[2])+','+Math.round(p[1]*1000);
const edgeKey=(a,b)=>a<b?a+'|'+b:b+'|'+a;
const palette=[0xe2e5ea,0xf6f0ed,0xc8d0d8,0xe7e1d7,0xd4d2db,0xf4e5d9];
const stone=[0xffffff,0xd3c9b7,0xb5b8b3,0xe1dbcd,0xc9c6b8];
const plaster=[0xffffff,0xf0e6d1,0xced9d3,0xe6dac9,0xd4d3d1];
function hash(x,z){return (Math.imul(Math.round(x),73856093)^Math.imul(Math.round(z),19349663))>>>0;}
function edgeDistance(x,z,a,b){
  const dx=b[0]-a[0],dz=b[2]-a[2],t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[2])*dz)/(dx*dx+dz*dz||1)));
  return Math.hypot(x-a[0]-dx*t,z-a[2]-dz*t);
}
function* buildBuildings(root,manifest,{slate,stoneMap,renderMap,renderNormal}){
  const roof=root.getObjectByName('BuildingsRoofs');
  if(!roof?.geometry?.attributes?.position)return {components:0,raised:0};
  const old=roof.geometry,p=old.attributes.position,uv=old.attributes.uv,idx=old.index;
  const tris=[],edgeOwners=new Map(),parents=[];
  const find=a=>{while(a!==parents[a]){parents[a]=parents[parents[a]];a=parents[a];}return a;};
  for(let i=0;i<(idx?.count||p.count);i+=3){
    if(i%384===0)yield;
    const ids=[0,1,2].map(j=>idx?idx.getX(i+j):i+j);
    const points=ids.map(k=>[p.getX(k),p.getY(k),p.getZ(k)]),keys=points.map(fullKey),ti=tris.length;
    parents.push(ti);tris.push({points,uv:ids.map(k=>uv?[uv.getX(k),uv.getY(k)]:[p.getX(k)/4,p.getZ(k)/4]),keys});
    for(let j=0;j<3;j++){
      const k=edgeKey(keys[j],keys[(j+1)%3]),owner=edgeOwners.get(k);
      if(owner!==undefined)parents[find(ti)]=find(owner);else edgeOwners.set(k,ti);
    }
  }
  const groups=new Map();
  for(let i=0;i<tris.length;i++){const k=find(i);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(tris[i]);}
  const pos=[],tex=[],colors=[],buildingAt=new Map(),components=[];let raised=0;
  const push=(a,b,c,color)=>{for(const v of [a,b,c]){pos.push(...v.p);tex.push(...v.uv);colors.push(color.r,color.g,color.b);}};
  for(const list of groups.values()){
    yield;
    const edges=new Map(),vertices=list.flatMap(t=>t.points);
    let minY=Infinity,maxY=-Infinity,minX=Infinity,maxX=-Infinity,minZ=Infinity,maxZ=-Infinity,area=0,maxEdge=0;
    for(const a of vertices){minY=Math.min(minY,a[1]);maxY=Math.max(maxY,a[1]);minX=Math.min(minX,a[0]);maxX=Math.max(maxX,a[0]);minZ=Math.min(minZ,a[2]);maxZ=Math.max(maxZ,a[2]);}
    for(const t of list){
      const [a,b,c]=t.points;area+=Math.abs((b[0]-a[0])*(c[2]-a[2])-(b[2]-a[2])*(c[0]-a[0]))*.5;
      for(let j=0;j<3;j++){
        const k=edgeKey(t.keys[j],t.keys[(j+1)%3]),v=edges.get(k);
        if(v)v.count++;else edges.set(k,{a:t.points[j],b:t.points[(j+1)%3],count:1});
        maxEdge=Math.max(maxEdge,Math.hypot(t.points[j][0]-t.points[(j+1)%3][0],t.points[j][2]-t.points[(j+1)%3][2]));
      }
    }
    const boundary=[...edges.values()].filter(e=>e.count===1),midX=(minX+maxX)/2,midZ=(minZ+maxZ)/2,
      seed=hash(manifest.origin.easting+midX,midZ-manifest.origin.northing),tint=new THREE.Color(palette[seed%palette.length]);
    // Existing pitched roofs survive untouched geometrically. Oversized sheds
    // keep flat roofs; ordinary flat building footprints get a hipped roof
    // that drops exactly to all original boundary edges (including holes).
    const lift=maxY-minY<.05&&area>=10&&area<=450&&boundary.length>=3&&boundary.length<=80;
    const slope=[.55,.70,.86][seed%3],cap=1.25+(seed%5)*.25;
    const n=lift?Math.max(3,Math.min(8,Math.ceil(maxEdge/1.7))):1;
    if(lift)raised++;
    const comp={seed,lift,area,minY,maxY};components.push(comp);
    for(const a of vertices)buildingAt.set(key(a[0],a[2]),comp);
    for(const t of list){
      yield;
      function at(i,j){
        const v=i/n,w=j/n,u=1-v-w,a=t.points[0],b=t.points[1],c=t.points[2];
        const x=u*a[0]+v*b[0]+w*c[0],z=u*a[2]+v*b[2]+w*c[2];let y=u*a[1]+v*b[1]+w*c[1];
        if(lift){let d=Infinity;for(const e of boundary)d=Math.min(d,edgeDistance(x,z,e.a,e.b));y+=Math.min(cap,d*slope);}
        return {p:[x,y,z],uv:[u*t.uv[0][0]+v*t.uv[1][0]+w*t.uv[2][0],u*t.uv[0][1]+v*t.uv[1][1]+w*t.uv[2][1]]};
      }
      for(let i=0;i<n;i++)for(let j=0;j<n-i;j++){
        push(at(i,j),at(i+1,j),at(i,j+1),tint);
        if(i+j<n-1)push(at(i+1,j),at(i+1,j+1),at(i,j+1),tint);
      }
    }
  }
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(tex,2));g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));g.computeVertexNormals();
  roof.geometry=g;old.dispose();
  roof.material.vertexColors=true;roof.material.map=slate||roof.material.map;roof.material.needsUpdate=true;roof.material.side=THREE.DoubleSide;
  for(const name of ['BuildingsWalls','BuildingsStoneWalls','BuildingsRenderWalls']){
    const mesh=root.getObjectByName(name);if(!mesh)continue;
    const geom=mesh.geometry,a=geom.attributes.position,original=geom.index,
      c=new Float32Array(a.count*3),ids=[[],[]],isRender=name==='BuildingsRenderWalls';
    let compByVertex=new Array(a.count);
    for(let i=0;i<a.count;i++){if(i%512===0)yield;compByVertex[i]=buildingAt.get(key(a.getX(i),a.getZ(i)));}
    // Existing builder emits independent quads, so every contiguous four
    // vertices are one wall face. Recover the component from either endpoint.
    for(let i=0;i<a.count;i+=4){
      if(i%512===0)yield;
      const candidates=compByVertex.slice(i,i+4),comp=candidates.find(Boolean);
      const seed=comp?.seed??hash(manifest.origin.easting+a.getX(i),a.getZ(i)-manifest.origin.northing),
        plastered=isRender||!!(comp&&seed%5===1&&comp.area<220),tint=new THREE.Color((plastered?plaster:stone)[seed%5]);
      for(let j=i;j<Math.min(i+4,a.count);j++){compByVertex[j]={plastered};c.set([tint.r,tint.g,tint.b],j*3);}
    }
    for(let i=0;i<(original?.count||a.count);i+=3){
      if(i%768===0)yield;
      const t=[0,1,2].map(j=>original?original.getX(i+j):i+j);ids[compByVertex[t[0]]?.plastered?1:0].push(...t);
    }
    geom.setAttribute('color',new THREE.BufferAttribute(c,3));geom.setIndex([...ids[0],...ids[1]]);geom.clearGroups();
    const base=mesh.material,alt=base.clone();base.vertexColors=alt.vertexColors=true;
    if(renderMap){alt.map=renderMap;alt.normalMap=renderNormal||null;}
    if(stoneMap&&!isRender)base.map=stoneMap;
    base.needsUpdate=alt.needsUpdate=true;mesh.material=[base,alt];
    if(ids[0].length)geom.addGroup(0,ids[0].length,0);
    if(ids[1].length)geom.addGroup(ids[0].length,ids[1].length,1);
  }
  return {components:components.length,raised};
}

export function improveBuildings(...args){const g=buildBuildings(...args);while(true){const s=g.next();if(s.done)return s.value;}}
export async function improveBuildingsAsync(...args){
  const g=buildBuildings(...args);let started=performance.now();
  while(true){
    const s=g.next();if(s.done)return s.value;
    if(performance.now()-started>5){await new Promise(r=>setTimeout(r,0));started=performance.now();}
  }
}
