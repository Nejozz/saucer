import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import GUI from 'lil-gui';
import { makeLooks, updateComicbook, linkComicbookHatch, COMICBOOK } from './look.js';
import { makeLighting } from './lighting.js';
import { makeCinema } from './cinema.js';
import { InkShader, makeNormalMaterial } from './ink.js';
import { buildShip } from './ship.js';
import { buildSpace } from './space.js';
import { Walker } from './controls.js';
import { makeHover } from './hover.js';
import { makeHints } from './hints.js';
import { makeCrew } from './characters.js';
import { test } from './testmode.js';
import { makeAct1 } from './act1.js';
import { makeWindowHUD } from './hud.js';
import { makeVistas } from './planets.js';
import { StyleShader, STYLES, STYLE_INK, GradeShader } from './style.js';

// ---------- renderer ----------
const LOW = test.lowres;
const DPR = LOW ? 0.5 : Math.min(devicePixelRatio, 2);
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: test.paused });
renderer.setPixelRatio(DPR);
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = !test.off.has('shadows');
renderer.shadowMap.type = THREE.PCFShadowMap;   // soft by default since r182
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const SKY = new THREE.Color(0x000000);
scene.background = SKY;

const camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.05, 1500);
camera.layers.enable(1);              // layer 0 = ship (inked), layer 1 = space and glass (not inked)

// ---------- world ----------
const ship = buildShip();
const space = buildSpace();
const crew = makeCrew(ship, space.sun.position.clone().applyMatrix4(space.group.matrixWorld));
scene.add(ship.group, space.group, crew.group);
const hud = makeWindowHUD({ ship, space });          // AR markers and readouts on the windows
const vistas = makeVistas({ scene, camera, space, hud, renderer, ship });
if (test.vista) vistas.show(test.vista);
if (test.off.has('crew')) crew.group.visible = false;
if (test.off.has('space')) space.group.visible = false;

// ---------- lights ---------- (see lighting.js: every light has a visible source)
const lights = makeLighting(scene, ship, space);
const sunLight = lights.sun;

// ---------- ink pipeline ----------
// Pass A: render normals + depth of the ship into nTarget.
// Pass B: render the scene normally (RenderPass), then InkShader combines them.
const size = renderer.getDrawingBufferSize(new THREE.Vector2());
const nTarget = new THREE.WebGLRenderTarget(size.x, size.y, {
  depthTexture: new THREE.DepthTexture(size.x, size.y),
  minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter
});
const nMatHatch = makeNormalMaterial(1);          // characters: full hatching
const nMatShip = makeNormalMaterial(0.35);        // ship surfaces: lighter hatching
const nMatPlain = makeNormalMaterial(0);
const nMatGlow = makeNormalMaterial(InkShader.glowMask);   // thin light strips: the ink pass leaves them alone
const inkMeshes = [];
crew.group.traverse(o => o.userData.isCrew = true);
for (const g of [ship.group, crew.group]) g.traverse(o => {
  if (o.isMesh && o.layers.isEnabled(0)) {
    inkMeshes.push(o);
    o.receiveShadow = !o.userData.noShadow;
    // only things that throw a useful shadow: the crew, seats, console, food pod, crates, Hubert's eye
    o.castShadow = !!(o.userData.isCrew || o.userData.caster) && !o.userData.noHatch;
  }
});

function renderNormals() {
  for (const m of inkMeshes) { m.userData._mat = m.material; m.material = m.userData.glowLine ? nMatGlow : m.userData.noHatch ? nMatPlain : m.userData.isCrew ? nMatHatch : nMatShip; if (m.userData.noInk) { m.userData._vis = m.visible; m.visible = false; } }   // noInk: soft forms (a nose) get no outline
  camera.layers.disable(1);
  scene.background = null;
  renderer.setRenderTarget(nTarget);
  renderer.setClearColor(0x000000, 0);
  renderer.clear();
  renderer.render(scene, camera);
  renderer.setRenderTarget(null);
  scene.background = SKY;
  camera.layers.enable(1);
  for (const m of inkMeshes) { m.material = m.userData._mat; if (m.userData.noInk) m.visible = m.userData._vis; }
}

