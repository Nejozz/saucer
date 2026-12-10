// Planet vistas outside the window. Art direction: the spirit of Jean Giraud's line (thin, sure, broken contours and
// hatching that follows the form) over the spirit of Fiona Staples's colour (painted washes, cool violet shadow against
// warm light). Influence only: no copied artwork. Layer 1, so the ship's ink pass ignores them.
// show('neptune') turns the sky (Sun and stars together) so the Sun lights the planet from the side.
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeRingFly } from './ringfly.js';

const NOISE = `
  float h3(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float n3(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
    return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
  float fbm(vec3 p) { float a = .5, s = 0.; for (int i = 0; i < 5; i++) { s += a * n3(p); p = p * 2.03 + vec3(1.7, 9.2, 3.1); a *= .5; } return s; }`;

// The pen: lines stay about the same width and spacing on screen at any distance. Doubling the line count as you get
// farther (and fading the new lines in) keeps them attached to the surface without vanishing or turning to moire.
const HATCH = `
  float hatchLines(float s, float k, float px) {
    float fw = max(fwidth(s), 1e-6), lod = log2(fw * 7. * px), n = floor(-lod), b = -lod - n;
    float s0 = pow(2., n), s1 = s0 * 2., a = s * s0, c = s * s1, wp = (.3 + 1.35 * k) * px;
    float l0 = 1. - smoothstep(wp - .7, wp + .7, abs(fract(a + .5) - .5) / (fw * s0));
    float l1 = 1. - smoothstep(wp - .7, wp + .7, abs(fract(c + .5) - .5) / (fw * s1));
    return max(l0, l1 * smoothstep(.2, .9, b));
  }`;

export const PLANETS = {
  neptune: {
    tilt: 0.49,
    // real sizes and distances (km), scaled by Neptune's radius. Positions round the orbit are fixed, chosen for the view.
    label: 'NEPTUNE', km: 24622, au: 30.07,
    // real ring radii and widths (km; NASA NSSDC, PDS Ring-Moon Systems). Brightness is art: the real rings are almost invisible.
    rings: [{ km: 41900, w: 2000, a: .05 }, { km: 53200, w: 113, a: .42 }, { km: 55200, w: 4000, a: .024 }, { km: 57200, w: 100, a: .2 }, { km: 62933, w: 35, a: .55 }],   // Galle, Le Verrier, Lassell, Arago, Adams
    arcs: [[211, 5], [224, 1.8], [229, .7], [236, 2], [243.3, .6]],   // Adams ring: Fraternité, Égalité 1 and 2, Liberté, Courage, inside 45°, just behind Galatea
    moons: [
      { a: 354759, r: 1353, at: 230, incl: 2.74, round: true, cap: 1, craters: 0.22, c: [0xf3dcc6, 0xc79a8f] },   // Triton: inclined, orbits backwards
      { a: 117646, r: 210, at: 200, axes: [436, 416, 402], rough: .05, big: .5, c: [0xb9aea6, 0x6c6474] },   // Proteus
      { a: 105283, r: 17, at: 110, axes: [40, 34, 28], rough: .13, c: [0xa8a6b0, 0x625f70] },    // Hippocamp
      { a: 73548, r: 97, at: 140, axes: [216, 204, 168], rough: .09, c: [0xc0aa98, 0x75606a] },     // Larissa
      { a: 61953, r: 88, at: 250, axes: [204, 184, 144], rough: .08, c: [0xaab0b8, 0x5f6878] },     // Galatea
      { a: 52526, r: 75, at: 170, axes: [180, 148, 128], rough: .1, c: [0xb7a79f, 0x6e5f6e] },     // Despina
      { a: 50074, r: 41, at: 300, axes: [108, 100, 52], rough: .07, c: [0xa5acaa, 0x5a6470] },     // Thalassa
      { a: 48224, r: 33, at: 40, axes: [96, 60, 52], rough: .12, c: [0xbba896, 0x6c5e62] }       // Naiad
    ],
    from: [-0.968, 0.1, -0.25],                           // where the ship arrives: the Sun lights the planet from the left
    bands: 24, hatch: 150, spot: [0, 0.37, 0.93], palette: [0x12296f, 0x1f55a8, 0x2f88c8, 0x78c8d6, 0xeef5e4],
    ink: 0x090d2c, night: 0x1a1246, warm: 0xffd9a8, rim: 0xfff0d6, air: 0x6cc4ea, light: 0x6fa5e8
  },
  // Uranus rolls round the Sun on its side (axis 97.8°). In 2026 its north pole is about 18° from the Sun: a bright polar
  // cap, faint bands, almost no storms (Hubble and Webb, 2022-2025). The arrival side shows the cap and the rings open.
  uranus: {
    label: 'URANUS', km: 25559, au: 19.19,
    pole: [-0.309, 0.194, -0.931],                        // the north pole in the system frame (tilt and yaw are worked out below)
    // real ring radii and widths (km; Voyager 2, PDS). They are narrow and dark; brightness is art. ζ and the outer dusty ν, μ are wide washes.
    rings: [{ km: 39600, w: 3500, a: .012 }, { km: 41837, w: 1.5, a: .09 }, { km: 42234, w: 2, a: .09 }, { km: 42571, w: 2.5, a: .1 }, { km: 44718, w: 7, a: .13 },
      { km: 45661, w: 8, a: .13 }, { km: 47176, w: 1.6, a: .08 }, { km: 47627, w: 3, a: .11 }, { km: 48300, w: 6, a: .13 }, { km: 50024, w: 2, a: .07 }, { km: 51149, w: 58, a: .62, pen: 2.4 },
      { km: 67300, w: 3800, a: .007 }, { km: 97700, w: 17000, a: .005 }],   // ζ, 6, 5, 4, α, β, η, γ, δ, λ, ε (the bright one, as in Keck and Webb), ν, μ (faint)
    dust: [.5, .45],                                      // the dusty rings: little grain, soft edges (Webb shows smooth faint bands)
    ringCol: 0xc6d2d8,
    moons: [
      { a: 129390, r: 236, at: 35, incl: 4.3, round: true, groove: 1, c: [0xc9c6c2, 0x6f6e78] },        // Miranda: patchwork, grooved ovals, huge cliffs
      { a: 190900, r: 579, at: 150, round: true, gain: .62, craters: .45, c: [0xe2e0dc, 0x8a8c96] },     // Ariel: the brightest, a young face
      { a: 266000, r: 585, at: 255, round: true, gain: .34, c: [0x8a8790, 0x45434e] },                    // Umbriel: the darkest
      { a: 436300, r: 789, at: 85, round: true, craters: .8, c: [0xc7bfb8, 0x6f6872] },                   // Titania: the largest, long canyons
      { a: 583500, r: 761, at: 205, round: true, gain: .46, c: [0xbfaea4, 0x6a5c62] },                    // Oberon: old, cratered, a little red
      { a: 86000, r: 81, at: 320, axes: [170, 160, 150], rough: .06, c: [0x9a979e, 0x55525e] }           // Puck
    ],
    from: [-0.747, 0.149, -0.648],                        // about 48° off the Sun: mostly lit, cap toward us
    storm: 0, cap: .7, cloud: .3, hot: 0, trueLo: [.2, .42, .45], trueHi: [.28, .52, .53],
    bands: 14, hatch: 150, spot: [0, 0, 1], palette: [0x22606f, 0x377f8e, 0x438c99, 0x5fa3ad, 0x9fd0d0],
    ink: 0x0a2430, night: 0x1c2450, warm: 0xffe2b8, rim: 0xa9d6d6, air: 0x4f8f99,   // toned down (Nejat: too bright)
    light: 0x8fd4dc
  },
  // Saturn (2026-12-09). Axis 26.7°; the ring plane crossed the Sun in May 2025, so in late 2026 the Sun sits about 4°
  // below the rings: their south face is lit and their shadow falls in a thin band on the northern hemisphere.
  // The planet is squashed by its spin (`flat`: polar radius / equator radius). Hexagon round the north pole.
  saturn: {
    label: 'SATURN', km: 60268, au: 9.537, flat: .902,
    pole: [-0.73, -0.683, -0.018],
    // real ring edges (km; NASA PDS): D, C, B, Cassini Division, A (inside and outside the Encke gap), F. `o` = how much a ring hides what's behind it
    // brightness checked against Cassini (2004-2012): the rings are dimmer and greyer than the planet, B brightest, C dark grey
    rings: [{ km: 70700, w: 7600, a: .05, o: .05 }, { km: 83329, w: 17342, a: .25, o: .14 }, { km: 104790, w: 25580, a: 1.2, o: .93 }, { km: 119875, w: 4590, a: .06, o: .07 },
      { km: 127798, w: 11256, a: .72, o: .62 }, { km: 135263, w: 3023, a: .65, o: .58 }, { km: 140180, w: 50, a: .4 }],
    ringCol: 0xb3a283, dust: [.25, .01], ringlets: 1,   // sharp edges: the soft ones ate into the gaps (Pan sat at the Encke Gap's edge)
    moons: [
      { a: 185539, r: 198, at: 60, round: true, herschel: 1, c: [0xcfccc6, 0x77737e] },                   // Mimas: one enormous crater
      { a: 238042, r: 252, at: 150, round: true, gain: .78, craters: .25, stripes: 1, c: [0xf4f7f8, 0xaec4d2] },   // Enceladus: the whitest thing here, tiger stripes at the south pole
      { a: 294619, r: 531, at: 250, round: true, craters: .8, c: [0xe2dfd8, 0x8e8b94] },                  // Tethys
      { a: 377396, r: 561, at: 320, round: true, craters: .7, c: [0xd8d4cc, 0x86828c] },                  // Dione
      { a: 527108, r: 764, at: 20, round: true, c: [0xd2cdc5, 0x7c7682] },                               // Rhea
      { a: 1221870, r: 2575, at: 200, round: true, haze: 1, craters: 0, c: [0xd99a4c, 0x9c6430] },        // Titan: thick orange haze, no surface to see
      { a: 3560820, r: 735, at: 110, incl: 15.5, round: true, two: 1, craters: .8, c: [0xd8d0c0, 0x7a7266] },  // Iapetus: one side snow, one side soot
      // the ring shepherds that look like flying saucers (Cassini, 2017): ring dust piled up into a sharp ridge round the equator.
      // axes [long, polar, mid] in km; `ridge` [height, width] stands in the ring plane (appended last: scan keys stay as they were)
      { a: 133584, r: 14, at: 35, axes: [34.4, 20.8, 31.4], rough: .03, ridge: [.42, .3], c: [0xdccfb2, 0x7c705f] },   // Pan, in the Encke Gap
      { a: 137670, r: 15, at: 78, axes: [40.8, 18.6, 35.4], rough: .03, ridge: [.28, .55], c: [0xd8cbb0, 0x786c5e] },  // Atlas, just outside the A ring
      { a: 136505, r: 3.8, at: 300, axes: [8.6, 6.4, 8.2], rough: .06, ridge: [.12, .35], c: [0xcfc4ae, 0x72685c] }   // Daphnis, in the Keeler Gap
    ],
    from: [0.744, -0.183, -0.643],                        // 24° under the ring plane on the sunlit side, the Sun 50° off to the side
    storm: 0, cap: 0, cloud: .22, hot: 0, hex: 1, pen: .15, hatchK: .55, trueLo: [.34, .25, .12], trueHi: [.56, .46, .27], trueBand: [1.5, -.25, .5, .45], truePole: [.3, .31, .31],   // Cassini's true colour: butter zones, tan belts, grey-blue toward the poles, strong limb darkening
    bands: 20, hatch: 150, spot: [0, 0, 1], palette: [0x9a8558, 0xaa9468, 0xb8a277, 0xc5b087, 0xd6c6a0],   // bands almost flat, like Cassini's
    ink: 0x2a1c10, night: 0x231c46, warm: 0xffe2b8, rim: 0xf1e3c4, air: 0x9c8659, light: 0xe0c896
  }
};
// a planet with a `pole` gets its axis tilt (about z) and a turn about y that puts the pole there
for (const p of Object.values(PLANETS)) if (p.pole) {
  const v = new THREE.Vector3(...p.pole).normalize();
  p.tilt = Math.acos(v.y); p.yaw = Math.atan2(v.z, -v.x);
}

