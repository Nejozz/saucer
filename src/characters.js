// André and Botch.
//
// Techniques:
// - Limbs are two-bone IK chains (inverse kinematics): give a shoulder, a target for the
//   hand and a "pole" (which way the elbow points), and the elbow is worked out each frame.
//   So "Botch's hand goes to the joystick" is one line, not hand-animated angles.
// - Body parts are lathes: a 2D outline spun around an axis. A tapered outline gives limbs
//   that are thick at the shoulder and thin at the wrist; a curvy one gives a torso.
// - Heads turn toward look targets with smoothing (gaze), so they watch the window,
//   each other, or whoever is talking.
import * as THREE from 'three';
import { toon } from './ship.js';
import { rand } from './testmode.js';
import { HEAD_B64 } from '../assets/andre_head.js';

// André's head mesh (see makeAndre). Loaded before anything is built (top-level await).
const HEAD_BIN = Uint8Array.from(atob(HEAD_B64), c => c.charCodeAt(0)).buffer;

const Y = new THREE.Vector3(0, 1, 0);
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const V2 = (x, y) => new THREE.Vector2(x, y);
const glow = (c) => new THREE.MeshBasicMaterial({ color: c });
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const lerp = THREE.MathUtils.lerp;

// ---------- shapes ----------
// Tapered capsule from y=0 (radius rA) to y=len (radius rB), with an optional muscle bulge.
function taperGeo(rA, rB, len, bulge = 0, seg = 18) {
  const pts = [];
  for (let i = 0; i <= 6; i++) { const a = -Math.PI / 2 + i / 6 * Math.PI / 2; pts.push(V2(Math.cos(a) * rA, Math.sin(a) * rA)); }
  for (let i = 1; i < 8; i++) {
    const f = i / 8;
    pts.push(V2(lerp(rA, rB, f) + bulge * Math.sin(Math.min(1, f * 1.6) * Math.PI) * (f < 0.62 ? 1 : 0.3), f * len));
  }
  for (let i = 0; i <= 6; i++) { const a = i / 6 * Math.PI / 2; pts.push(V2(Math.max(1e-4, Math.cos(a) * rB), len + Math.sin(a) * rB)); }
  return new THREE.LatheGeometry(pts, seg);
}
// Lathe from a list of [radius, y] pairs.
const latheGeo = (pairs, seg = 32) => new THREE.LatheGeometry(pairs.map(([r, y]) => V2(Math.max(r, 1e-4), y)), seg);
const sphere = (r, mat, sx = 1, sy = 1, sz = 1, ws = 24, hs = 16) => {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, ws, hs), mat); m.scale.set(sx, sy, sz); return m;
};

// A tapered segment placed from point a to point b.
class Bone {
  constructor(parent, rA, rB, len, mat, bulge = 0) {
    this.len0 = len;
    this.mesh = new THREE.Mesh(taperGeo(rA, rB, len, bulge), mat);
    parent.add(this.mesh);
  }
  set(a, b) {
    const d = new THREE.Vector3().subVectors(b, a);
    this.mesh.position.copy(a);
    this.mesh.quaternion.setFromUnitVectors(Y, d.clone().normalize());
    this.mesh.scale.y = d.length() / this.len0;
  }
}

// Two-bone IK: returns the elbow / knee position.
function solveIK(S, T, l1, l2, pole) {
  const dir = new THREE.Vector3().subVectors(T, S);
  const d = THREE.MathUtils.clamp(dir.length(), Math.abs(l1 - l2) + 1e-3, l1 + l2 - 1e-3);
  dir.normalize();
  const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  const bend = pole.clone().addScaledVector(dir, -pole.dot(dir)).normalize();
  return S.clone().addScaledVector(dir, a).addScaledVector(bend, h);
}

class Limb {
  // r = [shoulder, elbow, wrist] radii
  // knob: joint sphere size relative to the limb (1.12 = knobbly, Botch's chitin; 1.0 = smooth, André's suit)
  constructor(parent, l1, l2, r, mat, jointMat, bulge = 0, knob = 1.12) {
    this.l1 = l1; this.l2 = l2;
    this.upper = new Bone(parent, r[0], r[1], l1, mat, bulge);
    this.lower = new Bone(parent, r[1], r[2], l2, mat, bulge * 0.8);
    this.joint = sphere(r[1] * knob, jointMat || mat, 1, 1, 1, 14, 10);
    this.root = sphere(r[0] * Math.min(knob, 1.08), jointMat || mat, 1, 1, 1, 14, 10);
    parent.add(this.joint, this.root);
    this.end = new THREE.Vector3();
  }
  update(S, T, pole) {
    const E = solveIK(S, T, this.l1, this.l2, pole);
    this.dir = new THREE.Vector3().subVectors(T, E).normalize();
    this.end.copy(E).addScaledVector(this.dir, this.l2);
    this.upper.set(S, E);
    this.lower.set(E, this.end);
    this.joint.position.copy(E);
    this.root.position.copy(S);
    return this.end;
  }
}

// Hand: palm, jointed fingers (two segments each) and a thumb. Local +Y = along the forearm.
// mirror: true for right hands, so the thumb is on the inside.
function makeHand(parent, mat, { palm = 0.045, len = 0.08, r = 0.012, count = 3, spread = 0.7, curl = 0.8, thumb = true, mirror = false } = {}) {
  const g = new THREE.Group(); parent.add(g);
  const inner = new THREE.Group(); g.add(inner); if (mirror) inner.scale.x = -1;
  const p = sphere(palm, mat, 1.0, 1.15, 0.55, 16, 12); p.position.y = palm * 0.5; inner.add(p);
  const fingers = [];
  const mkFinger = (x, y, z, rz, l, rad) => {
    const f1 = new THREE.Group(); f1.position.set(x, y, z); f1.rotation.z = rz; inner.add(f1);
    const s1 = new THREE.Mesh(taperGeo(rad, rad * 0.9, l * 0.55, 0, 10), mat); f1.add(s1);
    const f2 = new THREE.Group(); f2.position.y = l * 0.55; f1.add(f2);
    const s2 = new THREE.Mesh(taperGeo(rad * 0.9, rad * 0.75, l * 0.45, 0, 10), mat); f2.add(s2);
    return { f1, f2 };
  };
  for (let i = 0; i < count; i++) {
    const t = count === 1 ? 0 : i / (count - 1) - 0.5;
    fingers.push(mkFinger(t * palm * 1.3, palm * 1.35, 0, -t * spread * 0.5, len * (1 - Math.abs(t) * 0.25), r));
  }
  let th = null;
  if (thumb) { th = mkFinger(-palm * 0.85, palm * 0.55, -palm * 0.25, 0.9, len * 0.6, r * 1.05); th.f1.rotation.x = -0.4; }
  const api = {
    g, fingers, thumb: th,
    // roll: turn the hand around the forearm. PI flips it palm-down (fingers curl down).
    place(pos, dir, roll = 0) {
      g.position.copy(pos);
      g.quaternion.setFromUnitVectors(Y, dir);
      if (roll) g.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(Y, roll));
    },
    curl(c, only = null) {
      fingers.forEach((f, i) => { if (only === null || only === i) { f.f1.rotation.x = c; f.f2.rotation.x = c * 0.9; } });
    }
  };
  api.curl(curl);
  return api;
}

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

// Smoothly turn a head toward a world-space point.
class Gaze {
  // bias: a resting downward tilt (negative = chin down), so they don't look snooty
  constructor(root, head, { yawMax = 1.1, pitchMax = 0.6, speed = 4, bias = 0 } = {}) {
    Object.assign(this, { root, head, yawMax, pitchMax, speed, bias });
    this.yaw = 0; this.pitch = 0; this.target = V(0, 1.6, -30);
  }
  update(dt) {
    const local = this.root.worldToLocal(this.target.clone());
    const hp = this.head.position;
    const dx = local.x - hp.x, dy = local.y - (hp.y + 0.2), dz = local.z - hp.z;
    const yaw = THREE.MathUtils.clamp(Math.atan2(-dx, -dz), -this.yawMax, this.yawMax);
    const pitch = THREE.MathUtils.clamp(Math.atan2(dy, Math.hypot(dx, dz)) + this.bias, -this.pitchMax, this.pitchMax * 0.5);
    this.yaw = damp(this.yaw, yaw, this.speed, dt);
    this.pitch = damp(this.pitch, pitch, this.speed, dt);
    this.head.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
  }
}

