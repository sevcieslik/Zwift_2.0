// Pure pack validation and global distance helpers. No scene/browser dependencies.
export function validatePack(pack,version){
  if(pack?.schema!=='svift.route-pack/0.1'||pack.config?.builder_version!==version||
     !Number.isFinite(pack.length_m)||pack.length_m<=0||!Array.isArray(pack.segments)||!pack.segments.length)
    throw Error('Invalid/outdated full-route pack. Rebuild with world_builder.route_pack.');
  let end=0;
  for(const [i,s] of pack.segments.entries()){
    if(![s.core_start_m,s.core_end_m,s.scene_start_m,s.scene_end_m].every(Number.isFinite)||s.id!==i+1||Math.abs(s.core_start_m-end)>1e-6||s.core_end_m<=s.core_start_m||
       s.scene_start_m>s.core_start_m||s.scene_end_m<s.core_end_m||
       s.manifest!==('segment_'+String(s.id).padStart(4,'0')+'/manifest.json'))
      throw Error('Invalid pack segment '+(i+1));
    end=s.core_end_m;
  }
  if(Math.abs(end-pack.length_m)>1e-6)throw Error('Pack chainage does not cover the route.');
  return pack;
}
export function segmentAt(pack,distance){
  const d=Math.max(0,Math.min(pack.length_m,Number(distance)||0));
  let lo=0,hi=pack.segments.length;
  while(lo+1<hi){const mid=(lo+hi)>>1;if(pack.segments[mid].core_start_m<=d)lo=mid;else hi=mid;}
  return pack.segments[lo];
}
export function localSample(manifest,globalDistance){
  const d=manifest.route.distance_m,p=manifest.route.xyz;
  const s=Math.max(0,Math.min(d.at(-1),globalDistance-manifest.section.start_m));
  let lo=0,hi=d.length-1;
  while(hi-lo>1){const mid=(lo+hi)>>1;if(d[mid]<=s)lo=mid;else hi=mid;}
  const t=(s-d[lo])/(d[hi]-d[lo]||1);
  return p[lo].map((v,i)=>v+(p[hi][i]-v)*t);
}
export function validateSegment(manifest,pack,record){
  if(manifest?.schema!=='svift.world/0.1'||manifest.builder_version!==pack.config.builder_version||
     manifest.source?.gpx_sha256!==pack.config.gpx_sha256||manifest.data_mode!==pack.data_mode||
     !Number.isFinite(manifest.section?.start_m)||!Number.isFinite(manifest.section?.length_m)||
     Math.abs(manifest.section?.start_m-record.scene_start_m)>1e-6||
     Math.abs(manifest.section?.length_m-(record.scene_end_m-record.scene_start_m))>1e-6||
     manifest.qa?.road_geometry_mode!=='mapped_osm')
    throw Error('Pack segment '+record.id+' is stale or does not match index.');
  return manifest;
}

// A single bounded spare and a single inflight preparation. The active scene
// is owned by the caller; stale/abandoned spares are disposed explicitly.
export class SpareCache{
  constructor(load,dispose){this.load=load;this.dispose=dispose;this.spare=null;this.job=null;}
  async prepare(id){
    if(this.spare?.id===id)return this.spare;
    if(this.job){
      if(this.job.id===id)return this.job.promise;
      await this.job.promise.catch(()=>{});
      return this.prepare(id);
    }
    if(this.spare){this.dispose(this.spare);this.spare=null;}
    const job={id};
    job.promise=Promise.resolve().then(()=>this.load(id)).then(value=>{
      this.spare=value;return value;
    }).finally(()=>{if(this.job===job)this.job=null;});
    this.job=job;return job.promise;
  }
  take(id){
    if(this.spare?.id!==id)return null;
    const value=this.spare;this.spare=null;return value;
  }
}
