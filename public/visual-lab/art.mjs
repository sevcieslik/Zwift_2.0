// R04h presentation only. Original deterministic texture data; no route rebuild.
export const ART_VERSION='R04h';
export const WORLD_VERSION='R04g';
const clamp=(v,a=0,b=1)=>Math.min(b,Math.max(a,v));
const smooth=t=>t*t*(3-2*t);
const mix=(a,b,t)=>a+(b-a)*t;
function hash(x,y,seed=0){
  let h=Math.imul(x,0x9e3779b1)^Math.imul(y,0x85ebca77)^seed;
  h=Math.imul(h^(h>>>16),0x7feb352d);h=Math.imul(h^(h>>>15),0x846ca68b);
  return ((h^(h>>>16))>>>0)/4294967296;
}
function mod(x,n){return ((x%n)+n)%n;}
export function noise(x,y,seed=0,periodX=0,periodY=0){
  const ix=Math.floor(x),iy=Math.floor(y),u=smooth(x-ix),v=smooth(y-iy);
  const h=(a,b)=>hash(periodX?mod(a,periodX):a,periodY?mod(b,periodY):b,seed);
  return mix(mix(h(ix,iy),h(ix+1,iy),u),mix(h(ix,iy+1),h(ix+1,iy+1),u),v);
}
function image(w,h){return {width:w,height:h,data:new Uint8Array(w*h*4)};}
function pixel(im,i,r,g,b,a=255){
  im.data[i*4]=clamp(Math.round(r),0,255);im.data[i*4+1]=clamp(Math.round(g),0,255);
  im.data[i*4+2]=clamp(Math.round(b),0,255);im.data[i*4+3]=clamp(Math.round(a),0,255);
}
function normals(h,w,rows,strength,wrapX=true){
  const im=image(w,rows),sample=(x,y)=>h[mod(y,rows)*w+(wrapX?mod(x,w):clamp(x,0,w-1))];
  for(let y=0;y<rows;y++)for(let x=0;x<w;x++){
    const dx=(sample(x-1,y)-sample(x+1,y))*strength,dy=(sample(x,y+1)-sample(x,y-1))*strength,n=Math.hypot(dx,dy,1);
    pixel(im,y*w+x,127.5*(1+dx/n),127.5*(1+dy/n),127.5*(1+1/n));
  }
  return im;
}

