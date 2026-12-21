import assert from 'node:assert/strict';
import * as THREE from 'three';
import {foliageArt,groundArt,waterArt,slateArt,ridgeRelief} from '../public/js/designed-art.mjs';
import {Atmosphere} from '../public/js/atmosphere.js';
for(const k of ['leaf','tree','needle','fir','shrub','flowers']){
 const a=foliageArt(k),b=foliageArt(k);assert.deepEqual(a,b);
 let opaque=0,green=0,bleed=0;
 for(let i=0;i<a.data.length;i+=4){
  if(a.data[i+3]>0){opaque++;green+=a.data[i+1];}
  else if(a.data[i+1]>30)bleed++;
 }
 const fraction=opaque/(a.width*a.height);
 assert.ok(fraction>.025&&fraction<.95,k+' cutout silhouette');
 if(k!=='flowers'){assert.ok(green/opaque>105,k+' legible foliage base colour');assert.ok(bleed>0,k+' non-black mip bleed');}
}
for(const a of [groundArt().color,groundArt().normal,waterArt(),slateArt()]){
 assert.equal(a.data.length,a.width*a.height*4);assert.ok(a.data.every(Number.isFinite));
}
assert.ok(ridgeRelief(0,0,12)===0,'no additional relief at valley floor');
let lo=Infinity,hi=-Infinity;for(let x=100;x<1000;x+=14){const r=ridgeRelief(x,500,380);lo=Math.min(lo,r);hi=Math.max(hi,r);}
assert.ok(hi-lo>20,'visible irregular mountain relief');
const cam=new THREE.Vector3(),focus=new THREE.Vector3(),legacy=new Atmosphere(new THREE.Scene()),d02=new Atmosphere(new THREE.Scene());
d02.setDesignedLook();legacy.settings.weather=d02.settings.weather='rain';
legacy.settings.time=d02.settings.time='12.5';const old=legacy.update(0,cam,focus),now=d02.update(0,cam,focus);
assert.equal(old.wet,now.wet);assert.equal(old.rain,now.rain);assert.equal(legacy.skyU.art.value,0);
assert.equal(d02.rainU.art.value,1);assert.equal(d02.rainFx.geometry.drawRange.count,7200);
assert.ok(d02.hemi.intensity>legacy.hemi.intensity);
assert.ok(d02.hemi.groundColor.g>legacy.hemi.groundColor.g);
d02.settings.time='23.9';const night=d02.update(60,cam,focus);assert.ok(night.day<.01);
console.log('PASS — D02 deterministic leaf/needle and flower cutouts, non-black mip bleed, surface textures, relief, brighter rainy-day diffuse fill, reduced rain lines and unchanged weather physics');
