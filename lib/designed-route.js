'use strict';
// SVIFT Cwm Derw: original designed circuit, not a GPS or surveyed place.
// All distances, heights and bends are authored. No DTM, OSM or external data.
const ID='cwm-derw',TOTAL=20000,STEP=5;
const PLAN=[
  [-2900,1300],[-2220,1450],[-1320,1300],[-480,940],[160,610],[650,40],
  [1020,-650],[1250,-1470],[1720,-2080],[2430,-2230],[3200,-2040],
  [3680,-1430],[3800,-640],[3500,190],[3050,810],[2300,1510],[1350,1900],
  [330,2260],[-800,2470],[-1940,2350],[-2740,2030],[-3170,1690]
];
const PROFILE=[
  [0,78],[1200,82],[2500,100],[3600,119],[4800,155],[6000,223],
  [7300,315],[8200,365],[8750,391],[9300,395],[10200,382],[11400,312],
  [12600,223],[13800,154],[15000,100],[16300,78],[17200,73],
  [18100,83],[19100,78],[20000,78]
];
const blend=(a,b,t)=>a+(b-a)*t;
function catmull(a,b,c,d,t){const t2=t*t,t3=t2*t;return .5*((2*b)+(-a+c)*t+(2*a-5*b+4*c-d)*t2+(-a+3*b-3*c+d)*t3);}
const N=PLAN.length;
const samplePlan=(i,t)=>[0,1].map(k=>catmull(PLAN[(i+N-1)%N][k],PLAN[i%N][k],PLAN[(i+1)%N][k],PLAN[(i+2)%N][k],t));
const widths=PROFILE.slice(1).map((p,i)=>p[0]-PROFILE[i][0]);
const slopes=PROFILE.slice(1).map((p,i)=>(p[1]-PROFILE[i][1])/widths[i]);
const deriv=PROFILE.map((_,i)=>{
  if(i===0||i===PROFILE.length-1)return 0;
  const a=slopes[i-1],b=slopes[i];if(a*b<=0)return 0;
  const w1=2*widths[i]+widths[i-1],w2=widths[i]+2*widths[i-1];
  return (w1+w2)/(w1/a+w2/b);
});
function height(d){
  d=((d%TOTAL)+TOTAL)%TOTAL;
  let i=0;while(i<PROFILE.length-2&&PROFILE[i+1][0]<d)i++;
  const a=PROFILE[i],b=PROFILE[i+1],h=b[0]-a[0],t=(d-a[0])/h,t2=t*t,t3=t2*t;
  return {ele:(2*t3-3*t2+1)*a[1]+(t3-2*t2+t)*h*deriv[i]+(-2*t3+3*t2)*b[1]+(t3-t2)*h*deriv[i+1],
    grade:((6*t2-6*t)*a[1]+(3*t2-4*t+1)*h*deriv[i]+(-6*t2+6*t)*b[1]+(3*t2-2*t)*h*deriv[i+1])/h};
}
function makeRoute(){
  // Arc-length lookup at sub-metre precision then scale the authored plan to 20 km.
  const dense=[],dist=[];let len=0;
  for(let i=0;i<N;i++)for(let j=0;j<1000;j++){const p=samplePlan(i,j/1000);if(dense.length)len+=Math.hypot(p[0]-dense.at(-1)[0],p[1]-dense.at(-1)[1]);dense.push(p);dist.push(len);}
  len+=Math.hypot(dense[0][0]-dense.at(-1)[0],dense[0][1]-dense.at(-1)[1]);dense.push(dense[0]);dist.push(len);
  const sc=TOTAL/len,origin=dense[0],r={id:ID,name:'Cwm Derw — Mountain Circuit (fikcyjna)',synthetic:true,designVersion:'D02',loop:true,total:TOTAL,step:STEP,origin:{lat:0,lon:0},x:[],y:[],ele:[],dist:[],grade:[],hw:[]};
  let j=0,ascent=0;
  for(let d=0;d<=TOTAL;d+=STEP){
    const s=d/sc;while(j<dist.length-2&&dist[j+1]<s)j++;
    const q=(s-dist[j])/(dist[j+1]-dist[j]),a=dense[j],b=dense[j+1],p=height(d);
    r.x.push((blend(a[0],b[0],q)-origin[0])*sc);r.y.push(-(blend(a[1],b[1],q)-origin[1])*sc);
    r.dist.push(d);r.ele.push(p.ele);r.grade.push(p.grade);r.hw.push(3.05);
    if(r.ele.length>1)ascent+=Math.max(0,p.ele-r.ele.at(-2));
  }
  r.x[r.x.length-1]=r.x[0];r.y[r.y.length-1]=r.y[0];r.ele[r.ele.length-1]=r.ele[0];r.grade[r.grade.length-1]=r.grade[0];
  r.ascent=Math.round(ascent);r.minEle=Math.min(...r.ele);r.maxEle=Math.max(...r.ele);
  r.design={climb:{name:'Bwlch Derw',start:3600,end:9300},zones:[
    {start:0,end:2200,name:'Lower valley',biome:'meadow'},
    {start:2200,end:4800,name:'Oakwood',biome:'forest'},
    {start:4800,end:9300,name:'Bwlch Derw',biome:'upland'},
    {start:9300,end:11500,name:'High moor',biome:'upland'},
    {start:11500,end:14500,name:'Pine descent',biome:'forest'},
    {start:14500,end:20000,name:'Lake valley',biome:'meadow'}]};
  // Timed segments are part of the authored course, not detected from GPS noise.
  r.segments=[{id:'kom1',type:'kom',name:'Bwlch Derw',start:3600,end:9300,len:5700,gain:276,avg:4.8},
    {id:'spr1',type:'sprint',name:'Cwm Derw Sprint',start:19150,end:19500,len:350,gain:0,avg:0}];
  return r;
}
module.exports={ID,makeRoute,height};
