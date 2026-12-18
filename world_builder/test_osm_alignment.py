import unittest
from pathlib import Path

import numpy as np
from pyproj import CRS, Transformer

from world_builder.osm_alignment import match_route, extract_candidates, MAX_OFFSET_M
from world_builder.build import route_section

CRS_BNG=CRS.from_epsg(27700)
ORIGIN=np.array([256000.,355000.])
TO_LL=Transformer.from_crs(CRS_BNG,4326,always_xy=True)


def option(*roads):
    data={"tileSources":[],"roads":[]}
    for i,(coords,tags) in enumerate(roads):
        v=np.array(coords)+ORIGIN
        lon,lat=TO_LL.transform(v[:,0],v[:,1])
        data["roads"].append({"id":str(i),"properties":{"class":"primary",**tags},
                              "coordinates":np.column_stack([lon,lat]).tolist()})
    return data


class AlignmentTests(unittest.TestCase):
    def test_parallel_primary_and_bridge_tags(self):
        route=ORIGIN+np.column_stack([np.arange(0,41,2),np.full(21,3.)])
        data=option(([[-20,0],[60,0]],{"brunnel":"bridge","layer":1}),
                    ([[10,-10],[10,10]],{}))
        adjusted,qa=match_route(route,CRS_BNG,data)
        np.testing.assert_allclose(adjusted[:,1],ORIGIN[1],atol=0.005)
        self.assertEqual(qa["counts"]["matched"],21)
        self.assertEqual(qa["grade_holds"],21)
        self.assertLess(qa["max_applied_shift_m"],MAX_OFFSET_M)
        self.assertEqual(qa["states"][0]["brunnel"],"bridge")

    def test_parallel_alternatives_not_guessed(self):
        route=ORIGIN+np.column_stack([np.arange(0,41,2),np.zeros(21)])
        data=option(([[-20,-3],[60,-3]],{}),([[-20,3],[60,3]],{}))
        adjusted,qa=match_route(route,CRS_BNG,data)
        np.testing.assert_array_equal(adjusted,route)
        self.assertEqual(qa["counts"]["ambiguous"],21)

    def test_unmatched_gap_uses_original(self):
        route=ORIGIN+np.column_stack([np.arange(0,101,2),np.full(51,3.)])
        data=option(([[-20,0],[10,0]],{}))
        adjusted,qa=match_route(route,CRS_BNG,data)
        self.assertGreater(qa["counts"]["unmatched"],0)
        self.assertGreater(qa["counts"]["transition"],0)
        for a,r,s in zip(adjusted,route,qa["states"]):
            if s["status"]=="unmatched":
                np.testing.assert_array_equal(a,r)
        self.assertEqual(sum(qa["counts"].values()),len(route))
        self.assertLessEqual(qa["max_applied_shift_m"],MAX_OFFSET_M)

    def test_nearby_footway_excluded(self):
        route=ORIGIN+np.column_stack([np.arange(0,41,2),np.ones(21)])
        data=option(([[-20,0],[60,0]],{"class":"path"}),
                    ([[-20,4],[60,4]],{}))
        adjusted,qa=match_route(route,CRS_BNG,data)
        np.testing.assert_allclose(adjusted[:,1],ORIGIN[1]+4,atol=0.005)
        self.assertTrue(all(s.get("class")=="primary" for s in qa["states"]))

    def test_baked_snowdonia_first_km(self):
        path=Path(__file__).resolve().parents[1]/"routes/snowdonia-rally.gpx"
        # In the full repo/CI the complete GPX is available; a local first-km
        # excerpt is enough for engineering diagnosis but not full-file identity.
        if not path.exists():
            self.skipTest("Full repo GPX not installed in this environment")
        route,_,_=route_section(path,CRS_BNG,0,1000)
        matched,qa=match_route(route,CRS_BNG,extract_candidates(route,CRS_BNG))
        self.assertEqual(sum(qa["counts"].values()),501)
        self.assertGreater(qa["counts"]["matched"],450)
        self.assertGreater(qa["grade_holds"],0)
        self.assertLessEqual(qa["max_applied_shift_m"],MAX_OFFSET_M)

if __name__=="__main__":
    unittest.main()
