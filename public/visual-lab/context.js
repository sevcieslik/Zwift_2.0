// R04d: generated original foliage and surfaces; not photogrammetry or a surveyed asset inventory.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { corridorTier, cellDistanceSquared, cameraTier } from './quality.mjs';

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
export function makeWoodland(context,foliage,impostor,needle,coniferImpostor,route,profile){
  const group=new THREE.Group();group.name='Mapped woodland LOD';
  const bark=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.95});
  const leaf=new THREE.MeshStandardMaterial({map:foliage,alphaTest:.36,side:THREE.DoubleSide,vertexColors:true,roughness:.86});
  const distant=new THREE.MeshStandardMaterial({map:impostor,alphaTest:.46,side:THREE.DoubleSide,vertexColors:true,roughness:.96});
  const needleMat=new THREE.MeshStandardMaterial({map:needle,alphaTest:.34,side:THREE.DoubleSide,vertexColors:true,roughness:.93});
  const coniferDistant=new THREE.MeshStandardMaterial({map:coniferImpostor,alphaTest:.46,side:THREE.DoubleSide,vertexColors:true,roughness:.96});
  const bins=new Map(),protos=new Map(),counts={near:0,mid:0,far:0},trianglesByTier={near:0,mid:0,far:0},cells=[];
  for(const r of context.trees){
    let ds=Infinity;for(const p of route)ds=Math.min(ds,(p[0]-r[0])**2+(p[2]-r[2])**2);
    const tier=corridorTier(Math.sqrt(ds),profile),variant=r[5],size=tier==='far'?96:48;
    const x=Math.floor(r[0]/size)*size,z=Math.floor(r[2]/size)*size,key=[tier,variant,x,z].join('/');
    if(!bins.has(key))bins.set(key,{tier,variant,x,z,size,rows:[]});
    bins.get(key).rows.push(r);counts[tier]++;
  }
  for(const {tier,variant,x,z,size,rows} of bins.values()){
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
      if(level!==c.active){
        c.levels[c.active].sub.visible=false;c.levels[level].sub.visible=true;c.active=level;
      }
      active+=c.levels[level].triangles;
    }
    return active;
  }
  return {group,counts,trianglesByTier,update,triangles:Object.values(trianglesByTier).reduce((a,b)=>a+b,0)};
}

