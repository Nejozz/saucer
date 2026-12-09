// The saucer cabin. Round room, panoramic window facing -Z, console under the window,
// two pilot seats facing out. Every surface uses a 3-tone toon material so the
// ink pass has clean light / mid / shadow bands to work with.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { TessellateModifier } from 'three/addons/modifiers/TessellateModifier.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeSurfaceKit, hullNameTexture, hazardTexture, tileUV } from './textures.js';

const D = THREE.MathUtils.degToRad;

// 3-step light ramp: shadow, mid, lit. NearestFilter keeps the bands hard-edged.
const ramp = (() => {
  const t = new THREE.DataTexture(new Uint8Array([70, 150, 255]), 3, 1, THREE.RedFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter;
  t.needsUpdate = true;
  return t;
})();
// Every material is made as toon, tagged with what it's made of (kind).
// look.js uses the tag to build a physically based version for the realistic look.
// Same colour + kind + side = the same material object, so static parts can be merged into one draw call.
const toonCache = new Map();
export const toon = (color, o = {}) => {
  const { kind, ...rest } = o;
  const plain = Object.keys(rest).every(k => k === 'side');
  const key = plain ? `${color}|${kind || ''}|${rest.side ?? THREE.DoubleSide}` : null;
  if (key && toonCache.has(key)) return toonCache.get(key);
  const m = new THREE.MeshToonMaterial({ color, gradientMap: ramp, side: THREE.DoubleSide, ...rest });
  m.userData.kind = kind || KIND_BY_COLOR[color] || 'paint';
  if (key) toonCache.set(key, m);
  return m;
};
const glow = (color) => new THREE.MeshBasicMaterial({ color });        // own material (can be animated)
const glowCache = new Map();
const glowS = (color) => {                                               // shared, for static lights
  if (!glowCache.has(color)) glowCache.set(color, new THREE.MeshBasicMaterial({ color }));
  return glowCache.get(color);
};
// Flags read by the merge step and the shadow setup:
//   dynamic: moves or changes every frame, never merged   caster: casts shadows from the cabin light
const dynamic = (o) => { o.userData.dynamic = true; return o; };
const caster = (o) => { o.traverse(c => c.userData.caster = true); return o; };

// Look: clean white composite panels like a Dragon capsule, with worn, greebly
// machinery and pipes like an old Star Wars freighter. Dark floor and console, black glass screens.
export const PAL = {
  floor: 0xc4c9d1, floorTrim: 0xe8ebef, seam: 0x9aa2ae,
  wall: 0xdfe3e8, wallDark: 0xb4bcc7, rib: 0x5d6572, ceiling: 0xcdd3db,
  frame: 0xe8ebef, desk: 0xe4e7ec, deskTop: 0xf1f3f6, ledge: 0x2a2e36,
  seatA: 0xd2512f, seatB: 0x3aa57f, seatDark: 0x22252b, metal: 0xa9b1bf,
  shell: 0xd5d9df, fridge: 0xe2e5ea, board: 0xefe4c8, hull: 0xe1e4e9, hatch: 0x8d96a4
};
const LED = 0x5fe6d8;
const BEZEL = 0xb4c0cf;                 // screen frames: light steel, so each screen stands out from the dark room
const HAND = '"Bradley Hand", "Segoe Print", "Marker Felt", "Noteworthy", sans-serif';   // handwritten notes (never Comic Sans)

const KIND_BY_COLOR = {
  [PAL.metal]: 'metal', [PAL.frame]: 'metal', [PAL.rib]: 'metal', [PAL.hull]: 'hull', 0x6e7792: 'hull',
  [PAL.seatA]: 'fabric', [PAL.seatB]: 'fabric', [PAL.seatDark]: 'rubber',
  [PAL.floor]: 'floor', [PAL.seam]: 'floor', [PAL.floorTrim]: 'brass',
  [PAL.fridge]: 'plastic', [PAL.shell]: 'plastic', [PAL.desk]: 'metal', [PAL.deskTop]: 'rubber', [PAL.ledge]: 'rubber',
  0xa7764a: 'wood', 0x7a5a3a: 'wood', 0xe8873a: 'plastic', [PAL.hatch]: 'metal'
};

// Arc helper: points around the cabin at radius r, height y, from angle a0 to a1.
// Angle 0 is +Z (the back of the cabin), PI is -Z (the window).
const at = (r, a, y = 0) => new THREE.Vector3(Math.sin(a) * r, y, Math.cos(a) * r);
function arcTube(r, y, a0, a1, radius, mat, seg = 64) {
  const pts = [];
  for (let i = 0; i <= seg; i++) pts.push(at(r, a0 + (a1 - a0) * i / seg, y));
  const closed = Math.abs(a1 - a0) >= Math.PI * 2 - 1e-3;
  if (closed) pts.pop();
  const curve = new THREE.CatmullRomCurve3(pts, closed);
  return new THREE.Mesh(new THREE.TubeGeometry(curve, seg * 2, radius, 10, closed), mat);
}

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return { tex: t, ctx: g, canvas: c };
}

// A rounded rectangle path (true circular corners), used for windows, screens and panels.
function rrect(p, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  p.moveTo(x + r, y);
  p.lineTo(x + w - r, y); p.absarc(x + w - r, y + r, r, -Math.PI / 2, 0, false);
  p.lineTo(x + w, y + h - r); p.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2, false);
  p.lineTo(x + r, y + h); p.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI, false);
  p.lineTo(x, y + r); p.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5, false);
  return p;
}
// A rounded slab, centred, facing +Z: w x h, depth d, corner radius r, soft bevel on the edges.
const slabCache = new Map();
function rslab(w, h, r, d, bevel = 0.012) {
  const key = [w, h, r, d, bevel].join('|');
  if (slabCache.has(key)) return slabCache.get(key);
  const g = new THREE.ExtrudeGeometry(rrect(new THREE.Shape(), -w / 2 + bevel, -h / 2 + bevel, w - 2 * bevel, h - 2 * bevel, Math.max(0.001, r - bevel)),
    { depth: d, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 5, curveSegments: 10 });
  slabCache.set(key, g);
  return g;
}
// A flat rounded-rectangle face with 0..1 UVs (for screens).
function rface(w, h, r) {
  const g = new THREE.ShapeGeometry(rrect(new THREE.Shape(), -w / 2, -h / 2, w, h, r), 10);
  const p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / w + 0.5, p.getY(i) / h + 0.5);
  return g;
}

// Split every edge longer than L, everywhere at once, so neighbouring triangles always agree
// (red-green refinement: a triangle with 1, 2 or 3 split edges becomes 2, 3 or 4 triangles).
// No T-junctions, so bending the mesh onto a curve can't open hairline cracks.
function refineConforming(pts, faces, L) {
  pts = pts.slice(); faces = faces.map(f => f.slice());
  const len = (a, b) => Math.hypot(pts[a][0] - pts[b][0], pts[a][1] - pts[b][1]);
  for (let it = 0; it < 24; it++) {
    const mid = new Map(); let any = false;
    const key = (a, b) => a < b ? a + ',' + b : b + ',' + a;
    for (const [a, b, c] of faces) for (const [p, q] of [[a, b], [b, c], [c, a]]) {
      const k = key(p, q);
      if (!mid.has(k) && len(p, q) > L) { mid.set(k, pts.length); pts.push([(pts[p][0] + pts[q][0]) / 2, (pts[p][1] + pts[q][1]) / 2]); any = true; }
    }
    if (!any) break;
    const out = [];
    for (let [a, b, c] of faces) {
      let m = [mid.get(key(a, b)), mid.get(key(b, c)), mid.get(key(c, a))];
      const n = m.filter(x => x !== undefined).length;
      if (n === 0) { out.push([a, b, c]); continue; }
      if (n === 3) { const [ab, bc, ca] = m; out.push([a, ab, ca], [ab, b, bc], [ca, bc, c], [ab, bc, ca]); continue; }
      // rotate so the first split edge is a-b
      for (let r = 0; r < 3 && (m[0] === undefined || (n === 2 && m[1] === undefined)); r++) { [a, b, c] = [b, c, a]; m = [m[1], m[2], m[0]]; }
      if (n === 1) { out.push([a, m[0], c], [m[0], b, c]); continue; }
      const [ab, bc] = m; out.push([ab, b, bc], [a, ab, bc], [a, bc, c]);
    }
    faces = out;
  }
  return { pts, faces };
}

// A tube whose radius follows taper(t), t = 0..1 along the curve (closes to a point when taper hits 0).
function taperedTube(curve, segs, radius, radial, taper) {
  const g = new THREE.TubeGeometry(curve, segs, radius, radial, false);
  const p = g.attributes.position, c = new THREE.Vector3(), v = new THREE.Vector3();
  for (let i = 0; i <= segs; i++) {
    curve.getPointAt(i / segs, c); const k = taper(i / segs);
    for (let j = 0; j <= radial; j++) {
      const n = i * (radial + 1) + j; v.fromBufferAttribute(p, n).sub(c).multiplyScalar(k).add(c); p.setXYZ(n, v.x, v.y, v.z);
    }
  }
  g.computeVertexNormals();
  return g;
}

