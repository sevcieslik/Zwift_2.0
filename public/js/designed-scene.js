// Cwm Derw D01: original authored world. All geometry in metres; no map calls.
import * as THREE from 'three';
import { materialData, noise } from '../visual-lab/art.mjs';
import { makeWoodland } from '../visual-lab/context.js';
import { PROFILES } from '../visual-lab/quality.mjs';
import { HALF_WIDTH, LAKE } from './designed-course.mjs';
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const rnd=(a,b)=>noise(a*.371,b*.729,7234);
const mix=(a,b,t)=>a+(b-a)*t;
const SIDE=[-1,1],CHUNK=250;
const C={ grass:new THREE.Color(0x667c40),dry:new THREE.Color(0xa8a16a),heather:new THREE.Color(0x6b6350),rock:new THREE.Color(0x8b8a81),soil:new THREE.Color(0x6c6250),forest:new THREE.Color(0x43582f)};
const pause=()=>new Promise(r=>setTimeout(r,0));
function tex(im,owned,srgb=true,wrap=true){
 const t=new THREE.DataTexture(im.data,im.width,im.height);t.colorSpace=srgb?THREE.SRGBColorSpace:THREE.NoColorSpace;
 t.wrapS=wrap?THREE.RepeatWrapping:THREE.ClampToEdgeWrapping;t.wrapT=wrap?THREE.RepeatWrapping:THREE.ClampToEdgeWrapping;
 t.magFilter=THREE.LinearFilter;t.minFilter=THREE.LinearMipmapLinearFilter;t.generateMipmaps=true;t.anisotropy=4;t.needsUpdate=true;owned.push(t);return t;
}
function pixels(w,h,f){const data=new Uint8Array(w*h*4);for(let y=0;y<h;y++)for(let x=0;x<w;x++)data.set(f(x,y,w,h).map(v=>Math.round(clamp(v,0,255))),(y*w+x)*4);return {data,width:w,height:h};}
function foliage(kind){return pixels(128,128,(x,y,w,h)=>{
 const u=(x+.5)/w*2-1,v=(y+.5)/h,edge=noise(x/5,y/5,17)*.18+noise(x/16,y/16,77)*.1;
 let shape;
 if(kind==='fir')shape=(1-v)*.91*(.70+.30*Math.sin(v*58+.7))-Math.abs(u)+edge-.10;
 else if(kind==='tree')shape=Math.max(...[[-.25,.52,.58,.39],[.31,.55,.55,.36],[0,.76,.58,.25]].map(([a,b,c,d])=>1-Math.hypot((u-a)/c,(v-b)/d)))+edge-.13;
 else shape=1-Math.hypot(u*.99,(v-.5)*2)-edge;
 const trunk=(kind==='tree'||kind==='fir')&&Math.abs(u)<.027&&v<.65;
 const n=noise(x/2.3,y/2.4,55),l=noise(x/9,y/10,93),a=shape>0&&n>.24?255:0;
 if(trunk&&!a)return [83,66,46,255];
 const light=31+32*n+35*l+18*v;return [light*.78,light*1.17,light*.60,a];
 });}
