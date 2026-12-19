import tempfile
import unittest
from pathlib import Path
import numpy as np
from PIL import Image
from shapely.geometry import box, Polygon
from world_builder.build import sample_surface
from world_builder.context import building_meshes, periodic_noise
from world_builder.surface_art import corridor_uv, road_maps, architecture_maps, roadside_maps, ART_FILES

class SurfaceArtTests(unittest.TestCase):
    def test_corridor_uv_is_across_and_along_route(self):
        route=np.array([[0.,0.],[0.,0.],[20.,0.],[20.,20.]])
        pts=np.array([[2.,-2.],[2.,2.],[8.,0.],[20.,12.],[22.,12.],[18.,12.]])
        uv=corridor_uv(pts,route,4.,24.)
        np.testing.assert_allclose(uv[:,0],[0,1,.5,.5,0,1])
        np.testing.assert_allclose(uv[:,1],[2/24,2/24,8/24,32/24,32/24,32/24])
        self.assertTrue(np.isfinite(uv).all())
        np.testing.assert_array_equal(pts,np.array([[2.,-2.],[2.,2.],[8.,0.],[20.,12.],[22.,12.],[18.,12.]]))
    def test_near_facade_details_are_bounded(self):
        # Actual wall geometry must be retained; openings only at exterior faces.
        poly=Polygon([(10,10),(26,10),(26,24),(10,24)],holes=[[(16,16),(20,16),(20,20),(16,20)]])
        footprints=[(poly,5.),(box(300,300,310,310),5.)]
        grid=np.zeros((401,401))
        bare,_=building_meshes(footprints,grid,1.,sample_surface)
        art,n=building_meshes(footprints,grid,1.,sample_surface,np.array([[1.,5.],[50.,5.]]))
        self.assertEqual(n,2)
        np.testing.assert_allclose(next(m[1][0] for m in bare if m[0]=="BuildingsRoofs"),
                                   next(m[1][0] for m in art if m[0]=="BuildingsRoofs"))
        p,uv,idx=next(m[1] for m in art if m[0]=="BuildingsOpenings")
        self.assertGreater(len(p),0)
        self.assertLessEqual(p[:,1].max(),5.)
        self.assertTrue(np.all(p[:,1]>=0))
        self.assertTrue(np.all((uv>=0)&(uv<=1)))
        self.assertTrue(np.all(p[:,0]<=26.03))
        self.assertTrue(np.all(p[:,2]<=24.03))
        for x,y,z in p:
            # Every panel vertex outside original exterior but within 26mm of it.
            self.assertAlmostEqual(poly.exterior.distance(__import__('shapely').Point(x,z)),.025,places=5)
        self.assertEqual(len(idx)%6,0)
    def test_art_maps_and_feathered_verge(self):
        with tempfile.TemporaryDirectory() as temp:
            out=Path(temp)
            road_maps(out,periodic_noise,256)
            architecture_maps(out,periodic_noise,256)
            roadside_maps(out,periodic_noise,256)
            for f in ART_FILES:
                with Image.open(out/f) as im:
                    self.assertGreater(im.width,0)
            with Image.open(out/"verge-corridor.png") as im:
                alpha=np.array(im)[...,3]
                self.assertLess(alpha[:,0].mean(),25)
                self.assertLess(alpha[:,-1].mean(),25)
                self.assertEqual(alpha[:,alpha.shape[1]//2].min(),255)
            with Image.open(out/"road-corridor-color.png") as im:
                p=np.array(im,dtype=float)
                self.assertLess(np.abs(p[0]-p[-1]).mean(),18)
if __name__=="__main__":unittest.main()
