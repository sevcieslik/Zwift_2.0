import * as THREE from 'three';
import { PackWorld } from './pack-world.js';
import { DesignedCourse } from './designed-course.mjs';
import { buildDesignedScene } from './designed-scene.js';

export class DesignedWorld extends PackWorld {
  static async create(canvas,route,opts={}){
    const world=new DesignedWorld(canvas,route,{ready_count:1,total_segments:1},null,opts);
    world.isDesigned=true;world.version=route.designVersion;
    const started=performance.now(),course=world.course=new DesignedCourse(route);
    const result=await buildDesignedScene(course,world.level);
    world.active={id:1,level:world.level,root:result.root,textures:result.textures,
      manifest:{section:{start_m:0,length_m:route.total},route:{distance_m:route.dist,xyz:course.frames.map(f=>[f.x,f.y,f.z])},qa:{viewshed_extent_m:8000}},
      heightAt:(x,z)=>course.terrain(x,z),roadMaterials:[result.roadMat],
      stats:{update:(p,s)=>result.update(p,s,world.level)}};
    world.targetId=1;
    world.scene.add(result.root);
    result.update(new THREE.Vector3(...course.roadPoint(0)),false,world.level);
    world.preloadMs=performance.now()-started;
    return world;
  }
  ensureDistance(){return !!this.active;}
  status(){const ground=!!this.active;return {ground,objects:ground,frac:ground?1:0,pending:0,loaded:ground?1:0,online:true,message:'Cwm Derw · autorska pętla gotowa'};}
  applyQuality(){super.applyQuality();if(this.active){this.active.level=this.level;this.lodAt=null;}}
  riderSample(rd){
    const lane=rd.me?1.35:.78+((String(rd.id).split('').reduce((s,c)=>s+c.charCodeAt(0),0)%7)*.30);
    const scale=Math.max(.86,Math.min(1.14,(rd.height||178)/178));
    const s=this.course.pose(rd.dist,lane,scale);
    return {...s,p:new THREE.Vector3(...s.p)};
  }
}
