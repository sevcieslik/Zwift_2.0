import assert from 'node:assert/strict';
import * as THREE from 'three';
import {FrameBudget,summarizeFrames} from '../public/js/frame-budget.mjs';
import {improveBuildings} from '../public/visual-lab/building-art.js';
let t=0;const b=new FrameBudget(1);
const run=(ms,count)=>{for(let i=0;i<count;i++){t+=ms;b.observe(ms,t,true);}};
run(16.67,300);assert.equal(b.scale,1);
run(35,180);assert.ok(b.scale<1&&b.scale>=.65);
run(35,600);assert.equal(b.scale,.65);
run(16.67,1000);assert.ok(b.scale>.65);
b.setEnabled(false);run(40,500);assert.equal(b.scale,1);
assert.equal(summarizeFrames([16,16,16,80]).p95,80);
const c=new FrameBudget(1);for(let i=0;i<200;i++)c.observe(i===10?200:16.7,i*16.7,true);assert.equal(c.scale,1);
const root=new THREE.Group();
const points=[0,3,0,0,3,8,10,3,8,10,3,0,20,3,0,20,5,4,30,5,4,30,3,0];
const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(points,3));g.setIndex([0,1,2,0,2,3,4,5,6,4,6,7]);
const roof=new THREE.Mesh(g,new THREE.MeshStandardMaterial());roof.name='BuildingsRoofs';root.add(roof);
const w=new THREE.BufferGeometry();w.setAttribute('position',new THREE.Float32BufferAttribute([0,0,0,10,0,0,10,3,0,0,3,0],3));w.setIndex([0,2,1,0,3,2]);w.computeVertexNormals();
const wall=new THREE.Mesh(w,new THREE.MeshStandardMaterial());wall.name='BuildingsWalls';root.add(wall);
const info=improveBuildings(root,{origin:{easting:250000,northing:350000}},{slate:new THREE.Texture(),stoneMap:new THREE.Texture(),renderMap:new THREE.Texture()});
assert.deepEqual(info,{components:2,raised:1});
const p=roof.geometry.attributes.position;let ridge=0,old=0;
for(let i=0;i<p.count;i++){
  const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
  assert.ok(Number.isFinite(y));if(x<=10){ridge=Math.max(ridge,y);assert.ok(x>=0&&z>=0&&z<=8);
    if(x===0||x===10||z===0||z===8)assert.ok(Math.abs(y-3)<1e-5,'wall contact unchanged');
  }else old=Math.max(old,y);
}
assert.ok(ridge>4&&ridge<6);assert.equal(old,5);
assert.equal(wall.geometry.groups.reduce((n,g)=>n+g.count,0),6);
assert.ok(wall.geometry.attributes.color.array.every(Number.isFinite));
// Compare exact render primitive counts and pose across batch/non-batch variants.
globalThis.Image=class{set src(_){queueMicrotask(()=>this.onerror?.());}};
const ctx=new Proxy({},{get:(_t,key)=>key==='createLinearGradient'?()=>({addColorStop(){}}):()=>{}});
globalThis.document={createElement:()=>({width:0,height:0,getContext:()=>ctx})};
const {RiderModel}=await import('../public/js/rider.js');
const {defaultAppearance}=await import('../public/js/profile.js');
function count(model){let draws=0,tris=0;model.group.traverse(o=>{if(o.isMesh){draws+=Array.isArray(o.material)?o.geometry.groups.length:1;tris+=(o.geometry.index?.count||o.geometry.attributes.position.count)/3;}});return {draws,tris};}
const ap={...defaultAppearance(),kit:'uect'};
const unbatched=new RiderModel(ap,'baseline',{batch:false}),batched=new RiderModel(ap,'batched');
const before=count(unbatched),after=count(batched);
assert.ok(after.draws<before.draws*.65,'reduce draw submissions');
assert.equal(before.tris,after.tris,'no triangle detail removed');
for(let i=0;i<120;i++)batched.animate(1/60,12,85,{wkg:3});
assert.ok(batched.legs[0].limb.mesh.geometry.attributes.position.array.every(Number.isFinite));
unbatched.dispose();batched.dispose();
console.log('PASS — frame pacing and adaptive scale, no-missing roof footprint / existing pitch, facade material groups, exact triangle count and rider batching', {before,after,info});
