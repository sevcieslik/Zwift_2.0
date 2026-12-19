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
