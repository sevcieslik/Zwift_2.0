"""Generate a tiny source-vertex chainage bridge; no terrain or scene regeneration.
Use legacy JS's exact retained vertices and the R04g projected GPX policy.
"""
import argparse
import hashlib
import json
import subprocess
import xml.etree.ElementTree as ET
from pathlib import Path

import numpy as np
from pyproj import Transformer
from world_builder.build import ROOT, read_route

def compress(a, tolerance=.08):
    keep={0,len(a)-1};stack=[(0,len(a)-1)]
    while stack:
        i,j=stack.pop()
        if j-i<=1:continue
        y=np.interp(a[i+1:j,0],a[[i,j],0],a[[i,j],1])
        err=np.abs(y-a[i+1:j,1]);k=int(np.argmax(err))
        if err[k]>tolerance:
            k+=i+1;keep.add(k);stack.extend([(i,k),(k,j)])
    return a[sorted(keep)]

def build_map(gpx):
    xml=gpx.read_bytes()
    js="""const fs=require('fs');const {buildRoute}=require('./lib/gpx');
const r=buildRoute(fs.readFileSync(process.argv[1],'utf8'),'route',{sourceStations:true});
console.log(JSON.stringify({total:r.total,stations:r.sourceStations}));"""
    legacy=json.loads(subprocess.check_output(['node','-e',js,str(gpx.resolve())],cwd=ROOT))
    root=ET.fromstring(xml);pts=root.findall('.//{*}trkpt') or root.findall('.//{*}rtept')
    ll=np.array([[float(p.attrib['lon']),float(p.attrib['lat'])] for p in pts])
    t=Transformer.from_crs(4326,27700,always_xy=True)
    xy=np.column_stack(t.transform(ll[:,0],ll[:,1]))
    keep=[0]
    for i in range(1,len(xy)):
        if np.linalg.norm(xy[i]-xy[keep[-1]])>=2:keep.append(i)
    checked,d=read_route(gpx,'EPSG:27700')
    np.testing.assert_allclose(checked,xy[keep],atol=1e-8)
    old=np.asarray(legacy['stations'],dtype=float)
    # Dropped raw points mapped to the retained sequence by source order, not
    # nearest spatial point (which ambiguously re-matches out-and-back roads).
    mapped=np.interp(old[:,0],keep,d)
    a=np.column_stack([old[:,1],mapped])
    if abs(a[-1,0]-legacy['total'])>.051 or abs(a[-1,1]-d[-1])>10:
        raise ValueError('Source endpoint discrepancy too large')
    a[0]=[0,0];a[-1]=[legacy['total'],d[-1]]
    if (np.diff(a[:,0])<=0).any() or (np.diff(a[:,1])<0).any():raise ValueError('Nonmonotone source chainage')
    b=compress(a)
    err=np.abs(np.interp(a[:,0],b[:,0],b[:,1])-a[:,1]).max()
    # Git on Windows may check out the same GPX with CRLF. Accept only the
    # byte-identical content and its newline-only variants.
    lf=xml.replace(b'\r\n',b'\n')
    equivalent=sorted({hashlib.sha256(v).hexdigest() for v in (lf,lf.replace(b'\n',b'\r\n'))})
    return dict(schema='svift.chainage/1',route=gpx.stem,gpx_sha256=hashlib.sha256(xml).hexdigest(),gpx_newline_sha256=equivalent,
                legacy_length_m=legacy['total'],pack_length_m=float(d[-1]),anchor_count=len(a),
                max_compression_error_m=float(err),anchors=np.round(b,4).tolist())

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--gpx',type=Path,default=ROOT/'routes/snowdonia-rally.gpx')
    p.add_argument('--out',type=Path,default=ROOT/'public/visual-lab/snowdonia-chainage.json')
    a=p.parse_args();m=build_map(a.gpx)
    a.out.write_text(json.dumps(m,separators=(',',':'))+'\n',encoding='utf-8')
    print({k:v for k,v in m.items() if k!='anchors'},'compressed anchors',len(m['anchors']))
