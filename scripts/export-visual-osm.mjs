// Read only the already-baked OpenMapTiles data. No network, writes, or game
// route mutation. Node's existing tile dependencies are reused by World Builder.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { VectorTile } from '@mapbox/vector-tile';
import { PbfReader } from 'pbf';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const z=14, n=2**z;
const tileX=lon=>Math.floor((lon+180)/360*n);
const tileY=lat=>Math.floor((1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)/2*n);
const lat=y=>Math.atan(Math.sinh(Math.PI*(1-2*y/n)))*180/Math.PI;
const supported=new Set(['motorway','trunk','primary','secondary','tertiary','minor',
  'unclassified','residential','living_street','service','road','track','path','cycleway','bridleway',
  'motorway_link','trunk_link','primary_link','secondary_link','tertiary_link']);
function main(){
  const {bbox,includeContext=false,allowMissing=false}=JSON.parse(fs.readFileSync(0,'utf8'));
  if(!Array.isArray(bbox)||bbox.length!==4||!bbox.every(Number.isFinite))
    throw Error('Expected WGS84 bbox [west,south,east,north]');
  const [w,s,e,no]=bbox;
  if(w>=e||s>=no||w < -180||e>=180||s < -85||no>85)
    throw Error('Unsupported or invalid bbox');
  const x0=tileX(w),x1=tileX(e),y0=tileY(no),y1=tileY(s);
  if((x1-x0+1)*(y1-y0+1)>100)throw Error('Pilot adapter limit: 100 tiles');
  const sources=[],roads=[],context=[],missingTiles=[];
  for(let x=x0;x<=x1;x++)for(let y=y0;y<=y1;y++){
    const ref='data/vt/'+z+'/'+x+'/'+y+'.pbf';
    let bytes;
    try{bytes=fs.readFileSync(path.join(root,ref));}
    catch(e){if(allowMissing && e.code==="ENOENT"){missingTiles.push(ref);continue;}throw e;}
    sources.push({ref,sha256:createHash('sha256').update(bytes).digest('hex')});
    if(!bytes.length)continue;
    const t=new VectorTile(new PbfReader(bytes));
    const tileBounds=[x/n*360-180,lat(y+1),(x+1)/n*360-180,lat(y)];
    if(includeContext){
      // The vector tile helper groups polygon rings into proper GeoJSON
      // Polygon/MultiPolygon structures; keep holes and tile ownership.
      for(const kind of ['landcover','landuse','water','waterway','building']){
        const l=t.layers[kind];
        if(!l)continue;
        for(let i=0;i<l.length;i++){
          const f=l.feature(i);
          if((kind==='waterway'&&f.type!==2)||(kind!=='waterway'&&f.type!==3))continue;
          const g=f.toGeoJSON(x,y,z);
          context.push({id:ref+':'+kind+':'+i,layer:kind,properties:g.properties,
            geometry:g.geometry,tileBounds});
        }
      }
    }
    const layer=t.layers.transportation;
    if(!layer)continue;
    for(let i=0;i<layer.length;i++){
      const f=layer.feature(i),p=f.properties;
      if(f.type!==2||!supported.has(p.class))continue;
      // Retain tags relevant to matching and grade; do not invent absent tags.
      let j=0;
      for(const line of f.loadGeometry()){
        const coordinates=line.map(v=>[(x+v.x/layer.extent)/n*360-180,lat(y+v.y/layer.extent)]);
        if(coordinates.length>=2)roads.push({id:ref+':'+i+':'+j,properties:p,coordinates,tileBounds});
        j++;
      }
    }
  }
  process.stdout.write(JSON.stringify({schema:'svift.osm-road-candidates/0.1',tileSources:sources,missingTiles,roads,...(includeContext?{context}: {})}));
}
try{main()}catch(e){console.error('OSM export failed:',e.message);process.exitCode=1;}
