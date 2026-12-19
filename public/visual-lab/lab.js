import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {applyContext,makeSky} from './context.js';
import {ART_VERSION,WORLD_VERSION} from './art.mjs';
import {settings} from './quality.mjs';
import {validatePack,segmentAt,localSample,validateSegment,SpareCache} from './route-stream.mjs';

const $=id=>document.getElementById(id),params=new URLSearchParams(location.search);
const mode=params.get('renderer')==='webgpu'?'webgpu':'webgl';
const rideMode=params.get('ride')==='1';
const full=rideMode||params.get('full')==='1',profile=settings(params),scale=profile.scale,shadows=profile.shadows;
const buildVersion=ART_VERSION,speed=30/3.6;
// Rendering changes do not invalidate the immutable R04g geometry pack.
let solo=null;document.body.classList.toggle('ride-mode',rideMode);
const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(60,1,.1,10000);
const packURL=new URL('./full-route/index.json',location.href);
let renderer,pack,active,cache,sky,sun,shadowCell='',switching=null,preloadId=null,blockedId=null;
let total=0,distance=0,running=!rideMode,survey=false,qaVisible=false,dirty=true,last=0,fps=0;
let bench=null,frames=[],benchStats=[],switchStats=[],loadCount=0;
const controls=['bench','benchFull','play','reset','seek','qa','survey','quality','layer-trees','layer-grass','layer-far','layer-lake','layer-shadows','jump','km'];
function setControls(disabled){for(const id of controls)$(id).disabled=disabled;}
function summary(values){
  const a=values.filter(Number.isFinite);return a.length?{mean:a.reduce((s,v)=>s+v,0)/a.length,max:Math.max(...a)}:null;
}
function finishBench(reason='complete'){
  if(!bench)return;
  const b=bench;bench=null;running=false;setControls(false);
  if(!frames.length){$('streamStatus').textContent='Benchmark cancelled: '+reason;return;}
  const elapsed=frames.reduce((a,v)=>a+v,0),manifest=active.manifest;
  const data={renderer:mode,labVersion:buildVersion,worldVersion:manifest.builder_version,renderScale:scale,threeRevision:THREE.REVISION,
    dataMode:manifest.data_mode,route:manifest.source.gpx,section:manifest.section,fullRoutePack:full,
    globalStartM:b.start,globalEndM:distance,benchmarkEndM:distance,benchmarkSeconds:b.seconds,completion:reason,packReady:pack?.ready_count,
    loadedSegments:switchStats.slice(b.switchStart),viewport:[window.innerWidth,window.innerHeight],renderSize:[renderer.domElement.width,renderer.domElement.height],
    worldQA:manifest.qa,contextEnabled:Boolean(manifest.context),vegetationProxyTriangles:active.stats.treeTriangles||0,
    groundCoverTriangles:active.stats.grassTriangles||0,buildingOpeningProxies:manifest.context?.building_openings_proxies||0,
    treeTypes:manifest.context?.tree_types||{},treeTypeSource:manifest.context?.tree_type_source_counts||{},
    treeCountsByTier:active.stats.treeCounts||{},treeTrianglesByTier:active.stats.treeTiers||{},
    shadows,quality:profile.quality,layers:profile.layers,activeGrassTriangles:summary(benchStats.map(a=>a.grass)),
    activeTreeTriangles:summary(benchStats.map(a=>a.trees)),rendererReportedDrawCalls:summary(benchStats.map(a=>a.calls)),
    rendererReportedTriangles:summary(benchStats.map(a=>a.tris)),speed_kmh:30,assetLoadMs:active.loadMs,wallSeconds:(performance.now()-b.t)/1000,
    sampleSeconds:elapsed/1000,frames:frames.length,fps:1000*frames.length/elapsed,
    p95FrameMs:[...frames].sort((a,b)=>a-b)[Math.ceil(frames.length*.95)-1]};
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
  a.download='svift-'+buildVersion+'-'+(full?'route-':'')+mode+'-'+profile.quality+'-'+scale+'x-'+(shadows?'shadows':'no-shadows')+'-'+Math.round(b.start)+'m.json';a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),1000);
  $('streamStatus').textContent='Benchmark '+reason+'; report exported.';
}
function resize(){
  dirty=true;const w=innerWidth,h=innerHeight;
  if(bench)finishBench('viewport resized');
  renderer.setSize(w,h,false);solo?.resize();camera.aspect=w/h;camera.updateProjectionMatrix();
  $('resolution').textContent=renderer.domElement.width+' × '+renderer.domElement.height+' render resolution ('+scale+'×)';
}
async function getJSON(url){const res=await fetch(url,{cache:'no-store'});if(!res.ok)throw Error('Missing '+url.pathname);return res.json();}
async function refreshPack(){
  const next=validatePack(await getJSON(packURL),WORLD_VERSION);
  if(pack&&(next.config.gpx_sha256!==pack.config.gpx_sha256||JSON.stringify(next.config)!==JSON.stringify(pack.config)))
    throw Error('Route pack config changed; reload Visual Lab.');
  pack=next;return next;
}
function disposeWorld(world){
  if(!world)return;scene.remove(world.root);
  const geometries=new Set(),materials=new Set(),textures=new Set(world.textures);
  world.root.traverse(o=>{
    if(o.geometry)geometries.add(o.geometry);
    if(o.material)for(const m of Array.isArray(o.material)?o.material:[o.material]){
      materials.add(m);for(const v of Object.values(m))if(v?.isTexture)textures.add(v);
    }
    if(o.isInstancedMesh)o.dispose();
  });
  for(const x of geometries)x.dispose();for(const x of materials)x.dispose();for(const x of textures)x.dispose();
  world.root.clear();
}
async function loadWorld(url,record=null){
  const t=performance.now(),root=new THREE.Group(),textures=[],world={id:record?.id??0,root,textures,record};
  try{
    const manifest=await getJSON(url);world.manifest=manifest;
    if(record)validateSegment(manifest,pack,record);
    else if(manifest.schema!=='svift.world/0.1'||manifest.builder_version!==WORLD_VERSION)throw Error('Outdated single world; rebuild using world_builder.build.');
    const base=new URL('.',url),gltf=await new GLTFLoader().loadAsync(new URL(manifest.files.mesh,base).href);root.add(gltf.scene);
    // Read the existing regular graded TIN for camera clearance only.
    const terrain=gltf.scene.getObjectByName('Terrain'),positions=terrain?.geometry?.attributes?.position;
    const size=manifest.grid.size,step=manifest.grid.spacing_m;
    if(positions?.count===size*size)world.heightAt=(x,z)=>{
      const gx=x/step,gz=z/step;
      if(gx<0||gz<0||gx>size-1||gz>size-1)return NaN;
      const ix=Math.min(size-2,Math.floor(gx)),iz=Math.min(size-2,Math.floor(gz)),u=gx-ix,v=gz-iz;
      const i=iz*size+ix,a=positions.getY(i),b=positions.getY(i+1),c=positions.getY(i+size),d=positions.getY(i+size+1);
      return u+v<=1?a+u*(b-a)+v*(c-a):d+(1-u)*(c-d)+(1-v)*(b-d);
    };
    const debug=new THREE.Group();world.debug=debug;root.add(debug);debug.visible=false;
    function routeLine(xyz,color,offset=.6){
      const g=new THREE.BufferGeometry().setFromPoints(xyz.map(([x,y,z])=>new THREE.Vector3(x,y+offset,z)));
      debug.add(new THREE.Line(g,new THREE.LineBasicMaterial({color})));
    }
    routeLine(manifest.route.raw_xyz,0xffa21c,.72);routeLine(manifest.route.xyz,0x33e5fd,.84);
    for(const l of manifest.road_network?.centreline_xyz||[])routeLine(l,0x86ee83);
    const markerGeom=new THREE.SphereGeometry(.8,8,6);
    const mats=[0xff304d,0xe47dff,0xffd531].map(color=>new THREE.MeshBasicMaterial({color}));
    const used=new Set();
    (manifest.alignment?.states||manifest.route.xyz.map(()=>({status:'unmatched'}))).forEach((s,i)=>{
      const off=(manifest.road_network?.candidate_off_surface_m[i]||0)>1e-6;
      if(s.status==='matched'&&!s.grade_hold&&!off)return;
      const mat=mats[s.grade_hold?0:off?1:2];used.add(mat);
      const mark=new THREE.Mesh(markerGeom,mat);mark.position.set(...manifest.route.xyz[i]);mark.position.y+=1.1;debug.add(mark);
    });
    for(const m of mats)if(!used.has(m))m.dispose();if(!used.size)markerGeom.dispose();
    if(manifest.context||manifest.viewshed?.length)
      world.stats=await applyContext(root,gltf.scene,manifest,profile,base.href,textures);
    else{
      world.stats={update:()=>({grass:0,trees:0}),treeTriangles:0,grassTriangles:0};
      if(manifest.files.orthophoto){
        const tex=await new THREE.TextureLoader().loadAsync(new URL(manifest.files.orthophoto,base).href);
        textures.push(tex);tex.colorSpace=THREE.SRGBColorSpace;tex.flipY=false;
        gltf.scene.traverse(o=>{if(o.isMesh&&o.name==='Terrain'){o.material.map=tex;o.material.color.set(0xffffff);o.material.needsUpdate=true;}});
      }
    }
    world.loadMs=Math.round(performance.now()-t);return world;
  }catch(e){disposeWorld(world);throw e;}
}
async function loadSegment(id){
  // Index is refreshed so a pack can be generated while the Lab is running.
  await refreshPack();const rec=pack.segments[id-1];
  if(!rec||rec.status!=='ready')throw Error('Segment '+id+' not ready ('+(rec?.status||'unknown')+'). '+(rec?.error||'Continue the pack build, then press Play or Jump.'));
  return loadWorld(new URL(rec.manifest,packURL),rec);
}
function worldLabel(){
  const m=active.manifest;
  $('msg').textContent=(m.data_mode==='synthetic'?'SYNTHETIC TEST ONLY · not Snowdonia terrain':'Real DTM · R04h materials / R04g world')
    +' | '+mode+' | '+profile.quality+' | '+active.loadMs+' ms load';
  if(full)$('msg').textContent+=' | segment '+active.id+'/'+pack.total_segments+' · '+pack.ready_count+' ready';
  if(m.alignment){const a=m.alignment;$('msg').textContent+=' | OSM: '+a.counts.matched+' direct, '+a.counts.transition+' transitions, '+(a.counts.unmatched+a.counts.ambiguous+a.counts.discontinuity)+' unresolved · grade holds '+a.grade_holds;}
  if(m.road_network)$('msg').textContent+=' | Mapped roads '+(m.road_network.centreline_length_m/1000).toFixed(2)+' km · replay outside proxy asphalt '+m.road_network.candidate_off_surface_stations+' stations (QA)';
  else $('msg').textContent+=' | GPX road preview only';
  if(m.context)$('msg').textContent+=' | '+m.context.tree_proxies+' tree / '+m.context.building_proxies+' building proxies / '+(m.context.building_openings_proxies||0)+' facade details';
  if(m.context?.tree_types)$('msg').textContent+=' | broadleaf '+m.context.tree_types.broadleaf+' / conifer '+m.context.tree_types.conifer;
  if(m.viewshed?.length)$('msg').textContent+=' | '+(m.qa.viewshed_extent_m/1000).toFixed(1)+' km viewshed';
  $('attribution').hidden=!(m.context||m.road_network);
  $('profileInfo').textContent='Trees near/mid/far: '+Object.values(active.stats.treeCounts||{}).join('/')+' | '+Object.entries(profile.layers).filter(([k,v])=>!v).map(([k])=>k+' off').join(', ');
}
function activate(world){
  const previous=active;active=world;scene.add(world.root);world.debug.visible=qaVisible;
  if(previous)disposeWorld(previous);
  if(!sky&&(world.manifest.context||world.manifest.viewshed?.length)){sky=makeSky();scene.add(sky);}
  shadowCell='';sun.shadow.needsUpdate=true;dirty=true;last=0;loadCount++;
  switchStats.push({id:world.id,atM:distance,loadMs:world.loadMs});worldLabel();
  $('streamStatus').textContent=full?'Active '+world.id+'/'+pack.total_segments+' · '+loadCount+' scene loads':'Single-section preview';
  if(solo){solo.heading=null;$('rideStatus').textContent='Segment '+world.id+'/'+pack.total_segments+' · '+pack.ready_count+' ready'+(world.manifest.data_mode==='synthetic'?' · SYNTHETIC TEST':'');}
}
function prefetch(){
  if(!full||switching||!active||distance<active.record.core_end_m-250)return;
  const id=active.id+1;if(id>pack.segments.length||preloadId===id)return;
  preloadId=id;
  cache.prepare(id).then(()=>{if(!switching&&active?.id===id-1)$('streamStatus').textContent='Next segment '+id+' prepared';})
    .catch(e=>{if(!switching&&active?.id===id-1){$('streamStatus').textContent='Next: '+e.message;if(solo)$('rideStatus').textContent='Next segment not ready; generation can continue in background.';}});
}
function requestSwitch(id){
  if(switching||blockedId===id)return;
  const start=performance.now();
  $('streamStatus').textContent='Loading segment '+id+'…';if(solo)$('rideStatus').textContent='Loading segment '+id+'…';
  switching=(async()=>{
    try{
      await cache.prepare(id);
      if(segmentAt(pack,distance).id!==id)return; // scrubbed again: keep only one spare
      const world=cache.take(id);if(!world)throw Error('Prepared segment unavailable');
      activate(world);preloadId=null;blockedId=null;
      $('streamStatus').textContent+=' · transition '+Math.round(performance.now()-start)+' ms';
    }catch(e){if(segmentAt(pack,distance).id===id){blockedId=id;running=false;solo?.pause();finishBench('segment unavailable');$('streamStatus').textContent=e.message;if(solo){$('rideStatus').textContent='Segment '+id+' not ready. Continue pack build, then Ride.';$('ridePlay').textContent='Ride';}}}
    finally{switching=null;last=0;dirty=true;}
  })();
}
function seekTo(value){solo?.pause();distance=Math.max(0,Math.min(total,Number(value)||0));running=false;blockedId=null;dirty=true;$('seek').value=distance;}
function updateProgress(){
  $('seek').value=distance;
  if(document.activeElement!==$('km'))$('km').value=(distance/1000).toFixed(3);
}
function frame(now){
  const raw=last?now-last:0;last=now;
  if(full){
    const wanted=segmentAt(pack,distance);
    if(wanted.id!==active.id){requestSwitch(wanted.id);updateProgress();return;}
  }
  if(!running&&!bench&&!dirty)return;
  dirty=false;
  const dt=Math.min(.1,Math.max(0,raw/1000));
  let rideDelta=0;
  if(solo){
    const r=solo.advance(active.manifest,distance,dt,now,running);
    if(r.stale){pauseSolo('No fresh trainer data. Check connection and press Ride.');}
    rideDelta=r.delta;
  }
  if(running){
    // Freeze while a scene loads, not a teleport or a wall-clock catch-up.
    let next=Math.min(total,distance+(solo?rideDelta:speed*(bench?raw/1000:Math.min(.1,raw/1000))));
    if(bench)next=Math.min(next,bench.end);
    if(full&&segmentAt(pack,next).id!==active.id){
      if(bench){distance=active.record.core_end_m-1e-5;finishBench();dirty=true;}
      else{distance=active.record.core_end_m;requestSwitch(segmentAt(pack,distance).id);updateProgress();return;}
    }else distance=next;
  }
  if(distance>=total){running=false;if(solo){solo.pause();$('rideStatus').textContent='Route complete';}}
  const m=active.manifest;
  const p=new THREE.Vector3(...localSample(m,full?distance:distance+m.section.start_m));
  const dest=full?distance:distance+m.section.start_m;
  const target=new THREE.Vector3(...localSample(m,dest+18));
  if(target.distanceTo(p)<.1)target.copy(p).add(p.clone().sub(new THREE.Vector3(...localSample(m,dest-10))));
  if(solo)solo.render(m,distance,p,dt,running,total,active.heightAt);
  else if(survey){camera.position.copy(p).add(new THREE.Vector3(0,150,45));camera.lookAt(p);}
  else{camera.position.copy(p).add(new THREE.Vector3(0,1.65,0));target.y+=1.3;camera.lookAt(target);}
  if(sky)sky.position.copy(camera.position);
  if(shadows){
    const x=Math.round(p.x/profile.shadowStep)*profile.shadowStep,z=Math.round(p.z/profile.shadowStep)*profile.shadowStep,y=Math.round(p.y/profile.shadowStep)*profile.shadowStep,key=[x,y,z].join(',');
    if(key!==shadowCell){shadowCell=key;sun.target.position.set(x,y,z);sun.position.set(x+95,y+140,z-75);sun.shadow.needsUpdate=true;}
  }
  const counts=active.stats.update(p,survey);if(solo)solo.draw();else renderer.render(scene,camera);
  if(raw>0)fps=fps?fps*.95+1000/raw*.05:1000/raw;
  if(bench&&raw>0){
    frames.push(raw);const info=renderer.info?.render;benchStats.push({...counts,calls:info?.calls??info?.drawCalls,tris:info?.triangles});
    if(now-bench.t>=bench.seconds*1000||distance>=bench.end-1e-6)finishBench();
  }
  updateProgress();
  $('stats').textContent=distance.toFixed(0)+' m / '+total.toFixed(0)+' m · '+fps.toFixed(0)+' FPS · 30 km/h | active grass '+Math.round((counts.grass||0)/1000)+'k | trees '+Math.round((counts.trees||0)/1000)+'k tris';
  prefetch();
}
function pauseSolo(message){
  running=false;last=0;dirty=true;solo?.pause();
  if(message)$('rideStatus').textContent=message;
}
function toggleSolo(){
  if(!active)return;
  if(running)pauseSolo('Paused');
  else{
    if(distance>=total){$('rideStatus').textContent='Route complete. Export log or Restart.';return;}
    blockedId=null;preloadId=null;running=true;last=0;dirty=true;
    $('rideStatus').textContent='Riding · '+(pack?.ready_count||0)+' segments ready';
  }
}
async function init(){
  if(mode==='webgpu'){
    if(!navigator.gpu)throw Error('WebGPU unavailable. Try Chrome/Edge with a supported GPU.');
    renderer=new THREE.WebGPURenderer({canvas:$('view'),antialias:true});await renderer.init();
    if(!renderer.backend?.isWebGPUBackend)throw Error('WebGPU backend not active; fallback is not a valid WebGPU benchmark.');
  }else renderer=new THREE.WebGLRenderer({canvas:$('view'),antialias:true});
  renderer.setPixelRatio(scale);renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1;renderer.shadowMap.enabled=shadows;
  resize();window.addEventListener('resize',resize);
  scene.background=new THREE.Color(0xd2d9d8);scene.fog=new THREE.FogExp2(0xcbd5d7,.00055);
  scene.add(new THREE.HemisphereLight(0xe3edf8,0x777468,1.35));
  sun=new THREE.DirectionalLight(0xfff1dd,2.05);sun.position.set(95,140,-75);scene.add(sun,sun.target);
  if(shadows){sun.castShadow=true;sun.shadow.mapSize.set(profile.shadowSize,profile.shadowSize);
    Object.assign(sun.shadow.camera,{left:-90,right:90,top:90,bottom:-90,near:1,far:300});sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.bias=-.00015;sun.shadow.normalBias=.08;sun.shadow.autoUpdate=false;sun.shadow.needsUpdate=true;}
  if(rideMode){
    scene.add(camera);
    const {SoloRide}=await import('./ride-play.js');
    solo=await SoloRide.create({scene,camera,renderer,mode,onToggle:toggleSolo,
      onReset:()=>{seekTo(0);solo.reset();$('rideStatus').textContent='Ready';},
      onDirty:()=>{dirty=true;},onPause:pauseSolo});
    $('rideQA').href='?full=1&renderer='+mode+'&quality='+profile.quality+'&km='+Number(params.get('km')||0);
  }
  if(full){
    await refreshPack();total=pack.length_m;cache=new SpareCache(loadSegment,disposeWorld);
    const initial=Number(params.get('km')||0)*1000;
    distance=Math.max(0,Math.min(total,Number.isFinite(initial)?initial:0));
    const first=segmentAt(pack,distance);const world=await loadSegment(first.id);activate(world);
    $('benchFull').textContent='Segment benchmark';$('modeLink').textContent='Single-section lab';
    $('modeLink').href='?renderer='+mode+'&quality='+profile.quality;
  }else{
    const world=await loadWorld(new URL('./world/manifest.json',location.href));
    total=world.manifest.section.length_m;activate(world);
    $('modeLink').textContent='Full-route lab';$('modeLink').href='?full=1&renderer='+mode+'&quality='+profile.quality;
  }
  if(solo){$('ridePlay').disabled=false;$('rideReset').disabled=false;}
  $('seek').max=total;$('km').max=total/1000;$('km').value=(distance/1000).toFixed(3);setControls(false);
  $('quality').value=profile.quality;$('quality').onchange=e=>{params.set('quality',e.target.value);if(full)params.set('km',distance/1000);location.search=params.toString();};
  for(const [key,value] of Object.entries({...profile.layers,shadows})){
    const control=$('layer-'+key);control.checked=value;control.onchange=e=>{params.set(key,e.target.checked?'1':'0');if(full)params.set('km',distance/1000);location.search=params.toString();};
  }
  if(full)for(const a of document.querySelectorAll('a[href^="?renderer="]'))a.addEventListener('click',()=>{
    const u=new URL(a.href);u.searchParams.set('full','1');u.searchParams.set('km',distance/1000);a.href=u.href;
  });
  $('qa').onclick=()=>{dirty=true;qaVisible=!qaVisible;active.debug.visible=qaVisible;$('qa').textContent=qaVisible?'Hide QA':'Alignment QA';$('legend').hidden=!qaVisible;};
  $('survey').onclick=()=>{dirty=true;survey=!survey;running=false;$('survey').textContent=survey?'Ride view':'Survey view (QA)';};
  $('play').onclick=()=>{dirty=true;blockedId=null;running=!running;};
  $('reset').onclick=()=>{seekTo(0);running=true;};
  $('seek').oninput=e=>seekTo(e.target.value);
  $('jump').onclick=()=>seekTo(Number($('km').value)*1000);
  $('km').onkeydown=e=>{if(e.key==='Enter')$('jump').click();};
  const startBench=(whole)=>{
    if(full&&segmentAt(pack,distance).id!==active.id){$('streamStatus').textContent='Wait until selected segment is ready.';return;}
    if(whole)distance=full?active.record.core_start_m:0;
    else if(!full)distance=0;
    const end=Math.min(full?active.record.core_end_m:total,whole?total:distance+30*speed);
    if(end-distance<1){$('streamStatus').textContent='Move earlier in segment to benchmark.';return;}
    survey=false;qaVisible=false;active.debug.visible=false;$('legend').hidden=true;$('qa').textContent='Alignment QA';$('survey').textContent='Survey view (QA)';
    frames=[];benchStats=[];running=true;last=0;bench={start:distance,end,t:performance.now(),seconds:(end-distance)/speed,switchStart:switchStats.length};setControls(true);
  };
  $('bench').onclick=()=>startBench(false);$('benchFull').onclick=()=>startBench(true);
  document.addEventListener('visibilitychange',()=>{if(document.hidden){if(bench)finishBench('tab hidden');if(solo)pauseSolo('Paused – tab hidden');}});
  renderer.setAnimationLoop(frame);
}
init().catch(e=>{if(rideMode)$('rideStatus').textContent='Unable to start: '+e.message;$('msg').textContent='ERROR: '+e.message+(full?' · Build with python -m world_builder.route_pack':'');console.error(e);});
