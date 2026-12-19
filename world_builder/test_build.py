import argparse
import json
import struct
import tempfile
import unittest
from pathlib import Path

import numpy as np
import rasterio
from rasterio.transform import from_origin
from pyproj import Transformer
from world_builder.build import build, sample_surface, terrain_mesh, road_mesh, read_grid, smooth_route, ROAD_CLEARANCE_M


class BuilderTests(unittest.TestCase):
    def test_triangle_interpolation(self):
        h=np.array([[0.,0.],[0.,4.]])
        self.assertAlmostEqual(float(sample_surface(h,0.25,0.25,1)),0)
        self.assertAlmostEqual(float(sample_surface(h,0.75,0.75,1)),2)

    def test_upward_winding(self):
        h=np.zeros((3,3))
        for p, _, idx in [terrain_mesh(h,1),road_mesh(np.array([[1.,0.5],[1.,1.5]]),h,1,0.5)]:
            v=p[np.asarray(idx).reshape(-1,3)]
            n=np.cross(v[:,1]-v[:,0],v[:,2]-v[:,0])
            self.assertTrue((n[:,1]>0).all())

    def test_road_conforms_to_tin_between_vertices(self):
        # Alternate peaks and troughs force the road to cross TIN edges.
        h=np.array([[0,5,0,5],[5,0,5,0],[0,5,0,5],[5,0,5,0]],dtype=float)
        p, _, idx=road_mesh(np.array([[0.25,0.25],[1.5,2.5],[2.75,0.75]]),h,1,0.4)
        v=p.astype(np.float32)[idx.reshape(-1,3)].astype(float)
        n=np.cross(v[:,1]-v[:,0],v[:,2]-v[:,0])
        self.assertTrue((n[:,1]>0).all())
        for weights in ([1/3,1/3,1/3],[0.1,0.3,0.6],[0.4,0.6,0]):
            points=np.einsum('ijk,j->ik',v,weights)
            delta=points[:,1]-sample_surface(h,points[:,0],points[:,2],1)
            np.testing.assert_allclose(delta,ROAD_CLEARANCE_M,atol=2e-5)

    def test_route_smoothing_bounded(self):
        route=np.array([[0.,0.],[0.5,3],[4,0],[6,0],[8,0]])
        new=smooth_route(route)
        np.testing.assert_array_equal(new[[0,-1]],route[[0,-1]])
        self.assertLessEqual(np.linalg.norm(new-route,axis=1).max(),2+1e-10)
        self.assertLess(np.linalg.norm(new[1]-new[0]),np.linalg.norm(route[1]-route[0]))

    def test_stale_manifest_invalidated(self):
        with tempfile.TemporaryDirectory() as tmp:
            out=Path(tmp)
            (out/"manifest.json").write_text("{}")
            with self.assertRaises(ValueError):
                build(argparse.Namespace(out=out,crs="EPSG:4326"))
            self.assertFalse((out/"manifest.json").exists())

    def test_real_raster_sampling_and_nodata(self):
        with tempfile.TemporaryDirectory() as tmp:
            path=Path(tmp)/"dtm.tif"
            with rasterio.open(path,"w",driver="GTiff",width=20,height=20,count=1,
                               dtype="float32",crs="EPSG:27700",transform=from_origin(0,20,1,1),
                               nodata=-9999) as ds:
                h=np.full((20,20),123.0,dtype=np.float32)
                h[10,10]=-9999
                ds.write(h,1)
            grid=read_grid(str(path),"EPSG:27700",2.5,17.5,1,4)[0]
            np.testing.assert_allclose(grid,123)
            missing=read_grid(str(path),"EPSG:27700",10.5,9.5,1,2)[0]
            self.assertTrue(np.isnan(missing[0,0]))

    def test_synthetic_end_to_end(self):
        with tempfile.TemporaryDirectory() as tmp:
            path=Path(tmp)/"test.gpx"
            path.write_text('<gpx xmlns="http://www.topografix.com/GPX/1/1"><trk><trkseg>'
                            '<trkpt lat="53.073157" lon="-4.143379"/><trkpt lat="53.073157" lon="-4.143379"/>'
                            '<trkpt lat="53.083157" lon="-4.143379"/></trkseg></trk></gpx>')
            out=Path(tmp)/"out"
            m=build(argparse.Namespace(gpx=path,out=out,crs="EPSG:27700",start=0,length=1000,
                    spacing=2,buffer=350,road_width=4.6,dem=None,synthetic=True,orthophoto=None))
            self.assertEqual(m["data_mode"],"synthetic")
            self.assertEqual(m["builder_version"],"R04g")
            self.assertEqual(m["route"]["distance_m"][-1],1000)
            self.assertEqual(m["qa"]["missing_vertices"],0)
            data=(out/"world.glb").read_bytes()
            magic,version,length=struct.unpack("<4sII",data[:12])
            self.assertEqual((magic,version,length),(b"glTF",2,len(data)))
            n,typ=struct.unpack("<I4s",data[12:20])
            self.assertEqual(typ,b"JSON")
            gltf=json.loads(data[20:20+n])
            self.assertEqual(len(gltf["meshes"]),2)
            self.assertEqual(json.loads((out/"manifest.json").read_text())["schema"],"svift.world/0.1")


if __name__=="__main__":
    unittest.main()

