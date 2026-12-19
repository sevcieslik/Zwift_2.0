import assert from 'node:assert/strict';
import fs from 'node:fs';
import {FocusGate,rideGrade,riderPower,FOCUS_MULTIPLIER} from '../public/visual-lab/ride-core.mjs';
import {ART_VERSION,WORLD_VERSION,materialData,skyData,terrainTint} from '../public/visual-lab/art.mjs';
import {validatePack} from '../public/visual-lab/route-stream.mjs';
import {Physics} from '../public/js/physics.js';

assert.equal(FOCUS_MULTIPLIER,3);
const f=new FocusGate();
assert.equal(f.update(0,599,200,true),false);
assert.equal(f.update(100,600,200,true),false);
assert.equal(f.update(3099,600,200,true),false);
assert.equal(f.update(3100,600,200,true),true);
assert.equal(f.update(3200,520,200,true),true);
assert.equal(f.update(3300,500,200,true),false);
f.update(5000,900,300,true);
assert.equal(f.update(8000,900,300,true),true);
assert.equal(f.update(8010,900,300,false),false);
assert.equal(f.update(10000,900,300,true),false); // no charge accumulated while paused
assert.equal(riderPower({connected:true,lastData:100,power:350,manual:800},200),350);
assert.equal(riderPower({connected:true,lastData:100,power:350,manual:800},3100),0);
assert.equal(riderPower({connected:false,manual:150},3100),150);
const m={section:{start_m:1000,length_m:100},route:{distance_m:[0,50,100],xyz:[[0,0,0],[50,5,0],[100,10,0]]}};
assert.ok(Math.abs(rideGrade(m,1050)-.10)<1e-9);
assert.ok(Math.abs(rideGrade(m,1000)-.10)<1e-9);
const p=new Physics({riderKg:75}),q=new Physics({riderKg:75});
let move=0,up=0;
for(let i=0;i<300;i++){move+=p.step(200,0,.033);up+=q.step(200,.10,.033);}
assert.ok(move>up&&up>0);
const idle=new Physics();assert.equal(idle.step(0,0,.1),0);
assert.equal(WORLD_VERSION,'R04g');assert.equal(ART_VERSION,'R04h');
const data=materialData();assert.equal(materialData(),data); // once per process / page
for(const im of Object.values(data)){assert.equal(im.data.length,im.width*im.height*4);assert.ok(im.data.some(v=>v!==0));}
const sky=skyData(128,64);for(let y=0;y<sky.height;y++)assert.deepEqual(sky.data.slice(y*512,y*512+4),sky.data.slice(y*512+508,y*512+512));
assert.deepEqual(terrainTint(1,2,.1,12,1),[1,1,1]);assert.deepEqual(terrainTint(1,2,.1,3,0),[1,1,1]);
assert.notDeepEqual(terrainTint(100,200,.30,3,1),[1,1,1]);
const html=fs.readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
const labHTML=fs.readFileSync(new URL('../public/visual-lab/index.html',import.meta.url),'utf8');
assert.ok(!html.includes('warpLabel'));assert.ok(!html.includes('id="pSprint"'));
assert.ok(!labHTML.includes('HIPER FOCUS'));
assert.ok(labHTML.includes('id="ridePlay"')&&labHTML.includes('id="rideConnect"'));
console.log('PASS — R04g pack compatibility, cached runtime materials, sky seam, protected terrain, manual/trainer power, physical grade, 3× FTP focus, no label');