let cached;
export function materialData(){
  if(cached)return cached;
  const w=256,h=1024,road=image(w,h),rough=image(w,h),verge=image(w,h),rHeight=new Float32Array(w*h);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const i=y*w+x,u=x/w,v=y/h;
    const grain=hash(x,y,72)-.5,chip=noise(u*116,v*512,91,116,512)-.5;
    const m=noise(u*10,v*42,6,10,42)-.5,edge=Math.exp(-Math.min(u,1-u)/.025);
    const track=Math.exp(-((u-.24)**2)/.009)+Math.exp(-((u-.76)**2)/.009);
    const base=100+grain*32+chip*20+m*5-edge*2-track*3;
    pixel(road,i,base*.99,base,base*1.035);pixel(rough,i,219-track*13+grain*16,219-track*13+grain*16,219-track*13+grain*16);
    rHeight[i]=.20*grain+.58*chip+.1*m;
    // Feather the outer edge. Inside remains under the asphalt.
    const dist=Math.min(u,1-u),alpha=255*clamp((dist-.004-.012*noise(u*14,v*56,33,14,56))/.035);
    const leaf=noise(u*32,v*128,71,32,128),soil=76+grain*25+16*chip;
    const green=clamp((.12-dist)*8)*(.25+.65*leaf);
    pixel(verge,i,mix(soil*1.06,73,green),mix(soil,88,green),mix(soil*.86,45,green),alpha);
  }
  const size=512,stone=image(size,size),hedge=image(size,size),sHeight=new Float32Array(size*size);
  // Irregular staggered seeds in a wrapped anisotropic cell field: natural
  // slabs and split stones, rather than outlines on a repeating brick grid.
  const cols=14,rows=19;
  function seed(cx,cy){
    const a=mod(cx,cols),b=mod(cy,rows);
    return [cx+.14+.72*hash(a,b,32)+(cy%2? .22:0),cy+.13+.74*hash(a,b,83),hash(a,b,171)];
  }
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const i=y*size+x,u=x/size,v=y/size;
    const X=u*cols+.11*(noise(u*8,v*8,19,8,8)-.5),Y=v*rows+.13*(noise(u*9,v*7,46,9,7)-.5);
    let best=100,second=100,tone=.5;
    for(let cy=Math.floor(Y)-2;cy<=Math.floor(Y)+2;cy++)for(let cx=Math.floor(X)-2;cx<=Math.floor(X)+2;cx++){
      const [sx,sy,t]=seed(cx,cy),d=(sx-X)**2*.75+(sy-Y)**2;
      if(d<best){second=best;best=d;tone=t;}else if(d<second)second=d;
    }
    const fine=hash(x,y,81)-.5,fracture=noise(u*83,v*91,52,83,91)-.5;
    const shape=smooth(clamp((Math.sqrt(second)-Math.sqrt(best)-.012)/.115));
    const lichen=clamp((noise(u*19,v*19,67,19,19)-.60)*2.4);
    const value=mix(69+fracture*15,96+tone*40+fracture*21+fine*17,shape);
    const moss=lichen*shape;
    pixel(stone,i,mix(value*1.015,108,moss*.45),mix(value*1.025,117,moss*.45),mix(value*1.02,83,moss*.45));
    sHeight[i]=shape*(.44+.09*tone+.15*fracture)+.10*fine;
    const leaf=noise(u*98,v*109,87,98,109),cluster=noise(u*23,v*28,16,23,28);
    const shade=30+46*cluster+38*leaf+fine*12;
    pixel(hedge,i,shade*.76,shade*1.16,shade*.51);
  }
  cached={road,roadNormal:normals(rHeight,w,h,.95,false),rough,verge,stone,stoneNormal:normals(sHeight,size,size,1.8),hedge};
  return cached;
}
export function skyData(w=1024,h=512){
  const im=image(w,h);
  for(let j=0;j<h;j++){
    // Sphere UV top is +Y. All cloud coordinates depend on the 3D direction,
    // so the panorama's horizontal join is continuous.
    const lat=Math.PI*(.5-j/(h-1)),Y=Math.sin(lat),ring=Math.cos(lat);
    for(let i=0;i<w;i++){
      const phi=2*Math.PI*i/(w-1),x=Math.cos(phi)*ring,z=Math.sin(phi)*ring;
      const t=clamp(Y),blue=Math.pow(t,.55);
      let r=mix(200,83,blue),g=mix(211,146,blue),b=mix(218,202,blue);
      if(Y>.035){
        const k=1/(Y+.24),u=x*k*2.25+9.3,v=z*k*2.25+4.2;
        const n=.52*noise(u,v,171)+.26*noise(u*2.09,v*2.09,20)+.13*noise(u*4.23,v*4.23,30)+.09*noise(u*8.39,v*8.39,41);
        const cover=smooth(clamp((n-.43)/.19))*smooth(clamp((Y-.035)/.17));
        const light=smooth(clamp((n-.45)/.26))*.8+.2;
        r=mix(r,mix(181,249,light),cover);g=mix(g,mix(192,249,light),cover);b=mix(b,mix(206,245,light),cover);
      }
      pixel(im,j*w+i,r,g,b);
    }
  }
  return im;
}

// Only scenic land classes. No change to the DTM, water, roads or footprints.
export function terrainTint(x,z,normalY,cls,edge){
  if(![0,3,4,5,6,9,10].includes(cls)||edge<=0)return [1,1,1];
  const patch=noise(x/31,z/31,387),detail=noise(x/9,z/9,613);
  const stone=cls===9||cls===10?.28:clamp((.88-normalY)*2.7)*clamp((patch-.25)*1.65);
  const m=(patch-.5)*.16+(detail-.5)*.08;
  return [mix(1,(1+m)*(1+stone*.15),edge),mix(1,(1+m)*(1-stone*.36),edge),mix(1,(1+m)*(1+stone*.40),edge)];
}
