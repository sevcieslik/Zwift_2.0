import assert from 'node:assert/strict';
import * as THREE from 'three';
import {makeRoadsideArt,readBarrierSlices,terrainSampler} from '../public/visual-lab/roadside-art.js';
import {PROFILES} from '../public/visual-lab/quality.mjs';
import {AnatomicalLimb,sculptTorso,sculptHead,shoeSurface} from '../public/js/rider-mesh.mjs';
globalThis.Image=class{set src(_){queueMicrotask(()=>this.onerror?.());}};
const {RiderModel}=await import('../public/js/rider.js');
const {defaultAppearance}=await import('../public/js/profile.js');
const {kitMaterials}=await import('../public/js/kits.js');
const {kitsReady}=await import('../public/js/kits.js');await kitsReady;
function ensureGeometry(g){
  for(const name of ['position','normal','uv'])if(g.attributes[name])assert.ok(g.attributes[name].array.every(Number.isFinite),name);
  if(g.index)assert.ok(g.index.array.every(i=>i<g.attributes.position.count),'index bounds');
}
const v=(x,y,z)=>new THREE.Vector3(x,y,z);
for(const kind of ['arm','leg']){
  const l=new AnatomicalLimb(kind,Array.from({length:kind==='leg'?3:2},()=>new THREE.MeshStandardMaterial()));
  for(let t=0;t<=20;t++){
    l.update(v(0,1,0),v(0,.6,.25*Math.sin(t/6)),v(0,.2,.3*Math.cos(t/7)));ensureGeometry(l.mesh.geometry);
  }
  // Material borders at identical centre/ring positions, not separate joints.
  const g=l.mesh.geometry,profile=l.rings,p=g.attributes.position;
  for(let j=1;j<profile.length;j++)if(profile[j].t===profile[j-1].t){
    const a=profile[j-1].offset,b=profile[j].offset;
    for(let i=0;i<=l.segments;i++)assert.ok(v(p.getX(a+i),p.getY(a+i),p.getZ(a+i)).distanceTo(v(p.getX(b+i),p.getY(b+i),p.getZ(b+i)))<.004);
  }
}
for(const g of [sculptHead(),sculptTorso(),shoeSurface(),shoeSurface(true)])ensureGeometry(g);
// Mock drawing API only to verify kit resources and material wiring; not a
// claim about pixels/branding visual fidelity.
const ctx=new Proxy({}, {get:(_t,key)=>key==='createLinearGradient'?()=>({addColorStop(){}}):()=>{}});
globalThis.document={createElement:()=>({width:0,height:0,getContext:()=>ctx})};
const material=kitMaterials('uect');
assert.notEqual(material.thighLeft.map,material.thighRight.map);
assert.notEqual(material.sockLeft.map,material.sockRight.map);
assert.equal(material.shoe.color.getHex(),0xf5f4f1);
for(const kit of ['', 'uect'])for(const headwear of ['cap','helmet']){
  const model=new RiderModel({...defaultAppearance(),kit,headwear},'test');
  assert.equal(model.legs.length,2);assert.equal(model.arms.length,2);
  for(let i=0;i<120;i++)model.animate(1/60,12,90,{wkg:i<60?2:8,grade:.095});
  model.group.traverse(m=>{if(m.isMesh)ensureGeometry(m.geometry);});
  model.dispose();
}
const group=new THREE.Group(),N=101,step=2,p=[],idx=[];
for(let z=0;z<N;z++)for(let x=0;x<N;x++)p.push(x*step,.005*x*step,z*step);
const gg=new THREE.BufferGeometry();gg.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
const ground=new THREE.Mesh(gg,new THREE.MeshStandardMaterial());ground.name='Terrain';group.add(ground);
const terrain={grid:{size:N,spacing_m:step,extent_m:200},origin:{easting:255000,northing:356000,elevation:0}};
assert.ok(Math.abs(terrainSampler(terrain,group)(100,100)-.5)<1e-6);
function barrier(name,x,z,width,height){
  const a=[[x-width/2,0,z],[x+width/2,0,z],[x+width*.3,height,z],[x-width*.3,height,z]];
  const b=a.map(q=>[q[0],q[1],q[2]+1.5]);
  const vertices=[];for(const [k,l] of [[1,2],[2,3],[3,0]])vertices.push(a[k],b[k],b[l],a[l]);vertices.push(...a,...b);
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(vertices.flat(),3));
  const m=new THREE.Mesh(g,new THREE.MeshStandardMaterial());m.name=name;return m;
}
const wall=barrier('RoadsideWalls',104.6,40,.56,.9),hedge=barrier('RoadsideHedges',95.4,50,1.06,1.25);
group.add(wall,hedge);assert.equal(readBarrierSlices(wall).length,1);
const manifest={...terrain,road_network:{centreline_xyz:[[[100,.5,15],[100,.5,185]]],styles:[{width_m:6,road_class:'secondary',grade_hold:false}]},route:{xyz:[[100,.5,15],[100,.5,40],[100,.5,60],[100,.5,80],[100,.5,100],[100,.5,120],[100,.5,140],[100,.5,160],[100,.5,185]]},context:{class_ids:{grass:3,heath:4,scrub:5,woods:6,wetland:7}}};
const profile={...PROFILES.medium,quality:'medium',layers:{grass:true}};
const detail=makeRoadsideArt(group,manifest,profile,new THREE.Texture(),null,()=>3);
assert.ok(detail.counts.stones>5);assert.ok(detail.counts.hedgeClusters>0);assert.ok(detail.counts.grass>100);assert.ok(detail.counts.ditchQuads>0);
detail.group.traverse(o=>{if(o.isMesh)ensureGeometry(o.geometry);if(o.isInstancedMesh)assert.ok(o.instanceMatrix.array.every(Number.isFinite));});
assert.equal(detail.update({x:3000,z:3000},false),0,'distance culling');
assert.ok(detail.update({x:100,z:100},false)>0);
const excluded=makeRoadsideArt(group,manifest,profile,new THREE.Texture(),null,()=>12);
assert.equal(excluded.counts.grass,0);assert.equal(excluded.counts.ditchQuads,0);
console.log('PASS — continuous anatomical meshes and kit wiring, complete animated rider poses, R04g barrier decoder, roadside detail, hard landcover exclusion and LOD',detail.counts);
