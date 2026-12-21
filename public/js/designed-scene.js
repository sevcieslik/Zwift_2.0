// Cwm Derw D02: original authored world. All geometry in metres; no map calls.
import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import { materialData, noise } from '../visual-lab/art.mjs';
import { makeWoodland } from '../visual-lab/context.js';
import { PROFILES } from '../visual-lab/quality.mjs';
import { HALF_WIDTH, LAKE } from './designed-course.mjs';
import {foliageArt,groundArt,waterArt,slateArt,smooth} from './designed-art.mjs';
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const rnd=(a,b)=>noise(a*.371,b*.729,7234);
const mix=(a,b,t)=>a+(b-a)*t;
const SIDE=[-1,1],CHUNK=250;
const C={grass:new THREE.Color(0x85aa55),dry:new THREE.Color(0xb5b17a),heather:new THREE.Color(0x89755f),rock:new THREE.Color(0x969499),soil:new THREE.Color(0x8d7961),forest:new THREE.Color(0x507943),gorse:new THREE.Color(0x9aaa54),slate:new THREE.Color(0x727a80)};
const pause=()=>new Promise(r=>setTimeout(r,0));
function tex(im,owned,srgb=true,wrap=true){
 const t=new THREE.DataTexture(im.data,im.width,im.height);t.colorSpace=srgb?THREE.SRGBColorSpace:THREE.NoColorSpace;
 t.wrapS=wrap?THREE.RepeatWrapping:THREE.ClampToEdgeWrapping;t.wrapT=wrap?THREE.RepeatWrapping:THREE.ClampToEdgeWrapping;
 t.magFilter=THREE.LinearFilter;t.minFilter=THREE.LinearMipmapLinearFilter;t.generateMipmaps=true;t.anisotropy=4;t.needsUpdate=true;owned.push(t);return t;
}
function mesh(p,ix,uv,mat,colors){
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
 if(colors)g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));g.setIndex(ix);g.computeVertexNormals();const m=new THREE.Mesh(g,mat);m.receiveShadow=true;return m;
}
function gridIndices(ix,rows,cols){for(let i=0;i<rows-1;i++)for(let j=0;j<cols-1;j++){const a=i*cols+j,b=a+cols,c=a+1;ix.push(a,b,c,b,b+1,c);}}
function groundColor(course,x,y,z,dist=Infinity){
 const broad=noise(x/310,z/275,27),field=noise((x+z*.3)/115,(z-x*.15)/135,19),grain=noise(x/17,z/22,91);
 const c=C.grass.clone().lerp(C.dry,smooth(.53,.78,field)*(.42+.45*broad));
 c.lerp(C.forest,smooth(.24,.47,1-field)*smooth(.60,.88,broad)*.78);
 // High moor: irregular slate outcrops and russet/gorse patches, not a smooth green height ramp.
 const upland=smooth(115,285,y),heather=smooth(.32,.75,noise(x/73,z/83,21));
 c.lerp(C.heather,upland*heather*.8);c.lerp(C.gorse,smooth(.46,.75,grain)*.22);
 c.lerp(C.rock,upland*smooth(.57,.79,noise(x/57,z/49,44))*.83);
 if(dist<6.5)c.lerp(C.soil,clamp((6.5-dist)/3)*.64);
 return c.multiplyScalar(.90+grain*.21);
}
function paintRockFaces(m){
 const p=m.geometry.attributes.position,n=m.geometry.attributes.normal,c=m.geometry.attributes.color;
 for(let i=0;i<p.count;i++){
  const y=p.getY(i),x=p.getX(i),z=p.getZ(i),slope=1-n.getY(i),patch=noise(x/28,z/36,658);
  const strength=smooth(.13,.43,slope)*(.38+.62*smooth(42,180,y))*(.46+.54*patch);
  const rock=C.slate.clone().lerp(C.rock,smooth(.28,.72,noise(x/11,z/16,327)));
  c.setXYZ(i,mix(c.getX(i),rock.r,strength),mix(c.getY(i),rock.g,strength),mix(c.getZ(i),rock.b,strength));
 }
 c.needsUpdate=true;return m;
}
function strip(course,start,end,offsets,mat,road=false){
 const pos=[],uv=[],ix=[],cols=[],rows=Math.round((end-start)/course.step)+1;
 for(let i=0;i<rows;i++)for(const off of offsets){
  const d=start+i*course.step,pt=course.node(Math.round(d/course.step),off);
  if(!road){pt[1]=Math.abs(off)===HALF_WIDTH?pt[1]-.018:course.terrain(pt[0],pt[2]);const c=groundColor(course,...[pt[0],pt[1],pt[2]],Math.abs(off));cols.push(c.r,c.g,c.b);}
  pos.push(...pt);uv.push(road?(off+HALF_WIDTH)/(2*HALF_WIDTH):pt[0]/5,road?d/16:pt[2]/5);
 }
 gridIndices(ix,rows,offsets.length);const m=mesh(pos,ix,uv,mat,road?null:cols);return road?m:paintRockFaces(m);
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
 return paintRockFaces(mesh(p,ix,uv,mat,c));
}
// Coarse terrain tiles share a globally aligned 24m grid and the same
// diagonal. Ground distant instances on the rendered triangle, not noise.
function coarseHeight(course,x,z){
 const S=24,ox=Math.floor(x/S)*S,oz=Math.floor(z/S)*S,u=(x-ox)/S,v=(z-oz)/S;
 const a=course.terrain(ox,oz,true),b=course.terrain(ox,oz+S,true),c=course.terrain(ox+S,oz,true),e=course.terrain(ox+S,oz+S,true);
 return u+v<=1?a+v*(b-a)+u*(c-a):e+(1-v)*(c-e)+(1-u)*(b-e);
}
function scenicGroves(course){
 const trees=[];
 for(const [d,side,dist] of [[950,-1,185],[1550,1,190],[2950,-1,230],[3950,1,200],[12050,-1,190],[13600,1,205],[15500,-1,215],[17600,1,192],[18700,-1,205]]){
  const f=course.atOffset(d,side*dist);
  for(let i=0;i<116;i++){
   const a=rnd(i+d,4)*Math.PI*2,rad=Math.sqrt(rnd(i+d,8))*78,x=f.x+Math.cos(a)*rad,z=f.z+Math.sin(a)*rad*.72;
   if((course.nearest(x,z)?.dist??Infinity)<105||Math.hypot((x-LAKE.x)/LAKE.rx,(z-LAKE.z)/LAKE.rz)<1.06)continue;
   const y=coarseHeight(course,x,z);
   if(y<2||y>330)continue;
   const variety=rnd(i,d),h=7+variety*8;
   trees.push([x,y-.22,z,h,rnd(i+d,6)*6.28,d>11000&&d<14500||variety>.72?3:variety>.45?1:0]);
  }
 }
 return trees;
}
function bladeGeometry(){
 const p=[],ix=[],uv=[],c=[];
 function add(v,col,indices){const k=p.length/3;for(let j=0;j<v.length;j++){p.push(...v[j]);uv.push(0,0);const t=j===0||j===1?.7:j===v.length-1?1.18:1;c.push(col[0]*t,col[1]*t,col[2]*t);}ix.push(...indices.map(i=>k+i));}
 // Ten blades at the same 15-triangle budget as the previous five blades.
 for(let i=0;i<10;i++){
  const a=i*2.39996,dx=Math.cos(a),dz=Math.sin(a),h=(i<5?.46:.24)+rnd(i,3)*.33,w=.017+rnd(i,6)*.022,cx=(rnd(i,2)-.5)*.24,cz=(rnd(i,8)-.5)*.24;
  const col=[.15+(i%3)*.042,.27+(i%4)*.023,.064+(i%3)*.011],v=[[cx-dz*w,0,cz+dx*w],[cx+dz*w,0,cz-dx*w]];
  if(i<5)add([...v,[cx+dx*.08,h*.55,cz+dz*.08],[cx+dx*.24,h,cz+dz*.24]],col,[0,1,2,1,3,2]);
  else add([...v,[cx+dx*.12,h,cz+dz*.12]],col,[0,1,2]);
 }
 return mesh(p,ix,uv,null,c).geometry;
}
function instances(rows,geo,material,cast=false){
 const m=new THREE.InstancedMesh(geo,material,rows.length),o=new THREE.Object3D();
 rows.forEach(([x,y,z,sx,sy,sz,a],i)=>{o.position.set(x,y,z);o.scale.set(sx,sy,sz);o.rotation.set(0,a,0);o.updateMatrix();m.setMatrixAt(i,o.matrix);});
 m.instanceMatrix.needsUpdate=true;m.computeBoundingSphere();m.castShadow=cast;m.receiveShadow=true;return m;
}
function roadside(course,start,end,mat,wallMat,grassGeo,rockGeo,shrubGeo,shrubMat,stoneMat,flowerMat){
 const group=new THREE.Group(),grass=[],rocks=[],shrubs=[],flowers=[],p=[],uv=[],ix=[],grassCells=[];
 for(let d=start;d<end;d+=1.6){
  const zone=course.zone(d),forest=zone==='forest',upland=zone==='upland';
  for(const side of SIDE){
   for(let j=0;j<3;j++){const t=d+rnd(d,j+side)*1.5,off=side*(3.47+j*1.05+rnd(d+12,j)*1.25),f=course.atOffset(t,off),h=.30+rnd(d+side,j)*.62;
    grass.push([f.x,course.terrain(f.x,f.z)-.025,f.z,h*.90,h,h*.90,rnd(t,j)*6.28]);}
   // Groups and hedgelines rather than random identical solitary blobs.
   const hedge=zone==='meadow'&&noise(d/48,side*6.3,171)>.48;
   if(!upland&&((hedge&&rnd(d,side)<.84)||rnd(d,side)<.12)){const f=course.atOffset(d,side*(6.5+rnd(d,8)*1.3)),h=.68+rnd(d,5)*.98;shrubs.push([f.x,course.terrain(f.x,f.z)-.06,f.z,h*(1.1+rnd(d,4)*.55),h,h,rnd(d,side)*6.28]);}
   if(zone==='meadow'&&noise(d/36,side,910)>.62&&rnd(d,side)<.44){const f=course.atOffset(d,side*(3.8+rnd(d,8)*1.4)),h=.24+rnd(d,5)*.26;flowers.push([f.x,course.terrain(f.x,f.z)-.03,f.z,h*1.28,h,h*1.28,rnd(d,8)*6.28]);}
   if(upland&&rnd(d,side)<.17){const f=course.atOffset(d,side*(6+rnd(d,4)*12)),h=.28+rnd(d,5)*.6;rocks.push([f.x,course.terrain(f.x,f.z)+h*.18,f.z,h*1.5,h,h,rnd(d,3)*6.28]);}
  }
 }
 // Dry-stone walls only where the route passes pasture; interrupted by gates.
 for(const side of SIDE){const wallHere=course.zone(start+125)==='meadow'&&rnd(start/15,side)>.34;
  if(!wallHere)continue;
  for(let d=start+7;d<end-7;d+=1.5){
   const e=Math.min(d+1.5,end-7),a=course.atOffset(d,side*5.4),b=course.atOffset(e,side*5.4),k=p.length/3;
   for(const f of [a,b]){const y=course.terrain(f.x,f.z)-.10,h=.83+noise(f.x/2,f.z/2,12)*.20;
    for(const [off,top] of [[-.29,0],[-.22,h],[.22,h],[.29,0]]){p.push(f.x+f.dz*off,y+top,f.z-f.dx*off);uv.push(f.d/4.5,top/2.7+off*.35);}}
   for(let j=0;j<3;j++)ix.push(k+j,k+j+4,k+j+1,k+j+4,k+j+5,k+j+1);
   // Irregular top stones at the same terrain base, not a smooth perfect cap.
   for(const t of [d+.23,d+.94])if(t<e){const q=course.atOffset(t,side*5.4),h=.83+noise(q.x/2,q.z/2,12)*.20;rocks.push([q.x,course.terrain(q.x,q.z)+h-.08,q.z,.29+rnd(t,4)*.12,.12+rnd(t,3)*.09,.19+rnd(t,6)*.09,rnd(t,side)*6.28]);}
  }
 }
 for(let i=0;i<grass.length;i+=192){const rows=grass.slice(i,i+192),m=instances(rows,grassGeo,mat);group.add(m);grassCells.push({m,x:rows[0][0],z:rows[0][2],count:rows.length*15});}
 if(shrubs.length)group.add(instances(shrubs,shrubGeo,shrubMat));
 if(flowers.length)group.add(instances(flowers,shrubGeo,flowerMat));
 if(rocks.length)group.add(instances(rocks,rockGeo,stoneMat,true));
 if(p.length){const wall=mesh(p,ix,uv,wallMat);wall.castShadow=true;group.add(wall);}
 return {group,grassCells,shrubs:shrubs.length,flowers:flowers.length};
}
// Merge small static architecture pieces within each local building. Additional
// window frames, chimney details and doors do not become individual submissions.
function batchHouse(house){
 const bins=new Map();for(const o of [...house.children]){
  if(!o.isMesh)continue;o.updateMatrix();const g=o.geometry.clone().applyMatrix4(o.matrix);
  if(!bins.has(o.material))bins.set(o.material,[]);bins.get(o.material).push(g);o.geometry.dispose();house.remove(o);
 }
 for(const [mat,parts] of bins){const geometry=mergeGeometries(parts,false);for(const p of parts)p.dispose();if(!geometry)throw Error('Designed house batch geometry mismatch');
  const mesh=new THREE.Mesh(geometry,mat);mesh.castShadow=true;mesh.receiveShadow=true;house.add(mesh);}
}
function houses(course,materials){
 const g=new THREE.Group(),cells=[];let count=0;
 const box=(w,h,d,m,x,y,z,parent)=>{const o=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),m);o.position.set(x,y,z);o.castShadow=true;o.receiveShadow=true;parent.add(o);};
 const roofMat=materials[2],glass=materials[3],doorMat=materials[4],trim=materials[5];
 function opening(house,x,y,z,face,w,h){
  box(w+.16,h+.16,.09,trim,x,y,z,house);
  box(w,h,.105,glass,x,y,z+face*.025,house);
  box(.055,h,.13,trim,x,y,z+face*.045,house);
  box(w,.05,.13,trim,x,y,z+face*.045,house);
  box(w+.24,.085,.22,trim,x,y-h/2-.10,z+face*.055,house);
 }
 for(const center of [600,16700])for(let i=0;i<6;i++){
  const d=center+i*29+(i%2)*6,side=i%3===0?-1:1,f=course.atOffset(d,side*(14+i%3*6)),house=new THREE.Group(),w=7+i%3*1.6,depth=5.3+i%2*1.3,h=3.2+i%3*1.15,rise=1.7+i%2*.65;
  house.position.set(f.x,course.terrain(f.x,f.z)-.35,f.z);house.rotation.y=Math.atan2(f.dx,f.dz)+Math.PI/2;
  const wall=materials[i%2];box(w,h,depth,wall,0,h/2,0,house);
  const shape=new THREE.Shape();shape.moveTo(-depth/2-.28,0);shape.lineTo(0,rise);shape.lineTo(depth/2+.28,0);shape.closePath();
  // Extruded roof triangles are non-indexed; normalize here for merging.
  const roof=new THREE.Mesh(new THREE.ExtrudeGeometry(shape,{depth:w+.56,bevelEnabled:false}),roofMat);roof.rotation.y=Math.PI/2;roof.position.set(-w/2-.28,h,0);roof.castShadow=true;roof.receiveShadow=true;house.add(roof);
  for(const face of SIDE)box(w+.45,.11,.12,roofMat,0,h-.055,face*(depth/2+.23),house);
  const chimneyX=(i%2?.34:-.32)*w;
  box(.63,1.8,.62,wall,chimneyX,h+rise*.55,0,house);box(.77,.13,.77,roofMat,chimneyX,h+rise*.55+.93,0,house);
  for(const face of SIDE){for(let j=0;j<3;j++){const x=(j-1)*w*.30;if(h>4.1||j!==1)opening(house,x,h*.68,face*(depth/2+.04),face,.78,1.02);
    if(h>4.1&&j!==1)opening(house,x,1.35,face*(depth/2+.04),face,.80,.95);}
   box(1.03,2.15,.10,trim,0,1.075,face*(depth/2+.044),house);
   box(.89,2.02,.12,doorMat,0,1.01,face*(depth/2+.09),house);
   box(1.32,.14,.48,wall,0,.07,face*(depth/2+.21),house);
  }
  // Geometries must agree about whether indexed before merging; convert
  // small static box/roof pieces to a single non-indexed material batch.
  for(const o of house.children)if(o.geometry.index){const old=o.geometry;o.geometry=old.toNonIndexed();old.dispose();}
  batchHouse(house);g.add(house);cells.push(house);count++;
 }
 // One designed landmark: weathered stone lookout ruin above the pass.
 // This is decorative, outside the road/camera collision corridor.
 const d=8720,side=-1,f=course.atOffset(d,side*26),ruin=new THREE.Group(),wall=materials[0];
 ruin.position.set(f.x,course.terrain(f.x,f.z)-1.0,f.z);ruin.rotation.y=Math.atan2(f.dx,f.dz)+.3;
 box(7,1.5,5.8,wall,0,.50,0,ruin);
 for(const [x,z,w,depth,h] of [[-3,0,.7,5,5.5],[3,0,.7,5,3.8],[0,-2.2,6,.65,4.6],[-1.9,2.2,2.4,.65,3.2],[2.4,2.2,1.6,.65,2.6]])box(w,h,depth,wall,x,1.25+h/2,z,ruin);
 for(const [x,z] of [[-3,-1.9],[-3,.4],[-1.2,-2.2],[1.6,-2.2]])box(.72,.65,.7,wall,x,5.35,z,ruin);
 for(const o of ruin.children)if(o.geometry.index){const old=o.geometry;o.geometry=old.toNonIndexed();old.dispose();}
 batchHouse(ruin);g.add(ruin);cells.push(ruin);
 return {group:g,count,cells,landmarks:1};
}
export async function buildDesignedScene(course,level='medium'){
 const root=new THREE.Group(),textures=[],data=materialData(),profile={...PROFILES[level],cooperative:true,maxTreeDistance:900,treeCellNear:144,treeCellFar:288,designedFoliage:true};
 const ground=groundArt(),texGround=tex(ground.color,textures);
 const roadMat=new THREE.MeshStandardMaterial({map:tex(data.road,textures),normalMap:tex(data.roadNormal,textures,false),roughnessMap:tex(data.rough,textures,false),roughness:.96});roadMat.map.wrapS=roadMat.normalMap.wrapS=roadMat.roughnessMap.wrapS=THREE.ClampToEdgeWrapping;roadMat.normalScale.set(.17,.17);
 const groundMat=new THREE.MeshStandardMaterial({vertexColors:true,map:texGround,normalMap:tex(ground.normal,textures,false),normalScale:new THREE.Vector2(.33,.33),roughness:1}),markMat=new THREE.MeshStandardMaterial({color:0xe5e1d1,roughness:.94});
 const stoneMap=tex(data.stone,textures),stoneNormal=tex(data.stoneNormal,textures,false),wallMat=new THREE.MeshStandardMaterial({map:stoneMap,normalMap:stoneNormal,roughness:.97,side:THREE.DoubleSide});
 const stoneMat=new THREE.MeshStandardMaterial({color:0x777971,map:stoneMap,roughness:.99}),grassMat=new THREE.MeshStandardMaterial({vertexColors:true,roughness:1,side:THREE.DoubleSide});
 const broad=tex(foliageArt('leaf'),textures,true,false),tree=tex(foliageArt('tree'),textures,true,false),fir=tex(foliageArt('fir'),textures,true,false),needle=tex(foliageArt('needle'),textures,true,false),shrub=tex(foliageArt('shrub'),textures,true,false),flower=tex(foliageArt('flowers'),textures,true,false);
 const shrubMat=new THREE.MeshStandardMaterial({map:shrub,alphaTest:.39,side:THREE.DoubleSide,color:0xffffff,roughness:.92,emissive:0xffffff,emissiveMap:shrub,emissiveIntensity:.10});
 const flowerMat=new THREE.MeshStandardMaterial({map:flower,alphaTest:.42,side:THREE.DoubleSide,roughness:1,emissive:0xffffff,emissiveMap:flower,emissiveIntensity:.08});
 const shrubGeo=new THREE.BufferGeometry(),sp=[],su=[],si=[];for(let j=0;j<3;j++){const a=j*Math.PI/3,dx=Math.cos(a),dz=Math.sin(a),k=sp.length/3;sp.push(-dx*.65,0,-dz*.65,dx*.65,0,dz*.65,-dx*.65,1,-dz*.65,dx*.65,1,dz*.65);su.push(0,0,1,0,0,1,1,1);si.push(k,k+1,k+2,k+1,k+3,k+2);}shrubGeo.setAttribute('position',new THREE.Float32BufferAttribute(sp,3));shrubGeo.setAttribute('uv',new THREE.Float32BufferAttribute(su,2));shrubGeo.setIndex(si);shrubGeo.computeVertexNormals();
 const grassGeo=bladeGeometry(),rockGeo=new THREE.DodecahedronGeometry(1,0),chunks=[],farChunks=[],trees=[];
 let last=performance.now();const yieldSlice=async()=>{if(performance.now()-last>10){await pause();last=performance.now();}};
 for(let start=0;start<course.total;start+=CHUNK){const end=Math.min(start+CHUNK,course.total),f=course.frame((start+end)/2),group=new THREE.Group();
  group.add(strip(course,start,end,[-HALF_WIDTH,0,HALF_WIDTH],roadMat,true),markings(course,start,end,markMat));
  const offs=[HALF_WIDTH,4.1,4.85,5.8,8,12,19,30,45,65,85];
  group.add(strip(course,start,end,offs,groundMat),strip(course,start,end,offs.map(v=>-v).reverse(),groundMat));
  const props=roadside(course,start,end,grassMat,wallMat,grassGeo,rockGeo,shrubGeo,shrubMat,stoneMat,flowerMat);group.add(props.group);root.add(group);chunks.push({group,props,x:f.x,z:f.z});
  for(let d=start+4;d<end;d+=9){const zone=course.zone(d);for(const s of SIDE){
   const bands=zone==='forest'?[8,15,23,34,50,72,99]:zone==='meadow'?[18,42,80]:[21,50];
   for(const band of bands){if(zone!=='forest'&&rnd(d+band,s)>(zone==='meadow'?.25:.055))continue;
    const off=s*(band+rnd(d,band)*4),q=course.atOffset(d+rnd(d,band)*5,off),e=Math.hypot((q.x-LAKE.x)/LAKE.rx,(q.z-LAKE.z)/LAKE.rz);
    if(e<1.02||([600,16700].some(c=>d>c-20&&d<c+185)&&band<30))continue;
    const variety=rnd(d,band*s),conifer=zone==='forest'?d>11000||variety>.48:variety>.8,h=(zone==='upland'?5:9)+rnd(d*s,band)*9;
    trees.push([q.x,(band>=99?coarseHeight(course,q.x,q.z):course.terrain(q.x,q.z))-.15,q.z,h,rnd(d,off)*6.28,conifer?3:variety>.48?1:0]);
   }
  }}await yieldSlice();
 }
 const x=course.route.x,z=course.route.y.map(y=>-y),step=768;
 for(let a=Math.floor((Math.min(...x)-1450)/step)*step;a<Math.max(...x)+1450;a+=step)for(let b=Math.floor((Math.min(...z)-1450)/step)*step;b<Math.max(...z)+1450;b+=step){const m=tile(course,a,b,groundMat);root.add(m);farChunks.push({m,x:a+step/2,z:b+step/2});await yieldSlice();}
 const groves=scenicGroves(course);trees.push(...groves);
 const woodland=await makeWoodland({trees},broad,tree,needle,fir,course.frames.filter((_,i)=>i%6===0).map(f=>[f.x,f.y,f.z]),profile);root.add(woodland.group);
 const waves=tex(waterArt(),textures,false);waves.repeat.set(42,17);
 const lake=new THREE.Mesh(new THREE.CircleGeometry(1,96).rotateX(-Math.PI/2),new THREE.MeshStandardMaterial({color:0x4b8490,roughness:.43,metalness:.03,normalMap:waves,normalScale:new THREE.Vector2(.48,.48)}));lake.scale.set(LAKE.rx,1,LAKE.rz);lake.position.set(LAKE.x,LAKE.y,LAKE.z);root.add(lake);
 const house=houses(course,[wallMat,new THREE.MeshStandardMaterial({color:0xc5bfaa,roughness:.95}),new THREE.MeshStandardMaterial({map:tex(slateArt(),textures),color:0xc5c9cf,roughness:.93}),new THREE.MeshStandardMaterial({color:0x23333b,roughness:.47}),new THREE.MeshStandardMaterial({color:0x506049,roughness:.91}),new THREE.MeshStandardMaterial({color:0xd0cec1,roughness:.94})]);root.add(house.group);
 const stats={trees:trees.length,scenicGroveTrees:groves.length,houses:house.count,landmarks:house.landmarks,hedgeShrubs:chunks.reduce((n,c)=>n+c.props.shrubs,0),flowerClumps:chunks.reduce((n,c)=>n+c.props.flowers,0),roadChunks:chunks.length,terrainChunks:farChunks.length};
 return {root,textures,roadMat,foliageMaterials:[...woodland.artMaterials,shrubMat,flowerMat],waterMaterial:lake.material,stats,update(p,survey=false,quality=level){
  Object.assign(profile,PROFILES[quality]);profile.maxTreeDistance=quality==='low'?600:quality==='high'?1250:820;
  let grass=0;for(const c of chunks){const d=Math.hypot(p.x-c.x,p.z-c.z);c.group.visible=d<1800;c.props.group.visible=d<(quality==='low'?235:quality==='high'?390:300);if(c.props.group.visible)for(const g of c.props.grassCells){g.m.visible=Math.hypot(p.x-g.x,p.z-g.z)<profile.grassRadius+45;if(g.m.visible)grass+=g.count;}}
  for(const c of farChunks)c.m.visible=Math.hypot(p.x-c.x,p.z-c.z)<4800;
  for(const h of house.cells)h.visible=Math.hypot(p.x-h.position.x,p.z-h.position.z)<1100;
  return {grass,trees:woodland.update(p,survey)};
 }};
}
