import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { kitMaterials } from './kits.js';
import { AnatomicalLimb, sculptTorso, sculptHead, shoeSurface } from './rider-mesh.mjs';

// Detailed low-poly cyclist on a road bike. Units: metres. Forward = +Z, up = +Y, +X = rider's left.
// Legs are driven by 2-bone IK so the feet stay on the pedals.

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);
const _m = new THREE.Matrix4(), _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3();

/** Tapered capsule along +Y from 0 to len (caps extend beyond), u=0 faces +Z. */
/** Lathe along +Y from 0 to len with rounded ends; prof = [[t, radius], ...], t in 0..1. */
function shapeGeo(prof, len, seg = 14) {
  const pts = [];
  const r0 = prof[0][1], r1 = prof[prof.length - 1][1];
  for (let i = 0; i <= 4; i++) { const a = -Math.PI / 2 + (i / 4) * (Math.PI / 2); pts.push(new THREE.Vector2(Math.max(1e-4, r0 * Math.cos(a)), r0 * Math.sin(a) * 0.7 * len / Math.max(len, r0 * 3))); }
  for (let i = 1; i < prof.length - 1; i++) pts.push(new THREE.Vector2(prof[i][1], prof[i][0] * len));
  for (let i = 0; i <= 4; i++) { const a = (i / 4) * (Math.PI / 2); pts.push(new THREE.Vector2(Math.max(1e-4, r1 * Math.cos(a)), len + r1 * Math.sin(a) * 0.7 * len / Math.max(len, r1 * 3))); }
  const g = new THREE.LatheGeometry(pts, seg);
  // v along the real length (Lathe spaces v by point index, which squeezed prints into the middle)
  const p = g.attributes.position, uv = g.attributes.uv;
  let y0 = Infinity, y1 = -Infinity;
  for (let i = 0; i < p.count; i++) { y0 = Math.min(y0, p.getY(i)); y1 = Math.max(y1, p.getY(i)); }
  for (let i = 0; i < p.count; i++) uv.setY(i, (p.getY(i) - y0) / (y1 - y0 || 1));
  return g;
}

/** Torso: tapered (narrow waist, broad chest), uniform v along the length so the jersey print isn't distorted. */
function torsoGeo(len, seg = 40, arch = 0.05) {
  const pts = [];
  const N = 22;
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const base = 0.118 + 0.034 * Math.min(1, Math.max(0, (t - 0.05) / 0.7));
    const r = i === 0 || i === N ? 0.0001 : base * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(t - 0.5) * 2, 6)), 0.5);
    pts.push(new THREE.Vector2(r, -0.06 + t * (len + 0.1)));
  }
  const g = new THREE.LatheGeometry(pts, seg);
  // rounded back: push the middle of the torso towards local -Z (the back)
  const p = g.attributes.position, y0 = -0.06, y1 = len + 0.04;
  for (let i = 0; i < p.count; i++) {
    const t = (p.getY(i) - y0) / (y1 - y0);
    p.setZ(i, p.getZ(i) - arch * Math.sin(Math.PI * Math.min(1, Math.max(0, t))));
  }
  g.computeVertexNormals();
  return g;
}

function limbGeo(r1, r2, len, seg = 14) {
  const pts = [];
  for (let i = 0; i <= 5; i++) { const a = -Math.PI / 2 + (i / 5) * (Math.PI / 2); pts.push(new THREE.Vector2(r1 * Math.cos(a), r1 * Math.sin(a))); }
  for (let i = 0; i <= 5; i++) { const a = (i / 5) * (Math.PI / 2); pts.push(new THREE.Vector2(Math.max(0.0001, r2 * Math.cos(a)), len + r2 * Math.sin(a))); }
  pts[0].x = 0.0001;
  return new THREE.LatheGeometry(pts, seg);
}

