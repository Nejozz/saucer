import * as THREE from 'three';

// Flying through a planet's rings (2026-12-09, Nejat: "we should feel tiny over one band of Saturn").
// Near the ring plane, ice chunks and dust drift past the windows. They live in a box round the ship, in the
// system frame (a child of `turn`), in metres: the real ring is metres thick and the ship crosses it in a blink at
// planet speeds, so the slab is drawn far thicker (THICK) and the chunks move at a speed you can watch (M_PER_RADIUS).
const BOX = 60, HOLE = 13;                  // metres: half the box, and the hull's radius (nothing drifts through the cabin)
const N_ICE = 700, N_DUST = 2600;
const THICK = 0.03;                         // planet radii either side of the ring plane where the particles show
const M_PER_RADIUS = 2500, MAX_MS = 45;     // the ship's motion (radii/s) turned into what you see drift by (m/s)

export function makeRingFly({ turn }) {
  const group = new THREE.Group(); group.visible = false; turn.add(group);
  const R = mulberry(7);

  // ice chunks: lumpy icosahedra, mostly fist-to-sofa sized, a few as big as a car
  const geo = new THREE.IcosahedronGeometry(1, 1), pa = geo.attributes.position;
  for (let i = 0; i < pa.count; i++) { const v = new THREE.Vector3().fromBufferAttribute(pa, i); v.multiplyScalar(0.78 + 0.4 * hash(v)); pa.setXYZ(i, v.x, v.y, v.z); }
  geo.computeVertexNormals();
  const iceMat = new THREE.ShaderMaterial({
    uniforms: { uL: { value: new THREE.Vector3(0, 0, 1) }, uLit: { value: 1 }, uCol: { value: new THREE.Color(0xd9c6a0) }, uShade: { value: new THREE.Color(0x3a3156) }, uInk: { value: new THREE.Color(0x15111f) }, uK: { value: 1 } },
    vertexShader: `varying vec3 vN, vV;
      void main() {
        vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.);
        vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal); vV = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    // Staples's colour: warm ice in the sun, cool violet in shadow; Giraud's pen: a thin dark rim
    fragmentShader: `uniform vec3 uL, uCol, uShade, uInk; uniform float uLit, uK; varying vec3 vN, vV;
      void main() {
        float d = dot(normalize(vN), uL) * uLit, band = smoothstep(-.05, .15, d) * .7 + smoothstep(.45, .6, d) * .3;
        vec3 col = mix(uShade * .55, uCol * 1.12, band);
        float rim = 1. - abs(dot(normalize(vN), vV));
        col = mix(col, uInk, smoothstep(.6, .9, rim) * .75);
        col += uCol * pow(rim, 2.5) * smoothstep(.2, .9, dot(-vV, uL)) * uLit * 1.3;   // backlit: the Sun catches the ice at its edge
        gl_FragColor = vec4(col * uK, 1.);
      }`
  });
  const ice = new THREE.InstancedMesh(geo, iceMat, N_ICE); ice.frustumCulled = false;
  const chunks = [];
  for (let i = 0; i < N_ICE; i++) {
    const s = Math.min(1.4, 0.25 * Math.pow(1 / Math.max(0.02, R()), 0.7));   // art size: real ring ice is mostly smaller, but it must read through the window
    chunks.push({ p: new THREE.Vector3((R() * 2 - 1) * BOX, (R() * 2 - 1) * BOX, (R() * 2 - 1) * BOX), s: new THREE.Vector3(s * (0.7 + 0.6 * R()), s * (0.6 + 0.5 * R()), s * (0.7 + 0.6 * R())),
      q: new THREE.Quaternion().setFromEuler(new THREE.Euler(R() * 6.3, R() * 6.3, R() * 6.3)), ax: new THREE.Vector3(R() - .5, R() - .5, R() - .5).normalize(), w: (R() - .5) * 0.6 });
  }
  // dust: faint specks, many more of them, smaller drift parallax gives the depth
  const dpos = new Float32Array(N_DUST * 3);
  for (let i = 0; i < dpos.length; i++) dpos[i] = (R() * 2 - 1) * BOX;
  const dgeo = new THREE.BufferGeometry(); dgeo.setAttribute('position', new THREE.BufferAttribute(dpos, 3));
  const dustMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uCol: { value: new THREE.Color(0xd9c6a0) }, uK: { value: 1 }, uPx: { value: 1 } },
    vertexShader: `uniform float uPx; varying float vA;
      void main() {
        float r = length(position); vec4 mv = modelViewMatrix * vec4(position, 1.);
        vA = smoothstep(${BOX.toFixed(1)}, ${(BOX * .7).toFixed(1)}, max(abs(position.x), max(abs(position.y), abs(position.z)))) * step(${HOLE.toFixed(1)}, r);
        gl_PointSize = clamp(90. / -mv.z, 1., 3.5) * uPx; gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `uniform vec3 uCol; uniform float uK; varying float vA;
      void main() { vec2 c = gl_PointCoord - .5; float a = smoothstep(.5, .1, length(c)) * vA * uK * .55; gl_FragColor = vec4(uCol * a, a); }`
  });
  const dust = new THREE.Points(dgeo, dustMat); dust.frustumCulled = false;
  group.add(ice, dust);
  group.traverse(o => o.layers.set(1));     // outside the glass: never inked

  const prev = new THREE.Vector3(), N = new THREE.Vector3(), T = new THREE.Vector3(), M = new THREE.Vector3(), q = new THREE.Quaternion(), mtx = new THREE.Matrix4(), sc = new THREE.Vector3();
  let k = 0, had = false, planet = null, spans = [];

  // how dense the ring is at this distance from the planet (0..1), from the same table that draws the rings
  function density(r) {
    let v = 0;
    for (const s of spans) v = Math.max(v, s.o * (1 - THREE.MathUtils.smoothstep(Math.abs(r - s.c), s.hw - s.soft, s.hw + s.soft)));
    return v;
  }

  return {
    group,
    get k() { return k; },                  // 0 away from the rings, up to 1 deep in a dense one
    update(dt, { cur, pos, L, sunVis, pixelRatio }) {
      if (cur !== planet) {                 // a new planet: its rings, its pole, its colour
        planet = cur; had = false; k = 0;
        spans = (cur?.rings || []).map(r => ({ c: r.km / cur.km, hw: r.w / 2 / cur.km, soft: 300 / cur.km, o: r.o ?? THREE.MathUtils.clamp(r.a * .3, .05, .6) }));
        if (cur) { N.set(0, 1, 0).applyAxisAngle(new THREE.Vector3(0, 0, 1), cur.tilt); if (cur.yaw) N.applyAxisAngle(new THREE.Vector3(0, 1, 0), cur.yaw); }
        const col = new THREE.Color(cur?.ringCol ?? 0xd9c6a0); iceMat.uniforms.uCol.value.copy(col); dustMat.uniforms.uCol.value.copy(col);
      }
      if (!cur || !spans.length) { group.visible = false; return; }
      const h = pos.dot(N), r = Math.sqrt(Math.max(0, pos.lengthSq() - h * h));
      const want = density(r) * (1 - THREE.MathUtils.smoothstep(Math.abs(h), THICK * .35, THICK));
      k += (want - k) * (1 - Math.exp(-dt * 2.5));
      group.visible = k > 0.01;
      // the ship's own motion, plus the ring's slow orbital drift past a ship that sits still
      M.copy(pos).sub(prev); const step = M.length();
      if (!had || step > 0.5 || dt <= 0) M.set(0, 0, 0);   // first frame or a jump: no streak
      else if (step > 0) M.setLength(Math.min(step / dt * M_PER_RADIUS, MAX_MS) * dt);
      prev.copy(pos); had = true;
      if (!group.visible) return;
      T.crossVectors(N, pos).normalize().multiplyScalar(1.2 * dt);   // the ring turns: chunks drift by at a walking pace
      M.sub(T);
      const wrap = (v) => { for (const a of ['x', 'y', 'z']) { if (v[a] > BOX) v[a] -= 2 * BOX; else if (v[a] < -BOX) v[a] += 2 * BOX; } };
      for (let i = 0; i < N_ICE; i++) {
        const c = chunks[i]; c.p.sub(M); wrap(c.p);
        c.q.multiply(q.setFromAxisAngle(c.ax, c.w * dt));
        const d = c.p.length(), edge = Math.max(Math.abs(c.p.x), Math.abs(c.p.y), Math.abs(c.p.z));
        const f = d < HOLE ? 0 : (1 - THREE.MathUtils.smoothstep(edge, BOX * .75, BOX)) * Math.min(1, k * 1.6);   // thin out with the ring; no pop at the box edge
        mtx.compose(c.p, c.q, sc.copy(c.s).multiplyScalar(Math.max(f, 1e-4))); ice.setMatrixAt(i, mtx);
      }
      ice.instanceMatrix.needsUpdate = true;
      for (let i = 0; i < N_DUST; i++) {
        let x = dpos[i * 3] - M.x, y = dpos[i * 3 + 1] - M.y, z = dpos[i * 3 + 2] - M.z;
        x = x > BOX ? x - 2 * BOX : x < -BOX ? x + 2 * BOX : x; y = y > BOX ? y - 2 * BOX : y < -BOX ? y + 2 * BOX : y; z = z > BOX ? z - 2 * BOX : z < -BOX ? z + 2 * BOX : z;
        dpos[i * 3] = x; dpos[i * 3 + 1] = y; dpos[i * 3 + 2] = z;
      }
      dgeo.attributes.position.needsUpdate = true;
      // the Sun, gone in the planet's shadow
      iceMat.uniforms.uL.value.copy(L);   // already in the cabin's (world) frame, like the normals
      iceMat.uniforms.uLit.value = sunVis; iceMat.uniforms.uK.value = 0.25 + 0.75 * sunVis;
      dustMat.uniforms.uK.value = k * (0.3 + 0.7 * sunVis); dustMat.uniforms.uPx.value = pixelRatio;
    }
  };
}

function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function hash(v) { const s = Math.sin(v.x * 12.9898 + v.y * 78.233 + v.z * 37.719) * 43758.5453; return s - Math.floor(s); }
