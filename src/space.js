// Everything outside the window. Lives on layer 1 so the ink pass ignores it
// (stars shouldn't get outlines; the dark sky shouldn't get hatched).
import * as THREE from 'three';
import { rand } from './testmode.js';
import { STARS_B64 } from '../assets/stars.js';

function glowTexture(inner, outer) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, inner); grd.addColorStop(0.25, outer); grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function buildSpace() {
  const group = new THREE.Group();

  // The Sun, far away: from out here it's just the brightest star in the sky
  // dead ahead, a little above the console: we're flying toward it
  const sunDir = new THREE.Vector3(0, 0.13, -1).normalize();

  // The real sky (HYG catalog, 15,597 stars to magnitude 7). The crew flew in from Andromeda straight
  // at Sol, so the point opposite Andromeda (in Centaurus) is dead ahead and Andromeda is dead behind.
  // At 173 AU the constellations look the same as from Earth. SKY_ROLL only turns the view round that axis.
  const eq = (raH, decD) => {
    const ra = raH * Math.PI / 12, de = THREE.MathUtils.degToRad(decD);
    return new THREE.Vector3(Math.cos(de) * Math.cos(ra), Math.cos(de) * Math.sin(ra), Math.sin(de));
  };
  const SKY_ROLL = THREE.MathUtils.degToRad(130);   // frames the Southern Cross and Alpha Centauri in the front window
  const ahead = eq(0.7123, 41.269).negate();
  const skyUp = new THREE.Vector3(0, 0, 1).addScaledVector(ahead, -ahead.z).normalize().applyAxisAngle(ahead, SKY_ROLL);
  const skyRight = ahead.clone().cross(skyUp);
  const toShip = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, -1), sunDir)
    .multiply(new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(skyRight, skyUp, ahead.clone().negate()).invert()));
  const skyDir = (raH, decD) => eq(raH, decD).applyQuaternion(toShip);

  const bin = Uint8Array.from(atob(STARS_B64), c => c.charCodeAt(0));
  const data = new DataView(bin.buffer), N = data.getUint32(0, true);
  const pos = new Float32Array(N * 3), col = new Float32Array(N * 3), size = new Float32Array(N);
  const v = new THREE.Vector3(), tintC = new THREE.Color();
  const TINT = [[-0.3, 0.62, 0.75, 1], [0, 0.82, 0.88, 1], [0.6, 1, 0.96, 0.88], [1, 1, 0.82, 0.62], [1.6, 1, 0.62, 0.4]];   // B-V -> colour
  for (let i = 0; i < N; i++) {
    const o = 4 + i * 8;
    v.set(data.getInt16(o, true), data.getInt16(o + 2, true), data.getInt16(o + 4, true)).normalize().applyQuaternion(toShip).multiplyScalar(700);
    pos.set([v.x, v.y, v.z], i * 3);
    const mag = data.getUint8(o + 6) / 25 - 2, ci = data.getUint8(o + 7) / 100 - 0.5;
    let t = 0; while (t < TINT.length - 2 && ci > TINT[t + 1][0]) t++;
    const a = TINT[t], b = TINT[t + 1], k = THREE.MathUtils.clamp((ci - a[0]) / (b[0] - a[0]), 0, 1);
    tintC.setRGB(a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k, a[3] + (b[3] - a[3]) * k);
    const bright = THREE.MathUtils.clamp(Math.pow(10, -0.22 * (mag - 2.5)), 0.025, 1.6);   // compressed: faint stars stay visible
    col.set([tintC.r * bright, tintC.g * bright, tintC.b * bright], i * 3);
    size[i] = 1.5 + 4.6 * Math.pow(THREE.MathUtils.clamp((5.5 - mag) / 7, 0, 1), 2.2);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  const starMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uDpr: { value: 1 } },
    vertexShader: `attribute vec3 aColor; attribute float aSize; uniform float uDpr; varying vec3 vC;
      void main() { vC = aColor; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_PointSize = aSize * uDpr; }`,
    fragmentShader: `varying vec3 vC;
      void main() { float a = 1.0 - smoothstep(0.0, 1.0, length(gl_PointCoord - 0.5) * 2.0); gl_FragColor = vec4(vC * a * a, 1.0); }`
  });
  const stars = new THREE.Points(geo, starMat);
  stars.frustumCulled = false;
  stars.onBeforeRender = (r) => { starMat.uniforms.uDpr.value = r.getPixelRatio(); };
  group.add(stars);

  const sun = new THREE.Group(); sun.position.copy(sunDir).multiplyScalar(600); group.add(sun);
  sun.add(new THREE.Mesh(new THREE.SphereGeometry(3.2, 24, 16), new THREE.MeshBasicMaterial({ color: 0xfff6dd })));
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(255,250,230,1)', 'rgba(255,190,90,0.45)'), blending: THREE.AdditiveBlending, depthWrite: false }));
  glow.scale.setScalar(110); sun.add(glow);
  // At one light-day the Sun is still magnitude -15.5: a point, but far brighter than anything else
  // in the sky (about a dozen full moons). Thin diffraction spikes sell 'too bright to look at'.
  {
    const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
    for (const [w, a] of [[1.2, 0], [1.2, Math.PI / 2], [0.6, Math.PI / 4], [0.6, -Math.PI / 4]]) {
      g.save(); g.translate(128, 128); g.rotate(a);
      const gr = g.createLinearGradient(-128, 0, 128, 0);
      gr.addColorStop(0, 'rgba(255,240,210,0)'); gr.addColorStop(0.5, 'rgba(255,250,235,0.55)'); gr.addColorStop(1, 'rgba(255,240,210,0)');
      g.fillStyle = gr; g.fillRect(-128, -w, 256, w * 2); g.restore();
    }
    const spikes = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), blending: THREE.AdditiveBlending, depthWrite: false }));
    spikes.scale.setScalar(60); sun.add(spikes);
  }

  // Faint nebula smudges for colour
  const neb = (dir, size, inner, outer) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(inner, outer), blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.015 }));
    s.position.copy(dir.normalize()).multiplyScalar(650); s.scale.setScalar(size); group.add(s);
  };
  neb(new THREE.Vector3(0.7, 0.35, -1), 420, 'rgba(50,90,150,0.5)', 'rgba(20,40,90,0.18)');
  neb(new THREE.Vector3(-1, -0.2, -0.3), 380, 'rgba(40,140,180,0.4)', 'rgba(20,60,120,0.15)');

  // Space dust streaming past: the cue that we're moving
  const DUST = 260, dpos = new Float32Array(DUST * 3);
  const resetDust = (i, far) => {
    dpos[i * 3] = (rand() - 0.5) * 60;
    dpos[i * 3 + 1] = (rand() - 0.5) * 24;
    dpos[i * 3 + 2] = far ? -80 - rand() * 20 : -rand() * 100;
  };
  for (let i = 0; i < DUST; i++) resetDust(i, false);
  const dgeo = new THREE.BufferGeometry();
  dgeo.setAttribute('position', new THREE.BufferAttribute(dpos, 3));
  const dust = new THREE.Points(dgeo, new THREE.PointsMaterial({ size: 0.12, color: 0x9fb4e0, transparent: true, opacity: 0.7 }));
  group.add(dust);

  // Hop streaks: stars stretched into lines for the half-second of a space fold (Act 1, Scene 5).
  // Each streak points from the centre of view outward; warp 0..1 sets length and brightness.
  const STREAKS = 420, sdir = new Float32Array(STREAKS * 3), spos = new Float32Array(STREAKS * 6);
  for (let i = 0; i < STREAKS; i++) {
    const a = rand() * Math.PI * 2, r = 0.15 + rand() * 1.4;
    sdir[i * 3] = Math.cos(a) * r; sdir[i * 3 + 1] = Math.sin(a) * r * 0.7; sdir[i * 3 + 2] = -1;
  }
  const sgeo = new THREE.BufferGeometry();
  sgeo.setAttribute('position', new THREE.BufferAttribute(spos, 3));
  const streakMat = new THREE.LineBasicMaterial({ color: 0xcfe0ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  const streaks = new THREE.LineSegments(sgeo, streakMat);
  streaks.frustumCulled = false; streaks.visible = false;
  group.add(streaks);
  function setWarp(w) {
    streaks.visible = w > 0.01; streakMat.opacity = Math.min(1, w * 1.4);
    if (!streaks.visible) return;
    const len = 0.05 + w * 0.9;
    for (let i = 0; i < STREAKS; i++) {
      const x = sdir[i * 3], y = sdir[i * 3 + 1];
      const d = 60;                                  // start of the streak, along the view axis
      spos[i * 6] = x * d; spos[i * 6 + 1] = y * d; spos[i * 6 + 2] = -d;
      const e = d * (1 - len);                       // the streak runs toward the viewer
      spos[i * 6 + 3] = x * d * (1 + len * 1.6); spos[i * 6 + 4] = y * d * (1 + len * 1.6); spos[i * 6 + 5] = -e;
    }
    sgeo.attributes.position.needsUpdate = true;
  }

  // The Milky Way, on the real galactic plane (J2000 north pole and centre, in Sagittarius). Painted, not photographed:
  // cool violet washes, a warm core and dark dust rifts, kept faint so space stays black.
  const gN = skyDir(12.8573, 27.128), gC = skyDir(17.7603, -28.936), gE = gN.clone().cross(gC).normalize();
  const milkyMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.BackSide, blending: THREE.AdditiveBlending,
    uniforms: { uN: { value: gN }, uC: { value: gC }, uE: { value: gE }, uK: { value: 1 } },
    vertexShader: `varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: `uniform vec3 uN, uC, uE; uniform float uK; varying vec3 vD;
      float h3(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      float n3(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
        return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
                   mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
      float fbm(vec3 p) { float a = .5, s = 0.; for (int i = 0; i < 5; i++) { s += a * n3(p); p = p * 2.03 + vec3(1.7, 9.2, 3.1); a *= .5; } return s; }
      void main() {
        vec3 d = normalize(vD);
        float b = asin(clamp(dot(d, uN), -1., 1.)), l = atan(dot(d, uE), dot(d, uC));
        float w = fbm(d * 3.1 + 2.), w2 = fbm(d * 8. + w * 2. + 7.), bb = b + (w - .5) * .12;
        float disk = exp(-pow(bb / (.13 + .1 * exp(-l * l / 1.2)), 2.)) * (.3 + .7 * exp(-l * l / 2.6));
        float bulge = exp(-l * l / .22 - bb * bb / .06);
        float v = (disk + bulge * .85) * (.6 + .85 * w2);
        float rift = smoothstep(.42, .62, fbm(vec3(l * 2.6, b * 13., 1.) + w * 1.3)) * exp(-pow((b + .015) / .075, 2.)) * smoothstep(3.1, 1.2, abs(l));
        v = max(0., v * (1. - .82 * rift) - .07);
        v = mix(v, floor(v * 6. + .5) / 6., .42);               // soft gouache steps instead of a photographic gradient
        vec3 col = mix(vec3(.16, .22, .46), vec3(.3, .2, .5), w2);
        col = mix(col, vec3(.85, .62, .42), clamp(bulge * 1.1, 0., 1.));
        gl_FragColor = vec4(col * v * .085 * uK, 1.);
      }`
  });
  const milky = new THREE.Mesh(new THREE.SphereGeometry(690, 96, 64), milkyMat);
  milky.renderOrder = -10; milky.frustumCulled = false; group.add(milky);

  group.traverse(o => o.layers.set(1));

  const state = { speed: 14 };
  const sunDisc = sun.children[0];
  // The Sun's size in the sky shrinks with distance. At 1 AU its disc is ~0.53° across;
  // at one light-day it's just the brightest star.
  function setSunDistance(au) {
    sunDisc.scale.setScalar(Math.max(0.12, 2.78 / 3.2 / au));
    glow.scale.setScalar(Math.max(34, 110 / Math.sqrt(au)));   // still a dazzling point at 173 AU
  }
  return {
    group, sun, sunDir, skyDir, state, setSunDistance, setWarp, stars, dust,
    setFilter(f) { milkyMat.uniforms.uK.value = f === 0 || f === 5 || f === 6 ? 1 : f === 4 ? .5 : 0; },   // the camera's filters cut the Milky Way's glow
    update(t, dt) {
      // (no sky drift: we're flying straight at Sol, so it stays dead ahead)
      for (let i = 0; i < DUST; i++) {
        dpos[i * 3 + 2] += state.speed * dt;
        const x = dpos[i * 3], z = dpos[i * 3 + 2];
        if (z > 14 || (Math.abs(x) < 13 && z > -13)) resetDust(i, true); // don't fly through the cabin
      }
      dgeo.attributes.position.needsUpdate = true;
    }
  };
}
