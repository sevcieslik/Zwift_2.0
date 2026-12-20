// RAF intervals are end-to-end frame pacing, not synchronous GPU timings.
export function summarizeFrames(samples){
  if(!samples.length)return null;
  const a=samples.slice().sort((x,y)=>x-y),mean=a.reduce((x,y)=>x+y,0)/a.length;
  return {fps:1000/mean,p95:a[Math.ceil(.95*a.length)-1],max:a.at(-1),over50:a.filter(x=>x>50).length,frames:a.length};
}
export class FrameBudget{
  constructor(max=1,enabled=true){
    this.max=max;this.min=Math.min(max,.65);this.scale=max;this.enabled=enabled;
    this.samples=[];this.elapsed=0;this.bad=0;this.good=0;this.report=null;this.lastChange=-Infinity;
  }
  reset(){this.samples=[];this.elapsed=0;this.bad=0;this.good=0;}
  setEnabled(enabled){this.enabled=enabled;this.reset();if(!enabled)this.scale=this.max;return this.scale;}
  observe(ms,now,valid=true){
    if(!valid||!Number.isFinite(ms)||ms<=0||ms>1000){this.reset();return null;}
    this.samples.push(ms);this.elapsed+=ms;
    if(this.elapsed<2000)return null;
    const report=summarizeFrames(this.samples);this.samples=[];this.elapsed=0;this.report=report;
    // Two consecutive slow windows lower scale; five smooth windows recover.
    // A single streaming stall should not reduce quality. 50–60Hz displays are
    // both considered healthy at ~20 ms or better.
    if(report.fps<46&&report.p95>22){this.bad++;this.good=0;}
    else if(report.fps>=49&&report.p95<=23){this.good++;this.bad=0;}
    else {this.good=0;this.bad=0;}
    let scale=this.scale;
    if(this.enabled&&now-this.lastChange>=4000){
      if(this.bad>=2)scale=Math.max(this.min,Math.round((this.scale-.10)*100)/100);
      else if(this.good>=5&&this.scale<this.max)scale=Math.min(this.max,Math.round((this.scale+.05)*100)/100);
    }
    if(scale!==this.scale){this.scale=scale;this.lastChange=now;this.bad=0;this.good=0;}
    return {...report,scale};
  }
}
