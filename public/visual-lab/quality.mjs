// Route-distance tiers plus camera-distance LOD for trees and grass.
// All thresholds are pilot engineering choices, not measured hardware guarantees.
export const PROFILES=Object.freeze({
  low:Object.freeze({nearTrees:28,midTrees:105,cameraNear:80,cameraMid:170,grassRadius:70,grassBlades:3,shadowSize:512,shadowStep:24}),
  medium:Object.freeze({nearTrees:55,midTrees:155,cameraNear:110,cameraMid:230,grassRadius:105,grassBlades:4,shadowSize:1024,shadowStep:16}),
  high:Object.freeze({nearTrees:70,midTrees:180,cameraNear:145,cameraMid:300,grassRadius:150,grassBlades:6,shadowSize:2048,shadowStep:12})
});
export function settings(params){
  const name=Object.hasOwn(PROFILES,params.get('quality'))?params.get('quality'):'medium';
  const scale=Number(params.get('scale')||1);
  return {quality:name,...PROFILES[name],scale:[.75,1,2].includes(scale)?scale:1,
    shadows:params.get('shadows')!=='0',
    layers:{trees:params.get('trees')!=='0',grass:params.get('grass')!=='0',
      far:params.get('far')!=='0',lake:params.get('lake')!=='0'}};
}
export function corridorTier(distance,profile){
  return distance<profile.nearTrees?'near':distance<profile.midTrees?'mid':'far';
}
export function cellDistanceSquared(x,z,cellX,cellZ,cellSize){
  const dx=Math.max(cellX-x,0,x-cellX-cellSize),dz=Math.max(cellZ-z,0,z-cellZ-cellSize);
  return dx*dx+dz*dz;
}
// A cell can never gain detail beyond its static route-distance tier.
export function cameraTier(distance,base,profile,previous=null){
  const near=profile.cameraNear+(previous==='near'?12:0);
  const mid=profile.cameraMid+(previous==='mid'?12:0);
  if(base==='near'&&distance<near)return 'near';
  if(base!=='far'&&distance<mid)return 'mid';
  return 'far';
}
