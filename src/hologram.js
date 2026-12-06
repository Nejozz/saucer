// Hubert's scan of the probe: a glowing line hologram standing in the projector's cone of light. It opens up,
// gives up its one solid object (the gold record), and turns the record's cover into a map.
// Everything lives on layer 1, so the ink pass ignores it.
import * as THREE from 'three';

const CYAN = 0x7fe9ff;
const approach = (v, to, k, dt) => v + (to - v) * (1 - Math.exp(-k * dt));

// ---------- the Voyager Golden Record cover, redrawn line for line ----------
// Coordinates are measured from NASA's photo of the cover (public domain): disc centre (400, 295), radius 283.
const SIZE = 1024, K = SIZE / 2 / 283;
const X = (x) => SIZE / 2 + (x - 400) * K, Y = (y) => SIZE / 2 + (y - 295) * K;
const PULSAR_C = [286, 434];
const PULSARS = [[372, 324], [308, 381], [276, 356], [235, 397], [358, 417], [362, 428], [407, 469], [348, 455], [360, 545], [314, 510], [292, 497], [281, 513], [256, 470], [232, 449]];

function poly(g, pts, close = false) {
  g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y))));
  if (close) g.closePath(); g.stroke();
}
const circle = (g, x, y, r) => { g.beginPath(); g.arc(X(x), Y(y), r * K, 0, 7); g.stroke(); };
function binaryRow(g, x0, x1, y, seed) {       // the little dash-and-tick number rows
  let x = x0, n = seed;
  while (x < x1) {
    n = (n * 7 + 3) % 11;
    const w = n % 3 === 0 ? 1 : 3 + n % 5;
    poly(g, n % 4 === 1 ? [[x, y - 3], [x, y + 3]] : [[x, y], [Math.min(x1, x + w), y]]);
    x += w + 2.2;
  }
}
function pulsarMap(g) {
  const [cx, cy] = PULSAR_C;
  poly(g, [[192, 437], [533, 434]]);
  PULSARS.forEach(([ex, ey], i) => {
    poly(g, [[cx, cy], [ex, ey]]);
    const lw = g.lineWidth; g.lineWidth = lw * 0.8;
    const dx = ex - cx, dy = ey - cy, l = Math.hypot(dx, dy), nx = -dy / l, ny = dx / l;
    for (let k = 0; k < 8 + i % 5; k++) {       // each pulsar's period, written in ticks along its line
      if ((i * 3 + k * 5) % 7 < 2) continue;
      const f = 0.3 + k * 0.055, px = cx + dx * f, py = cy + dy * f, h = (i + k) % 3 ? 1.5 : 2.6;
      poly(g, [[px - nx * h, py - ny * h], [px + nx * h, py + ny * h]]);
    }
    g.lineWidth = lw;
  });
  g.beginPath(); g.arc(X(cx), Y(cy), 2.2 * K, 0, 7); g.fillStyle = g.strokeStyle; g.fill();
}
function engravings(g) {
  // how to play it: the record and stylus from above
  circle(g, 259, 179, 66); circle(g, 259, 179, 13); circle(g, 259, 179, 2.4);
  const lw = g.lineWidth;
  for (let i = 0; i < 26; i++) {                // binary play-time marks round the rim
    const a = -2.55 + i * 0.075; if (i % 7 === 5) continue;
    const r = 71, b = a + (i % 3 ? 0.05 : 0.018);
    g.beginPath(); g.arc(X(259), Y(179), r * K, a, b); g.stroke();
  }
  for (let i = 0; i < 9; i++) { const a = 2.45 + i * 0.05; if (i % 3 === 2) continue; g.beginPath(); g.arc(X(259), Y(179), 58 * K, a, a + 0.03); g.stroke(); }
  poly(g, [[319, 148], [328, 148], [329, 158], [327, 160], [329, 186], [324, 190], [319, 186], [321, 160], [318, 158]], true);
  circle(g, 324, 170, 2.2); circle(g, 324, 180, 2.2); poly(g, [[320, 153], [328, 153]]);
  // and from the side
  poly(g, [[195, 298], [323, 298]]); poly(g, [[195, 301], [326, 301]]);
  poly(g, [[321, 284], [331, 284], [332, 293], [328, 297], [323, 297], [321, 292]], true); poly(g, [[326, 297], [326, 301]]);
  g.lineWidth = lw * 0.82;
  [307, 312, 317, 322].forEach((y, i) => binaryRow(g, 261, 332, y, i + 3));
  poly(g, [[261, 304], [261, 323]]); poly(g, [[332, 304], [332, 323]]);
  g.lineWidth = lw;
  // the video signal
  const zig = []; for (let i = 0; i <= 13; i++) zig.push([389 + i * 2.15, i % 2 ? 118 : 144]);
  poly(g, [...zig, [421, 131], [426, 131], [445, 150], [451, 150]]);
  const W = [[451, 150], [454, 124], [458, 138], [463, 118], [468, 137], [473, 125], [478, 146], [483, 127], [488, 141], [495, 150], [500, 151], [506, 129], [511, 138], [517, 118], [523, 134], [529, 122], [535, 142], [541, 148], [546, 150], [551, 127], [556, 137], [561, 120], [567, 133], [572, 116], [578, 129], [584, 140], [590, 150], [598, 150], [598, 130]];
  poly(g, W);
  [[472, 106], [522, 106], [570, 104], [575, 104]].forEach(([x, y]) => poly(g, [[x, y], [x, y + 8]]));
  g.lineWidth = lw * 0.82;
  [158, 163, 169].forEach((y, i) => binaryRow(g, 445, i === 2 ? 492 : 502, y, i + 5));
  g.lineWidth = lw;
  // how the picture is scanned
  const saw = [[454, 190], [492, 232], [510, 197], [546, 232], [563, 197], [584, 232], [598, 195]];
  poly(g, saw); saw.slice(0, 6).forEach(([x, y], i) => { if (i % 2 === 0 || i === 3) circle(g, x + (i % 2 ? -3 : 3), y + 4, 2.6); });
  [[476, 183], [525, 186], [569, 186], [573, 186]].forEach(([x, y]) => poly(g, [[x, y], [x, y + 7]]));
  poly(g, [[455, 252], [532, 252], [532, 295], [455, 295]], true);
  g.lineWidth = lw * 0.7; for (let i = 0; i < 9; i++) poly(g, [[457 + i * 2.3, 252], [461 + i * 2.3, 295]]);
  for (let i = 0; i < 4; i++) poly(g, [[528 + i * 1.2, 230], [528 + i * 1.2, 251]]);
  poly(g, [[460, 246], [460, 251]]); poly(g, [[466, 246], [466, 251]]);
  g.lineWidth = lw;
  // the calibration circle
  poly(g, [[455, 322], [533, 322], [533, 378], [455, 378]], true); circle(g, 492, 349, 17);
  // the map to the Sun, and the hydrogen atom that sets every unit
  pulsarMap(g);
  for (const x of [478, 526]) { circle(g, x, 500, 12); poly(g, [[x, 484], [x, 495]]); poly(g, [[x, 495], [x - 2, 497]]); poly(g, [[x, 495], [x, 506]]); poly(g, [[x, 494], [x, 505]]); }
  poly(g, [[491, 500], [497, 500]]); poly(g, [[507, 500], [513, 500]]); poly(g, [[497, 498], [502, 500], [497, 502]]);
}

