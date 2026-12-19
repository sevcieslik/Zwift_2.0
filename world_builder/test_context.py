import tempfile
import unittest
from pathlib import Path
from hashlib import sha256

import numpy as np
from pyproj import CRS, Transformer
from shapely.geometry import box, Polygon, MultiPolygon, LineString, Point, mapping
from shapely.ops import transform

from world_builder.build import route_section,sample_surface
from world_builder.context import (CODE, collect, paint_map, building_meshes,
                                   woodland_instances, build_context, category, paint_wood_types, source_wood_type, WOOD_TYPE)
from world_builder.osm_alignment import extract_bbox

CRS_BNG=CRS.from_epsg(27700)
WEST,NORTH,SPAN=256000.,355000.,100.
TO_LL=Transformer.from_crs(CRS_BNG,4326,always_xy=True)
def ll(x,z,y=None):
    return TO_LL.transform(WEST+np.asarray(x),NORTH-np.asarray(z))
def feature(g,layer,tags,id="f",tilebounds=None):
    return {"id":id,"layer":layer,"properties":tags,
            "geometry":mapping(transform(ll,g)),
            "tileBounds":tilebounds if tilebounds else [-5,52,-3,54]}
def options(*features):
    return {"tileSources":[],"context":list(features)}
def pixel(labels,x,z):
    return labels[int(z*labels.shape[0]/SPAN),int(x*labels.shape[1]/SPAN)]