// ============================================================ ANDRÉ
export function makeAndre(seat) {
  const C = {
    skin: toon(0x83ae8a, { kind: 'skin' }), skinDark: toon(0x5d8466, { kind: 'skin' }),
    suit: toon(0x5b4c8f, { kind: 'fabric' }), suitDark: toon(0x3a3066, { kind: 'fabric' }),
    trim: toon(0xd8b25a, { kind: 'brass' }), boot: toon(0x2a2433, { kind: 'rubber' }),
    eye: toon(0x0c0e14, { kind: 'eye' }), belt: toon(0x1d1a22, { kind: 'rubber' }),
    buckle: toon(0xd8dde8, { kind: 'metal' }), dark: toon(0x2a2a30, { kind: 'skin' })
  };
  const root = new THREE.Group();
  seat.updateWorldMatrix(true, false); seat.getWorldPosition(root.position); seat.getWorldQuaternion(root.quaternion);   // seats live in the cockpit group
  // front of the character is local -Z (same as the seat)

  // ---- torso: one lathe from pelvis to shoulders, flattened front-to-back
  const torso = new THREE.Group(); root.add(torso);
  torso.position.set(0, 0.64, 0.1); torso.rotation.x = 0.12;
  const body = new THREE.Mesh(latheGeo([[0, 0], [0.11, 0.015], [0.15, 0.07], [0.145, 0.14], [0.125, 0.21], [0.14, 0.3], [0.165, 0.37], [0.182, 0.42], [0.18, 0.46], [0.155, 0.495], [0.1, 0.515], [0, 0.522]]), C.suit);
  body.scale.z = 0.72; torso.add(body);
  const beltM = new THREE.Mesh(new THREE.TorusGeometry(0.128, 0.018, 8, 32), C.suitDark);
  beltM.rotation.x = Math.PI / 2; beltM.scale.set(1, 0.72, 1); beltM.position.y = 0.17; torso.add(beltM);
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.022, 8, 24), C.trim);
  collar.rotation.x = Math.PI / 2; collar.position.y = 0.5; torso.add(collar);
  // Andromeda badge on the chest
  const badge = new THREE.Mesh(new THREE.CircleGeometry(0.04, 24), new THREE.MeshBasicMaterial({
    map: canvasTex(128, 128, (g) => {
      g.fillStyle = '#1b1636'; g.beginPath(); g.arc(64, 64, 62, 0, 7); g.fill();
      g.strokeStyle = '#d8b25a'; g.lineWidth = 6; g.beginPath(); g.arc(64, 64, 58, 0, 7); g.stroke();
      g.save(); g.translate(64, 64); g.rotate(-0.5); g.scale(1, 0.45);
      g.strokeStyle = '#efe4c8'; g.lineWidth = 5;
      for (let arm = 0; arm < 2; arm++) { g.beginPath(); for (let a = 0; a < 9; a += 0.2) { const r = 4 + a * 5; g.lineTo(Math.cos(a + arm * Math.PI) * r, Math.sin(a + arm * Math.PI) * r); } g.stroke(); }
      g.fillStyle = '#fff6dd'; g.beginPath(); g.arc(0, 0, 8, 0, 7); g.fill(); g.restore();
    })
  }));
  badge.userData.noHatch = true;
  badge.position.set(-0.06, 0.37, -0.123); badge.rotation.y = Math.PI + 0.35; torso.add(badge);

  // seatbelt: he always wears it
  const belt = new Bone(root, 0.02, 0.02, 0.5, C.belt);
  const lap = new Bone(root, 0.022, 0.022, 0.34, C.belt);
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.05, 0.02), C.buckle); root.add(buckle);

  // ---- neck + head
  // neck: wider where it meets the shoulders, slimmer under the skull, a little throat bump
  const neck = new Bone(root, 0.07, 0.064, 0.2, C.skin, 0.004);   // the lower neck; its top slides inside the model's neck   // as sketched: from under the jaw, leaning back   // one smooth column; its top runs up inside the skull
  const adam = new THREE.Object3D();   // (the model has its own throat)
  const neckBase = sphere(0.06, C.skin, 1.25, 0.5, 0.95, 18, 12); root.add(neckBase);   // widens into the collar
  // shoulders: rounded deltoids where the arms join, and a sloping trapezius from neck to shoulder
  const delts = [-1, 1].map(() => { const d = sphere(0.05, C.suit, 1.0, 0.9, 1.0, 18, 12); root.add(d); return d; });
  const traps = [-1, 1].map(s => { const t = sphere(0.08, C.suit, 1.2, 0.3, 0.75, 18, 12); t.position.set(s * 0.09, 0.49, 0.0); t.rotation.z = -s * 0.3; torso.add(t); return t; });
  const head = new THREE.Group(); root.add(head);
  head.position.set(0, 1.25, 0.13);   // a shorter neck: the head sits closer to the shoulders
  // The head is ONE sculpted surface, not a smooth egg with features stuck on: a lathe for the
  // big alien cranium, then the face is pushed in and out with soft bumps and dents (eye
  // sockets, brow, cheekbones, nose, muzzle, lips, chin, jaw), so the features belong to it.
  const SKULL_OUTLINE = [[0.0, -0.243], [0.03, -0.239], [0.062, -0.222], [0.092, -0.19], [0.116, -0.135], [0.138, -0.07], [0.163, 0.0], [0.17, 0.035], [0.15, 0.065], [0.1, 0.085], [0, 0.095]];   // the face part (the 12:22 face), short on top
  // [x, y (head space), sigma x, sigma y, amount (+ out / - in)]; x > 0 entries are mirrored
  const FACE = [
    [0.036, 0.216, 0.036, 0.028, -0.018],   // eye sockets: shallow, so the brow doesn't overhang
    [0.085, 0.14, 0.03, 0.03, -0.009],      // hollow cheeks: a grown-up face, not a baby's
    [0.0, 0.16, 0.011, 0.009, 0.008],       // a tiny nose, just a small button
    [0.02, 0.153, 0.006, 0.008, 0.007],     // nose wings beside the nostrils
    [0.0, 0.126, 0.05, 0.034, 0.016],       // muzzle (the mouth area comes forward)
    [0.0, 0.135, 0.036, 0.0045, 0.005],      // upper lip
    [0.0, 0.12, 0.046, 0.003, -0.007],     // the line between the lips
    [0.0, 0.108, 0.03, 0.006, 0.007],       // lower lip
    [0.0, 0.09, 0.026, 0.008, -0.006],     // under the lower lip
    [0.03, 0.14, 0.007, 0.009, -0.002], [0.044, 0.122, 0.007, 0.009, -0.002],
    [0.165, 0.27, 0.03, 0.04, -0.008]       // temples
  ];
  const faceAt = (x, y) => {
    let d = 0;
    for (const [fx, fy, sx, sy, a] of FACE) for (const m of fx ? [-1, 1] : [1]) {
      const dx = (x - fx * m) / sx, dy = (y - fy) / sy; d += a * Math.exp(-0.5 * (dx * dx + dy * dy));
    }
    return d;
  };
  // The head is the union of two smooth volumes, blended where they meet:
  //  - the FACE: the lathe above (with the sculpted features), kept low and short on top;
  //  - the CRANIUM: an egg tipped back like the references (forehead slopes away, the skull runs
  //    up and back over the neck), wide at the temples.
  // Each vertex of a sphere is pushed out from a centre to where that union ends.
  const latheR = (() => { const pts = new THREE.SplineCurve(SKULL_OUTLINE.map(([r, y]) => V2(r, y))).getSpacedPoints(300);
    return (y) => { if (y < pts[0].y || y > pts[pts.length - 1].y) return -1;
      for (let i = 1; i < pts.length; i++) if (y <= pts[i].y) return lerp(pts[i - 1].x, pts[i].x, (y - pts[i - 1].y) / (pts[i].y - pts[i - 1].y)); return -1; }; })();
  const faceSDF0 = (x, yh, z0) => {           // < 0 inside the face volume (head space)
    const z = z0 + 0.28 * Math.max(0, 0.19 - yh);   // the lower face leans forward: the chin comes out
    const R = latheR(yh - 0.22); if (R < 0) return 1;
    const zz = z / 0.9, r = Math.hypot(x, zz);
    const front = THREE.MathUtils.smoothstep(-zz / Math.max(r, 1e-4), 0.15, 0.7);
    let RR = R + faceAt(x, yh) * front;
    if (zz < 0) RR *= 1 - 0.17 * THREE.MathUtils.smoothstep(yh, 0.205, 0.265) * front;   // hold the brow back: no ledge over the eyes
    return r - RR;
  };
  // the jaw's underside: a plane from the chin rising back to under the ear (Nejat's sketch),
  // so the neck meets the head behind the jaw, not under the chin
  const smin = (a, b, k) => { const h = THREE.MathUtils.clamp(0.5 + 0.5 * (b - a) / k, 0, 1); return lerp(b, a, h) - k * h * (1 - h); };
  const smax = (a, b, k) => -smin(-a, -b, k);
  // HEAD PROFILE from Nejat's purple sketch (side view, head space: [y, z], z < 0 = front).
  // Everything outside this outline is cut away. The front is left open so the face keeps its features.
  const PROFILE = [
    [0.25, -0.13], [0.30, -0.125], [0.35, -0.1], [0.39, -0.06], [0.42, 0.0], [0.435, 0.06], [0.44, 0.12],
    [0.43, 0.175], [0.415, 0.22], [0.385, 0.265], [0.35, 0.3], [0.31, 0.315], [0.27, 0.3], [0.23, 0.275],
    [0.2, 0.24], [0.17, 0.2], [0.14, 0.15], [0.115, 0.11],                       // back of the skull, down to the neck
    [0.1, 0.07], [0.09, 0.02], [0.08, -0.04], [0.07, -0.09], [0.068, -0.12], [0.076, -0.145], [0.09, -0.158],   // jaw line to the chin
    [0.09, -0.32], [0.25, -0.32]                                                  // (open in front)
  ];
  // the same outline closed just behind the face, for the cranium volume (the face lathe makes the front)
  const PROFILE_C = PROFILE.slice(0, -2).concat([[0.1, -0.12], [0.2, -0.12]]);
  const polySD = (py, pz, P = PROFILE) => {  // signed distance to an outline (< 0 inside)
    let d = 1e9, inside = false;
    for (let a = 0, b = P.length - 1; a < P.length; b = a++) {
      const [ay, az] = P[a], [by, bz] = P[b];
      if ((az > pz) !== (bz > pz) && py < (by - ay) * (pz - az) / (bz - az) + ay) inside = !inside;
      const ey = by - ay, ez = bz - az, t = THREE.MathUtils.clamp(((py - ay) * ey + (pz - az) * ez) / (ey * ey + ez * ez), 0, 1);
      d = Math.min(d, Math.hypot(py - ay - ey * t, pz - az - ez * t));
    }
    return inside ? -d : d;
  };
  // the cranium: that outline made round across (elliptic sections, narrower toward the jaw)
  const PC = [0.27, 0.1];
  const profileSDF = (x, yh, z) => {
    const W = lerp(0.075, 0.195, THREE.MathUtils.smoothstep(yh, 0.07, 0.26));
    const s = Math.sqrt(Math.max(0, 1 - (x / W) ** 2));
    if (s < 0.02) return Math.abs(x) - W;
    return polySD(PC[0] + (yh - PC[0]) / s, PC[1] + (z - PC[1]) / s, PROFILE_C) * s;
  };
  // FRONT outline (Nejat's white line): below the eyes the face narrows to a small rounded chin;
  // half-width by height, widening again toward the back of the head
  const FRONT_W = [[0.06, 0.0], [0.07, 0.035], [0.086, 0.055], [0.103, 0.073], [0.129, 0.097], [0.151, 0.11], [0.173, 0.12], [0.199, 0.13], [0.23, 0.2]];
  const frontW = (y) => {
    if (y <= FRONT_W[0][0]) return 0;
    for (let i = 1; i < FRONT_W.length; i++) if (y <= FRONT_W[i][0]) { const [y0, w0] = FRONT_W[i - 1], [y1, w1] = FRONT_W[i]; return lerp(w0, w1, (y - y0) / (y1 - y0)); }
    return 1;
  };
  const frontSD = (x, yh, z) => { const b = Math.max(0, z + 0.06); return Math.abs(x) - (frontW(yh) + b * b * 6); };   // widens smoothly toward the back
  const headSDF = (x, yh, z) => smax(smax(smin(faceSDF0(x, yh, z), profileSDF(x, yh, z), 0.04), polySD(yh, z), 0.008), frontSD(x, yh, z), 0.03);
  // The head is a sculpted model (a CC0 grey alien, head cut out, scaled and baked to head space
  // by tools in CLAUDE.md): skin, and the dark parts (eyes, nostrils, mouth) as a second mesh.
  const hb = HEAD_BIN, hn = new Uint32Array(hb, 0, 4), nv = hn[0];
  let o = 16;
  const hpos = new Float32Array(hb, o, nv * 3); o += nv * 12;
  const hnrm = new Int8Array(hb, o, nv * 4); o += nv * 4;
  const hidxS = new Uint16Array(hb, o, hn[1] * 3); o += hn[1] * 6;
  const hidxE = new Uint16Array(hb, o, hn[2] * 3);
  const headGeo = (idx) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(hpos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(hnrm, 4, true));   // (4th byte is padding; three reads xyz)
    g.setIndex(new THREE.BufferAttribute(idx, 1)); return g;
  };
  const nrm3 = new Float32Array(nv * 3); for (let k = 0; k < nv; k++) for (let c = 0; c < 3; c++) nrm3[k * 3 + c] = hnrm[k * 4 + c] / 127;
  const mkHead = (idx, mat) => { const g = headGeo(idx); g.setAttribute('normal', new THREE.BufferAttribute(nrm3, 3)); return new THREE.Mesh(g, mat); };
  const skull = mkHead(hidxS, C.skin); head.add(skull);
  const eyesMesh = mkHead(hidxE, C.eye); eyesMesh.userData.isEye = true; head.add(eyesMesh);
  // Face sampler: the first surface of the model seen from the front at head-space (x, y).
  const faceTris = [];
  for (const idx of [hidxS, hidxE]) for (let k = 0; k < idx.length; k += 3) {
    const a = idx[k], b = idx[k + 1], c = idx[k + 2];
    if (Math.max(hpos[a * 3 + 2], hpos[b * 3 + 2], hpos[c * 3 + 2]) > -0.03) continue;
    const ys = [hpos[a * 3 + 1], hpos[b * 3 + 1], hpos[c * 3 + 1]];
    if (Math.max(...ys) < 0.06 || Math.min(...ys) > 0.3) continue;
    faceTris.push(a, b, c);
  }
  const hitFace = (x, y) => {
    let best = null, bz = Infinity;
    for (let k = 0; k < faceTris.length; k += 3) {
      const a = faceTris[k] * 3, b = faceTris[k + 1] * 3, c = faceTris[k + 2] * 3;
      const ax = hpos[a], ay = hpos[a + 1], bx = hpos[b], by = hpos[b + 1], cx = hpos[c], cy = hpos[c + 1];
      if (x < Math.min(ax, bx, cx) || x > Math.max(ax, bx, cx) || y < Math.min(ay, by, cy) || y > Math.max(ay, by, cy)) continue;
      const d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy); if (Math.abs(d) < 1e-12) continue;
      const u = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / d, v = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / d, w = 1 - u - v;
      if (u < 0 || v < 0 || w < 0) continue;
      const z = u * hpos[a + 2] + v * hpos[b + 2] + w * hpos[c + 2];
      if (z >= bz) continue;
      bz = z;
      const n = [0, 1, 2].map(i => u * nrm3[a + i] + v * nrm3[b + i] + w * nrm3[c + i]), l = Math.hypot(...n) || 1;
      best = { z, n: n.map(q => q / l) };
    }
    return best;
  };
  // Eyelids: a skin sheet that lies on the model's almond eye. The upper lid comes down, the lower
  // comes up a little, and a thin dark line marks the edge. Fully open = hidden (the model's own look).
  function makeLid(s) {
    const NU = 28, NV = 14, RU = 6, RL = 3, OFF = 0.0016, seen = new Set(), pts = [];
    for (const v of hidxE) {
      if (seen.has(v)) continue; seen.add(v);
      const x = hpos[v * 3], y = hpos[v * 3 + 1], z = hpos[v * 3 + 2];
      if (s * x > 0.03 && y > 0.18 && y < 0.26 && z < -0.09) pts.push([x, y]);
    }
    const inner = pts.reduce((m, p) => s * p[0] < s * m[0] ? p : m), outer = pts.reduce((m, p) => s * p[0] > s * m[0] ? p : m);
    const L = Math.hypot(outer[0] - inner[0], outer[1] - inner[1]), ax = (outer[0] - inner[0]) / L, ay = (outer[1] - inner[1]) / L;
    const px = ax > 0 ? -ay : ay, py = ax > 0 ? ax : -ax;   // perpendicular, pointing up
    const q = pts.map(p => [((p[0] - inner[0]) * ax + (p[1] - inner[1]) * ay) / L, (p[0] - inner[0]) * px + (p[1] - inner[1]) * py]);
    const T = new Float32Array((NU + 1) * (NV + 1) * 6);
    for (let iu = 0; iu <= NU; iu++) {
      const u = iu / NU; let top = -Infinity, bot = Infinity;
      for (const [qu, qp] of q) if (Math.abs(qu - u) < 0.05) { top = Math.max(top, qp); bot = Math.min(bot, qp); }
      if (top === -Infinity) top = bot = 0;
      top += 0.0022; bot -= 0.0022;
      let last = null;
      for (let iv = 0; iv <= NV; iv++) {
        const p = top + (bot - top) * iv / NV, x = inner[0] + ax * u * L + px * p, y = inner[1] + ay * u * L + py * p;
        const h = hitFace(x, y) || last || { z: -0.13, n: [0, 0, -1] }; last = h;
        T.set([x, y, h.z - OFF, 0, 0, -1], (iu * (NV + 1) + iv) * 6);
      }
    }
    // smooth normals from the sheet itself (the eye's own normals are not usable for skin), facing out
    const G = (iu, iv, c) => T[(THREE.MathUtils.clamp(iu, 0, NU) * (NV + 1) + THREE.MathUtils.clamp(iv, 0, NV)) * 6 + c];
    const N = new Float32Array((NU + 1) * (NV + 1) * 3), du = new THREE.Vector3(), dv = new THREE.Vector3(), nn = new THREE.Vector3();
    for (let iu = 0; iu <= NU; iu++) for (let iv = 0; iv <= NV; iv++) {
      du.set(G(iu + 2, iv, 0) - G(iu - 2, iv, 0), G(iu + 2, iv, 1) - G(iu - 2, iv, 1), G(iu + 2, iv, 2) - G(iu - 2, iv, 2));
      dv.set(G(iu, iv + 2, 0) - G(iu, iv - 2, 0), G(iu, iv + 2, 1) - G(iu, iv - 2, 1), G(iu, iv + 2, 2) - G(iu, iv - 2, 2));
      nn.crossVectors(du, dv).normalize(); if (nn.z > 0) nn.negate();
      N.set([nn.x, nn.y, nn.z], (iu * (NV + 1) + iv) * 3);
    }
    for (let k = 0; k < N.length / 3; k++) T.set([N[k * 3], N[k * 3 + 1], N[k * 3 + 2]], k * 6 + 3);
    const rows = RU + RL + 2, nVerts = (NU + 1) * rows;
    const pos = new Float32Array(nVerts * 3), nrm = new Float32Array(nVerts * 3), index = [];
    const quad = (A, B, C, D, list) => s > 0 ? list.push(A, B, C, B, D, C) : list.push(A, C, B, B, C, D);   // wound to face out of the head
    for (let iu = 0; iu < NU; iu++) for (let r = 0; r < rows - 1; r++) {
      if (r === RU) continue;                                       // gap between the two lids
      const A = iu * rows + r, B = A + rows;
      if (r < RU) quad(A, B, A + 1, B + 1, index); else quad(A + 1, B + 1, A, B, index);   // the lower lid's rows run upward
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 3)); geo.setIndex(index);
    const skin = new THREE.Mesh(geo, C.skin); skin.userData.noInk = true; skin.frustumCulled = false; skin.visible = false; head.add(skin);
    const lPos = new Float32Array((NU + 1) * 6), lNrm = new Float32Array((NU + 1) * 6), lIdx = [];
    for (let iu = 0; iu < NU; iu++) { const A = iu * 2; quad(A, A + 2, A + 1, A + 3, lIdx); }
    const lGeo = new THREE.BufferGeometry();
    lGeo.setAttribute('position', new THREE.BufferAttribute(lPos, 3)); lGeo.setAttribute('normal', new THREE.BufferAttribute(lNrm, 3)); lGeo.setIndex(lIdx);
    const lash = new THREE.Mesh(lGeo, C.dark); lash.userData.noInk = true; lash.frustumCulled = false; lash.visible = false; head.add(lash);
    const put = (P, N, at, iu, w, lift = 0) => {
      const f = Math.min(NV - 1e-4, Math.max(0, w) * NV), i = Math.floor(f), k = f - i, o = (iu * (NV + 1) + i) * 6;
      for (let c = 0; c < 3; c++) {
        const n = T[o + 3 + c] + (T[o + 9 + c] - T[o + 3 + c]) * k;
        P[at + c] = T[o + c] + (T[o + 6 + c] - T[o + c]) * k + n * lift; N[at + c] = n;
      }
    };
    let prev = -1, prevTilt = 0;
    return (c, tilt = 0) => {
      if (Math.abs(c - prev) < 1e-3 && Math.abs(tilt - prevTilt) < 1e-3) return;
      prev = c; prevTilt = tilt;
      const on = c > 0.012; skin.visible = on; lash.visible = on; if (!on) return;
      const low = 1 - 0.21 * c;
      for (let iu = 0; iu <= NU; iu++) {
        const u = iu / NU, edge = Math.min(low + 0.005, 0.79 * c * (1 + tilt * (1 - 2 * u)));
        for (let r = 0; r <= RU; r++) put(pos, nrm, (iu * rows + r) * 3, iu, edge * r / RU);
        for (let r = 0; r <= RL; r++) put(pos, nrm, (iu * rows + RU + 1 + r) * 3, iu, 1 - (1 - low) * r / RL);
        put(lPos, lNrm, iu * 6, iu, edge - 0.035, 0.0004); put(lPos, lNrm, iu * 6 + 3, iu, edge + 0.025, 0.0004);
      }
      geo.attributes.position.needsUpdate = geo.attributes.normal.needsUpdate = true;
      lGeo.attributes.position.needsUpdate = lGeo.attributes.normal.needsUpdate = true;
    };
  }
  const lids = [makeLid(-1), makeLid(1)];
  const brows = [-1, 1].map(() => { const b = new THREE.Group(); head.add(b); b.userData.base = b.position.clone(); return b; });
  const lipL = new THREE.Group();
  // Mouth: a dark opening lying on the model's lips. Its top stays on the lip line (y .1025) and it
  // opens downward, like a jaw. Closed = hidden, so the model's own mouth shows.
  const MX = 16, MY = 12, MX0 = -0.04, MX1 = 0.04, MY0 = 0.07, MY1 = 0.112, mouthZ = new Float32Array((MX + 1) * (MY + 1));
  for (let j = 0, last = -0.145; j <= MY; j++) for (let i = 0; i <= MX; i++) {
    const h = hitFace(MX0 + (MX1 - MX0) * i / MX, MY0 + (MY1 - MY0) * j / MY); if (h) last = h.z; mouthZ[j * (MX + 1) + i] = last;
  }
  // the opening follows the face across, but sits just in front of the lower lip (the upper lip overhangs it)
  const lipFront = new Float32Array(MX + 1);
  for (let i = 0; i <= MX; i++) {
    let m = Infinity;
    for (let y = 0.083; y <= 0.1035; y += 0.001) { const h = hitFace(MX0 + (MX1 - MX0) * i / MX, y); if (h) m = Math.min(m, h.z); }
    lipFront[i] = m === Infinity ? -0.145 : m - 0.001;
  }
  const mouthSurf = (x) => {
    const fx = THREE.MathUtils.clamp((x - MX0) / (MX1 - MX0) * MX, 0, MX - 1e-4), i = Math.floor(fx), a = fx - i;
    return lipFront[i] * (1 - a) + lipFront[i + 1] * a;
  };
  const MN = 28, mPos = new Float32Array((MN + 1) * 3), mNrm = new Float32Array((MN + 1) * 3), mIdx = [];
  for (let k = 0; k <= MN; k++) mNrm[k * 3 + 2] = -1;
  for (let k = 0; k < MN; k++) mIdx.push(0, 1 + (k + 1) % MN, 1 + k);
  const mouthGeo = new THREE.BufferGeometry();
  mouthGeo.setAttribute('position', new THREE.BufferAttribute(mPos, 3)); mouthGeo.setAttribute('normal', new THREE.BufferAttribute(mNrm, 3)); mouthGeo.setIndex(mIdx);
  const mouthOpen = new THREE.Mesh(mouthGeo, C.dark); mouthOpen.userData.noInk = true; mouthOpen.frustumCulled = false; mouthOpen.visible = false; head.add(mouthOpen);
  const setMouth = (o) => {
    mouthOpen.visible = o > 0.02; if (!mouthOpen.visible) return;
    const hgt = 0.017 * o, a = 0.025 - 0.004 * o, cy = 0.1025 - hgt / 2;
    mPos.set([0, cy, mouthSurf(0) - 0.0012], 0);
    for (let k = 0; k < MN; k++) {
      const th = k / MN * Math.PI * 2, x = a * Math.cos(th), y = cy + hgt / 2 * Math.sin(th);
      mPos.set([x, y, mouthSurf(x) - 0.0012], (k + 1) * 3);
    }
    mouthGeo.attributes.position.needsUpdate = true;
  };

  // ---- arms: long and thin, three long fingers and a thumb, resting on the armrests
  // joints use the suit itself at the limb's own radius: elbows read as fabric folds, not ball joints
  const arms = [0, 1].map(() => new Limb(root, 0.3, 0.29, [0.05, 0.035, 0.027], C.suit, C.suit, 0.008, 1.0));
  const hands = [0, 1].map(i => makeHand(root, C.skin, { palm: 0.04, len: 0.11, r: 0.011, count: 3, curl: 0.9, mirror: i === 1 }));
  const cuffs = [0, 1].map(() => { const c = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.01, 6, 16), C.trim); root.add(c); return c; });
  // ---- legs and boots
  const legs = [0, 1].map(() => new Limb(root, 0.45, 0.53, [0.065, 0.045, 0.036], C.suit, C.suit, 0.01, 1.0));
  const boots = [0, 1].map(() => {
    const b = new THREE.Group(); root.add(b);
    const shoe = sphere(0.06, C.boot, 0.85, 0.6, 1.6); shoe.position.set(0, 0.03, -0.05); b.add(shoe);
    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.02, 0.2), C.belt); sole.position.set(0, 0.0, -0.05); b.add(sole);
    return b;
  });

  const gaze = new Gaze(root, head, { speed: 3, bias: -0.12 });
  const eatPiece = new THREE.Mesh(new THREE.IcosahedronGeometry(0.032, 0), toon(0xffd36b, { kind: 'plastic' })); eatPiece.visible = false; root.add(eatPiece);
  const state = { eatT: 0, lid: -0.85, lidTarget: -0.85, blink: 0, nextBlink: 2, talkUntil: -1, moodUntil: -1, t: 0,
    brow: 0.25, browTarget: 0.25,          // -1 weary frown, +1 raised
    act: null, actT: 0, nextAct: 5,  // little Squidward-ish business: sigh, eye-roll, head tilt
    roll: 0, slump: 0, lift: 0 };

  function update(t, dt) {
    state.t = t;
    // talking: syllable-ish rhythm from two sine waves; mood timers fall back to neutral
    const talking = t < state.talkUntil;
    const syl = talking ? Math.max(0, Math.sin(t * 13) * 0.6 + Math.sin(t * 7.3) * 0.5) : 0;
    state.mouth = damp(state.mouth || 0, talking ? 0.15 + syl * 0.85 : (state.mouthRest || 0), 20, dt);
    setMouth(state.mouth);
    if (state.moodUntil > 0 && t > state.moodUntil) { state.lidTarget = -0.85; state.browTarget = 0.25; state.moodUntil = -1; state.lidTiltTarget = 0; state.shock = 0; state.mouthRest = 0; }
    // ---- idle business: every few seconds he does something small and weary
    state.nextAct -= dt;
    if (!state.act && state.nextAct < 0 && !talking) {
      const r = rand(); state.act = r < 0.35 ? 'tilt' : r < 0.65 ? 'nod' : r < 0.85 ? 'sigh' : 'roll'; state.actT = 0;   // mostly calm and attentive; dry, not grumpy
    }
    let roll = Math.sin(t * 0.23) * 0.03, slump = 0, lift = 0, lidAdd = 0, browAdd = 0, look = 0;
    if (state.act) {
      state.actT += dt; const k = state.actT, ss = THREE.MathUtils.smoothstep;
      if (state.act === 'sigh') {          // breathe in (shoulders and head up), then sag out
        const up = ss(k, 0, 1.0) * (1 - ss(k, 1.2, 2.0)), down = ss(k, 1.2, 2.0) * (1 - ss(k, 3.2, 4.2));
        lift = up * 0.025 - down * 0.01; slump = down * 0.04 - up * 0.02; lidAdd = down * 0.2; browAdd = up * 0.4;   // a small, patient sigh
        if (k > 4.2) state.act = null;
      } else if (state.act === 'roll') {   // eyes up to the ceiling, lids heavy, a slow head turn
        const e = ss(k, 0, 0.5) * (1 - ss(k, 1.6, 2.2));
        look = e * 0.6; lidAdd = e * 0.15; browAdd = e * 0.5; roll += e * 0.05;
        if (k > 2.2) state.act = null;
      } else if (state.act === 'nod') {    // a small "hm." nod
        const e = ss(k, 0, 0.35) * (1 - ss(k, 0.5, 1.0));
        slump = e * 0.06; browAdd = e * 0.2;
        if (k > 1.2) state.act = null;
      } else {                             // a curious head tilt, brows up a little: quietly interested
        const e = ss(k, 0, 1.0) * (1 - ss(k, 2.8, 3.8));
        roll += e * 0.13 * (Math.sin(t * 0.1) > 0 ? 1 : -1); browAdd = e * 0.45; lidAdd = -e * 0.15;
        if (k > 3.8) state.act = null;
      }
      if (!state.act) state.nextAct = 6 + rand() * 8;
    }
    state.roll = damp(state.roll, roll, 4, dt); state.slump = damp(state.slump, slump, 4, dt); state.lift = damp(state.lift, lift, 5, dt);
    state.brow = damp(state.brow, state.browTarget + browAdd, 6, dt);
    state.lidAdd = damp(state.lidAdd || 0, lidAdd, 6, dt);
    const breath = Math.sin(t * 1.3) * 0.5 + 0.5;
    torso.scale.set(1 + breath * 0.012, 1 + breath * 0.012, 1 + breath * 0.03);
    torso.rotation.x = 0.12 + state.slump;                                   // slouches forward when weary
    const sh = 1.1 + breath * 0.006 + state.lift;
    const shoulders = [V(-0.185, sh, 0.15), V(0.185, sh, 0.15)];

    const neckTop = V(0, 0.045, 0.049).applyQuaternion(head.quaternion).add(head.position);   // well inside the skull: no visible joint   // into the back underside of the skull (behind the jaw)
    neck.set(V(0, 1.07, 0.2), neckTop);
    neckBase.position.set(0, 1.11, 0.2);
    neck.mesh.visible = false; neckBase.visible = false;   // the model's own neck runs down to the collar
    adam.position.lerpVectors(V(0, 1.07, 0.2), neckTop, 0.45).add(V(0, 0, -0.04));
    delts.forEach((d, i) => d.position.copy(shoulders[i]).add(V(i ? 0.01 : -0.01, 0.01, 0)));
    gaze.update(dt);
    torso.rotation.y = gaze.yaw * 0.2;
    head.rotation.x += state.slump * 1.2 - look * 0.15;                       // head hangs with the slump; lifts for an eye-roll
    head.rotation.z = state.roll;
    head.position.set(0, 1.25 + state.lift * 0.8 - state.slump * 0.25, 0.13 - state.slump * 0.4);
    state.shockK = damp(state.shockK || 0, state.shock || 0, 14, dt);          // shocked: the head jerks up and back
    if (state.shockK > 1e-3) { head.position.y += state.shockK * 0.008; head.position.z += state.shockK * 0.014; head.rotation.x -= state.shockK * 0.08; }
    brows.forEach((b, i) => {
      const s = i ? 1 : -1;
      b.position.copy(b.userData.base); b.position.y += state.brow * 0.012;
      b.rotation.z = s * state.brow * 0.14;                                  // rest: level and calm; +: raised, -: a frown
    });

    belt.set(V(-0.15, 1.1, 0.03), V(0.14, 0.75, -0.06));
    lap.set(V(-0.17, 0.72, -0.05), V(0.17, 0.72, -0.05));
    buckle.position.set(0.0, 0.72, -0.085);

    state.eatT = Math.max(0, state.eatT - dt);
    const tapOn = Math.sin(t * 0.6) > 0.5;          // an impatient finger tap, now and then
    for (let i = 0; i < 2; i++) {
      const s = i ? 1 : -1;
      // elbows bend down and back (not outward), so the arms stay inside the seat
      // forearms on the desk, hands flat near the touch strips (elbows out and down)
      const rest = V(s * 0.21, 1.0, -0.42);
      if (i === 1 && state.eatT > 0) {               // takes a snack to his mouth without looking away
        const k = 1 - state.eatT / 1.5, up = THREE.MathUtils.smoothstep(k, 0.05, 0.35) * (1 - THREE.MathUtils.smoothstep(k, 0.62, 0.95));
        head.updateWorldMatrix(true, false);
        rest.lerp(root.worldToLocal(head.localToWorld(V(0.02, 0.1, -0.24))), up);
        eatPiece.visible = k < 0.42; eatPiece.position.copy(rest);
      } else if (i === 1) eatPiece.visible = false;
      const end = arms[i].update(shoulders[i], rest, V(s * 0.7, -0.5, 0.2));
      const handDir = V(-s * 0.15, -0.12, -1).normalize();
      hands[i].place(end, handDir, Math.PI);   // palm down on the desk
      hands[i].curl(0.45);
      if (i === 1 && tapOn) hands[i].curl(0.45 - Math.max(0, Math.sin(t * 9)) * 0.7, 1);
      cuffs[i].position.copy(end); cuffs[i].quaternion.setFromUnitVectors(V(0, 0, 1), arms[i].dir);
    }
    for (let i = 0; i < 2; i++) {
      const s = i ? 1 : -1;
      const end = legs[i].update(V(s * 0.085, 0.69, 0.05), V(s * 0.12, 0.1, -0.5), V(0, 0.3, -1));
      boots[i].position.set(end.x, 0.0, end.z);
    }

    // eyelids: 0 = half-lidded (neutral), 1 = closed, -1 = wide open (something went wrong)
    state.nextBlink -= dt;
    if (state.nextBlink < 0) { state.blink = 0.18; state.nextBlink = 2.5 + rand() * 4; }
    state.blink = Math.max(0, state.blink - dt);
    state.lid = damp(state.lid, state.lidTarget, 8, dt);
    const l = state.blink > 0 ? 1 : Math.min(1, state.lid + state.lidAdd);
    const closed = state.holdClosed ? 1 : THREE.MathUtils.clamp((l + 0.85) / 1.85, 0, 1);   // neutral (-0.85) = fully open
    state.lidC = state.holdClosed ? 1 : damp(state.lidC || 0, closed, state.blink > 0 ? 55 : 24, dt);
    state.lidTilt = damp(state.lidTilt || 0, state.lidTiltTarget || 0, 8, dt);   // + = inner ends lower (a flat, unimpressed look)
    for (const setLid of lids) setLid(state.lidC < 0.012 ? 0 : state.lidC, state.lidTilt);
  }
  const api = {
    name: 'andre', root, head, gaze, state, update, eyeHeight: () => root.localToWorld(V(0, 1.47, 0.09)),
    forehead: () => { head.updateWorldMatrix(true, false); return head.localToWorld(V(0, 0.27, -0.16)); },
    eat() { state.eatT = 1.5; },
    say(seconds = 2.5) { state.talkUntil = state.t + seconds; },
    // expressions: his lids do the acting
    shocked(seconds = 2.5) { state.lidTarget = -1; state.browTarget = 1; state.lidTiltTarget = 0; state.shock = 1; state.mouthRest = 0.5; state.moodUntil = state.t + seconds; },
    annoyed(seconds = 3) { state.lidTarget = -0.05; state.browTarget = -0.8; state.lidTiltTarget = 0.4; state.shock = 0; state.mouthRest = 0; state.moodUntil = state.t + seconds; },
    neutral() { state.lidTarget = -0.85; state.browTarget = 0.25; state.lidTiltTarget = 0; state.shock = 0; state.mouthRest = 0; state.moodUntil = -1; state.eatT = 0; }
  };
  return api;
}

