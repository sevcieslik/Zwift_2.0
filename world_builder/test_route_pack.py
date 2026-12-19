import json
import tempfile
import unittest
from pathlib import Path
import numpy as np
from world_builder.build import read_route,sample_route,terrain_layout,ROOT,BUILDER_VERSION
from world_builder.route_pack import (plan_segments,absolute_points,seam_check,refresh_summary,
    record_for,reusable,sha,CORE,OVERLAP,GRID_STEP,BUFFER)

class RoutePackTests(unittest.TestCase):
    def test_plan_full_length_and_global_station_overlap(self):
        p=np.array([[256000.,355000.],[258345.,355000.]])
        d=np.array([0.,2345.])
        plan=plan_segments((p,d))
        self.assertEqual([s["core_start_m"] for s in plan],[0,1000,2000])
        self.assertEqual([s["core_end_m"] for s in plan],[1000,2000,2345])
        self.assertEqual(plan[0]["scene_start_m"],0)
        self.assertEqual(plan[0]["scene_end_m"],1120)
        self.assertEqual(plan[1]["scene_start_m"],880)
        self.assertEqual(plan[-1]["scene_end_m"],2345)
        for s in plan:
            route,dist,total=sample_route(p,d,s["scene_start_m"],s["scene_end_m"]-s["scene_start_m"],global_stations=True)
            self.assertEqual(total,2345)
            self.assertAlmostEqual(dist[-1],s["scene_end_m"]-s["scene_start_m"])
            self.assertTrue(all(x%GRID_STEP==0 for x in s["origin_xy"]))
            self.assertTrue(s["required_tiles"])
        self.assertEqual(plan[-1]["manifest"],"segment_0003/manifest.json")
    def test_real_full_gpx_plan(self):
        p=ROOT/"routes/snowdonia-rally.gpx"
        if not p.exists():self.skipTest("Full GPX not installed")
        data=read_route(p,"EPSG:27700");plan=plan_segments(data)
        self.assertEqual(len(plan),123)
        self.assertLess(abs(data[1][-1]-122200.402),5.)
        self.assertEqual(plan[-1]["core_end_m"],data[1][-1])
        for a,b in zip(plan,plan[1:]):
            self.assertEqual(a["core_end_m"],b["core_start_m"])
            self.assertAlmostEqual(a["scene_end_m"]-b["scene_start_m"],2*OVERLAP)
    def test_seam_uses_absolute_space_not_scene_origin(self):
        def manifest(origin,start):
            dist=np.arange(0.,1122.,2.)
            return {"origin":{"easting":origin,"northing":355000.,"elevation":120.},
                    "section":{"start_m":start},"route":{"distance_m":dist.tolist(),
                    "xyz":np.column_stack([256000+start+dist-origin,np.full(len(dist),15.),np.full(len(dist),100.)]).tolist()}}
        a,b=manifest(255500,0),manifest(256500,880)
        qa=seam_check(a,b,1000)
        self.assertEqual(qa["max_horizontal_m"],0)
        self.assertEqual(qa["max_vertical_m"],0)
        b["origin"]["elevation"]+=.5
        self.assertEqual(seam_check(a,b,1000)["max_vertical_m"],.5)
    def test_ready_record_rejects_missing_or_changed_asset(self):
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp)
            m={"files":{"mesh":"world.glb","context_textures":["terrain-color.jpg"],"orthophoto":None},"viewshed":[],"qa":{}}
            (p/"manifest.json").write_text(json.dumps(m));(p/"world.glb").write_bytes(b"mesh")
            (p/"terrain-color.jpg").write_bytes(b"texture")
            r=record_for({},m,p,{"tile":"sha"})
            self.assertTrue(reusable(r,p,{"tile":"sha"}))
            self.assertFalse(reusable(r,p,{"tile":"new"}))
            (p/"world.glb").write_bytes(b"bad")
            self.assertFalse(reusable(r,p,{"tile":"sha"}))
            (p/"terrain-color.jpg").unlink()
            self.assertFalse(reusable(r,p,{"tile":"sha"}))
    def test_partial_pack_never_reports_complete(self):
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp);index={"segments":[{"status":"ready","core_start_m":0,"core_end_m":1000,"bytes":12},
                                          {"status":"pending","core_start_m":1000,"core_end_m":1100}]}
            refresh_summary(index,p)
            self.assertEqual(index["status"],"partial")
            self.assertEqual(index["ready_km"],1)
            self.assertTrue((p/"index.json").exists())
if __name__=="__main__":unittest.main()