function planetMaterial(p) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uP: { value: p.palette.map(c => new THREE.Color(c)) }, uInk: { value: new THREE.Color(p.ink) }, uRim: { value: new THREE.Color(p.rim) },
      uNight: { value: new THREE.Color(p.night) }, uWarm: { value: new THREE.Color(p.warm) },
      uL: { value: new THREE.Vector3(0, 1, 0) }, uBands: { value: p.bands }, uHatch: { value: p.hatch },
      uSpot: { value: new THREE.Vector3(...p.spot).normalize() }, uDetail: { value: 0 }, uPx: { value: 1 }, uFilter: { value: 0 },
      uHex: { value: p.hex || 0 }, uPenK: { value: p.pen ?? .72 }, uHatchK: { value: p.hatchK ?? 1 }, uLb: { value: new THREE.Vector3(0, 1, 0) },
      uRS: { value: Array.from({ length: 8 }, (_, i) => { const r = p.rings?.[i]; return r && r.w > 1200 ? new THREE.Vector3((r.km - r.w / 2) / p.km, (r.km + r.w / 2) / p.km, r.o ?? 0) : new THREE.Vector3(); }) },
      uStorm: { value: p.storm ?? 1 }, uCap: { value: p.cap || 0 }, uCloud: { value: p.cloud ?? 1 }, uHot: { value: p.hot ?? 1 },
      uT0: { value: new THREE.Vector3(...(p.trueLo || [.4, .58, .62])) }, uT1: { value: new THREE.Vector3(...(p.trueHi || [.6, .76, .78])) }, uTB: { value: new THREE.Vector4(...(p.trueBand || [.55, 0, .22, 0])) }, uTP: { value: new THREE.Vector3(...(p.truePole || [0, 0, 0])) },
      uSlot: { value: new THREE.Vector3(0, 1, 3) }, uSLo: { value: new THREE.Vector3(.22, .2, .08) }, uSGain: { value: new THREE.Vector3(.9, 1.25, 2.4) }, uDrift: { value: 1 }
    },
    vertexShader: `varying vec3 vP, vN, vW;
      void main() { vP = position; vN = mat3(modelMatrix) * normal; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform vec3 uP[5], uInk, uRim, uNight, uWarm, uL, uSpot, uSlot, uSLo, uSGain, uT0, uT1, uTP; uniform float uBands, uHatch, uDetail, uPx, uFilter, uDrift, uStorm, uCap, uCloud, uHot, uHex, uPenK, uHatchK; uniform vec3 uLb, uRS[8]; uniform vec4 uTB; varying vec3 vP, vN, vW; ${NOISE} ${HATCH}
      // the stack's filter wheel (Voyager's own): 0 orange, 1 green, 2 blue, 3 violet, 4 clear, 5 methane. Each frame is black and white.
      vec3 fw(float s) { return s < .5 ? vec3(.92, 0., 0.) : s < 1.5 ? vec3(0., 1., 0.) : s < 2.5 ? vec3(0., .35, .75) : s < 3.5 ? vec3(0., 0., 1.) : vec3(.3, .4, .3); }
      float frame(float s, vec3 tc, float cl, float lv, float lit, float y) {
        if (s > 4.5) return (.012 + .008 * lv) * (1. - .2 * exp(-y * y / .08)) * (.4 + .6 * lit) + .85 * cl * lit;   // methane: dark disc, high clouds bright
        return dot(fw(s), tc) + .8 * cl * lit;
      }
      vec2 storm(vec3 Q, vec3 e1, vec3 e2, vec2 n) {         // the dark storm and its pale eyebrow seen from Q (the stack moves them between frames)
        vec2 sp = vec2(dot(Q, e1) / 1.8, dot(Q, e2)) + n; float fr = step(0., dot(Q, uSpot)), bw = .024 * max(0., 1. - abs(sp.x) / .34);
        return vec2(smoothstep(.2, .11, length(sp)) * fr, (1. - smoothstep(bw * .45, bw, abs(length(vec2(sp.x, sp.y + .1)) - .36))) * smoothstep(.1, .15, sp.y) * fr) * uStorm;
      }
      vec3 heat(float t) {                                    // thermal palette: cold violet-black, red, orange, pale yellow
        t = clamp(t, 0., 1.);
        return t < .4 ? mix(vec3(.02, 0., .06), vec3(.42, .04, .36), t / .4) : t < .75 ? mix(vec3(.42, .04, .36), vec3(.95, .38, .1), (t - .4) / .35) : mix(vec3(.95, .38, .1), vec3(1., .92, .5), (t - .75) / .25);
      }
      void main() {
        vec3 P = normalize(vP), N = normalize(vN), V = normalize(cameraPosition - vW);
        // the weather: long bands bent by turbulence
        float w = fbm(P * 2.6 + 7.), w2 = fbm(vec3(P.x * 1.5, P.y * 20., P.z * 1.5) + w * 1.1);
        float lat = P.y + (w - .5) * .045;
        float f = .44 + .3 * sin(lat * uBands + w2 * 1.6) + .12 * sin(lat * uBands * .37 + 1.) + .34 * (w2 - .5);
        float fine = uDetail > .001 ? fbm(vec3(P.x * 8., P.y * 84., P.z * 8.) + w * 1.4) : .5;
        f += uDetail * .2 * (fine - .5);
        // one big dark storm
        vec3 e1 = normalize(cross(vec3(0, 1, 0), uSpot)), e2 = cross(uSpot, e1);
        vec2 sp = vec2(dot(P, e1) / 1.8, dot(P, e2)) + (vec2(w, w2) - .5) * .035; float sd = length(sp);
        float front = step(0., dot(P, uSpot)) * uStorm, inSpot = smoothstep(.2, .11, sd) * front;   // uStorm 0: no storm (Uranus)
        f = mix(f, .03 + sd * 2.1 + .05 * smoothstep(.015, .07, sd) * sin(atan(sp.y, sp.x) * 3. + sd * 42.), inSpot);
        // colour: gouache shapes with soft, slightly uneven edges and a little pigment in the wash
        float pig = fbm(vec3(P.x * 5., P.y * 34., P.z * 5.) + w * 2.);
        float lv = clamp(f + (pig - .5) * .05, 0., .999) * 4., id = floor(lv), fr = lv - id;
        vec3 col = mix(uP[int(id)], uP[int(min(id + 1., 4.))], smoothstep(.34, .66, fr));
        col *= .93 + .15 * pig;
        // the Vizier's eyebrow and the wind-torn cirrus, painted pale
        float browW = .024 * max(0., 1. - abs(sp.x) / .34);
        float brow = (1. - smoothstep(browW * .45, browW, abs(length(vec2(sp.x, sp.y + .1)) - .36))) * smoothstep(.1, .15, sp.y) * front;
        float c = fbm(vec3(P.x * 2.2, P.y * 52., P.z * 2.2) + w * .9 + 3.);
        float cirrus = smoothstep(.685, .735, c + uDetail * .1 * (fine - .42) + .1 * smoothstep(.3, .17, sd) * (1. - inSpot)) * uCloud;
        // a pale polar cap of haze round the north pole, a darker collar just outside it (Uranus)
        float cap = uCap * smoothstep(.84, .91, P.y + (w - .5) * .05 + (pig - .5) * .02);   // down to about 60° north
        float collar = uCap * smoothstep(.7, .76, P.y + (w - .5) * .05) * (1. - smoothstep(.78, .84, P.y + (w - .5) * .05));
        col = mix(col, uP[0], collar * .35);
        col = mix(col, uP[4], max(cirrus * .9, brow));
        col = mix(col, mix(uP[3], uP[4], .22), cap * .55);
        // Saturn's hexagon: a six-sided jet stream round the north pole, a darker hexagon with a pen edge and a small dark eye
        if (uHex > 0.) {
          float rp = length(P.xz), ph = atan(P.z, P.x), sec = mod(ph, 1.0471976) - .5235988, hx = .4 / cos(sec);
          float inHex = (1. - smoothstep(hx - .012, hx + .012, rp)) * step(0., P.y);
          col = mix(col, mix(uP[1], uP[2], .5), inHex * .6 * uHex);
          col = mix(col, uInk, (1. - smoothstep(.0, .012, abs(rp - hx))) * step(0., P.y) * .55 * uHex);
          col = mix(col, uP[0] * .7, smoothstep(.07, .035, rp) * step(0., P.y) * uHex);
        }
        // the line: thin contours on some band edges, swelling and breaking like a pen
        float dl = abs(fract(lv + .5) - .5) / max(fwidth(lv), 1e-4);
        float pen = fbm(vec3(P.x * 3.4, P.y * 15., P.z * 3.4) + 11.);
        float contour = (1. - smoothstep(.25 + pen * 1.1, .9 + pen * 1.1, dl)) * smoothstep(.43, .52, pen);
        col = mix(col, uInk, contour * uPenK);   // .72; Saturn's many soft bands take a lighter pen
        // light: a painted wash from warm day into violet night
        float d = dot(N, uL) + (w2 - .5) * .09;
        float lit = smoothstep(-.08, .36, d);
        // the rings' shadow: follow the sunlight from here to the ring plane (body frame, rings at y = 0)
        if (uRS[0].z > 0. || uRS[1].z > 0. || uRS[2].z > 0.) {
          float t = -P.y / (abs(uLb.y) < 1e-4 ? 1e-4 : uLb.y);
          if (t > 0.) {
            float rr = length(P.xz + uLb.xz * t), o = 0.;
            for (int i = 0; i < 8; i++) o = max(o, uRS[i].z * smoothstep(uRS[i].x - .004, uRS[i].x + .004, rr) * (1. - smoothstep(uRS[i].y - .004, uRS[i].y + .004, rr)));
            lit *= 1. - o * .9;
          }
        }
        vec3 shade = mix(col * vec3(.1, .095, .24), uNight * .52, .62);
        col = mix(shade, col, lit);
        col += uWarm * pow(max(d, 0.), 3.) * .055;
        // hatching in one direction along the wind, in strokes of different lengths, only where the form turns away
        float k = clamp((.46 - d) / .78, 0., 1.);               // keeps building all the way into the night
        float stroke = smoothstep(.36, .46, fbm(vec3(P.x * 7., P.y * 46., P.z * 7.) + 5.) + k * .62);
        float hatch = hatchLines(lat * 38. + (w2 - .5) * .45, k, uPx) * stroke * smoothstep(.02, .14, k);
        float deep = smoothstep(.5, .95, k);                    // deepest shadow: long solid brush strokes along the wind, no crossed grid
        if (deep > .001) hatch = max(hatch, smoothstep(.45, .55, fbm(vec3(P.x * 3., P.y * 42., P.z * 3.) + w * 1.3 + 8.)) * deep);
        col = mix(col, uInk * .4, hatch * .92 * uHatchK);   // Saturn: a lighter hand (hatchK)
        // sunlight catching the top of the air, at the very edge
        float nv = max(dot(N, V), 0.);
        col = mix(col, uRim, pow(1. - nv, 7.) * smoothstep(-.02, .3, d) * .5);
        // the camera's filter wheel: the same planet at other wavelengths
        if (uFilter > .5) {
          float hi = max(max(cirrus, brow), cap);
          vec3 f;
          if (uFilter < 1.5) f = vec3(.012 + .008 * lv) * (1. - .2 * exp(-P.y * P.y / .08)) * (.4 + .6 * lit) + vec3(.85) * hi * lit;   // methane band (Hubble 619/890 nm): dark disc, tropics about 20% darker, high clouds bright
          else if (uFilter < 2.5) f = vec3(.008, .012, .022) * (.5 + lit) + vec3(.62, .74, .9) * hi * (.3 + .7 * lit) + vec3(.3, .34, .4) * exp(-pow(P.y / .012, 2.)) * .35 * lit + vec3(.05, .07, .1) * pow(1. - nv, 4.);   // infrared, as Webb records it: methane leaves a dark disc with bright high clouds and a thin equator line. Raise the exposure for the published look
          else if (uFilter < 3.5) f = heat(.2 + .26 * pow(1. - nv, 2.) + .62 * uHot * smoothstep(-.55, -.95, P.y) + .05 * exp(-P.y * P.y / .02) + (w2 - .5) * .06);   // heat (VLT VISIR): the whole disc glows, brighter at the limb, with a hot south pole; sunlight doesn't matter
          else if (uFilter < 4.5) f = vec3(.26, .25, .36) * (.35 + .65 * lit) * (.72 + .28 * nv) + vec3(.55, .52, .8) * smoothstep(.2, .05, nv) * .6 * smoothstep(-.1, .3, d);   // ultraviolet (Hubble WFPC2): almost featureless, darker toward the edge, a thin bright haze at the limb
          else if (uFilter < 5.5) { vec3 tb = mix(uT0, uT1, clamp(lv / 4. * uTB.x + uTB.y, 0., 1.)); tb = mix(tb, uTP, uTB.w * smoothstep(.45, .95, abs(P.y)));   // trueBand: [band contrast, offset, limb darkening, pole tint]
            f = (tb * (1. + cap * .18) * (.22 + .78 * lit) + vec3(.85, .92, .92) * max(cirrus, brow) * .55 * lit) * (1. - uTB.z + uTB.z * nv); }   // true colour (Irwin et al. 2024): a pale greenish blue, softer bands than the old Voyager composites
          else {
            // the stack, Voyager style: three black-and-white frames through three filters (orange, green and violet in 1989),
            // taken 18 minutes apart (the clouds drift, so they fringe) and stacked as red, green and blue, then contrast-stretched.
            // That stretch is what made Neptune so blue. The player picks the three filters; the default is the 1989 set.
            vec3 tc = mix(uT0, uT1, clamp(lv / 4., 0., 1.) * .55) * (.22 + .78 * lit);
            // the clouds and the storm drift between frames (exaggerated: the real 18 minutes move them only about 1°, invisible at this size)
            float sh = .12 * uDrift, cs = cos(sh), sn = sin(sh);
            vec3 Pa = vec3(cs * P.x - sn * P.z, P.y + .012 * uDrift, sn * P.x + cs * P.z), Pb = vec3(cs * P.x + sn * P.z, P.y - .012 * uDrift, -sn * P.x + cs * P.z);
            vec2 nz = (vec2(w, w2) - .5) * .035, sA = storm(Pa, e1, e2, nz), sB = storm(Pb, e1, e2, nz);
            float cO = max(smoothstep(.685, .735, fbm(vec3(Pa.x * 2.2, Pa.y * 52., Pa.z * 2.2) + w * .9 + 3.)), sA.y), cV = max(smoothstep(.685, .735, fbm(vec3(Pb.x * 2.2, Pb.y * 52., Pb.z * 2.2) + w * .9 + 3.)), sB.y);
            vec3 frames = vec3(frame(uSlot.x, tc, cO, lv, lit, P.y), frame(uSlot.y, tc, hi, lv, lit, P.y), frame(uSlot.z, tc, cV, lv, lit, P.y));
            float here = mix(1., .3, inSpot);                    // each frame sees the storm where it was at that moment
            frames.x *= mix(1., .3, sA.x) / here; frames.z *= mix(1., .3, sB.x) / here;
            f = clamp((frames - uSLo) * uSGain, 0., 1.);
          }
          col = mix(f, uInk * .4, hatch * (uFilter > 2.5 && uFilter < 3.5 ? 0. : .85));   // no shading in a heat map
        }
        gl_FragColor = vec4(col, 1.);
      }`
  });
}

