// D02 original authored art. Texture generation is deterministic, CPU-only
// and shared by all instances; no external downloads or per-frame noise.
import {noise} from '../visual-lab/art.mjs';
export const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
export const mix=(a,b,t)=>a+(b-a)*t;
export const smooth=(a,b,v)=>{const t=clamp((v-a)/(b-a));return t*t*(3-2*t);};
export function pixels(w,h,f){const data=new Uint8Array(w*h*4);for(let y=0;y<h;y++)for(let x=0;x<w;x++)data.set(f(x,y,w,h).map(v=>Math.round(clamp(v,0,255))),(y*w+x)*4);return {data,width:w,height:h};}
function rng(seed){return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};}
function image(n){return {width:n,height:n,data:new Uint8Array(n*n*4)};}
function stamp(im,x,y,rx,ry,a,col,leaf=true){
 const c=Math.cos(a),s=Math.sin(a),n=im.width,r=Math.max(rx,ry)+1;
 for(let j=Math.max(0,Math.floor(y-r));j<=Math.min(n-1,Math.ceil(y+r));j++)for(let i=Math.max(0,Math.floor(x-r));i<=Math.min(n-1,Math.ceil(x+r));i++){
  const u=((i-x)*c+(j-y)*s)/rx,v=(-(i-x)*s+(j-y)*c)/ry;
  const q=leaf?u*u+v*v+Math.abs(u*v)*.32:u*u+v*v;
  if(q>=1)continue;
  const k=(j*n+i)*4,vein=leaf&&Math.abs(v)<.12?.10:0,light=.82+.19*(1-q)+.12*v+vein;
  im.data[k]=clamp(Math.round(col[0]*light),0,255);im.data[k+1]=clamp(Math.round(col[1]*light),0,255);im.data[k+2]=clamp(Math.round(col[2]*light),0,255);im.data[k+3]=255;
 }
}
const LEAVES=[[82,125,53],[109,151,61],[126,161,70],[95,139,65],[152,176,80],[74,116,59],[116,153,86]];
const NEEDLES=[[66,110,72],[80,128,78],[100,144,86],[116,151,94],[63,104,64]];
// Each card consists of individually painted overlapping leaves or needle
// sprays, not a solid noise-filled silhouette. Bottom = v0 (DataTexture).
export function foliageArt(kind,n=256){
 const im=image(n),random=rng({leaf:123,tree:345,needle:567,fir:789,shrub:911,flowers:453}[kind]),r=()=>random(),p=kind==='fir'||kind==='needle'?NEEDLES:LEAVES;
 const draw=(u,v,rx,ry,a,col)=>stamp(im,u*n,v*n,rx*n,ry*n,a,col);
 const trunk=(u,v,w,h)=>{for(let y=0;y<n;y++){const t=y/n;if(t>h)break;const x0=(u+Math.sin(t*5)*.009)*n;for(let x=Math.floor(x0-w*n*(1-t));x<=Math.ceil(x0+w*n*(1-t));x++)if(x>=0&&x<n){const k=(y*n+x)*4;im.data.set([104+(x%3)*7,82,54,255],k);}}};
 if(kind==='flowers'){
  for(let i=0;i<15;i++){const u=.10+r()*.8,h=.32+r()*.62,lean=(r()-.5)*.18;
   for(let k=0;k<Math.ceil(h*n);k++)draw(u+lean*k/(h*n),k/n,.0065,.010,0,[84,118,49]);
   for(let k=0;k<4;k++){const y=h*(k+1)/6;draw(u+lean*y/h+(k%2?.035:-.035),y,.055,.012,k%2?.65:2.5,[104,147,55]);}
   const col=i%3?[226,204,106]:[233,225,199];
   for(let k=0;k<5;k++){const a=k*2*Math.PI/5;draw(u+lean+.017*Math.cos(a),h+.017*Math.sin(a),.019,.012,a,col);}
   draw(u+lean,h,.012,.012,0,[205,148,42]);
  }
  return im;
 }
 if(kind==='fir'||kind==='tree')trunk(.50,0,.016,.75);
 if(kind==='fir'||kind==='needle'){
  // Fir is a full-tree impostor; needle is a horizontally tapered bough.
  const tiers=kind==='fir'?15:7;
  for(let j=0;j<tiers;j++){
   const v=kind==='fir'?.12+j*.057:.18+j*.105,span=kind==='fir'?.44*(1-(v-.12)/.95)**.77:.40*(1-Math.abs(v-.50)*1.5);
   for(let i=0;i<(kind==='fir'?110:150);i++){
    const u=.5+(r()-.5)*2*span,rel=Math.abs(u-.5)/Math.max(.01,span),yy=v+(r()-.5)*.11-rel*.055;
    const rx=.019+r()*.040,ry=.004+r()*.011,angle=(u>.5?-1:1)*(.32+r()*.45);
    draw(u,yy,rx,ry,angle,p[Math.floor(r()*p.length)]);
   }
  }
 }else{
  const lobes=kind==='leaf'?[[.50,.53,.43,.41],[.29,.45,.21,.26],[.72,.61,.23,.24]]:
   kind==='shrub'?[[.22,.35,.20,.28],[.50,.53,.24,.39],[.78,.35,.21,.30],[.46,.19,.34,.20]]:
   [[.28,.52,.24,.27],[.68,.55,.26,.25],[.49,.77,.32,.20],[.50,.40,.26,.23],[.24,.68,.19,.17],[.76,.71,.17,.16]];
  const count=kind==='tree'?5600:kind==='shrub'?3400:2800;
  for(let i=0;i<count;i++){
   const [cx,cy,a,b]=lobes[Math.floor(r()*lobes.length)],theta=r()*Math.PI*2,t=Math.sqrt(r()),u=cx+Math.cos(theta)*a*t,v=cy+Math.sin(theta)*b*t;
   if(u<.045||u>.955||v<.035||v>.96)continue;
   const size=(kind==='tree'?.008:.013)*(0.65+r()*1.1),base=p[Math.floor(r()*p.length)],light=.86+.25*v+.10*noise(u*11,v*11,74);
   draw(u,v,size*1.5,size*.68,r()*Math.PI,base.map(c=>c*light));
  }
 }
 // Bleed opaque RGB into transparent border texels for filtered cutouts.
 // Without this mip levels get polluted by transparent black and become dark.
 const data=im.data,copy=data.slice();
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){const i=(y*n+x)*4;if(data[i+3])continue;let count=0,R=0,G=0,B=0;
  for(let yy=Math.max(0,y-2);yy<=Math.min(n-1,y+2);yy++)for(let xx=Math.max(0,x-2);xx<=Math.min(n-1,x+2);xx++){const k=(yy*n+xx)*4;if(copy[k+3]){count++;R+=copy[k];G+=copy[k+1];B+=copy[k+2];}}
  if(count){data[i]=R/count;data[i+1]=G/count;data[i+2]=B/count;}
  else{data[i]=p[1][0];data[i+1]=p[1][1];data[i+2]=p[1][2];}
 }
 return im;
}
export function groundArt(n=256){
 const height=new Float32Array(n*n),color=pixels(n,n,(x,y)=>{
  const a=noise(x/2,y/2,55,n/2,n/2),b=noise(x/8,y/8,71,n/8,n/8),c=noise(x/32,y/32,103,n/32,n/32);
  const h=.47*a+.33*b+.20*c;height[y*n+x]=h;
  const v=209+(h-.45)*64;return [v*1.008,v,v*.97,255];
 });
 const normal=pixels(n,n,(x,y)=>{
  const at=(i,j)=>height[((j+n)%n)*n+((i+n)%n)],dx=(at(x-1,y)-at(x+1,y))*.6,dy=(at(x,y-1)-at(x,y+1))*.6,l=Math.hypot(dx,dy,1);
  return [127.5*(1+dx/l),127.5*(1+dy/l),127.5*(1+1/l),255];
 });
 return {color,normal};
}
export function waterArt(n=128){
 return pixels(n,n,(x,y)=>{
   const u=x/n,v=y/n,w=2*Math.PI;
   const dx=.22*Math.cos(w*(u*3+v*7))+.14*Math.sin(w*(u*8-v*5))+.08*Math.cos(w*(u*12+v*17));
   const dy=.20*Math.cos(w*(u*3+v*7))-.13*Math.sin(w*(u*8-v*5))+.10*Math.cos(w*(u*12+v*17));
   const l=Math.hypot(dx,dy,1);return [127.5*(1+dx/l),127.5*(1+dy/l),127.5*(1+1/l),255];
 });
}
// Terrain relief is authored in metres. Road engineering has independent
// authority; this is applied only to the natural terrain outside the verge.
export function ridgeRelief(x,z,y){
 const wx=x+(noise(x/310,z/310,325)-.5)*125,wz=z+(noise(x/280,z/280,477)-.5)*110;
 const ridge=1-Math.abs(2*noise(wx/115,wz/160,528)-1),detail=1-Math.abs(2*noise(wx/39,wz/54,119)-1);
 const envelope=smooth(35,260,y);
 return envelope*((ridge-.55)*(18+y*.14)+(detail-.58)*(7+y*.036));
}

export function slateArt(n=256){
 // Staggered small slate courses, rendered in a lightweight single texture.
 return pixels(n,n,(x,y)=>{
  const row=Math.floor(y/16),u=((x+(row%2)*16)%32)/32,v=(y%16)/16;
  const edge=Math.min(u,1-u)*32,shadow=1-smooth(0,2.0,v*16);
  const chip=noise(x/2,y/2,12,n/2,n/2)-.5,patch=noise(x/16,y/8,30,n/16,n/8);
  const value=93+patch*22+chip*12-shadow*22-(edge<1.1?14:0);
  return [value*.95,value,value*1.06,255];
 });
}