function goldTexture() {
  const c = document.createElement('canvas'); c.width = c.height = SIZE;
  const g = c.getContext('2d'), m = SIZE / 2;
  let seed = 77; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  g.save(); g.beginPath(); g.arc(m, m, m - 1, 0, 7); g.clip();
  const b = g.createLinearGradient(120, 80, 900, 960);
  b.addColorStop(0, '#3f2f0b'); b.addColorStop(0.3, '#8a6c1e'); b.addColorStop(0.52, '#5f4813'); b.addColorStop(0.72, '#7f6319'); b.addColorStop(1, '#2a1e07');
  g.fillStyle = b; g.fillRect(0, 0, SIZE, SIZE);
  // tarnish: the mottled patches you see on the real one
  const blot = (x, y, r, col) => { const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, col); q.addColorStop(1, col.replace(/[\d.]+\)$/, '0)')); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); };
  for (let i = 0; i < 90; i++) blot(rnd() * SIZE, rnd() * SIZE, 30 + rnd() * 130, rnd() > 0.5 ? `rgba(38,26,6,${0.08 + rnd() * 0.16})` : `rgba(214,184,82,${0.03 + rnd() * 0.07})`);
  [[X(405), Y(200), 150], [X(270), Y(390), 170], [X(470), Y(405), 80], [X(610), Y(340), 110]].forEach(([x, y, r]) => blot(x, y, r, 'rgba(150,170,92,.2)'));
  blot(X(345), Y(90), 190, 'rgba(255,232,150,.2)'); blot(X(650), Y(420), 240, 'rgba(20,13,3,.42)'); blot(X(140), Y(240), 230, 'rgba(20,13,3,.28)');
  { const v = g.createRadialGradient(m, m, m * 0.42, m, m, m); v.addColorStop(0, 'rgba(10,6,1,0)'); v.addColorStop(1, 'rgba(10,6,1,.62)'); g.fillStyle = v; g.fillRect(0, 0, SIZE, SIZE); }
  // fine brushed scratches
  g.lineWidth = 0.7;
  for (let i = 0; i < 1500; i++) {
    const x = rnd() * SIZE, y = rnd() * SIZE, l = 12 + rnd() * 62;
    g.strokeStyle = rnd() > 0.5 ? `rgba(255,236,160,${rnd() * 0.12})` : `rgba(24,16,4,${rnd() * 0.15})`;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + l * 0.72, y + l * 0.69); g.stroke();
  }
  g.lineJoin = 'round'; g.lineCap = 'round';
  g.save(); g.translate(1.4, 1.6); g.strokeStyle = 'rgba(30,19,3,.75)'; g.lineWidth = 2.5; engravings(g); g.restore();
  g.strokeStyle = '#fff0b4'; g.lineWidth = 1.9; engravings(g);
  // the spindle hole
  const hx = X(396), hy = Y(297);
  g.fillStyle = '#d9c06b'; g.beginPath(); g.arc(hx, hy, 19, 0, 7); g.fill();
  g.fillStyle = '#17110a'; g.beginPath(); g.arc(hx, hy, 14, 0, 7); g.fill();
  g.strokeStyle = '#f6e6a4'; g.lineWidth = 2; g.beginPath(); g.arc(hx, hy, 9, 0, 7); g.stroke();
  g.fillStyle = '#050403'; g.beginPath(); g.arc(hx, hy, 6.5, 0, 7); g.fill();
  g.restore();
  // bright bevelled rim, with the flare at the upper right of the photo
  g.strokeStyle = 'rgba(244,218,132,.9)'; g.lineWidth = 3; g.beginPath(); g.arc(m, m, m - 3, 0, 7); g.stroke();
  const fx = X(604), fy = Y(98), f = g.createRadialGradient(fx, fy, 0, fx, fy, 42); f.addColorStop(0, 'rgba(255,250,225,.95)'); f.addColorStop(0.35, 'rgba(255,190,90,.42)'); f.addColorStop(1, 'rgba(255,170,60,0)');
  g.fillStyle = f; g.fillRect(fx - 42, fy - 42, 84, 84);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

