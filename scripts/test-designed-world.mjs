import assert from 'node:assert/strict';
import routeModule from '../lib/designed-route.js';
import segmentModule from '../lib/segments.js';
import {DesignedCourse,HALF_WIDTH} from '../public/js/designed-course.mjs';
import {buildDesignedScene} from '../public/js/designed-scene.js';
globalThis.Image=class{set src(_){queueMicrotask(()=>this.onerror?.());}};
const {DesignedWorld}=await import('../public/js/designed-world.js');
assert.equal(typeof DesignedWorld.create,'function');
import {Recorder,toTCX,toGPX} from '../public/js/recorder.js';
const route=routeModule.makeRoute(),c=new DesignedCourse(route);
assert.deepEqual(route,routeModule.makeRoute());
assert.equal(route.total,20000);assert.equal(route.x.length,4001);assert.ok(route.synthetic&&route.loop);
assert.equal(route.x[0],route.x.at(-1));assert.equal(route.y[0],route.y.at(-1));assert.equal(route.ele[0],route.ele.at(-1));
assert.ok(Math.max(...route.grade)<.081&&Math.min(...route.grade)>-.081);
let minRadius=Infinity,maxDelta=0,minStep=Infinity,maxStep=0,maxWheelError=0;
for(let i=0;i<c.n;i++){
 const f=c.frames[i],n=c.frames[i+1],angle=Math.abs(Math.atan2(n.dx*f.dz-n.dz*f.dx,n.dx*f.dx+n.dz*f.dz));
 minRadius=Math.min(minRadius,5/(angle||1e-9));const len=Math.hypot(n.x-f.x,n.z-f.z);minStep=Math.min(minStep,len);maxStep=Math.max(maxStep,len);
}
assert.ok(minRadius>100);assert.ok(minStep>4.99&&maxStep<5.01);
for(let d=0;d<route.total;d+=.5){
 const a=c.pose(d,1.35),b=c.pose(d+.5,1.35);maxDelta=Math.max(maxDelta,Math.abs(a.p[1]-b.p[1]));
 assert.ok(a.p.every(Number.isFinite)&&Math.abs(a.grade)<.083);
 const angle=Math.atan(a.grade);
 for(const z of [-.408,.585]){const f=z*Math.cos(angle)-.335*Math.sin(angle),ground=c.roadHeightAt(a.p[0]+a.dx*f,a.p[2]+a.dz*f,d),bottom=a.p[1]+z*Math.sin(angle)+.335*Math.cos(angle)-.3355;maxWheelError=Math.max(maxWheelError,Math.abs(bottom-ground));}
}
assert.ok(maxDelta<.05,'no sudden vertical jumps');assert.ok(maxWheelError<.001,'both wheel contacts within 1 mm');
for(const side of [-1,0,1]){
 const a=c.roadPoint(0,side*HALF_WIDTH),b=c.roadPoint(20000,side*HALF_WIDTH);assert.deepEqual(a,b);
}
const kom=route.segments;assert.equal(kom[0].len,5700);assert.equal(kom[0].gain,276);assert.ok(segmentModule.findSegments(route).some(s=>s.type==='kom'));
const rec=new Recorder(route,{name:'Test',weight:75});
rec.add({x:22,y:10,ele:78,power:170,hr:120,cadence:80,speed:8});
assert.equal(rec.toJSON().samples[0][1],null);assert.equal(rec.toJSON().samples[0][2],null);
assert.throws(()=>toGPX(rec.toJSON()));assert.ok(!toTCX(rec.toJSON()).includes('<Position>'));
const real=new Recorder({...route,synthetic:false},{name:'Test',weight:75});
real.add({x:22,y:10,ele:78,power:170,hr:120,cadence:80,speed:8});
assert.ok(toTCX(real.toJSON()).includes('<Position>'));assert.ok(toGPX(real.toJSON()).includes('<trkpt'));
const started=performance.now(),scene=await buildDesignedScene(c,'medium');
let totalMeshes=0,triangles=0;
scene.root.traverse(o=>{if(!o.isMesh)return;totalMeshes++;const g=o.geometry;assert.ok(g.attributes.position.array.every(Number.isFinite));triangles+=(g.index?.count||g.attributes.position.count)/3*(o.isInstancedMesh?o.count:1);});
const tests=[];
for(const d of [0,3600,6900,9300,13000,17000,19999]){
 const [x,y,z]=c.roadPoint(d);
 const stats=scene.update({x,y,z},false,'medium');
 let active=0,draws=0;scene.root.traverseVisible(o=>{if(o.isMesh){active+=(o.geometry.index?.count||o.geometry.attributes.position.count)/3*(o.isInstancedMesh?o.count:1);draws++;}});
 tests.push({d,active,draws,...stats});
}
// Verify the actual render buffer uses identical station coordinates, diagonal and upward-facing facets.
for(let k=0;k<80;k++){const g=scene.root.children[k].children[0].geometry,p=g.attributes.position,n=g.attributes.normal;
 assert.deepEqual(Array.from(g.index.array.slice(0,12)),[0,3,1,3,4,1,1,4,2,4,5,2]);
 for(let i=0;i<51;i++)for(let j=0;j<3;j++){const e=c.node(k*50+i,(j-1)*HALF_WIDTH),a=i*3+j;
 assert.ok(Math.hypot(e[0]-p.getX(a),e[1]-p.getY(a),e[2]-p.getZ(a))<.001);assert.ok(n.getY(a)>.98);}
}
assert.equal(scene.stats.roadChunks,80);assert.equal(scene.stats.houses,12);assert.equal(scene.stats.landmarks,1);assert.ok(scene.stats.scenicGroveTrees>500);
assert.ok(scene.stats.flowerClumps>1000);
// No more than 10% active triangle growth over D01 worst sampled station; draw budget remains bounded.
assert.ok(tests.every(x=>x.active<680000));
const dummy={active:{roadMaterials:[scene.roadMat],foliageMaterials:scene.foliageMaterials,waterMaterial:scene.waterMaterial},atmo:{t:10}};
DesignedWorld.prototype.updateWorldMaterials.call(dummy,{wet:1,day:1,cloud:1});assert.ok(scene.roadMat.roughness>=.7);assert.ok(scene.foliageMaterials.every(m=>m.emissiveIntensity>0));
DesignedWorld.prototype.updateWorldMaterials.call(dummy,{wet:0,day:0,cloud:0});assert.ok(scene.foliageMaterials.every(m=>m.emissiveIntensity===0));
assert.ok(tests.every(x=>x.trees<500000&&x.grass<22000),'nearby asset budgets');
assert.ok(tests.every(x=>x.draws<550),'bounded visible-scene objects before frustum culling');
console.log(JSON.stringify({status:'PASS',km:route.total/1000,ascent:route.ascent,minimumRadius:minRadius,maxWheelError,minStep,maxStep,maxHalfMetreVerticalChange:maxDelta,grade:[Math.min(...route.grade),Math.max(...route.grade)],segments:kom,setupMs:Math.round(performance.now()-started),...scene.stats,totalMeshes,triangles,tests},null,2));