const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: 4 }));
composer.addPass(new RenderPass(scene, camera));
// Ambient occlusion: soft darkening where surfaces meet (realistic look only)
const ao = new GTAOPass(scene, camera, size.x, size.y);
ao.updateGtaoMaterial({ radius: 0.45, distanceExponent: 1.5, thickness: 1.0, scale: 1.0, samples: 16 });
ao.blendIntensity = 0.9;
// reuse the ink pass's depth + normals instead of rendering the scene again for AO
ao.setGBuffer(nTarget.depthTexture, nTarget.texture);
{ // AO must only see the ship (layer 0): the Sun's glow and nebulae are flat sprites, not surfaces
  const render = ao.render.bind(ao);
  ao.render = (...args) => { camera.layers.disable(1); render(...args); camera.layers.enable(1); };
}
composer.addPass(ao);
// Bloom: bright lights and screens glow a little
const bloom = new UnrealBloomPass(new THREE.Vector2(size.x, size.y), 0.32, 0.45, 0.82);
composer.addPass(bloom);
const ink = new ShaderPass(InkShader);
ink.uniforms.tNormal.value = nTarget.texture;
ink.uniforms.tDepth.value = nTarget.depthTexture;
ink.uniforms.near.value = camera.near;
ink.uniforms.far.value = camera.far;
composer.addPass(ink);
const pmrem = new THREE.PMREMGenerator(renderer);
const envMap = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
const looks = makeLooks({
  renderer, scene, meshes: inkMeshes, ink,
  passes: { ao, bloom },
  lights,
  environment: envMap
});
looks.set(['comic', 'comicbook'].includes(test.look) ? test.look : 'real');
if (test.off.has('ao')) ao.enabled = false;
if (test.off.has('lights')) { for (const l of [lights.cabin, lights.front, lights.cabinFill, lights.bounce, lights.screens]) l.intensity = 0; ship.hubert.setGlow(0); }
if (test.off.has('bloom')) bloom.enabled = false;
if (test.off.has('ink')) ink.enabled = false;
if (test.off.has('hatch')) ink.uniforms.hatch.value = 0;
if (test.off.has('lines')) { ink.uniforms.depthK.value = 0; ink.uniforms.normalK.value = 0; }
// depth of field for the photo camera: off until the player opens the aperture
const bokeh = new BokehPass(scene, camera, { focus: 500, aperture: 0, maxblur: 0.012 });
bokeh.enabled = false;
composer.addPass(bokeh);
composer.addPass(new OutputPass());
// art-direction pass (style.js): off by default; ?style=mignola|comicbook|verse|painted, K cycles
const stylePass = new ShaderPass(StyleShader);
stylePass.uniforms.tDepth.value = nTarget.depthTexture;
stylePass.uniforms.near.value = camera.near; stylePass.uniforms.far.value = camera.far;
composer.addPass(stylePass);
const grade = new ShaderPass(GradeShader);   // contrast / brightness / saturation, last
composer.addPass(grade);
const styleState = { name: new URLSearchParams(location.search).get('style') || 'off', inkBase: null };
function applyStyle() {
  let i = Math.max(0, STYLES.indexOf(styleState.name));
  if (i === 0 && looks.state.mode === 'comicbook') i = 2;     // the comic book look always uses its finish pass
  stylePass.uniforms.mode.value = i; stylePass.enabled = i > 0;
  const o = STYLE_INK[STYLES[i]];
  const u = ink.uniforms;
  if (!styleState.inkBase || !o) styleState.inkBase = { thickness: u.thickness.value, hatch: u.hatch.value };
  const b = styleState.inkBase;
  u.thickness.value = o ? o.thickness : b.thickness;
  u.hatch.value = o ? o.hatch : b.hatch;
}
applyStyle();

