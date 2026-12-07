// Two looks for the same scene:
//   'comic' : toon bands, heavy ink lines, hatching (step 1)
//   'real'  : physically based materials, sun shadows, ambient occlusion, bloom,
//             film-like tone mapping, with lighter ink lines kept on top
//
// Technique (borrowed from Ponlai's method): materials stay physically plausible
// (roughness, metalness per kind of surface), and the style lives in the lighting and
// post-processing. Tune in this order: materials, lights, exposure, tone mapping, colour.
import * as THREE from 'three';

// What each kind of surface is like in the real look.
export const KINDS = {
  paint:   { roughness: 0.62, metalness: 0.05 },
  metal:   { roughness: 0.32, metalness: 0.85 },
  hull:    { roughness: 0.4, metalness: 0.75 },
  brass:   { roughness: 0.3, metalness: 1.0 },
  floor:   { roughness: 0.75, metalness: 0.25 },
  rubber:  { roughness: 0.85, metalness: 0.0 },
  fabric:  { roughness: 0.95, metalness: 0.0, sheen: 0.6 },
  plastic: { roughness: 0.38, metalness: 0.0, clearcoat: 0.3 },
  wood:    { roughness: 0.8, metalness: 0.0 },
  skin:    { roughness: 0.5, metalness: 0.0, sheen: 0.35 },
  chitin:  { roughness: 0.32, metalness: 0.05, clearcoat: 1.0, clearcoatRoughness: 0.15 },
  eye:     { roughness: 0.05, metalness: 0.0, clearcoat: 1.0, clearcoatRoughness: 0.0 }
};