// the atmosphere as two or three painted washes round the limb, with a couple of thin, broken pen lines following the edge
function airMaterial(p, shell) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.BackSide, blending: THREE.AdditiveBlending,
    uniforms: { uCol: { value: new THREE.Color(p.air) }, uWarm: { value: new THREE.Color(p.warm) }, uL: { value: new THREE.Vector3(0, 1, 0) }, uLimb: { value: Math.sqrt(1 - 1 / (shell * shell)) }, uCell: { value: 6 }, uGlare: { value: 0 }, uFilter: { value: 0 }, uAirK: { value: new THREE.Vector3(.55, .9, 1.8) } },
    vertexShader: `varying vec3 vN, vW, vO; void main() { vO = normalize(position); vN = mat3(modelMatrix) * normal; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform vec3 uCol, uWarm, uL, uAirK; uniform float uLimb, uGlare, uFilter; varying vec3 vN, vW, vO; ${NOISE}
      void main() {
        vec3 N = normalize(vN), V = normalize(cameraPosition - vW);
        float h = clamp(abs(dot(N, V)) / uLimb, 0., 1.);
        float sun = smoothstep(-.3, .45, dot(N, uL));
        float toSun = max(dot(-V, uL), 0.);                     // backlit: the air blazes where the Sun sits behind the limb
        float glow = uGlare * pow(h, 1.2) * (pow(toSun, 90.) * 1.6 + pow(toSun, 14.) * .55);
        float brush = fbm(vO * 7. + 2.);
        float e = h + (brush - .5) * .07;
        float wash = (smoothstep(.1, .2, e) * .11 + smoothstep(.42, .54, e) * .16 + smoothstep(.74, .86, e) * .26) * sun;
        float dh = min(abs(e - .3), abs(e - .63)) / max(fwidth(e), 1e-4);
        float pen = (1. - smoothstep(.3, 1.2, dh)) * smoothstep(.44, .54, fbm(vO * 13. + 9.)) * sun * .34;
        vec3 col = uCol * (wash + pen) + uWarm * pow(h, 5.) * sun * .07 + mix(uCol, uWarm, .55) * glow * .46;
        if (uFilter > .5) col *= uFilter < 1.5 ? vec3(.35) : uFilter < 2.5 ? vec3(.25) : uFilter < 3.5 ? vec3(0.) : uFilter < 4.5 ? vec3(1.6, 1.3, 2.1) : uFilter < 5.5 ? vec3(.8, 1., .95) : uAirK;
        gl_FragColor = vec4(col, 1.);
      }`
  });
}

