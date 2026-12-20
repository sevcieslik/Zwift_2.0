// Offline end-to-end API and multiplayer protocol smoke; never contacts map providers.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
const port=31983,base='http://127.0.0.1:'+port;
const child=spawn(process.execPath,['server.js'],{env:{...process.env,OSM_SNAP:'0',PREWARM:'0',TILE_MOCK:'0',PORT:String(port)},stdio:['ignore','pipe','pipe']});
let log='';child.stdout.on('data',s=>log+=s);child.stderr.on('data',s=>log+=s);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let ws;
try{
 let up=false;for(let i=0;i<80;i++){if(child.exitCode!==null)break;try{const r=await fetch(base+'/healthz');if(r.ok){up=true;break;}}catch{}await sleep(100);}
 assert.ok(up,log);
 const get=async p=>{const r=await fetch(base+p);assert.ok(r.ok);return r.json();};
 const list=await get('/api/routes'),route=await get('/api/routes/cwm-derw');
 assert.ok(list.some(r=>r.id===route.id&&r.synthetic));assert.ok(route.synthetic&&route.loop);assert.equal(route.total,20000);
 assert.equal(route.segments[0].name,'Bwlch Derw');assert.deepEqual(await get('/api/routes/cwm-derw/buildings'),[]);
 assert.ok(list.some(r=>!r.synthetic));
 // Engine.IO / Socket.IO protocol: genuine room join, rider state and server-driven bots.
 await new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>reject(Error('multiplayer timeout: '+log)),6000);
  ws=new WebSocket('ws://127.0.0.1:'+port+'/socket.io/?EIO=4&transport=websocket');
  ws.onerror=reject;let joined=false;
  ws.onmessage=event=>{try{
   const s=String(event.data);
   if(s.startsWith('0'))ws.send('40');
   else if(s==='2')ws.send('3');
   else if(s.startsWith('40'))ws.send('421'+JSON.stringify(['room:join',{room:'d01-smoke',routeId:'cwm-derw',profile:{name:'QA',weight:75,height:178}}]));
   else if(s.startsWith('431')){
    const [res]=JSON.parse(s.slice(3));assert.ok(res.ok);assert.equal(res.room.routeId,'cwm-derw');joined=true;
    ws.send('42'+JSON.stringify(['rider:update',{dist:25,lap:1,speed:8,power:190,cadence:85}]));
    ws.send('42'+JSON.stringify(['bot:add',{count:2,wkg:2.5,mode:'steady'}]));
   }else if(joined&&s.startsWith('42')){
    const [name,msg]=JSON.parse(s.slice(2));if(name==='room:state'&&msg.riders.length>=3){
      const me=msg.riders.find(r=>r.name==='QA');assert.equal(me.dist,25);assert.equal(me.lap,1);assert.equal(me.power,190);assert.ok(msg.riders.filter(r=>r.bot).length>=2);
      clearTimeout(timer);resolve();
    }
   }
  }catch(e){clearTimeout(timer);reject(e);}};
 });
 console.log('PASS — designed route menu/API, no map buildings, existing route list, Socket.IO room join, lap/state and two server bots');
}finally{ws?.close();child.kill();}