// ============================================================ BOTCH
function compoundEyeTexture() {
  return canvasTex(256, 256, (g, w, h) => {
    const grd = g.createRadialGradient(w * 0.4, h * 0.35, 10, w / 2, h / 2, w * 0.6);
    grd.addColorStop(0, '#3c3a52'); grd.addColorStop(0.6, '#1c1b28'); grd.addColorStop(1, '#0c0b12');
    g.fillStyle = grd; g.fillRect(0, 0, w, h);
    const R = 14, dx = R * Math.sqrt(3), dy = R * 1.5;   // fewer, bigger facets: they're small eyes now
    g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 2;
    for (let row = -1; row < h / dy + 1; row++) for (let col = -1; col < w / dx + 1; col++) {
      const cx = col * dx + (row % 2 ? dx / 2 : 0), cy = row * dy;
      g.beginPath();
      for (let k = 0; k < 6; k++) { const a = Math.PI / 6 + k * Math.PI / 3; g.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R); }
      g.closePath(); g.stroke();
    }
  });
}
// ladybird wing cases: orange with irregular black spots (the same pattern on both: it's one sphere map)
// wing cases: purple, with darker veins running down them and a pale edge band (not a ladybird)
function elytraTexture() {
  return canvasTex(512, 256, (g, w, h) => {
    const grd = g.createLinearGradient(0, 0, 0, h);
    grd.addColorStop(0, '#d9c8ff'); grd.addColorStop(0.5, '#ffffff'); grd.addColorStop(1, '#bba6f0');
    g.fillStyle = grd; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(40,20,70,0.55)'; g.lineWidth = 5; g.lineCap = 'round';
    for (let i = 0; i < 14; i++) {        // veins, top to bottom, wobbling a little
      const x0 = (i + 0.5) / 14 * w; g.beginPath(); g.moveTo(x0, h * 0.08);
      for (let y = h * 0.08; y < h * 0.92; y += 12) g.lineTo(x0 + Math.sin(y * 0.05 + i) * 6, y);
      g.stroke();
    }
    g.fillStyle = 'rgba(40,20,70,0.6)';
    for (let i = 0; i < 9; i++) { g.beginPath(); g.ellipse((i + 0.3) / 9 * w, h * (0.3 + (i % 3) * 0.17), 9, 14, 0, 0, 7); g.fill(); }   // small dark pits
  });
}

