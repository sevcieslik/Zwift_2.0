import unittest
import numpy as np
import shapely
from world_builder.road_grade import condition_terrain,marking_lines,smooth_profile
from world_builder.road_network import road_footprint,road_style
from world_builder.roadside import roadside
from world_builder.build import sample_surface,road_mesh,ROAD_CLEARANCE_M
from world_builder.context import CODE

class RoadGradeTests(unittest.TestCase):
    def test_grade_preserves_linear_slope(self):
        s=np.arange(0.,200.,2)
        y=13+.12*s
        np.testing.assert_allclose(smooth_profile(s,y),y,atol=1e-10)
    def test_rough_dtm_conditioned_and_protected(self):
        step=2;z,x=np.mgrid[:101,:101]*step
        raw=.05*x+.16*z+1.2*np.cos(x*np.pi/5)+.4*np.sin(z*np.pi/4)
        line=np.array([[8.,70.],[192.,70.]])
        bridge=np.array([[8.,150.],[192.,150.]])
        widths=[6.2,6.2]
        styles=[dict(width_m=6.2,grade_hold=False),dict(width_m=6.2,grade_hold=True)]
        f=road_footprint([line,bridge],widths,200)
        graded,qa=condition_terrain(raw,step,[line,bridge],styles,f,sample_surface)
        stations=np.arange(30,170,2)
        a=sample_surface(raw,stations,np.full_like(stations,70),step)
        b=sample_surface(graded,stations,np.full_like(stations,70),step)
        self.assertLess(np.std(np.diff(b,n=2)),.3*np.std(np.diff(a,n=2)))
        np.testing.assert_array_equal(raw[:12],graded[:12])
        np.testing.assert_array_equal(raw[70:81],graded[70:81])
        self.assertLessEqual(np.max(np.abs(graded-raw)),2.00001)
        self.assertEqual(qa["held_lines"],1)
        p,_,_=road_mesh(line,graded,step,widths,[line,bridge])
        np.testing.assert_allclose(p[:,1],sample_surface(graded,p[:,0],p[:,2],step)+ROAD_CLEARANCE_M)
    def test_width_and_markings(self):
        a=road_style({"class":"primary"});b=road_style({"class":"service"})
        self.assertGreater(a[1],b[1]);self.assertTrue(a[2]);self.assertFalse(b[2])
        self.assertFalse(road_style({"class":"primary","lanes":"1"})[2])
        self.assertFalse(road_style({"class":"primary","brunnel":"bridge"})[2])
        road=np.array([[0.,50.],[100.,50.]])
        dashes=marking_lines([road],[{"centre_marking":True}],road)
        self.assertGreater(len(dashes),0)
        self.assertGreaterEqual(min(d[:,0].min() for d in dashes),10)
        self.assertLessEqual(max(d[:,0].max() for d in dashes),90)
    def test_roadside_exclusions_and_batch(self):
        line=np.array([[10.,100.],[190.,100.]])
        style=[dict(width_m=6.2,road_class="primary",grade_hold=False)]
        f=road_footprint([line],6.2,200);grid=np.zeros((101,101))
        labels=np.full((200,200),CODE["grass"],dtype=np.uint8)
        ms,qa=roadside([line],style,line,f,labels,CODE,200,grid,2,sample_surface,[],(0,0))
        self.assertGreater(qa["wall_proxy_m"]+qa["hedge_proxy_m"],0)
        for _,(p,u,ix),_ in ms:
            self.assertFalse(shapely.intersects(f,shapely.points(p[:,[0,2]])).any())
            self.assertTrue(np.isfinite(p).all())
            self.assertLess(ix.max(),len(p))
        labels[:]=CODE["water"]
        ms,qa=roadside([line],style,line,f,labels,CODE,200,grid,2,sample_surface,[],(0,0))
        self.assertEqual(ms,[])

if __name__=="__main__":unittest.main()