function mesh(p,ix,uv,mat,colors){
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
 if(colors)g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));g.setIndex(ix);g.computeVertexNormals();const m=new THREE.Mesh(g,mat);m.receiveShadow=true;return m;
}
function gridIndices(ix,rows,cols){for(let i=0;i<rows-1;i++)for(let j=0;j<cols-1;j++){const a=i*cols+j,b=a+cols,c=a+1;ix.push(a,b,c,b,b+1,c);}}
function groundColor(course,x,y,z,dist=Infinity){
 const patch=noise(x/115,z/123,19),grain=noise(x/21,z/27,91),c=C.grass.clone().lerp(C.dry,clamp((patch-.25)*1.35));
 if(y>160)c.lerp(C.heather,clamp((y-160)/160)*(.3+.6*grain));
 const rock=clamp((y-220)/180)*clamp((noise(x/67,z/54,44)-.42)*3.6);c.lerp(C.rock,rock);
 if(dist<6.5)c.lerp(C.soil,clamp((6.5-dist)/3)*.6);
 return c.multiplyScalar(.88+grain*.24);
}
function strip(course,start,end,offsets,mat,road=false){
 const pos=[],uv=[],ix=[],cols=[],rows=Math.round((end-start)/course.step)+1;
 for(let i=0;i<rows;i++)for(const off of offsets){
  const d=start+i*course.step,pt=course.node(Math.round(d/course.step),off);
  if(!road){pt[1]=Math.abs(off)===HALF_WIDTH?pt[1]-.018:course.terrain(pt[0],pt[2]);const c=groundColor(course,...[pt[0],pt[1],pt[2]],Math.abs(off));cols.push(c.r,c.g,c.b);}
  pos.push(...pt);uv.push(road?(off+HALF_WIDTH)/(2*HALF_WIDTH):pt[0]/5,road?d/16:pt[2]/5);
 }
 gridIndices(ix,rows,offsets.length);return mesh(pos,ix,uv,mat,road?null:cols);
}
function markings(course,start,end,mat){
 const p=[],uv=[],ix=[];
 function ribbon(a,b,off,w){let d=a;while(d<b-1e-5){const e=Math.min(b,(Math.floor(d/course.step)+1)*course.step),k=p.length/3;
  for(const q of [d,e])for(const l of [off-w/2,off+w/2]){const v=course.roadPoint(q,l);v[1]+=.018;p.push(...v);uv.push(0,0);}
  ix.push(k,k+2,k+1,k+2,k+3,k+1);d=e;}}
 for(let d=Math.ceil((start-3)/10)*10;d<end;d+=10)if(Math.min(d+3,end)>Math.max(d,start))ribbon(Math.max(d,start),Math.min(d+3,end),0,.105);
 return mesh(p,ix,uv,mat);
}
function tile(course,x0,z0,mat){
 const p=[],uv=[],c=[],ix=[],near=[],n=33,spacing=24;
 for(let j=0;j<n;j++)for(let i=0;i<n;i++){const x=x0+i*spacing,z=z0+j*spacing,nearby=course.nearest(x,z),d=nearby?.dist??Infinity,y=course.terrain(x,z,true),col=groundColor(course,x,y,z,d);
  p.push(x,y,z);uv.push(x/5,z/5);c.push(col.r,col.g,col.b);near.push(d);}
 for(let j=0;j<n-1;j++)for(let i=0;i<n-1;i++){const a=j*n+i,b=a+n,k=a+1,e=b+1;
  // Every coarse triangle intersecting asphalt is removed: diagonal <34m.
  if(Math.min(near[a],near[b],near[k])>=38)ix.push(a,b,k);
  if(Math.min(near[b],near[e],near[k])>=38)ix.push(b,e,k);
 }
 return mesh(p,ix,uv,mat,c);
}
function bladeGeometry(){const p=[],ix=[],uv=[],c=[];for(let i=0;i<5;i++){const a=i*2.39996,dx=Math.cos(a),dz=Math.sin(a),h=.55+rnd(i,3)*.5,w=.035+rnd(i,6)*.04,k=p.length/3;
 p.push(-dz*w,0,dx*w,dz*w,0,-dx*w,dx*.10-dz*w*.5,h*.55,dz*.10+dx*w*.5,dx*.10+dz*w*.5,h*.55,dz*.10-dx*w*.5,dx*.26,h,dz*.26);
 ix.push(k,k+1,k+2,k+1,k+3,k+2,k+2,k+3,k+4);for(let j=0;j<5;j++){uv.push(0,0);const t=j<2?.70:j===4?1.2:1;c.push(.16*t,.24*t,.07*t);}}
 return mesh(p,ix,uv,null,c).geometry;}
