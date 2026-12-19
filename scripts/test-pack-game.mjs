import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import {createRequire} from 'node:module';
import {validateChainage,visualStation,roadIndex,leftLane,makeRidePath,wheelPose,originShift} from '../public/js/pack-game-core.mjs';
import {SpareCache} from '../public/visual-lab/route-stream.mjs';
const require=createRequire(import.meta.url);
const {buildRoute}=require('../lib/gpx.js');
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url));
const gpx=read('routes/snowdonia-rally.gpx');
const route=buildRoute(gpx.toString('utf8'),'snowdonia-rally');
route.id='snowdonia-rally';
route.source_sha256=crypto.createHash('sha256').update(gpx).digest('hex');
const map=JSON.parse(read('public/visual-lab/snowdonia-chainage.json'));
const pack={length_m:122200.40206054566,config:{gpx_sha256:route.source_sha256}};
assert.equal(validateChainage(map,route,pack),map);
assert.equal(visualStation(map,0),0);
assert.ok(Math.abs(visualStation(map,route.total)-pack.length_m)<.01);
assert.throws(()=>validateChainage(map,{...route,source_sha256:'changed'},pack));
assert.throws(()=>validateChainage(map,{...route,total:route.total+10},pack));
let last=0;
for(let d=0;d<=route.total;d+=4){
 const v=visualStation(map,d);assert.ok(v>=last);last=v;
}
assert.ok(map.max_compression_error_m<=.08);
const road=roadIndex({centreline_xyz:[[[0,0,0],[0,0,100]]],styles:[{width_m:6}]});
assert.deepEqual(leftLane([0,2,40],0,1,road),[1.44,2,40]);
assert.deepEqual(leftLane([0,2,40],0,-1,road),[-1.44,2,40]);
assert.deepEqual(leftLane([4,2,40],0,1,road),[4,2,40]);
const hold=roadIndex({centreline_xyz:[[[0,0,0],[0,0,100]]],styles:[{width_m:6,grade_hold:true}]});
assert.deepEqual(leftLane([0,2,40],0,1,hold),[0,2,40]);

// At the end of a mapped road the old nearest-road snap drops abruptly.
const lineManifest={section:{start_m:1000,length_m:50},route:{distance_m:[0,50],xyz:[[0,0,0],[0,0,50]]}};
const shortRoad=roadIndex({centreline_xyz:[[[0,0,0],[0,0,20]]],styles:[{width_m:6}]});
const path=makeRidePath(lineManifest,shortRoad);
let oldMax=0,newMax=0,oldPrev,newPrev;
for(let d=1000;d<=1050;d+=.15){
 const old=leftLane([0,0,d-1000],0,1,shortRoad),next=path(d);
 if(oldPrev){oldMax=Math.max(oldMax,Math.hypot(old[0]-oldPrev[0],old[2]-oldPrev[2]));
   newMax=Math.max(newMax,Math.hypot(next[0]-newPrev[0],next[2]-newPrev[2]));}
 oldPrev=old;newPrev=next;
}
assert.ok(oldMax>1,'reproduce hard lane snap');
assert.ok(newMax<.24,'continuous lane trajectory');
assert.ok(path(1005)[0]>1,'keeps UK left lane in well-mapped straight');
assert.equal(path(1040)[0],0,'unmatched area follows replay');
const heldPath=makeRidePath(lineManifest,hold);
assert.equal(heldPath(1010)[0],0);
for(const scale of [.86,1,1.14]){
 const terrain=(x,z)=>12+.16*z;
 const pose=wheelPose([0,12.06,20],0,1,terrain,scale);
 const a=Math.atan(pose.grade),r=.3355*scale;
 assert.ok(Math.abs(pose.grade-.16)<.0002,'bike pitch matches road');
 for(const wheel of [-.408,.585]){
   const z=scale*wheel,c=.335*scale;
   const wz=20+z*Math.cos(a)-c*Math.sin(a),wy=pose.y+z*Math.sin(a)+c*Math.cos(a)-r;
   assert.ok(Math.abs(wy-terrain(0,wz)-.06)<.0002,'both tyres follow plane');
 }
}
assert.deepEqual(originShift({easting:100,northing:200,elevation:50},{easting:120,northing:180,elevation:60}),[-20,-10,-20]);

// Exercise actual adapter logic without WebGL; browser-only kit image loads are stubbed.
globalThis.Image=class{set src(_){queueMicrotask(()=>this.onerror?.());}};
const {PackWorld}=await import('../public/js/pack-world.js');
const {VIEWS}=await import('../public/js/camera.js');
assert.equal(VIEWS.length,4);
const p=Object.create(PackWorld.prototype);
p.pack={length_m:300,total_segments:3,ready_count:2,segments:[1,2,3].map((id)=>({id,core_start_m:(id-1)*100,core_end_m:id*100}))};
p.map={legacy_length_m:300,anchors:[[0,0],[300,300]]};
Object.assign(p,{active:null,targetId:null,requested:null,lastTry:-Infinity,prefetchAt:-Infinity,level:'medium',error:''});
let loads=[],disposed=[];
p.cache=new SpareCache(async id=>{loads.push(id);if(id===3)throw Error('not ready');return {id,level:'medium'};},w=>disposed.push(w.id));
p.activate=function(w){if(this.active)disposed.push(this.active.id);this.active=w;this.error='';};
const settle=()=>new Promise(r=>setTimeout(r,0));
assert.equal(p.ensureDistance(0),false);
assert.equal(p.ensureDistance(0),false);await settle();
assert.equal(p.ensureDistance(1),true);await settle(); // prefetch only next
assert.deepEqual(loads,[1,2]);
assert.equal(p.ensureDistance(100),true);
assert.equal(p.active.id,2);
assert.deepEqual(disposed,[1]);
assert.equal(p.ensureDistance(220),false);await settle();
assert.equal(p.status().ground,false);assert.equal(p.error,'not ready');
assert.equal(p.ensureDistance(220),false);
assert.deepEqual(loads,[1,2,3]); // retry throttled
const html=read('public/index.html').toString();
for(const id of ['testBtn','testPanel','tSpeed','tJump','tSprint','tView','manual','profile','minimap','trainerBtn','hrBtn','weatherBtn','botAdd','worldEngine'])assert.ok(html.includes('id="'+id+'"'),id);
assert.ok(!html.includes('warpLabel'));
console.log('PASS — source GPX hash / monotone chainage, safe UK lane offset, real adapter loading / prefetch / missing segment block, four views, legacy test controls, continuous lane trajectory, wheel contact, scene-origin shift');
