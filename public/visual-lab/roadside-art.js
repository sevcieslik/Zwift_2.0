// Runtime Welsh roadside dressing. Uses immutable R04g map masks and baked
// proxy locations, not GPX-derived roads or a surveyed ditch/wall inventory.
import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
function rand(seed){let h=seed>>>0;return()=>{h=(Math.imul(1664525,h)+1013904223)>>>0;return h/4294967296;};}
function seed(x,z){return Math.imul(Math.round(x*17),73856093)^Math.imul(Math.round(z*17),19349663);}
export function readBarrierSlices(mesh){
  const p=mesh?.geometry?.attributes?.position;
  if(!p||p.count%20!==0)return [];
  const rows=[];
  for(let i=0;i<p.count;i+=20){
    // R04g roadside.py emits 3 quads followed by two end rings of 4 verts.
    const end=j=>{
      const v=k=>[p.getX(j+k),p.getY(j+k),p.getZ(j+k)];
      const a=v(0),b=v(1),c=v(2),d=v(3);
      return {x:(a[0]+b[0])/2,z:(a[2]+b[2])/2,bottom:(a[1]+b[1])/2,top:(c[1]+d[1])/2,
        width:Math.hypot(a[0]-b[0],a[2]-b[2])};
    };
    const a=end(i+12),b=end(i+16),l=Math.hypot(a.x-b.x,a.z-b.z);
    if(l<.25||l>3||a.width<.3||a.width>1.4||b.width<.3||b.width>1.4||a.top-a.bottom<.35||b.top-b.bottom<.35)continue;
    rows.push({a,b,l});
  }
  return rows;
}
export function terrainSampler(manifest,root){
  const p=root.getObjectByName('Terrain')?.geometry?.attributes?.position,N=manifest.grid.size,s=manifest.grid.spacing_m;
  if(p?.count!==N*N)return ()=>NaN;
  return (x,z)=>{
    const X=x/s,Z=z/s;if(X<0||Z<0||X>N-1||Z>N-1)return NaN;
    const i=Math.min(N-2,Math.floor(X)),j=Math.min(N-2,Math.floor(Z)),u=X-i,v=Z-j,k=j*N+i;
    const a=p.getY(k),b=p.getY(k+1),c=p.getY(k+N),d=p.getY(k+N+1);
    return u+v<=1?a+u*(b-a)+v*(c-a):d+(1-u)*(c-d)+(1-v)*(b-d);
  };
}
function indexSegments(lines,styles,cell=16){
  const bins=new Map();
  for(const [i,line] of lines.entries())for(let j=1;j<line.length;j++){
    const a=line[j-1],b=line[j],dx=b[0]-a[0],dz=b[2]-a[2],n=dx*dx+dz*dz,w=(styles[i]?.width_m||4.6)/2;
    if(n<.0001)continue;
    const q={a,dx,dz,n,w};
    for(let x=Math.floor((Math.min(a[0],b[0])-w-12)/cell);x<=Math.floor((Math.max(a[0],b[0])+w+12)/cell);x++)
      for(let z=Math.floor((Math.min(a[2],b[2])-w-12)/cell);z<=Math.floor((Math.max(a[2],b[2])+w+12)/cell);z++){
        const k=x+','+z;if(!bins.has(k))bins.set(k,[]);bins.get(k).push(q);
      }
  }
  return (x,z)=>{
    let clear=Infinity;
    for(const q of bins.get(Math.floor(x/cell)+','+Math.floor(z/cell))||[]){
      const t=clamp(((x-q.a[0])*q.dx+(z-q.a[2])*q.dz)/q.n,0,1);
      clear=Math.min(clear,Math.hypot(x-q.a[0]-q.dx*t,z-q.a[2]-q.dz*t)-q.w);
    }
    return clear;
  };
}
function boxes(root){
  // Projected building wall/roof triangle bboxes are conservative exclusions.
  const bins=new Map(),cell=8;
  root.traverse(o=>{
    if(!o.isMesh||!/^Buildings(Walls|StoneWalls|RenderWalls|Roofs)/.test(o.name))return;
    const p=o.geometry.attributes.position,idx=o.geometry.index;
    for(let j=0;j<(idx?.count||p.count);j+=3){
      const ids=[0,1,2].map(k=>idx?idx.getX(j+k):j+k);
      const x=ids.map(i=>p.getX(i)),z=ids.map(i=>p.getZ(i)),q=[Math.min(...x)-.8,Math.min(...z)-.8,Math.max(...x)+.8,Math.max(...z)+.8];
      for(let a=Math.floor(q[0]/cell);a<=Math.floor(q[2]/cell);a++)for(let b=Math.floor(q[1]/cell);b<=Math.floor(q[3]/cell);b++){
        const k=a+','+b;if(!bins.has(k))bins.set(k,[]);bins.get(k).push(q);
      }
    }
  });
  return (x,z)=>(bins.get(Math.floor(x/cell)+','+Math.floor(z/cell))||[]).some(q=>x>=q[0]&&z>=q[1]&&x<=q[2]&&z<=q[3]);
}
function labelReader(image,span){
  const c=document.createElement('canvas');c.width=c.height=1024;
  const g=c.getContext('2d',{willReadFrequently:true});g.imageSmoothingEnabled=false;g.drawImage(image,0,0,1024,1024);
  const a=g.getImageData(0,0,1024,1024).data;
  return (x,z)=>x<0||z<0||x>=span||z>=span?-1:a[4*(Math.floor(z/span*1024)*1024+Math.floor(x/span*1024))];
}
function chippedStone(variant){
  // Four elliptical/chamfered rings; angular split slate rather than cubes.
  const r=rand(5921+variant*41),pos=[],idx=[],side=8;
  const corners=[[-.5,-.32],[-.32,-.5],[.32,-.5],[.5,-.31],[.5,.30],[.30,.5],[-.29,.5],[-.5,.31]];
  const jitter=corners.map(()=>[.88+r()*.22,.88+r()*.22,(r()-.5)*.15]);
  for(const [y,k] of [[-.5,.76],[-.29,1],[.29,1],[.5,.72]])for(let i=0;i<side;i++){
    const [x,z]=corners[i],[jx,jz,jy]=jitter[i];
    pos.push(x*k*jx,y+jy,z*k*jz);
  }
  for(let i=0;i<3;i++)for(let j=0;j<side;j++){
    const a=i*side+j,b=i*side+(j+1)%side,c=b+side,d=a+side;idx.push(a,b,d,b,c,d);
  }
  for(let j=1;j<side-1;j++){idx.push(0,j+1,j);idx.push(24,24+j,24+j+1);}
  for(let i=0;i<idx.length;i+=3)[idx[i+1],idx[i+2]]=[idx[i+2],idx[i+1]];
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setIndex(idx);
  const flat=g.toNonIndexed();g.dispose();flat.computeVertexNormals();return flat;
}
function grassPrototype(type,blades){
  const r=rand(1225+type),p=[],c=[],idx=[];
  const col=new THREE.Color();
  for(let j=0;j<blades;j++){
    const a=j*2.39996+r()*.8,dx=Math.cos(a),dz=Math.sin(a),x=(r()-.5)*.5,z=(r()-.5)*.5;
    const h=.48+r()*.61,w=(type===2?.04:.018)+r()*.016,bend=.12+r()*.32,base=p.length/3;
    // Slender curved blades; type 2 is a broad-leaved rush / fern-like clump.
    for(let k=0;k<4;k++){
      const t=k/3,l=w*(1-t*.96),bx=x+dx*bend*t*t,bz=z+dz*bend*t*t;
      p.push(bx-dz*l,h*t,bz+dx*l,bx+dz*l,h*t,bz-dx*l);
      col.setHex([0x71854a,0x8c9957,0x9b9560][(type+j)%3]).multiplyScalar(.55+.5*t);
      for(let n=0;n<2;n++)c.push(col.r,col.g,col.b);
      if(k<3){const q=base+k*2;idx.push(q,q+1,q+2,q+1,q+3,q+2);}
    }
    // Occasional straw seed heads on the tallest verge grass.
    if(type===1&&j%3===0){
      const q=p.length/3,xx=x+dx*bend,zz=z+dz*bend;
      p.push(xx-.012,h*.91,zz,xx+.012,h*.91,zz,xx+.021,h*1.04,zz,xx-.018,h*1.04,zz);
      col.setHex(0xb5aa78);for(let k=0;k<4;k++)c.push(col.r,col.g,col.b);idx.push(q,q+1,q+2,q,q+2,q+3);
    }
  }
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('color',new THREE.Float32BufferAttribute(c,3));g.setIndex(idx);g.computeVertexNormals();return g;
}
function shrubPrototype(type,low){
  const r=rand(777+type),parts=[];
  const cards=low?10:25;
  for(let j=0;j<cards;j++){
    const a=j*2.39996,radius=Math.sqrt(r())*.46,y=.22+r()*.65*(1-radius*.8),size=.25+r()*.44;
    const g=new THREE.PlaneGeometry(size,size*(.65+r()*.45));
    g.rotateX((r()-.5)*1.8);g.rotateY(a+r()*.5);g.translate(Math.cos(a)*radius,y,Math.sin(a)*radius);
    parts.push(g);
  }
  const g=mergeGeometries(parts,false);parts.forEach(p=>p.dispose());return g;
}
function batch(group,rows,geo,mat,radius,cells,cast=false){
  if(!rows.length){geo.dispose();return 0;}
  const bins=new Map(),size=24;
  for(const r of rows){
    const x=Math.floor(r[0]/size),z=Math.floor(r[2]/size),k=x+','+z;
    if(!bins.has(k))bins.set(k,{x,z,rows:[]});bins.get(k).rows.push(r);
  }
  let total=0;
  const obj=new THREE.Object3D(),color=new THREE.Color();
  for(const {x,z,rows:rs} of bins.values()){
    const m=new THREE.InstancedMesh(geo,mat,rs.length);
    for(const [i,r] of rs.entries()){
      obj.position.set(r[0],r[1],r[2]);obj.rotation.set(0,r[3],0);obj.scale.set(r[4],r[5],r[6]);
      obj.updateMatrix();m.setMatrixAt(i,obj.matrix);
      if(r[7]!==undefined)m.setColorAt(i,color.setHex(r[7]));
    }
    m.computeBoundingSphere();m.castShadow=cast;m.receiveShadow=true;group.add(m);
    const count=rs.length*(geo.index?.count||geo.attributes.position.count)/3;
    cells.push({mesh:m,x:x*size,z:z*size,size,radius,count});total+=count;
  }
  return total;
}
function polylineSamples(line,spacing){
  const d=[0];for(let i=1;i<line.length;i++)d.push(d.at(-1)+Math.hypot(line[i][0]-line[i-1][0],line[i][2]-line[i-1][2]));
  const len=d.at(-1),out=[];let j=1;
  for(let s=8;s<len-8;s+=spacing){
    while(j<d.length-1&&d[j]<s)j++;
    const a=line[j-1],b=line[j],L=d[j]-d[j-1];if(L<.01)continue;
    const t=(s-d[j-1])/L,dx=(b[0]-a[0])/L,dz=(b[2]-a[2])/L;
    out.push({x:a[0]+dx*L*t,z:a[2]+dz*L*t,nx:-dz,nz:dx,dx,dz});
  }return out;
}
function* buildRoadsideArt(root,manifest,profile,foliage,labelImage,labelAt=null){
  const group=new THREE.Group();group.name='R04k detailed Welsh roadside';const cells=[];
  const origin=manifest.origin,h=terrainSampler(manifest,root);
  const low=profile.quality==='low',radius=low?55:profile.quality==='high'?140:95;
  const stones=[[],[],[],[]],bush=[[],[],[]],grass=[[],[],[]],palette=[0x686963,0x85837b,0x949184,0x62696a,0x777a6c,0x92978b,0x7e8076,0x69644f];
  let stoneCount=0,hedgeCount=0;
  function* forSlice(mesh,wall){
    for(const {a,b,l} of readBarrierSlices(mesh)){
      yield;
      const r=rand(seed(origin.easting+a.x,a.z-origin.northing)),dx=(b.x-a.x)/l,dz=(b.z-a.z)/l,angle=Math.atan2(-dz,dx);
      const mid=t=>[a.x+(b.x-a.x)*t,a.bottom+(b.bottom-a.bottom)*t,a.z+(b.z-a.z)*t,a.top+(b.top-a.top)*t,a.width+(b.width-a.width)*t];
      if(wall){
        const courses=low?3:4;
        for(let c=0;c<courses;c++){
          let s=0;const base=c/courses;
          while(s<l-.005){
            const len=Math.min(l-s,.25+r()*.25);
            const [x,bottom,z,top,w]=mid((s+len*.5)/l),hh=(top-bottom)/courses;
            const v=Math.floor(r()*4);
            stones[v].push([x+(r()-.5)*.028,bottom+hh*(c+.51),z+(r()-.5)*.028,angle+(r()-.5)*.13,
              len*.985,hh*(.96+r()*.13),w*(1-.10*c)*(1.04+r()*.15),palette[Math.floor(r()*palette.length)]]);
            stoneCount++;s+=len;
          }
        }
        // Irregular upright coping slabs, characteristic of dry stone walls.
        for(let s=0;s<l-.01;){
          const len=Math.min(l-s,.19+r()*.20);
          const [x,,z,top,w]=mid((s+len*.5)/l),hh=.085+r()*.15;
          stones[Math.floor(r()*4)].push([x,top+hh*.31,z,angle+(r()-.5)*.25,len*.96,hh,w*(.48+r()*.25),palette[Math.floor(r()*palette.length)]]);
          s+=len;stoneCount++;
        }
      }else{
        // The baked hedge core stays as distant coverage; leafy overhang
        // and an irregular crest hide its box-like profile in the corridor.
        for(let j=0;j<4;j++){
          const [x,bot,z,top,w]=mid((j+.5)/4),v=Math.floor(r()*3);
          bush[v].push([x+(r()-.5)*.2,bot+.12,z+(r()-.5)*.2,r()*Math.PI*2,
            w*(.85+r()*.35),(top-bot)*(1.05+r()*.30),w*(.9+r()*.34),[0xc3cbb1,0xe5e6c3,0xb5c2a8][v]]);hedgeCount++;
        }
      }
    }
  };
  const wm=root.getObjectByName('RoadsideWalls'),hm=root.getObjectByName('RoadsideHedges');
  if(wm)yield* forSlice(wm,true);if(hm&&profile.layers.grass)yield* forSlice(hm,false);
  let total=0;
  const stoneMat=new THREE.MeshStandardMaterial({roughness:.96,flatShading:true,color:0xffffff});
  const shrubMat=new THREE.MeshStandardMaterial({map:foliage,alphaTest:.37,side:THREE.DoubleSide,roughness:.94});
  const grassMat=new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:.96});
  const net=manifest.road_network,styles=net?.styles||[],lines=net?.centreline_xyz||[];
  let ditchQuads=0,grassCount=0,shrubCount=0;
  const ditchBins=new Map(),ditchMat=new THREE.MeshStandardMaterial({vertexColors:true,roughness:1,side:THREE.DoubleSide});
  if(profile.layers.grass&&lines.length&&styles.length){
    const clear=indexSegments(lines,styles),building=boxes(root),label=labelAt||labelReader(labelImage,manifest.grid.extent_m);
    const code=manifest.context.class_ids,allowed=new Set([code.grass,code.heath,code.scrub,code.woods,code.wetland]);
    const route=manifest.route.xyz,corridor=new Map(),step=24;
    for(const p of route){const k=Math.floor(p[0]/step)+','+Math.floor(p[2]/step);if(!corridor.has(k))corridor.set(k,[]);corridor.get(k).push(p);}
    const near=(x,z)=>{
      const a=Math.floor(x/step),b=Math.floor(z/step);
      for(let i=a-2;i<=a+2;i++)for(let j=b-2;j<=b+2;j++)for(const p of corridor.get(i+','+j)||[])if((p[0]-x)**2+(p[2]-z)**2<32**2)return true;
      return false;
    };
    const safe=(x,z,margin)=>clear(x,z)>margin&&allowed.has(label(x,z))&&!building(x,z)&&Number.isFinite(h(x,z));
    // Short, low raised banks and damp-soil trough read as roadside drainage.
    // The actual terrain is not excavated and road surface stays untouched.
    const cross=[.42,.53,.68,.84,1.02,1.12],elev=[.015,.09,.018,.018,.14,.025];
    const colors=[0x66723e,0x586039,0x33372a,0x3a3d2b,0x616c3e,0x737a44];
    for(const [i,line] of lines.entries()){
      yield;
      const st=styles[i];if(!st||st.grade_hold||!['trunk','primary','secondary','tertiary','minor'].includes(st.road_class))continue;
      const samples=polylineSamples(line,1.2),w=st.width_m/2;
      for(const side of [-1,1]){
        let prev=null;
        let sampleIndex=0;
        for(const s of samples){
          if((sampleIndex++&31)===0)yield;
          const r=rand(seed(origin.easting+s.x,s.z-origin.northing)+side*891);
          const xx=s.x+s.nx*side*(w+.88),zz=s.z+s.nz*side*(w+.88);
          if(!near(xx,zz)){prev=null;continue;}
          const field=Math.sin((origin.easting+s.x)*.098)+Math.cos((s.z-origin.northing)*.067);
          const doDitch=field>-.13;
          let row=null;
          if(doDitch){
            row=cross.map((v,j)=>{
              const x=s.x+s.nx*side*(w+v),z=s.z+s.nz*side*(w+v);
              return [x,h(x,z)+elev[j]*(.76+.24*r()),z];
            });
            if(row.some(p=>!safe(p[0],p[2],.25)))row=null;
          }
          if(row&&prev&&Math.hypot(row[0][0]-prev[0][0],row[0][2]-prev[0][2])<1.8){
            const k=Math.floor(xx/24)+','+Math.floor(zz/24);
            if(!ditchBins.has(k))ditchBins.set(k,{x:Math.floor(xx/24)*24,z:Math.floor(zz/24)*24,p:[],c:[],idx:[]});
            const o=ditchBins.get(k),base=o.p.length/3;
            for(const a of [prev,row])for(const [j,p] of a.entries()){
              o.p.push(...p);const col=new THREE.Color(colors[j]).multiplyScalar(.88+r()*.22);o.c.push(col.r,col.g,col.b);
            }
            for(let j=0;j<cross.length-1;j++){const a=base+j,b=a+cross.length;o.idx.push(a,b,a+1,b,b+1,a+1);ditchQuads++;}
          }
          prev=row;
          for(let j=0;j<(low?2:4);j++){
            const lateral=w+.45+j*.55+r()*.45,along=(r()-.5)*1.2;
            const x=s.x+s.nx*side*lateral+s.dx*along,z=s.z+s.nz*side*lateral+s.dz*along;
            if(!safe(x,z,.34)||r()<.10)continue;
            const k=Math.floor(r()*3),scale=.28+r()*.5+(j>1?.1:0);
            grass[k].push([x,h(x,z),z,r()*Math.PI*2,scale*(.7+r()*.6),scale,scale]);grassCount++;
          }
          if(field>.05&&r()<.15){
            const x=s.x+s.nx*side*(w+2.15+r()*1.2),z=s.z+s.nz*side*(w+2.15+r()*1.2);
            if(safe(x,z,1.0)){
              const v=Math.floor(r()*3),sc=.85+r()*.9;
              bush[v].push([x,h(x,z),z,r()*Math.PI*2,sc,sc,sc,[0xc1cfad,0xd4d3a7,0xb6c6a2][v]]);shrubCount++;
            }
          }
        }
      }
    }
  }
  for(let i=0;i<4;i++){yield;total+=batch(group,stones[i],chippedStone(i),stoneMat,radius,cells,!low);}
  for(let i=0;i<3;i++){
    yield;
    total+=batch(group,bush[i],shrubPrototype(i,low),shrubMat,radius+18,cells,false);
    total+=batch(group,grass[i],grassPrototype(i,low?6:10),grassMat,radius,cells,false);
  }
  for(const o of ditchBins.values()){
    yield;
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(o.p,3));g.setAttribute('color',new THREE.Float32BufferAttribute(o.c,3));g.setIndex(o.idx);g.computeVertexNormals();
    const m=new THREE.Mesh(g,ditchMat);m.receiveShadow=true;group.add(m);const count=o.idx.length/3;total+=count;cells.push({mesh:m,x:o.x,z:o.z,size:24,radius,count});
  }
  function update(p,survey){
    let n=0;for(const c of cells){const dx=Math.max(c.x-p.x,0,p.x-c.x-c.size),dz=Math.max(c.z-p.z,0,p.z-c.z-c.size);c.mesh.visible=survey||dx*dx+dz*dz<(c.radius+(c.mesh.visible?8:0))**2;if(c.mesh.visible)n+=c.count;}return n;
  }
  return {group,triangles:total,counts:{stones:stoneCount,hedgeClusters:hedgeCount,grass:grassCount,shrubs:shrubCount,ditchQuads},update};
}

export function makeRoadsideArt(...args){const g=buildRoadsideArt(...args);while(true){const s=g.next();if(s.done)return s.value;}}
export async function makeRoadsideArtAsync(...args){
  const g=buildRoadsideArt(...args);let started=performance.now();
  while(true){
    const s=g.next();if(s.done)return s.value;
    if(performance.now()-started>5){await new Promise(r=>setTimeout(r,0));started=performance.now();}
  }
}