/** Orient a +Y-aligned mesh from a to b; zHint chooses the roll (local +Z points towards it). */
function place(mesh, a, b, zHint = V(0, 1, 0), len = null) {
  _y.subVectors(b, a);
  const d = _y.length();
  _y.divideScalar(d || 1);
  _z.copy(zHint).addScaledVector(_y, -zHint.dot(_y));
  if (_z.lengthSq() < 1e-6) _z.set(1, 0, 0).addScaledVector(_y, -_y.x);
  _z.normalize();
  _x.crossVectors(_y, _z);
  _m.makeBasis(_x, _y, _z);
  mesh.quaternion.setFromRotationMatrix(_m);
  mesh.position.copy(a);
  if (len) mesh.scale.set(1, d / len, 1);
}

/** Two-bone IK: returns joint position. pole = point the joint bends towards. */
function ik(root, target, l1, l2, pole, out = new THREE.Vector3()) {
  const dir = new THREE.Vector3().subVectors(target, root);
  let d = dir.length();
  dir.divideScalar(d || 1);
  d = Math.min(d, (l1 + l2) * 0.999);
  const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  const p = new THREE.Vector3().subVectors(pole, root);
  p.addScaledVector(dir, -p.dot(dir)).normalize();
  return out.copy(root).addScaledVector(dir, a).addScaledVector(p, h);
}

function tube(r1, r2, mat, seg = 10) {
  const g = new THREE.CylinderGeometry(r2, r1, 1, seg, 1);
  g.translate(0, 0.5, 0);
  return new THREE.Mesh(g, mat);
}
function link(parent, a, b, r1, r2, mat, seg) {
  const m = tube(r1, r2 ?? r1, mat, seg);
  place(m, a, b, UP);
  m.scale.y = a.distanceTo(b);
  parent.add(m);
  return m;
}

const std = (color, rough = 0.55, metal = 0) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });

// Shared geometries
const G = {
  tire: new THREE.TorusGeometry(0.322, 0.0135, 10, 48),
  rim: new THREE.RingGeometry(0.262, 0.31, 48, 1),
  rimEdge: new THREE.TorusGeometry(0.262, 0.005, 6, 48),
  hub: new THREE.CylinderGeometry(0.018, 0.018, 0.1, 12),
  spoke: new THREE.CylinderGeometry(0.0012, 0.0012, 0.245, 3),
  chainring: new THREE.CylinderGeometry(0.105, 0.105, 0.006, 32),
  pedal: new THREE.BoxGeometry(0.09, 0.015, 0.07),
  head: sculptHead(),
  torso: sculptTorso(),
  shoeUpper: shoeSurface(false), shoeSole: shoeSurface(true),
  helmet: new THREE.SphereGeometry(0.128, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.55),
  glasses: new THREE.TorusGeometry(0.104, 0.017, 6, 24, Math.PI * 0.75),
  hand: new THREE.SphereGeometry(0.042, 10, 8),
  bottle: new THREE.CylinderGeometry(0.035, 0.035, 0.2, 14),
};

// Merge only direct, static children with identical single material. Keep wheel,
 // crank and body transforms as separate animation nodes, and never merge skin bands.