function grassGeometry(variant,blades){
  const rng=random(9331+variant),p=[],c=[],idx=[];
  const colors=[new THREE.Color(0x5a7039),new THREE.Color(0x80944d),new THREE.Color(0xb2aa6f)];
  for(let i=0;i<blades;i++){
    const a=i*2.399963+variant,dx=Math.cos(a),dz=Math.sin(a),x=(rng()-.5)*.45,z=(rng()-.5)*.45;
    const h=.55+rng()*.48,w=.052+rng()*.036,bend=.16+rng()*.26,s=p.length/3;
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
function makeGroundCover(rows,profile){
  const group=new THREE.Group();group.name='Procedural roadside grass LOD';
  const mat=new THREE.MeshStandardMaterial({vertexColors:true,roughness:1,side:THREE.DoubleSide});
  const bins=new Map(),geos=[0,1,2].map(v=>grassGeometry(v,profile.grassBlades));let triangles=0;
  const size=32,cells=[];
  for(const r of rows){
    const x=Math.floor(r[0]/size)*size,z=Math.floor(r[2]/size)*size,k=[x,z,r[5]].join('/');
    if(!bins.has(k))bins.set(k,{x,z,rows:[]});bins.get(k).rows.push(r);
  }
  for(const {x,z,rows:subset} of bins.values()){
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
  const loaded=await Promise.allSettled([
    tex(manifest.files.orthophoto||'terrain-color.jpg',THREE.SRGBColorSpace),
    tex('terrain-roughness.png',THREE.NoColorSpace),tex('terrain-detail-normal.png',THREE.NoColorSpace,span/2),
    tex('road-corridor-color.png',THREE.SRGBColorSpace),tex('road-corridor-normal.png',THREE.NoColorSpace),tex('road-corridor-roughness.png',THREE.NoColorSpace),
    tex('verge-corridor.png',THREE.SRGBColorSpace),tex('verge-corridor-normal.png',THREE.NoColorSpace),
    tex('water-normal.png',THREE.NoColorSpace,1),tex('foliage.png',THREE.SRGBColorSpace),tex('tree-impostor.png',THREE.SRGBColorSpace),tex('needle-foliage.png',THREE.SRGBColorSpace),tex('conifer-impostor.png',THREE.SRGBColorSpace),
    tex('wall-stone-color.png',THREE.SRGBColorSpace),tex('wall-stone-normal.png',THREE.NoColorSpace),
    tex('wall-render-color.png',THREE.SRGBColorSpace),tex('wall-render-normal.png',THREE.NoColorSpace),
    tex('roof-slate-color.png',THREE.SRGBColorSpace),tex('roof-slate-normal.png',THREE.NoColorSpace),tex('building-openings.png',THREE.SRGBColorSpace),tex('roadside-stone.png',THREE.SRGBColorSpace),tex('roadside-stone-normal.png',THREE.NoColorSpace),tex('roadside-hedge.png',THREE.SRGBColorSpace)
  ]);
  const failed=loaded.find(r=>r.status==='rejected');if(failed)throw failed.reason;
  const [ground,roughness,detail,road,roadNormal,roadRough,verge,vergeNormal,waterNormal,foliage,impostor,needle,coniferImpostor,stone,stoneNormal,render,renderNormal,slate,slateNormal,openings,dryStone,dryStoneNormal,hedge]=loaded.map(r=>r.value);
  // glTF UV convention applies to generated ground maps; PlaneGeometry foliage convention is conventional.
  for(const t of [foliage,impostor,needle,coniferImpostor]){t.flipY=true;t.needsUpdate=true;}
  // Corridor UVs clamp across the width and repeat along chainage.
  for(const t of [road,roadNormal,roadRough,verge,vergeNormal]){t.wrapT=THREE.RepeatWrapping;t.needsUpdate=true;}
  for(const t of [stone,stoneNormal,render,renderNormal,slate,slateNormal,dryStone,dryStoneNormal,hedge]){t.wrapS=t.wrapT=THREE.RepeatWrapping;t.needsUpdate=true;}
  root.traverse(o=>{
    if(!o.isMesh)return;
    if(o.name==='Terrain'){
      o.material.color.set(0xffffff);o.material.map=ground;o.material.roughness=1;o.material.roughnessMap=roughness;
      o.material.normalMap=detail;o.material.normalScale.set(.43,.43);o.receiveShadow=true;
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
      if(wall){o.material.normalMap=dryStoneNormal;o.material.normalScale.set(.72,.72);}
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
  const trees=makeWoodland({...context,trees:profile.layers.trees?context.trees:[]},foliage,impostor,needle,coniferImpostor,manifest.route.xyz,profile);scene.add(trees.group);
  const grass=makeGroundCover(profile.layers.grass?(context.ground_cover||[]):[],profile);scene.add(grass.group);
  return {treeTriangles:trees.triangles,grassTriangles:grass.triangles,treeTiers:trees.trianglesByTier,treeCounts:trees.counts,update:(p,s)=>({grass:grass.update(p,s),trees:trees.update(p,s)})};
}
export function makeSky(){
  const geom=new THREE.SphereGeometry(8500,128,64);
  const p=geom.attributes.position,colors=new Float32Array(p.count*3);
  const horizon=new THREE.Color(0xd2d9d8),zenith=new THREE.Color(0x6c98b6),low=new THREE.Color(0xc0caca);
  const c=new THREE.Color();
  for(let i=0;i<p.count;i++){
    const y=p.getY(i)/8500;
    if(y>=0)c.copy(horizon).lerp(zenith,Math.pow(y,.44));
    else c.copy(horizon).lerp(low,Math.min(1,-y*3));
    if(y>.025){
      const x=p.getX(i)/8500,z=p.getZ(i)/8500;
      const cloud=Math.max(0,Math.sin(x*13+z*9+Math.sin(y*16))*Math.cos(z*18-x*5)+.35*Math.sin(x*34+z*29)-.33);
      c.lerp(horizon,Math.min(.55,cloud*.46)*Math.min(1,y*9));
    }
    colors[i*3]=c.r;colors[i*3+1]=c.g;colors[i*3+2]=c.b;
  }
  geom.setAttribute('color',new THREE.BufferAttribute(colors,3));
  const sky=new THREE.Mesh(geom,new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.BackSide,depthWrite:false,fog:false,toneMapped:false}));
  sky.renderOrder=-1000;sky.frustumCulled=false;return sky;
}