// ---------- Comic book look ----------
// Flat colour, Jean Giraud style: each surface gets exactly three values from the light it
// receives: a cool coloured shadow (never black), a flat local colour, and a warm highlight.
// Band edges are crisp. Textures are faded so panels read as drawn lines, not noise.
// Coloured light (Hubert, the alarm) tints the bands, so moods still light the room.
export const COMICBOOK = {
  split: { value: 0.45 },          // irradiance where shadow turns to light
  hi: { value: 1.05 },             // where light turns to highlight
  soft: { value: 0.03 },           // band edge softness (characters: crisp comic shapes)
  wallSoft: { value: 0.34 },       // the ship: a wide gradient, so overlapping lights never draw hard patches on the walls
  shadow: { value: new THREE.Color(0.16, 0.2, 0.32) },
  mid: { value: new THREE.Color(0.54, 0.61, 0.72) },
  high: { value: new THREE.Color(0.88, 0.94, 1.0) },
  lift: { value: 0.05 },
  falloff: { value: 0.75 },        // 0 = flat comic bands, 1 = bands fade with the real light (dim corners)           // dark materials lifted toward a warm paper tone
  paper: { value: new THREE.Color(0.58, 0.67, 0.75) },
  mapK: { value: 0.35 },           // how much of the texture survives
  tintK: { value: 0.3 },          // how much the light's colour tints the bands
  // key light: the ceiling ring, as a direction only (no falloff), so light and shadow are
  // big clear shapes across the room. keyView is updated every frame (view space).
  keyView: { value: new THREE.Vector3() },
  keyWorld: { value: new THREE.Vector3(0, 3.3, 0) },
  // grey surfaces are repainted with a cold night palette: blue-black, steel, pale ice
  palDark: { value: new THREE.Color(0.05, 0.09, 0.13) },
  palMid: { value: new THREE.Color(0.28, 0.37, 0.45) },
  palLight: { value: new THREE.Color(0.70, 0.80, 0.85) },
  palK: { value: 0.85 },
  // comic hatching drawn by the material itself, so EVERY surface gets it (seats included):
  // single lines in the shadow band, cross-hatching in deep shadow, feathered at the light edge
  // These are linked to the Hatching panel by linkComicbookHatch() (main.js), so the same sliders
  // drive both looks: on/off, ship / character strength, spacing, single and cross thresholds.
  hatchOn: { value: 1 }, hatchSp: { value: 7.0 }, hatchMid: { value: 0.11 }, hatchDark: { value: 0.045 },
  maskShip: { value: 0.35 }, maskCrew: { value: 1.0 },
  ink: { value: new THREE.Color(0x070a12) },
  keyK: { value: 0.6 },            // 0 = bands follow the real light falloff, 1 = only the key direction
  floor: { value: 0.05 }           // how bright a surface with no light on it stays (0 = black)
};
// call once per frame, before rendering
export function updateComicbook(camera) { COMICBOOK.keyView.value.copy(COMICBOOK.keyWorld.value).applyMatrix4(camera.matrixWorldInverse); }
export function linkComicbookHatch(o) { Object.assign(COMICBOOK, o); }
function comicbookFrom(src, crew) {
  const m = new THREE.MeshLambertMaterial({
    color: src.color, map: src.map, side: src.side, emissive: src.emissive, emissiveMap: src.emissiveMap,
    transparent: src.transparent, opacity: src.opacity, depthWrite: src.depthWrite,
    polygonOffset: src.polygonOffset, polygonOffsetFactor: src.polygonOffsetFactor, polygonOffsetUnits: src.polygonOffsetUnits
  });
  m.onBeforeCompile = (sh) => {
    for (const k in COMICBOOK) sh.uniforms['mb_' + k] = COMICBOOK[k];
    sh.fragmentShader = sh.fragmentShader
      .replace('void main() {', `uniform float mb_falloff, mb_floor, mb_split, mb_hi, mb_soft, mb_lift, mb_mapK, mb_tintK, mb_keyK, mb_palK, mb_hatchOn, mb_hatchSp, mb_hatchMid, mb_hatchDark, mb_maskShip, mb_maskCrew;
uniform vec3 mb_ink;
uniform float mb_wallSoft;
uniform vec3 mb_palDark, mb_palMid, mb_palLight;
uniform vec3 mb_shadow, mb_mid, mb_high, mb_paper, mb_keyView, mb_keyWorld;
void main() {`)
      .replace('#include <map_fragment>', `#ifdef USE_MAP
  vec4 mbTex = texture2D(map, vMapUv);
#ifdef MB_CREW
  diffuseColor.rgb *= mbTex.rgb;                    // crew markings (Botch's spots) stay crisp
#else
  diffuseColor.rgb *= mix(vec3(1.0), mbTex.rgb, mb_mapK);
#endif
#endif
  {
    vec3 c = diffuseColor.rgb;
    float l = dot(c, vec3(0.333));
    float chroma = max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b));
    vec3 pal = l < 0.45 ? mix(mb_palDark, mb_palMid, smoothstep(0.08, 0.45, l)) : mix(mb_palMid, mb_palLight, smoothstep(0.45, 0.78, l));
#ifndef MB_CREW
    diffuseColor.rgb = mix(c, pal, mb_palK * (1.0 - smoothstep(0.06, 0.2, chroma)));   // the crew keep their own colours
#endif
#ifdef MB_CREW
    diffuseColor.rgb = mix(diffuseColor.rgb, mb_paper, mb_lift * 0.3 * (1.0 - dot(diffuseColor.rgb, vec3(0.333))));   // dark eyes and chitin stay dark
#else
    diffuseColor.rgb = mix(diffuseColor.rgb, mb_paper, mb_lift * (1.0 - dot(diffuseColor.rgb, vec3(0.333))));
#endif
  }`)
      .replace(/vec3 outgoingLight = [^;]+;/, `
  vec3 mbIrr = (reflectedLight.directDiffuse + reflectedLight.indirectDiffuse) / max(diffuseColor.rgb, vec3(0.03));
  float mbL = dot(mbIrr, vec3(0.299, 0.587, 0.114));
  vec3 mbTint = mix(vec3(1.0), clamp(mbIrr / max(mbL, 1e-3), 0.0, 3.0), mb_tintK);
  vec3 mbToKey = normalize(mb_keyView - (-vViewPosition));
  float mbKey = clamp(dot(normal, mbToKey), 0.0, 1.0);
  float mbShade = clamp(mbL / (mb_split * 2.0), 0.0, 1.0);                // real light, incl. cast shadows
  float mbLit = smoothstep(0.0, mb_split, mbL);                           // the key bands need real light too
  float mbD = mix(mbShade, (mbKey * (0.6 + 0.4 * mbShade) + 0.15) * mbLit, mb_keyK);
  #ifdef MB_CREW
    float mbEdge = mb_soft;
  #else
    float mbEdge = mb_wallSoft;
  #endif
  float mbA = smoothstep(0.5 - mbEdge, 0.5 + mbEdge, mbD);
  float mbB = smoothstep(mb_hi - mbEdge, mb_hi + mbEdge, mbL);
  vec3 mbC = mix(diffuseColor.rgb * mb_shadow, diffuseColor.rgb * mb_mid, mbA);
  mbC = mix(mbC, diffuseColor.rgb * mb_high, mbB);
  float mbDark = 1.0 - smoothstep(0.0, mb_split * 0.6, mbL);        // almost no light at all
  mbC *= mbTint * mix(1.0, mb_floor, mbDark);
  mbC *= mix(1.0, 0.35 + 0.65 * smoothstep(0.0, mb_split * 3.0, mbL), mb_falloff);   // dim away from the lights                       // lights off -> dark room (emissive still glows)
  // ---- pen hatching (screen space, like ink on a page; the pen wobbles a little) ----
  #ifdef MB_CREW
    float mbMask = mb_maskCrew;
  #else
    float mbMask = mb_maskShip;
  #endif
  float mbHK = mb_hatchOn * min(1.0, mbMask * 1.4) * 0.8; // panel: 0.35 (ship) -> 0.39, 1 (characters) -> 0.8
  if (mbHK > 0.0) {
    vec2 fc = gl_FragCoord.xy;
    float sp = mb_hatchSp;
    float wob = sin(fc.y * 0.11 + fc.x * 0.023) * 0.6 + sin(fc.x * 0.071) * 0.4;   // gentle wobble
    float w1 = 0.55 + 0.35 * sin(fc.x * 0.013 + fc.y * 0.009);                     // stroke width varies
    float d1 = abs(mod(fc.x + fc.y + wob, sp) - sp * 0.5);
    float d2 = abs(mod(fc.x - fc.y + wob * 0.7 + 2.0, sp * 1.1) - sp * 0.55);
    float line1 = 1.0 - smoothstep(w1, w1 + 0.9, d1);
    float line2 = 1.0 - smoothstep(w1 * 0.8, w1 * 0.8 + 0.9, d2);
    float tS = mb_hatchMid * 3.0, tD = mb_hatchDark * 3.0;          // panel thresholds -> light bands
    // strokes fade in with the darkness (no hard hatched slab across the whole shadow side)
    float shadow = (1.0 - smoothstep(tS - 0.12, tS + 0.02, mbD)) * (0.45 + 0.55 * (1.0 - smoothstep(0.0, tS, mbD)));        // the shadow band (feathers in at the edge)
    float deep = 1.0 - smoothstep(tD - 0.07, tD + 0.07, mbD);          // deep shadow: cross-hatch
    float ht = max(line1 * shadow, line2 * deep) * mbHK;
    mbC = mix(mbC, mb_ink * mbTint, clamp(ht, 0.0, 1.0));
  }
  vec3 outgoingLight = mbC + totalEmissiveRadiance;`);
  };
  if (crew) m.defines = { MB_CREW: '' };
  m.customProgramCacheKey = () => 'comicbook' + (crew ? '-crew' : '');
  m.userData.kind = src.userData.kind;
  return m;
}

