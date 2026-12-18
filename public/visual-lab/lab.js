import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
const mode = params.get('renderer') === 'webgpu' ? 'webgpu' : 'webgl';
const scale = params.get('scale') === '2' ? 2 : 1;
const buildVersion = 'R02a';
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 10000);
let renderer, manifest, running = true, distance = 0, last = 0, fps = 0, frames = [];
let benchmark = null, startLoad = performance.now(), loadMs = null;
const speed = 30 / 3.6;
const result = (label, values) => {
  const data = { renderer: label, labVersion: buildVersion, worldVersion: manifest.builder_version,
    renderScale: scale, threeRevision: THREE.REVISION, dataMode: manifest.data_mode, route: manifest.source.gpx,
    section: manifest.section, viewport: [window.innerWidth, window.innerHeight],
    renderSize: [renderer.domElement.width, renderer.domElement.height],
    worldQA: manifest.qa,
    speed_kmh: 30, assetLoadMs: Math.round(loadMs), sampleSeconds: values.reduce((a,b)=>a+b,0)/1000,
    frames: values.length, fps: 1000*values.length/values.reduce((a,b)=>a+b,0),
    p95FrameMs: [...values].sort((a,b)=>a-b)[Math.ceil(values.length*0.95)-1] };
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
  a.download = 'svift-benchmark-'+mode+'-'+scale+'x.json'; a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),1000);
};
function resize(){
  const w=window.innerWidth,h=window.innerHeight;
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
  if(benchmark) distance=Math.min(manifest.section.length_m,speed*(now-benchmark)/1000);
  else if(running) distance=Math.min(manifest.section.length_m,distance+speed*dt);
  if(distance>=manifest.section.length_m)running=false;
  const p=sample(distance),target=sample(distance+18);
  if(target.distanceTo(p)<0.1)target.copy(p).add(p.clone().sub(sample(distance-10)));
  camera.position.copy(p).add(new THREE.Vector3(0,1.65,0));
  target.y+=1.3; camera.lookAt(target);
  renderer.render(scene,camera);
  if(raw>0){fps=fps?fps*0.95+1000/raw*0.05:1000/raw;}
  if(benchmark && raw>0){
    frames.push(raw);
    if(now-benchmark>=30000){benchmark=null; result(mode,frames); setBenchControls(false);}
  }
  $('seek').value=distance;
  $('stats').textContent=distance.toFixed(0)+' m / '+manifest.section.length_m+' m · '+fps.toFixed(0)+' FPS · 30 km/h';
}
function setBenchControls(active){for(const id of ['bench','play','reset','seek'])$(id).disabled=active;}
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
  renderer.shadowMap.enabled=true;
  resize();window.addEventListener('resize',resize);
  const res=await fetch('./world/manifest.json',{cache:'no-store'});
  if(!res.ok)throw Error('Build the world first: python -m world_builder.build');
  manifest=await res.json();
  if(manifest.schema!=='svift.world/0.1')throw Error('Unsupported world schema.');
  if(manifest.builder_version!=='R02a')throw Error('R01 world is outdated. Rebuild: python -m world_builder.build');
  const gltf=await new GLTFLoader().loadAsync('./world/'+manifest.files.mesh);
  scene.add(gltf.scene);
  if(manifest.files.orthophoto){
    const tex=await new THREE.TextureLoader().loadAsync('./world/'+manifest.files.orthophoto);
    tex.colorSpace=THREE.SRGBColorSpace;tex.flipY=false;
    gltf.scene.traverse(o=>{if(o.isMesh&&o.name==='Terrain'){o.material.map=tex;o.material.color.set(0xffffff);o.material.needsUpdate=true;}});
  }
  scene.background=new THREE.Color(0xb0c2cc);
  scene.fog=new THREE.FogExp2(0xb0c2cc,0.00045);
  scene.add(new THREE.HemisphereLight(0xd6e3ef,0x676354,1.5));
  const sun=new THREE.DirectionalLight(0xffead4,2.1);
  sun.position.set(400,500,-250);scene.add(sun);
  loadMs=performance.now()-startLoad;
  $('msg').textContent=manifest.data_mode==='synthetic'?'SYNTHETIC TEST ONLY · not Snowdonia terrain': 'Real DTM · surface-conforming road, not final visual quality';
  $('msg').textContent+=' | '+mode+' | '+Math.round(loadMs)+' ms load';
  $('seek').max=manifest.section.length_m;
  $('play').disabled=$('reset').disabled=$('seek').disabled=$('bench').disabled=false;
  $('play').onclick=()=>{running=!running;};
  $('reset').onclick=()=>{distance=0;running=true;};
  $('seek').oninput=e=>{distance=Number(e.target.value);running=false;};
  $('bench').onclick=()=>{distance=0;running=true;frames=[];benchmark=performance.now();last=benchmark;setBenchControls(true);};
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&benchmark){benchmark=null;frames=[];setBenchControls(false);$('msg').textContent+=' | benchmark cancelled (tab hidden)';}});
  renderer.setAnimationLoop(frame);
}
init().catch(e=>{$('msg').textContent='ERROR: '+e.message;console.error(e);});