// a moon in the same hand as the planet: painted rock, pen-drawn crater rims, one-direction hatching, violet shadow
function moonMaterial(d, p, seed) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uA: { value: new THREE.Color(d.c[0]) }, uB: { value: new THREE.Color(d.c[1]) }, uInk: { value: new THREE.Color(p.ink) },
      uNight: { value: new THREE.Color(p.night) }, uWarm: { value: new THREE.Color(p.warm) }, uRim: { value: new THREE.Color(p.rim) },
      uL: { value: new THREE.Vector3(0, 1, 0) }, uLo: { value: new THREE.Vector3(0, 1, 0) }, uDark: { value: 0 },
      uSeed: { value: seed * 7.31 + 3 }, uGain: { value: d.gain ?? (d.cap ? 0.54 : 0.5) }, uCap: { value: d.cap || 0 }, uGroove: { value: d.groove || 0 }, uCraters: { value: d.craters ?? 1 }, uHaze: { value: d.haze || 0 }, uStripes: { value: d.stripes || 0 }, uHerschel: { value: d.herschel || 0 }, uTwo: { value: d.two || 0 }, uPx: { value: 1 }, uFilter: { value: 0 }
    },
    vertexShader: `varying vec3 vP, vN, vW; void main() { vP = normalize(position); vN = mat3(modelMatrix) * normal; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform vec3 uA, uB, uInk, uNight, uWarm, uRim, uL, uLo; uniform float uDark, uSeed, uGain, uCap, uGroove, uCraters, uHaze, uStripes, uHerschel, uTwo, uPx, uFilter; varying vec3 vP, vN, vW; ${NOISE} ${HATCH}
      vec3 h33(vec3 p) { return fract(sin(vec3(dot(p, vec3(127.1, 311.7, 74.7)), dot(p, vec3(269.5, 183.3, 246.1)), dot(p, vec3(113.5, 271.9, 124.6)))) * 43758.5453); }
      // nearest crater: x = distance / radius, yzw = offset from its centre in radii
      vec4 crater(vec3 p) {
        vec3 i = floor(p), f = p - i; vec4 best = vec4(9.);
        for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
          vec3 g = vec3(float(x), float(y), float(z)), h = h33(i + g);
          if (fract(h.x * 7.3) > .62) continue;
          float r = .16 + .26 * fract(h.y * 5.1); vec3 o = (f - g - h) / r; float q = length(o);
          if (q < best.x) best = vec4(q, o);
        }
        return best;
      }
      void main() {
        vec3 N = normalize(vN), P = vP, V = normalize(cameraPosition - vW);
        float c = fbm(P * 3.2 + uSeed), c2 = fbm(P * 10. + uSeed + 4.);
        // gouache rock: two tones with soft, uneven edges and some pigment
        vec3 col = mix(uB, uA, smoothstep(.4, .6, c + (c2 - .5) * .2));
        col *= .91 + .18 * c2;
        // Triton: a pale frozen cap with dark wind streaks running off it
        if (uCap > 0.) {
          float capK = smoothstep(.2, .42, -P.y + (c - .5) * .42);
          float streak = smoothstep(.58, .64, fbm(vec3(P.x * 5., P.y * 26., P.z * 5.) + uSeed)) * smoothstep(.0, .3, -P.y) * (1. - capK);
          col = mix(col, uB * .62, streak * .65);
          col = mix(col, vec3(.78, .84, .86), capK);
        }
        // Miranda: big patches of parallel grooves, light and dark, as if the moon was stitched from leftovers
        if (uGroove > 0.) {
          float pz = smoothstep(.45, .5, fbm(P * 1.7 + uSeed + 2.));
          float g = sin(dot(P, normalize(vec3(.8, .5, .3))) * 44. + fbm(P * 3. + uSeed) * 9.);
          col = mix(col, col * mix(.5, 1.35, smoothstep(-.25, .25, g)), pz * uGroove * .9);
          col = mix(col, uInk, (1. - smoothstep(.0, .012, abs(fbm(P * 1.7 + uSeed + 2.) - .475))) * uGroove * .7);   // the cliffs round each patch
        }
        // Enceladus: four parallel blue-grey tiger stripes across the south pole
        if (uStripes > 0.) {
          float sx = P.x * 1.1 + P.z * .35 + (c - .5) * .08, south = smoothstep(-.55, -.8, P.y);
          float tig = 1. - smoothstep(.006, .02, abs(fract(sx * 4.2 + .5) - .5) / 4.2);
          col = mix(col, uB * vec3(.6, .75, .9), tig * south * step(abs(sx), .5) * uStripes);
        }
        // Iapetus: the leading side as dark as soot, the trailing side snow, a soft ragged border
        if (uTwo > 0.) col = mix(col, vec3(.16, .12, .09), smoothstep(-.12, .12, P.x + (c - .5) * .35) * uTwo);
        // Mimas: Herschel, a crater a third as wide as the moon, with a peak in the middle
        if (uHerschel > 0.) {
          vec3 hc = normalize(vec3(.75, .15, .64)); float hd = acos(clamp(dot(P, hc), -1., 1.)) / .36;
          vec3 ho = P - hc * dot(P, hc); float hs = dot(normalize(ho + 1e-5), uLo);
          float hin = 1. - smoothstep(.92, 1., hd);
          col = mix(col, col * vec3(.6, .57, .7), hin * smoothstep(-.2, .6, hs) * uHerschel);
          col = mix(col, col * 1.22, hin * smoothstep(.1, .8, -hs) * .7 * uHerschel);
          col = mix(col, col * 1.3, smoothstep(.16, .05, hd) * uHerschel);   // the central peak
          col = mix(col, uInk, (1. - smoothstep(.0, .05, abs(hd - 1.))) * .7 * uHerschel);
        }
        // craters at two sizes: a shaded bowl, a lit far wall, a broken pen rim
        float pen = fbm(P * 8. + uSeed + 9.), rimInk = 0.;
        for (int s = 0; s < 2; s++) {
          vec4 q = crater(P * (s == 0 ? 2.6 : 6.4) + uSeed);
          float inside = 1. - smoothstep(.9, 1., q.x), side = dot(q.yzw, uLo);
          col = mix(col, col * vec3(.62, .58, .72), inside * smoothstep(-.15, .65, side) * uCraters);
          col = mix(col, col * 1.2 + uWarm * .025, inside * smoothstep(.1, .8, -side) * uCraters * .7);
          float qw = min(fwidth(q.x), .35);
          rimInk = max(rimInk, (1. - smoothstep(qw * .5, qw * 1.5, abs(q.x - 1.))) * smoothstep(.42, .52, pen) * uCraters);
        }
        col = mix(col, uInk, rimInk * .62);
        if (uHaze > 0.) col = mix(col, mix(uA, uB, smoothstep(.3, .9, abs(P.y)) * .5) * (.95 + .1 * c), uHaze);   // Titan: a smooth orange haze, darker toward the poles
        col *= uGain;
        // light: the same warm-to-violet wash as the planet
        float d = dot(N, uL) + (c - .5) * .12, lit = smoothstep(-.06, .3, d);
        vec3 shade = mix(col * vec3(.1, .095, .24), uNight * .52, .62);
        col = mix(shade, col, lit);
        col += uWarm * pow(max(d, 0.), 3.) * .05;
        // hatching along the form, only where it turns from the Sun
        float k = clamp((.42 - d) / .74, 0., 1.);
        float stroke = smoothstep(.36, .46, fbm(vec3(P.x * 6., P.y * 18., P.z * 6.) + uSeed) + k * .62);
        float hatch = hatchLines((P.y * .75 + P.x * .4 + (c - .5) * .07) * 30., k, uPx) * stroke * smoothstep(.02, .14, k);
        float deep = smoothstep(.5, .95, k);
        if (deep > .001) hatch = max(hatch, smoothstep(.45, .55, fbm(vec3(P.x * 4., P.y * 16., P.z * 4.) + (P.x * .6) * 6. + uSeed + 8.)) * deep);
        col = mix(col, uInk * .4, hatch * .9);
        col = mix(col, uRim, pow(1. - max(dot(N, V), 0.), 6.) * smoothstep(0., .3, d) * .3);
        if (uHaze > 0.) col += vec3(.32, .42, .6) * pow(1. - max(dot(N, V), 0.), 5.) * smoothstep(-.4, .3, d) * .5 * uHaze;   // Titan's thin blue upper haze round the edge
        col = mix(col, shade, uDark * .92);                     // inside Neptune's shadow
        if (uFilter > .5 && uFilter < 4.5) {                    // in true colour the moons keep their own colours
          float g = dot(col, vec3(.3, .59, .11));
          if (uFilter < 2.5) col = vec3(g) * (uFilter > 1.5 ? 1. + 2.4 * uCap : 1.);   // Triton's nitrogen ice blazes in the infrared
          else if (uFilter < 3.5) col = mix(vec3(.02, 0., .05), vec3(.16, .03, .2), lit * .6);   // too cold to glow
          else col = vec3(g) * vec3(.9, .85, 1.1);
        }
        gl_FragColor = vec4(col, 1.);
      }`
  });
}
function moonLabel(text) {
  const c = document.createElement('canvas'); c.width = 384; c.height = 64;
  const g = c.getContext('2d'); g.strokeStyle = '#8fdcff'; g.fillStyle = '#bfeaff'; g.lineWidth = 3;
  g.beginPath(); g.arc(32, 32, 19, 0, Math.PI * 2); g.stroke();
  g.font = '300 25px "Helvetica Neue", "Avenir Next", Arial, sans-serif'; g.letterSpacing = '5px'; g.fillText(text, 66, 41);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
// each small moon gets its own body: its real three-axis proportions, its own lumps and its own impact dents.
// `big` carves one huge crater (Proteus's Pharos). The tilt is baked in, because object space must stay the system frame.
function moonShape(d, seed, planet) {
  let s = (seed * 2654435761) >>> 0;
  const R = () => { s = (s + 0x6D2B79F5) | 0; let x = Math.imul(s ^ (s >>> 15), 1 | s); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
  const dirR = () => { const z = R() * 2 - 1, a = R() * Math.PI * 2, q = Math.sqrt(1 - z * z); return new THREE.Vector3(q * Math.cos(a), z, q * Math.sin(a)); };
  let g = new THREE.IcosahedronGeometry(1, 30); g.deleteAttribute('normal'); g.deleteAttribute('uv'); g = mergeVertices(g, 1e-4);
  const waves = Array.from({ length: 7 }, (_, j) => ({ n: dirR(), f: 1.6 + j * 1.15 + R(), ph: R() * 6.28, a: 1 / (1 + j * .55) }));
  const dents = Array.from({ length: 7 + Math.floor(R() * 6) }, () => ({ c: dirR(), r: .16 + R() * .34, depth: .025 + R() * .07 }));
  if (d.big) dents.push({ c: dirR(), r: d.big, depth: .13 });
  const mean = Math.cbrt(d.axes[0] * d.axes[1] * d.axes[2]), ax = new THREE.Vector3(d.axes[0] / mean, d.axes[1] / mean, d.axes[2] / mean);
  // ridged moons keep their equator in the ring plane (the planet's tilt and yaw); the rest tumble at random
  const turnQ = d.ridge ? new THREE.Quaternion().setFromEuler(new THREE.Euler(0, planet.yaw || 0, planet.tilt, 'YZX')).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), R() * 6.28))
    : new THREE.Quaternion().setFromEuler(new THREE.Euler(R() * 6.28, R() * 6.28, R() * 6.28));
  const p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    let k = 1;
    for (const w of waves) k += d.rough * w.a * Math.sin(v.dot(w.n) * w.f + w.ph);
    if (d.ridge) k += d.ridge[0] * Math.max(0, 1 - Math.abs(v.y) / d.ridge[1]) ** 1.6;   // the saucer's rim: a sharp crest at the equator
    for (const c of dents) {
      const x = v.angleTo(c.c) / c.r;
      if (x < 1.3) k += c.depth * (.32 * Math.exp(-(((x - 1) / .16) ** 2)) - (1 - Math.min(1, x) ** 2));   // a bowl with a raised rim
    }
    v.multiplyScalar(k).multiply(ax).applyQuaternion(turnQ);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