export function makeLooks({ renderer, scene, meshes, ink, passes, lights, environment }) {
  const realCache = new Map(), cbCache = new Map();
  function cbFor(src, crew) {
    if (!src.isMeshToonMaterial) return src;
    const key = src.uuid + (crew ? 'c' : '');
    if (!cbCache.has(key)) cbCache.set(key, comicbookFrom(src, crew));
    return cbCache.get(key);
  }
  for (const m of meshes) m.userData.comicMat = m.material;

  function realFor(src) {
    if (!src.isMeshToonMaterial) return src;           // screens, lights: unchanged
    if (realCache.has(src)) return realCache.get(src);
    const k = KINDS[src.userData.kind] || KINDS.paint;
    const phys = k.sheen || k.clearcoat;
    const M = phys ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial;
    const m = new M({
      color: src.color, map: src.map, side: src.side, roughness: k.roughness, metalness: k.metalness,
      transparent: src.transparent, depthWrite: src.depthWrite,
      polygonOffset: src.polygonOffset, polygonOffsetFactor: src.polygonOffsetFactor, polygonOffsetUnits: src.polygonOffsetUnits
    });
    if (src.map && src.userData.bump) { m.bumpMap = src.map; m.bumpScale = src.userData.bump; }   // seams read as grooves
    if (phys) {
      if (k.sheen) { m.sheen = k.sheen; m.sheenRoughness = 0.6; m.sheenColor = src.color.clone().lerp(new THREE.Color(1, 1, 1), 0.4); }
      if (k.clearcoat) { m.clearcoat = k.clearcoat; m.clearcoatRoughness = k.clearcoatRoughness ?? 0.2; }
    }
    m.userData.kind = src.userData.kind;
    realCache.set(src, m);
    return m;
  }

  const inkPresets = {
    comic: { thickness: 1.6, depthK: 1.0, normalK: 1.0, hatch: 1, grain: 0.04, dynamicWeight: 1, hatchSpacing: 5, hatchMid: 0.11, hatchDark: 0.045 },
    real:  { thickness: 1.1, depthK: 1.0, normalK: 0.45, hatch: 0, grain: 0.02, hatchSpacing: 5, hatchMid: 0.11, hatchDark: 0.045 },
    comicbook: { thickness: 1.25, depthK: 1.0, normalK: 0.8, hatch: 1, screenHatch: 0, grain: 0.0, silhouette: 1.0, dynamicWeight: 1, hatchSpacing: 7, hatchMid: 0.11, hatchDark: 0.04 }
  };
  const lightPresets = {
    comic: { front: 3.8, cabin: 4, bounce: 0.08, hubert: 2, screens: 2.4, sunAt1AU: 2.5, exposure: 1.0, env: 0 },
    real:  { front: 1.75, cabin: 1.2, bounce: 0.008, hubert: 1.4, screens: 1.6, sunAt1AU: 8, exposure: 0.72, env: 0.015 },
    comicbook: { front: 5, cabin: 2.2, bounce: 0.015, hubert: 1.4, screens: 2.2, sunAt1AU: 2.5, exposure: 1.0, env: 0 }
  };

  const state = { mode: null };
  function set(mode) {
    state.mode = mode;
    const real = mode === 'real';
    for (const m of meshes) m.material = current(m);
    ink.uniforms.silhouette.value = 0; ink.uniforms.dynamicWeight.value = 0; ink.uniforms.screenHatch.value = 1;
    // every look starts from its own hatching defaults (the panel is shared, so values must not leak between looks)
    COMICBOOK.maskShip.value = 0.35; COMICBOOK.maskCrew.value = 1.0;
    Object.entries(inkPresets[mode]).forEach(([k, v]) => ink.uniforms[k].value = v);
    const L = lightPresets[mode];
    lights.apply(L);
    renderer.toneMapping = real ? THREE.AgXToneMapping : THREE.NoToneMapping;
    renderer.toneMappingExposure = L.exposure;
    scene.environment = real ? environment : null;
    scene.environmentIntensity = L.env;
    if (lights.alarm) lights.setAlarm(true);
    passes.ao.enabled = real;
    passes.bloom.enabled = real;
  }
  // Swap a mesh's material for a special render (the ink normal pass), then put back the current look's.
  const current = (m) => state.mode === 'real' ? realFor(m.userData.comicMat) : state.mode === 'comicbook' ? cbFor(m.userData.comicMat, m.userData.isCrew) : m.userData.comicMat;
  return { set, state, current, inkPresets, lightPresets };
}
