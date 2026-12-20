// Read-only audit of baked visual surface at actual rider lane positions.
// No re-bake; compare station-local deviations and transverse slope, not
// legitimate long hills. The screening thresholds are QA flags, not standards.
import fs from 'node:fs';
import path from 'node:path';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {roadIndex,makeRidePath} from '../public/js/pack-game-core.mjs';
import {terrainSampler} from '../public/visual-lab/roadside-art.js';
const dir=path.resolve('public/visual-lab/full-route');
const pack=JSON.parse(fs.readFileSync(path.join(dir,'index.json'),'utf8'));
const input=process.argv.slice(2);
if(input.length&&!(input.length===2&&input[0]==='--segment'&&Number.isInteger(+input[1])))throw Error('Usage: node scripts/audit-road-surface.mjs [--segment N]');
const records=pack.segments.filter(s=>s.status==='ready'&&(!input.length||s.id===+input[1]));
if(!records.length)throw Error('No selected ready segments.');
const out=[],holds=[],outside=[],reports=[];
for(const r of records){
  const file=path.join(dir,r.manifest),m=JSON.parse(fs.readFileSync(file,'utf8'));
  const bytes=fs.readFileSync(path.join(path.dirname(file),m.files.mesh));
  const root=(await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'')).scene;
  const h=terrainSampler(m,root),find=roadIndex(m.road_network),ride=makeRidePath(m,find);
  const start=Math.max(r.core_start_m,m.section.start_m+5),end=Math.min(r.core_end_m,m.section.start_m+m.section.length_m-5);
  let samples=0,flagged=0,held=0,off=0;
  for(let d=Math.ceil(start);d<end;d++){
    const p=ride(d),a=ride(d-5),b=ride(d+5),dx=b[0]-a[0],dz=b[2]-a[2],len=Math.hypot(dx,dz);
    if(len<.01)continue;
    const hit=find(p[0],p[2]);
    if(!hit||hit.dist>hit.width*.5){off++;outside.push({segment:r.id,visualKm:d/1000});continue;}
    if(hit.hold){held++;holds.push({segment:r.id,visualKm:d/1000});continue;}
    const s=h(p[0],p[2]),lo=h(a[0],a[2]),hi=h(b[0],b[2]);
    const nx=dz/len,nz=-dx/len,w=Math.min(1,Math.max(.15,(hit.width*.5-hit.dist)*.7));
    const L=h(p[0]+nx*w,p[2]+nz*w),R=h(p[0]-nx*w,p[2]-nz*w);
    if(![s,lo,hi,L,R].every(Number.isFinite))continue;
    const l=Math.hypot(p[0]-a[0],p[2]-a[2]),k=Math.hypot(b[0]-p[0],b[2]-p[2]);
    if(l<.05||k<.05)continue;
    const bump=s-(lo+(hi-lo)*l/(l+k)),gradeChange=(hi-s)/k-(s-lo)/l,cross=(L-R)/(2*w);
    samples++;
    if(Math.abs(bump)>.12||Math.abs(gradeChange)>.08||Math.abs(cross)>.12){
      flagged++;out.push({segment:r.id,visualKm:d/1000,bumpM:+bump.toFixed(3),gradeChangePct:+(gradeChange*100).toFixed(1),crossfallPct:+(cross*100).toFixed(1),
        severity:Math.max(Math.abs(bump)/.12,Math.abs(gradeChange)/.08,Math.abs(cross)/.12)});
    }
  }
  reports.push({id:r.id,samples,flagged,held,offAsphalt:off});
  root.traverse(o=>{o.geometry?.dispose();o.material?.dispose?.();});
}
const result={source:'baked visual TIN rider lane screening, not surveyed road',builder:pack.config?.builder_version,mode:pack.data_mode,ready:pack.ready_count,
  thresholds:{centreResidualM:.12,gradeChangePct:8,crossfallPct:12,windowM:10},reports,
  worst:out.sort((a,b)=>b.severity-a.severity).slice(0,25),held:holds.length,outside:outside.length};
fs.writeFileSync('road-surface-audit.json',JSON.stringify(result,null,2));
console.log(JSON.stringify({...result,reports:reports.slice(0,10),worst:result.worst.slice(0,8)},null,2));
console.log('Full report: road-surface-audit.json (distances are visual pack km, not HUD km).');
