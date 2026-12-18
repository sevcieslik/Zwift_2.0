import unittest
import numpy as np
from shapely.geometry import box,Polygon,LineString
import shapely
from world_builder.viewshed import make_ring
from world_builder.build import terrain_mesh,sample_surface
from world_builder.water import lake_planes
from world_builder.context import ground_cover_instances,CODE,building_meshes

class ViewshedTests(unittest.TestCase):
    def test_ring_shared_edges_and_area(self):
        # Fine boundary varies at intermediate points, coarse sample disagrees.
        inner=np.arange(81,dtype=np.float32).reshape((9,9))*.13
        step=3.054537990822104
        outer=np.full((7,7),50.)
        m,g,f,offset=make_ring(inner,step,1,0,outer)
        p,_,idx=m;fine=terrain_mesh(inner,step)[0].reshape(9,9,3)
        edge=np.concatenate([fine[0],fine[-1],fine[:,0],fine[:,-1]])
        coords={tuple(row) for row in p}
        self.assertTrue(all(tuple(row) in coords for row in edge))
        faces=p[idx.reshape(-1,3)];cross=np.cross(faces[:,1]-faces[:,0],faces[:,2]-faces[:,0])
        self.assertTrue(np.all(cross[:,1]>0))
        self.assertAlmostEqual(float(cross[:,1].sum()/2),((6*4)**2-8**2)*step**2,delta=.01)
        self.assertEqual(f,4);self.assertEqual(offset,-8)
        # Shared segments occur exactly once in ring (no coarse T-junction edge).
        count={}
        for a,b,c in idx.reshape(-1,3):
            for i,j in [(a,b),(b,c),(c,a)]:
                key=tuple(sorted((tuple(p[i]),tuple(p[j]))));count[key]=count.get(key,0)+1
        for side in [fine[0],fine[-1],fine[:,0],fine[:,-1]]:
            for a,b in zip(side[:-1],side[1:]):self.assertEqual(count.get(tuple(sorted((tuple(a),tuple(b))))),1)
    def test_ring_fails_missing_outer_but_not_unused_inner(self):
        inner=np.zeros((9,9));outer=np.zeros((7,7));outer[3,3]=np.nan
        make_ring(inner,1,1,0,outer)
        outer[0,0]=np.nan
        with self.assertRaisesRegex(ValueError,"coverage incomplete"):make_ring(inner,1,1,0,outer)
    def test_lake_candidate_hole_and_road(self):
        lake=Polygon([(10,10),(90,10),(90,90),(10,90)],holes=[[(30,30),(40,30),(40,40),(30,40)]])
        grid=np.full((101,101),10.);route=np.array([[0,50],[100,50]])
        meshes,qa=lake_planes(lake,grid,1,route,4.6)
        self.assertEqual(qa[0]["status"],"CANDIDATE")
        p,_,idx=meshes[0][1]
        self.assertTrue(np.allclose(p[:,1],10.1))
        tri=shapely.polygons(p[idx.reshape(-1,3)][:,:,[0,2]])
        self.assertAlmostEqual(float(shapely.area(tri).sum()),lake.difference(LineString(route).buffer(3.3)).area,delta=.01)
        self.assertApproxUpward(p,idx)
    def assertApproxUpward(self,p,idx):
        a,b,c=p[idx.reshape(-1,3)].transpose(1,0,2)
        self.assertTrue(np.all(np.cross(b-a,c-a)[:,1]>0))
    def test_water_sloping_or_synthetic_hold(self):
        route=np.array([[0,50],[100,50]])
        for grid,synthetic in [(np.indices((101,101))[0].astype(float),False),(np.zeros((101,101)),True)]:
            m,r=lake_planes(box(5,5,95,95),grid,1,route,4.6,synthetic)
            self.assertFalse(m);self.assertEqual(r[0]["status"],"HOLD")
    def test_pitched_footprint_preserves_plan_and_adds_ridge(self):
        meshes,n=building_meshes([(box(10,10,30,20),5)],np.zeros((101,101)),1,sample_surface)
        self.assertEqual(n,1)
        p,uv,idx=next(m[1] for m in meshes if m[0]=="BuildingsRoofs")
        self.assertGreater(p[:,1].max(),5)
        self.assertAlmostEqual(float(shapely.area(shapely.polygons(p[idx.reshape(-1,3)][:,:,[0,2]])).sum()),200)
        self.assertApproxUpward(p,idx)
    def test_grass_avoids_road_and_water_deterministic(self):
        labels=np.full((100,100),CODE["grass"],np.uint8);labels[:40,:]=CODE["water"]
        route=np.array([[1.,50.],[99.,50.]])
        args=(labels,100.,route,4.6,np.zeros((101,101)),1.,sample_surface,[])
        a=ground_cover_instances(*args,limit=200)
        self.assertEqual(a,ground_cover_instances(*args,limit=200))
        self.assertGreater(len(a),0);self.assertLessEqual(len(a),200)
        for x,y,z,h,rot,v in a:
            self.assertGreaterEqual(z,40);self.assertGreater(abs(z-50),3.44);self.assertEqual(y,0)
if __name__=='__main__':unittest.main()
