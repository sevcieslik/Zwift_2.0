import { localSample } from './route-stream.mjs';
export const FOCUS_MULTIPLIER=3;
export const FOCUS_SECONDS=3;
export class FocusGate {
  constructor(){this.since=null;this.active=false;}
  update(now,power,ftp,running){
    if(!running||!Number.isFinite(power)||!(ftp>0)){this.reset();return false;}
    const threshold=FOCUS_MULTIPLIER*ftp;
    if(this.active){
      if(power<threshold*.85){this.reset();}
    }else if(power>=threshold){
      if(this.since===null)this.since=now;
      if(now-this.since>=FOCUS_SECONDS*1000)this.active=true;
    }else this.since=null;
    return this.active;
  }
  reset(){this.since=null;this.active=false;}
}
export function rideGrade(manifest,globalDistance){
  // Visual conditioned DTM, not verified survey or recorded GPX elevation.
  // Long window suppresses residual grid noise. Limit pilot resistance.
  const start=manifest.section.start_m,end=start+manifest.section.length_m;
  const a=Math.max(start,globalDistance-25),b=Math.min(end,globalDistance+25);
  if(b-a<.01)return 0;
  const g=(localSample(manifest,b)[1]-localSample(manifest,a)[1])/(b-a);
  return Math.max(-.20,Math.min(.20,g));
}
export function riderPower({connected,lastData,power,manual},now){
  if(connected)return lastData>0&&now-lastData<3000&&Number.isFinite(power)?Math.max(0,power):0;
  return Math.max(0,Number.isFinite(manual)?manual:0);
}
