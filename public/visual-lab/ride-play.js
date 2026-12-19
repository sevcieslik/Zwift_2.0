import * as THREE from 'three';
import { Physics } from '../js/physics.js';
import { Trainer, bluetoothAvailable } from '../js/trainer.js';
import { loadProfiles, lastProfileId, newProfile, cdaFor } from '../js/profile.js';
import { RiderModel } from '../js/rider.js';
import { kitsReady } from '../js/kits.js';
import { FocusGate, riderPower, rideGrade } from './ride-core.mjs';
import { localSample } from './route-stream.mjs';

const $=id=>document.getElementById(id);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export class SoloRide {
  static async create(opts){
    await kitsReady;
    return new SoloRide(opts);
  }
  constructor({scene,camera,renderer,mode,onToggle,onReset,onDirty,onPause}){
    this.scene=scene;this.camera=camera;this.renderer=renderer;this.mode=mode;this.onDirty=onDirty;
    const profiles=loadProfiles(),profile=profiles.find(p=>p.id===lastProfileId())||profiles[0]||newProfile();
    this.profile=profile;this.ftp=clamp(Number(profile.ftp)||200,50,600);
    this.physics=new Physics({riderKg:clamp(Number(profile.weight)||75,30,200),cda:cdaFor(profile.height||178,profile.weight||75)});
    this.trainer=new Trainer();this.manual=0;this.power=0;this.cadence=0;this.focus=new FocusGate();
    this.elapsed=0;this.samples=[];this.lastSample=-1;this.warp=0;this.heading=null;this.head=0;this.view='first';this.lastResistance=-Infinity;this.running=false;
    this.rider=new RiderModel(profile.appearance,'',{label:false,heightCm:profile.height||178});
    scene.add(this.rider.group);
    this.rider.group.visible=false;
    if(mode==='webgl'){
      // Load existing composer lazily; same visual effect as legacy game.
      import('../js/warp.js').then(({WarpFX})=>{
        this.fx=new WarpFX(renderer,scene,camera);this.resize();onDirty();
      }).catch(e=>console.warn('Existing sprint effects not available',e));
    }
    $('rideFtp').value=this.ftp;$('rideWeight').value=this.physics.riderKg;
    $('rideFtp').onchange=()=>{this.ftp=clamp(Number($('rideFtp').value)||200,50,600);$('rideFtp').value=this.ftp;this.focus.reset();onDirty();};
    $('rideWeight').onchange=()=>{this.physics.riderKg=clamp(Number($('rideWeight').value)||75,30,200);$('rideWeight').value=this.physics.riderKg;this.physics.cda=cdaFor(profile.height||178,this.physics.riderKg);};
    $('rideManual').oninput=()=>this.setManual(Number($('rideManual').value));
    $('ridePlay').onclick=onToggle;$('rideReset').onclick=()=>{
      if(this.samples.length&&!confirm('Restart and clear the current ride log? Export it first if needed.'))return;
      onReset();
    };
    $('rideExport').onclick=()=>this.exportLog();
    $('rideCam').onchange=()=>{this.view=$('rideCam').value;onDirty();};
    $('rideConnect').disabled=!bluetoothAvailable();
    $('rideDevice').textContent=bluetoothAvailable()?'Manual power · Bluetooth available':'Manual power · Bluetooth unavailable';
    $('rideConnect').onclick=async()=>{
      const button=$('rideConnect');
      if(this.trainer.connected){this.trainer.disconnect();return;}
      button.disabled=true;this.setManual(0);onPause('Connecting trainer…');
      try{await this.trainer.connect();}
      catch(e){if(this.trainer.connected)this.trainer.disconnect();$('rideDevice').textContent='Connection not completed: '+e.message;}
      finally{button.disabled=false;onDirty();}
    };
    this.trainer.addEventListener('connected',()=>{
      this.setManual(0);$('rideManual').disabled=true;
      $('rideConnect').textContent='Disconnect';$('rideDevice').textContent=this.trainer.name+' · waiting for power';
      $('rideResistance').disabled=!this.trainer.canControl;$('rideResistance').checked=false;onDirty();
    });
    this.trainer.addEventListener('disconnected',()=>{
      this.setManual(0);this.power=0;this.cadence=0;$('rideManual').disabled=false;
      $('rideConnect').textContent='Connect trainer';$('rideResistance').checked=false;$('rideResistance').disabled=true;
      $('rideDevice').textContent='Disconnected · manual power 0 W';onPause('Trainer disconnected');
    });
    $('rideResistance').onchange=()=>{if(!$('rideResistance').checked)this.zeroResistance();this.lastResistance=-Infinity;};
    const look=(sign)=>{this.head=sign;onDirty();};
    for(const [id,sign] of [['rideLeft',1],['rideRight',-1]]){
      $(id).onpointerdown=e=>{$(id).setPointerCapture(e.pointerId);look(sign);};
      $(id).onpointerup=$(id).onpointercancel=$(id).onlostpointercapture=()=>look(0);
    }
    document.addEventListener('keydown',e=>{
      if(['INPUT','SELECT','TEXTAREA'].includes(document.activeElement?.tagName))return;
      if(e.code==='Space'&&document.activeElement?.tagName==='BUTTON')return;
      if(e.code==='Space'){e.preventDefault();if(!e.repeat)onToggle();}
      if(e.code==='ArrowUp'||e.code==='ArrowDown'){e.preventDefault();if(!this.trainer.connected)this.setManual(this.manual+(e.code==='ArrowUp'?10:-10));}
      if(e.code==='KeyQ')look(1);if(e.code==='KeyE')look(-1);
      if(e.code==='KeyC'&&!e.repeat){const a=['first','third','side','front'];this.view=a[(a.indexOf(this.view)+1)%a.length];$('rideCam').value=this.view;onDirty();}
    });
    document.addEventListener('keyup',e=>{if(e.code==='KeyQ'||e.code==='KeyE')look(0);});
    window.addEventListener('blur',()=>look(0));
    window.addEventListener('pagehide',()=>{this.zeroResistance();this.trainer.disconnect();});
  }
  setManual(w){this.manual=clamp(Math.round(w)||0,0,2000);$('rideManual').value=this.manual;$('rideManualValue').textContent=this.manual+' W';this.onDirty();}
  resize(){if(this.fx)this.fx.setSize(innerWidth,innerHeight);}
  zeroResistance(){if(this.trainer.connected&&this.trainer.canControl)this.trainer.setSimulation(0);}
  pause(){if(this.running&&$('rideResistance').checked)this.zeroResistance();this.running=false;this.focus.reset();this.warp=0;this.physics.v=0;this.heading=null;}
  reset(){this.pause();this.elapsed=0;this.samples=[];this.lastSample=-1;$('rideExport').disabled=true;this.setManual(0);}
  exportLog(){
    if(!this.samples.length)return;
    const lines=['elapsed_s,route_chainage_m,power_W,cadence_rpm,speed_kmh,visual_grade_pct,power_source,data_mode',...this.samples.map(r=>r.join(','))];
    const a=document.createElement('a'),url=URL.createObjectURL(new Blob([lines.join('\n')],{type:'text/csv'}));
    a.href=url;a.download='svift-solo-'+new Date().toISOString().replace(/[:.]/g,'-')+'.csv';a.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  advance(manifest,d,dt,now,running){
    this.running=running;
    this.power=riderPower({connected:this.trainer.connected,lastData:this.trainer.lastData,power:this.trainer.power,manual:this.manual},now);
    this.cadence=this.trainer.connected?(this.trainer.lastData>0&&now-this.trainer.lastData<3000?this.trainer.cadence:0):(this.power>0?85:0);
    const stale=this.trainer.connected&&(!this.trainer.lastData||now-this.trainer.lastData>=3000);
    const grade=rideGrade(manifest,d);this.grade=grade;
    if(this.trainer.connected)$('rideDevice').textContent=this.trainer.name+(stale?' · waiting for live data':' · live power');
    if(running&&this.trainer.connected&&stale){
      return {delta:0,stale:true};
    }
    const on=this.focus.update(now,this.power,this.ftp,running);
    this.warp+=((on?1:0)-this.warp)*(1-Math.exp(-dt*(on?2.5:1.4)));
    if(this.warp<.002)this.warp=0;
    if(!running)return {delta:0,stale:false};
    if(this.trainer.connected&&this.trainer.canControl&&$('rideResistance').checked&&now-this.lastResistance>=1000){
      this.lastResistance=now;this.trainer.setSimulation(grade);
    }
    this.elapsed+=dt;
    return {delta:this.physics.step(this.power,grade,dt),stale:false};
  }
  render(manifest,d,p,dt,running,total,heightAt){
    const a=localSample(manifest,d-12),b=localSample(manifest,d+12);
    const heading=Math.atan2(b[0]-a[0],b[2]-a[2]);
    if(this.heading===null)this.heading=heading;
    let delta=heading-this.heading;delta=Math.atan2(Math.sin(delta),Math.cos(delta));
    this.heading+=delta*(1-Math.exp(-Math.max(dt,.016)*3));
    const dir=new THREE.Vector3(Math.sin(this.heading),0,Math.cos(this.heading));
    const left=new THREE.Vector3(dir.z,0,-dir.x),view=this.head?'first':this.view;
    const camera=this.camera;
    this.rider.group.position.copy(p);
    this.rider.group.rotation.set(0,this.heading,0);this.rider.group.rotateX(-Math.atan(this.grade||0));
    this.rider.group.visible=view!=='first';
    this.rider.animate(dt,this.physics.v,this.cadence,{wkg:this.power/this.physics.riderKg,grade:this.grade||0});
    const target=p.clone();
    if(view==='first'){
      camera.position.copy(p).add(new THREE.Vector3(0,1.65,0));
      if(this.head)target.copy(camera.position).add(dir.clone().applyAxisAngle(new THREE.Vector3(0,1,0),this.head*2.50).multiplyScalar(20));
      else{const v=localSample(manifest,d+18);target.set(...v);target.y+=1.35;if(target.distanceTo(camera.position)<1)target.copy(camera.position).addScaledVector(dir,10);}
    }else if(view==='third'){
      camera.position.copy(p).addScaledVector(dir,-5.7).add(new THREE.Vector3(0,2.6,0));target.addScaledVector(dir,5).y+=1.15;
    }else if(view==='side'){
      camera.position.copy(p).addScaledVector(left,5.2).add(new THREE.Vector3(0,1.75,0));target.y+=1;
    }else{
      camera.position.copy(p).addScaledVector(dir,6.2).add(new THREE.Vector3(0,2.0,0));target.y+=1;
    }
    if(view!=='first'&&heightAt){
      const ground=heightAt(camera.position.x,camera.position.z);
      if(Number.isFinite(ground))camera.position.y=Math.max(camera.position.y,ground+.6);
    }
    camera.lookAt(target);
    const fov=(view==='first'?64:view==='third'?59:52)+this.warp*7;
    if(Math.abs(camera.fov-fov)>.01){camera.fov=fov;camera.updateProjectionMatrix();}
    if(this.fx){
      const f=localSample(manifest,d+35);
      this.fx.update(dt,this.warp,new THREE.Vector3(f[0],f[1]+1,f[2]));
    }
    $('rideVignette').style.opacity=this.fx?'0':String(this.warp*.85);
    if(running&&Math.floor(this.elapsed)>this.lastSample){
      this.lastSample=Math.floor(this.elapsed);
      this.samples.push([this.elapsed.toFixed(2),d.toFixed(2),Math.round(this.power),Math.round(this.cadence),(this.physics.v*3.6).toFixed(2),((this.grade||0)*100).toFixed(2),this.trainer.connected?'trainer':'manual',manifest.data_mode]);
      $('rideExport').disabled=false;
    }
    $('rideW').textContent=Math.round(this.power);$('rideSpeed').textContent=(this.physics.v*3.6).toFixed(1);
    $('rideGrade').textContent=((this.grade||0)*100).toFixed(1)+'%';
    $('rideDistance').textContent=(d/1000).toFixed(2)+' / '+(total/1000).toFixed(1)+' km';
    $('rideCadence').textContent=Math.round(this.cadence);$('rideTime').textContent=new Date(this.elapsed*1000).toISOString().slice(11,19);
    $('ridePlay').textContent=running?'Pause':'Ride';
  }
  draw(){if(this.fx)this.fx.render();else this.renderer.render(this.scene,this.camera);}
}