export function buildShip() {
  const group = new THREE.Group();
  const updaters = [];
  // The cockpit (console, screens, seats, yoke...) lives in its own group, pulled back from the window
  // toward the middle of the room by CK, so you can walk all the way round the console.
  const CK = 1.6;
  const cockpit = new THREE.Group(); cockpit.position.set(0, 0.1, CK); group.add(cockpit);   // on the 10 cm platform
  let addTarget = group;                       // add() puts things here unless a parent is given
  const add = (geo, mat, x = 0, y = 0, z = 0, parent = addTarget) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  };
  const noHatch = (m) => { m.traverse(o => o.userData.noHatch = true); return m; };

  const R = 5, WIN0 = 1.05, WIN1 = 2.8, TOP = 3.35;
  const clickables = [];               // meshes with userData.click(uv): main.js raycasts them on click
  const GAP = D(150);                       // window spans 150°
  const W0 = Math.PI - GAP / 2, W1 = Math.PI + GAP / 2;

  // ---------- floor ----------
  caster(add(tileUV(new THREE.CircleGeometry(R, 96), 2 * R, 2 * R, 1.0), toon(PAL.floor))).rotation.x = -Math.PI / 2;   // casts: no sunlight up through the floor
  // the cockpit platform: a 10 cm oval step under the seats and the whole console (see CK below)
  {
    const PZ = -1.2, PA = 4.15, PB = 1.95;                 // centre z, half-width, half-depth
    const ov = new THREE.Shape(); ov.absellipse(0, 0, PA, PB, 0, Math.PI * 2, false, 0);
    const g = new THREE.ExtrudeGeometry(ov, { depth: 0.08, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.03, bevelSegments: 4, curveSegments: 96 });
    g.rotateX(-Math.PI / 2);                              // extrude upward; shape y -> -z
    add(g, toon(0xd9dde3, { kind: 'plastic' }), 0, 0, PZ);
    // light line round the foot: a true offset from the oval, clear of the bevel (scaling the two axes
    // made it dip in and out of the step), and no ink, which would cut this thin line into dashes
    const OFF = 0.03 + 0.012 + 0.004, pts = [];
    for (let k = 0; k < 320; k++) {
      const a = k / 320 * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), nl = Math.hypot(c / PA, s / PB);
      pts.push(new THREE.Vector3(c * PA + OFF * (c / PA) / nl, 0.03, PZ - s * PB - OFF * (s / PB) / nl));
    }
    const foot = dynamic(noHatch(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 640, 0.012, 8, true), glowS(LED))));
    foot.userData.glowLine = true; group.add(foot);
  }

  // ---------- the shell profile ----------
  // The cabin is a revolved profile: a straight wall from the floor to YS, then a quarter ellipse
  // that sweeps in and up to a low ceiling cap. The windows run up the straight part and over the
  // curve, like a canopy. s = distance along the profile from the floor.
  const YS = 1.55, RT = 2.7, HY = 1.7, YC = YS + HY;          // YC: where the curve meets the ceiling cap
  const ELL = [];                                              // arc length table for the curve
  { let L = 0, pr = null; for (let k = 0; k <= 200; k++) { const f = k / 200 * Math.PI / 2, pt = [RT + (R - RT) * Math.cos(f), YS + HY * Math.sin(f)]; if (pr) L += Math.hypot(pt[0] - pr[0], pt[1] - pr[1]); ELL.push([L, f]); pr = pt; } }
  const S_TOP = YS + ELL[ELL.length - 1][0];
  // r, y and inward normal at distance s along the profile
  const prof = (s) => {
    if (s <= YS) return { r: R, y: s, nr: -1, ny: 0 };
    const L = s - YS; let f = Math.PI / 2;
    for (let k = 1; k < ELL.length; k++) if (ELL[k][0] >= L) { const [l0, f0] = ELL[k - 1], [l1, f1] = ELL[k]; f = f0 + (f1 - f0) * (L - l0) / Math.max(1e-6, l1 - l0); break; }
    const tr = -(R - RT) * Math.sin(f), ty = HY * Math.cos(f), tl = Math.hypot(tr, ty);
    return { r: RT + (R - RT) * Math.cos(f), y: YS + HY * Math.sin(f), nr: -ty / tl, ny: tr / tl };
  };
  // a point on the shell at angle a, distance s, pushed `inset` into the room
  const shell = (a, s, inset = 0) => { const P = prof(s), r = P.r + P.nr * inset; return new THREE.Vector3(Math.sin(a) * r, P.y + P.ny * inset, Math.cos(a) * r); };
  const shellNormal = (a, s) => { const P = prof(s); return new THREE.Vector3(Math.sin(a) * P.nr, P.ny, Math.cos(a) * P.nr); };
  // the ceiling cap: a shallow dome over the middle
  const capY = (r) => YC + 0.25 * (1 - (r / RT) ** 2);
  {
    const pts = []; for (let k = 0; k <= 24; k++) { const r = RT * (1 - k / 24); pts.push(new THREE.Vector2(r, capY(r) - (k === 0 ? 0.01 : 0))); }
    add(new THREE.LatheGeometry(pts, 96), toon(PAL.ceiling));
    add(new THREE.CylinderGeometry(0.4, 0.5, 0.1, 24), toon(PAL.metal), 0, capY(0) - 0.05, 0);
  }

  // ribs on the solid part: they follow the profile from the wall up onto the curve
  for (let i = 0; i < 12; i++) {
    const a = W1 + (i + 0.5) / 12 * (Math.PI * 2 - GAP), pts = [];
    for (let k = 0; k <= 32; k++) pts.push(shell(a, -0.02 + k / 32 * (S_TOP - 0.1), 0.035));
    // from the floor up, half the old thickness, narrowing over the top third to a closed tip
    caster(add(taperedTube(new THREE.CatmullRomCurve3(pts), 80, 0.035, 10, t => t < 0.6 ? 1 : Math.max(0, Math.cos((t - 0.6) / 0.4 * Math.PI / 2))), toon(PAL.rib)));
  }
  // pipe along the floor of the back wall


  // ---------- windows: four rounded panes ----------
  // The wall has one wide gap; mullions split it into four panes, and curved corner pieces
  // round each pane off. Everything is "bent" onto the cylinder: a point at (u, v) on the
  // flat pane goes to angle a0 + u / radius, height y0 + v.
  // The shell: ONE continuous plate all the way round, floor to ceiling cap, built flat and bent onto
  // the profile. Three rounded window openings are cut into it (a wide one in the middle). They run
  // straight up the wall and over the curve, narrowing a little toward the top, like a canopy.
  const RB = R, GAPW = 0.1, RC = 0.5, YB = 0.04;
  const ELLEN = ELL[ELL.length - 1][0];
  const sAtY = (y) => { let lo = 0, hi = S_TOP; for (let k = 0; k < 40; k++) { const m = (lo + hi) / 2; prof(m).y < y ? lo = m : hi = m; } return lo; };
  // the front window: ONE piece, from a low sill up and far over the curve (like the reference corridor)
  const FRONT = { s0: 0.4, s1: YS + ELLEN * 0.84, rc: 0.9 };
  const S_WIN = FRONT.s1;
  // side windows: a horizontal band in the upper half of each side wall, front to back, in three sections
  const STRIP = { s0: sAtY(2.35), s1: YS + ELLEN * 0.8, rc: 0.26, width: D(12) };
  const SIDE_WIN = [87.5, 70, 52.5, 272.5, 290, 307.5].map(D);
  const DOOR = { w: 0.95, h: 2.2 };
  const PANES = [], OPENINGS = [];
  const S0 = D(347);                  // the shell's seam: on a plain stretch of wall (it must never cross an opening)
  const slotA = (i) => W1 + (i + 1) / 12 * (Math.PI * 2 - GAP);   // centre angle of wall slot i
  {
    const Wt = Math.PI * 2 * RB, Ht = S_TOP;
    const xAt = (A) => (((A - S0) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2) * RB;   // flat x of an angle
    const off = xAt(W0);
    const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.lineTo(Wt, 0); sh.lineTo(Wt, Ht); sh.lineTo(0, Ht); sh.closePath();
    const SPAN = GAP * RB;
    { const x0 = off + GAPW, w = SPAN - 2 * GAPW, h = FRONT.s1 - FRONT.s0;
      sh.holes.push(rrect(new THREE.Path(), x0, FRONT.s0, w, h, FRONT.rc));
      PANES.push({ a0: S0 + x0 / RB, a1: S0 + (x0 + w) / RB, s0: FRONT.s0, s1: FRONT.s1, y0: prof(FRONT.s0).y, y1: prof(FRONT.s1).y, ac: S0 + (x0 + w / 2) / RB });
      OPENINGS.push({ x0, s0: FRONT.s0, w, h, rc: FRONT.rc, a0: S0 + x0 / RB, a1: S0 + (x0 + w) / RB }); }
    for (const A of SIDE_WIN) {
      const w = STRIP.width * RB, x0 = xAt(A) - w / 2, h = STRIP.s1 - STRIP.s0;
      sh.holes.push(rrect(new THREE.Path(), x0, STRIP.s0, w, h, STRIP.rc));
      OPENINGS.push({ x0, s0: STRIP.s0, w, h, rc: STRIP.rc, a0: S0 + x0 / RB, a1: S0 + (x0 + w) / RB });
    }
    // built-in bays: the cupboard (slot 3), the fabricator (slot 7) and the vent (slot 10) ARE wall modules,
    // recessed into the wall like the food pod; the dishwasher and the filament drawer sit low, at the floor
    for (const [A, s0, w, h] of [[slotA(3), 0.77, 0.86, 1.16], [slotA(7), 0.77, 0.86, 1.16], [slotA(10), 0.77, 0.86, 1.16],
                                  [slotA(2), 0.06, 0.8, 0.56], [slotA(7), 0.06, 0.8, 0.56]]) {
      const x0 = xAt(A) - w / 2;
      sh.holes.push(rrect(new THREE.Path(), x0, s0, w, h, 0.08));
      OPENINGS.push({ x0, s0, w, h, rc: 0.08, door: true, noBezel: true });
    }
    // the food pod's bay: a recess the size of a wall module (the pod sits in it, behind the wall surface)
    { const w = 0.86, x0 = xAt(D(290)) - w / 2;
      sh.holes.push(rrect(new THREE.Path(), x0, 0.77, w, 1.16, 0.08));
      OPENINGS.push({ x0, s0: 0.77, w, h: 1.16, rc: 0.08, door: true, noBezel: true }); }   // framed like a wall module, not a window
    // the back door: a tall, narrow rounded rectangle
    { const w = DOOR.w, x0 = xAt(0) - w / 2;
      sh.holes.push(rrect(new THREE.Path(), x0, 0.02, w, DOOR.h, 0.14));
      OPENINGS.push({ x0, s0: 0.02, w, h: DOOR.h, rc: 0.14, door: true }); }
    // Triangulate the flat shape, refine it without T-junctions (so bending can't open cracks),
    // then bend every vertex onto the profile. Normals come straight from the profile: perfectly smooth.
    const ext = sh.extractPoints(24);
    let contour = ext.shape, holes = ext.holes;
    if (!THREE.ShapeUtils.isClockWise(contour)) contour = contour.reverse();          // same rules as ShapeGeometry
    holes = holes.map(h => THREE.ShapeUtils.isClockWise(h) ? h.reverse() : h);
    // nudge every hole point a hair: holes that share an exact height make the triangulator lay long
    // edges straight through other holes' corners (T-junctions), which crack open once the mesh is bent
    { let k = 0; const j = () => ((Math.sin(++k * 12.9898) * 43758.5453) % 1) * 2e-4; for (const h of holes) for (const p of h) { p.x += j(); p.y += j(); } }
    const tris = THREE.ShapeUtils.triangulateShape(contour, holes);                   // (drops duplicate end points in place)
    const flat = [...contour, ...holes.flat()];
    const { pts, faces } = refineConforming(flat.map(v => [v.x, v.y]), tris, 0.22);
    const pos = new Float32Array(pts.length * 3), nor = new Float32Array(pts.length * 3), uvs = new Float32Array(pts.length * 2);
    pts.forEach(([x, y], i) => {
      const a = S0 + x / RB, v = shell(a, y, 0.0), n = shellNormal(a, y);   // (S0 is the seam angle)
      pos.set([v.x, v.y, v.z], i * 3); nor.set([n.x, n.y, n.z], i * 3); uvs.set([x / 1.2, y / 1.2], i * 2);
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    // wind every triangle so its front faces into the room (agrees with the normals; DoubleSide flips otherwise)
    const P = (i) => new THREE.Vector3(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
    for (const f of faces) {
      const n = new THREE.Vector3().crossVectors(P(f[1]).sub(P(f[0])), P(f[2]).sub(P(f[0])));
      if (n.x * nor[f[0] * 3] + n.y * nor[f[0] * 3 + 1] + n.z * nor[f[0] * 3 + 2] < 0) { const t = f[1]; f[1] = f[2]; f[2] = t; }
    }
    g.setIndex(faces.flat());
    const shellMesh = dynamic(add(g, toon(PAL.wall, { kind: 'wallplate' })));
    shellMesh.userData.noShadow = true;   // the cabin light grazes the curve (shadow acne); the shell receives no shadows
    caster(shellMesh);                    // but it casts them: at a planet the Sun comes in only through the windows
    // A sculpted bezel round every opening: a soft rounded rim that rises out of the wall and rolls
    // into the glass, with a dark inner edge (swept along the opening, following the shell's curve).
    const SEC = [[-0.012, 0.0], [-0.012, 0.025], [0.0, 0.05], [0.025, 0.066], [0.055, 0.06], [0.08, 0.04], [0.1, 0.015], [0.11, 0.0]];
    const bezelM = toon(PAL.frame), rimM = toon(PAL.ledge);
    for (const op of OPENINGS) {
      if (op.noBezel) continue;
      const { x0, s0, w, h, rc } = op, path = [];
      const corner = (cu, cv, f0) => { for (let i = 0; i <= 10; i++) { const f = f0 + i / 10 * Math.PI / 2; path.push([cu + Math.cos(f) * rc, cv + Math.sin(f) * rc]); } };
      corner(x0 + w - rc, s0 + rc, -Math.PI / 2); corner(x0 + w - rc, s0 + h - rc, 0); corner(x0 + rc, s0 + h - rc, Math.PI / 2); corner(x0 + rc, s0 + rc, Math.PI);
      const dense = [];
      for (let i = 0; i < path.length; i++) {
        const [u0, v0] = path[i], [u1, v1] = path[(i + 1) % path.length];
        const n = Math.max(1, Math.ceil(Math.hypot(u1 - u0, v1 - v0) / 0.06));
        for (let k = 0; k < n; k++) dense.push([u0 + (u1 - u0) * k / n, v0 + (v1 - v0) * k / n]);
      }
      const cx = x0 + w / 2, cy = s0 + h / 2, N = dense.length, M = SEC.length;
      const pos = new Float32Array(N * M * 3), rim = [];
      for (let i = 0; i < N; i++) {
        const [u, v] = dense[i], [ua, va] = dense[(i - 1 + N) % N], [ub, vb] = dense[(i + 1) % N];
        let ox = vb - va, oy = -(ub - ua); const l = Math.hypot(ox, oy) || 1; ox /= l; oy /= l;
        if (ox * (u - cx) + oy * (v - cy) < 0) { ox = -ox; oy = -oy; }        // point away from the opening
        SEC.forEach(([d, nn], j) => {
          const uu = u + ox * d, vv = Math.max(0, v + oy * d);
          const p = shell(S0 + uu / RB, vv, nn);
          pos.set([p.x, p.y, p.z], (i * M + j) * 3);
        });
        rim.push(shell(S0 + (u - ox * 0.004) / RB, Math.max(0, v - oy * 0.004), 0.012));
      }
      const idx = [];
      for (let i = 0; i < N; i++) for (let j = 0; j < M - 1; j++) {
        const a0 = i * M + j, b0 = ((i + 1) % N) * M + j;
        idx.push(a0, b0, b0 + 1, a0, b0 + 1, a0 + 1);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
      caster(add(g, bezelM));
      add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rim, true), N * 2, 0.012, 6, true), rimM);
    }
  }
  // glass: a strip of the profile (just outside the shell) behind every window opening
  const glassMat = new THREE.MeshBasicMaterial({ color: 0x9fd8ff, transparent: true, opacity: 0.003, depthWrite: false, side: THREE.DoubleSide });   // barely there: the sky stays black
  for (const op of OPENINGS.filter(o => !o.door)) {
    const pts = []; for (let k = 0; k <= 24; k++) { const P = prof(op.s0 - 0.03 + k / 24 * (op.h + 0.06)); pts.push(new THREE.Vector2(P.r - P.nr * 0.03, P.y - P.ny * 0.03)); }
    const g = add(new THREE.LatheGeometry(pts, Math.max(8, Math.round((op.a1 - op.a0) * 40)), op.a0 - 0.02, op.a1 - op.a0 + 0.04), glassMat);
    g.layers.set(1);                                   // no ink on glass
  }

  // ---------- exterior hull, visible below the window ----------
  add(tileUV(new THREE.CylinderGeometry(R + 0.25, 12, 1.5, 128, 1, true), 2 * Math.PI * 8.6, 6.9, 2.0), toon(PAL.hull, { side: THREE.FrontSide }), 0, -0.82, 0);
  // the ship's name on the hull, in front of the window (Act 1 opening shot): Botch's handwriting + a scratched "hubcap"
  {
    const tex = hullNameTexture(); tex.center.set(0.5, 0.5); tex.rotation = Math.PI;   // readable from the cockpit
    const decal = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.27, 12.02, 1.5, 48, 1, true, Math.PI - 0.5, 1.0),
      toon(PAL.hull, { map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: THREE.FrontSide }));
    decal.position.y = -0.82; group.add(decal);
  }
  for (let i = 0; i < 24; i++) {          // hull panel seams
    const a = i / 24 * Math.PI * 2;
    const p = at(8.6, a, -0.8);
    const s = add(new THREE.BoxGeometry(0.06, 0.04, 6.9), toon(0x6e7792), p.x, p.y, p.z);
    s.rotation.set(0, a, 0); s.rotateX(Math.atan2(1.5, 6.75));
  }
  // 36 running lights in one draw call (InstancedMesh, colour per light)

  // ---------- console ----------
  addTarget = cockpit;
  const C0 = 3.25, C1 = 4.35, CH = 0.97, CA = D(58);   // desk top at 0.98 m
  const sector = (r0, r1, a0, a1, depth) => {
    // Shape in XY, then rotated so it lies flat and extrudes upward.
    const s = new THREE.Shape();
    const pt = (r, a) => [r * Math.cos(a), r * Math.sin(a)];
    const m0 = Math.PI / 2 + a0, m1 = Math.PI / 2 + a1; // +Y in shape space = -Z in world
    s.moveTo(...pt(r0, m0));
    s.absarc(0, 0, r0, m0, m1, false);
    s.lineTo(...pt(r1, m1));
    s.absarc(0, 0, r1, m1, m0, true);
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.03, bevelSegments: 2, curveSegments: 48 });
    g.rotateX(-Math.PI / 2);
    return g;
  };
  // The console is ONE piece, like a starship bridge desk: seen from the side it rises from a narrow
  // foot on the floor and sweeps out into a flat top, with a raised instrument ledge at the back.
  // The side profile (r, y) is swept round the cockpit's arc (LatheGeometry), with caps at both ends.
  {
    const P = new THREE.Shape();
    P.moveTo(4.2, 0.0);                                   // foot, set far back: room for knees and feet
    P.bezierCurveTo(4.16, 0.62, 3.42, 0.8, 3.24, 0.89);   // undercut: a thin desk lip over a deep leg space
    P.quadraticCurveTo(3.22, 0.97, 3.3, 0.98);            // rounded front lip
    P.lineTo(3.92, 0.98);                                 // flat desk top (0.98 m)
    P.bezierCurveTo(3.98, 0.98, 3.98, 1.28, 4.06, 1.28);  // rises into the instrument ledge
    P.lineTo(4.33, 1.28);
    P.quadraticCurveTo(4.42, 1.27, 4.42, 1.17);           // rounded back lip
    P.bezierCurveTo(4.42, 0.8, 4.36, 0.45, 4.36, 0.0);    // sweeps back down to the foot
    P.closePath();
    const pts = P.getPoints(12);
    const deskM = toon(0xe6e9ee, { kind: 'plastic' });
    caster(add(new THREE.LatheGeometry(pts, 96, Math.PI - CA, 2 * CA), deskM));
    for (const a of [Math.PI - CA, Math.PI + CA]) {        // end caps
      const cap = new THREE.ShapeGeometry(P, 12); cap.rotateY(-Math.PI / 2);
      const m = add(cap, deskM); m.rotation.y = a;
    }
    // a thin dark accent line along the front lip and a light strip under it
    cockpit.add(arcTube(3.235, 0.93, Math.PI - CA + 0.01, Math.PI + CA - 0.01, 0.012, toon(PAL.ledge)));
  }

  // Screens on the instrument ledge: OLED panels, rounded corners, a bezel thinner than a finger.
  const screens = {};
  const mkScreen = (name, a, w, h, draw, onDesk = false, res = 512) => {
    const ct = canvasTex(res, Math.round(res * h / w), draw);
    const holder = new THREE.Group();
    if (onDesk) {                                          // low on the desk, tilted toward the pilots: clear of the window
      const T = D(28);
      holder.position.copy(at(3.7, Math.PI + a, CH + 0.04 + Math.sin(T) * h / 2));
      const inward = new THREE.Vector3(-Math.sin(Math.PI + a), 0, -Math.cos(Math.PI + a));   // toward the room centre (radar: +z)
      holder.lookAt(holder.position.clone().add(inward.multiplyScalar(Math.sin(T)).setY(Math.cos(T))));
    } else {                                               // standing on the instrument ledge
      holder.position.copy(at(4.18, Math.PI + a, 1.38 + h / 2)); holder.lookAt(0, 1.9, 0);
    }
    cockpit.add(holder);                                   // (lookAt before parenting: local coords)
    add(rslab(w + 0.05, h + 0.05, 0.06, 0.012, 0.004), toon(BEZEL, { kind: 'plastic' }), 0, 0, -0.03, holder);   // bezel
    add(rslab(w * 0.96, h * 0.9, 0.05, 0.02, 0.008), toon(PAL.ledge), 0, 0, -0.06, holder);                     // body
    if (onDesk) add(new RoundedBoxGeometry(w * 0.8, h * 0.72, 0.17, 2, 0.015), toon(PAL.ledge), 0, 0.02, -0.14, holder);   // wedge base
    else add(new RoundedBoxGeometry(0.05, 0.2, 0.04, 2, 0.015), toon(PAL.metal), 0, -h / 2 - 0.06, -0.06, holder);       // stalk
    const scr = noHatch(add(rface(w, h, 0.04), new THREE.MeshBasicMaterial({ map: ct.tex }), 0, 0, 0.002, holder));
    screens[name] = { ...ct, mesh: scr };
  };
  // modern UI kit for the canvases: dark glass, thin lines, small caps, rounded chips
  const UI = {
    bg(g, w, h, top = '#0a1622', bot = '#050a10') { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, top); gr.addColorStop(1, bot); g.fillStyle = gr; g.fillRect(0, 0, w, h); },
    chip(g, x, y, text, col = '#7fe9ff') {
      g.font = '600 15px "Helvetica Neue", Arial, sans-serif'; const tw = g.measureText(text).width;
      g.fillStyle = col + '22'; g.strokeStyle = col + '99'; g.lineWidth = 1.2;
      g.beginPath(); g.roundRect(x, y, tw + 20, 24, 12); g.fill(); g.stroke();
      g.fillStyle = col; g.fillText(text, x + 10, y + 17);
    },
    label(g, x, y, text, col = '#9fc6d8', size = 13) { g.font = `500 ${size}px "Helvetica Neue", Arial, sans-serif`; g.fillStyle = col; g.fillText(text, x, y); }
  };
  mkScreen('map', D(-44), 1.45, 0.86, (g, w, h) => {
    UI.bg(g, w, h);
    const cx = w * 0.38, cy = h * 0.56;
    g.lineWidth = 1;
    // they haven't been close yet: the scanner sees a star and a few unresolved blips
    g.lineWidth = 1; g.setLineDash([4, 6]);
    for (let i = 1; i <= 4; i++) { g.strokeStyle = `rgba(127,233,255,${0.4 - i * 0.07})`; g.beginPath(); g.ellipse(cx, cy, i * 55, i * 23, -0.12, 0, 7); g.stroke(); }
    g.setLineDash([]);
    [[1.3, 70], [3.9, 120], [5.2, 175], [2.4, 205]].forEach(([a, r]) => {
      const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r * 0.42;
      g.fillStyle = 'rgba(191,246,255,.7)'; g.beginPath(); g.arc(x, y, 2.5, 0, 7); g.fill();
      g.fillStyle = 'rgba(191,246,255,.6)'; g.font = '500 12px "Helvetica Neue", Arial, sans-serif'; g.fillText('?', x + 6, y - 4);
    });
    const sg = g.createRadialGradient(cx, cy, 0, cx, cy, 16); sg.addColorStop(0, '#fff4c8'); sg.addColorStop(1, 'rgba(255,200,90,0)');
    g.fillStyle = sg; g.beginPath(); g.arc(cx, cy, 16, 0, 7); g.fill();
    UI.chip(g, 16, 14, 'NAV · SOL SYSTEM');
    UI.label(g, 16, h - 40, 'ORBITING BODIES: SCANNING…');
    UI.label(g, 16, h - 18, '173 AU  ·  1 LIGHT-DAY', '#ffd36b', 15);
    g.strokeStyle = 'rgba(255,211,107,.7)'; g.setLineDash([4, 4]); g.beginPath(); g.moveTo(cx, cy); g.lineTo(w - 40, 40); g.stroke(); g.setLineDash([]);
    g.fillStyle = '#ffd36b'; g.beginPath(); g.arc(w - 40, 40, 5, 0, 7); g.fill(); UI.label(g, w - 112, 30, 'YOU ARE HERE', '#ffd36b', 12);
  });
  mkScreen('radar', 0, 0.5, 0.417, () => {}, true);
  mkScreen('signal', D(44), 1.45, 0.86, () => {});
  // André's camera station: stands on the right half of his desk (the fold-drive screen keeps the left half),
  // turned toward his head: a small screen with his photos and the scan log (album.js), a viewfinder on its
  // right, and a shelf of dials, mode keys, a zoom lever and the shutter in front of it.
  {
    const W2 = 0.18, H2 = 0.11, hd = new THREE.Group();   // under 0.08 m²: no screen light of its own (it made a hot spot on the throttle)
    hd.position.copy(at(3.84, Math.PI + D(21), CH + 0.17)); cockpit.add(hd);   // beside the throttle, not behind it
    cockpit.updateMatrixWorld(true);
    hd.lookAt(cockpit.localToWorld(at(2.95, Math.PI + D(17), 1.3)));   // facing André's head
    const ct = canvasTex(1024, Math.round(1024 * H2 / W2), () => {});
    add(rslab(2 * W2 + 0.04, 2 * H2 + 0.04, 0.06, 0.012, 0.004), toon(BEZEL, { kind: 'plastic' }), 0, 0, -0.03, hd);
    add(rslab(2 * W2 - 0.01, 2 * H2 - 0.01, 0.05, 0.02, 0.008), toon(PAL.ledge), 0, 0, -0.06, hd);
    add(new RoundedBoxGeometry(0.22, 0.13, 0.06, 2, 0.015), toon(PAL.ledge), 0, -0.09, -0.08, hd);          // stand
    const scr = dynamic(noHatch(add(rface(2 * W2, 2 * H2, 0.03), new THREE.MeshBasicMaterial({ map: ct.tex }), 0, 0, 0.002, hd)));
    // one invisible box over the whole station (viewfinder, shelf, stand): a click anywhere on the camera opens the gallery.
    // It sits just behind the screen's face, so a click on the screen itself still reaches the thumbnails.
    const camHit = dynamic(new THREE.Mesh(new THREE.BoxGeometry(2 * W2 + 0.22, 2 * H2 + 0.17, 0.26), new THREE.MeshBasicMaterial({ visible: false })));
    camHit.position.set(0.04, -0.035, -0.129); hd.add(camHit);
    camHit.visible = false;   // not drawn at all (the ink pass outlined it), but the raycaster still finds it
    screens.album = { ...ct, mesh: scr, hit: camHit }; clickables.push(scr, camHit);
    const metal = toon(PAL.metal), dark = toon(PAL.seatDark, { kind: 'rubber' }), orange = toon(PAL.seatA), bez = toon(BEZEL, { kind: 'plastic' });
    // viewfinder: a housing on the right edge, a barrel toward André, a soft eyecup
    add(new RoundedBoxGeometry(0.075, 0.1, 0.11, 2, 0.015), bez, W2 + 0.06, 0.02, -0.02, hd);
    const barrel = add(new THREE.CylinderGeometry(0.024, 0.027, 0.08, 20), dark, W2 + 0.06, 0.035, 0.07, hd); barrel.rotation.x = Math.PI / 2;
    const cup = add(new THREE.CylinderGeometry(0.031, 0.026, 0.03, 20, 1, true), dark, W2 + 0.06, 0.035, 0.12, hd); cup.rotation.x = Math.PI / 2;
    add(new THREE.CircleGeometry(0.02, 20), toon(0x0b0d12), W2 + 0.06, 0.035, 0.106, hd);                   // the dark glass inside
    add(new THREE.TorusGeometry(0.026, 0.004, 8, 24), orange, W2 + 0.06, 0.035, 0.045, hd);       // focus ring
    add(new THREE.CylinderGeometry(0.01, 0.01, 0.025, 10), metal, W2 + 0.06, -0.04, 0.02, hd);                 // diopter knob
    // control shelf under the screen
    const SY = -H2 - 0.045;
    add(new RoundedBoxGeometry(2 * W2 + 0.04, 0.026, 0.11, 2, 0.01), bez, 0, SY, 0.04, hd);
    const top = SY + 0.013;
    for (const [x, r] of [[-0.14, 0.017], [-0.095, 0.013]]) {                                              // two knurled dials
      add(new THREE.CylinderGeometry(r, r, 0.02, 18), metal, x, top + 0.01, 0.05, hd);
      add(new THREE.BoxGeometry(0.003, 0.003, r), orange, x, top + 0.021, 0.05 + r / 2, hd);              // index mark
    }
    for (let k = 0; k < 4; k++) add(new RoundedBoxGeometry(0.018, 0.008, 0.026, 1, 0.003), k === 1 ? orange : dark, -0.04 + k * 0.024, top + 0.004, 0.05, hd);   // mode keys
    const lever = new THREE.Group(); lever.position.set(0.075, top, 0.05); lever.rotation.x = -0.35; hd.add(lever);   // a little zoom lever
    add(new THREE.CylinderGeometry(0.005, 0.006, 0.05, 8), metal, 0, 0.025, 0, lever);
    add(new THREE.SphereGeometry(0.011, 12, 8), dark, 0, 0.052, 0, lever);
    add(new THREE.CylinderGeometry(0.017, 0.019, 0.01, 18), metal, 0.135, top + 0.005, 0.05, hd);            // shutter
    add(new THREE.CylinderGeometry(0.012, 0.012, 0.012, 18), toon(0xd23b2f), 0.135, top + 0.014, 0.05, hd);
  }
  // the hologram projector: a low round emitter on the desk, in front of the radar
  {
    const pod = new THREE.Group(); pod.position.copy(at(3.39, Math.PI, CH + 0.012)); cockpit.add(pod);
    caster(add(new THREE.CylinderGeometry(0.125, 0.148, 0.036, 48), toon(PAL.seatDark), 0, 0.018, 0, pod));
    caster(add(new THREE.CylinderGeometry(0.094, 0.116, 0.032, 48), toon(PAL.metal), 0, 0.052, 0, pod));
    add(new THREE.TorusGeometry(0.076, 0.009, 10, 48), toon(BEZEL, { kind: 'plastic' }), 0, 0.068, 0, pod).rotation.x = Math.PI / 2;
    const lens = dynamic(noHatch(add(new THREE.CircleGeometry(0.067, 40), new THREE.MeshBasicMaterial({ color: 0x14242c }), 0, 0.07, 0, pod)));
    lens.rotation.x = -Math.PI / 2;
    group.userData.holoEmitter = { lens, pos: new THREE.Vector3(0, CH + 0.1 + 0.082, -3.39 + CK) };   // world position
  }
  // the signal screen: a live spectrum of the static (Act 1: "the static has structure")
  {
    const sc = screens.signal; let last = -1;
    updaters.push(t => {
      if (t - last < 1 / 15) return; last = t;
      const g = sc.ctx, w = sc.canvas.width, h = sc.canvas.height;
      UI.bg(g, w, h, '#0d0f1e', '#06060c');
      UI.chip(g, 16, 14, 'SIGNAL · 8.4 GHz', '#c9a7ff');
      g.strokeStyle = 'rgba(201,167,255,.18)'; g.lineWidth = 1;
      for (let x = 16; x < w - 16; x += 40) { g.beginPath(); g.moveTo(x, 50); g.lineTo(x, h - 30); g.stroke(); }
      const base = h - 46;
      g.beginPath();
      for (let x = 0; x <= w - 32; x += 3) {
        const u = x / (w - 32);
        const noise = Math.sin(u * 91 + t * 7) * Math.sin(u * 37 - t * 3) * 0.35 + Math.sin(u * 211 + t * 19) * 0.2;
        const peak = Math.exp(-Math.pow((u - 0.62) * 22, 2)) * (0.8 + 0.2 * Math.sin(t * 6));
        const y = base - (0.25 + noise * 0.25 + peak * 1.6) * 70;
        x === 0 ? g.moveTo(16 + x, y) : g.lineTo(16 + x, y);
      }
      g.strokeStyle = '#c9a7ff'; g.lineWidth = 2; g.stroke();
      g.lineTo(w - 16, base + 10); g.lineTo(16, base + 10); g.closePath(); g.fillStyle = 'rgba(201,167,255,.12)'; g.fill();
      UI.label(g, 16, h - 14, 'STRUCTURE IN THE STATIC: 92%', '#c9a7ff', 13);
      sc.tex.needsUpdate = true;
    });
  }
  // radar is animated
  const rd = screens.radar;
  const radar = { blip: null, label: '', ping: 1 };   // driven by act1.js
  updaters.push(t => {
    const g = rd.ctx, w = rd.canvas.width, h = rd.canvas.height, cx = w / 2, cy = h / 2 + 8, R0 = h * 0.42;
    UI.bg(g, w, h, '#06161a', '#03080a');
    g.strokeStyle = 'rgba(92,224,160,.35)'; g.lineWidth = 1;
    for (let k = 1; k <= 4; k++) { g.beginPath(); g.arc(cx, cy, R0 * k / 4, 0, 7); g.stroke(); }
    for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2; g.beginPath(); g.moveTo(cx + Math.cos(a) * R0 * 0.94, cy + Math.sin(a) * R0 * 0.94); g.lineTo(cx + Math.cos(a) * R0, cy + Math.sin(a) * R0); g.stroke(); }
    const a = t * 1.6;
    const grd = g.createConicGradient(a - 0.9, cx, cy);
    grd.addColorStop(0, 'rgba(92,224,160,0)'); grd.addColorStop(0.14, 'rgba(92,224,160,0.45)'); grd.addColorStop(0.145, 'rgba(92,224,160,0)');
    g.fillStyle = grd; g.beginPath(); g.arc(cx, cy, R0, 0, 7); g.fill();
    UI.chip(g, 14, 12, 'SCAN', '#5ce0a0');
    if (radar.earth) {                 // Act 1, Scene 4: they finally know where it is
      const ex = cx + R0 * 0.42, ey = cy + R0 * 0.2, pulse = 1 + 0.18 * Math.sin(t * 4);
      g.strokeStyle = 'rgba(140,205,255,.8)'; g.lineWidth = 1.5; g.beginPath(); g.arc(ex, ey, 17 * pulse, 0, 7); g.stroke();
      g.fillStyle = '#8fd0ff'; g.beginPath(); g.arc(ex, ey, 7, 0, 7); g.fill();
      g.font = '700 24px "Helvetica Neue", Arial, sans-serif'; g.fillStyle = '#d8f0ff'; g.textAlign = 'center'; g.fillText('EARTH', ex, ey - 26); g.textAlign = 'start';
    }
    if (radar.blip) {                  // Act 1: a tracked object, a line to the centre, a countdown
      const bx = cx + radar.blip.x * R0, by = cy + radar.blip.y * R0;
      g.strokeStyle = 'rgba(255,120,90,0.9)'; g.setLineDash([6, 5]);
      g.beginPath(); g.moveTo(bx, by); g.lineTo(cx, cy); g.stroke(); g.setLineDash([]);
      g.strokeStyle = (t * 4 % 1) < 0.6 ? '#ffd0a0' : '#ff5a3c'; g.lineWidth = 2;
      g.beginPath(); g.roundRect(bx - 10, by - 10, 20, 20, 5); g.stroke();
      if (radar.label) { g.font = '700 54px "Helvetica Neue", Arial, sans-serif'; g.fillStyle = '#ff5a3c'; g.textAlign = 'right'; g.fillText(radar.label, w - 18, 58); g.textAlign = 'start'; }
    } else {
      const blip = 0.5 + 0.5 * Math.cos(a - 2.2);
      g.fillStyle = `rgba(180,255,200,${Math.pow(blip, 6) * radar.ping})`;
      g.beginPath(); g.arc(cx + R0 * 0.6, cy - R0 * 0.35, 5, 0, 7); g.fill();
    }
    rd.tex.needsUpdate = true;
  });

  // Touch strips on the desk top instead of rows of buttons: curved glass with a quiet UI.
  // Built as a bent plane, so the canvas reads left to right from the pilot seats.
  const strip = (r0, r1, a0, a1, draw) => {
    const ct = canvasTex(1024, 192, draw);
    const g = new THREE.PlaneGeometry(1, 1, 32, 1), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i) + 0.5, v = p.getY(i) + 0.5;
      const a = a1 - u * (a1 - a0), r = r0 + v * (r1 - r0);
      p.setXYZ(i, Math.sin(a) * r, CH + 0.026, Math.cos(a) * r);   // just above the desk top's bevel
    }
    g.computeVertexNormals();
    const m = noHatch(add(g, new THREE.MeshBasicMaterial({ map: ct.tex })));
    return { ...ct, mesh: m };
  };
  const tiles = (g, w, h, col, labels) => {
    UI.bg(g, w, h, '#0b141c', '#070b10');
    labels.forEach((L, i) => {
      const x = 18 + i * ((w - 36) / labels.length), tw = (w - 36) / labels.length - 14;
      g.fillStyle = i === 1 ? col + '33' : 'rgba(255,255,255,.04)'; g.strokeStyle = col + (i === 1 ? 'cc' : '44'); g.lineWidth = 1.5;
      g.beginPath(); g.roundRect(x, 22, tw, h - 44, 18); g.fill(); g.stroke();
      g.strokeStyle = col; g.lineWidth = 2;
      g.beginPath(); g.arc(x + 34, h / 2, 13, 0, 7); g.stroke();                  // icon ring
      g.beginPath(); g.moveTo(x + 34, h / 2 - 7); g.lineTo(x + 34, h / 2 + 7); g.stroke();
      UI.label(g, x + 58, h / 2 - 4, L[0], '#d8eef6', 18); UI.label(g, x + 58, h / 2 + 20, L[1], col, 14);
    });
  };
  {                                   // André's strip: the third tile is the scanner (album.js keeps it live; tap it to scan)
    const L = [['SHIELDS', '82%'], ['LIFE SUP', 'NOMINAL'], ['SCANNER', 'READY']];
    const st = strip(3.36, 3.66, Math.PI + D(19), Math.PI + D(52), (g, w, h) => tiles(g, w, h, '#7fe9ff', L));
    dynamic(st.mesh); clickables.push(st.mesh);
    screens.scanTile = { ...st, set(v) { L[2][1] = v; tiles(st.ctx, st.canvas.width, st.canvas.height, '#7fe9ff', L); st.tex.needsUpdate = true; } };
  }
  strip(3.36, 3.66, Math.PI - D(52), Math.PI - D(31), (g, w, h) => tiles(g, w, h, '#ffb35c', [['FOLD DRIVE', 'READY'], ['SNACKS', 'LOW']]));

  // Displays set flush into the desk top (dark glass under the white surface)
  const deskScreens = [];
  const deskScreen = (a0, a1, draw) => { const d = strip(3.69, 3.93, a0, a1, () => {}); d.draw = draw; deskScreens.push(d); return d; };
  deskScreen(Math.PI + D(27), Math.PI + D(44), (g, w, h, t) => {         // André's side, left half: fold drive power (the camera station has the right half)
    UI.bg(g, w, h, '#071018', '#04080c'); UI.chip(g, 16, 14, 'FOLD DRIVE', '#7fe9ff');
    for (let i = 0; i < 48; i++) {
      if (200 + i * 16 > w - 24) break;
      const v = 0.35 + 0.3 * Math.sin(i * 0.4 + t * 2) + 0.15 * Math.sin(i * 1.7 - t * 3.3);
      g.fillStyle = i > 40 ? '#ffb35c' : '#7fe9ff'; g.globalAlpha = 0.85;
      g.beginPath(); g.roundRect(200 + i * 16, h - 18 - v * (h - 50), 10, v * (h - 50), 4); g.fill();
    }
    g.globalAlpha = 1; UI.label(g, 16, h - 22, `CHARGE ${screens.charge ?? 61}%`, '#d8eef6', 22);   // screens.charge: the jump fills it
  });
  screens.traj = deskScreen(Math.PI - D(44), Math.PI - D(7), (g, w, h, t) => {          // Botch's side: trajectory plot (at a planet: his system map, sysmap.js)
    UI.bg(g, w, h, '#0d0f1e', '#06060c'); UI.chip(g, 16, 14, 'TRAJECTORY', '#c9a7ff');
    g.strokeStyle = 'rgba(201,167,255,.25)'; g.lineWidth = 1;
    for (let x = 200; x < w - 20; x += 60) { g.beginPath(); g.moveTo(x, 20); g.lineTo(x, h - 20); g.stroke(); }
    g.strokeStyle = '#c9a7ff'; g.lineWidth = 2.5; g.beginPath();
    for (let x = 200; x < w - 20; x += 6) { const u = (x - 200) / (w - 220); const y = h * 0.75 - Math.sin(u * 2.4) * h * 0.45; x === 200 ? g.moveTo(x, y) : g.lineTo(x, y); }
    g.stroke();
    const u = (t * 0.05) % 1, px = 200 + u * (w - 220), py = h * 0.75 - Math.sin(u * 2.4) * h * 0.45;
    g.fillStyle = '#ffd36b'; g.beginPath(); g.arc(px, py, 7, 0, 7); g.fill();
    UI.label(g, 16, h - 22, 'ETA SOL  1.00 LD', '#d8eef6', 22);
  });
  dynamic(screens.traj.mesh); clickables.push(screens.traj.mesh);   // click: Botch's system map (in flight)
  { let last = -1; updaters.push(t => { if (t - last < 0.2) return; last = t; for (const d of deskScreens) { d.draw(d.ctx, d.canvas.width, d.canvas.height, t); d.tex.needsUpdate = true; } }); }

  // The yoke: Botch drives (a ship's yokeWheel cut down to two grips, on a column from the console)
  const YA = Math.PI - D(19);
  // stands on the desk top, in front of Botch: a low base, a short column leaning toward him, the wheel
  const yoke = dynamic(new THREE.Group()); yoke.position.copy(at(3.42, YA, 0.98)); yoke.lookAt(0, 0.98, 0); cockpit.add(yoke);
  add(new RoundedBoxGeometry(0.22, 0.05, 0.24, 3, 0.02), toon(PAL.ledge), 0, 0.025, 0, yoke);                     // base
  const column = add(new THREE.CylinderGeometry(0.03, 0.04, 0.2, 16), toon(PAL.metal), 0, 0.13, 0.04, yoke);
  column.rotation.x = 0.4;                                                                                        // leans toward the pilot
  const YW_Z = 0.1;
  const yokeWheel = dynamic(new THREE.Group()); yokeWheel.position.set(0, 0.24, YW_Z); yokeWheel.rotation.x = -0.35; yoke.add(yokeWheel);
  add(new RoundedBoxGeometry(0.2, 0.11, 0.07, 3, 0.03), toon(PAL.ledge), 0, 0, 0, yokeWheel);                     // hub
  add(new RoundedBoxGeometry(0.62, 0.045, 0.045, 2, 0.02), toon(PAL.shell), 0, 0, 0, yokeWheel);                // cross bar
  const gripL = new THREE.Object3D(), gripR = new THREE.Object3D();
  for (const sx of [-1, 1]) {
    const grip = add(new THREE.CapsuleGeometry(0.03, 0.17, 4, 12), toon(PAL.seatB, { kind: 'rubber' }), sx * 0.31, 0.07, 0, yokeWheel);
    grip.rotation.z = sx * 0.28;
    add(new THREE.SphereGeometry(0.018, 10, 8), glowS(0xff5a3c), sx * 0.34, 0.19, 0, yokeWheel).userData.noHatch = true;  // thumb buttons
    const gp = sx < 0 ? gripL : gripR; gp.position.set(sx * 0.31, 0.05, 0.01); yokeWheel.add(gp);
  }
  const hubScr = canvasTex(128, 64, (g, w, h) => { g.fillStyle = '#071016'; g.fillRect(0, 0, w, h); g.strokeStyle = '#7fe9ff'; g.lineWidth = 3; g.beginPath(); g.moveTo(16, 32); g.lineTo(112, 32); g.moveTo(64, 12); g.lineTo(64, 52); g.stroke(); g.strokeRect(44, 22, 40, 20); });
  noHatch(add(rface(0.15, 0.07, 0.02), new THREE.MeshBasicMaterial({ map: hubScr.tex }), 0, 0, 0.037, yokeWheel));
  // an invisible hit box round the wheel: clicking the yoke in flight hands it to Botch (flight.js sets userData.click)
  const yokeHit = dynamic(new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.42, 0.36), new THREE.MeshBasicMaterial({ visible: false })));
  yokeHit.position.set(0, 0.2, 0.05); yokeHit.userData.noHatch = true; yokeHit.visible = false; yoke.add(yokeHit); clickables.push(yokeHit);
  const joystick = { group: yoke, wheel: yokeWheel, grips: { left: gripL, right: gripR }, override: null, hit: yokeHit };   // act1.js sets override = {x, z}
  updaters.push(t => {
    if (joystick.override) { yokeWheel.rotation.z = joystick.override.z * 2.4; yokeWheel.position.z = YW_Z - joystick.override.x * 0.12; return; }
    yokeWheel.rotation.z = Math.sin(t * 0.7) * 0.06; yokeWheel.position.z = YW_Z;
  });

  // Service bay on Botch's side of the console: a bolt-on box with its hatch hanging half open,
  // circuit boards inside (Botch is in the middle of fixing them).
  {
    const sb = new THREE.Group(); sb.position.copy(at(4.17, Math.PI - D(27), 0)); sb.lookAt(0, 0, 0); sb.rotateX(0.49); cockpit.add(sb);   // leans back with the undercut   // +Z toward the pilots
    const W = 0.5, H = 0.36, Y = 0.32, Dp = 0.2;
    const boxM = toon(PAL.shell, { kind: 'plastic' }), darkM = toon(0x15181e, { side: THREE.BackSide });
    add(new THREE.BoxGeometry(W, H, Dp), darkM, 0, Y, -0.02, sb);                                                  // dark cavity
    for (const sx of [-1, 1]) add(new RoundedBoxGeometry(0.03, H + 0.04, Dp + 0.02, 2, 0.01), boxM, sx * (W / 2 + 0.01), Y, -0.02, sb);
    for (const sy of [-1, 1]) add(new RoundedBoxGeometry(W + 0.05, 0.03, Dp + 0.02, 2, 0.01), boxM, 0, Y + sy * (H / 2 + 0.01), -0.02, sb);
    // circuit boards standing in slots, with chips and a few LEDs
    const pcbM = toon(0x1f7a4a, { kind: 'plastic' }), chipM = toon(0x1a1d23), goldM = toon(0xd8b25a, { kind: 'brass' });
    for (let k = 0; k < 3; k++) {
      const bd = new THREE.Group(); bd.position.set(-0.15 + k * 0.15, Y - 0.02, -0.04); sb.add(bd);
      add(new THREE.BoxGeometry(0.01, 0.26, 0.16), pcbM, 0, 0, 0, bd);
      for (let c = 0; c < 3; c++) add(new THREE.BoxGeometry(0.008, 0.035, 0.035), chipM, 0.008, -0.08 + c * 0.07, -0.03 + (c % 2) * 0.05, bd);
      add(new THREE.BoxGeometry(0.012, 0.01, 0.14), goldM, 0, -0.128, 0, bd);                                       // edge connector
      noHatch(add(new THREE.SphereGeometry(0.006, 8, 6), glowS(k === 1 ? 0xff5a3c : 0x5ce0a0), 0.01, 0.1, 0.06, bd));
    }
    // a board half pulled out, leaning on the rim, and the hatch hanging open on its bottom hinge
    const loose = add(new THREE.BoxGeometry(0.16, 0.01, 0.22), pcbM, 0.02, Y - H / 2 + 0.03, 0.12, sb); loose.rotation.set(0.25, 0.3, 0);
    const hinge = new THREE.Group(); hinge.position.set(0, Y - H / 2 - 0.01, 0.08); hinge.rotation.x = 0.6; sb.add(hinge);
    add(new RoundedBoxGeometry(W + 0.04, H + 0.02, 0.025, 3, 0.01), boxM, 0, (H + 0.02) / 2, 0, hinge);
    add(new RoundedBoxGeometry(0.1, 0.02, 0.02, 2, 0.006), toon(PAL.metal), 0, H - 0.02, 0.02, hinge);
    // a screwdriver on the floor next to it
    const sd = new THREE.Group(); sd.position.set(0.32, 0.02, 0.22); sd.rotation.set(0, 0.7, Math.PI / 2); sb.add(sd);
    add(new THREE.CylinderGeometry(0.016, 0.016, 0.09, 10), toon(PAL.seatB, { kind: 'rubber' }), 0, 0, 0, sd);
    add(new THREE.CylinderGeometry(0.004, 0.004, 0.09, 6), toon(PAL.metal), 0, 0.09, 0, sd);
  }

  // snack bowl (Act 1, Scene 2): on its own little side tray, clipped to the left end of the console
  {
    const EA = Math.PI + CA;                                   // the console's left end
    const tray = new THREE.Group(); tray.position.copy(at(3.62, EA + D(5.5), 0.95)); tray.lookAt(0, 0.95, 0); cockpit.add(tray);
    const arm = add(new RoundedBoxGeometry(0.06, 0.04, 0.42, 2, 0.015), toon(PAL.metal), 0, -0.04, 0, tray);
    arm.rotation.y = Math.PI / 2; arm.position.x = 0.14;      // reaches back into the console's end cap
    add(new THREE.CylinderGeometry(0.2, 0.17, 0.04, 36), toon(PAL.shell, { kind: 'plastic' }), 0, -0.02, 0, tray);   // tray
    add(new THREE.CylinderGeometry(0.18, 0.18, 0.01, 36), toon(PAL.ledge), 0, 0.004, 0, tray);
    noHatch(add(new THREE.TorusGeometry(0.2, 0.005, 6, 48), glowS(0xffb35c), 0, -0.02, 0, tray)).rotation.x = Math.PI / 2;
    const bowl = dynamic(add(new THREE.SphereGeometry(0.16, 24, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), toon(0xe8873a), 0, 0.17, 0, tray));
    group.userData.snackBowl = bowl;                       // Botch takes it off the tray in Act 1, Scene 2
    for (let i = 0; i < 7; i++) {
      const sn = add(new THREE.IcosahedronGeometry(0.045, 0), toon([0x9c5cff, 0x5ce0a0, 0xffd36b][i % 3]), Math.cos(i * 2.4) * 0.08, -0.04 + (i % 2) * 0.03, Math.sin(i * 2.4) * 0.08, bowl);
      sn.rotation.set(i, i * 2, 0);
    }
  }

  // ---------- pilot seats (both face the window) ----------
  const seats = {};
  // Dragon-style bucket seats: white shell, black cushions, each pilot's colour as an accent stripe
  // Dragon-style bucket seats: a curved white shell that wraps the back, black quilted cushions,
  // rounded edges, and each pilot's colour as a stripe along the top of the shell.
  // The back is an arc (annulus sector) extruded upward, so it hugs whoever sits in it.
  const arcShell = (r0, r1, a0, a1, h, bevel = 0.015) => {
    const sh = new THREE.Shape();
    sh.absarc(0, 0, r1, a0, a1, false);
    sh.absarc(0, 0, r0, a1, a0, true);
    sh.closePath();
    const g = new THREE.ExtrudeGeometry(sh, { depth: h, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 32 });
    g.rotateX(-Math.PI / 2);         // extrude goes up; arc lies in XZ, bulging toward +Z (the seat's back)
    return g;
  };
  const mkSeat = (name, a, accent, scale, r = 2.85) => {
    const s = new THREE.Group();
    s.position.copy(at(r, a));                // close enough to reach the desk; knees go under it
    s.rotation.y = a + Math.PI;           // local -Z points out of the window
    s.scale.setScalar(scale);
    cockpit.add(s);
    const shellM = toon(PAL.shell), cushM = toon(PAL.seatDark, { kind: 'fabric' }), accM = toon(accent);
    add(new THREE.CylinderGeometry(0.34, 0.38, 0.04, 28), toon(PAL.metal), 0, 0.02, 0, s);
    add(new THREE.CylinderGeometry(0.08, 0.12, 0.42, 16), toon(PAL.metal), 0, 0.25, 0, s);
    add(new RoundedBoxGeometry(0.78, 0.12, 0.7, 3, 0.05), shellM, 0, 0.48, -0.06, s);          // seat pan (stops short of the back)
    add(new RoundedBoxGeometry(0.7, 0.08, 0.62, 3, 0.035), cushM, 0, 0.575, -0.08, s);       // seat cushion
    const back = new THREE.Group(); back.position.set(0, 0.56, 0.06); back.rotation.x = 0.16; s.add(back);   // sits behind the pan, not in it
    const A0 = Math.PI * 1.08, A1 = Math.PI * 1.92;             // arc behind the pilot (sin < 0 -> +Z)
    add(arcShell(0.43, 0.48, A0, A1, 0.7), shellM, 0, 0, 0, back);                           // back shell
    add(arcShell(0.39, 0.43, A0 + 0.12, A1 - 0.12, 0.58, 0.012), cushM, 0, 0.06, 0, back);   // back cushion
    add(arcShell(0.43, 0.485, A0, A1, 0.045, 0.01), accM, 0, 0.71, 0, back);                 // accent stripe
    for (const side of [-1, 1]) {
      add(new RoundedBoxGeometry(0.06, 0.2, 0.08, 2, 0.02), shellM, side * 0.46, 0.66, -0.04, s);   // armrest post
      add(new RoundedBoxGeometry(0.1, 0.07, 0.46, 3, 0.03), cushM, side * 0.46, 0.78, -0.08, s);    // armrest pad (ends before the back shell)
    }
    seats[name] = caster(s);
  };
  mkSeat('andre', Math.PI + D(17), PAL.seatA, 1.0, 3.02);   // pulled right up to the desk
  mkSeat('botch', Math.PI - D(19), PAL.seatB, 1.22);

  addTarget = group;
  // ---------- Hubert, the ship's computer (as in the story bible) ----------
  // A ring of light around the ceiling (its colour is his mood) and a small round eye
  // that rides a track and turns to whoever he's talking to.
  const HUB_R = 2.25, HUB_Y = 3.18;
  const MOODS = { neutral: 0x6fb8ff, disapproval: 0xffb347, delighted: 0xff5ad9, alarm: 0xff1208 };
  const track = new THREE.Mesh(new THREE.TorusGeometry(HUB_R, 0.06, 10, 96), toon(PAL.metal));
  track.rotation.x = Math.PI / 2; track.position.y = HUB_Y; group.add(track);
  const moodMat = glow(MOODS.neutral);
  // the glowing band under the rail IS his light: a flat diffuser strip facing down and out,
  // with lights spaced along it just beneath, so the colour pours down from the band
  const moodRing = noHatch(new THREE.Mesh(new THREE.TorusGeometry(HUB_R, 0.045, 8, 128), moodMat));
  moodRing.rotation.x = Math.PI / 2; moodRing.scale.z = 0.5; moodRing.position.y = HUB_Y - 0.08; group.add(moodRing);
  // The whole band glows, so its light must not pool in spots on the dome: a few soft lights
  // sit well inside and below the ring (low decay), and together they read as one even glow.
  const N_ML = 4;
  const moodLights = Array.from({ length: N_ML }, (_, k) => {
    const l = new THREE.PointLight(MOODS.neutral, 3, 8, 1.2);
    l.position.copy(at(HUB_R * 0.5, k / N_ML * Math.PI * 2 + 0.4, HUB_Y - 0.45)); group.add(l); return l;
  });
  for (let i = 0; i < 6; i++) {           // hangers from the ceiling
    const p = at(HUB_R, i / 6 * Math.PI * 2 + 0.3, HUB_Y + 0.15);
    add(new THREE.CylinderGeometry(0.02, 0.02, 0.3, 6), toon(PAL.metal), p.x, p.y, p.z);
  }
  const pod = caster(dynamic(new THREE.Group())); group.add(pod);          // the eye: moves along the track
  const podTurn = new THREE.Group(); pod.add(podTurn);    // turns to look
  add(new THREE.BoxGeometry(0.1, 0.12, 0.14), toon(PAL.metal), 0, 0.05, 0, pod);
  add(new THREE.SphereGeometry(0.15, 24, 16), toon(0xd9dde8, { kind: 'plastic' }), 0, -0.12, 0, podTurn);
  const lensRim = add(new THREE.TorusGeometry(0.085, 0.02, 8, 24), toon(PAL.seatDark), 0, -0.12, -0.13, podTurn);
  const lens = noHatch(add(new THREE.SphereGeometry(0.07, 20, 14), glow(MOODS.neutral), 0, -0.12, -0.12, podTurn));
  lens.scale.z = 0.5;
  const hubert = {
    target: new THREE.Vector3(0, 1.6, 2.6), angle: Math.PI, mood: 'neutral', chirp: 0,
    listeners: [],
    setMood(m) { this.mood = m; const c = MOODS[m] ?? MOODS.neutral; moodMat.color.setHex(c); lens.material.color.setHex(c); moodLights.forEach(l => l.color.setHex(c)); this.listeners.forEach(f => f(m)); },
    setGlow(v) { moodLights.forEach(l => l.intensity = v * 1.6 / N_ML); },   // same total light, spread round the band
    moods: Object.keys(MOODS)
  };
  let lastT = 0;
  const tmp = new THREE.Vector3();
  updaters.push(t => {
    const dt = Math.min(0.1, Math.max(0, t - lastT)); lastT = t;
    // ride the track to the point nearest the target, then aim the lens at it
    const want = Math.atan2(hubert.target.x, hubert.target.z);
    let d = Math.atan2(Math.sin(want - hubert.angle), Math.cos(want - hubert.angle));
    hubert.angle += d * (1 - Math.exp(-1.5 * dt));
    pod.position.copy(at(HUB_R, hubert.angle, HUB_Y - 0.05));
    tmp.copy(hubert.target);
    podTurn.lookAt(tmp);
    podTurn.rotateY(Math.PI);               // lens is on the pod's -Z side
    const pulse = 0.85 + 0.15 * Math.sin(t * 2.1);
    lens.scale.set(pulse, pulse, 0.5);
  });

  // ceiling light ring
  // indirect light lines, like the hidden coves in sleek white interiors
  group.add(noHatch(arcTube(RT - 0.02, YC - 0.03, 0, Math.PI * 2, 0.025, glowS(0xfff3e0), 128)));      // halo round the ceiling cap
  // light line between the tops of the wall modules (~2.0 m) and the bottom of the side windows (~2.35 m),
  // broken over the back door
  for (const [a0, a1] of [[W1 + 0.03, Math.PI * 2 - D(8)], [Math.PI * 2 + D(8), W0 + Math.PI * 2 - 0.03]]) {
    const cove = [], yS = sAtY(2.17); for (let k = 0; k <= 80; k++) cove.push(shell(a0 + k / 80 * (a1 - a0), yS, 0.03));
    // no ink on it: on a line this thin the outlines cut it into dashes
    const strip = dynamic(noHatch(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(cove), 320, 0.016, 8), glowS(0xd8e8ff))));
    strip.userData.glowLine = true; group.add(strip);
  }
  const lightRing = arcTube(1.45, capY(1.45) - 0.03, 0, Math.PI * 2, 0.05, glow(0xd8e6ff));
  group.add(noHatch(lightRing));

  // ---------- detail pass ----------
  // LED accent strips: along the floor edge and under the console lip
  // LED strip at the foot of the wall: an aluminium channel with a diffuser that glows
  {
    const ch = [[R - 0.005, 0.0], [R - 0.07, 0.0], [R - 0.07, 0.012], [R - 0.06, 0.05], [R - 0.005, 0.07]].map(([r, y]) => new THREE.Vector2(r, y));
    add(new THREE.LatheGeometry(ch, 160), toon(PAL.metal));
    const df = [[R - 0.062, 0.016], [R - 0.054, 0.048]].map(([r, y]) => new THREE.Vector2(r, y));
    noHatch(add(new THREE.LatheGeometry(df, 160), new THREE.MeshBasicMaterial({ color: LED, side: THREE.DoubleSide })));
  }
  { // light line under the desk lip: no ink on it (see glowLine in ink.js)
    const lip = dynamic(noHatch(arcTube(C0 + 0.02, CH - 0.1, Math.PI - CA, Math.PI + CA, 0.012, glowS(LED), 160)));
    lip.userData.glowLine = true; cockpit.add(lip);
  }
  // Wall modules between the ribs. No two neighbours alike: lockers, a vent, light columns,
  // a wall display, and the fabricator. All rounded, with thin sharp accent lines.
  const solid0 = W1, solidSpan = Math.PI * 2 - GAP;
  const FAB_A = solid0 + 8 / 12 * solidSpan;          // the fabricator takes this slot (right of the hatch)
  const MODS = ['deck', null, 'kitchen', null, 'light', null, 'light', 'fab', 'locker', null, null, 'display'];   // 3, 7, 10: built-in bays (below)   // slot 5 is the door
  const schematic = canvasTex(256, 320, (g, w, h) => {
    g.fillStyle = '#071118'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#7fe9ff'; g.lineWidth = 1.5;
    g.beginPath(); g.ellipse(w / 2, 120, 95, 95, 0, 0, 7); g.stroke();
    g.beginPath(); g.ellipse(w / 2, 120, 55, 55, 0, 0, 7); g.stroke();
    g.beginPath(); g.arc(w / 2, 120, 95, Math.PI * 1.08, Math.PI * 1.92, false); g.lineWidth = 6; g.strokeStyle = '#ffd36b'; g.stroke();
    g.fillStyle = '#7fe9ff'; g.font = '600 15px "Helvetica Neue", Arial, sans-serif';
    g.fillText('DECK 1 · CABIN', 20, 250); g.fillStyle = '#9fc6d8'; g.font = '13px "Helvetica Neue", Arial, sans-serif';
    g.fillText('HULL INTEGRITY  97%', 20, 274); g.fillText('O2  20.9%   CO2  0.04%', 20, 294);
  });
  for (let i = 0; i < 12; i++) {
    const a = solid0 + (i + 1) / 12 * solidSpan;                 // centre between two ribs
    if (a > W1 + solidSpan - 0.02) continue;
    const kind = MODS[i];
    const pnl = new THREE.Group(); pnl.position.copy(at(R - 0.04, a, -0.5)); pnl.lookAt(0, -0.5, 0); group.add(pnl);
    pnl.rotateX(0.06); pnl.translateZ(-1.2 * 0.06);   // lean in with the wall as it starts to curve (keeps the top out of the shell)
    if (kind && kind !== 'fab') {
      add(rslab(1.0, 1.3, 0.12, 0.03), toon(PAL.wallDark), 0, 1.85, 0, pnl);
      if (kind === 'locker') {
        add(rslab(0.42, 1.2, 0.08, 0.03), toon(PAL.wall, { kind: 'panelO2' }), -0.22, 1.85, 0.03, pnl);
        add(rslab(0.42, 1.2, 0.08, 0.03), toon(PAL.wall, { kind: 'panelO2' }), 0.22, 1.85, 0.03, pnl);
        for (const x of [-0.05, 0.05]) add(rslab(0.025, 0.28, 0.012, 0.012, 0.005), toon(PAL.seatDark), x, 1.85, 0.065, pnl);
        noHatch(add(new THREE.BoxGeometry(0.1, 0.012, 0.01), glowS(i % 2 ? 0x5ce0a0 : 0xffb35c), -0.3, 2.38, 0.065, pnl));
      } else if (kind === 'vent') {
        // a fan housing: a deep round shroud standing out of the panel, the fan inside it behind a grille
        add(rslab(0.86, 1.18, 0.1, 0.03), toon(PAL.wall), 0, 1.85, 0.03, pnl);
        const FY = 1.85, FR = 0.3;
        add(new THREE.TorusGeometry(FR + 0.02, 0.035, 12, 48), toon(PAL.shell, { kind: 'plastic' }), 0, FY, 0.11, pnl);              // rim
        add(new THREE.CylinderGeometry(FR, FR, 0.14, 48, 1, true), toon(PAL.ledge, { side: THREE.BackSide }), 0, FY, 0.06, pnl).rotation.x = Math.PI / 2;   // shroud
        add(new THREE.CircleGeometry(FR, 48), toon(0x15181e), 0, FY, -0.005, pnl);                                                  // dark back
        add(new THREE.CylinderGeometry(0.06, 0.06, 0.05, 20), toon(PAL.metal), 0, FY, 0.02, pnl).rotation.x = Math.PI / 2;          // hub
        const fan = dynamic(new THREE.Group()); fan.position.set(0, FY, 0.025); pnl.add(fan);
        for (let k = 0; k < 7; k++) {
          const b = new THREE.Group(); b.rotation.z = k / 7 * Math.PI * 2; fan.add(b);
          const bl = add(new RoundedBoxGeometry(0.08, 0.22, 0.008, 2, 0.003), toon(PAL.metal), 0, 0.15, 0, b); bl.rotation.y = 0.5;
        }
        updaters.push(t => fan.rotation.z = t * 3.1);
        // grille in front of the fan: thin rings and four spokes
        const grM = toon(PAL.rib);
        for (const r of [0.08, 0.15, 0.22, 0.29]) add(new THREE.TorusGeometry(r, 0.005, 6, 40), grM, 0, FY, 0.1, pnl);
        for (let k = 0; k < 4; k++) add(new THREE.BoxGeometry(0.008, FR * 2, 0.008), grM, 0, FY, 0.1, pnl).rotation.z = k * Math.PI / 4;
      } else if (kind === 'light') {
        add(rslab(0.86, 1.18, 0.1, 0.03), toon(PAL.wall), 0, 1.85, 0.03, pnl);
        noHatch(add(new RoundedBoxGeometry(0.06, 1.0, 0.02, 2, 0.01), glowS(0xfff1d6), 0, 1.85, 0.07, pnl));
      } else if (kind === 'display') {
        add(rslab(0.86, 1.18, 0.1, 0.03), toon(PAL.wall, { kind: 'panel03' }), 0, 1.85, 0.03, pnl);
        add(rslab(0.53, 0.65, 0.05, 0.01, 0.003), toon(BEZEL, { kind: 'plastic' }), 0, 1.95, 0.062, pnl);
        noHatch(add(rface(0.49, 0.61, 0.035), new THREE.MeshBasicMaterial({ map: schematic.tex }), 0, 1.95, 0.08, pnl));
      } else if (kind === 'deck') {
        // ship status wall: four screens on a clean grid (equal 4 cm margins, 3 cm gaps)
        add(rslab(0.86, 1.18, 0.1, 0.03), toon(PAL.wall, { kind: 'wallplate' }), 0, 1.85, 0.03, pnl);
        const scrAt = (x, y, w, h, tex) => {
          add(rslab(w + 0.024, h + 0.024, 0.04, 0.01, 0.003), toon(BEZEL, { kind: 'plastic' }), x, y, 0.062, pnl);
          noHatch(add(rface(w, h, 0.03), new THREE.MeshBasicMaterial({ map: tex }), x, y, 0.082, pnl));
        };
        const CWd = 0.375, XC = 0.2025, R1 = 2.17, R2 = 1.76, R3 = 1.44;
        const F = (px, wt = 400) => `${wt} ${px}px "Helvetica Neue", Arial, sans-serif`;
        scrAt(-XC, R1, CWd, 0.46, schematic.tex);
        const gauges = canvasTex(256, 314, () => {}), log = canvasTex(512, 197, () => {}), env = canvasTex(512, 184, () => {});
        scrAt(XC, R1, CWd, 0.46, gauges.tex);
        scrAt(0, R2, 0.78, 0.3, log.tex);
        scrAt(0, R3, 0.78, 0.28, env.tex);
        const LOG = ['SCAN · SIGNAL NEAR SOL · STRONGER', 'GALLEY · COOKIES 4 (WAS 11)', 'HULL · MICRO-DENT, PORT SIDE', 'B. · "FIXED IT" (UNVERIFIED)', 'FOLD DRIVE · COOLING', 'A. · SIGH LOGGED'];
        const power = Array.from({ length: 60 }, (_, k) => 0.55 + 0.08 * Math.sin(k * 0.4) + 0.04 * Math.sin(k * 1.7));
        let lastG = -1;
        updaters.push(t => {
          if (t - lastG < 0.25) return; lastG = t;
          // gauges: three rings
          { const g = gauges.ctx, w = 256, h = 314;
            g.fillStyle = '#071118'; g.fillRect(0, 0, w, h);
            const ring = (cy, v, label, val, col) => {
              g.strokeStyle = 'rgba(127,233,255,.16)'; g.lineWidth = 7; g.beginPath(); g.arc(62, cy, 33, Math.PI * 0.75, Math.PI * 2.25); g.stroke();
              g.strokeStyle = col; g.beginPath(); g.arc(62, cy, 33, Math.PI * 0.75, Math.PI * (0.75 + 1.5 * v)); g.stroke();
              g.fillStyle = col; g.font = F(19, 300); g.textAlign = 'center'; g.fillText(val, 62, cy + 7); g.textAlign = 'left';
              g.fillStyle = '#9fc6d8'; g.font = F(15, 600); g.fillText(label, 112, cy + 5);
            };
            ring(56, 0.97, 'HULL', '97', '#7fe9ff');
            ring(157, 0.61 + Math.sin(t * 0.2) * 0.01, 'POWER', '61', '#ffd36b');
            ring(258, 0.42, 'TEMP', '21°', '#5ce0a0');
            gauges.tex.needsUpdate = true; }
          // ship log + clock
          { const g = log.ctx, w = 512, h = 197;
            g.fillStyle = '#071118'; g.fillRect(0, 0, w, h);
            g.fillStyle = '#7fe9ff'; g.font = F(16, 600); g.letterSpacing = '3px'; g.fillText('SHIP LOG', 18, 30); g.letterSpacing = '0px';
            const tt = Math.floor(t), hh = String(14 + Math.floor(tt / 3600) % 24).padStart(2, '0'), mm = String(Math.floor(tt / 60) % 60 + 27).padStart(2, '0'), ss = String(tt % 60).padStart(2, '0');
            g.fillStyle = '#d8eef6'; g.font = F(30, 200); g.textAlign = 'right'; g.fillText(`${hh}:${mm}:${ss}`, w - 18, 34); g.textAlign = 'left';
            const off = Math.floor(t / 3) % LOG.length;
            for (let k = 0; k < 4; k++) {
              const line = LOG[(off + k) % LOG.length];
              g.globalAlpha = 1 - k * 0.2; g.fillStyle = k === 0 ? '#ffd36b' : '#9fc6d8'; g.font = F(16, 400);
              g.fillText('›  ' + line, 18, 70 + k * 32);
            }
            g.globalAlpha = 1; log.tex.needsUpdate = true; }
          // environment: bars, a power trace, system lights
          { const g = env.ctx, w = 512, h = 184;
            g.fillStyle = '#071118'; g.fillRect(0, 0, w, h);
            const bar = (y, label, v) => {
              g.fillStyle = '#9fc6d8'; g.font = F(14, 600); g.fillText(label, 18, y);
              g.fillStyle = 'rgba(127,233,255,.15)'; g.beginPath(); g.roundRect(18, y + 8, 200, 8, 4); g.fill();
              g.fillStyle = '#7fe9ff'; g.beginPath(); g.roundRect(18, y + 8, 200 * v, 8, 4); g.fill();
            };
            bar(30, 'GRAVITY  0.98 G', 0.98); bar(74, 'PRESSURE  101 kPa', 0.9 + Math.sin(t) * 0.01); bar(118, 'O₂  20.9 %', 0.84);
            // power trace
            power.push(0.55 + 0.08 * Math.sin(t * 0.9) + 0.04 * Math.sin(t * 3.1)); power.shift();
            g.strokeStyle = 'rgba(255,211,107,.25)'; g.strokeRect(246, 16, 246, 76);
            g.strokeStyle = '#ffd36b'; g.lineWidth = 2; g.beginPath();
            power.forEach((v, k) => { const x = 248 + k * 4.1, y = 90 - v * 70; k ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke();
            g.fillStyle = '#ffd36b'; g.font = F(12, 600); g.fillText('POWER DRAW', 252, 32);
            // system lights
            ['NAV', 'COMMS', 'FOLD', 'GALLEY'].forEach((n, k) => {
              const ok = !(n === 'FOLD' && (t % 4) < 0.5), x = 252 + k * 62;
              g.fillStyle = ok ? '#5ce0a0' : '#ffb35c'; g.beginPath(); g.arc(x + 5, 130, 5, 0, 7); g.fill();
              g.fillStyle = '#9fc6d8'; g.font = F(12, 600); g.fillText(n, x - 2, 156);
            });
            env.tex.needsUpdate = true; }
        });
      } else if (kind === 'kitchen') {
        // galley: a counter shelf with a coffee machine and a cookie jar, a microwave above
        add(rslab(0.86, 1.18, 0.1, 0.03), toon(PAL.wall), 0, 1.85, 0.03, pnl);
        add(new RoundedBoxGeometry(0.9, 0.04, 0.34, 3, 0.015), toon(PAL.shell, { kind: 'plastic' }), 0, 1.42, 0.2, pnl);   // counter
        noHatch(add(new THREE.BoxGeometry(0.8, 0.01, 0.01), glowS(0xfff1d6), 0, 1.395, 0.37, pnl));                        // light under the lip
        // coffee machine
        const cm = new THREE.Group(); cm.position.set(-0.22, 1.44, 0.18); pnl.add(cm);
        add(new RoundedBoxGeometry(0.22, 0.32, 0.24, 3, 0.04), toon(0x2a2e36, { kind: 'plastic' }), 0, 0.16, 0, cm);
        add(new RoundedBoxGeometry(0.16, 0.04, 0.08, 2, 0.015), toon(PAL.metal), 0, 0.24, 0.12, cm);                        // spout head
        add(new THREE.CylinderGeometry(0.035, 0.03, 0.07, 16), toon(0xf1f3f6, { kind: 'plastic' }), 0, 0.035, 0.08, cm);   // cup
        noHatch(add(new THREE.CircleGeometry(0.012, 12), glowS(0x5ce0a0), 0.07, 0.27, 0.121, cm));
        // cups next to it: two stacked, one on its own
        const cupM = toon(0xf1f3f6, { kind: 'plastic' });
        for (const [x, y, z] of [[0.0, 0, 0], [0.0, 0.055, 0], [0.085, 0, 0.03]]) {
          const c = add(new THREE.CylinderGeometry(0.03, 0.025, 0.06, 16), cupM, -0.01 + x, 1.47 + y, 0.2 + z, pnl);
          add(new THREE.TorusGeometry(0.016, 0.005, 6, 12, Math.PI), cupM, 0.032, 0, 0, c).rotation.z = -Math.PI / 2;
        }
        // cookie jar (glass, cookies inside, wooden lid)
        const cj = new THREE.Group(); cj.position.set(0.22, 1.44, 0.18); pnl.add(cj);
        for (let k = 0; k < 6; k++) add(new THREE.CylinderGeometry(0.04, 0.04, 0.014, 14), toon(0xc8955a, { kind: 'wood' }), (k % 2 - 0.5) * 0.03, 0.02 + k * 0.022, (k % 3 - 1) * 0.015, cj).rotation.set(k * 0.4, 0, k * 0.3);
        const jar = add(new THREE.CylinderGeometry(0.075, 0.07, 0.17, 24, 1, true), new THREE.MeshStandardMaterial({ color: 0xcfeeff, transparent: true, opacity: 0.25, depthWrite: false, side: THREE.DoubleSide }), 0, 0.085, 0, cj); jar.layers.set(1);
        add(new THREE.CylinderGeometry(0.08, 0.08, 0.025, 24), toon(0xc89a62, { kind: 'wood' }), 0, 0.18, 0, cj);
        add(new THREE.SphereGeometry(0.018, 10, 8), toon(0xc89a62, { kind: 'wood' }), 0, 0.2, 0, cj);
        // microwave (built in, above)
        add(new RoundedBoxGeometry(0.62, 0.34, 0.3, 3, 0.03), toon(PAL.shell, { kind: 'plastic' }), 0, 2.08, 0.12, pnl);
        add(rslab(0.4, 0.24, 0.03, 0.01, 0.004), toon(0x14181e, { kind: 'plastic' }), -0.07, 2.08, 0.27, pnl);
        const mw = canvasTex(128, 64, (g, w, h) => { g.fillStyle = '#071016'; g.fillRect(0, 0, w, h); g.fillStyle = '#7fe9ff'; g.font = '300 30px "Helvetica Neue", Arial, sans-serif'; g.fillText('0:42', 18, 44); });
        noHatch(add(rface(0.1, 0.05, 0.01), new THREE.MeshBasicMaterial({ map: mw.tex }), 0.21, 2.12, 0.272, pnl));
        add(new RoundedBoxGeometry(0.02, 0.1, 0.02, 2, 0.006), toon(PAL.metal), 0.21, 2.02, 0.28, pnl);
      } else if (kind === 'table') {
        // kitchen cupboard (the table hangs off this module, built below): open shelves, glass door
        add(rslab(0.86, 1.18, 0.1, 0.03), toon(PAL.wall), 0, 1.85, 0.03, pnl);
        { const cm = toon(PAL.shell, { kind: 'plastic' });                                                                     // hollow cabinet: sides, top, bottom
          for (const sx of [-1, 1]) add(new RoundedBoxGeometry(0.03, 0.72, 0.28, 2, 0.01), cm, sx * 0.415, 2.05, 0.15, pnl);
          for (const sy of [-1, 1]) add(new RoundedBoxGeometry(0.86, 0.03, 0.28, 2, 0.01), cm, 0, 2.05 + sy * 0.345, 0.15, pnl); }
        add(new THREE.BoxGeometry(0.78, 0.64, 0.02), toon(0x2a2e36), 0, 2.05, 0.06, pnl);                                          // dark back
        for (const y of [1.84, 2.08]) add(new RoundedBoxGeometry(0.78, 0.015, 0.22, 2, 0.006), toon(PAL.metal), 0, y, 0.18, pnl);  // shelves
        // spice jars (bottom shelf)
        const spice = [0xc0502a, 0xe8b23a, 0x6a8c3a, 0x8a5a3a, 0xd8d0b0, 0xb03a5a];
        spice.forEach((c, k) => {
          const x = -0.32 + k * 0.075;
          add(new THREE.CylinderGeometry(0.022, 0.022, 0.07, 12), toon(c, { kind: 'plastic' }), x, 1.885, 0.2, pnl);
          add(new THREE.CylinderGeometry(0.024, 0.024, 0.018, 12), toon(PAL.metal), x, 1.929, 0.2, pnl);
        });
        // plates and bowls (middle shelf), mugs (top)
        for (let k = 0; k < 5; k++) add(new THREE.CylinderGeometry(0.11, 0.09, 0.012, 24), toon(0xf4f1ea, { kind: 'plastic' }), -0.2, 2.096 + k * 0.014, 0.18, pnl);
        for (let k = 0; k < 3; k++) add(new THREE.SphereGeometry(0.07, 16, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), toon([0x7fb8d8, 0xe8873a, 0x9fd0a8][k], { kind: 'plastic' }), 0.12 + k * 0.1, 2.16, 0.18, pnl);
        for (let k = 0; k < 4; k++) add(new THREE.CylinderGeometry(0.028, 0.024, 0.06, 14), toon(0xf1f3f6, { kind: 'plastic' }), -0.28 + k * 0.08, 2.33, 0.18, pnl);
        const gd = add(rface(0.8, 0.66, 0.04), new THREE.MeshStandardMaterial({ color: 0xcfeeff, transparent: true, opacity: 0.12, roughness: 0.05, depthWrite: false }), 0, 2.05, 0.295, pnl);
        gd.layers.set(1);
        add(new RoundedBoxGeometry(0.02, 0.18, 0.02, 2, 0.006), toon(PAL.metal), 0.36, 1.98, 0.31, pnl);
      }
    }
    if (![0, 1, 2, 5, 8, 9, 10].includes(i)) { const lp = shell(a, YS + 0.75, 0.01), lamp = noHatch(add(new THREE.SphereGeometry(0.05, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), glowS(0xffe6b0), lp.x, lp.y, lp.z));
      lamp.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), shellNormal(a, YS + 0.75)); }
  }

  // ---------- built-in bays ----------
  // A recess in the wall the size of a module (or a low one at the floor), with the same dark rounded
  // frame as every wall module. Returns the group (+Z into the room) and the opening's centre height.
  const bay = (A, { y0 = 0.77, w = 0.86, h = 1.16, dep = 0.32, fw = 1.0, fh = 1.3, inner = PAL.wallDark } = {}) => {
    const g = new THREE.Group(); g.position.copy(at(R + 0.03, A, 0)); g.lookAt(0, 0, 0); group.add(g);
    g.rotateX(0.06); g.translateZ(-0.7 * 0.06);
    const yc = y0 + h / 2, inM = toon(inner);
    add(rslab(w, h, 0.08, 0.03), inM, 0, yc, -dep + 0.02, g);
    for (const sx of [-1, 1]) add(new RoundedBoxGeometry(0.03, h, dep, 2, 0.012), inM, sx * (w / 2 - 0.015), yc, -dep / 2 + 0.02, g);
    for (const sy of [-1, 1]) add(new RoundedBoxGeometry(w, 0.03, dep, 2, 0.012), inM, 0, yc + sy * (h / 2 - 0.015), -dep / 2 + 0.02, g);
    const fp = rrect(new THREE.Shape(), -fw / 2, yc - fh / 2, fw, fh, 0.12);
    fp.holes.push(rrect(new THREE.Path(), -w / 2, yc - h / 2, w, h, 0.08));
    add(new THREE.ExtrudeGeometry(fp, { depth: 0.03, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 3, curveSegments: 10 }), toon(PAL.wallDark), 0, 0, 0.07, g);
    return { g, yc };
  };
  const glassM = () => new THREE.MeshStandardMaterial({ color: 0xcfeeff, transparent: true, opacity: 0.13, roughness: 0.05, depthWrite: false });

  // Dishwasher: built in under the galley counter (slot 2), its door flush with the wall
  {
    const { g, yc } = bay(slotA(2), { y0: 0.06, w: 0.8, h: 0.56, fw: 0.9, fh: 0.66, dep: 0.5 });
    add(new RoundedBoxGeometry(0.78, 0.54, 0.03, 3, 0.012), toon(PAL.shell, { kind: 'plastic' }), 0, yc, 0.05, g);        // door
    add(new RoundedBoxGeometry(0.5, 0.025, 0.03, 2, 0.01), toon(PAL.metal), 0, yc + 0.2, 0.08, g);                         // handle
    const dw = canvasTex(128, 48, (c) => { c.fillStyle = '#071016'; c.fillRect(0, 0, 128, 48); c.fillStyle = '#5ce0a0'; c.font = '300 24px "Helvetica Neue", Arial, sans-serif'; c.fillText('CLEAN', 26, 32); });
    noHatch(add(rface(0.11, 0.04, 0.01), new THREE.MeshBasicMaterial({ map: dw.tex }), 0.28, yc + 0.2, 0.07, g));
  }

  // Kitchen cupboard (slot 3): the module itself is the cupboard: shelves, spices, plates, a glass door
  {
    const { g, yc } = bay(slotA(3), { inner: 0xe8ebef });
    noHatch(add(new THREE.PlaneGeometry(0.78, 0.04), glowS(0xfff1d6), 0, yc + 0.54, -0.12, g)).rotation.x = Math.PI / 2;   // light along the top
    const shelfY = [yc - 0.3, yc - 0.02, yc + 0.26];
    for (const y of shelfY) add(new RoundedBoxGeometry(0.8, 0.015, 0.26, 2, 0.006), toon(PAL.metal), 0, y, -0.13, g);
    const spice = [0xc0502a, 0xe8b23a, 0x6a8c3a, 0x8a5a3a, 0xd8d0b0, 0xb03a5a, 0x3a6a9a, 0xe07a5a];
    spice.forEach((c, k) => {
      const x = -0.33 + k * 0.094;
      add(new THREE.CylinderGeometry(0.024, 0.024, 0.08, 12), toon(c, { kind: 'plastic' }), x, shelfY[0] + 0.048, -0.1, g);
      add(new THREE.CylinderGeometry(0.026, 0.026, 0.02, 12), toon(PAL.metal), x, shelfY[0] + 0.098, -0.1, g);
    });
    for (let k = 0; k < 6; k++) add(new THREE.CylinderGeometry(0.12, 0.1, 0.012, 24), toon(0xf4f1ea, { kind: 'plastic' }), -0.2, shelfY[1] + 0.014 + k * 0.014, -0.14, g);
    for (let k = 0; k < 2; k++) add(new THREE.SphereGeometry(0.075, 16, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), toon([0x7fb8d8, 0xe8873a][k], { kind: 'plastic' }), 0.12 + k * 0.15, shelfY[1] + 0.085, -0.13, g);
    for (let k = 0; k < 5; k++) add(new THREE.CylinderGeometry(0.03, 0.025, 0.07, 14), toon([0xf1f3f6, 0xf1f3f6, 0x9fd0a8, 0xf1f3f6, 0xe8b07a][k], { kind: 'plastic' }), -0.28 + k * 0.14, shelfY[2] + 0.044, -0.12, g);
    const gd = add(rface(0.84, 1.14, 0.07), glassM(), 0, yc, 0.045, g); gd.layers.set(1);
    add(new RoundedBoxGeometry(0.02, 0.2, 0.02, 2, 0.006), toon(PAL.metal), 0.36, yc, 0.07, g);
  }

  // Vent (slot 10): the module is the vent: a white face plate with a round hole, a deep shroud
  // behind it, the fan spinning inside, and a grille across the hole
  {
    const { g, yc } = bay(slotA(10), { inner: 0x15181e, dep: 0.36 });
    const FR = 0.34;
    const face = rrect(new THREE.Shape(), -0.43, yc - 0.58, 0.86, 1.16, 0.08);
    const hole = new THREE.Path(); hole.absarc(0, yc, FR, 0, Math.PI * 2, true); face.holes.push(hole);
    add(new THREE.ExtrudeGeometry(face, { depth: 0.02, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.006, bevelSegments: 2, curveSegments: 40 }), toon(PAL.wall), 0, 0, 0.03, g);
    add(new THREE.TorusGeometry(FR, 0.02, 10, 48), toon(PAL.shell, { kind: 'plastic' }), 0, yc, 0.055, g);                 // rim
    add(new THREE.CylinderGeometry(FR, FR, 0.3, 48, 1, true), toon(0x2a2e36, { side: THREE.BackSide }), 0, yc, -0.12, g).rotation.x = Math.PI / 2;   // shroud
    add(new THREE.CylinderGeometry(0.07, 0.07, 0.08, 20), toon(PAL.metal), 0, yc, -0.18, g).rotation.x = Math.PI / 2;     // motor hub
    for (let k = 0; k < 3; k++) add(new THREE.BoxGeometry(0.012, FR * 2, 0.012), toon(PAL.rib), 0, yc, -0.22, g).rotation.z = k * Math.PI / 3;   // motor struts
    const fan = dynamic(new THREE.Group()); fan.position.set(0, yc, -0.14); g.add(fan);
    for (let k = 0; k < 7; k++) {
      const b = new THREE.Group(); b.rotation.z = k / 7 * Math.PI * 2; fan.add(b);
      add(new RoundedBoxGeometry(0.1, 0.26, 0.008, 2, 0.003), toon(PAL.metal), 0, 0.17, 0, b).rotation.y = 0.5;
    }
    updaters.push(t => fan.rotation.z = t * 3.1);
    const grM = toon(PAL.rib);
    for (const r of [0.09, 0.17, 0.25, 0.32]) add(new THREE.TorusGeometry(r, 0.005, 6, 40), grM, 0, yc, 0.03, g);
    for (let k = 0; k < 4; k++) add(new THREE.BoxGeometry(0.008, FR * 2, 0.008), grM, 0, yc, 0.03, g).rotation.z = k * Math.PI / 4;
  }

  // ---------- the fabricator (slot 7): the module IS the printer ----------
  // Top: its touch screen (pick what to print). Below: the print chamber behind glass, a head on a
  // gantry, the job growing layer by layer. Under it at the floor: a filament drawer.
  const FAB_SLOT_A = slotA(7);
  const fab = { progress: 0, job: null };
  {
    const { g: fg, yc } = bay(FAB_SLOT_A, { inner: 0x1b2129 });
    const CY = yc - 0.12, CHh = 0.86, CW = 0.84;
    noHatch(add(new THREE.BoxGeometry(CW - 0.1, 0.01, 0.01), glowS(0xd8f6ff), 0, CY + CHh / 2 - 0.04, -0.05, fg));
    add(new RoundedBoxGeometry(0.4, 0.025, 0.18, 2, 0.01), toon(PAL.metal), 0, CY - CHh / 2 + 0.06, -0.12, fg);            // bed
    add(new THREE.CylinderGeometry(0.008, 0.008, CW - 0.08, 8), toon(PAL.metal), 0, CY + 0.25, -0.1, fg).rotation.z = Math.PI / 2;
    const head = dynamic(new THREE.Group()); head.position.set(0, CY + 0.25, -0.1); fg.add(head);
    add(new RoundedBoxGeometry(0.06, 0.05, 0.06, 2, 0.014), toon(PAL.shell), 0, 0, 0, head);
    add(new THREE.ConeGeometry(0.012, 0.035, 8), toon(0xd8b25a, { kind: 'brass' }), 0, -0.042, 0, head).rotation.x = Math.PI;
    const tip = noHatch(add(new THREE.SphereGeometry(0.007, 8, 6), glow(0xffb35c), 0, -0.062, 0, head));
    const job = dynamic(new THREE.Group()); job.position.set(0, CY - CHh / 2 + 0.075, -0.12); job.scale.setScalar(1.3); fg.add(job);
    const JOBS = {
      HYPERSPANNER: (p, m) => { add(new THREE.CylinderGeometry(0.012, 0.014, 0.11, 12), m, 0, 0.055, 0, p); add(new THREE.TorusGeometry(0.02, 0.007, 8, 16), m, 0, 0.115, 0, p).rotation.x = Math.PI / 2; for (const sx of [-1, 1]) add(new RoundedBoxGeometry(0.012, 0.05, 0.016, 2, 0.004), m, sx * 0.017, 0.15, 0, p); },
      'SPARE MUG': (p, m) => { add(new THREE.CylinderGeometry(0.045, 0.04, 0.1, 20), m, 0, 0.05, 0, p); add(new THREE.TorusGeometry(0.025, 0.007, 6, 14, Math.PI), m, 0.045, 0.05, 0, p).rotation.z = -Math.PI / 2; },
      'SNACK CLIP': (p, m) => { for (const sy of [-1, 1]) add(new RoundedBoxGeometry(0.12, 0.012, 0.025, 2, 0.005), m, 0, 0.03 + sy * 0.012, 0, p); add(new THREE.TorusGeometry(0.018, 0.006, 6, 14), m, -0.06, 0.03, 0, p); }
    };
    const NAMES = Object.keys(JOBS);
    const jobCol = { HYPERSPANNER: 0x3aa5c8, 'SPARE MUG': 0xf1f3f6, 'SNACK CLIP': 0xffd36b };
    const part = new THREE.Group(); job.add(part);
    const layer = noHatch(add(new THREE.CircleGeometry(0.05, 16), glow(0xffd36b), 0, 0, 0, job)); layer.rotation.x = -Math.PI / 2; layer.visible = false;
    const JOB_H = 0.175, PRINT_S = 8;
    fab.state = 'idle'; fab.t0 = 0; fab.now = 0;
    const setJob = (name) => { while (part.children.length) part.remove(part.children[0]); fab.job = name; if (name) JOBS[name](part, toon(jobCol[name], { kind: 'plastic' })); };
    fab.print = (name) => { if (fab.state === 'printing') return; setJob(name); fab.state = 'printing'; fab.t0 = fab.now; };
    updaters.push(t => {
      fab.now = t;
      let pr = 0;
      if (fab.state === 'printing') { pr = Math.min(1, (t - fab.t0) / PRINT_S); if (pr >= 1) fab.state = 'done'; }
      else if (fab.state === 'done') pr = 1;
      fab.progress = pr;
      part.visible = fab.state !== 'idle';
      part.scale.y = Math.max(0.001, pr); layer.position.y = pr * JOB_H; layer.visible = fab.state === 'printing';
      head.position.x = fab.state === 'printing' ? Math.sin(t * 9.0) * 0.05 + Math.sin(t * 2.3) * 0.02 : 0.3;
      head.position.y = CY - CHh / 2 + 0.075 + (fab.state === 'printing' ? Math.max(0.1, pr * JOB_H * 1.3 + 0.08) : 0.45);
      tip.visible = fab.state === 'printing';
    });
    const gl = add(rface(CW, CHh, 0.07), glassM(), 0, CY, 0.045, fg); gl.layers.set(1);
    // the screen fills the top of the module, flush with the glass
    const SH = 0.24, SY = yc + 0.58 - SH / 2 - 0.02;
    add(rslab(CW, SH + 0.02, 0.06, 0.03, 0.006), toon(BEZEL, { kind: 'plastic' }), 0, SY, 0.012, fg);   // front face 8 mm behind the screen (same depth = z-fighting)
    const st = canvasTex(512, 150, () => {});
    const scr = dynamic(noHatch(add(rface(CW - 0.04, SH - 0.02, 0.05), new THREE.MeshBasicMaterial({ map: st.tex }), 0, SY, 0.056, fg)));   // (dynamic: kept out of the merge, so clicks can find it)
    scr.userData.click = (uv) => { if (fab.state !== 'printing' && uv.y > 0.42) fab.print(NAMES[Math.min(2, Math.floor(uv.x * 3))]); };
    scr.userData.hint = (uv) => fab.state !== 'printing' && uv.y > 0.42 ? 'PRINT · ' + NAMES[Math.min(2, Math.floor(uv.x * 3))] : null;
    clickables.push(scr);
    let lastKey = '';
    updaters.push(() => {
      const p = Math.round(fab.progress * 100), key = fab.state + p + fab.job;
      if (key === lastKey) return; lastKey = key;
      const c = st.ctx, w = 512, h = 150;
      c.fillStyle = '#071016'; c.fillRect(0, 0, w, h);
      NAMES.forEach((n, k) => {
        const x = 10 + k * 166, on = fab.job === n;
        c.fillStyle = on ? 'rgba(127,233,255,.22)' : 'rgba(127,233,255,.06)'; c.strokeStyle = on ? '#7fe9ff' : 'rgba(127,233,255,.4)'; c.lineWidth = 2;
        c.beginPath(); c.roundRect(x, 10, 156, 66, 14); c.fill(); c.stroke();
        c.fillStyle = '#d8eef6'; c.font = '500 20px "Helvetica Neue", Arial, sans-serif'; c.textAlign = 'center'; c.fillText(n, x + 78, 50); c.textAlign = 'left';
      });
      c.fillStyle = '#9fc6d8'; c.font = '500 19px "Helvetica Neue", Arial, sans-serif';
      c.fillText(fab.state === 'idle' ? 'FAB-3 READY · TAP TO PRINT' : fab.state === 'printing' ? `PRINTING ${fab.job}` : `DONE: ${fab.job} · TAP TO PRINT AGAIN`, 14, 104);
      c.fillStyle = 'rgba(127,233,255,.15)'; c.beginPath(); c.roundRect(14, 118, w - 110, 14, 7); c.fill();
      if (fab.state !== 'idle') { c.fillStyle = fab.state === 'done' ? '#5ce0a0' : '#7fe9ff'; c.beginPath(); c.roundRect(14, 118, Math.max(14, (w - 110) * p / 100), 14, 7); c.fill(); }
      c.fillStyle = '#ffd36b'; c.font = '600 19px "Helvetica Neue", Arial, sans-serif'; c.fillText(`${p}%`, w - 80, 132);
      st.tex.needsUpdate = true;
    });
    // André's note on the glass
    const note = canvasTex(256, 160, (c) => { c.fillStyle = '#ffe874'; c.fillRect(0, 0, 256, 160); c.fillStyle = '#2a2233'; c.font = 'bold 36px ' + HAND; c.fillText('NOT FOR', 20, 60); c.fillText('SNACKS. -A.', 20, 108); });
    const nm = noHatch(add(new THREE.PlaneGeometry(0.16, 0.1), new THREE.MeshBasicMaterial({ map: note.tex }), 0.3, CY - 0.3, 0.05, fg)); nm.rotation.z = -0.12;
    // filament drawer at the floor, spools behind smoked glass
    const { g: dg, yc: dy } = bay(FAB_SLOT_A, { y0: 0.06, w: 0.8, h: 0.56, fw: 0.9, fh: 0.66, inner: 0x2a2e36 });
    [[-0.22, 0x3aa5c8], [0, 0xffd36b], [0.22, 0xe07a5a]].forEach(([x, c]) => add(new THREE.TorusGeometry(0.09, 0.04, 10, 24), toon(c, { kind: 'plastic' }), x, dy, -0.12, dg));
    const sm = add(rface(0.78, 0.54, 0.06), new THREE.MeshStandardMaterial({ color: 0x9fb8c8, transparent: true, opacity: 0.35, roughness: 0.1, depthWrite: false }), 0, dy, 0.045, dg); sm.layers.set(1);
    const ml = canvasTex(256, 48, (c) => { c.fillStyle = '#e4e7ec'; c.fillRect(0, 0, 256, 48); c.fillStyle = '#5d6572'; c.font = '500 22px "Helvetica Neue", Arial, sans-serif'; c.letterSpacing = '4px'; c.fillText('FILAMENT', 60, 32); });
    add(new THREE.PlaneGeometry(0.22, 0.04), new THREE.MeshBasicMaterial({ map: ml.tex }), 0, dy + 0.3, 0.1, dg);
  }

  let hopBtn = null, hopDome = null;
  // console extras: throttle, switch row, cables, and the big HOP button (Act 1, Scene 5)
  addTarget = cockpit;
  {
    const thr = new THREE.Group(); thr.position.copy(at(3.48, Math.PI + D(14), CH)); thr.lookAt(0, CH, 0); cockpit.add(thr);
    add(new RoundedBoxGeometry(0.16, 0.05, 0.34, 3, 0.022), toon(PAL.ledge), 0, 0.025, 0, thr);
    noHatch(add(new THREE.BoxGeometry(0.012, 0.004, 0.28), glowS(LED), 0, 0.052, 0, thr));            // lit slot
    const lever = dynamic(new THREE.Group()); lever.position.y = 0.05; thr.add(lever); lever.rotation.x = 0.35;
    add(new THREE.CylinderGeometry(0.014, 0.014, 0.2, 10), toon(PAL.metal), 0, 0.1, 0, lever);
    add(new THREE.CapsuleGeometry(0.035, 0.07, 4, 12), toon(PAL.shell), 0, 0.22, 0, lever).rotation.z = Math.PI / 2;
    updaters.push(t => lever.rotation.x = 0.35 + Math.sin(t * 0.4) * 0.05);

    hopBtn = dynamic(new THREE.Group()); const hop = hopBtn; hop.position.copy(at(3.53, Math.PI - D(15), CH)); cockpit.add(hop);
    const ring = add(new THREE.CylinderGeometry(0.12, 0.13, 0.03, 32), toon(0xffd34a, { kind: 'plastic' }), 0, 0.015, 0, hop);
    for (let k = 0; k < 8; k++) {       // hazard stripes
      const st = add(new THREE.BoxGeometry(0.03, 0.032, 0.09), toon(0x1d1a22, { kind: 'plastic' }), 0, 0.016, 0, hop);
      const aa = k / 8 * Math.PI * 2; st.position.set(Math.sin(aa) * 0.085, 0.016, Math.cos(aa) * 0.085); st.rotation.y = aa;
    }
    hopDome = add(new THREE.SphereGeometry(0.075, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), toon(0xe0302a, { kind: 'plastic' }), 0, 0.03, 0, hop);
    const lbl = canvasTex(128, 48, (g, w, h) => { g.fillStyle = '#1d1a22'; g.fillRect(0, 0, w, h); g.fillStyle = '#ffd34a'; g.font = 'bold 34px monospace'; g.textAlign = 'center'; g.fillText('HOP', w / 2, 36); });
    const label = add(new THREE.PlaneGeometry(0.14, 0.05), new THREE.MeshBasicMaterial({ map: lbl.tex }), 0, 0.002, 0.18, hop);
    label.rotation.x = -Math.PI / 2; label.userData.noHatch = true;
    hop.lookAt(0, CH + 0.1, CK);   // (already parented: world coords)

    for (let k = 0; k < 4; k++) {      // cables from under the console to the floor
      // out of the back of the console, down to the floor, along it and round the console's right end
      const a0 = Math.PI + D(-40 + k * 14), off = k * 0.06;
      const pts = [at(4.38, a0, 0.4), at(4.32 + off, a0, 0.12), at(4.42 + off, a0 - 0.08, 0.035), at(4.42 + off, Math.PI - CA - 0.05, 0.035), at(4.1 + off, Math.PI - CA - 0.2, 0.035), at(3.7, Math.PI - CA - 0.3 - k * 0.05, 0.035)];
      cockpit.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 20, 0.03, 8), toon([PAL.seatA, PAL.seatDark, 0x3f6fb0, PAL.seatDark][k], { kind: 'rubber' })));
    }
  }

  addTarget = group;
  // an antenna dish on the outer hull, visible through the window
  {
    const dish = dynamic(new THREE.Group()); dish.position.copy(at(8.2, Math.PI + D(35), -0.3)); group.add(dish); group.userData.outerDish = dish;
    add(new THREE.CylinderGeometry(0.05, 0.08, 0.6, 8), toon(PAL.metal), 0, 0.3, 0, dish);
    const bowl = add(new THREE.SphereGeometry(0.45, 24, 10, 0, Math.PI * 2, 0, Math.PI * 0.32), toon(PAL.hull, { side: THREE.DoubleSide }), 0, 0.75, 0, dish);
    bowl.rotation.x = Math.PI + 0.6;
    updaters.push(t => dish.rotation.y = t * 0.12);   // slowly turning, all the way round
  }

  // ---------- back of cabin ----------
  // Food pod (left wall): a shared stasis pantry built into one wall bay, between two ribs, under
  // the side window. Glass door, split down the middle: André's half tidy and padlocked,
  // Botch's half... Botch's half.
  {
    const fr = new THREE.Group(); fr.position.copy(at(R + 0.03, D(290), 0)); fr.lookAt(0, 0, 0); group.add(fr);
    fr.rotateX(0.06); fr.translateZ(-0.7 * 0.06);    // same lean as the other modules   // recessed: the door is flush with the wall
    fr.userData.casterRoot = true;
    const W = 0.86, H = 1.16, Y0 = 0.77, YC = Y0 + H / 2, DEP = 0.3;   // same size and height as the other wall modules (1.0 x 1.3 frame, centre 1.35)
    const shellM = toon(PAL.fridge), darkM = toon(PAL.wallDark);
    // the bay: back, sides, top, bottom
    add(rslab(W, H, 0.1, 0.03), darkM, 0, YC, -DEP + 0.02, fr);
    for (const sx of [-1, 1]) add(new RoundedBoxGeometry(0.03, H, DEP, 2, 0.012), darkM, sx * (W / 2 - 0.015), YC, -DEP / 2 + 0.02, fr);
    for (const sy of [-1, 1]) add(new RoundedBoxGeometry(W, 0.03, DEP, 2, 0.012), darkM, 0, YC + sy * (H / 2 - 0.015), -DEP / 2 + 0.02, fr);
    // a gentle cold light inside: an LED strip along the top of the bay, and a little light spilling out
    noHatch(add(new THREE.BoxGeometry(W - 0.1, 0.012, 0.02), glowS(0xd8f4ff), 0, Y0 + H - 0.04, -0.08, fr));
    { const il = new THREE.PointLight(0xbfe8ff, 0.35, 1.4, 2); il.position.set(0, YC + 0.3, -0.1); fr.add(il); }
    // a soft cold light behind the shelves
    noHatch(add(new THREE.PlaneGeometry(W - 0.12, H - 0.3), new THREE.MeshBasicMaterial({ color: 0xbfe8f5 }), 0, YC - 0.05, -DEP + 0.06, fr));
    // the frame: same as every other wall module (dark rounded plate, 1.0 x 1.3 m), with the door opening
    { const fp = rrect(new THREE.Shape(), -0.5, YC - 0.65, 1.0, 1.3, 0.12);
      fp.holes.push(rrect(new THREE.Path(), -W / 2, YC - H / 2, W, H, 0.08));
      add(new THREE.ExtrudeGeometry(fp, { depth: 0.03, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 3, curveSegments: 10 }), darkM, 0, 0, 0.07, fr); }
    // the divider down the middle
    const DW = W - 0.04, DH = H - 0.04, DY = YC;
    add(new RoundedBoxGeometry(0.03, DH, DEP - 0.04, 2, 0.01), toon(PAL.rib), 0, DY, -DEP / 2 + 0.02, fr);
    // shelves
    const shelfYs = [0.0, 0.29, 0.58, 0.87].map(k => DY - DH / 2 + 0.04 + k);
    for (const y of shelfYs) add(new RoundedBoxGeometry(DW, 0.018, DEP - 0.06, 2, 0.006), toon(PAL.metal), 0, y, -DEP / 2 + 0.03, fr);
    // ANDRÉ's half (left): identical jars in neat rows
    const jarM = toon(0x6fa8dc, { kind: 'plastic' }), lidM = toon(0x2b2f38, { kind: 'plastic' });
    shelfYs.forEach(y => {
      for (let k = 0; k < 3; k++) {
        const x = -0.36 + k * 0.12;
        add(new THREE.CylinderGeometry(0.042, 0.042, 0.14, 16), jarM, x, y + 0.08, -0.1, fr);
        add(new THREE.CylinderGeometry(0.045, 0.045, 0.025, 16), lidM, x, y + 0.162, -0.1, fr);
      }
    });
    // BOTCH's half (right): everything, at every angle
    const junk = [
      [0.12, 0, 'box', 0xff5a3c, 0.3], [0.27, 0, 'jar', 0x9c5cff, -0.5], [0.4, 0, 'can', 0x5ce0a0, 1.2],
      [0.13, 1, 'can', 0xffd36b, 0.2], [0.28, 1, 'box', 0x6fb8ff, -0.3], [0.4, 1, 'jar', 0xe8873a, 1.57],
      [0.15, 2, 'box', 0xff7ad9, 0.6], [0.3, 2, 'can', 0xff5a3c, 0.0], [0.42, 2, 'jar', 0x5ce0a0, 0.9],
      [0.2, 3, 'box', 0xffd36b, -0.8], [0.36, 3, 'can', 0x9c5cff, 1.4]
    ];
    for (const [x, sh, kind, col, tilt] of junk) {
      const geo = kind === 'box' ? new THREE.BoxGeometry(0.1, 0.14, 0.07) : kind === 'can' ? new THREE.CylinderGeometry(0.035, 0.035, 0.1, 14) : new THREE.CylinderGeometry(0.045, 0.038, 0.12, 14);
      const m = add(geo, toon(col, { kind: 'plastic' }), x, shelfYs[sh] + 0.07, -0.1 + Math.sin(tilt * 3) * 0.03, fr);
      m.rotation.set(tilt * 0.4, tilt, Math.abs(tilt) > 1.3 ? Math.PI / 2 : tilt * 0.15);
    }
    // glass door (not inked, no shadow) and two slim handles
    const glassD = add(rface(DW, DH, 0.08), new THREE.MeshStandardMaterial({ color: 0xcfeeff, transparent: true, opacity: 0.16, roughness: 0.05, depthWrite: false }), 0, DY, 0.045, fr);
    glassD.layers.set(1);
    for (const x of [-0.05, 0.05]) add(new RoundedBoxGeometry(0.02, 0.36, 0.03, 2, 0.008), toon(PAL.metal), x, DY + 0.05, 0.065, fr);
    // notes on the glass (handwritten)
    const note = (txt, sub, bg, x, y, rot) => {
      const ct = canvasTex(256, 160, (g) => {
        g.fillStyle = bg; g.fillRect(0, 0, 256, 160);
        g.fillStyle = '#2a2233'; g.font = 'bold 40px ' + HAND; g.fillText(txt, 16, 62);
        g.font = '24px ' + HAND; g.fillText(sub, 16, 116);
      });
      const n = noHatch(add(new THREE.PlaneGeometry(0.24, 0.15), new THREE.MeshBasicMaterial({ map: ct.tex }), x, y, 0.05, fr)); n.rotation.z = rot;
    };
    note('A. DO NOT.', '(this means you, B)', '#ffe874', -0.25, DY + 0.42, 0.05);
    note('B. help', 'yourself!! :)', '#9fe8c8', 0.25, DY + 0.38, -0.1);
    // André's padlock on his handle
    const lock = new THREE.Group(); lock.position.set(-0.05, DY - 0.06, 0.09); fr.add(lock);
    add(new THREE.BoxGeometry(0.06, 0.05, 0.02), toon(0xd8b25a, { kind: 'brass' }), 0, 0, 0, lock);
    add(new THREE.TorusGeometry(0.018, 0.006, 6, 16, Math.PI), toon(PAL.metal), 0, 0.026, 0, lock);
    // status strip on the frame, above the door
    const st = canvasTex(512, 64, (g, w, h) => { g.fillStyle = '#071016'; g.fillRect(0, 0, w, h); g.fillStyle = '#7fe9ff'; g.font = '300 28px "Helvetica Neue", Arial, sans-serif'; g.letterSpacing = '4px'; g.fillText('STASIS  -18°C   A: OK   B: ??', 18, 42); });
    // on the fixed frame above the door (not on the door itself), in the frame's top margin
    add(rslab(0.5, 0.05, 0.02, 0.008, 0.003), toon(BEZEL, { kind: 'plastic' }), 0, YC + 0.615, 0.1, fr);
    noHatch(add(rface(0.48, 0.04, 0.015), new THREE.MeshBasicMaterial({ map: st.tex }), 0, YC + 0.615, 0.117, fr));
  }

  // Earth research board (right wall): a wall touch screen that fits between two ribs
  const bw = new THREE.Group(); bw.position.copy(at(R - 0.06, D(70), 1.4)); bw.lookAt(0, 1.4, 0); group.add(bw);
  const board = canvasTex(1024, 640, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#0b1622'); gr.addColorStop(1, '#060b12'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    const F = (px, wt = 400) => `${wt} ${px}px "Helvetica Neue", "Avenir Next", Arial, sans-serif`;
    // (Knowledge rule: from out here they only know the system's layout and what leaks out of it.)
    g.fillStyle = '#7fe9ff'; g.font = F(34, 300); g.letterSpacing = '6px'; g.fillText('SOLAR SYSTEM RESEARCH', 40, 66); g.letterSpacing = '0px';
    g.fillStyle = '#5f8aa0'; g.font = F(20); g.fillText('312 ENTRIES  ·  SOL  ·  1 LIGHT-DAY OUT', 42, 100);
    // a little scan map: one star, unknown things around it
    const cx = 190, cy = 320;
    g.fillStyle = '#ffd36b'; g.beginPath(); g.arc(cx, cy, 7, 0, 7); g.fill();
    g.setLineDash([5, 7]);
    for (let k = 1; k <= 4; k++) { g.strokeStyle = `rgba(127,233,255,${0.5 - k * 0.08})`; g.lineWidth = 1.5; g.beginPath(); g.ellipse(cx, cy, k * 38, k * 21, -0.2, 0, 7); g.stroke(); }
    g.setLineDash([]);
    [[0.9, 40], [3.1, 80], [4.6, 118], [2.0, 150]].forEach(([a, r]) => {
      const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r * 0.55;
      g.fillStyle = '#9fc6d8'; g.beginPath(); g.arc(x, y, 3, 0, 7); g.fill(); g.font = F(16); g.fillText('?', x + 7, y - 5);
    });
    g.fillStyle = '#9fc6d8'; g.font = F(20); g.fillText('1 STAR · PLANETS: ??', 50, 500); g.fillStyle = '#ffb35c'; g.fillText('THINGS GO ROUND IT. HOW MANY: SOME', 50, 528);
    // note cards
    const card = (x, y, cw, ch, title, body, col) => {
      g.fillStyle = 'rgba(127,233,255,.06)'; g.strokeStyle = col + '88'; g.lineWidth = 1.5;
      g.beginPath(); g.roundRect(x, y, cw, ch, 16); g.fill(); g.stroke();
      g.fillStyle = col; g.font = F(16, 600); g.letterSpacing = '3px'; g.fillText(title, x + 20, y + 32); g.letterSpacing = '0px';
      g.fillStyle = '#d8eef6'; g.font = F(22, 300); body.forEach((t, i) => g.fillText(t, x + 20, y + 66 + i * 30));
    };
    card(400, 140, 580, 110, 'SIGNAL', ['Something near the star leaks radio.', 'Some of it is... music?'], '#c9a7ff');
    card(400, 270, 580, 110, 'SIGNAL', ['Pictures too: a TV channel!', 'Palace, goblets, a LOT of staring.'], '#c9a7ff');
    card(400, 400, 580, 110, 'QUESTION', ['What is going round that star?', 'Go closer and find out!!'], '#7fe9ff');
    g.fillStyle = '#3d6070'; g.font = F(18); g.fillText('TAP TO ADD A FASCINATING THING  +', 400, 560);
  });
  add(rslab(1.27, 0.85, 0.06, 0.02, 0.006), toon(BEZEL, { kind: 'plastic' }), 0, 0, -0.008, bw);     // thin bezel
  noHatch(add(rface(1.22, 0.8, 0.045), new THREE.MeshBasicMaterial({ map: board.tex }), 0, 0, 0.028, bw));

  // Back door: automatic, two panels slide apart when someone walks up (main.js sets door.target).
  // Behind it, a short lit corridor toward the rest of the saucer.
  const door = { k: 0, target: 0, pos: at(R - 0.3, 0, 1.0) };
  {
    const dg = new THREE.Group(); dg.position.copy(at(R + 0.06, 0, 0)); dg.lookAt(0, 0, 0); group.add(dg);   // +Z into the cabin
    const W = DOOR.w, H = DOOR.h, panelM = toon(PAL.fridge, { kind: 'plastic' });
    const panels = [-1, 1].map(sx => {
      const p = dynamic(new THREE.Group()); dg.add(p);
      add(new RoundedBoxGeometry(W / 2, H, 0.05, 3, 0.02), panelM, 0, H / 2, 0, p);
      add(new THREE.BoxGeometry(0.008, H - 0.3, 0.004), toon(PAL.ledge), -sx * (W / 4 - 0.02), H / 2, 0.027, p);   // seam line
      return { p, sx };
    });
    const doorLight = noHatch(add(new THREE.BoxGeometry(0.32, 0.012, 0.01), glow(0x5ce0a0), 0, H + 0.08, 0.1, dg));
    updaters.push(t => {
      door.k += (door.target - door.k) * 0.12;
      for (const { p, sx } of panels) p.position.x = sx * (W / 4 + door.k * W * 0.55);
      doorLight.material.color.setHex(door.k > 0.05 ? 0xffb35c : 0x5ce0a0);
    });
    // corridor (a short tube, lit at the far end; it leads to the bunks and the engine room)
    const cg = new THREE.Group(); cg.position.copy(at(R + 0.08, 0, 0)); cg.lookAt(0, 0, 0); group.add(cg);
    const L = 1.9, CW = 1.3;
    const corM = toon(PAL.wall, { kind: 'plastic' });
    add(new THREE.PlaneGeometry(CW, L), toon(PAL.floor), 0, 0.001, -L / 2, cg).rotation.x = -Math.PI / 2;
    for (const sx of [-1, 1]) add(new THREE.PlaneGeometry(L, 2.4), corM, sx * CW / 2, 1.2, -L / 2, cg).rotation.y = -sx * Math.PI / 2;
    add(new THREE.PlaneGeometry(CW, L), corM, 0, 2.4, -L / 2, cg).rotation.x = Math.PI / 2;
    const sign = canvasTex(512, 256, (g, w, h) => {
      g.fillStyle = '#0b1622'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#7fe9ff'; g.font = '300 34px "Helvetica Neue", Arial, sans-serif'; g.letterSpacing = '5px';
      g.fillText('← BUNKS', 40, 100); g.fillText('ENGINE ROOM →', 40, 170); g.letterSpacing = '0px';
    });
    add(new THREE.PlaneGeometry(CW, 2.4), corM, 0, 1.2, -L, cg);
    noHatch(add(rface(0.7, 0.35, 0.04), new THREE.MeshBasicMaterial({ map: sign.tex }), 0, 1.6, -L + 0.01, cg));
    for (const sx of [-1, 1]) noHatch(add(new THREE.BoxGeometry(0.02, 0.02, L - 0.1), glowS(0xfff3e0), sx * (CW / 2 - 0.02), 2.36, -L / 2, cg));
  }

  // Dining corner: a rectangular table that grows out of a wall module (slot 3), one leg at the
  // free end, two tub chairs facing each other, and a lamp hanging over the head of the table.
  const TABLE_A = solid0 + 4 / 12 * solidSpan;
  {
    const tg = new THREE.Group(); tg.position.copy(at(R - 0.12, TABLE_A, 0)); tg.lookAt(0, 0, 0); group.add(tg); tg.userData.casterRoot = true;   // +Z into the room
    const whiteM = toon(PAL.shell, { kind: 'plastic' }), darkM = toon(PAL.seatDark, { kind: 'fabric' });
    const L = 1.45, Wd = 0.78, H = 0.75;
    add(new RoundedBoxGeometry(0.5, 0.16, 0.12, 3, 0.04), whiteM, 0, H - 0.07, 0.05, tg);                              // wall bracket
    add(new RoundedBoxGeometry(Wd, 0.045, L, 4, 0.02), whiteM, 0, H, L / 2, tg);                                       // top
    add(new RoundedBoxGeometry(Wd - 0.06, 0.008, L - 0.06, 2, 0.003), toon(0xc89a62, { kind: 'wood' }), 0, H + 0.024, L / 2, tg);   // warm inlay
    const leg = [[0.0, 0.0], [0.24, 0.0], [0.24, 0.025], [0.08, 0.1], [0.05, 0.4], [0.06, H - 0.03], [0.0, H - 0.03]].map(([r, y]) => new THREE.Vector2(r, y));
    add(new THREE.LatheGeometry(leg, 40), whiteM, 0, 0, L - 0.22, tg);
    // two tub chairs on the long sides
    for (const sx of [-1, 1]) {
      const c = new THREE.Group(); c.position.set(sx * 0.68, 0, L * 0.55); c.rotation.y = sx * Math.PI / 2; tg.add(c);   // local -Z faces the table
      const shellPts = [[0.0, 0.0], [0.24, 0.0], [0.27, 0.08], [0.28, 0.3], [0.29, 0.42], [0.25, 0.44], [0.0, 0.44]].map(([r, y]) => new THREE.Vector2(r, y));
      add(new THREE.LatheGeometry(shellPts, 40), whiteM, 0, 0, 0, c);
      add(new THREE.CylinderGeometry(0.25, 0.25, 0.08, 40), darkM, 0, 0.48, 0, c);
      const bk = new THREE.Shape(); bk.absarc(0, 0, 0.3, Math.PI * 1.15, Math.PI * 1.85, false); bk.absarc(0, 0, 0.26, Math.PI * 1.85, Math.PI * 1.15, true); bk.closePath();
      const bg = new THREE.ExtrudeGeometry(bk, { depth: 0.32, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.015, bevelSegments: 3, curveSegments: 24 });
      bg.rotateX(-Math.PI / 2); add(bg, whiteM, 0, 0.42, 0, c);
    }
    // the lamp: an arm out of the wall module, a pendant over the head of the table
    const armPts = [new THREE.Vector3(0, 2.05, 0.0), new THREE.Vector3(0, 2.2, 0.25), new THREE.Vector3(0, 2.1, 0.5), new THREE.Vector3(0, 1.7, 0.55)];
    add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(armPts), 24, 0.012, 8), toon(PAL.rib), 0, 0, 0, tg);
    const shadeP = [[0.0, 0.0], [0.02, 0.0], [0.03, 0.04], [0.14, 0.14], [0.15, 0.15], [0.0, 0.15]].map(([r, y]) => new THREE.Vector2(r, -y));
    add(new THREE.LatheGeometry(shadeP, 32), toon(PAL.shell, { kind: 'plastic', side: THREE.DoubleSide }), 0, 1.7, 0.55, tg);
    noHatch(add(new THREE.CircleGeometry(0.13, 32), glowS(0xffe2b0), 0, 1.552, 0.55, tg)).rotation.x = Math.PI / 2;
    const lampL = new THREE.PointLight(0xffd9a0, 2.2, 3.5, 2); lampL.position.set(0, 1.45, 0.55); tg.add(lampL);
  }

  // front light: a curved light bar hung under the front of Hubert's rail, right above the front
  // window. It is the main light for the pilots: from in front and above, so faces and hands are lit.
  const FL_R = 2.25, FL_Y = 3.02;
  {
    const arc = (r, y) => new THREE.CatmullRomCurve3(Array.from({ length: 21 }, (_, k) => { const a = Math.PI + D(-24 + k * 2.4); return new THREE.Vector3(Math.sin(a) * r, y, Math.cos(a) * r); }));
    group.add(new THREE.Mesh(new THREE.TubeGeometry(arc(FL_R, FL_Y + 0.02), 60, 0.05, 12), toon(PAL.metal)));      // housing
    group.add(noHatch(new THREE.Mesh(new THREE.TubeGeometry(arc(FL_R, FL_Y - 0.03), 60, 0.026, 8), glowS(0xfff1e0))));   // diffuser
    for (const k of [-1, 0, 1]) { const a = Math.PI + D(k * 20); const h = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.16, 6), toon(PAL.metal)); h.position.set(Math.sin(a) * FL_R, FL_Y + 0.1, Math.cos(a) * FL_R); group.add(h); }   // hangers
  }
  const frontLight = { pos: new THREE.Vector3(0, FL_Y - 0.08, -FL_R), target: new THREE.Vector3(0, 1.1, -1.0) };

  // food pod casts too (flag set after it's built, so everything inside is included)
  group.traverse(o => { if (o.userData.casterRoot) caster(o); });
  applySurfaceKit(group);
  const mergeStats = mergeStatic(group);

  seats.botch.userData.grip = joystick.grips.left;   // Botch keeps one hand on the yoke
  return {
    ceilingLight: { y: capY(1.45) - 0.05, r: 1.45 }, frontLight,
    group, seats, screens, hubert, mergeStats, radar, joystick, fab, panes: PANES, shell, shellNormal, door, cockpit, CK,
    clickables,
    obstacles: [3.95, 3.35].map(r => ({ x: Math.sin(TABLE_A) * r, z: Math.cos(TABLE_A) * r, r: 0.85 })),
    console: { C0, C1, CA },
    shellR: (y) => y <= YS ? R : RT + (R - RT) * Math.cos(Math.asin(Math.min(1, (y - YS) / HY))),   // shell radius at height y
    hop: { group: hopBtn, press: (k) => { hopDome.position.y = 0.03 - 0.025 * k; } },
    // points the player can click in Act 1 (world space; the cabin group sits at the origin)
    anchors: {
      pod: at(R - 0.5, D(290), 1.1), board: at(R - 0.35, D(68), 1.85),
      window: at(R - 0.25, Math.PI + D(24), 1.95), fab: at(R - 0.1, FAB_SLOT_A, 1.43), joystick: at(3.35, Math.PI - D(19), 1.25).add(new THREE.Vector3(0, 0.1, CK)),
      hubert: new THREE.Vector3(0, HUB_Y, 0), hop: at(3.53, Math.PI - D(15), CH + 0.05).add(new THREE.Vector3(0, 0.1, CK))
    },
    window: { R, WIN0, WIN1, GAP },
    update: (t) => updaters.forEach(f => f(t))
  };
}