class ContextTests(unittest.TestCase):
    def test_polygon_hole_and_water_priority(self):
        wood=Polygon([(0,0),(100,0),(100,100),(0,100)],holes=[[(30,30),(60,30),(60,60),(30,60)]])
        data=options(feature(wood,"landcover",{"class":"wood"}),
                     feature(box(35,35,55,55),"water",{"class":"lake"}))
        merged,b,s=collect(data,CRS_BNG,WEST,NORTH,SPAN)
        labels=paint_map(merged,SPAN,100)
        self.assertEqual(pixel(labels,20,20),CODE["woods"])
        self.assertEqual(pixel(labels,32,32),CODE["unknown"])
        self.assertEqual(pixel(labels,45,45),CODE["water"])
        self.assertEqual(len(b),0)

    def test_tile_ownership_clip(self):
        # Wider geographic feature clipped to half a tile at a known meridian.
        lon,lat=ll(50,50); tile=[-5,52,lon,54]
        data=options(feature(box(1,1,99,99),"landcover",{"class":"grass"},tilebounds=tile))
        merged,_,_=collect(data,CRS_BNG,WEST,NORTH,SPAN)
        labels=paint_map(merged,SPAN,100)
        self.assertEqual(pixel(labels,20,50),CODE["grass"])
        self.assertEqual(pixel(labels,80,50),CODE["unknown"])

    def test_underground_waterway_excluded(self):
        data=options(feature(LineString([(10,10),(90,90)]),"waterway",{"brunnel":"tunnel","class":"stream"}))
        merged,_,stats=collect(data,CRS_BNG,WEST,NORTH,SPAN)
        self.assertFalse(merged)
        self.assertEqual(stats["ignored_features"],1)

    def test_woodland_placement_and_determinism(self):
        labels=np.full((100,100),CODE["woods"],dtype=np.uint8)
        labels[25:75,25:75]=CODE["water"]
        route=np.array([[0.,50.],[100.,50.]])
        grid=np.zeros((101,101))
        a=woodland_instances(labels,100,route,4.6,grid,1,sample_surface,[])
        b=woodland_instances(labels,100,route,4.6,grid,1,sample_surface,[])
        self.assertEqual(a,b);self.assertGreater(len(a),0)
        for x,y,z,h,_,_ in a:
            self.assertEqual(pixel(labels,x,z),CODE["woods"])
            self.assertGreater(abs(z-50),5.29)
            self.assertEqual(y,0);self.assertGreater(h,0)

    def test_woodland_corridor_density_and_exclusions(self):
        span=600.;labels=np.full((600,600),CODE["woods"],dtype=np.uint8)
        labels[450:470,100:200]=CODE["water"]
        footprint=box(200,310,230,335)
        route=np.array([[0.,300.],[600.,300.]])
        args=(labels,span,route,4.6,np.zeros((61,61)),10.,sample_surface,[(footprint,8)])
        rows=woodland_instances(*args,max_trees=50000)
        near=mid=far=0
        for x,y,z,h,_,_ in rows:
            self.assertEqual(labels[int(z),int(x)],CODE["woods"])
            self.assertFalse(footprint.buffer(1.99).covers(Point(x,z)))
            d=abs(z-300)
            self.assertGreater(d,5.29)
            self.assertGreaterEqual(h,11)
            self.assertLessEqual(h,20)
            if d<70:near+=1
            elif d<180:mid+=1
            else:far+=1
        self.assertGreater(far,0)
        self.assertGreater(near/(70-5.3),mid/110)
        self.assertGreater(mid/110,far/120)
        capped=woodland_instances(*args,max_trees=100)
        self.assertEqual(capped,rows[:100])
        self.assertEqual(woodland_instances(np.full_like(labels,CODE["grass"]),*args[1:]),[])

    def test_explicit_wood_types_and_unknown_fallback(self):
        data=options(feature(box(0,0,100,100),"landcover",{"class":"wood","subclass":"forest"}),
                     feature(box(0,0,45,100),"landcover",{"class":"wood","leaf_type":"needleleaved"}),
                     feature(box(35,0,75,100),"landcover",{"class":"wood","leaf_type":"broadleaved"}),
                     feature(box(0,0,5,100),"water",{"class":"lake"}))
        merged,_,stats=collect(data,CRS_BNG,WEST,NORTH,SPAN)
        labels=paint_map(merged,SPAN,100)
        types=paint_wood_types(merged,labels,SPAN)
        self.assertEqual(source_wood_type({"subclass":"forest"}),"unknown")
        self.assertEqual(pixel(types,15,50),WOOD_TYPE["needleleaf"])
        self.assertEqual(pixel(types,40,50),WOOD_TYPE["mixed"])
        self.assertEqual(pixel(types,60,50),WOOD_TYPE["broadleaf"])
        self.assertEqual(pixel(types,85,50),WOOD_TYPE["unknown"])
        self.assertEqual(pixel(types,2,50),0)
        route=np.array([[0.,50.],[100.,50.]])
        args=(labels,SPAN,route,4.6,np.zeros((101,101)),1.,sample_surface,[])
        a=woodland_instances(*args,wood_types=types)
        b=woodland_instances(*args)
        self.assertEqual([r[:5] for r in a],[r[:5] for r in b])
        self.assertEqual(a,woodland_instances(*args,wood_types=types))
        conifers=0;leaves=0
        for x,y,z,h,r,variant in a:
            t=pixel(types,x,z)
            if t==WOOD_TYPE["needleleaf"]:self.assertGreaterEqual(variant,3);conifers+=1
            if t==WOOD_TYPE["broadleaf"]:self.assertLess(variant,3);leaves+=1
        self.assertGreater(conifers,0);self.assertGreater(leaves,0)
        self.assertTrue(any(r[5]>=3 for r in b));self.assertTrue(any(r[5]<3 for r in b))

    def test_building_extrusion_and_roof_hole(self):
        poly=Polygon([(10,10),(40,10),(40,40),(10,40)],holes=[[(20,20),(30,20),(30,30),(20,30)]])
        meshes,count=building_meshes([(poly,5)],np.zeros((101,101)),1,sample_surface)
        self.assertEqual(count,1)
        mesh=dict((name,(p,uv,idx)) for name,(p,uv,idx),_ in meshes)
        p,_,idx=mesh["BuildingsRoofs"]
        v=p[idx.reshape(-1,3)]
        normals=np.cross(v[:,1]-v[:,0],v[:,2]-v[:,0])
        self.assertTrue(np.all(normals[:,1]>0))
        self.assertAlmostEqual(float(normals[:,1].sum()/2),poly.area)
        np.testing.assert_allclose(p[:,1],5)
        self.assertGreater(len(mesh["BuildingsWalls"][2]),0)

    def test_material_build_has_fingerprints_and_no_fake_data(self):
        data=options(feature(box(1,1,99,99),"landcover",{"class":"wood"}),
                     feature(box(60,60,90,90),"water",{"class":"lake"}))
        route=np.array([[0.,50.],[100.,50.]])
        with tempfile.TemporaryDirectory() as temp:
            out=Path(temp)
            c,_=build_context(CRS_BNG,WEST,NORTH,SPAN,route,4.6,np.zeros((101,101)),1,out,
                              sample_surface,options=data,size=128)
            self.assertEqual(sum(c["class_pixels"].values()),128**2)
            self.assertGreater(c["tree_proxies"],0)
            self.assertGreater(c["class_pixels"]["water"],0)
            for n,h in c["texture_sha256"].items():
                self.assertEqual(sha256((out/n).read_bytes()).hexdigest(),h)

    def test_real_repo_context_coverage(self):
        routefile=Path(__file__).resolve().parents[1]/"routes/snowdonia-rally.gpx"
        if not routefile.exists():self.skipTest("Full repo GPX not installed")
        route,_,_=route_section(routefile,CRS_BNG,0,1000)
        span=max(1008.,float(np.ptp(route,axis=0).max())+700)
        c=(route.min(axis=0)+route.max(axis=0))/2;west,north=c[0]-span/2,c[1]+span/2
        data=extract_bbox(CRS_BNG,[west,north-span,west+span,north],True)
        merged,buildings,_=collect(data,CRS_BNG,west,north,span)
        labels=paint_map(merged,span,512)
        self.assertGreater(np.mean(labels!=0),0.8)
        self.assertGreater(np.sum(labels==CODE["woods"]),0)
        self.assertGreater(np.sum(labels==CODE["water"]),0)
        self.assertGreater(len(buildings),0)
if __name__=="__main__":
    unittest.main()
