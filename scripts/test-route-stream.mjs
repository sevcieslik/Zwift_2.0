import assert from 'node:assert/strict';
import {validatePack,segmentAt,localSample,validateSegment,SpareCache} from '../public/visual-lab/route-stream.mjs';
const pack={schema:'svift.route-pack/0.1',config:{builder_version:'R04g',gpx_sha256:'abc'},data_mode:'synthetic',length_m:2100,
  segments:[{id:1,core_start_m:0,core_end_m:1000,scene_start_m:0,scene_end_m:1120,manifest:'segment_0001/manifest.json'},
    {id:2,core_start_m:1000,core_end_m:2000,scene_start_m:880,scene_end_m:2100,manifest:'segment_0002/manifest.json'},
    {id:3,core_start_m:2000,core_end_m:2100,scene_start_m:1880,scene_end_m:2100,manifest:'segment_0003/manifest.json'}]};
validatePack(pack,'R04g');
for(const [d,id] of [[-1,1],[0,1],[999.99,1],[1000,2],[1999,2],[2000,3],[2100,3],[9999,3]])assert.equal(segmentAt(pack,d).id,id);
assert.throws(()=>validatePack({...pack,length_m:2200},'R04g'));
const m={schema:'svift.world/0.1',builder_version:'R04g',source:{gpx_sha256:'abc'},data_mode:'synthetic',
  section:{start_m:880,length_m:1220},qa:{road_geometry_mode:'mapped_osm'},route:{distance_m:[0,120,1220],xyz:[[0,1,0],[120,1,0],[1220,1,0]]}};
validateSegment(m,pack,pack.segments[1]);assert.deepEqual(localSample(m,1000),[120,1,0]);
assert.deepEqual(localSample(m,1050),[170,1,0]);assert.throws(()=>validateSegment(m,pack,pack.segments[0]));
let loaded=[],disposed=[],pending=0,maxPending=0;
const cache=new SpareCache(async id=>{pending++;maxPending=Math.max(maxPending,pending);await new Promise(r=>setTimeout(r,4));pending--;loaded.push(id);if(id===9)throw Error('blocked');return{id};},w=>disposed.push(w.id));
await Promise.all([cache.prepare(2),cache.prepare(2)]);assert.deepEqual(loaded,[2]);
assert.equal(cache.take(2).id,2);assert.equal(cache.take(2),null);
await Promise.all([cache.prepare(3),cache.prepare(4)]);assert.deepEqual(loaded,[2,3,4]);assert.deepEqual(disposed,[3]);
assert.equal(cache.take(4).id,4);assert.equal(maxPending,1);
await assert.rejects(cache.prepare(9));await cache.prepare(5);assert.equal(cache.take(5).id,5);
console.log('PASS — pack validation, global chainage, boundary lookup, bounded serial spare, blocked-load recovery');