function resize() {
  renderer.setSize(innerWidth, innerHeight);
  composer.setSize(innerWidth, innerHeight);
  const s = renderer.getDrawingBufferSize(new THREE.Vector2());
  nTarget.setSize(s.x, s.y);
  ink.uniforms.resolution.value.copy(s);
  ink.uniforms.dpr.value = DPR;
  stylePass.uniforms.resolution.value.copy(s);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

// ---------- player ----------
const walker = new Walker(camera, renderer.domElement);
walker.console = { ck: ship.CK, ...ship.console };
walker.obstacles = ship.obstacles;
// clickable things in the ship (the fabricator's touch screen...): a click is a press + release without a drag
{
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(); let down = null;
  renderer.domElement.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY }; });
  renderer.domElement.addEventListener('pointerup', e => {
    if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) { down = null; return; }
    down = null;
    const r = renderer.domElement.getBoundingClientRect();
    ndc.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(ship.clickables, false)[0];
    if (hit && hit.distance < 4 && hit.object.userData.click) hit.object.userData.click(hit.uv);
  });
}
// hand cursor + ring + label over anything you can touch (devices give userData.hint(uv) -> label, or null when idle)
const hover = makeHover(renderer.domElement, camera);
// first-use hints (none in paused test frames, so those stay pixel-identical)
const hints = test.paused ? { show() {}, dismiss() {}, reset() {} } : makeHints(renderer.domElement);
document.addEventListener('click', e => {             // into the cabin from the menu: how to look and walk
  if (e.target.closest?.('[data-go="all"]')) setTimeout(() => hints.show('walk', [
    { keys: 'DRAG', label: 'look around', on: ['drag'] }, { keys: 'W A S D', label: 'walk', on: ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'] }]), 2500);
});
hover.add(ray => {
  const hit = ray.intersectObjects(ship.clickables, false)[0];
  const label = hit && hit.distance < 4 && hit.object.userData.hint?.(hit.uv);
  return label ? { label, point: hit.point } : null;
});   // walk round the console island
const VIEWS = {
  pilot: [new THREE.Vector3(0, 2.05, 1.7), new THREE.Vector3(0, 1.35, -3.4)],
  front: [new THREE.Vector3(0, 2.0, -2.45), new THREE.Vector3(0, 1.3, -0.7)],
  andre: [new THREE.Vector3(-0.3, 1.8, -2.3), new THREE.Vector3(-0.78, 1.42, -1.05)],
  botch: [new THREE.Vector3(0.35, 2.0, -2.35), new THREE.Vector3(0.85, 1.55, -1.05)],
  console: [new THREE.Vector3(-0.9, 1.75, -0.3), new THREE.Vector3(0.2, 0.9, -2.2)],
  back: [new THREE.Vector3(0, 1.62, 2.6), new THREE.Vector3(0, 1.2, -4)],
  fridge: [new THREE.Vector3(-1.6, 1.62, 0.2), new THREE.Vector3(-4.7, 1.2, 1.7)],
  board: [new THREE.Vector3(1.9, 1.7, 0.1), new THREE.Vector3(4.6, 1.85, 2.0)],
  yoke: [new THREE.Vector3(2.1, 1.45, -0.3), new THREE.Vector3(0.9, 0.95, -1.25)],
  fab: [new THREE.Vector3(0.7, 1.6, 1.3), new THREE.Vector3(2.6, 1.3, 3.75)]
};
// &cam=x,y,z,lookX,lookY,lookZ puts the camera anywhere (for close-up checks)
const camSpec = test.cam && test.cam.split(',').map(Number);
const startView = camSpec && camSpec.length === 6
  ? [new THREE.Vector3(...camSpec.slice(0, 3)), new THREE.Vector3(...camSpec.slice(3))]
  : (VIEWS[test.view] || VIEWS.back);
walker.goTo(...startView, 0.001);
walker.update(1);
addEventListener('keydown', e => {
  if (e.code === 'KeyC') walker.goTo(...VIEWS.pilot);
  if (e.code === 'KeyG' && test.dev) gui._hidden ? gui.show() : gui.hide();
  if (e.code === 'KeyP' && cinema) cinema.play();
  if (e.code === 'KeyK' && test.dev) { styleState.name = STYLES[(STYLES.indexOf(styleState.name) + 1) % STYLES.length]; styleState.inkBase = null; setMode(looks.state.mode); toast('Style: ' + styleState.name); }
  if (e.code === 'KeyL' && test.dev) { const L = ['comicbook', 'comic', 'real']; setMode(L[(L.indexOf(looks.state.mode) + 1) % L.length]); toast('Look: ' + looks.state.mode); }
});

// ---------- tuning panel (lil-gui) ----------
// Drag these to feel what each part of the ink look does.
// Players never get the panel on the page: it is built off-page (the saved looks load through its folders)
// and only placed in developer mode, so nothing flashes on screen while the game loads.
const devUI = test.dev && !test.paused;
const gui = new GUI({ title: 'Ink + look (G)', autoPlace: devUI });
const u = ink.uniforms;
gui.add(looks.state, 'mode', ['real', 'comic', 'comicbook']).name('look (L)').onChange(v => setMode(v));
const fr = gui.addFolder('Realistic look');
fr.add(renderer, 'toneMappingExposure', 0.3, 3, 0.05).name('exposure');
fr.add(ao, 'blendIntensity', 0, 1.5, 0.05).name('ambient occlusion');
fr.add(bloom, 'strength', 0, 1.5, 0.02).name('bloom');
fr.add(sunLight.shadow, 'radius', 0, 12, 0.5).name('shadow softness');
fr.close();
const fi = gui.addFolder('Ink lines');
fi.add(u.thickness, 'value', 0.5, 3, 0.05).name('line width');
fi.add(u.depthK, 'value', 0, 3, 0.05).name('silhouette lines');
fi.add(u.normalK, 'value', 0, 3, 0.05).name('crease lines');
fi.addColor({ c: '#' + u.inkColor.value.getHexString() }, 'c').name('ink colour').onChange(v => u.inkColor.value.set(v));
// the comic book materials read the very same uniforms, so this panel drives both looks
linkComicbookHatch({ hatchOn: u.hatch, hatchSp: u.hatchSpacing, hatchMid: u.hatchMid, hatchDark: u.hatchDark, maskShip: nMatShip.uniforms.uMask, maskCrew: nMatHatch.uniforms.uMask });
const fh = gui.addFolder('Hatching');
fh.add(u.hatch, 'value', 0, 1, 1).name('on / off');
fh.add(nMatShip.uniforms.uMask, 'value', 0, 1, 0.05).name('ship surfaces');
fh.add(nMatHatch.uniforms.uMask, 'value', 0, 1, 0.05).name('characters');
fh.add(u.hatchSpacing, 'value', 3, 12, 0.5).name('line spacing');
fh.add(u.hatchMid, 'value', 0, 0.4, 0.005).name('single hatch below');
fh.add(u.hatchDark, 'value', 0, 0.2, 0.005).name('cross hatch below');
fh.add(u.grain, 'value', 0, 0.15, 0.005).name('paper grain');
const fl = gui.addFolder('Lights');
// finer ranges and steps: small moves make small changes (names changed so old, brighter saves don't load)
fl.add(lights.cabin, 'intensity', 0, 40, 0.1).name('ceiling light').onChange(v => lights.cabinFill.intensity = v * lights.fillK);
fl.add(lights.front, 'intensity', 0, 40, 0.1).name('front light (pilots)');
fl.add(lights.bounce, 'intensity', 0, 1, 0.005).name('wall bounce');
fl.add(lights.levels, 'hubert', 0, 12, 0.05).name('Hubert glow').onChange(v => ship.hubert.setGlow(v));
fl.add(lights.screens, 'intensity', 0, 10, 0.05).name('screen glow');
fl.add(lights.levels, 'sunAt1AU', 0, 20, 0.1).name('Sun strength at 1 AU').onChange(() => lights.setSunDistance(lights.sunAU));
fl.add(lights.levels, 'eye', 0, 2000, 10).name('Sun at planets (eye adapts)');
fl.add(lights.planetSky, 'intensity', 0, 3, 0.05).name('planet sky (0 in space)');
fl.add(scene, 'environmentIntensity', 0, 2, 0.05).name('ambient reflections (real look)');
fl.add(COMICBOOK.floor, 'value', 0, 0.6, 0.01).name('unlit darkness (comic book)');
const fg = gui.addFolder('Colour grade');
fg.add(grade.uniforms.contrast, 'value', 0.5, 2, 0.01).name('contrast');
// room light: scales every cabin light together; screens, LEDs and stars glow by themselves, so they stay bright
const room = { light: 1 };
fg.add(room, 'light', 0, 1.5, 0.01).name('room light (keeps screens)').onChange(v => {
  const p = lights.preset; if (!p) return;
  lights.cabin.intensity = p.cabin * v; lights.front.intensity = (p.front ?? p.cabin) * v; lights.cabinFill.intensity = p.cabin * lights.fillK * v;
  lights.bounce.intensity = p.bounce * v; lights.screens.intensity = p.screens * v;
  lights.levels.hubert = p.hubert * v; ship.hubert.setGlow(lights.levels.hubert);
  gui.controllersRecursive().forEach(c => c.updateDisplay());
});
fg.add(grade.uniforms.midtones, 'value', 0.6, 2.2, 0.01).name('darken midtones');
fg.add(grade.uniforms.saturation, 'value', 0, 2, 0.01).name('saturation');
fg.add(grade.uniforms.cool, 'value', 0, 1, 0.01).name('cool shadows');
fg.add(grade.uniforms.vignette, 'value', 0, 1, 0.01).name('dark corners');
const GRADE_KEYS = ['contrast', 'midtones', 'saturation', 'cool', 'vignette'];
const GRADE_BASE = Object.fromEntries(GRADE_KEYS.map(k => [k, grade.uniforms[k].value]));
const setGrade = (v) => GRADE_KEYS.forEach(k => { grade.uniforms[k].value = v?.[k] ?? GRADE_BASE[k]; });
const fsp = gui.addFolder('Space');
fsp.add(lights, 'sunAU', 0.3, 200, 0.1).name('distance from Sun (AU)').onChange(v => lights.setSunDistance(v)).listen();
const places = {
  'Act 1: one light-day (173 AU)': () => lights.setSunDistance(173),
  'Neptune (30 AU)': () => lights.setSunDistance(30),
  'Saturn (9.5 AU)': () => lights.setSunDistance(9.5),
  'Earth (1 AU)': () => lights.setSunDistance(1)
};
for (const k in places) fsp.add(places, k);
fsp.add(space.state, 'speed', 0, 80, 1).name('ship speed');
// ---------- saving the look ----------
// "Save as default" writes assets/look-defaults.json (through tools/serve.py), so every browser
// opens with it. "Save this look" stays in this browser. The newest save of a look wins.
const LOOK_FOLDERS = [fr, fi, fh, fl];
const STORE_KEY = 'saucer.look.v2';
let projectLook = test.paused ? null :   // test frames ignore saved looks, so the same URL stays the same frame
  await fetch('./assets/look-defaults.json', { cache: 'no-store' }).then(r => r.ok ? r.json() : null).catch(() => null);
// The comic book look was called "moebius" until 2026-12-07: older saves are renamed as they load.
const renameOld = (o) => o && JSON.parse(JSON.stringify(o).replace(/"moebius"/g, '"comicbook"').replace(/\(Moebius\)/g, '(comic book)'));
projectLook = renameOld(projectLook);
const savedAt = (s) => s?.[4]?.at || 0;
const newestLook = (...list) => list.filter(Boolean).reduce((a, b) => (!a || savedAt(b) >= savedAt(a) ? b : a), null);
function defaultMode(all) {
  const local = all._defaultMode, shared = projectLook?.mode;
  if (!shared) return local;
  return local && savedAt(all._defaults?.[local]) > savedAt(projectLook.looks?.[shared]) ? local : shared;
}
async function writeProjectLook(msg) {
  try {
    const r = await fetch('./__look', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(msg) });
    if (!r.ok) return false;
    projectLook = await r.json();
    return true;
  } catch { return false; }
}
// Saved where it lasts: the artifact's own database when the page runs on claude.ai
// (document settings/look, which Claude can also read to bake the values in as defaults),
// and this browser's localStorage as a fallback when the page runs on its own.
let cloudDoc = null, cloudData = null;
const store = {
  get() {
    if (cloudData) return renameOld(cloudData);
    try { return renameOld(JSON.parse(localStorage.getItem(STORE_KEY))) || {}; } catch { return {}; }
  },
  async set(v) {
    let ok = false;
    try { localStorage.setItem(STORE_KEY, JSON.stringify(v)); ok = true; } catch {}
    if (cloudDoc) {
      try { await cloudDoc.set(v); cloudData = v; ok = true; }
      catch (e) { console.warn('Saving to the artifact database failed:', e && e.code); }
    }
    return ok;
  }
};
async function initCloud() {
  try {
    if (!window.claude || typeof window.claude.use !== 'function') return;
    const db = await window.claude.use('db');
    if (!db) return;
    cloudDoc = db.doc('settings/look');
    const snap = await Promise.race([cloudDoc.get(), new Promise(r => setTimeout(() => r(null), 10000))]);
    if (snap && snap.exists) {
      cloudData = JSON.parse(JSON.stringify(snap.data()));
      if (!test.paused) setMode(test.look || defaultMode(cloudData) || cloudData._mode || 'comicbook');
    }
  } catch (e) { console.warn('Artifact database not available:', e && e.code); }
}
function refreshGui() { gui.controllersRecursive().forEach(c => c.updateDisplay()); }
// A snapshot is [realistic, ink, hatching, lights, { art, grade }]. Saves from before the dark art
// direction have no `art` mark: their ink and hatching still load, their brighter lights don't.
const snapshot = () => [...LOOK_FOLDERS.map(f => f.save()),
  { art: 1, at: Date.now(), grade: Object.fromEntries(GRADE_KEYS.map(k => [k, grade.uniforms[k].value])) }];
function applySaved(mode) {
  const all = store.get(), s = newestLook(all._defaults?.[mode], all[mode], projectLook?.looks?.[mode]);
  setGrade(s?.[4]?.grade);
  if (s) LOOK_FOLDERS.forEach((f, i) => { if (s[i] && (i !== 3 || s[4]?.art)) try { f.load(s[i]); } catch {} });
}
function setMode(mode) { styleState.inkBase = null; room.light = 1; looks.set(mode); if (!test.paused) applySaved(mode); applyStyle(); refreshGui(); }
function toast(msg) {
  const el = document.createElement('div');
  el.textContent = msg;
  el.style.cssText = 'position:fixed;top:16px;left:50%;transform:translateX(-50%);background:#120d18;color:#ffd36b;font:600 14px ui-monospace,monospace;padding:8px 14px;border:2px solid #ffd36b;border-radius:4px;z-index:9999';
  document.body.appendChild(el); setTimeout(() => el.remove(), 1800);
}
const saveActs = {
  'Save this look': async () => {
    const all = store.get();
    all[looks.state.mode] = snapshot();
    all._mode = looks.state.mode;
    const ok = await store.set(all);
    toast(ok ? `Saved the ${looks.state.mode} look` + (cloudDoc ? '' : ' (this browser only)') : 'Could not save here: use Copy settings');
  },
  // the default: what the game opens with, and what "Reset to defaults" comes back to
  'Save as default': async () => {
    const all = store.get(), mode = looks.state.mode, snap = snapshot();
    all[mode] = snap; all._defaults = { ...all._defaults, [mode]: snap };
    all._mode = mode; all._defaultMode = mode;
    const ok = await store.set(all);
    const shared = cloudDoc ? false : await writeProjectLook({ mode, snapshot: snap });
    toast(shared ? `Default look: ${mode} (saved to the project)` : cloudDoc && ok ? `Default look: ${mode} (saved online)`
      : ok ? 'Browser only: run python3 tools/serve.py to save to the project' : 'Could not save here: use Copy settings');
  },
  'Reset to defaults': async () => {
    const all = store.get(), mode = looks.state.mode; delete all[mode]; await store.set(all);
    setMode(mode); toast(all._defaults?.[mode] || projectLook?.looks?.[mode] ? 'Back to your default' : 'Back to the defaults');
  },
  'Clear my default': async () => {
    const all = store.get(), mode = looks.state.mode;
    delete all[mode]; if (all._defaults) delete all._defaults[mode];
    if (all._defaultMode === mode) delete all._defaultMode;
    await store.set(all);
    const hadShared = !!projectLook?.looks?.[mode];
    if (hadShared && !cloudDoc && !(await writeProjectLook({ clear: mode }))) {
      setMode(mode); return toast('Could not change the project default: run python3 tools/serve.py');
    }
    if (hadShared && cloudDoc) delete projectLook.looks[mode];
    setMode(mode); toast('Back to the built-in look');
  },
  'Copy settings': () => {
    const text = JSON.stringify(store.get());
    (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject())
      .then(() => toast('Copied: paste it to Claude to make it the default'))
      .catch(() => { console.log(text); toast('Could not copy: settings are in the console'); });
  }
};
const fs = gui.addFolder('Save');
for (const k in saveActs) fs.add(saveActs, k);
const fcin = gui.addFolder('Cinematics (Theatre.js)');
const cinActs = {
  'Play (P)': () => cinema && cinema.play(),
  'Stop': () => cinema && cinema.stop(),
  'Open timeline editor': () => { const u = new URL(location.href); u.searchParams.set('studio', ''); location.href = u.toString(); },
  'Save timeline': async () => toast(cinema ? await cinema.save() : 'Timeline not loaded yet')
};
for (const k in cinActs) fcin.add(cinActs, k);
const fc = gui.addFolder('Characters');
const acts = {
  'André talks': () => crew.andre.say(3),
  'André shocked': () => { crew.andre.shocked(2.5); ship.hubert.setMood('alarm'); setTimeout(() => ship.hubert.setMood('neutral'), 2500); },
  'André annoyed': () => crew.andre.annoyed(3),
  'Botch talks': () => crew.botch.say(3),
  'Botch excited': () => { crew.botch.excited(3); crew.botch.say(2); },
  'Botch smooth jazz': () => { const on = !crew.botch.state.hum; crew.botch.jazz(on); ship.hubert.setMood(on ? 'delighted' : 'neutral'); },
  'Both: back to normal': () => { crew.andre.neutral(); crew.botch.neutral(); ship.hubert.setMood('neutral'); }
};
for (const k in acts) fc.add(acts, k);
fc.add(ship.hubert, 'mood', ship.hubert.moods).name('Hubert mood').onChange(v => ship.hubert.setMood(v));
const fv = gui.addFolder('Camera');
const camActs = {};
for (const k of Object.keys(VIEWS)) camActs[k] = () => walker.goTo(...VIEWS[k]);
for (const k of Object.keys(VIEWS)) fv.add(camActs, k).name('go to: ' + k);
fv.add(camera, 'fov', 40, 100, 1).name('field of view').onChange(() => camera.updateProjectionMatrix());
gui.close();
// players get the look saved as default; the style tools stay with the developer
// the developer key line; players learn the controls from the control hints (hints.js)
if (devUI) {
  const hint = document.createElement('div'); hint.id = 'hint';
  hint.innerHTML = 'DEV · <b>L</b> look · <b>K</b> style · <b>P</b> cinematic · <b>G</b> settings';
  document.body.appendChild(hint);
}
if (!test.paused) {
  const saved = store.get();
  const startMode = test.look || defaultMode(saved) || saved._mode || 'comicbook';
  setMode(startMode);
  initCloud();
}

// ---------- loop ----------
// In test mode (?paused&t=…) the simulation is stepped from 0 to t at a fixed rate on load,
// then frozen: the same URL gives the same frame every time.
const timer = new THREE.Timer();                  // Clock is deprecated since r183
timer.connect(document);                          // pauses cleanly when the tab is hidden
let t = 0;
function step(dt) {
  t += dt;
  // Hubert's eye follows whoever is talking, otherwise it keeps an eye on you
  ship.hubert.target.copy(crew.speaker ? crew.speaker.eyeHeight() : camera.position);
  ship.door.target = camera.position.distanceTo(ship.door.pos) < 2.2 ? 1 : 0;   // the back door opens as you walk up
  ship.update(t);
  hud.update(t);
  lights.update(t);
  space.update(t, dt);
  vistas.update(dt);
  lights.planetSun(vistas.on ? vistas.sunDir : null, vistas.au, vistas.sunVis);
  crew.update(t, dt);
  act1.update(dt);
}
// Whole-frame renderer counts (all passes), published for the QA canvas inspector.
renderer.info.autoReset = false;
window.__THREE_GAME_DIAGNOSTICS__ = { renderer: null };
function draw() {
  renderer.info.reset();
  camera.updateMatrixWorld(); updateComicbook(camera);
  renderNormals(); composer.render();
  const i = renderer.info;
  window.__THREE_GAME_DIAGNOSTICS__.renderer = {
    calls: i.render.calls, triangles: i.render.triangles,
    geometries: i.memory.geometries, textures: i.memory.textures
  };
}
// Theatre.js cinematics (loads in the background; the game runs without it)
let cinema = null;
const cinemaReady = makeCinema({ camera, ship, space, test })
  .then(c => { cinema = c; SAUCER.cinema = c; })
  .catch(e => console.warn('Cinematics unavailable:', e));
// Act 1: dialogue, free-look clicks, the HOP, the countdown and the barrel roll (act1.js)
const act1 = makeAct1({ scene, camera, renderer, ship, crew, space, lights, walker, VIEWS, test, hud, vistas, hover, hints, post: { grade, bokeh } });
const SAUCER = (window.SAUCER = { THREE, scene, camera, walker, VIEWS, ship, crew, ink, test, act1, vistas, hints, ready: false });
// &act=andre-talk,botch-jazz,... triggers expressions at the start (for checking them in paused frames)
const ACTS = {
  'andre-blink': () => { crew.andre.state.holdClosed = true; }, 'andre-talk': () => crew.andre.say(99), 'andre-shocked': () => crew.andre.shocked(99), 'andre-annoyed': () => crew.andre.annoyed(99),
  'botch-talk': () => crew.botch.say(99), 'botch-excited': () => crew.botch.excited(99), 'botch-jazz': () => crew.botch.jazz(true),
  'hubert-alarm': () => ship.hubert.setMood('alarm'), 'hubert-delighted': () => ship.hubert.setMood('delighted'), 'hubert-disapproval': () => ship.hubert.setMood('disapproval')
};
(test.act || '').split(',').filter(Boolean).forEach(a => ACTS[a] && ACTS[a]());
if (test.paused) {
  const FIX = 1 / 60;
  while (t + FIX <= test.t + 1e-9) { walker.update(FIX); step(FIX); }
  walker.update(1);
  let frames = 0;
  await Promise.race([cinemaReady, new Promise(r => setTimeout(r, 8000))]);
  if (cinema) { cinema.apply(); lights.update(t); }
  act1.applyCamera();
  renderer.setAnimationLoop(() => {       // a couple of frames so textures upload, then stop
    draw();
    if (++frames === 3) {
      renderer.setAnimationLoop(null);
      SAUCER.ready = true;
      document.documentElement.dataset.ready = '1';
    }
  });
} else {
  renderer.setAnimationLoop((now) => {
    timer.update(now);
    // never negative: the first frame's timestamp can predate the timer, and a negative dt makes every damp() explode
    const dt = THREE.MathUtils.clamp(timer.getDelta(), 0, 0.05);
    walker.update(dt);
    if (cinema) cinema.apply();
    step(act1.paused ? 0 : dt);
    act1.applyCamera();
    hover.update();
    draw();
    act1.afterDraw();                     // a photo has to be read straight after the frame is drawn
  });
}