// the rings: thin pen lines and pale washes in the planet's equator, brighter arcs on the outermost, the planet's shadow across them
function ringMaterial(p) {
  const n = p.rings.length, m = p.arcs?.length || 0;
  return new THREE.ShaderMaterial({
    // premultiplied: the rings add their light AND cover what's behind them (the disc showed straight through them before)
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    uniforms: {
      uC: { value: p.rings.map(r => r.km / p.km) }, uW: { value: p.rings.map(r => r.w / p.km) }, uA: { value: p.rings.map(r => r.a) },
      uPen: { value: p.rings.map(r => r.pen || 1) }, uO: { value: p.rings.map(r => r.o ?? -1) }, uRl: { value: p.ringlets || 0 }, uDust: { value: new THREE.Vector2(...(p.dust || [2.1, .12])) },
      uArc: { value: (p.arcs || []).map(([c, h]) => new THREE.Vector2(THREE.MathUtils.degToRad(c), THREE.MathUtils.degToRad(h))) },
      uLs: { value: new THREE.Vector3(0, 1, 0) }, uCol: { value: new THREE.Color(p.ringCol ?? 0xbfdcf2) }, uWarm: { value: new THREE.Color(p.warm) }, uFilter: { value: 0 }
    },
    vertexShader: `varying vec3 vP; varying float vD;
      void main() { vP = position; vec4 mv = modelViewMatrix * vec4(position, 1.); vD = length(mv.xyz); gl_Position = projectionMatrix * mv; gl_Position.z = min(gl_Position.z, gl_Position.w * .99999); }`,
    fragmentShader: `uniform float uC[${n}], uW[${n}], uA[${n}], uPen[${n}], uO[${n}], uRl; uniform vec2 uDust; ${m ? `uniform vec2 uArc[${m}];` : ''} uniform vec3 uLs, uCol, uWarm; uniform float uFilter; varying vec3 vP; varying float vD; ${NOISE}
      void main() {
        float r = length(vP.xz), th = atan(vP.z, vP.x); if (th < 0.) th += 6.28318531;
        float aa = max(fwidth(r), 1e-5), v = 0., arc = 0., occ = 0.;
        float dust = fbm(vec3(vP.x, 0., vP.z) * 22. + 3.), pen = fbm(vec3(cos(th) * 9., r * 3., sin(th) * 9.) + 4.);
        for (int i = 0; i < ${n}; i++) {
          float hw = max(uW[i] * .5, aa * .75 * uPen[i]);
          float cov = 1. - smoothstep(hw - aa * .6 - uW[i] * uDust.y, hw + aa * .6, abs(r - uC[i]));
          float rl = 1. + uRl * (n3(vec3(r * 260., 1., 2.)) * .8 + n3(vec3(r * 1300., 3., 4.)) * .4 - .6);   // Saturn: thousands of fine ringlets
          v += uA[i] * cov * rl * (uW[i] > .02 ? .2 + uDust.x * dust * dust : .62 + .8 * smoothstep(.3, .62, pen));   // wide rings are dust, narrow ones a broken pen line
          occ = max(occ, cov * (uO[i] >= 0. ? uO[i] : uW[i] > .02 ? .18 + .3 * dust : .85));   // how much each ring hides what's behind it (used in shadow)
        }
        ${m ? `float dr = abs(r - uC[${n - 1}]), ha = max(uW[${n - 1}] * .5, aa * 1.9), onRing = 1. - smoothstep(ha - aa * .6, ha + aa * .6, dr), halo = exp(-pow(dr / (aa * 6.), 2.));
        for (int i = 0; i < ${m}; i++) {
          float d = abs(atan(sin(th - uArc[i].x), cos(th - uArc[i].x)));
          arc = max(arc, 1. - smoothstep(uArc[i].y * .75, uArc[i].y * 1.2, d));
        }
        float knots = .72 + .6 * fbm(vec3(th * 60., 1., 2.));   // clumpy, not a clean stripe
        v += arc * knots * (onRing * 1.9 + halo * .34);
        arc *= onRing; occ = max(occ, arc * .9);` : ''}
        float along = dot(vP, uLs), off = length(vP - uLs * along);
        float lit = along < 0. ? smoothstep(.985, 1.025, off) : 1.;   // the planet's shadow falls across the rings
        float fade = smoothstep(14., 28., vD), sh = 1. - lit;
        vec3 col = mix(uCol, uWarm, .1 + arc * .35) * v * lit * fade;
        if (uFilter > .5) col *= uFilter < 1.5 ? 1.6 : uFilter < 2.5 ? 3. : uFilter < 3.5 ? 0. : uFilter < 4.5 ? .6 : 1.;   // the rings shine in the infrared, where the planet goes dark
        // in the planet's shadow the rings are still there, unlit: they cover the disc and stars behind and keep a faint line
        float a = occ * fade;
        col += (uCol * min(v, 1.) * .16 + vec3(.004, .006, .016)) * fade * sh;   // a dim line in space, a dark band across the disc
        gl_FragColor = vec4(col, a);
      }`
  });
}