// ---------- merge static meshes ----------
// Every static mesh that shares a material (and the same hatch / shadow flags) is baked into
// one geometry: hundreds of draw calls become a few dozen. Anything flagged dynamic, transparent,
// or outside layer 0 (glass, space) is left alone.
function mergeStatic(root) {
  root.updateMatrixWorld(true);
  const toRoot = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const buckets = new Map();
  root.traverse(o => {
    if (!o.isMesh || Array.isArray(o.material) || o.material.transparent) return;
    if (o.layers.mask !== 1) return;
    for (let p = o; p && p !== root; p = p.parent) if (p.userData.dynamic) return;
    const key = `${o.material.uuid}|${o.userData.noHatch ? 1 : 0}|${o.userData.caster ? 1 : 0}`;
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(o);
  });
  let before = 0, after = 0;
  for (const meshes of buckets.values()) {
    before += meshes.length;
    if (meshes.length < 2) { after += meshes.length; continue; }
    const mat = meshes[0].material, needUV = !!mat.map;
    const geos = meshes.map(m => {
      let g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
      for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
      if (!needUV) g.deleteAttribute('uv');
      else if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
      if (!g.attributes.normal) g.computeVertexNormals();
      g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(toRoot, m.matrixWorld));
      g.clearGroups();
      return g;
    });
    const merged = mergeGeometries(geos, false);
    if (!merged) { after += meshes.length; continue; }
    const mesh = new THREE.Mesh(merged, mat);
    Object.assign(mesh.userData, { noHatch: !!meshes[0].userData.noHatch, caster: !!meshes[0].userData.caster, merged: meshes.length });
    root.add(mesh);
    for (const m of meshes) m.parent.remove(m);
    geos.forEach(g => g.dispose());
    after += 1;
  }
  return { before, after };
}

