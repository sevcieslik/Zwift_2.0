import unittest
import numpy as np
import shapely
from shapely.geometry import Point, LineString
from pyproj import CRS, Transformer
from world_builder.build import road_mesh, sample_surface, ROAD_CLEARANCE_M
from world_builder.road_network import mapped_roads, road_footprint, road_coverage
from world_builder.surface_art import network_uv
from world_builder.context import world_noise, terrain_modulation, ground_cover_instances, woodland_instances, CODE

class MappedRoadTests(unittest.TestCase):
    crs=CRS.from_epsg(27700)
    west=256000.
    north=355100.
    def options(self,*features):
        t=Transformer.from_crs(self.crs,4326,always_xy=True)
        roads=[]
        for i,(line,tags) in enumerate(features):
            p=np.array(line,dtype=float)
            lon,lat=t.transform(self.west+p[:,0],self.north-p[:,1])
            roads.append({"id":str(i),"coordinates":np.column_stack([lon,lat]).tolist(),
                          "properties":{"class":"primary",**tags}})
        return {"roads":roads,"tileSources":[]}
    def test_loop_does_not_create_asphalt_or_change_mesh(self):
        opts=self.options(([[10,20],[90,20]],{}),([[55,20],[55,80]],{"class":"service"}))
        lines,qa=mapped_roads(opts,self.crs,self.west,self.north,100)
        footprint=road_footprint(lines,4.6,100)
        loop=np.array([[15,28],[25,28],[25,40],[15,40],[15,28],[20,20],[90,20]],dtype=float)
        straight=np.array([[20,20],[90,20]],dtype=float)
        self.assertFalse(footprint.covers(Point(25,40)))
        self.assertTrue(footprint.covers(Point(55,60)))
        self.assertGreater(road_coverage(footprint,loop,loop)["candidate_off_surface_stations"],0)
        grid=np.zeros((51,51))
        a=road_mesh(loop,grid,2,4.6,lines);b=road_mesh(straight,grid,2,4.6,lines)
        for x,y in zip(a,b):np.testing.assert_array_equal(x,y)
        # One unioned footprint / no repeated overlapping triangle area at junction.
        p,_,idx=a
        v=p[idx.reshape(-1,3)]
        area=np.cross(v[:,1]-v[:,0],v[:,2]-v[:,0])[:,1]/2
        self.assertTrue((area>0).all())
        self.assertAlmostEqual(area.sum(),footprint.area,places=2)
        np.testing.assert_allclose(p[:,1],sample_surface(grid,p[:,0],p[:,2],2)+ROAD_CLEARANCE_M)
    def test_disconnected_no_implicit_connection_and_tunnel_omitted(self):
        opts=self.options(([[10,20],[25,20]],{}),([[60,20],[85,20]],{}),
                          ([[25,20],[60,20]],{"brunnel":"tunnel"}),
                          ([[40,40],[60,40]],{"brunnel":"bridge","layer":1}))
        lines,qa=mapped_roads(opts,self.crs,self.west,self.north,100)
        self.assertEqual(qa["line_count"],3)
        self.assertEqual(qa["grade_hold_feature_ids"],["3"])
        f=road_footprint(lines,4.6,100)
        self.assertFalse(f.covers(Point(40,20)))
        uv=network_uv(np.array([[15,20],[65,20]]),lines,4.6)
        self.assertTrue(np.isfinite(uv).all())
        with self.assertRaisesRegex(ValueError,"no GPX asphalt fallback"):
            mapped_roads(self.options(([[10,20],[85,20]],{"class":"path"})),self.crs,self.west,self.north,100)
    def test_duplicate_mapped_lines_and_domain_edge(self):
        opts=self.options(([[-20,20],[120,20]],{}),([[-20,20],[120,20]],{}))
        lines,qa=mapped_roads(opts,self.crs,self.west,self.north,100)
        self.assertAlmostEqual(qa["centreline_length_m"],100,places=3)
        f=road_footprint(lines,4.6,100)
        self.assertAlmostEqual(f.area,460,places=2)
        grid=np.zeros((52,52));p,_,idx=road_mesh(None,grid,100/51,4.6,lines)
        self.assertTrue((p[:,[0,2]]>=0).all())
        self.assertTrue((p[:,[0,2]]<=100).all())
    def test_vegetation_avoids_actual_roads_not_only_gpx(self):
        route=np.array([[10,50],[90,50]],dtype=float)
        footprint=road_footprint([np.array([[10,60],[90,60]])],4.6,100)
        labels=np.full((128,128),CODE["woods"],dtype=np.uint8)
        grid=np.zeros((51,51))
        grass=ground_cover_instances(labels,100,route,4.6,grid,2,sample_surface,[],road_footprint=footprint)
        trees=woodland_instances(labels,100,route,4.6,grid,2,sample_surface,[],road_footprint=footprint)
        self.assertGreater(len(grass),0);self.assertGreater(len(trees),0)
        for rows,margin in [(grass,1.15),(trees,3)]:
            points=np.asarray(rows)[:,[0,2]]
            self.assertFalse(shapely.intersects(footprint.buffer(margin-.001),shapely.points(points)).any())

class TerrainArtTests(unittest.TestCase):
    def test_continuous_nonperiodic_world_field(self):
        x=np.linspace(-250,250,101,dtype=np.float32)[None,:]
        z=np.linspace(-200,200,81,dtype=np.float32)[:,None]
        v=world_noise(x,z,23,391)
        np.testing.assert_array_equal(v[20:35,30:45],world_noise(x[:,30:45],z[20:35],23,391))
        self.assertGreater(float(np.std(v)),.12)
        self.assertLess(float(np.max(np.abs(world_noise(x+.01,z,23,391)-v))),.003)
        # Not simply a repeated 2D checker even over a 1km translation.
        self.assertLess(abs(float(np.corrcoef(v.ravel(),world_noise(x+1000,z,23,391).ravel())[0,1])),.5)
        fine,_=terrain_modulation(x,z,.75);coarse,_=terrain_modulation(x,z,8.)
        self.assertTrue(np.isfinite(fine).all());self.assertGreater(float(np.std(fine)),.02)
        self.assertGreater(float(np.mean(np.abs(fine-coarse))),0.001)

if __name__=="__main__":unittest.main()