export function batchStatic(parent,exclude=new Set(),shared=new Set()){
  const groups=new Map();
  for(const m of parent.children){
    if(!m.isMesh||exclude.has(m)||Array.isArray(m.material)||!m.geometry.index)continue;
    if(!groups.has(m.material))groups.set(m.material,[]);
    groups.get(m.material).push(m);
  }
  for(const [mat,meshes] of groups){
    if(meshes.length<2)continue;
    const parts=meshes.map(m=>{m.updateMatrix();return m.geometry.clone().applyMatrix4(m.matrix);});
    const g=mergeGeometries(parts,false);for(const q of parts)q.dispose();
    if(!g)continue;
    const m=new THREE.Mesh(g,mat);m.castShadow=meshes[0].castShadow;m.receiveShadow=meshes[0].receiveShadow;
    for(const old of meshes){parent.remove(old);if(!shared.has(old.geometry))old.geometry.dispose();}
    parent.add(m);
  }
}
const SHARED_GEOMETRIES=new Set(Object.values(G));
export class RiderModel {
  constructor(appearance, name, { label = true, heightCm = 178, labelSprite = null, batch = true } = {}) {
    const a = appearance;
    const kit = kitMaterials(a.kit, 'wrap');
    this.group = new THREE.Group();
    const root = new THREE.Group(); // scaled with rider height
    this.group.add(root);
    const s = Math.max(0.86, Math.min(1.14, heightCm / 178));
    root.scale.setScalar(s);
    this.root = root;

    // ---------- materials ----------
    const frameM = std(a.frame, 0.32, 0.35);
    const carbon = std(0x1b1d21, 0.4, 0.2);
    carbon.side = THREE.DoubleSide;
    const black = std(0x141414, 0.6);
    const rubber = std(0x111111, 0.85);
    const silver = std(0xb8bcc2, 0.3, 0.8);
    const skin = std(a.skin, 0.75);
    const jersey = kit ? kit.torso : std(a.jersey, 0.6);
    const sleeveM = kit ? kit.sleeve : std(a.jersey, 0.6);
    const shortsM = kit ? kit.thigh : std(a.shorts, 0.6);
    const pelvisM = kit ? kit.hips : std(a.shorts, 0.6);
    const sockM = kit ? kit.sock : std(a.socks, 0.8);
    const shoeM = kit ? kit.shoe : std(0xf4f4f4, 0.4);
    const headM = kit ? (a.headwear === 'cap' ? kit.cap : kit.helmet) : std(a.headColor, 0.35);
    const lens = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.1, metalness: 0.9 });
    this._mats = [frameM, carbon, black, rubber, silver, skin, lens];
    if (!kit) this._mats.push(shoeM);
    if (!kit) this._mats.push(jersey, sleeveM, shortsM, pelvisM, sockM, headM);

    // ---------- bike geometry ----------
    const P = {
      bb: V(0, 0.27, 0),
      seatCluster: V(0, 0.80, -0.165),
      headTop: V(0, 0.82, 0.405),
      headBot: V(0, 0.66, 0.445),
      rear: V(0, 0.335, -0.408),
      front: V(0, 0.335, 0.585),
      saddle: V(0, 0.975, -0.215),
      stem: V(0, 0.855, 0.5),
    };
    this.P = P;
    const bike = new THREE.Group();
    root.add(bike);
    link(bike, P.seatCluster, P.headTop, 0.021, 0.019, frameM);
    link(bike, P.bb, P.headBot, 0.03, 0.026, frameM);
    link(bike, P.bb, P.seatCluster, 0.023, 0.02, frameM);
    link(bike, P.headBot, P.headTop, 0.027, 0.027, frameM);
    for (const sx of [-1, 1]) {
      link(bike, V(sx * 0.035, 0.27, -0.02), V(sx * 0.065, 0.335, -0.408), 0.013, 0.009, frameM);
      link(bike, V(sx * 0.02, 0.79, -0.175), V(sx * 0.065, 0.335, -0.408), 0.011, 0.008, frameM);
      link(bike, V(sx * 0.03, 0.66, 0.445), V(sx * 0.05, 0.335, 0.585), 0.016, 0.01, carbon);
    }
    link(bike, P.seatCluster, V(0, 0.955, -0.205), 0.014, 0.014, carbon);
    const saddle = new THREE.Mesh(limbGeo(0.045, 0.018, 0.2, 12), black);
    place(saddle, V(0, 0.975, -0.31), V(0, 0.965, -0.08), UP);
    saddle.scale.set(1.25, 1, 0.35);
    bike.add(saddle);
    link(bike, P.headTop, P.stem, 0.016, 0.016, carbon);
    // handlebar: tops + hoods/drops on each side
    const tops = tube(0.0125, 0.0125, black); place(tops, V(0.21, 0.855, 0.5), V(-0.21, 0.855, 0.5), V(0, 1, 0)); tops.scale.y = 0.42; bike.add(tops);
    for (const sx of [-1, 1]) {
      const x = sx * 0.21;
      const curve = new THREE.CatmullRomCurve3([V(x, 0.855, 0.5), V(x, 0.87, 0.56), V(x, 0.86, 0.615), V(x, 0.8, 0.625), V(x, 0.75, 0.58), V(x, 0.745, 0.53)]);
      bike.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.0125, 8), black));
      const hood = new THREE.Mesh(limbGeo(0.017, 0.014, 0.06, 10), black);
      place(hood, V(x, 0.865, 0.555), V(x, 0.885, 0.61), V(0, 0, 1)); bike.add(hood);
    }
    const bottleM=std(0xffffff,0.4);this._mats.push(bottleM);
    const bottle = new THREE.Mesh(G.bottle,bottleM);
    bottle.position.set(0, 0.5, 0.17); bottle.rotation.x = 0.85; bike.add(bottle);

    // wheels
    this.wheels = [];
    for (const c of [P.rear, P.front]) {
      const w = new THREE.Group();
      w.position.copy(c);
      const inner = new THREE.Group(); inner.rotation.y = Math.PI / 2; w.add(inner);
      inner.add(new THREE.Mesh(G.tire, rubber));
      const rim = new THREE.Mesh(G.rim, carbon); rim.material.side = THREE.DoubleSide; inner.add(rim);
      inner.add(new THREE.Mesh(G.rimEdge, silver));
      const hub = new THREE.Mesh(G.hub, silver); hub.rotation.x = Math.PI / 2; inner.add(hub);
      for (let i = 0; i < 20; i++) {
        const sp = new THREE.Mesh(G.spoke, silver);
        const ang = (i / 20) * Math.PI * 2;
        sp.position.set(Math.cos(ang) * 0.14, Math.sin(ang) * 0.14, (i % 2 ? 1 : -1) * 0.012);
        sp.rotation.z = ang - Math.PI / 2;
        inner.add(sp);
      }
      if(batch)batchStatic(inner,new Set(),SHARED_GEOMETRIES);
      bike.add(w);
      this.wheels.push(w);
    }
    carbon.side = THREE.DoubleSide;

    // drivetrain
    const chainringM=std(0x2a2a2a,0.35,0.6),chainM=std(0x333333,0.5,0.5);this._mats.push(chainringM,chainM);
    const ring = new THREE.Mesh(G.chainring,chainringM);
    ring.rotation.z = Math.PI / 2; ring.position.set(-0.065, 0.27, 0); bike.add(ring);
    const cassette = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.03, 20), silver);
    cassette.rotation.z = Math.PI / 2; cassette.position.set(-0.05, 0.335, -0.408); bike.add(cassette);
    for (const y of [0.37, 0.165]) link(bike, V(-0.065, 0.27 + (y > 0.3 ? 0.105 : -0.105), 0), V(-0.05, 0.335 + (y > 0.3 ? 0.05 : -0.05), -0.408), 0.004, 0.004, chainM, 5);
    this.cranks = [];
    for (const sx of [-1, 1]) {
      const crank = new THREE.Group();
      crank.position.set(sx * 0.075, 0.27, 0);
      const arm = tube(0.012, 0.009, silver); arm.rotation.x = Math.PI; arm.scale.y = 0.172; crank.add(arm);
      bike.add(crank);
      const pedal = new THREE.Mesh(G.pedal, black);
      bike.add(pedal);
      this.cranks.push({ crank, pedal, sx });
    }

    // ---------- rider ----------
    const body = new THREE.Group();
    root.add(body);
    this.body = body;
    const pelvisC = V(0, 1.03, -0.17), neck = V(0, 1.32, 0.3);

    // torso (jersey print: u = 0 chest, u = 0.5 back)
    const torso = new THREE.Mesh(G.torso, jersey);
    const tDir = new THREE.Vector3().subVectors(neck, pelvisC).normalize();
    const backN = new THREE.Vector3(0, tDir.z, -tDir.y);
    place(torso, pelvisC, neck, backN.clone().negate(), 0.5);
    torso.scale.set(1, pelvisC.distanceTo(neck) / 0.5, 1);
    body.add(torso);
    const pelvis = new THREE.Mesh(new THREE.SphereGeometry(0.125, 20, 14), pelvisM);
    pelvis.position.copy(pelvisC).add(V(0, -0.02, -0.025)); pelvis.scale.set(1.25, 0.9, 1.2);
    body.add(pelvis);

    // neck + head (looking up the road)
    const headC = V(0, 1.43, 0.455);
    const neckM = new THREE.Mesh(shapeGeo([[0, 0.056], [1, 0.05]], 0.1, 12), skin);
    place(neckM, neck.clone().add(V(0, -0.02, -0.02)), headC.clone().add(V(0, -0.06, -0.04)), UP, 0.1);
    body.add(neckM);
    const head = new THREE.Mesh(G.head, skin); head.position.copy(headC); body.add(head);
    for (const sx of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), skin);
      ear.position.copy(headC).add(V(sx * 0.092, -0.005, -0.005)); ear.scale.set(0.45, 1, 0.75); body.add(ear);
    }
    const hairM = std(a.hairColor, 0.85);
    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.104, 18, 10, 0, Math.PI * 2, Math.PI * 0.32, Math.PI * 0.3), hairM);
    hair.position.copy(headC); hair.scale.set(0.92, 1.04, 1.06); hair.rotation.x = -0.9; // short hair below the helmet, at the back
    body.add(hair);
    this._mats.push(hairM);
    if (a.headwear === 'cap') {
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.106, 20, 10, 0, Math.PI * 2, 0, Math.PI * 0.42), headM);
      cap.position.copy(headC).add(V(0, 0.012, -0.004)); cap.scale.set(0.93, 1.0, 1.08); cap.rotation.x = 0.15; body.add(cap);
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.007, 20, 1, false, -Math.PI / 2, Math.PI), kit ? kit.brim : headM);
      brim.position.copy(headC).add(V(0, 0.07, 0.085)); brim.rotation.x = -0.45; brim.scale.set(0.95, 1, 0.55); body.add(brim);
    } else {
      // road helmet: long dome sitting low on the forehead, tail over the back of the head
      const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.115, 26, 14, 0, Math.PI * 2, 0, Math.PI * 0.56), headM);
      helmet.position.copy(headC).add(V(0, 0.008, -0.012)); helmet.scale.set(1.0, 0.98, 1.2); helmet.rotation.x = 0.12;
      body.add(helmet);
      const vents = std(0x111111, 0.6);
      this._mats.push(vents);
      for (const vx of [-0.035, 0, 0.035]) {
        const v = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.006, 0.14), vents);
        v.position.copy(headC).add(V(vx, 0.118 - Math.abs(vx) * 0.7, -0.01)); v.rotation.x = 0.12; body.add(v);
      }
      for (const sx of [-1, 1]) {
        const strap = tube(0.0035, 0.0035, black, 4);
        place(strap, headC.clone().add(V(sx * 0.088, 0.03, -0.005)), headC.clone().add(V(sx * 0.06, -0.085, 0.05)), UP);
        strap.scale.y = 0.13; body.add(strap);
      }
    }
    // wrap-around sunglasses following the face
    const lensM = new THREE.MeshStandardMaterial({ color: 0x1a1d22, roughness: 0.08, metalness: 0.95, side: THREE.DoubleSide, emissive: 0x1b2a3a, emissiveIntensity: 0.25 });
    this._mats.push(lensM);
    const lensG = new THREE.Mesh(new THREE.SphereGeometry(0.106, 24, 3, Math.PI / 2 - 1.05, 2.1, Math.PI * 0.42, Math.PI * 0.1), lensM);
    lensG.position.copy(headC).add(V(0, 0.004, 0.006)); lensG.scale.set(0.97, 1.06, 1.13);
    body.add(lensG);
    if (a.hair === 'ponytail') {
      const pt = new THREE.Mesh(shapeGeo([[0, 0.028], [0.5, 0.03], [1, 0.012]], 0.17, 10), hairM);
      place(pt, headC.clone().add(V(0, -0.01, -0.11)), headC.clone().add(V(0, -0.06, -0.27)), UP, 0.17);
      body.add(pt);
    }

    // Continuous shoulder-to-wrist and hip-to-ankle surfaces. UV material
    // bands follow the same animated joint topology, without ball joints.
    this.arms = [];
    for (const sx of [-1, 1]) {
      const sh = V(sx * .150, 1.285, .265);
      const hand = V(sx * .2, .9, .585);
      const limb = new AnatomicalLimb('arm',[sleeveM,skin],{side:sx,segments:18});
      const glove = new THREE.Mesh(G.hand, black);glove.scale.set(.85,.8,1.35);
      body.add(limb.mesh,glove);this.arms.push({sx,sh,hand,limb,glove});
    }
    this.legs = [];
    const T=.45,S=.44;
    for(const sx of [-1,1]){
      const hip=V(sx*.088,1.0,-.17);
      const shortMat=kit?(sx>0?kit.thighLeft:kit.thighRight):shortsM;
      const sockMat=kit?(sx>0?kit.sockLeft:kit.sockRight):sockM;
      const limb=new AnatomicalLimb('leg',[shortMat||shortsM,skin,sockMat||sockM],{side:sx,segments:22});
      const shoe=new THREE.Mesh(G.shoeUpper,shoeM),sole=new THREE.Mesh(G.shoeSole,kit?kit.sole:black);
      body.add(limb.mesh,shoe,sole);
      this.legs.push({sx,hip,limb,shoe,sole,T,S});
    }

    if(batch){
      batchStatic(bike,new Set(this.cranks.map(c=>c.pedal)),SHARED_GEOMETRIES);
      batchStatic(body,new Set([...this.arms.flatMap(a=>[a.limb.mesh,a.glove]),...this.legs.flatMap(l=>[l.limb.mesh,l.shoe,l.sole])]),SHARED_GEOMETRIES);
    }
    this.group.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    if (label && labelSprite) { this.label = labelSprite; this.label.position.y = 2.0; this.group.add(this.label); }
    this.crank = Math.random() * Math.PI * 2;
    this._k = new THREE.Vector3(); this._ank = new THREE.Vector3(); this._tmp = new THREE.Vector3();
    this._fd = new THREE.Vector3(); this._a = new THREE.Vector3(); this._b = new THREE.Vector3();
    this.animate(0, 0, 0);
  }

  /**
   * pose: { wkg, grade } -> standing on steep climbs / sprints, aero tuck on fast descents.
   * The whole upper body pivots around the hands on the hoods; legs keep following the pedals.
   */
  animate(dt, speed, cadence, pose = {}) {
    for (const w of this.wheels) w.rotation.x += (speed / 0.335) * dt;
    const wkg = pose.wkg || 0, grade = pose.grade || 0;
    const pedalling = cadence > 0 || wkg > 0.4;
    const wantStand = pedalling && (wkg > 6 || (grade > 0.075 && wkg > 3.2) || (grade > 0.11 && wkg > 2.2)) ? 1 : 0;
    const wantTuck = !wantStand && speed > 13 && wkg < 1.2 ? 1 : 0;
    const k = 1 - Math.exp(-dt * 3);
    this.stand = (this.stand || 0) + (wantStand - (this.stand || 0)) * k;
    this.tuck = (this.tuck || 0) + (wantTuck - (this.tuck || 0)) * k;
    const freewheel = !pedalling && speed > 0.5;
    const rpm = cadence > 0 ? cadence : freewheel ? 0 : speed > 0.5 ? 85 : 0;
    this.crank += (rpm / 60) * Math.PI * 2 * dt * (this.stand > 0.5 ? 0.85 : 1);
    if (freewheel) this.crank += (Math.round(this.crank / Math.PI) * Math.PI + Math.PI / 2 - this.crank) * k * 0.5; // pedals level when coasting
    // upper body: rotate around the hands (pivot) — standing lifts the hips up and forward
    const st = this.stand, tu = this.tuck;
    const P = this._pivot || (this._pivot = new THREE.Vector3(0, 0.9, 0.585));
    // positive X rotation about the hands lifts the hips (standing) / negative lowers the chest (tuck)
    const ang = st * 0.12 - tu * 0.08;
    const b = this.body;
    b.position.set(0, 0, 0); b.rotation.set(0, 0, 0);
    b.position.sub(P).applyAxisAngle(V(1, 0, 0), ang).add(P);
    b.position.z += st * 0.04;
    b.rotation.x = ang;
    // out of the saddle the bike sways under the rider (the body stays upright)
    const rock = st * Math.sin(this.crank) * 0.07;
    this.root.rotation.z = rock;
    b.rotation.z = -rock * 0.8 + (rpm > 0 ? Math.sin(this.crank) * 0.012 : 0);
    b.updateMatrix();
    this._inv = (this._inv || new THREE.Matrix4()).copy(b.matrix).invert();
    for(const arm of this.arms){
      const hand=arm.hand.clone().applyMatrix4(this._inv);
      const wrist=hand.clone().add(V(0,.015,-.025));
      const elbow=ik(arm.sh,wrist,.29,.29,arm.sh.clone().add(V(arm.sx*.5,-.35,-.15)));
      arm.limb.update(arm.sh,elbow,wrist);
      arm.glove.position.copy(hand).add(V(0,.012,.01));
    }
    const L = 0.172;
    for (const { crank, pedal, sx } of this.cranks) {
      const c = this.crank + (sx > 0 ? Math.PI : 0);
      crank.rotation.x = c; // arm points down (-Y) when c = 0, rotates forward
      pedal.position.set(sx * 0.115, 0.27 - Math.cos(c) * L, -Math.sin(c) * L);
    }
    for (const leg of this.legs) {
      const c = this.crank + (leg.sx > 0 ? Math.PI : 0);
      const x = leg.sx * 0.1;
      const pedal = this._tmp.set(x, 0.27 - Math.cos(c) * L, -Math.sin(c) * L).applyMatrix4(this._inv); // into body space
      // foot pitch: toes slightly down, heel drops on the down stroke
      const pitch = -0.18 + 0.16 * Math.sin(c + 0.6);
      const fd = this._fd.set(0, Math.sin(pitch), Math.cos(pitch)); // heel -> toe
      const ankle = this._ank.copy(pedal).addScaledVector(fd, -0.12).add(V(0, 0.085, 0));
      const knee = ik(leg.hip, ankle, leg.T, leg.S, leg.hip.clone().add(V(leg.sx * 0.04, 0.3, 1)), this._k);
      leg.limb.update(leg.hip,knee,ankle);
      // road shoe: cleat (pedal) under the ball of the foot
      const heel = pedal.clone().addScaledVector(fd, -0.17).add(V(0, 0.035, 0));
      const toe = pedal.clone().addScaledVector(fd, 0.1).add(V(0, 0.022, 0));
      place(leg.shoe, heel, toe, V(0, 1, 0), 1);
      leg.shoe.scale.set(1, heel.distanceTo(toe), 1);
      place(leg.sole,heel,toe,V(0,1,0),1);
      leg.sole.scale.set(1,heel.distanceTo(toe),1);
    }
  }

  dispose() {
    this.group.traverse((o) => {
      if (o.geometry && !SHARED_GEOMETRIES.has(o.geometry)) o.geometry.dispose();
    });
    for (const m of this._mats) m.dispose();
    if (this.label) { this.label.material.map.dispose(); this.label.material.dispose(); }
  }
}