// when Hubert reads the map, only the real pulsar map on the cover lights up
function mapTexture() {
  const c = document.createElement('canvas'); c.width = c.height = SIZE;
  const g = c.getContext('2d');
  g.lineCap = 'round'; g.strokeStyle = 'rgba(127,233,255,.22)'; g.lineWidth = 5; pulsarMap(g);
  g.strokeStyle = '#d8fbff'; g.lineWidth = 2.5; pulsarMap(g);
  const x = X(PULSAR_C[0]), y = Y(PULSAR_C[1]), r = g.createRadialGradient(x, y, 0, x, y, 30);
  r.addColorStop(0, '#fff8d0'); r.addColorStop(0.25, 'rgba(255,214,110,.95)'); r.addColorStop(1, 'rgba(255,190,70,0)');
  g.fillStyle = r; g.beginPath(); g.arc(x, y, 30, 0, 7); g.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

// the cone of light from the projector, brightest at the lens and fading as it rises
function makeBeam(height, rTop) {
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uOn: { value: 0 }, uT: { value: 0 } },
    vertexShader: `varying vec2 vUv; varying vec3 vN; varying vec3 vV;
      void main() { vUv = uv; vec4 p = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-p.xyz); gl_Position = projectionMatrix * p; }`,
    fragmentShader: `uniform float uOn, uT; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
      void main() {
        float h = vUv.y;
        float body = pow(abs(dot(normalize(vN), normalize(vV))), 2.2);          // soft edges, like a volume of light
        float rays = 0.72 + 0.16 * sin(vUv.x * 113.0 + uT * 0.5) + 0.12 * sin(vUv.x * 271.0 - uT * 0.8);
        float scan = 0.9 + 0.1 * sin(h * 190.0 - uT * 7.0);
        float fade = pow(1.0 - h, 1.35) * smoothstep(1.0, 0.82, h) + 0.012;
        vec3 col = mix(vec3(0.72, 0.95, 1.0), vec3(0.2, 0.62, 1.0), smoothstep(0.0, 0.55, h));
        gl_FragColor = vec4(col * body * rays * scan * fade * uOn * 0.42, 1.0);
      }`
  });
  const geo = new THREE.CylinderGeometry(rTop, 0.055, height, 72, 1, true); geo.translate(0, height / 2, 0);
  return new THREE.Mesh(geo, m);
}
function scanlineTexture() {
  const c = document.createElement('canvas'); c.width = 4; c.height = 8;
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 4, 8); g.fillStyle = '#a8a8a8'; g.fillRect(0, 0, 4, 3);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1, 62); t.magFilter = THREE.LinearFilter; return t;
}

