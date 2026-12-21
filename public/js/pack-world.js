import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Track, labelSprite } from './world.js';
import { RiderModel } from './rider.js';
import { KITS } from './kits.js';
import { CameraRig } from './camera.js';
import { Atmosphere } from './atmosphere.js';
import { WarpFX } from './warp.js';
import { FrameBudget } from './frame-budget.mjs';
import { QUALITY } from './quality.js';
import { applyContext } from '../visual-lab/context.js';
import { PROFILES } from '../visual-lab/quality.mjs';
import { WORLD_VERSION, ART_VERSION } from '../visual-lab/art.mjs';
import { validatePack, validateSegment, segmentAt, localSample, SpareCache } from '../visual-lab/route-stream.mjs';
import { validateChainage, visualStation, roadIndex, makeRidePath, wheelPose, originShift } from './pack-game-core.mjs';

const base='/visual-lab/full-route/',indexURL=base+'index.json';
const json=async url=>{const res=await fetch(url,{cache:'no-store'});if(!res.ok)throw Error('Brak '+url+'; uruchom world_builder.route_pack.');return res.json();};
function dispose(world){
  if(!world)return;
  world.root.removeFromParent();const geo=new Set(),mat=new Set(),tex=new Set(world.textures);
  world.root.traverse(o=>{
    if(o.geometry)geo.add(o.geometry);
    if(o.material)for(const m of Array.isArray(o.material)?o.material:[o.material]){
      mat.add(m);for(const v of Object.values(m))if(v?.isTexture)tex.add(v);
    }
    if(o.isInstancedMesh)o.dispose();
  });
  for(const x of geo)x.dispose();for(const x of mat)x.dispose();for(const x of tex)x.dispose();
}
function sampleTerrain(manifest,gltf){
  const t=gltf.getObjectByName('Terrain')?.geometry?.attributes?.position,size=manifest.grid.size,step=manifest.grid.spacing_m;
  if(t?.count!==size*size)return ()=>NaN;
  return (x,z)=>{
    const gx=x/step,gz=z/step;
    if(gx<0||gz<0||gx>size-1||gz>size-1)return NaN;
    const ix=Math.min(size-2,Math.floor(gx)),iz=Math.min(size-2,Math.floor(gz)),u=gx-ix,v=gz-iz;
    const i=iz*size+ix,a=t.getY(i),b=t.getY(i+1),c=t.getY(i+size),d=t.getY(i+size+1);
    return u+v<=1?a+u*(b-a)+v*(c-a):d+(1-u)*(c-d)+(1-v)*(b-d);
  };
}
export class PackWorld {
  static async create(canvas,route,opts={}){
    const pack=validatePack(await json(indexURL),WORLD_VERSION),map=validateChainage(await json('/visual-lab/snowdonia-chainage.json'),route,pack);
    if(pack.data_mode!=='real_dtm')throw Error('Pakiet testowy synthetic nie jest rzeczywistą trasą.');
    return new PackWorld(canvas,route,pack,map,opts);
  }
  constructor(canvas,route,pack,map,opts){
    this.isPack=true;this.version=ART_VERSION;this.track=new Track(route);this.pack=pack;this.map=map;this.level=QUALITY.level;
    this.renderer=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});
    this.renderer.toneMapping=THREE.ACESFilmicToneMapping;this.renderer.toneMappingExposure=1;
    this.renderer.shadowMap.type=THREE.PCFSoftShadowMap;
    this.scene=new THREE.Scene();this.camera=new THREE.PerspectiveCamera(58,1,.12,10000);
    this.atmo=new Atmosphere(this.scene,{seed:opts.seed||route.id});
    this.sun=this.atmo.sun;this.sun.shadow.autoUpdate=false;
    this.scene.add(this.camera);
    this.rig=new CameraRig(this.camera,canvas);this.fx=new WarpFX(this.renderer,this.scene,this.camera);
    this.riders=new Map();this.active=null;this.targetId=null;this.requested=null;this.lastTry=-Infinity;this.prefetchAt=-Infinity;
    this.cache=new SpareCache(id=>this.load(id),dispose);this.error='';this.shadowKey='';
    this.terrain={status:()=>this.status(),forceRebuild:false}; // legacy loading API; no duplicated legacy terrain.
    this.autoScale=true;this.performanceStats={};this.preloadMs=0;this.transitionMs=0;this.lodAt=null;
    this.applyQuality();window.addEventListener('resize',()=>this.resize());
  }
  applyQuality(){
    this.level=QUALITY.level;const p=PROFILES[this.level];
    const max=Math.min(this.level==='high'?1.5:1,window.devicePixelRatio||1);
    this.budget=new FrameBudget(max,this.autoScale);
    this.renderer.setPixelRatio(max);
    this.renderer.shadowMap.enabled=this.level!=='low';
    this.atmo.setShadowSize(this.level==='low'?0:p.shadowSize);
    this.shadowKey='';this.resize();
  }
  resize(){
    const c=this.renderer.domElement,w=c.clientWidth||innerWidth,h=c.clientHeight||innerHeight;
    this.renderer.setSize(w,h,false);this.camera.aspect=w/h;this.camera.updateProjectionMatrix();this.fx.setSize(w,h);
  }
  setAutoScale(on){this.autoScale=on;this.setRenderScale(this.budget.setEnabled(on));}
  setRenderScale(scale){
    if(Math.abs(this.renderer.getPixelRatio()-scale)<.001)return;
    this.renderer.setPixelRatio(scale);this.resize();
  }
  observeFrame(ms,now,valid){
    const report=this.budget.observe(ms,now,valid);
    if(report){this.setRenderScale(report.scale);this.performanceStats={...this.performanceStats,...report};}
  }
  diagnostics(){
    const {calls,triangles}=this.renderer.info.render;
    return {...this.performanceStats,calls,triangles,scale:this.renderer.getPixelRatio(),
      segment:this.active?.id,ready:this.pack.ready_count,total:this.pack.total_segments,preload:!!this.cache.job,
      preloadMs:this.preloadMs,transitionMs:this.transitionMs,models:this.riders.size};
  }
  resetCamera(){this.rig.pos=null;this.camAng=undefined;}
  async refresh(){
    const pack=validatePack(await json(indexURL),WORLD_VERSION);
    if(JSON.stringify(pack.config)!==JSON.stringify(this.pack.config))throw Error('Konfiguracja pakietu zmieniła się; odśwież grę.');
    this.pack=pack;return pack;
  }
  async load(id){
    const started=performance.now(),pack=await this.refresh(),record=pack.segments[id-1],level=this.level;
    if(record?.status!=='ready')throw Error('Brak wygenerowanego segmentu '+id+'/'+pack.segments.length+' ('+pack.ready_count+' gotowych). Dokończ generator świata; nie jest to pobieranie gotowego segmentu.');
    const url=new URL(base+record.manifest,location.href),manifest=validateSegment(await json(url),pack,record);
    const root=new THREE.Group(),textures=[],world={id,record,manifest,root,textures,level};
    try{
      const folder=new URL('.',url),gltf=await new GLTFLoader().loadAsync(new URL(manifest.files.mesh,folder).href);
      root.add(gltf.scene);
      const profile={...PROFILES[level],cooperative:true,quality:level,layers:{trees:true,grass:true,far:true,lake:true}};
      world.stats=await applyContext(root,gltf.scene,manifest,profile,folder.href,textures);
      world.heightAt=sampleTerrain(manifest,gltf.scene);
      world.roadMaterials=[];gltf.scene.traverse(o=>{if(o.isMesh&&o.name==='Road')world.roadMaterials.push(o.material);});
      world.road=roadIndex(manifest.road_network);
      world.paths=new Map();
      for(const lane of [0,-.24,-.12,.12,.24]){
        await new Promise(resolve=>setTimeout(resolve,0));
        world.paths.set(lane,makeRidePath(manifest,world.road,lane));
      }
      // Warm material programs before the scene boundary. The road/vegetation
      // buffers may still upload on first actual draw; do not promise no stalls.
      if(this.renderer.compileAsync&&this.renderer.extensions.has('KHR_parallel_shader_compile'))await this.renderer.compileAsync(root,this.camera,this.scene);
      this.preloadMs=performance.now()-started;
      return world;
    }catch(e){dispose(world);throw e;}
  }
  activate(world){
    const started=performance.now(),previous=this.active;this.active=world;this.scene.add(world.root);dispose(previous);
    this.error='';this.shadowKey='';this.prefetchAt=-Infinity;
    // A new segment has a different local origin, not a different world position.
    // Keep the camera's interpolation state across normal scene/quality swaps.
    if(previous&&this.rig.pos){
      const shift=new THREE.Vector3(...originShift(previous.manifest.origin,world.manifest.origin));
      this.rig.pos.add(shift);this.rig.look.add(shift);this.camera.position.add(shift);
    }else this.resetCamera();
    this.lodAt=null;this.transitionMs=performance.now()-started;
  }
  status(){
    const ground=!!this.active&&this.active.id===this.targetId&&this.active.level===this.level;
    return {ground,objects:ground,frac:ground?1:0,pending:this.cache.job?1:0,loaded:this.pack.ready_count,online:!this.error,message:this.error||('Segment '+(this.targetId||1)+' / '+this.pack.total_segments+' · '+this.pack.ready_count+' gotowych')};
  }
  // Called by the existing simulation before and after movement. No synthetic
  // terrain or silent legacy fallback when an expected chunk is unavailable.
  ensureDistance(legacyD){
    const d=visualStation(this.map,legacyD),record=segmentAt(this.pack,d),id=record.id;
    if(this.targetId!==id){this.targetId=id;this.lastTry=-Infinity;this.error='';}
    let spare=this.cache.spare?.id===id?this.cache.take(id):null;
    if(spare){if(spare.level===this.level)this.activate(spare);else dispose(spare);}
    if(this.active?.id===id&&this.active.level===this.level){
      if(this.cache.spare&&(this.cache.spare.id!==id+1||this.cache.spare.level!==this.level)){dispose(this.cache.take(this.cache.spare.id));}
      if(id<this.pack.total_segments&&!this.cache.spare&&!this.cache.job&&performance.now()-this.prefetchAt>5000){
        this.prefetchAt=performance.now();this.cache.prepare(id+1).catch(()=>{});
      }
      return true;
    }
    if(this.requested!==null||performance.now()-this.lastTry<2000)return false;
    this.requested=id;this.lastTry=performance.now();
    this.cache.prepare(id).then(w=>{
      if(this.targetId===id&&this.cache.spare===w){
        this.cache.take(id);
        if(w.level===this.level)this.activate(w);else dispose(w);
      }
    }).catch(e=>{if(this.targetId===id)this.error=e.message;})
      .finally(()=>{if(this.requested===id)this.requested=null;});
    return false;
  }
  riderSample(rd){
    const w=this.active,d=visualStation(this.map,rd.dist);
    if(d<w.record.scene_start_m-.01||d>w.record.scene_end_m+.01)return null;
    const h=rd.me?0:((String(rd.id).split('').reduce((s,c)=>s+c.charCodeAt(0),0)%5)-2)*.12;
    if(!w.paths.has(h))w.paths.set(h,makeRidePath(w.manifest,w.road,h));
    const path=w.paths.get(h),p=path(d);
    let a=path(d-5),b=path(d+5),len=Math.hypot(b[0]-a[0],b[2]-a[2]);
    if(len<.1){a=path(d-1),b=path(d+1);len=Math.hypot(b[0]-a[0],b[2]-a[2]);}
    const dx=len>1e-6?(b[0]-a[0])/len:0,dz=len>1e-6?(b[2]-a[2])/len:1;
    const scale=Math.max(.86,Math.min(1.14,(rd.height||178)/178));
    const pose=wheelPose(p,dx,dz,w.heightAt,scale,w.manifest.qa.road_surface_clearance_m??.06);
    p[1]=pose.y;
    return {d,p:new THREE.Vector3(...p),dx,dz,grade:pose.grade};
  }
  updateWorldMaterials(env){
    for(const m of this.active.roadMaterials){m.roughness=1-env.wet*.55;m.color.setScalar(1-env.wet*.18);}
  }
  render(dt,riders,opts={}){
    if(!this.active)return;
    const started=performance.now(),seen=new Set();let me=null;
    const self=riders.find(r=>r.me),own=self?this.riderSample(self):null;
    for(const rd of riders){
      const s=rd.me?own:this.riderSample(rd);if(!s)continue;
      // Only models within a generous spatial corridor are drawn, not every
      // cyclist in the padded scene. Preserve all riders in gameplay/HUD.
      const rDist=own?s.p.distanceTo(own.p):0,maxDist=this.level==='high'?380:260;
      if(!rd.me&&rDist>maxDist+(this.riders.has(rd.id)?25:0))continue;
      seen.add(rd.id);let m=this.riders.get(rd.id);
      const key=rd.name+'|'+rd.height+'|'+JSON.stringify(rd.appearance);
      if(m&&m.key!==key){m.group.removeFromParent();m.dispose();m=null;}
      if(!m){
        const color=rd.appearance.kit&&KITS[rd.appearance.kit]?KITS[rd.appearance.kit].color:rd.appearance.jersey;
        m=new RiderModel(rd.appearance,rd.name,{label:!rd.me,heightCm:rd.height,labelSprite:rd.me?null:labelSprite(rd.name,color,rd.appearance.avatar)});
        m.key=key;this.riders.set(rd.id,m);this.scene.add(m.group);
      }
      m.group.position.copy(s.p);m.group.rotation.set(0,Math.atan2(s.dx,s.dz),0);m.group.rotateX(-Math.atan(s.grade));
      m.group.visible=!rd.me||!this.rig.fpv;
      // Keep close cyclists full speed. Far mesh updates are cheaper but their
      // translation/heading still updates every frame. No gameplay changes.
      m.poseDt=(m.poseDt||0)+dt;
      const poseStep=rd.me||rDist<32?0:rDist<85?1/30:1/15;
      if(m.group.visible&&m.poseDt>=poseStep){
        m.animate(Math.min(m.poseDt,.15),rd.speed,rd.cadence,{wkg:rd.wkg||0,grade:s.grade});m.poseDt=0;
      }
      if(m.label)m.label.visible=rDist<110&&this.camera.position.distanceTo(s.p)>9;
      if(rd.me)me={...s,rd,m};
    }
    for(const [id,m] of this.riders){if(!seen.has(id)){m.group.removeFromParent();m.dispose();this.riders.delete(id);}}
    if(!me)return; // unavailable teleport: existing blocking loading UI owns screen.
    let angle=Math.atan2(me.dx,me.dz);if(this.camAng===undefined||this.rig.pos===null)this.camAng=angle;
    let delta=Math.atan2(Math.sin(angle-this.camAng),Math.cos(angle-this.camAng));const turn=delta*(1-Math.exp(-dt*3));this.camAng+=turn;
    const dir=new THREE.Vector3(Math.sin(this.camAng),0,Math.cos(this.camAng));
    this.rig.update(dt,me.p,dir,this.active.heightAt,opts.warp||0,{speed:opts.speed||0,turn:dt>0?turn/dt:0,rough:0,roadBuzz:false});
    const f=localSample(this.active.manifest,this.isDesigned?(me.d+35)%this.track.total:me.d+35);
    this.env=this.atmo.update(dt,this.camera.position,me.p);
    this.updateWorldMaterials(this.env);
    const far=Math.min(this.scene.fog.far,this.active.manifest.qa.viewshed_extent_m*.67);
    this.scene.fog.far=far;this.scene.fog.near=Math.min(this.scene.fog.near,far*.2);
    const step=PROFILES[this.level].shadowStep,key=[Math.round(me.p.x/step),Math.round(me.p.y/step),Math.round(me.p.z/step),
      Math.round(this.atmo.sunDir.x*30),Math.round(this.atmo.sunDir.y*30),Math.round(this.atmo.sunDir.z*30),this.sun.castShadow].join('/');
    if(this.shadowKey!==key){this.shadowKey=key;this.sun.shadow.needsUpdate=true;}
    if(!this.lodAt||this.lodAt.distanceToSquared(me.p)>9){
      this.active.counts=this.active.stats.update(me.p,false);
      this.lodAt=me.p.clone();
    }
    this.fx.update(dt,opts.warp||0,new THREE.Vector3(f[0],f[1]+1,f[2]));
    const submitted=performance.now();this.fx.render();
    this.performanceStats.cpuSceneMs=submitted-started;
    this.performanceStats.cpuSubmitMs=performance.now()-submitted;
    this.performanceStats.trees=this.active.counts?.trees||0;
    this.performanceStats.grass=this.active.counts?.grass||0;
  }
}
