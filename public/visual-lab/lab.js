import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { applyContext, makeSky } from './context.js';
import { settings } from './quality.mjs';

const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
const mode = params.get('renderer') === 'webgpu' ? 'webgpu' : 'webgl';
const profile=settings(params),scale=profile.scale;
const buildVersion = 'R04e';
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 10000);
let debugGroup, sky, proxyTriangles=0, grassTriangles=0, survey = false, sun, shadowCell='';
const shadows=profile.shadows;
let contextStats,activeGrass=0,activeTrees=0,benchStats=[];
let renderer, manifest, running = true, distance = 0, last = 0, fps = 0, frames = [];
let dirty=true;
let benchmark = null, benchSeconds=30, startLoad = performance.now(), loadMs = null;
const speed = 30 / 3.6;
function summary(values){
  const a=values.filter(Number.isFinite);return a.length?{mean:a.reduce((s,v)=>s+v,0)/a.length,max:Math.max(...a)}:null;
}
const result = (label, values) => {
  const data = { renderer: label, labVersion: buildVersion, worldVersion: manifest.builder_version,
    renderScale: scale, threeRevision: THREE.REVISION, dataMode: manifest.data_mode, route: manifest.source.gpx,
    section: manifest.section, viewport: [window.innerWidth, window.innerHeight],
    renderSize: [renderer.domElement.width, renderer.domElement.height],
    worldQA: manifest.qa, contextEnabled: Boolean(manifest.context), vegetationProxyTriangles: proxyTriangles, groundCoverTriangles: grassTriangles,
    benchmarkSeconds:benchSeconds, benchmarkEndM:distance, shadows, quality:profile.quality, layers:profile.layers,
    buildingOpeningProxies:manifest.context?.building_openings_proxies||0, treeTypes:manifest.context?.tree_types||{}, treeTypeSource:manifest.context?.tree_type_source_counts||{},
    treeCountsByTier:contextStats?.treeCounts||{}, treeTrianglesByTier:contextStats?.treeTiers||{},
    activeGrassTriangles:summary(benchStats.map(a=>a.grass)), activeTreeTriangles:summary(benchStats.map(a=>a.trees)), rendererReportedDrawCalls:summary(benchStats.map(a=>a.calls)),
    rendererReportedTriangles:summary(benchStats.map(a=>a.tris)),
    speed_kmh: 30, assetLoadMs: Math.round(loadMs), sampleSeconds: values.reduce((a,b)=>a+b,0)/1000,
    frames: values.length, fps: 1000*values.length/values.reduce((a,b)=>a+b,0),
    p95FrameMs: [...values].sort((a,b)=>a-b)[Math.ceil(values.length*0.95)-1] };
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
  a.download = 'svift-'+buildVersion+'-'+mode+'-'+profile.quality+'-'+scale+'x-'+(shadows?'shadows':'no-shadows')+(Object.values(profile.layers).every(Boolean)?'':'-'+Object.entries(profile.layers).filter(([k,v])=>!v).map(([k])=>k+'-off').join('-'))+'.json'; a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),1000);
};
function resize(){
  dirty=true;const w=window.innerWidth,h=window.innerHeight;
  if(benchmark){benchmark=null;frames=[];setBenchControls(false);$('msg').textContent+=' | benchmark cancelled (viewport resized)';}
  renderer.setSize(w,h,false); camera.aspect=w/h; camera.updateProjectionMatrix();
  $('resolution').textContent=renderer.domElement.width+' × '+renderer.domElement.height+' render resolution ('+scale+'×)';
}
function sample(s){
  const d=manifest.route.distance_m,p=manifest.route.xyz;
  s=Math.max(0,Math.min(d.at(-1),s));
  let lo=0,hi=d.length-1;
  while(hi-lo>1){const i=(lo+hi)>>1; if(d[i]<=s)lo=i; else hi=i;}
  const t=(s-d[lo])/(d[hi]-d[lo] || 1);
  return new THREE.Vector3(...p[lo].map((v,i)=>v+(p[hi][i]-v)*t));
}
function frame(now){
  const raw=last?now-last:0; last=now;
  const dt=Math.min(0.1,raw/1000);
  if(!running&&!benchmark&&!dirty)return;
  dirty=false;
  if(benchmark) distance=Math.min(manifest.section.length_m,speed*(now-benchmark)/1000);
  else if(running) distance=Math.min(manifest.section.length_m,distance+speed*dt);
  if(distance>=manifest.section.length_m)running=false;
  const p=sample(distance),target=sample(distance+18);
  if(target.distanceTo(p)<0.1)target.copy(p).add(p.clone().sub(sample(distance-10)));
  if(survey){
    camera.position.copy(p).add(new THREE.Vector3(0,150,45));
    camera.lookAt(p);
  }else{
    camera.position.copy(p).add(new THREE.Vector3(0,1.65,0));
    target.y+=1.3; camera.lookAt(target);
  }
  if(sky)sky.position.copy(camera.position);
  if(shadows&&sun){
    const x=Math.round(p.x/profile.shadowStep)*profile.shadowStep,z=Math.round(p.z/profile.shadowStep)*profile.shadowStep,y=Math.round(p.y/profile.shadowStep)*profile.shadowStep,key=[x,y,z].join(',');
    if(key!==shadowCell){
      shadowCell=key;sun.target.position.set(x,y,z);sun.position.set(x+95,y+140,z-75);
      sun.shadow.needsUpdate=true;
    }
  }
  const active=contextStats?.update(p,survey)||{grass:0,trees:0};activeGrass=active.grass;activeTrees=active.trees;
  renderer.render(scene,camera);
  if(raw>0){fps=fps?fps*0.95+1000/raw*0.05:1000/raw;}
  if(benchmark && raw>0){
    frames.push(raw);
    const info=renderer.info?.render;benchStats.push({grass:activeGrass,trees:activeTrees,calls:info?.calls??info?.drawCalls,tris:info?.triangles});
    if(now-benchmark>=benchSeconds*1000){benchmark=null; result(mode,frames); setBenchControls(false);}
  }
  $('seek').value=distance;
  $('stats').textContent=distance.toFixed(0)+' m / '+manifest.section.length_m+' m · '+fps.toFixed(0)+' FPS · 30 km/h | active grass '+Math.round(activeGrass/1000)+'k | trees '+Math.round(activeTrees/1000)+'k tris';
}
function setBenchControls(active){for(const id of ['bench','benchFull','play','reset','seek','qa','survey','quality','layer-trees','layer-grass','layer-far','layer-lake','layer-shadows'])$(id).disabled=active;}
async function init(){
  if(mode==='webgpu'){
    if(!navigator.gpu)throw Error('WebGPU unavailable. Try Chrome/Edge with a supported GPU.');
    renderer=new THREE.WebGPURenderer({canvas:$('view'),antialias:true});
    await renderer.init();
    if(!renderer.backend?.isWebGPUBackend)throw Error('WebGPU backend not active; fallback is not a valid WebGPU benchmark.');
  }else renderer=new THREE.WebGLRenderer({canvas:$('view'),antialias:true});
  renderer.setPixelRatio(scale);
  renderer.toneMapping=THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1;
  renderer.shadowMap.enabled=shadows;
  resize();window.addEventListener('resize',resize);
  const res=await fetch('./world/manifest.json',{cache:'no-store'});
  if(!res.ok)throw Error('Build the world first: python -m world_builder.build');
  manifest=await res.json();
  if(manifest.schema!=='svift.world/0.1')throw Error('Unsupported world schema.');
  if(manifest.builder_version!==buildVersion)throw Error('Older world is outdated. Rebuild: python -m world_builder.build --osm-align --osm-context --viewshed 2');
  const gltf=await new GLTFLoader().loadAsync('./world/'+manifest.files.mesh);
  scene.add(gltf.scene);
  // Debug layers are disabled by default and explicitly disabled for benchmarks.
  debugGroup=new THREE.Group();
  function routeLine(xyz,color,offset=.6){
    const geom=new THREE.BufferGeometry().setFromPoints(xyz.map(([x,y,z])=>new THREE.Vector3(x,y+offset,z)));
    debugGroup.add(new THREE.Line(geom,new THREE.LineBasicMaterial({color})));
  }
  routeLine(manifest.route.raw_xyz,0xffa21c,.72);
  routeLine(manifest.route.xyz,0x33e5fd,.84);
  for(const line of manifest.road_network?.centreline_xyz||[])routeLine(line,0x86ee83);
  const markerGeom=new THREE.SphereGeometry(0.8,8,6);
  const critical=new THREE.MeshBasicMaterial({color:0xff304d});
  const uncertain=new THREE.MeshBasicMaterial({color:0xffd531});
  const offRoad=new THREE.MeshBasicMaterial({color:0xe47dff});
  (manifest.alignment?.states||manifest.route.xyz.map(()=>({status:'unmatched'}))).forEach((s,i)=>{
    const off=(manifest.road_network?.candidate_off_surface_m[i]||0)>1e-6;
    if(s.status==='matched'&&!s.grade_hold&&!off)return;
    const mark=new THREE.Mesh(markerGeom,s.grade_hold?critical:off?offRoad:uncertain);
    mark.position.set(...manifest.route.xyz[i]);mark.position.y+=1.1;debugGroup.add(mark);
  });
  debugGroup.visible=false;scene.add(debugGroup);
  if(manifest.context||manifest.viewshed?.length){
    contextStats=await applyContext(scene,gltf.scene,manifest,profile);
    proxyTriangles=contextStats.treeTriangles;grassTriangles=contextStats.grassTriangles;
    sky=makeSky();scene.add(sky);
  }else if(manifest.files.orthophoto){
    const tex=await new THREE.TextureLoader().loadAsync('./world/'+manifest.files.orthophoto);
    tex.colorSpace=THREE.SRGBColorSpace;tex.flipY=false;
    gltf.scene.traverse(o=>{if(o.isMesh&&o.name==='Terrain'){o.material.map=tex;o.material.color.set(0xffffff);o.material.needsUpdate=true;}});
  }
  scene.background=new THREE.Color(0xd2d9d8);
  scene.fog=new THREE.FogExp2(0xcbd5d7,.00055);
  scene.add(new THREE.HemisphereLight(0xd9e6ef,0x6d6656,1.2));
  sun=new THREE.DirectionalLight(0xffeed9,2.3);
  sun.position.set(95,140,-75);scene.add(sun,sun.target);
  if(shadows){sun.castShadow=true;sun.shadow.mapSize.set(profile.shadowSize,profile.shadowSize);
    Object.assign(sun.shadow.camera,{left:-90,right:90,top:90,bottom:-90,near:1,far:300});
    sun.shadow.camera.updateProjectionMatrix();sun.shadow.bias=-.00015;sun.shadow.normalBias=.08;
    sun.shadow.autoUpdate=false;sun.shadow.needsUpdate=true;
  }
  loadMs=performance.now()-startLoad;
  $('msg').textContent=manifest.data_mode==='synthetic'?'SYNTHETIC TEST ONLY · not Snowdonia terrain': 'Real DTM · R04e mapped roads + terrain art';
  $('msg').textContent+=' | '+mode+' | '+profile.quality+' | '+Math.round(loadMs)+' ms load';
  if(manifest.alignment){
    const a=manifest.alignment;
    $('msg').textContent+=' | OSM: '+a.counts.matched+' direct, '+a.counts.transition+' transitions, '+(a.counts.unmatched+a.counts.ambiguous+a.counts.discontinuity)+' unresolved · grade holds '+a.grade_holds;
  }else $('msg').textContent+=' | GPX replay only';
  if(manifest.road_network)$('msg').textContent+=' | Mapped roads '+(manifest.road_network.centreline_length_m/1000).toFixed(2)+' km · replay outside proxy asphalt '+manifest.road_network.candidate_off_surface_stations+' stations (QA)';
  else $('msg').textContent+=' | GPX road preview only';
  if(manifest.road_network)$('attribution').hidden=false;
  if(manifest.context){$('msg').textContent+=' | '+manifest.context.tree_proxies+' tree / '+manifest.context.building_proxies+' building proxies / '+(manifest.context.building_openings_proxies||0)+' facade details';$('attribution').hidden=false;}

  if(manifest.context?.tree_types)$('msg').textContent+=' | broadleaf '+manifest.context.tree_types.broadleaf+' / conifer '+manifest.context.tree_types.conifer+' (visual proxies)';
  if(manifest.context)$('msg').textContent+=' | '+manifest.context.ground_cover_proxies+' tufts | lake candidates '+manifest.qa.lake_candidates;
  if(manifest.viewshed?.length)$('msg').textContent+=' | '+(manifest.qa.viewshed_extent_m/1000).toFixed(1)+' km viewshed';
  $('quality').value=profile.quality;
  $('quality').onchange=e=>{params.set('quality',e.target.value);location.search=params.toString();};
  for(const [key,value] of Object.entries({...profile.layers,shadows})){
    const control=$('layer-'+key);control.checked=value;
    control.onchange=e=>{params.set(key,e.target.checked?'1':'0');location.search=params.toString();};
  }
  for(const id of ['quality','layer-trees','layer-grass','layer-far','layer-lake','layer-shadows'])$(id).disabled=false;
  $('profileInfo').textContent='Trees near/mid/far: '+Object.values(contextStats?.treeCounts||{}).join('/')+' | '+Object.entries(profile.layers).filter(([k,v])=>!v).map(([k])=>k+' off').join(', ');
  $('seek').max=manifest.section.length_m;
  $('play').disabled=$('reset').disabled=$('seek').disabled=$('bench').disabled=$('benchFull').disabled=$('qa').disabled=$('survey').disabled=false;
  $('qa').onclick=()=>{dirty=true;debugGroup.visible=!debugGroup.visible;$('qa').textContent=debugGroup.visible?'Hide QA':'Alignment QA';$('legend').hidden=!debugGroup.visible;};
  $('survey').onclick=()=>{dirty=true;survey=!survey;running=false;$('survey').textContent=survey?'Ride view':'Survey view (QA)';};
  $('play').onclick=()=>{dirty=true;running=!running;};
  $('reset').onclick=()=>{distance=0;running=true;};
  $('seek').oninput=e=>{dirty=true;distance=Number(e.target.value);running=false;};
  const startBench=seconds=>{benchSeconds=seconds;survey=false;debugGroup.visible=false;$('legend').hidden=true;$('qa').textContent='Alignment QA';$('survey').textContent='Survey view (QA)';distance=0;running=true;frames=[];benchStats=[];benchmark=performance.now();last=benchmark;setBenchControls(true);};
  $('bench').onclick=()=>startBench(30);$('benchFull').onclick=()=>startBench(manifest.section.length_m/speed);
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&benchmark){benchmark=null;frames=[];setBenchControls(false);$('msg').textContent+=' | benchmark cancelled (tab hidden)';}});
  renderer.setAnimationLoop(frame);
}
init().catch(e=>{$('msg').textContent='ERROR: '+e.message;console.error(e);});