export function makeHologram(scene, at, emitter) {
  const root = new THREE.Group(); root.position.copy(at); root.scale.setScalar(0.25); root.visible = false; scene.add(root);
  const lineMat = new THREE.LineBasicMaterial({ color: CYAN, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  const dimMat = lineMat.clone();
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const lines = (pts, mat = lineMat) => new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), mat);
  const ring = (out, r, y, n, cy = 0, cz = 0) => { for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, b = (i + 1) / n * Math.PI * 2; out.push(V(Math.cos(a) * r, y + cy, Math.sin(a) * r + cz), V(Math.cos(b) * r, y + cy, Math.sin(b) * r + cz)); } };
  const part = (dir, build, mat) => { const p = []; build(p); const o = lines(p, mat); root.add(o); parts.push({ o, dir }); return o; };
  const parts = [];

  part(V(0, 0, 0), p => {                              // the ten-sided body
    for (const y of [-0.26, 0.26]) ring(p, 0.9, y, 10);
    for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; p.push(V(Math.cos(a) * 0.9, -0.26, Math.sin(a) * 0.9), V(Math.cos(a) * 0.9, 0.26, Math.sin(a) * 0.9)); }
  });
  part(V(0, 1.1, 0), p => {                            // the big dish
    const prof = (r) => 0.5 + r * r * 0.2;
    for (const r of [0.4, 0.8, 1.2, 1.6, 2]) ring(p, r, prof(r), 40);
    for (let i = 0; i < 20; i++) { const a = i / 20 * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); for (let k = 0; k < 5; k++) { const r0 = k * 0.4, r1 = (k + 1) * 0.4; p.push(V(c * r0, prof(r0), s * r0), V(c * r1, prof(r1), s * r1)); } }
    for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2 + 0.5; p.push(V(Math.cos(a) * 1.9, prof(1.9), Math.sin(a) * 1.9), V(0, 1.95, 0)); }
  });
  part(V(-1.05, -0.15, 0), p => {                      // power boom and its three drums
    p.push(V(-0.85, 0, 0), V(-3.1, -0.3, -0.35));
    for (let i = 0; i < 3; i++) {
      const x = -1.9 - i * 0.48, y = -0.13 - i * 0.06, z = -0.2 - i * 0.05;
      for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2, b = (k + 1) / 8 * Math.PI * 2; for (const dx of [-0.2, 0.2]) p.push(V(x + dx, y + Math.cos(a) * 0.17, z + Math.sin(a) * 0.17), V(x + dx, y + Math.cos(b) * 0.17, z + Math.sin(b) * 0.17)); p.push(V(x - 0.2, y + Math.cos(a) * 0.17, z + Math.sin(a) * 0.17), V(x + 0.2, y + Math.cos(a) * 0.17, z + Math.sin(a) * 0.17)); }
    }
  });
  part(V(1.05, 0.1, 0), p => {                         // science boom with its instrument box
    p.push(V(0.85, 0, 0), V(3, 0.28, -0.3));
    const c = V(3, 0.3, -0.3), w = 0.3, B = [];
    for (const x of [-w, w]) for (const y of [-w, w]) for (const z of [-w, w]) B.push(V(c.x + x, c.y + y, c.z + z));
    for (const [a, b] of [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]]) p.push(B[a], B[b]);
  });
  part(V(0.3, -0.55, -0.9), p => {                     // the long thin magnetometer boom
    const a = V(0.1, -0.2, -0.8), b = V(1, -0.9, -4.1); p.push(a, b);
    for (let i = 1; i < 12; i++) { const m = a.clone().lerp(b, i / 12); p.push(m.clone().add(V(-0.06, 0, 0)), m.clone().add(V(0.06, 0, 0))); }
  });
  part(V(0, -0.5, -0.2), p => {                        // what's inside, once it opens
    for (let k = -2; k <= 2; k++) ring(p, Math.sqrt(1 - (k / 3) ** 2) * 0.55, k * 0.18, 18, -0.02);
    for (let i = 0; i < 26; i++) { const a = i * 2.4, r = 0.25 + (i % 5) * 0.12; p.push(V(Math.cos(a) * r, -0.2, Math.sin(a) * r), V(Math.cos(a + 1.1) * (r + 0.12), 0.2, Math.sin(a + 1.1) * (r + 0.12))); }
  }, dimMat);
  const inner = parts[parts.length - 1].o;

  // the one thing that stays solid
  const discG = new THREE.Group(); discG.position.set(0, 0, 0.94); root.add(discG);
  const scan = scanlineTexture();
  const gold = new THREE.MeshBasicMaterial({ map: goldTexture(), alphaMap: scan, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false });
  const disc = new THREE.Mesh(new THREE.CircleGeometry(0.62, 72), gold); discG.add(disc);
  const mapMat = new THREE.MeshBasicMaterial({ map: mapTexture(), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const mapFace = new THREE.Mesh(new THREE.CircleGeometry(0.62, 72), mapMat); mapFace.position.z = 0.01; discG.add(mapFace);
  root.traverse(o => o.layers.set(1));
  root.renderOrder = 12; root.traverse(o => { o.renderOrder = 12; });
  disc.renderOrder = 13; mapFace.renderOrder = 14;

  // the projector's light: the cone, a hot spot on the lens, and real light on the desk and faces
  const base = emitter.pos.clone();
  const beam = makeBeam(at.y - base.y + 0.58, 0.74); beam.position.copy(base); beam.layers.set(1); beam.renderOrder = 11; beam.visible = false; scene.add(beam);
  const hc = document.createElement('canvas'); hc.width = hc.height = 128;
  { const g = hc.getContext('2d'), r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(235,252,255,1)'); r.addColorStop(0.22, 'rgba(120,215,255,.75)'); r.addColorStop(1, 'rgba(60,150,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); }
  const spot = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(hc), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
  spot.position.copy(base).add(new THREE.Vector3(0, 0.012, 0)); spot.scale.setScalar(0.3); spot.layers.set(1); spot.renderOrder = 15; spot.visible = false; scene.add(spot);
  const glow = new THREE.PointLight(0x74ccff, 0, 3, 2); glow.position.copy(base).add(new THREE.Vector3(0, 0.3, 0.12)); scene.add(glow);
  const lensCol = emitter.lens.material.color, lensOff = lensCol.clone(), lensOn = new THREE.Color(0xc8f4ff);
  const showRig = (v) => { beam.visible = v; spot.visible = v; if (!v) { glow.intensity = 0; lensCol.copy(lensOff); } };

  const s = { on: 0, onT: 0, open: 0, openT: 0, rec: 0, recT: 0, map: 0, mapT: 0, spin: 0, spinT: 1, yaw: 0.5, t: 0 };
  return {
    show(v = true) { s.onT = v ? 1 : 0; if (v) { root.visible = true; showRig(true); } },
    open(v = 1) { s.openT = v; },
    record(v = 1) { s.recT = v; },
    map(v = 1) { s.mapT = v; s.spinT = v ? 0 : 1; },
    // jump straight to a stage (scene select)
    set({ on = 1, open = 0, rec = 0, map = 0 } = {}) {
      s.on = s.onT = on; s.open = s.openT = open; s.rec = s.recT = rec; s.map = s.mapT = map; s.spinT = map ? 0 : 1;
      root.visible = on > 0; showRig(on > 0);
    },
    hide() { s.on = s.onT = s.open = s.openT = s.rec = s.recT = s.map = s.mapT = 0; root.visible = false; showRig(false); },
    update(dt) {
      if (!root.visible) return;
      s.on = approach(s.on, s.onT, 2.6, dt); s.open = approach(s.open, s.openT, 1.5, dt);
      s.rec = approach(s.rec, s.recT, 2.4, dt); s.map = approach(s.map, s.mapT, 1.8, dt);
      s.spin = approach(s.spin, s.spinT, 2, dt);
      if (s.onT === 0 && s.on < 0.015) { root.visible = false; showRig(false); return; }
      s.t += dt;
      // an old transmission: a steady shimmer, and every few seconds a quick dropout and sideways slip
      const glitch = Math.max(0, Math.sin(s.t * 0.83) * Math.sin(s.t * 2.9) - 0.82) * 5.5;
      const flicker = (0.9 + 0.07 * Math.sin(s.t * 31) + 0.03 * Math.sin(s.t * 73)) * (1 - glitch * 0.55);
      root.position.x = at.x + glitch * 0.035 * Math.sin(s.t * 90);
      scan.offset.y = -s.t * 0.42;
      beam.material.uniforms.uOn.value = s.on * flicker; beam.material.uniforms.uT.value = s.t;
      spot.material.opacity = s.on * (0.82 + 0.12 * Math.sin(s.t * 23));
      glow.intensity = 1.5 * s.on * flicker;
      lensCol.lerpColors(lensOff, lensOn, s.on);
      lineMat.opacity = s.on * (0.85 - s.rec * 0.68) * flicker;
      dimMat.opacity = s.on * s.open * (0.5 - s.rec * 0.42);
      inner.visible = s.open > 0.02;
      parts.forEach(p => p.o.position.copy(p.dir).multiplyScalar(s.open * 0.55));
      s.yaw += dt * 0.34 * (1 - s.rec);
      root.rotation.y = s.yaw * (1 - s.rec);
      root.rotation.x = 0.16 * (1 - s.rec);
      gold.opacity = Math.min(0.94, s.on * (0.35 + s.open * 0.65 + s.rec)) * flicker;
      discG.position.set(0, s.rec * 0.82, (0.94 + s.open * 0.3) * (1 - s.rec) + s.rec * 0.12);   // rises to the middle of the beam
      discG.scale.setScalar(1 + s.rec * 1.3);
      mapMat.opacity = s.map * s.on * flicker;
      gold.color.setScalar(1 - s.map * 0.42);
    }
  };
}
