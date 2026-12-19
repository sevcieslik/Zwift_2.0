// Explicit repair of exact missing near tiles recorded by route_pack --plan-only.
// Reuse existing OpenFreeMap downloader; never overwrite present baked data.
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import {VectorTile} from '@mapbox/vector-tile';
import {PbfReader} from 'pbf';
const require=createRequire(import.meta.url),{getTile}=require('../lib/vectortiles.js');
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const index=JSON.parse(await fs.readFile(process.argv[2]||path.join(root,'public/visual-lab/full-route/index.json'),'utf8'));
if(index.schema!=='svift.route-pack/0.1'||!Array.isArray(index.missing_near_tiles))throw Error('Run route_pack --plan-only first');
const refs=[...new Set(index.missing_near_tiles)];
let failed=0;
for(const ref of refs){
  const match=/^data\/vt\/14\/(\d+)\/(\d+)\.pbf$/.exec(ref);
  if(!match||Number(match[1])>=16384||Number(match[2])>=16384)throw Error('Invalid map tile ref: '+ref);
  const dest=path.join(root,ref);
  try{await fs.access(dest);continue;}catch{}
  try{
    const buf=await getTile(14,Number(match[1]),Number(match[2]),{noBaked:true});
    if(buf.length)new VectorTile(new PbfReader(buf)); // reject corrupt nonempty tile
    await fs.mkdir(path.dirname(dest),{recursive:true});
    const temp=dest+'.tmp';await fs.writeFile(temp,buf);
    try{await fs.link(temp,dest);}catch(e){if(e.code!=='EEXIST')throw e;}finally{await fs.unlink(temp).catch(()=>{});}
    console.log(ref+' '+buf.length+' bytes'+(buf.length?'':' (provider empty tile)'));
  }catch(e){failed++;console.error(ref+': '+e.message);}
}
console.log('Missing tile repair attempts '+refs.length+'; failed '+failed+'. Rerun route_pack --plan-only.');
if(failed)process.exitCode=2;
