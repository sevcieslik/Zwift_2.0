// R04d: generated original foliage and surfaces; not photogrammetry or a surveyed asset inventory.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { materialData, skyData, terrainTint } from './art.mjs';
import { corridorTier, cellDistanceSquared, cameraTier } from './quality.mjs';
import {improveBuildings,improveBuildingsAsync} from './building-art.js';
import {makeRoadsideArt,makeRoadsideArtAsync} from './roadside-art.js';

function slicer(enabled){
  let start=performance.now();
  return ()=>enabled&&performance.now()-start>5?new Promise(resolve=>setTimeout(()=>{start=performance.now();resolve();},0)):null;
}
function random(seed) {
  return ()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;};
}
function tint(geom,hex,amount=0) {
  const c=new THREE.Color(hex),p=geom.attributes.position,rng=random(p.count+Math.round(c.g*10000));
  const a=new Float32Array(p.count*3);
  for(let i=0;i<p.count;i++){const f=1+(rng()-.5)*amount;a[i*3]=c.r*f;a[i*3+1]=c.g*f;a[i*3+2]=c.b*f;}
  geom.setAttribute('color',new THREE.BufferAttribute(a,3));return geom;
}
function limb(a,b,r0,r1,color){
  const av=new THREE.Vector3(...a),bv=new THREE.Vector3(...b),d=bv.clone().sub(av);
  const g=new THREE.CylinderGeometry(r1,r0,d.length(),5,1);
  const q=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),d.normalize());
  g.applyQuaternion(q);g.translate(...av.add(bv).multiplyScalar(.5).toArray());return tint(g,color,.20);
}
function merge(parts){
  const g=mergeGeometries(parts,false);for(const p of parts)p.dispose();
  if(!g)throw Error('Cannot merge original geometry');return g;
}
function treePrototype(variant,high){
  const rng=random(7123+variant*157),wood=[],leaves=[];
  const lean=(rng()-.5)*.09;
  wood.push(limb([0,0,0],[lean*.3,.45,.015],.020,.012,0x71604d));
  wood.push(limb([lean*.3,.45,.015],[lean,.91,0],.012,.0035,0x75604d));
  const narrow=variant===2, branches=high?9:5;
  for(let j=0;j<branches;j++){
    const height=.20+j*.67/branches+rng()*.05;
    const a=j*2.399963+variant;
    const r=(narrow?.19:.32)*(1-.68*Math.pow(Math.max(0,(height-.38)/.45),1.6))*(.65+rng()*.52);
    const tip=[Math.cos(a)*r+lean*height,height+.12,Math.sin(a)*r];
    wood.push(limb([lean*height,height-.02,0],tip,.006,.0014,0x6d5a45));
    const clusters=high?4:2;
    for(let k=0;k<clusters;k++){
      const f=.45+rng()*.85,angle=a+(rng()-.5)*1.6;
      const rr=r*f;
      const x=Math.cos(angle)*rr+lean*height,z=Math.sin(angle)*rr,y=height+.08+rng()*.14;
      const size=(narrow?.20:.28)*(.7+rng()*.65);
      // Crossed irregular cutout leaf clusters, no opaque sphere crowns.
      for(let q=0;q<(high?2:2);q++){
        const p=new THREE.PlaneGeometry(size,size*(.8+rng()*.5));
        p.rotateY(a+q*Math.PI/3+rng()*.5);p.rotateX((rng()-.5)*1.1);p.translate(x,y,z);
        leaves.push(tint(p,[0xe1ebd3,0xd5dfc7,0xf1eccd][(j+k)%3],.12));
      }
    }
  }
  return {wood:merge(wood),leaves:merge(leaves)};
}
function coniferPrototype(variant,high){
  const rng=random(9272+variant*317),wood=[],leaves=[];
  const lean=(rng()-.5)*.035;
  wood.push(limb([0,0,0],[lean,.98,0],.016,.002,0x6b5845));
  const whorls=high?10:6, spread=variant===3?.29:.21;
  for(let i=0;i<whorls;i++){
    const y=.19+i*.72/(whorls-1),radius=spread*Math.pow(1-(y-.19)/.86,.88);
    const num=high?4:3,phase=i*2.399963;
    for(let k=0;k<num;k++){
      const a=phase+k*2*Math.PI/num;
      const dx=Math.cos(a),dz=Math.sin(a),r=radius*(.84+rng()*.23);
      const end=[lean*y+dx*r,y-.046,dz*r];
      if(high&&i%2===0)wood.push(limb([lean*y,y,0],end,.004,.001,0x6a5a46));
      // Overlapping tapered radial boughs, not stacked opaque cones.
      const p=new THREE.PlaneGeometry(r*1.68,Math.max(.045,r*.68));
      p.rotateX(-.42);p.rotateY(-a);p.translate(lean*y+dx*r*.57,y-.025,dz*r*.57);
      leaves.push(tint(p,variant===3?0xd4e0cf:0xc9ddd1,.13));
    }
  }
  // A small cross of upright sprays closes the tip.
  for(let i=0;i<2;i++){
    const p=new THREE.PlaneGeometry(.09,.19);p.rotateY(i*Math.PI/2);
    p.translate(lean,.935,0);leaves.push(tint(p,0xe0eadb,.08));
  }
  return {wood:merge(wood),leaves:merge(leaves)};
}
function instantiate(group,geo,mat,rows,cast=false){
  if(!rows.length)return 0;
  const obj=new THREE.Object3D(),mesh=new THREE.InstancedMesh(geo,mat,rows.length);
  for(let i=0;i<rows.length;i++){
    const [x,y,z,h,a]=rows[i];obj.position.set(x,y,z);obj.rotation.set(0,a,0);obj.scale.set(h,h,h);
    obj.updateMatrix();mesh.setMatrixAt(i,obj.matrix);
  }
  mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();
  mesh.castShadow=cast;mesh.receiveShadow=true;group.add(mesh);
  return rows.length*(geo.index?geo.index.count:geo.attributes.position.count)/3;
}
function distantPrototype(variant){
  const parts=[];
  for(let i=0;i<2;i++){
    const p=new THREE.PlaneGeometry(variant>=3?(variant===3?.68:.49):variant===2?.62:.88,1);
    p.translate(0,.5,0);p.rotateY(i*Math.PI/2);parts.push(tint(p,0xe0e5d7,.08));
  }
  return merge(parts);
}
export async function makeWoodland(context,foliage,impostor,needle,coniferImpostor,route,profile){
  const group=new THREE.Group();group.name='Mapped woodland LOD';
  const bark=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.95});
  const leaf=new THREE.MeshStandardMaterial({map:foliage,alphaTest:.36,side:THREE.DoubleSide,vertexColors:true,roughness:.86});
  const distant=new THREE.MeshStandardMaterial({map:impostor,alphaTest:.46,side:THREE.DoubleSide,vertexColors:true,roughness:.96});
  const needleMat=new THREE.MeshStandardMaterial({map:needle,alphaTest:.34,side:THREE.DoubleSide,vertexColors:true,roughness:.93});
  const coniferDistant=new THREE.MeshStandardMaterial({map:coniferImpostor,alphaTest:.46,side:THREE.DoubleSide,vertexColors:true,roughness:.96});
  const artMaterials=profile.designedFoliage?[leaf,distant,needleMat,coniferDistant]:[];
  // Approximate diffuse leaf transmission, driven by daylight in DesignedWorld.
  for(const m of artMaterials){m.emissive.set(0xffffff);m.emissiveMap=m.map;m.emissiveIntensity=.12;}
  const bins=new Map(),protos=new Map(),counts={near:0,mid:0,far:0},trianglesByTier={near:0,mid:0,far:0},cells=[];
  const slice=slicer(profile.cooperative);
  for(const r of context.trees){
    const wait=slice();if(wait)await wait;
    let ds=Infinity;for(const p of route)ds=Math.min(ds,(p[0]-r[0])**2+(p[2]-r[2])**2);
    const tier=corridorTier(Math.sqrt(ds),profile),variant=r[5],size=tier==='far'?(profile.treeCellFar??96):(profile.treeCellNear??48);
    const x=Math.floor(r[0]/size)*size,z=Math.floor(r[2]/size)*size,key=[tier,variant,x,z].join('/');
    if(!bins.has(key))bins.set(key,{tier,variant,x,z,size,rows:[]});
    bins.get(key).rows.push(r);counts[tier]++;
  }
  for(const {tier,variant,x,z,size,rows} of bins.values()){
    const wait=slice();if(wait)await wait;
    const levels={},choices=tier==='near'?['near','mid','far']:tier==='mid'?['mid','far']:['far'];
    for(const level of choices){
      const key=level+'/'+variant,sub=new THREE.Group(),conifer=variant>=3;
      if(!protos.has(key))protos.set(key,level==='far'?distantPrototype(variant):conifer?coniferPrototype(variant,level==='near'):treePrototype(variant,level==='near'));
      const g=protos.get(key);let triangles;
      if(level==='far')triangles=instantiate(sub,g,conifer?coniferDistant:distant,rows,false);
      else{
        triangles=instantiate(sub,g.wood,bark,rows,level==='near');
        triangles+=instantiate(sub,g.leaves,conifer?needleMat:leaf,rows,level==='near');
      }
      sub.visible=level===tier;group.add(sub);levels[level]={sub,triangles};
      if(level===tier)trianglesByTier[tier]+=triangles;
    }
    cells.push({tier,x,z,size,levels,active:tier});
  }
  function update(position,survey){
    let active=0;
    for(const c of cells){
      const distance=Math.sqrt(cellDistanceSquared(position.x,position.z,c.x,c.z,c.size));
      const level=survey?c.tier:cameraTier(distance,c.tier,profile,c.active);
      if(!survey&&distance>(profile.maxTreeDistance??Infinity)){c.levels[c.active].sub.visible=false;continue;}
      c.levels[c.active].sub.visible=true;
      if(level!==c.active){
        c.levels[c.active].sub.visible=false;c.levels[level].sub.visible=true;c.active=level;
      }
      active+=c.levels[level].triangles;
    }
    return active;
  }
  return {group,counts,trianglesByTier,update,artMaterials,triangles:Object.values(trianglesByTier).reduce((a,b)=>a+b,0)};
}

