// R04a: generated original foliage and surfaces; not photogrammetry or a surveyed asset inventory.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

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
  const g=new THREE.CylinderGeometry(r1,r0,d.length(),7,1);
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
  const narrow=variant===2, branches=high?13:8;
  for(let j=0;j<branches;j++){
    const height=.34+j*.52/branches+rng()*.05;
    const a=j*2.399963+variant;
    const r=(narrow?.15:.24)*(1-.68*Math.pow(Math.max(0,(height-.48)/.45),1.6))*(.65+rng()*.52);
    const tip=[Math.cos(a)*r+lean*height,height+.12,Math.sin(a)*r];
    wood.push(limb([lean*height,height-.02,0],tip,.006,.0014,0x6d5a45));
    const clusters=high?6:3;
    for(let k=0;k<clusters;k++){
      const f=.45+rng()*.85,angle=a+(rng()-.5)*1.6;
      const rr=r*f;
      const x=Math.cos(angle)*rr+lean*height,z=Math.sin(angle)*rr,y=height+.08+rng()*.14;
      const size=(narrow?.15:.21)*(.7+rng()*.65);
      // Crossed irregular cutout leaf clusters, no opaque sphere crowns.
      for(let q=0;q<(high?3:2);q++){
        const p=new THREE.PlaneGeometry(size,size*(.8+rng()*.5));
        p.rotateY(a+q*Math.PI/3+rng()*.5);p.rotateX((rng()-.5)*1.1);p.translate(x,y,z);
        leaves.push(tint(p,[0xe1ebd3,0xd5dfc7,0xf1eccd][(j+k)%3],.12));
      }
    }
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
export function makeWoodland(context,foliage,route){
  const group=new THREE.Group();group.name='Mapped woodland art';
  const bark=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.95});
  const leaf=new THREE.MeshStandardMaterial({map:foliage,alphaTest:.45,side:THREE.DoubleSide,vertexColors:true,roughness:.86});
  let triangles=0;
  const rows=context.trees;
  // Fixed corridor distance LOD: no moving-camera switching or pop.
  for(let variant=0;variant<3;variant++)for(const high of [true,false]){
    const subset=rows.filter(r=>r[5]===variant&&route.some(p=>(p[0]-r[0])**2+(p[2]-r[2])**2<90**2)===high);
    if(!subset.length)continue;
    const g=treePrototype(variant,high);
    triangles+=instantiate(group,g.wood,bark,subset,high);
    triangles+=instantiate(group,g.leaves,leaf,subset,high);
  }
  return {group,triangles};
}
function grassGeometry(variant){
  const rng=random(9331+variant),p=[],c=[],idx=[];
  const colors=[new THREE.Color(0x5a7039),new THREE.Color(0x80944d),new THREE.Color(0xb2aa6f)];
  for(let i=0;i<7;i++){
    const a=i*2.399963+variant,dx=Math.cos(a),dz=Math.sin(a),x=(rng()-.5)*.45,z=(rng()-.5)*.45;
    const h=.54+rng()*.60,w=.026+rng()*.033,bend=.16+rng()*.26,s=p.length/3;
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
function makeGroundCover(rows){
  const group=new THREE.Group();group.name='Procedural roadside tufts';
  const mat=new THREE.MeshStandardMaterial({vertexColors:true,roughness:1,side:THREE.DoubleSide});
  const bins=new Map(),geos=[0,1,2].map(grassGeometry);let triangles=0;
  for(const r of rows){
    const k=[Math.floor(r[0]/64),Math.floor(r[2]/64),r[5]].join('/');
    if(!bins.has(k))bins.set(k,[]);bins.get(k).push(r);
  }
  for(const subset of bins.values())triangles+=instantiate(group,geos[subset[0][5]],mat,subset,false);
  return {group,triangles};
}
export async function applyContext(scene,root,manifest){
  const context=manifest.context,loader=new THREE.TextureLoader(),span=manifest.grid.extent_m;
  async function tex(file,colorspace,repeat=1){
    const t=await loader.loadAsync('./world/'+file);t.flipY=false;t.colorSpace=colorspace;t.anisotropy=8;
    if(repeat!==1){t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(repeat,repeat);}return t;
  }
  const far=new Map();
  for(const r of manifest.viewshed||[])far.set(r.mesh,await tex(r.color,THREE.SRGBColorSpace));
  // Independent geometry-only viewshed also has its base map.
  root.traverse(o=>{
    if(o.isMesh&&far.has(o.name)){o.material.color.set(0xffffff);o.material.map=far.get(o.name);o.material.needsUpdate=true;}
  });
  if(!context)return {treeTriangles:0,grassTriangles:0};
  const [ground,roughness,detail,road,roadNormal,verge,vergeNormal,waterNormal,foliage]=await Promise.all([
    tex(manifest.files.orthophoto||'terrain-color.jpg',THREE.SRGBColorSpace),
    tex('terrain-roughness.png',THREE.NoColorSpace),tex('terrain-detail-normal.png',THREE.NoColorSpace,span/2),
    tex('road-color.png',THREE.SRGBColorSpace,4),tex('road-normal.png',THREE.NoColorSpace,4),
    tex('verge-color.png',THREE.SRGBColorSpace,4),tex('verge-normal.png',THREE.NoColorSpace,4),
    tex('water-normal.png',THREE.NoColorSpace,1),tex('foliage.png',THREE.SRGBColorSpace)
  ]);
  // glTF UV convention applies to generated ground maps; PlaneGeometry foliage convention is conventional.
  foliage.flipY=true;foliage.needsUpdate=true;
  root.traverse(o=>{
    if(!o.isMesh)return;
    if(o.name==='Terrain'){
      o.material.color.set(0xffffff);o.material.map=ground;o.material.roughness=1;o.material.roughnessMap=roughness;
      o.material.normalMap=detail;o.material.normalScale.set(.63,.63);o.receiveShadow=true;
    }else if(o.name==='Road'||o.name==='RoadVerge'){
      const isRoad=o.name==='Road';o.material.color.set(0xffffff);o.material.map=isRoad?road:verge;
      o.material.normalMap=isRoad?roadNormal:vergeNormal;o.material.normalScale.set(.65,.65);
      o.material.roughness=.92;o.receiveShadow=true;
    }else if(o.name.startsWith('LakeSurface')){
      waterNormal.wrapS=waterNormal.wrapT=THREE.RepeatWrapping;waterNormal.needsUpdate=true;
      o.material=new THREE.MeshStandardMaterial({color:0x48717b,normalMap:waterNormal,roughness:.22,metalness:.12});
      o.material.normalScale.set(.65,.65);
    }else if(o.name.startsWith('Buildings')){o.castShadow=true;o.receiveShadow=true;}
    o.material.needsUpdate=true;
  });
  const trees=makeWoodland(context,foliage,manifest.route.xyz);scene.add(trees.group);
  const grass=makeGroundCover(context.ground_cover||[]);scene.add(grass.group);
  return {treeTriangles:trees.triangles,grassTriangles:grass.triangles};
}
export function makeSky(){
  const geom=new THREE.SphereGeometry(8500,64,32);
  const p=geom.attributes.position,colors=new Float32Array(p.count*3);
  const horizon=new THREE.Color(0xd2d9d8),zenith=new THREE.Color(0x6c98b6),low=new THREE.Color(0xc0caca);
  const c=new THREE.Color();
  for(let i=0;i<p.count;i++){
    const y=p.getY(i)/8500;
    if(y>=0)c.copy(horizon).lerp(zenith,Math.pow(y,.44));
    else c.copy(horizon).lerp(low,Math.min(1,-y*3));
    colors[i*3]=c.r;colors[i*3+1]=c.g;colors[i*3+2]=c.b;
  }
  geom.setAttribute('color',new THREE.BufferAttribute(colors,3));
  const sky=new THREE.Mesh(geom,new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.BackSide,depthWrite:false,fog:false,toneMapped:false}));
  sky.renderOrder=-1000;sky.frustumCulled=false;return sky;
}
