// R03a visual proxies. All placement derives from the world manifest; the
// procedural textures and tree meshes are original artwork, not measured assets.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

function random(seed) {
  return ()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;};
}
function tint(geom,hex,randomize=0) {
  const color=new THREE.Color(hex),p=geom.attributes.position;
  const rng=random(p.count+Math.round(color.g*10000));
  const a=new Float32Array(p.count*3);
  for(let i=0;i<p.count;i++){
    const f=1+(rng()-0.5)*randomize;
    a[i*3]=color.r*f;a[i*3+1]=color.g*f;a[i*3+2]=color.b*f;
  }
  geom.setAttribute('color',new THREE.BufferAttribute(a,3));return geom;
}
function limb(a,b,r0,r1,color){
  const av=new THREE.Vector3(...a),bv=new THREE.Vector3(...b),d=bv.clone().sub(av);
  const geom=new THREE.CylinderGeometry(r1,r0,d.length(),7,1);
  const q=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),d.normalize());
  geom.applyQuaternion(q);geom.translate(...av.add(bv).multiplyScalar(0.5).toArray());
  return tint(geom,color,0.13);
}
function treePrototype(variant){
  const rng=random(491+variant*971);
  const pieces=[limb([0,0,0],[0,0.83,0],0.022,0.006,0x655343)];
  const greens=[0x3e633c,0x4e7040,0x49643b,0x567448,0x375934];
  // Multiple overlapping rounded lobes with shape perturbation; no authored
  // species claim, simple proxy pending detailed real/licensed foliage.
  for(let k=0;k<6;k++){
    const angle=k*2.39996+variant,rad=k===5?0:0.16+rng()*0.065;
    const x=Math.cos(angle)*rad,z=Math.sin(angle)*rad,y=k===5?0.80:0.52+rng()*0.23;
    const pos=[x,y,z];
    if(k!==5)pieces.push(limb([0,0.32+rng()*0.18,0],pos,0.009,0.0025,0x635442));
    const geom=new THREE.SphereGeometry(1,12,8);
    const p=geom.attributes.position;
    for(let i=0;i<p.count;i++){
      const vx=p.getX(i),vy=p.getY(i),vz=p.getZ(i);
      // Analytic perturbation avoids cracks along shared seam vertices.
      const f=1+0.095*Math.sin(vx*9+variant)*Math.cos(vz*8+vy*6)+0.045*Math.sin(vy*15+vz*7);
      p.setXYZ(i,vx*f,vy*f,vz*f);
    }
    geom.computeVertexNormals();
    const r=0.145+rng()*0.072;
    geom.scale(r,r*(k===5?1.08:0.90+rng()*0.20),r);
    geom.translate(x,y,z);
    pieces.push(tint(geom,greens[(k+variant)%greens.length],0.18));
  }
  const geometry=mergeGeometries(pieces,false);
  for(const p of pieces)p.dispose();
  if(!geometry)throw Error('Unable to build tree proxy');
  return geometry;
}

export function makeWoodland(context){
  const group=new THREE.Group();group.name='Mapped woodland proxies';
  const material=new THREE.MeshStandardMaterial({vertexColors:true,roughness:0.95,metalness:0});
  const obj=new THREE.Object3D();
  let triangles=0;
  for(let variant=0;variant<3;variant++){
    const rows=context.trees.filter(r=>r[5]===variant);
    if(!rows.length)continue;
    const geom=treePrototype(variant);
    const mesh=new THREE.InstancedMesh(geom,material,rows.length);
    rows.forEach(([x,y,z,h,a],i)=>{
      obj.position.set(x,y,z);obj.rotation.set(0,a,0);
      obj.scale.set(h,h,h);obj.updateMatrix();mesh.setMatrixAt(i,obj.matrix);
    });
    mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();
    triangles+=rows.length*(geom.index?geom.index.count:geom.attributes.position.count)/3;
    group.add(mesh);
  }
  return {group,triangles};
}

export async function applyContext(scene,root,manifest){
  const context=manifest.context,loader=new THREE.TextureLoader();
  const span=manifest.grid.extent_m;
  async function tex(file,colorspace,repeat=1){
    const t=await loader.loadAsync('./world/'+file);
    t.flipY=false;t.colorSpace=colorspace;t.anisotropy=8;
    if(repeat!==1){t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(repeat,repeat);}
    return t;
  }
  const [ground,roughness,detail,road,roadNormal]=await Promise.all([
    tex(manifest.files.orthophoto||'terrain-color.jpg',THREE.SRGBColorSpace),
    tex('terrain-roughness.png',THREE.NoColorSpace),
    tex('terrain-detail-normal.png',THREE.NoColorSpace,span/4),
    // Road mesh UV is local XY/8 metres; repeat twice for 4m texture tiles.
    tex('road-color.png',THREE.SRGBColorSpace,2),
    tex('road-normal.png',THREE.NoColorSpace,2)
  ]);
  root.traverse(o=>{
    if(!o.isMesh)return;
    if(o.name==='Terrain'){
      o.material.color.set(0xffffff);o.material.map=ground;
      o.material.roughness=1;o.material.roughnessMap=roughness;
      o.material.normalMap=detail;o.material.normalScale.set(0.48,0.48);
      o.material.needsUpdate=true;
    } else if(o.name==='Road'){
      o.material.color.set(0xffffff);o.material.map=road;
      o.material.normalMap=roadNormal;o.material.normalScale.set(0.65,0.65);
      o.material.roughness=0.92;o.material.needsUpdate=true;
    }
  });
  const trees=makeWoodland(context);scene.add(trees.group);
  return trees.triangles;
}

export function makeSky(){
  const geom=new THREE.SphereGeometry(4500,40,20);
  const p=geom.attributes.position,colors=new Float32Array(p.count*3);
  const horizon=new THREE.Color(0xc0ccd2),zenith=new THREE.Color(0x6798bd),low=new THREE.Color(0xa9b8bb);
  const c=new THREE.Color();
  for(let i=0;i<p.count;i++){
    const y=p.getY(i)/4500;
    if(y>=0)c.copy(horizon).lerp(zenith,Math.pow(y,0.6));
    else c.copy(horizon).lerp(low,Math.min(1,-y*3));
    colors[i*3]=c.r;colors[i*3+1]=c.g;colors[i*3+2]=c.b;
  }
  geom.setAttribute('color',new THREE.BufferAttribute(colors,3));
  const sky=new THREE.Mesh(geom,new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.BackSide,depthWrite:false,fog:false,toneMapped:false}));
  sky.renderOrder=-1000;sky.frustumCulled=false;return sky;
}