export function makeBotch(seat) {
  const eyeTex = compoundEyeTexture();
  // Ladybird-ish: a slim dark slate body, a big orange spotted dome of wing cases on his back,
  // thin jointed limbs with hooked claws, small eyes and long feelers.
  const C = {
    shell: toon(0x7c7aa6, { kind: 'chitin' }), shellDark: toon(0x4a4766, { kind: 'chitin' }),
    wing: toon(0xb27cf5, { kind: 'chitin', map: elytraTexture() }), hair: toon(0x1c1a26, { kind: 'chitin' }), belly: toon(0x9c97c4, { kind: 'chitin' }),
    face: toon(0x8a84b4, { kind: 'chitin' }),
    eye: toon(0x3a3550, { kind: 'eye', map: eyeTex }), mouth: toon(0x1a1222, { kind: 'skin' }),
    tongue: toon(0xd85a78, { kind: 'skin' }), limb: toon(0x7c7aa6, { kind: 'chitin' }), claw: toon(0x2a2638, { kind: 'chitin' }),
    book: toon(0x3f6fb0, { kind: 'fabric' }), pencil: toon(0xffd34a, { kind: 'wood' })
  };
  const root = new THREE.Group();
  seat.updateWorldMatrix(true, false); seat.getWorldPosition(root.position); seat.getWorldQuaternion(root.quaternion);   // seats live in the cockpit group

  // ---- body: a ribbed abdomen (plates), a narrow thorax, the wing-case dome on the back
  const torso = new THREE.Group(); root.add(torso);
  torso.position.set(0, 1.0, 0.12); torso.rotation.x = -0.28;   // hunched forward, like the reference
  for (let i = 0; i < 6; i++) {        // belly plates, widest in the middle
    const f = i / 5, r = 0.15 + Math.sin(f * Math.PI) * 0.05;
    const p = sphere(r, C.belly, 1.1, 0.5, 0.85, 28, 14);
    p.position.set(0, -0.24 + i * 0.085, -0.02); torso.add(p);
  }
  const thorax = sphere(0.15, C.shell, 1.25, 0.85, 1.0, 28, 18); thorax.position.set(0, 0.34, 0.0); torso.add(thorax);
  const collarPlate = sphere(0.13, C.shellDark, 1.3, 0.35, 1.05, 24, 12); collarPlate.position.set(0, 0.43, 0.02); torso.add(collarPlate);
  const wings = new THREE.Group(); wings.position.set(0, 0.08, 0.17); wings.rotation.x = 0.12; torso.add(wings);
  for (const s of [-1, 1]) {   // two halves of the dome, a dark seam between them
    const w = sphere(0.3, C.wing, 0.66, 1.18, 0.66, 32, 22);
    w.position.set(s * 0.13, 0, -0.02); w.rotation.set(0, s * 0.12, s * 0.05); wings.add(w);
  }
  const seam = new THREE.Mesh(taperGeo(0.012, 0.01, 0.62, 0, 8), C.shellDark); seam.position.set(0, -0.32, 0.18); seam.rotation.x = 0.05; wings.add(seam);
  const neck = new Bone(root, 0.055, 0.045, 0.14, C.shellDark);

  // ---- head: small, dark, a little long in the face; small compound eyes, brow ridge, mandibles
  const head = new THREE.Group(); root.add(head);
  head.position.set(0, 1.5, -0.06);
  const skull = sphere(0.17, C.shell, 1.05, 1.0, 1.2, 36, 24); skull.position.set(0, 0.16, -0.02); head.add(skull);
  const clypeus = sphere(0.08, C.face, 1.3, 0.8, 0.7); clypeus.position.set(0, 0.075, -0.19); head.add(clypeus);
  for (const s of [-1, 1]) { const ch = sphere(0.05, C.shell, 1, 0.9, 0.9); ch.position.set(s * 0.11, 0.07, -0.13); head.add(ch); }
  const eyes = [], lids = [];
  for (const s of [-1, 1]) {
    const eye = sphere(0.055, C.eye, 1, 1.1, 0.85, 28, 18);
    eye.position.set(s * 0.095, 0.19, -0.165); eye.rotation.y = s * 0.45; eye.userData.isEye = true; head.add(eye);
    eyes.push(eye);
    const glint = sphere(0.011, glow(0xffffff), 1, 1, 1, 8, 6); glint.userData.noHatch = true;   // a wet highlight
    glint.position.set(s * 0.085, 0.215, -0.212); head.add(glint);
    const lidPivot = new THREE.Group(); lidPivot.position.copy(eye.position); lidPivot.rotation.y = s * 0.45;
    lidPivot.scale.set(1, 1.1, 0.85); head.add(lidPivot);
    const lid = new THREE.Mesh(new THREE.SphereGeometry(0.06, 28, 12, 0, Math.PI * 2, 0, Math.PI / 2), C.shellDark);
    lidPivot.add(lid); lids.push(lidPivot);
  }
  const brows = [-1, 1].map(s => {   // the brow ridge over each eye
    const b = new THREE.Mesh(taperGeo(0.02, 0.012, 0.085, 0, 12), C.shellDark);
    b.position.set(s * 0.05, 0.255, -0.185); b.rotation.z = s * (Math.PI / 2 + 0.25); head.add(b); return b;
  });
  // grin: a dark mouth under the face plate, with a tongue; mandibles either side
  const grin = new THREE.Mesh(new THREE.SphereGeometry(0.06, 24, 12, 0, Math.PI * 2, Math.PI * 0.55, Math.PI * 0.45), C.mouth);
  const mandibles = [];
  grin.scale.set(1.2, 0.55, 0.5); grin.position.set(0, 0.06, -0.235); grin.rotation.x = -0.25; head.add(grin);
  const tongue = sphere(0.024, C.tongue, 1.4, 0.4, 0.7); tongue.position.set(0.006, 0.035, -0.25); head.add(tongue);
  for (const s of [-1, 1]) { // hooked mandibles
    const m = new THREE.Group(); m.position.set(s * 0.075, 0.03, -0.21); head.add(m);
    const mm = new THREE.Mesh(taperGeo(0.014, 0.004, 0.07, 0, 8), C.claw); mm.rotation.set(-1.2, 0, 0); m.add(mm);
    m.rotation.set(0, 0, s * 0.7); mandibles.push(m);
  }
  // pencil tucked behind the right feeler
  const pencil = new THREE.Group(); pencil.position.set(0.14, 0.27, 0.0); pencil.rotation.set(0.2, 0.3, -1.1); head.add(pencil);
  const pb = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.16, 6), C.pencil); pencil.add(pb);
  const ptip = new THREE.Mesh(new THREE.ConeGeometry(0.011, 0.03, 6), C.mouth); ptip.position.y = -0.095; ptip.rotation.x = Math.PI; pencil.add(ptip);
  // feelers: long, thin, many small segments with little knuckles, curving forward like a real
  // insect's. Each joint carries a share of the bend, so the whole feeler flexes, not just a hinge.
  const N_ANT = 9;
  const ant = [-1, 1].map(s => {
    const base = new THREE.Group(); base.position.set(s * 0.055, 0.29, -0.13); base.rotation.set(-0.35, 0, -s * 0.3); head.add(base);
    const knob = sphere(0.016, C.shellDark, 1, 1, 1, 10, 8); base.add(knob);
    const joints = []; let parent = base;
    for (let k = 0; k < N_ANT; k++) {
      const f = k / N_ANT, len = k === 0 ? 0.06 : 0.034;
      const r0 = 0.011 * (1 - f * 0.6), r1 = 0.011 * (1 - (f + 1 / N_ANT) * 0.6);
      const j = new THREE.Group(); if (k) j.position.y = k === 1 ? 0.06 : 0.034; parent.add(j);
      j.add(new THREE.Mesh(taperGeo(r0, r1, len, 0, 6), C.shellDark));
      if (k) { const kn = sphere(r0 * 1.25, C.shellDark, 1, 1, 1, 8, 6); j.add(kn); }
      joints.push(j); parent = j;
    }
    return { base, joints, s, vel: 0, ang: 0 };
  });

  // ---- four thin arms with knobbly joints, and hooked three-clawed hands
  const mkArm = () => new Limb(root, 0.3, 0.31, [0.04, 0.028, 0.024], C.limb, C.shellDark, 0.004, 1.35);   // long and thin
  const arms = { ul: mkArm(), ur: mkArm(), ll: mkArm(), lr: mkArm() };
  const hands = {};
  for (const key in arms) hands[key] = makeHand(root, C.claw, { palm: 0.034, len: 0.11, r: 0.009, count: 3, spread: 0.9, curl: 1.0, mirror: key[1] === 'r' });

  // notebook of Fascinating Things, held by the lower hands
  const book = new THREE.Group(); root.add(book);
  book.position.set(0, 0.97, -0.4); book.rotation.x = -1.0;
  const cover = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.24, 0.03), C.book); book.add(cover);
  const page = new THREE.Mesh(new THREE.PlaneGeometry(0.31, 0.21), new THREE.MeshBasicMaterial({
    map: canvasTex(256, 176, (g) => {
      g.fillStyle = '#f3ead2'; g.fillRect(0, 0, 256, 176);
      g.fillStyle = '#2a2233'; g.font = 'bold 22px "Bradley Hand", "Segoe Print", "Marker Felt", sans-serif';
      g.fillText('FASCINATING', 20, 40); g.fillText('THINGS #312', 20, 70);
      g.strokeStyle = '#2a2233'; g.lineWidth = 2;
      for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(20, 100 + i * 18); g.lineTo(200 - i * 25, 100 + i * 18); g.stroke(); }
    })
  }));
  page.userData.noHatch = true; page.position.z = 0.017; book.add(page);

  // the snack bowl: held in the lower left hand, the upper right hand keeps going back to it
  const bowlG = new THREE.Group(); bowlG.visible = false; root.add(bowlG);
  const bowlM = toon(0xe8873a, { kind: 'plastic' }), snackC = [0x9c5cff, 0x5ce0a0, 0xffd36b].map(c => toon(c, { kind: 'plastic' }));
  const bowlMesh = new THREE.Mesh(new THREE.SphereGeometry(0.15, 24, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), new THREE.MeshToonMaterial());
  bowlMesh.material = bowlM.clone(); bowlMesh.material.side = THREE.DoubleSide; bowlMesh.material.userData = { ...bowlM.userData }; bowlG.add(bowlMesh);
  for (let i = 0; i < 9; i++) {
    const r = 0.035 + (i % 3) * 0.028;
    const sn = new THREE.Mesh(new THREE.IcosahedronGeometry(0.036, 0), snackC[i % 3]);
    sn.position.set(Math.cos(i * 2.4) * r, -0.035 + (i % 2) * 0.022, Math.sin(i * 2.4) * r); sn.rotation.set(i, i * 2, 0); bowlG.add(sn);
  }
  const bite = new THREE.Mesh(new THREE.IcosahedronGeometry(0.03, 0), snackC[2]); bite.visible = false; root.add(bite);

  // ---- long thin legs, knobbly knees, clawed feet
  const legs = [0, 1].map(() => { const l = new Limb(root, 0.4, 0.55, [0.05, 0.034, 0.028], C.limb, C.shellDark, 0.006, 1.35); return l; });
  const feet = [0, 1].map(() => {
    const f = new THREE.Group(); root.add(f);
    const pad = sphere(0.04, C.shellDark, 1, 0.7, 1.2, 12, 8); f.add(pad);
    for (const a of [-0.5, 0, 0.5]) {  // three hooked toes, splayed forward
      const toe = new THREE.Group(); toe.position.set(0, 0, -0.02); toe.rotation.set(-Math.PI / 2 - 0.3, a, 0); f.add(toe);
      toe.add(new THREE.Mesh(taperGeo(0.011, 0.003, 0.1, 0, 6), C.claw));
    }
    return f;
  });

  const gaze = new Gaze(root, head, { speed: 5, yawMax: 1.3, bias: -0.14 });
  const state = { point: 0, pointTarget: 0, blink: 0, nextBlink: 1.5, droop: 0, droopTarget: 0, hum: 0, brow: 0, talkUntil: -1, moodUntil: -1, excited: false, t: 0, snackK: 0, snackTarget: 0, tossT: 0 };
  const P = { ul: V(-0.19, 1.33, -0.04), ur: V(0.19, 1.33, -0.04), ll: V(-0.2, 1.14, -0.03), lr: V(0.2, 1.14, -0.03) };   // hunched: shoulders forward

  function update(t, dt) {
    state.t = t;
    // talking: the grin opens and the mandibles flap with each syllable
    const talking = t < state.talkUntil;
    const syl = talking ? Math.max(0, Math.sin(t * 15) * 0.6 + Math.sin(t * 8.1) * 0.5) : 0;
    state.snackK = damp(state.snackK, state.snackTarget, 7, dt);
    state.tossT = Math.max(0, state.tossT - dt);
    const sn = state.snackK, feed = (t * 0.42) % 1;                  // one handful every 2.4 s
    const chew = sn > 0.5 && !talking && (feed > 0.47 || feed < 0.04) ? Math.max(0, Math.sin(t * 21)) * 0.75 : 0;
    const open = damp(grin.scale.y / 0.55 - 1, talking ? 0.3 + syl * 1.2 : chew, 20, dt);
    grin.scale.y = 0.55 * (1 + open);
    tongue.position.y = 0.035 - open * 0.02;
    mandibles.forEach((m, i) => m.rotation.z = (i ? 1 : -1) * (0.55 + open * 0.35));
    if (state.moodUntil > 0 && t > state.moodUntil) { state.excited = false; state.moodUntil = -1; }
    const breath = Math.sin(t * 1.1) * 0.5 + 0.5;
    torso.scale.set(1 + breath * 0.02, 1 + breath * 0.025, 1 + breath * 0.02);
    const bob = Math.sin(t * 2.2) * 0.012 * (0.4 + state.hum);
    head.position.y = 1.5 + bob + breath * 0.008;
    neck.set(V(0, 1.38, 0.02), V(0, head.position.y + 0.06, -0.04));
    gaze.update(dt);
    head.rotation.z = Math.sin(t * 1.6) * 0.12 * state.hum;     // swaying to the music
    torso.rotation.y = gaze.yaw * 0.2;

    // blink: compound eyes "squash"; brows lift when he's excited (pointing)
    state.nextBlink -= dt;
    if (state.nextBlink < 0) { state.blink = 0.14; state.nextBlink = 2 + rand() * 3.5; }
    state.blink = Math.max(0, state.blink - dt);
    // lids: +1.55 tucked away (eyes wide open), ~0 = half closed, -1.5 = closed
    const lidAngle = state.blink > 0 ? -1.5 : 1.55 - state.droop * 1.65;
    lids.forEach(l => l.rotation.x = damp(l.rotation.x, lidAngle, state.blink > 0 ? 40 : 8, dt));
    state.brow = damp(state.brow, state.excited ? 1.3 : state.pointTarget, 6, dt);
    if (state.excited) state.pointTarget = 1;
    brows.forEach((b, i) => { b.position.y = 0.255 + state.brow * 0.025; b.rotation.z = (i ? 1 : -1) * (Math.PI / 2 + 0.25 - state.brow * 0.25); });

    // antennae: spring toward a rest angle; they droop when he's moved by music
    state.droop = damp(state.droop, state.droopTarget, 3, dt);
    for (const a of ant) {
      const target = Math.sin(t * 1.7 + a.s) * 0.12 + state.droop * 0.9 - gaze.yaw * 0.3 * a.s;
      a.vel += ((target - a.ang) * 40 - a.vel * 5) * dt;
      a.ang += a.vel * dt;
      a.joints.forEach((j, k) => { j.rotation.x = (k ? -0.07 : 0) + a.ang / N_ANT; });   // gentle forward curve + spring
      a.base.rotation.x = -0.35 + state.droop * 0.5;
    }

    // lower hands hold the notebook, or (Scene 2) the snack bowl
    const tossK = state.tossT > 0 ? Math.sin(Math.PI * (1 - state.tossT / 0.8)) : 0, tossY = tossK * 0.13;
    for (const key of ['ll', 'lr']) {
      const s = key === 'll' ? -1 : 1;
      const tg = V(s * 0.17, 0.97, -0.4);
      if (key === 'll') tg.lerp(V(-0.14, 1.2 + tossY, -0.34), sn);          // cradles the bowl under his chin, clear of the yoke
      else tg.lerp(V(0.23 + tossK * 0.03, 0.99 + tossK * 0.42, -0.31 - tossK * 0.1), sn);   // rests, or grabs at the air
      const end = arms[key].update(P[key], tg, V(s, -0.6, 0.2));
      hands[key].place(end, key === 'll' && sn > 0.5 ? V(0.45, 0.72, -0.5).normalize() : V(-s * 0.6, 0.3, -0.6).normalize());
      if (key === 'll') hands[key].curl(0.9 - sn * 0.45);
    }
    book.visible = sn < 0.5; bowlG.visible = sn >= 0.5;
    bowlG.position.set(-0.13, 1.31 + tossY, -0.37);
    bowlG.rotation.set(-0.12 + tossK * 0.6, tossK * 3, tossK * 0.5);
    // upper left hand rests on the armrest
    {
      // on the yoke if there is one (it's his to drive), else on the armrest
      const grip = seat.userData.grip;
      const tgt = grip ? root.worldToLocal(grip.getWorldPosition(new THREE.Vector3())) : V(-0.5, 1.02, -0.2);
      const end = arms.ul.update(P.ul, tgt, V(-0.4, -0.5, 0.4));
      hands.ul.place(end, grip ? arms.ul.dir.clone() : V(0, -0.3, -1).normalize(), grip ? Math.PI / 2 : Math.PI);
      hands.ul.curl(grip ? 1.45 : 0.9);   // claws wrap round the grip
    }
    // upper right: chin-scratch while thinking, or pointing out of the window
    state.point = damp(state.point, state.pointTarget, 4, dt);
    {
      const think = V(0.13, 1.6 + Math.sin(t * 6) * 0.01, -0.26);
      const tgt = think.lerp(V(0.45, 1.75, -0.62), state.point);
      let inHand = false;
      if (sn > 0.01) {                               // bowl, mouth, chew, bowl...
        head.updateWorldMatrix(true, false);
        const atBowl = V(-0.11, 1.33 + tossY, -0.38), atMouth = root.worldToLocal(head.localToWorld(V(0.015, 0.05, -0.27)));
        const wait = V(0.15, 1.33, -0.34), sm = THREE.MathUtils.smoothstep;
        const e = feed < 0.2 ? wait.clone().lerp(atBowl, sm(feed, 0, 0.2))
          : feed < 0.42 ? atBowl.clone().lerp(atMouth, sm(feed, 0.24, 0.42))
          : feed < 0.56 ? atMouth : atMouth.clone().lerp(wait, sm(feed, 0.56, 0.8));
        tgt.lerp(e, sn); inHand = sn > 0.5 && feed > 0.2 && feed < 0.46;
      }
      const end = arms.ur.update(P.ur, tgt, V(0.8, -0.6, 0.3));
      const pointing = state.point > 0.5 && sn < 0.5;
      hands.ur.place(end, pointing ? V(0.3, 0.3, -1).normalize() : sn > 0.5 ? arms.ur.dir.clone() : V(-0.5, 0.6, -0.5).normalize());
      hands.ur.curl(sn > 0.5 ? 0.9 : 1.2);
      if (pointing) hands.ur.curl(0.05, 1);
      bite.visible = inHand; if (inHand) bite.position.copy(end).addScaledVector(arms.ur.dir, 0.075);
    }
    // legs (short, so the feet dangle and swing a bit)
    for (let i = 0; i < 2; i++) {
      const s = i ? 1 : -1;
      const swing = Math.sin(t * 2 + i * Math.PI) * 0.04 * (0.3 + state.hum);
      // hips sit above the cushion and the thighs lie on it; the knees bend over its front edge
      const end = legs[i].update(V(s * 0.17, 0.8, -0.05), V(s * 0.21, 0.24, -0.62 + swing), V(0, 1.2, -0.6));
      feet[i].position.set(end.x, end.y - 0.02, end.z - 0.04);
    }
  }
  return {
    name: 'botch', root, head, gaze, state, update, eyeHeight: () => root.localToWorld(V(0, 1.69, -0.2)),
    say(seconds = 2.5) { state.talkUntil = state.t + seconds; },
    excited(seconds = 3) { state.excited = true; state.moodUntil = state.t + seconds; },
    // smooth jazz mode: antennae droop, eyes close, he sways
    jazz(on = true) { state.droopTarget = on ? 1 : 0; state.hum = on ? 1 : 0; },
    snack(on = true) { state.snackTarget = on ? 1 : 0; },
    toss() { state.tossT = 0.8; },                     // the bowl jumps out of his hand and he catches it
    bowlWorld: () => root.localToWorld(bowlG.position.clone()),
    neutral() { state.excited = false; state.pointTarget = 0; state.droopTarget = 0; state.hum = 0; state.snackTarget = 0; state.snackK = 0; state.tossT = 0; bowlG.visible = false; bite.visible = false; book.visible = true; }
  };
}