function instances(rows,geo,material,cast=false){
 const m=new THREE.InstancedMesh(geo,material,rows.length),o=new THREE.Object3D();
 rows.forEach(([x,y,z,sx,sy,sz,a],i)=>{o.position.set(x,y,z);o.scale.set(sx,sy,sz);o.rotation.set(0,a,0);o.updateMatrix();m.setMatrixAt(i,o.matrix);});
 m.instanceMatrix.needsUpdate=true;m.computeBoundingSphere();m.castShadow=cast;m.receiveShadow=true;return m;
}
function roadside(course,start,end,mat,wallMat,grassGeo,rockGeo,shrubGeo,shrubMat,stoneMat){
 const group=new THREE.Group(),grass=[],rocks=[],shrubs=[],p=[],uv=[],ix=[],grassCells=[];
 for(let d=start;d<end;d+=1.6){
  const zone=course.zone(d),forest=zone==='forest',upland=zone==='upland';
  for(const side of SIDE){
   for(let j=0;j<3;j++){const t=d+rnd(d,j+side)*1.5,off=side*(3.5+j*1.8+rnd(d+12,j)*1.7),f=course.atOffset(t,off),h=.34+rnd(d+side,j)*.53;
    grass.push([f.x,course.terrain(f.x,f.z)-.04,f.z,h,h,h,rnd(t,j)*6.28]);}
   if(rnd(d,side)<.24&&!upland){const f=course.atOffset(d,side*(6.6+rnd(d,8)*2.6)),h=.55+rnd(d,5)*1.45;shrubs.push([f.x,course.terrain(f.x,f.z),f.z,h,h,h,rnd(d,side)*6.28]);}
   if(upland&&rnd(d,side)<.17){const f=course.atOffset(d,side*(6+rnd(d,4)*12)),h=.28+rnd(d,5)*.6;rocks.push([f.x,course.terrain(f.x,f.z)+h*.18,f.z,h*1.5,h,h,rnd(d,3)*6.28]);}
  }
 }
 // Dry-stone walls only where the route passes pasture; interrupted by gates.
 for(const side of SIDE){const wallHere=course.zone(start+125)==='meadow'&&rnd(start/15,side)>.34;
  if(!wallHere)continue;
  for(let d=start+7;d<end-7;d+=1.5){
   const e=Math.min(d+1.5,end-7),a=course.atOffset(d,side*5.4),b=course.atOffset(e,side*5.4),k=p.length/3;
   for(const f of [a,b]){const y=course.terrain(f.x,f.z)-.10,h=.83+noise(f.x/2,f.z/2,12)*.20;
    for(const [off,top] of [[-.29,0],[-.22,h],[.22,h],[.29,0]]){p.push(f.x+f.dz*off,y+top,f.z-f.dx*off);uv.push((off+.29)/.8+top*.6,f.d/2.5);}}
   for(let j=0;j<3;j++)ix.push(k+j,k+j+4,k+j+1,k+j+4,k+j+5,k+j+1);
   if(Math.floor(d*2)%3===0)rocks.push([a.x,course.terrain(a.x,a.z)+.83,a.z,.40,.19,.30,rnd(d,side)*6.28]);
  }
 }
 for(let i=0;i<grass.length;i+=192){const rows=grass.slice(i,i+192),m=instances(rows,grassGeo,mat);group.add(m);grassCells.push({m,x:rows[0][0],z:rows[0][2],count:rows.length*15});}
 if(shrubs.length)group.add(instances(shrubs,shrubGeo,shrubMat));
 if(rocks.length)group.add(instances(rocks,rockGeo,stoneMat,true));
 if(p.length){const wall=mesh(p,ix,uv,wallMat);wall.castShadow=true;group.add(wall);}
 return {group,grassCells,shrubs:shrubs.length};
}
function houses(course,materials){
 const g=new THREE.Group(),cells=[];let count=0;
 const box=(w,h,d,m,x,y,z,parent)=>{const o=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),m);o.position.set(x,y,z);o.castShadow=true;o.receiveShadow=true;parent.add(o);};
 for(const center of [600,16700])for(let i=0;i<6;i++){
  const d=center+i*29+(i%2)*6,side=i%3===0?-1:1,f=course.atOffset(d,side*(14+i%3*6)),house=new THREE.Group(),w=7+i%3*1.6,depth=5.3+i%2*1.3,h=3.2+i%3*1.15,rise=1.7+i%2*.65;
  house.position.set(f.x,course.terrain(f.x,f.z)-.35,f.z);house.rotation.y=Math.atan2(f.dx,f.dz)+Math.PI/2;
  const wall=materials[i%2];box(w,h,depth,wall,0,h/2,0,house);
  // Pitched slate roof with filled gable ends, not an open footprint.
  const shape=new THREE.Shape();shape.moveTo(-depth/2-.28,0);shape.lineTo(0,rise);shape.lineTo(depth/2+.28,0);shape.closePath();
  const roof=new THREE.Mesh(new THREE.ExtrudeGeometry(shape,{depth:w+.56,bevelEnabled:false}),materials[2]);roof.rotation.y=Math.PI/2;roof.position.set(-w/2-.28,h,0);roof.castShadow=true;roof.receiveShadow=true;house.add(roof);
  box(.55,1.8,.57,wall,w*.28,h+rise*.55,0,house);
  for(const face of SIDE){for(let j=0;j<3;j++){const x=(j-1)*w*.30;box(.86,1.03,.075,materials[3],x,h*.66,face*(depth/2+.04),house);if(h>4.1)box(.85,.94,.075,materials[3],x,1.2,face*(depth/2+.04),house);}
   box(.93,1.99,.11,materials[4],0,1,face*(depth/2+.065),house);}
  g.add(house);cells.push(house);count++;
 }
 return {group:g,count,cells};
}
export async function buildDesignedScene(course,level='medium'){
 const root=new THREE.Group(),textures=[],data=materialData(),profile={...PROFILES[level],cooperative:true,maxTreeDistance:900,treeCellNear:144,treeCellFar:288};
 const texGround=tex(pixels(128,128,(x,y)=>{const n=156+noise(x/2,y/2,12,64,64)*44+noise(x/16,y/16,19,8,8)*22;return [n,n,n,255];}),textures);
 const roadMat=new THREE.MeshStandardMaterial({map:tex(data.road,textures),normalMap:tex(data.roadNormal,textures,false),roughnessMap:tex(data.rough,textures,false),roughness:.96});roadMat.map.wrapS=roadMat.normalMap.wrapS=roadMat.roughnessMap.wrapS=THREE.ClampToEdgeWrapping;roadMat.normalScale.set(.26,.26);
 const groundMat=new THREE.MeshStandardMaterial({vertexColors:true,map:texGround,roughness:1}),markMat=new THREE.MeshStandardMaterial({color:0xe5e1d1,roughness:.94});
 const stoneMap=tex(data.stone,textures),stoneNormal=tex(data.stoneNormal,textures,false),wallMat=new THREE.MeshStandardMaterial({map:stoneMap,normalMap:stoneNormal,roughness:.97,side:THREE.DoubleSide});
 const stoneMat=new THREE.MeshStandardMaterial({color:0x777971,map:stoneMap,roughness:.99}),grassMat=new THREE.MeshStandardMaterial({vertexColors:true,roughness:1,side:THREE.DoubleSide});
 const broad=tex(foliage('leaf'),textures,true,false),tree=tex(foliage('tree'),textures,true,false),fir=tex(foliage('fir'),textures,true,false);
 const shrubMat=new THREE.MeshStandardMaterial({map:broad,alphaTest:.4,side:THREE.DoubleSide,color:0x97ae83,roughness:.92});
 const shrubGeo=new THREE.BufferGeometry(),sp=[],su=[],si=[];for(let j=0;j<3;j++){const a=j*Math.PI/3,dx=Math.cos(a),dz=Math.sin(a),k=sp.length/3;sp.push(-dx*.65,0,-dz*.65,dx*.65,0,dz*.65,-dx*.65,1,-dz*.65,dx*.65,1,dz*.65);su.push(0,0,1,0,0,1,1,1);si.push(k,k+1,k+2,k+1,k+3,k+2);}shrubGeo.setAttribute('position',new THREE.Float32BufferAttribute(sp,3));shrubGeo.setAttribute('uv',new THREE.Float32BufferAttribute(su,2));shrubGeo.setIndex(si);shrubGeo.computeVertexNormals();
 const grassGeo=bladeGeometry(),rockGeo=new THREE.DodecahedronGeometry(1,0),chunks=[],farChunks=[],trees=[];
 let last=performance.now();const yieldSlice=async()=>{if(performance.now()-last>10){await pause();last=performance.now();}};
 for(let start=0;start<course.total;start+=CHUNK){const end=Math.min(start+CHUNK,course.total),f=course.frame((start+end)/2),group=new THREE.Group();
  group.add(strip(course,start,end,[-HALF_WIDTH,0,HALF_WIDTH],roadMat,true),markings(course,start,end,markMat));
  const offs=[HALF_WIDTH,4.1,4.85,5.8,8,12,19,30,45,65,85];
  group.add(strip(course,start,end,offs,groundMat),strip(course,start,end,offs.map(v=>-v).reverse(),groundMat));
  const props=roadside(course,start,end,grassMat,wallMat,grassGeo,rockGeo,shrubGeo,shrubMat,stoneMat);group.add(props.group);root.add(group);chunks.push({group,props,x:f.x,z:f.z});
  for(let d=start+4;d<end;d+=9){const zone=course.zone(d);for(const s of SIDE){
   const bands=zone==='forest'?[8,15,23,34,50,72,99]:zone==='meadow'?[18,42,80]:[21,50];
   for(const band of bands){if(zone!=='forest'&&rnd(d+band,s)>(zone==='meadow'?.25:.055))continue;
    const off=s*(band+rnd(d,band)*4),q=course.atOffset(d+rnd(d,band)*5,off),e=Math.hypot((q.x-LAKE.x)/LAKE.rx,(q.z-LAKE.z)/LAKE.rz);
    if(e<1.02||([600,16700].some(c=>d>c-20&&d<c+185)&&band<30))continue;
    const variety=rnd(d,band*s),conifer=zone==='forest'?d>11000||variety>.48:variety>.8,h=(zone==='upland'?5:9)+rnd(d*s,band)*9;
    trees.push([q.x,course.terrain(q.x,q.z)-.15,q.z,h,rnd(d,off)*6.28,conifer?3:variety>.48?1:0]);
   }
  }}await yieldSlice();
 }
 const x=course.route.x,z=course.route.y.map(y=>-y),step=768;
 for(let a=Math.floor((Math.min(...x)-1450)/step)*step;a<Math.max(...x)+1450;a+=step)for(let b=Math.floor((Math.min(...z)-1450)/step)*step;b<Math.max(...z)+1450;b+=step){const m=tile(course,a,b,groundMat);root.add(m);farChunks.push({m,x:a+step/2,z:b+step/2});await yieldSlice();}
 const woodland=await makeWoodland({trees},broad,tree,fir,fir,course.frames.filter((_,i)=>i%6===0).map(f=>[f.x,f.y,f.z]),profile);root.add(woodland.group);
 const lake=new THREE.Mesh(new THREE.CircleGeometry(1,96).rotateX(-Math.PI/2),new THREE.MeshStandardMaterial({color:0x456f79,roughness:.26,metalness:.08}));lake.scale.set(LAKE.rx,1,LAKE.rz);lake.position.set(LAKE.x,LAKE.y,LAKE.z);root.add(lake);
 const house=houses(course,[wallMat,new THREE.MeshStandardMaterial({color:0xc5bfaa,roughness:.95}),new THREE.MeshStandardMaterial({color:0x434a51,roughness:.93}),new THREE.MeshStandardMaterial({color:0x23333b,roughness:.47}),new THREE.MeshStandardMaterial({color:0x514738,roughness:.91})]);root.add(house.group);
 const stats={trees:trees.length,houses:house.count,roadChunks:chunks.length,terrainChunks:farChunks.length};
 return {root,textures,roadMat,stats,update(p,survey=false,quality=level){
  Object.assign(profile,PROFILES[quality]);profile.maxTreeDistance=quality==='low'?600:quality==='high'?1250:820;
  let grass=0;for(const c of chunks){const d=Math.hypot(p.x-c.x,p.z-c.z);c.group.visible=d<1800;c.props.group.visible=d<(quality==='low'?235:quality==='high'?390:300);if(c.props.group.visible)for(const g of c.props.grassCells){g.m.visible=Math.hypot(p.x-g.x,p.z-g.z)<profile.grassRadius+45;if(g.m.visible)grass+=g.count;}}
  for(const c of farChunks)c.m.visible=Math.hypot(p.x-c.x,p.z-c.z)<4800;
  for(const h of house.cells)h.visible=Math.hypot(p.x-h.position.x,p.z-h.position.z)<1100;
  return {grass,trees:woodland.update(p,survey)};
 }};
}