// ---------- surface kit ----------
// Puts the procedural textures on the shared materials (so every wall, floor, cushion... gets it),
// before the merge step so merged geometry keeps its UVs. `bump` = how deep seams read in the real look.
function applySurfaceKit(root) {
  const kit = makeSurfaceKit();
  const byColorKind = (color, kind) => (m) => m.color.getHex() === color && (!kind || m.userData.kind === kind);
  const rules = [
    // (wall modules and their frames stay plain: no panel seams or stencils drawn on them)
    [byColorKind(PAL.ceiling), kit.panel, 0.4],
    [byColorKind(PAL.floor), kit.floor, 0.8],
    [byColorKind(PAL.seatDark, 'fabric'), kit.fabric, 0.8],
    [byColorKind(PAL.deskTop), kit.brushed, 0.3], [byColorKind(PAL.ledge), kit.brushed, 0.3], [byColorKind(PAL.desk), kit.brushed, 0.3],
    [byColorKind(PAL.rib), kit.brushed, 0.2], [byColorKind(PAL.metal), kit.brushed, 0.2],
    [byColorKind(PAL.hull), kit.hull, 0.8]
  ];
  const done = new Set();
  root.traverse(o => {
    if (!o.isMesh || done.has(o.material) || o.material.map || !o.material.isMeshToonMaterial) return;
    for (const [match, tex, bump] of rules) {
      if (match(o.material)) { o.material.map = tex; o.material.userData.bump = bump; o.material.needsUpdate = true; break; }
    }
    done.add(o.material);
  });
  // hazard strip on the floor in front of the back hatch
  const hz = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 0.22), toon(0xffffff, { map: hazardTexture(), kind: 'plastic' }));
  hz.rotation.x = -Math.PI / 2; hz.position.set(0, 0.008, 4.35); root.add(hz);
}