// ============================================================ the pair
// Default behaviour while flying: both mostly watch the window, with glances
// at each other, the console and the Sun. Scripted scenes can override gaze targets.
export function makeCrew(ship, sunWorld) {
  const andre = makeAndre(ship.seats.andre);
  const botch = makeBotch(ship.seats.botch);
  const group = new THREE.Group(); group.add(andre.root, botch.root);

  const ahead = V(0, 1.7, -40);
  const radar = V(0, 1.3, -3.85 + (ship.CK || 0));
  const plans = {
    andre: [[ahead, 6], [radar, 1.6], [ahead, 5], ['botch', 1.4], [V(-12, 2, -30), 4]],
    botch: [[ahead, 3], [sunWorld, 3], ['andre', 2], [V(14, 4, -30), 3], [radar, 1.5], ['point', 3]]
  };
  const cursor = { andre: { i: 0, left: 6 }, botch: { i: 0, left: 3 } };
  const who = { andre, botch };
  let scripted = false;

  function update(t, dt) {
    if (!scripted) {
      for (const name of ['andre', 'botch']) {
        const c = cursor[name], plan = plans[name];
        c.left -= dt;
        if (c.left <= 0) { c.i = (c.i + 1) % plan.length; c.left = plan[c.i][1]; }
        const [tg] = plan[c.i];
        const me = who[name];
        if (tg === 'point') { me.gaze.target.copy(ahead); me.state.pointTarget = 1; }
        else {
          if (name === 'botch') me.state.pointTarget = 0;
          if (typeof tg === 'string') me.gaze.target.copy(who[tg].eyeHeight());
          else me.gaze.target.copy(tg);
        }
      }
    }
    // whoever is talking gets looked at by the other one
    const aTalk = t < andre.state.talkUntil, bTalk = t < botch.state.talkUntil;
    if (aTalk && !bTalk) botch.gaze.target.copy(andre.eyeHeight());
    if (bTalk && !aTalk) andre.gaze.target.copy(botch.eyeHeight());
    crew.speaker = aTalk ? andre : bTalk ? botch : null;
    andre.update(t, dt);
    botch.update(t, dt);
  }
  const crew = { group, andre, botch, update, speaker: null, setScripted: v => scripted = v };
  return crew;
}
