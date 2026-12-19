// Pure bridge from authoritative gameplay chainage to baked visual chainage.
// Room state, GPX/TCX, HUD, elapsed distance and physics stay on legacy route metres.
export function validateChainage(map,route,pack){
  const hashes=new Set([map?.gpx_sha256,...(Array.isArray(map?.gpx_newline_sha256)?map.gpx_newline_sha256:[])]);
  if(map?.schema!=='svift.chainage/1'||map.route!==route.id||
     !hashes.has(route.source_sha256)||!hashes.has(pack.config.gpx_sha256)||
     Math.abs(map.legacy_length_m-route.total)>.11||Math.abs(map.pack_length_m-pack.length_m)>.02||
     !Array.isArray(map.anchors)||map.anchors.length<2)throw Error('Source GPX / chainage mismatch; no visual world substitution.');
  const a=map.anchors;
  if(a[0][0]!==0||a[0][1]!==0||Math.abs(a.at(-1)[0]-route.total)>.11||Math.abs(a.at(-1)[1]-pack.length_m)>.02)
    throw Error('Chainage endpoints do not match.');
  for(let i=0;i<a.length;i++){
    if(a[i].length!==2||!a[i].every(Number.isFinite)||(i&&(a[i][0]<=a[i-1][0]||a[i][1]<a[i-1][1])))
      throw Error('Invalid monotone source anchors.');
  }
  return map;
}
export function visualStation(map,d){
  const a=map.anchors;d=Math.max(0,Math.min(map.legacy_length_m,d));
  let lo=0,hi=a.length-1;
  while(hi-lo>1){const m=(lo+hi)>>1;if(a[m][0]<=d)lo=m;else hi=m;}
  const f=(d-a[lo][0])/(a[hi][0]-a[lo][0]);
  return a[lo][1]+(a[hi][1]-a[lo][1])*f;
}

// A small batched spatial index of mapped road centreline segments. Lane art
// must stay inside the mapped carriageway, not turn GPX jitter into asphalt.
export function roadIndex(network,cell=32){
  const buckets=new Map();
  for(const [i,line] of (network?.centreline_xyz||[]).entries()){
    const st=network.styles?.[i],width=st?.width_m||4.6;
    for(let j=1;j<line.length;j++){
      const [ax,,az]=line[j-1],[bx,,bz]=line[j],dx=bx-ax,dz=bz-az,n=dx*dx+dz*dz;
      if(n<1e-8)continue;
      const q={ax,az,dx,dz,n,width,hold:!!st?.grade_hold};
      for(let x=Math.floor((Math.min(ax,bx)-width)/cell);x<=Math.floor((Math.max(ax,bx)+width)/cell);x++)
        for(let z=Math.floor((Math.min(az,bz)-width)/cell);z<=Math.floor((Math.max(az,bz)+width)/cell);z++){
          const k=x+','+z;if(!buckets.has(k))buckets.set(k,[]);buckets.get(k).push(q);
        }
    }
  }
  return (x,z)=>{
    let best=null,dist=Infinity;
    for(const q of buckets.get(Math.floor(x/cell)+','+Math.floor(z/cell))||[]){
      const f=Math.max(0,Math.min(1,((x-q.ax)*q.dx+(z-q.az)*q.dz)/q.n));
      const px=q.ax+q.dx*f,pz=q.az+q.dz*f,d=Math.hypot(px-x,pz-z);
      if(d<dist){best={x:px,z:pz,dist:d,width:q.width,hold:q.hold};dist=d;}
    }
    return best;
  };
}
export function leftLane(p,dx,dz,findRoad,offset=0){
  const hit=findRoad(p[0],p[2]);
  if(!hit||hit.hold||hit.dist>Math.min(1.8,hit.width*.35))return p;
  const lane=Math.max(.20,Math.min(hit.width*.5-.48,hit.width*.24+offset));
  // Heading +Z: rider's left is +X, north-facing reverses the sign.
  const x=hit.x+dz*lane,z=hit.z-dx*lane;
  const test=findRoad(x,z);
  if(!test||test.hold||test.dist>test.width*.5-.32)return p;
  return [x,p[1],z];
}