function grassGeometry(variant,blades){
  const rng=random(9331+variant),p=[],c=[],idx=[];
  const colors=[new THREE.Color(0x64853e),new THREE.Color(0x92a55b),new THREE.Color(0xa69e60)];
  for(let i=0;i<blades;i++){
    const a=i*2.399963+variant,dx=Math.cos(a),dz=Math.sin(a),x=(rng()-.5)*.45,z=(rng()-.5)*.45;
    const h=(variant===2?.54:.70)+rng()*.52,w=(variant===2?.09:.032)+rng()*.034,bend=(variant===2?.38:.19)+rng()*.30,s=p.length/3;
    p.push(x-dz*w,0,z+dx*w,x+dz*w,0,z-dx*w,
      x+dx*bend*.35-dz*w*.6,h*.58,z+dz*bend*.35+dx*w*.6,
      x+dx*bend*.35+dz*w*.6,h*.58,z+dz*bend*.35-dx*w*.6,x+dx*bend,h,z+dz*bend);
    idx.push(s,s+1,s+2,s+1,s+3,s+2,s+2,s+3,s+4);
    const col=colors[(i+variant)%3];
    for(const f of [.62,.62,.87,.87,1.1])c.push(col.r*f,col.g*f,col.b*f);
  }
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(c,3));g.setIndex(idx);g.computeVertexNormals();return g;
}
async function makeGroundCover(rows,profile){
  const group=new THREE.Group();group.name='Procedural roadside grass LOD';
  const mat=new THREE.MeshStandardMaterial({vertexColors:true,roughness:1,side:THREE.DoubleSide});
  const bins=new Map(),geos=[0,1,2].map(v=>grassGeometry(v,profile.grassBlades));let triangles=0;
  const size=32,cells=[],slice=slicer(profile.cooperative);
  for(const r of rows){
    const wait=slice();if(wait)await wait;
    const x=Math.floor(r[0]/size)*size,z=Math.floor(r[2]/size)*size,k=[x,z,r[5]].join('/');
    if(!bins.has(k))bins.set(k,{x,z,rows:[]});bins.get(k).rows.push(r);
  }
  for(const {x,z,rows:subset} of bins.values()){
    const wait=slice();if(wait)await wait;
    const count=instantiate(group,geos[subset[0][5]],mat,subset,false);
    triangles+=count;cells.push({x,z,count,mesh:group.children.at(-1)});
  }
  function update(position,survey){
    let active=0;
    for(const c of cells){
      // Hysteresis avoids edge flicker. Active counts exclude hidden cells,
      // but still include frustum-culled instances; not measured GPU triangles.
      c.mesh.visible=survey||cellDistanceSquared(position.x,position.z,c.x,c.z,size)
        <(profile.grassRadius+(c.mesh.visible?12:0))**2;
      if(c.mesh.visible)active+=c.count;
    }
    return active;
  }
  return {group,triangles,update};
}
function dataTex(im,colorspace,owned,repeat=false){
  const t=new THREE.DataTexture(im.data,im.width,im.height,THREE.RGBAFormat);
  t.colorSpace=colorspace;t.flipY=false;t.generateMipmaps=true;
  t.magFilter=THREE.LinearFilter;t.minFilter=THREE.LinearMipmapLinearFilter;
  t.anisotropy=8;if(repeat)t.wrapS=t.wrapT=THREE.RepeatWrapping;
  t.needsUpdate=true;owned?.push(t);return t;
}
async function shadeTerrain(mesh,labelImage,manifest,cooperative){
  // Read semantic map at vertex density, nearest only; never alter the map.
  const canvas=document.createElement('canvas'),size=505;canvas.width=canvas.height=size;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.imageSmoothingEnabled=false;
  ctx.drawImage(labelImage,0,0,size,size);
  const labels=ctx.getImageData(0,0,size,size).data;
  const p=mesh.geometry.attributes.position,n=mesh.geometry.attributes.normal,uv=mesh.geometry.attributes.uv;
  const o=manifest.origin,span=manifest.grid.extent_m,out=new Float32Array(p.count*3),slice=slicer(cooperative);
  for(let i=0;i<p.count;i++){
    if((i&255)===0){const wait=slice();if(wait)await wait;}
    const x=p.getX(i),z=p.getZ(i);
    const k=(Math.min(size-1,Math.floor(uv.getX(i)*size))+Math.min(size-1,Math.floor(uv.getY(i)*size))*size)*4;
    const edge=Math.max(0,Math.min(1,Math.min(x,z,span-x,span-z)/110));
    const rgb=terrainTint(o.easting+x,z-o.northing,n.getY(i),labels[k],edge);
    out.set(rgb,i*3);
  }
  mesh.geometry.setAttribute('color',new THREE.BufferAttribute(out,3));mesh.material.vertexColors=true;
}
export async function applyContext(scene,root,manifest,profile,base="./world/",ownedTextures=[]){
  const context=manifest.context,loader=new THREE.TextureLoader(),span=manifest.grid.extent_m;
  async function tex(file,colorspace,repeat=1){
    const t=await loader.loadAsync(new URL(file,new URL(base,location.href)).href);ownedTextures.push(t);t.flipY=false;t.colorSpace=colorspace;t.anisotropy=8;
    if(repeat!==1){t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(repeat,repeat);}return t;
  }
  const far=new Map();
  for(const r of manifest.viewshed||[])far.set(r.mesh,await tex(r.color,THREE.SRGBColorSpace));
  // Independent geometry-only viewshed also has its base map.
  root.traverse(o=>{
    if(o.isMesh&&far.has(o.name)){o.visible=profile.layers.far;o.material.color.set(0xffffff);o.material.map=far.get(o.name);o.material.needsUpdate=true;}
  });
  if(!context)return {treeTriangles:0,grassTriangles:0,treeTiers:{},treeCounts:{},update:()=>({grass:0,trees:0})};
  const art=materialData(),color=(im)=>dataTex(im,THREE.SRGBColorSpace,ownedTextures),normal=(im)=>dataTex(im,THREE.NoColorSpace,ownedTextures);
  const road=color(art.road),roadNormal=normal(art.roadNormal),roadRough=normal(art.rough),verge=color(art.verge),
    dryStone=color(art.stone),dryStoneNormal=normal(art.stoneNormal),hedge=color(art.hedge);
  const loaded=await Promise.allSettled([
    tex(manifest.files.orthophoto||'terrain-color.jpg',THREE.SRGBColorSpace),
    tex('terrain-roughness.png',THREE.NoColorSpace),tex('terrain-detail-normal.png',THREE.NoColorSpace,span/2),
    tex('verge-corridor-normal.png',THREE.NoColorSpace),
    tex('water-normal.png',THREE.NoColorSpace,1),tex('foliage.png',THREE.SRGBColorSpace),tex('tree-impostor.png',THREE.SRGBColorSpace),tex('needle-foliage.png',THREE.SRGBColorSpace),tex('conifer-impostor.png',THREE.SRGBColorSpace),
    tex('wall-stone-color.png',THREE.SRGBColorSpace),tex('wall-stone-normal.png',THREE.NoColorSpace),
    tex('wall-render-color.png',THREE.SRGBColorSpace),tex('wall-render-normal.png',THREE.NoColorSpace),
    tex('roof-slate-color.png',THREE.SRGBColorSpace),tex('roof-slate-normal.png',THREE.NoColorSpace),tex('building-openings.png',THREE.SRGBColorSpace),tex('landcover-class.png',THREE.NoColorSpace)
  ]);
  const failed=loaded.find(r=>r.status==='rejected');if(failed)throw failed.reason;
  const [ground,roughness,detail,vergeNormal,waterNormal,foliage,impostor,needle,coniferImpostor,stone,stoneNormal,render,renderNormal,slate,slateNormal,openings,landcover]=loaded.map(r=>r.value);
  // glTF UV convention applies to generated ground maps; PlaneGeometry foliage convention is conventional.
  for(const t of [foliage,impostor,needle,coniferImpostor]){t.flipY=true;t.needsUpdate=true;}
  // Corridor UVs clamp across the width and repeat along chainage.
  for(const t of [road,roadNormal,roadRough,verge,vergeNormal]){t.wrapT=THREE.RepeatWrapping;t.needsUpdate=true;}
  for(const t of [stone,stoneNormal,render,renderNormal,slate,slateNormal,dryStone,dryStoneNormal,hedge]){t.wrapS=t.wrapT=THREE.RepeatWrapping;t.needsUpdate=true;}
  root.traverse(o=>{
    if(!o.isMesh)return;
    if(o.name==='Terrain'){
      o.material.color.set(0xffffff);o.material.map=ground;o.material.roughness=1;o.material.roughnessMap=roughness;
      o.material.normalMap=detail;o.material.normalScale.set(.55,.55);o.receiveShadow=true;

    }else if(o.name==='Road'||o.name==='RoadVerge'){
      const isRoad=o.name==='Road';o.material.color.set(0xffffff);o.material.map=isRoad?road:verge;
      o.material.normalMap=isRoad?roadNormal:vergeNormal;o.material.normalScale.set(isRoad?.28:.65,isRoad?.28:.65);
      o.material.roughness=isRoad?1:.96;o.receiveShadow=true;
      if(isRoad)o.material.roughnessMap=roadRough;
      else{ // feathered gravel/soil beyond the asphalt; no elevated edge or route change
        o.material.transparent=true;o.material.depthWrite=false;o.material.alphaTest=.012;
      }
    }else if(o.name==='RoadsideWalls'||o.name==='RoadsideHedges'){
      const wall=o.name==='RoadsideWalls';o.material.color.set(0xffffff);
      o.material.map=wall?dryStone:hedge;
      if(wall)o.material.color.set(0xb8b8b0);
      if(wall){o.material.normalMap=dryStoneNormal;o.material.normalScale.set(.57,.57);}
      o.material.roughness=.95;o.material.side=THREE.DoubleSide;o.receiveShadow=true;
      o.castShadow=wall;
    }else if(o.name==='RoadMarkings'){
      o.material.roughness=.93;o.receiveShadow=true;
    }else if(o.name.startsWith('LakeSurface')){
      o.visible=profile.layers.lake;
      waterNormal.wrapS=waterNormal.wrapT=THREE.RepeatWrapping;waterNormal.needsUpdate=true;
      o.material=new THREE.MeshStandardMaterial({color:0x48717b,normalMap:waterNormal,roughness:.22,metalness:.12});
      o.material.normalScale.set(.65,.65);
    }else if(o.name.startsWith('Buildings')){
      const facade=o.name==='BuildingsOpenings',roof=o.name==='BuildingsRoofs',plaster=o.name==='BuildingsRenderWalls';
      o.material.color.set(0xffffff);
      o.material.map=facade?openings:roof?slate:plaster?render:stone;
      if(!facade){o.material.normalMap=roof?slateNormal:plaster?renderNormal:stoneNormal;o.material.normalScale.set(.62,.62);}
      o.material.roughness=facade?.72:.95;o.castShadow=!facade;o.receiveShadow=true;
    }
    o.material.needsUpdate=true;
  });
  const buildings=await (profile.cooperative?improveBuildingsAsync:improveBuildings)(root,manifest,{slate,stoneMap:stone,renderMap:render,renderNormal});
  const terrain=root.getObjectByName('Terrain');if(terrain&&!manifest.files.orthophoto)await shadeTerrain(terrain,landcover.image,manifest,profile.cooperative);
  const trees=await makeWoodland({...context,trees:profile.layers.trees?context.trees:[]},foliage,impostor,needle,coniferImpostor,manifest.route.xyz,profile);scene.add(trees.group);
  const grass=await makeGroundCover(profile.layers.grass?(context.ground_cover||[]):[],profile);scene.add(grass.group);
  const roadside=await (profile.cooperative?makeRoadsideArtAsync:makeRoadsideArt)(root,manifest,profile,foliage,landcover.image);scene.add(roadside.group);
  return {treeTriangles:trees.triangles,grassTriangles:grass.triangles+roadside.triangles,roadsideCounts:roadside.counts,buildings,treeTiers:trees.trianglesByTier,treeCounts:trees.counts,update:(p,s)=>({grass:grass.update(p,s)+roadside.update(p,s),trees:trees.update(p,s)})};
}
export function makeSky(){
  const im=skyData(),stride=im.width*4,flipped=new Uint8Array(im.data.length);
  for(let y=0;y<im.height;y++)flipped.set(im.data.subarray(y*stride,(y+1)*stride),(im.height-1-y)*stride);
  const t=dataTex({...im,data:flipped},THREE.SRGBColorSpace,null);
  t.wrapS=THREE.RepeatWrapping;
  const sky=new THREE.Mesh(new THREE.SphereGeometry(8500,64,32),new THREE.MeshBasicMaterial({map:t,side:THREE.BackSide,depthWrite:false,fog:false,toneMapped:false}));
  sky.renderOrder=-1000;sky.frustumCulled=false;return sky;
}