// the comic flare: a hard ink-style starburst on the Sun, and a few ghost rings across the frame
function burstTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const g = c.getContext('2d'); g.translate(256, 256);
  const halo = g.createRadialGradient(0, 0, 0, 0, 0, 250);
  halo.addColorStop(0, 'rgba(255,255,255,1)'); halo.addColorStop(.09, 'rgba(235,250,255,.95)'); halo.addColorStop(.2, 'rgba(120,205,255,.14)'); halo.addColorStop(.62, 'rgba(50,130,255,0)');
  g.fillStyle = halo; g.fillRect(-256, -256, 512, 512);
  g.fillStyle = '#fff';
  const SPIKES = [250, 96, 170, 84, 236, 104, 150, 90];
  for (let n = 0; n < 16; n++) {
    const a = n / 16 * Math.PI * 2 + .12, L = SPIKES[n % 8], w = n % 4 === 0 ? .055 : .035;
    g.beginPath(); g.moveTo(Math.cos(a - w) * 22, Math.sin(a - w) * 22); g.lineTo(Math.cos(a) * L, Math.sin(a) * L); g.lineTo(Math.cos(a + w) * 22, Math.sin(a + w) * 22); g.closePath(); g.fill();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function spikeTexture() {                                   // Webb's eight-point diffraction spikes
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d'); g.translate(128, 128);
  const ray = (a, L, w) => { g.save(); g.rotate(a); const gr = g.createLinearGradient(0, 0, L, 0); gr.addColorStop(0, 'rgba(255,255,255,.95)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.beginPath(); g.moveTo(0, -w); g.lineTo(L, 0); g.lineTo(0, w); g.fill(); g.restore(); };
  for (let i = 0; i < 6; i++) ray(i * Math.PI / 3 + Math.PI / 2, 124, 2.6);
  ray(0, 70, 1.6); ray(Math.PI, 70, 1.6);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function ringTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d'); g.translate(128, 128);
  g.beginPath(); for (let n = 0; n < 6; n++) { const a = n / 6 * Math.PI * 2 + .26; g[n ? 'lineTo' : 'moveTo'](Math.cos(a) * 112, Math.sin(a) * 112); } g.closePath();
  g.fillStyle = 'rgba(95,190,255,.1)'; g.fill(); g.strokeStyle = 'rgba(190,235,255,.85)'; g.lineWidth = 3; g.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function makeVistas({ scene, camera, space, hud, renderer, ship }) {
  // Everything outside the ship hangs from `turn`. The ship's pose is stored in planet radii, with the planet at the
  // origin and the real sky fixed. The planet is drawn scaled about the camera so it always sits in front of the
  // stars at the same apparent size. With no vista `turn` is the identity and the frame is unchanged.
  const RENDER = 520, SHELL = 1.085, HIDDEN = 2.1;
  const turn = new THREE.Group(); scene.add(turn); turn.add(space.group);
  const group = new THREE.Group(); group.visible = false; turn.add(group);
  const body = new THREE.Mesh(new THREE.SphereGeometry(1, 128, 96), new THREE.MeshBasicMaterial());
  body.rotation.order = 'ZYX';                            // spin about the planet's own tilted axis
  const air = new THREE.Mesh(new THREE.SphereGeometry(SHELL, 96, 64), new THREE.MeshBasicMaterial());
  const poleG = new THREE.Group();                        // turns the planet's axis about y (planets with a `pole`); identity for Neptune
  poleG.add(body); air.renderOrder = 1; group.add(poleG, air);
  group.traverse(o => o.layers.set(1));
  const light = new THREE.DirectionalLight(0xffffff, 0); scene.add(light, light.target);   // planetshine into the cabin
  light.target.position.set(0, 1, -1);

  const spr = (map) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })); s.layers.set(1); s.renderOrder = 20; s.visible = false; scene.add(s); return s; };
  const burst = spr(burstTexture()), rt = ringTexture(), spike = spr(spikeTexture());
  const ghosts = [[1.45, 3.5], [1.85, 6.5], [2.4, 11]].map(([k, size]) => ({ k, size, s: spr(rt) }));

  const moonG = new THREE.Group(); moonG.visible = false; turn.add(moonG);
  const ringFly = makeRingFly({ turn });                  // ice and dust past the windows in the ring plane
  let moons = [], labels = true, flareD = 30, lens = 1, zoomDetail = 0, filter = 0, burstHide = false;   // lens: how much the camera is zoomed in on the planet
  const labelMaps = new Map(), labelFor = (s) => { if (!labelMaps.has(s)) labelMaps.set(s, moonLabel(s)); return labelMaps.get(s); };
  let ring = null;
  function buildRings(p) {
    if (ring) { poleG.remove(ring); ring.geometry.dispose(); ring.material.dispose(); ring = null; }
    if (!p.rings) return;
    const a = Math.min(...p.rings.map(r => r.km - r.w)) / p.km, b = (Math.max(...p.rings.map(r => r.km + (r.w > 1200 ? r.w / 2 : 0))) + 600) / p.km;
    const geo = new THREE.RingGeometry(a, b, 512, 6); geo.rotateX(-Math.PI / 2);
    ring = new THREE.Mesh(geo, ringMaterial(p));
    ring.rotation.z = p.tilt; ring.layers.set(1); ring.renderOrder = 2; ring.frustumCulled = false;
    const ls = ring.material.uniforms.uLs.value.copy(L0); if (p.yaw) ls.applyAxisAngle(YAX, -p.yaw); ls.applyAxisAngle(ZAX, -p.tilt);
    poleG.add(ring);
  }
  function buildMoons(p) {
    moons.forEach(m => { moonG.remove(m.mesh, m.tag); m.mesh.geometry.dispose(); m.mesh.material.dispose(); m.tag.material.dispose(); });
    moons = (p.moons || []).map((d, i) => {
      const a = d.a / p.km, th = THREE.MathUtils.degToRad(d.at);
      const at = new THREE.Vector3(Math.cos(th), 0, Math.sin(th)).multiplyScalar(a).applyAxisAngle(new THREE.Vector3(1, 0, 0), d.incl || 0).applyAxisAngle(ZAX, p.tilt);
      if (p.yaw) at.applyAxisAngle(YAX, p.yaw);
      const geo = d.round ? new THREE.SphereGeometry(1, 64, 44) : moonShape(d, i + 1, p);
      const mesh = new THREE.Mesh(geo, moonMaterial(d, p, i)); mesh.layers.set(1);
      if (d.ridge) { mesh.material.transparent = true; mesh.renderOrder = 3; }   // ring moons sit in the ring plane: drawn after the rings, which would hide them from far away
      mesh.material.uniforms.uPx.value = renderer.getPixelRatio();
      mesh.material.uniforms.uLo.value.copy(L0);          // object space is the fixed system frame
      const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: labelFor('MOON'), transparent: true, opacity: .85, blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: false }));
      tag.center.set(32 / 384, .5); tag.scale.set(.18, .03, 1); tag.layers.set(1); tag.renderOrder = 9;
      moonG.add(mesh, tag);
      const shadowed = at.dot(L0) < 0 && at.clone().addScaledVector(L0, -at.dot(L0)).length() < 1;   // inside the planet's shadow
      mesh.material.uniforms.uDark.value = shadowed ? 1 : 0;
      // art scale: from far away a moon never drops below a readable size; up close it is its true size
      return { at, cap: !!d.cap, r: d.r / p.km, min: 0.016 * Math.pow(d.r / 1353, 0.3), mesh, tag };
    });
  }
  function updateMoons(s) {
    for (const m of moons) {
      const shown = Math.max(m.r, m.min * m.at.distanceTo(pos));
      const rel = V.copy(m.at).sub(view), dist = rel.length(), D = THREE.MathUtils.clamp(dist * s, 40, 650);   // true angles, kept clear of the cabin and in front of the stars
      m.mesh.position.copy(rel).multiplyScalar(D / dist); m.mesh.scale.setScalar(shown / dist * D);
      m.mesh.material.uniforms.uL.value.copy(L);
      m.tag.visible = labels && dist > m.r * 5 && m.at.length() > pos.length() * 0.4;   // from far out, only the moons you can tell apart
      m.tag.position.copy(m.mesh.position).multiplyScalar(.985);
      if (m.cap) {                                        // Triton outshines the planet in the infrared, with Webb's spikes
        spike.visible = filter === 2;
        if (spike.visible) { m.mesh.updateWorldMatrix(true, false); spike.position.setFromMatrixPosition(m.mesh.matrixWorld).multiplyScalar(.97); spike.scale.setScalar(Math.max(m.mesh.scale.x * 9, D * .045)); spike.material.opacity = .85; }
      }
    }
  }
  let cur = null, curName = null, glare = 0, sunVis = 1;
  const pos = new THREE.Vector3(0, 0, 3), quat = new THREE.Quaternion(), inv = new THREE.Quaternion();
  const eye = new THREE.Vector3(), view = new THREE.Vector3();   // eye: how far a long lens pulls the viewpoint back from the ship
  const L0 = new THREE.Vector3(), L = new THREE.Vector3(), T = new THREE.Vector3(), C = new THREE.Vector3(), V = new THREE.Vector3();
  const st = { rot: 0, rotT: 0 };
  const m = new THREE.Matrix4(), ORIGIN = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), ZAX = new THREE.Vector3(0, 0, 1), YAX = UP;

  function applyPose() {
    if (!cur) return;
    view.copy(pos).add(eye);
    const d = view.length(), s = RENDER / d;
    inv.copy(quat).invert();
    turn.quaternion.copy(inv); turn.updateMatrixWorld();
    group.position.copy(view).multiplyScalar(-s);
    if (ring) ring.scale.setScalar(s);
    body.scale.set(s, s * (cur.flat || 1), s);
    const shell = 1 + Math.min((SHELL - 1) / (lens > 1 ? 3 : 1), (d - 1) * 0.7);   // the air stays below the ship in low orbit
    const as = s * shell / SHELL; air.scale.set(as, as * (cur.flat || 1), as);   // Saturn's air is squashed with it
    air.material.uniforms.uLimb.value = Math.sqrt(1 - 1 / (shell * shell));
    body.rotation.y = st.rot;
    if (ring) body.material.uniforms.uLb.value.copy(ring.material.uniforms.uLs.value).applyAxisAngle(YAX, -st.rot);   // the Sun in the body's frame (ring shadow)
    L.copy(L0).applyQuaternion(inv);
    T.copy(view).negate().normalize().applyQuaternion(inv);
    body.material.uniforms.uL.value.copy(L); air.material.uniforms.uL.value.copy(L);
    body.material.uniforms.uHatch.value = cur.hatch * THREE.MathUtils.clamp(0.96 / Math.max(0.1, d - 1), 1, 3.2) * lens;   // the pen stays the same size up close
    // how close the Sun is to the planet's edge: 1 right on the limb, 0 clear of it or fully hidden
    const edge = Math.acos(THREE.MathUtils.clamp(L.dot(T), -1, 1)) - Math.asin(Math.min(1, 1 / d));
    glare = edge > -0.014 ? Math.exp(-((edge / 0.085) ** 2)) : 0;
    sunVis = THREE.MathUtils.smoothstep(edge, -0.012, 0.012);   // 0 when the planet hides the Sun (the cabin's sunlight goes out)
    air.material.uniforms.uGlare.value = glare;
    body.material.uniforms.uDetail.value = Math.max(zoomDetail, lens > 1 ? 1 : 1 - THREE.MathUtils.smoothstep(d, 1.16, 2.1));
    const near = THREE.MathUtils.clamp(2.6 / d, 0, 1);
    const lit = THREE.MathUtils.clamp(0.5 + 0.5 * pos.clone().normalize().dot(L0), 0.05, 1);   // a day-side view throws more blue into the cabin
    light.intensity = 0.95 * near * lit;
    light.position.copy(T).multiplyScalar(10).add(light.target.position);
    flareD = THREE.MathUtils.clamp((d - 1) * s * 0.7, 12, 30);   // in front of the cloud tops, outside the cabin
    updateMoons(s);
    updateFlare();
  }
  function updateFlare() {
    camera.getWorldDirection(C);
    const front = THREE.MathUtils.smoothstep(L.dot(C), 0.25, 0.6), on = glare * front;
    burst.visible = on > 0.01 && !burstHide;
    if (burst.visible) { burst.position.copy(L).multiplyScalar(flareD); burst.scale.setScalar((16 + 34 * on) * flareD / 100); burst.material.opacity = Math.min(1, on * 1.5); }
    for (const g of ghosts) {
      g.s.visible = on > 0.04;
      if (!g.s.visible) continue;
      V.copy(L).lerp(C, g.k).normalize();                 // along the line from the Sun through the middle of the view
      g.s.position.copy(V).multiplyScalar(flareD); g.s.scale.setScalar(g.size * flareD / 100); g.s.material.opacity = on * 0.22;
    }
  }
  // the longitude that puts the storm between the ship and the Sun-lit side
  function stormFacing() {
    const v = pos.clone().normalize(), l = L0.clone();
    if (cur.yaw) { v.applyAxisAngle(YAX, -cur.yaw); l.applyAxisAngle(YAX, -cur.yaw); }
    v.applyAxisAngle(ZAX, -cur.tilt); l.applyAxisAngle(ZAX, -cur.tilt);
    v.addScaledVector(l, 0.16);                           // just on the lit side of the middle of the window
    return Math.atan2(v.x, v.z);
  }
  function show(name) {
    const p = name && PLANETS[name];
    if (!p) {
      if (!cur) return;
      cur = null; curName = null; glare = 0; lens = 1; zoomDetail = 0; eye.set(0, 0, 0); spike.visible = false; group.visible = false; moonG.visible = false; light.intensity = 0; burst.visible = false; ghosts.forEach(g => { g.s.visible = false; });
      turn.quaternion.identity(); turn.updateMatrixWorld(); space.setFilter(0);
      space.dust.visible = true;
      if (ship.group.userData.outerDish) ship.group.userData.outerDish.visible = true;
      hud.setVisible(true); hud.setGauges(true);
      return;
    }
    cur = p; curName = name;
    poleG.rotation.y = p.yaw || 0;
    L0.copy(space.sunDir).normalize();
    body.material = planetMaterial(p); air.material = airMaterial(p, SHELL);
    air.material.uniforms.uCell.value = 3.2 * renderer.getPixelRatio();
    body.material.uniforms.uPx.value = renderer.getPixelRatio();
    body.rotation.set(0, 0, p.tilt); body.updateMatrixWorld();
    air.rotation.set(0, p.flat ? p.yaw || 0 : 0, p.flat ? p.tilt : 0, 'YZX');   // a squashed planet: its air shell follows the axis
    body.material.uniforms.uSpot.value.set(...p.spot).normalize();
    light.color.set(p.light);
    space.dust.visible = false;                           // it streams along the old heading
    if (ship.group.userData.outerDish) ship.group.userData.outerDish.visible = false;   // a black blob against the planet
    applyStack();
    buildMoons(p); buildRings(p); labels = false;   // the AR layer (skyar.js) labels the moons now
    api.setFilter(0);
    group.visible = true; moonG.visible = true; hud.setVisible(false); hud.setGauges(false);
    place(1.96); storm(1, true);
  }
  function place(d) {                                     // on the arrival line, facing the planet
    pos.set(...cur.from).normalize().multiplyScalar(d);
    m.lookAt(pos, ORIGIN, UP); quat.setFromRotationMatrix(m);
    applyPose();
  }
  function storm(k, instant) {
    if (!cur) return;
    st.rotT = stormFacing() + (1 - k) * HIDDEN;
    st.rot = st.rotT;                                     // placed once; the planet itself never turns
    applyPose();
  }
  // a spot where the Sun sits just off the planet's edge, seen from `d` radii out
  function eclipsePos(d) {
    const a = Math.asin(1 / d) + 0.035, axis = new THREE.Vector3().crossVectors(L0, new THREE.Vector3(0.3, 1, 0.2)).normalize();
    return L0.clone().negate().applyAxisAngle(axis, a).multiplyScalar(d);
  }
  // the stack (filter 6): which filter each channel saw, the contrast stretch and the cloud drift between frames
  const STACK_LO = [.22, .2, .12, .08, .18, 0], STACK_GAIN = [.9, 1.25, 1.8, 2.4, 1.2, 1.1], STACK_AIR = [.55, .9, 1.4, 1.8, .9, .35];
  const stack = { slots: [0, 1, 3], stretch: true, drift: true };
  function applyStack() {
    const u = body.material.uniforms; if (!u?.uSlot) return;
    u.uSlot.value.set(...stack.slots); u.uDrift.value = stack.drift ? 1 : 0;
    u.uSLo.value.set(...stack.slots.map(k => stack.stretch ? STACK_LO[k] : 0));
    u.uSGain.value.set(...stack.slots.map(k => stack.stretch ? STACK_GAIN[k] : (k === 5 ? 1.1 : 1.15)));
    air.material.uniforms.uAirK?.value.set(...stack.slots.map(k => STACK_AIR[k]));
  }
  const api = {
    group, show, place, storm, applyPose, eclipsePos,
    get stack() { return stack; },
    setStack(o) { Object.assign(stack, o); if (o.slots) stack.slots = [...o.slots]; applyStack(); },
    pos, quat, sunDir: L0, sunNow: L,
    stormPoint() { const v = body.material.uniforms.uSpot.value.clone().applyEuler(body.rotation); return cur?.yaw ? v.applyAxisAngle(YAX, cur.yaw) : v; },   // on the surface, planet at the origin
    setZoomDetail(k) { zoomDetail = k; if (cur) applyPose(); },   // a long lens shows the finer cloud streaks
    get moonCount() { return moons.length; },
    moonWorld(i, out) { return moons[i].mesh.getWorldPosition(out); },
    moonAt(i) { return moons[i].at; },
    setEye(v) { eye.copy(v); if (cur) applyPose(); },
    setMoonName(i, name) { const mat = moons[i].tag.material; mat.map = labelFor(name); mat.needsUpdate = true; },
    moonHidden(i) {                                       // is Neptune between the ship and this moon?
      const rel = V.copy(moons[i].at).sub(pos), dist = rel.length(), b = pos.dot(rel) / dist, disc = b * b - (pos.lengthSq() - 1);
      if (disc < 0) return false;
      const t = -b - Math.sqrt(disc);
      return t > 0 && t < dist;
    },
    moonView(i) {                                         // true distance (km) and angular diameter (radians) from the ship
      const m = moons[i], dist = m.at.distanceTo(pos);
      return { km: dist * cur.km, angle: 2 * Math.asin(Math.min(1, Math.max(m.r, m.min * dist) / dist)) };
    },
    setFilter(f) {                                        // 0 enhanced (the game's art), 1 methane, 2 infrared, 3 thermal, 4 ultraviolet, 5 true colour, 6 the stack (Voyager style, player's filters)
      filter = f;
      const mats = [body.material, air.material, ...moons.map(m => m.mesh.material)]; if (ring) mats.push(ring.material);
      for (const m of mats) if (m.uniforms?.uFilter) m.uniforms.uFilter.value = f;
      space.setFilter(f);
      burstHide = f === 3;
      if (cur) applyPose();
    },
    get filter() { return filter; },
    setLens(v) { lens = v; if (cur) applyPose(); },
    setLabels(v) { labels = v; if (cur) applyPose(); },
    clearMoons(p) {                                       // keeps the ship outside every moon
      for (const m of moons) { V.copy(p).sub(m.at); const min = m.r * 2.2; if (V.length() < min) p.copy(m.at).addScaledVector(V.normalize(), min); }
    },
    get on() { return !!cur; },
    get name() { return curName; },                       // 'neptune', 'uranus' or null
    get km() { return cur?.km || 0; },                    // the planet's radius
    get label() { return cur?.label || 'NEPTUNE'; },
    get dist() { return pos.length(); },
    get glare() { return glare; },
    get inRing() { return ringFly.k; },                 // 0..1: how deep in the ring the ship is
    get sunDir() { return L; },                         // toward the Sun, in the cabin's frame
    get sunVis() { return sunVis; },
    get au() { return cur?.au || 30.07; },
    planetWorld() { return T.clone().multiplyScalar(RENDER); },
    update(dt) {
      if (cur) applyPose();
      ringFly.update(dt, { cur, pos, L, sunVis, pixelRatio: renderer.getPixelRatio() });
    }
  };
  return api;
}