// Prepare continuous corrections once per scene/lane, on a globally anchored
// 1 m lattice. The replay distance stays authoritative. A nearest-road query
// is NEVER made per rendered frame: at junctions that would jump between
// competing road segments or hard eligibility thresholds. Only the small
// correction is filtered, not the route itself (no shortcut through bends).
export function makeRidePath(manifest,findRoad,offset=0){
  const start=manifest.section.start_m,end=start+manifest.section.length_m;
  const stations=[start];
  for(let d=Math.floor(start)+1;d<end;d++)stations.push(d);
  stations.push(end);
  const base=d=>{
    d=Math.max(start,Math.min(end,d))-start;
    const a=manifest.route.distance_m,p=manifest.route.xyz;
    let lo=0,hi=a.length-1;
    while(hi-lo>1){const mid=(hi+lo)>>1;if(a[mid]<=d)lo=mid;else hi=mid;}
    const f=(d-a[lo])/(a[hi]-a[lo]||1);
    return p[lo].map((v,i)=>v+(p[hi][i]-v)*f);
  };
  const raw=stations.map(d=>{
    const p=base(d),a=base(d-7),b=base(d+7);
    const n=Math.hypot(b[0]-a[0],b[2]-a[2]);
    if(n<.1)return {ok:false,x:0,z:0};
    const q=leftLane(p,(b[0]-a[0])/n,(b[2]-a[2])/n,findRoad,offset);
    return {ok:q!==p,x:q[0]-p[0],z:q[2]-p[2]};
  });
  const radius=8,fade=6,smoothstep=x=>x*x*(3-2*x);
  const corr=raw.map((r,i)=>{
    if(!r.ok)return [0,0];
    let x=0,z=0,ws=0,clear=fade;
    for(let j=Math.max(0,i-radius-1);j<=Math.min(raw.length-1,i+radius+1);j++){
      const dist=Math.abs(stations[i]-stations[j]);if(dist>radius)continue;
      const w=.5+.5*Math.cos(Math.PI*dist/radius);ws+=w;
      x+=raw[j].x*w;z+=raw[j].z*w;
      if(!raw[j].ok)clear=Math.min(clear,dist);
    }
    const k=smoothstep(clear/fade)/Math.max(ws,1e-6);
    return [x*k,z*k];
  });
  return d=>{
    const p=base(d);d=Math.max(start,Math.min(end,d));
    let lo=0,hi=stations.length-1;
    while(hi-lo>1){const mid=(hi+lo)>>1;if(stations[mid]<=d)lo=mid;else hi=mid;}
    const f=(d-stations[lo])/(stations[hi]-stations[lo]||1);
    // Continuous, piecewise-linear correction; no hard nearest-road snap.
    p[0]+=corr[lo][0]+(corr[hi][0]-corr[lo][0])*f;
    p[2]+=corr[lo][1]+(corr[hi][1]-corr[lo][1])*f;
    return p;
  };
}

// Two wheel contact heights determine chassis pitch and elevation. The
// model's wheelbase and axle height are scaled with RiderModel's height.
// Sample the existing triangle surface, do not smooth/raise the whole road.
export function wheelPose(p,dx,dz,heightAt,scale=1,clearance=.06){
  const rear=-.408*scale,front=.585*scale,axle=.335*scale,radius=.3355*scale;
  const ground=z=>heightAt(p[0]+dx*z,p[2]+dz*z);
  let hr=ground(rear),hf=ground(front);
  if(!Number.isFinite(hr)||!Number.isFinite(hf))return {y:p[1],grade:0};
  let grade=(hf-hr)/(front-rear);
  // Correct sample for the axle's fore/aft movement when the bike tilts.
  const sample=z=>{
    const a=Math.atan(grade);return ground(z*Math.cos(a)-axle*Math.sin(a));
  };
  for(let i=0;i<2;i++){
    const r=sample(rear),f=sample(front);if(!Number.isFinite(r)||!Number.isFinite(f))break;
    hr=r;hf=f;
    const a=Math.atan(grade);grade=(hf-hr)/((front-rear)*Math.cos(a));
    grade=Math.max(-1,Math.min(1,grade));
  }
  const a=Math.atan(grade);
  const y=(hr+hf)/2+clearance+radius-axle*Math.cos(a)-(rear+front)/2*Math.sin(a);
  return {y,grade};
}

// Old scene's local coordinates expressed in the newly activated scene.
export function originShift(oldOrigin,newOrigin){
  return [oldOrigin.easting-newOrigin.easting,oldOrigin.elevation-newOrigin.elevation,
    newOrigin.northing-oldOrigin.northing];
}
