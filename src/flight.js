// Flying the Hubcap round a planet: free flight, a locked orbit and a photo mode.
// Botch is the engineer and the pilot: the ship only answers once he takes the yoke (click him or the yoke, or T).
// The ship's pose lives in vistas (position in planet radii); this file only reads input and moves it.
import * as THREE from 'three';
import { makeScanner } from './scanner.js';
import { makeAlbum } from './album.js';
import { makeSkyAR } from './skyar.js';

// shader index -> name. ENHANCED is the game's own art (like NASA's contrast-boosted composites); TRUE COLOUR is what an eye would see
const FILTERS = ['ENHANCED COLOUR', 'METHANE 890 NM', 'INFRARED', 'THERMAL', 'ULTRAVIOLET', 'TRUE COLOUR', 'BLEND'];   // BLEND: three filters as R, G, B, Voyager style
const FILTER_ORDER = [0, 5, 1, 2, 3, 4, 6];          // the strip and keys 1-7: the colour views first, BLEND last and set apart

// The bottom toolbar: [id, label, key, tooltip]; '|' is a divider. Keys are only shortcuts, shown small in the corner.
const TOOLS = [
  ['yoke', 'YOKE', 'T', 'Botch takes the yoke / lets go'], ['orbit', 'ORBIT', 'O', 'Circle the planet / fly free'], ['map', 'MAP', 'J', "Botch's system map: jump to another planet"], '|',
  ['camera', 'CAMERA', 'F', "André's camera"], ['scan', 'SCAN', 'U', 'Scan what the ship faces'], '|',
  ['out', 'OUTSIDE', 'V', 'Outside view / cockpit'], ['ar', 'AR', 'I', 'Labels on the glass']
];
const svg = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const ICON = {
  yoke: svg('<path d="M4 8v3a8 5 0 0 0 16 0V8"/><path d="M4 8h3M17 8h3M12 16v5M9 21h6"/>'),
  orbit: svg('<ellipse cx="12" cy="12" rx="10" ry="4.5" transform="rotate(-20 12 12)"/><circle cx="12" cy="12" r="3.5"/><circle cx="20.5" cy="9" r="1.2" fill="currentColor"/>'),
  map: svg('<circle cx="12" cy="12" r="2.2" fill="currentColor"/><circle cx="12" cy="12" r="5.5"/><circle cx="12" cy="12" r="9.5"/><circle cx="17.4" cy="10.4" r="1.4" fill="currentColor"/><circle cx="5" cy="17" r="1.6" fill="currentColor"/>'),
  camera: svg('<rect x="3" y="7" width="18" height="12" rx="2.5"/><path d="M8.5 7l1.5-2.5h4L15.5 7"/><circle cx="12" cy="13" r="3.5"/>'),
  scan: svg('<path d="M4 9V5h4M16 5h4v4M20 15v4h-4M8 19H4v-4"/><path d="M7 12h10"/>'),
  out: svg('<ellipse cx="12" cy="14" rx="10" ry="3.5"/><path d="M7 12.5a5 4.5 0 0 1 10 0"/><path d="M5 19l-1.5 2M19 19l1.5 2"/>'),
  ar: svg('<path d="M3 8V4h4M17 4h4v4M21 16v4h-4M7 20H3v-4"/><circle cx="12" cy="12" r="2.5"/><path d="M12 6v2M12 16v2M6 12h2M16 12h2"/>')
};

// Old on-screen key lists, kept as the source for the help page (roadmap step 4); no longer drawn.
const LEGEND = {
  fly: 'W / S thrust · SHIFT boost · A / D turn · ↑ ↓ pitch · Q / E roll · Y face planet · U scan · O orbit · F camera + filters · I AR · T let go',
  orbit: 'W A S D circle the planet · SHIFT faster · Z / X or wheel distance · arrows aim · Y face planet · U scan · Q / E tilt · O free flight · F camera + filters · I AR · T let go',
  photo: 'SPACE shoot · 1-7 filter · wheel or Z / X lens · TAB lock on a moon · W A S D move · O orbit · Q / E tilt · H cockpit · F back',
  still: 'SPACE shoot · 1-7 filter · wheel or Z / X lens · TAB lock on a moon · H cockpit · F back',
  outside: 'CHASE CAMERA · wheel distance · U scan · F camera + filters · V cockpit · I AR · T take the yoke'
};

// what each first-use hint says (hints.js); `on` = what counts as having used it
const ARROWS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
const HINTS = {
  fly: [{ keys: 'W / S', label: 'thrust', on: ['KeyW', 'KeyS'] }, { keys: 'DRAG', label: 'steer', on: ['drag', 'KeyA', 'KeyD', ...ARROWS] }, { keys: 'SHIFT', label: 'boost', on: ['ShiftLeft', 'ShiftRight'] }],
  orbit: [{ keys: 'W A S D', label: 'circle the planet', on: ['KeyW', 'KeyA', 'KeyS', 'KeyD'] }, { keys: 'WHEEL', label: 'closer / farther', on: ['wheel', 'KeyZ', 'KeyX'] }],
  camera: [{ keys: 'SPACE', label: 'shoot', on: ['Space'] }, { keys: 'WHEEL', label: 'lens', on: ['wheel', 'KeyZ', 'KeyX'] }, { keys: '1 – 7', label: 'filters', on: ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7'] }],
  outside: [{ keys: 'WHEEL', label: 'camera distance', on: ['wheel'] }]
};

export function makeFlight({ vistas, walker, camera, ship, crew, renderer, audio, test, post, space, hints = { show() {}, dismiss() {} } }) {
  const S = {
    aimP: 0, aimY: 0, faceK: 0, faceT: 0, turnTo: false, on: false, outside: false, outDist: 3.5, hK: 0, ease: 0, pilot: false, mode: 'fly', speed: 0, photo: false, cabin: false, fov: null, touched: false,
    az: 0, el: 0, dist: 3, roll: 0, assist: null, shots: [], pending: false,
    mm: 16.5, mmT: 16.5, track: -1, trackLast: -1, trackK: 0,
    eye: new THREE.Vector3(), focusD: 1, compL: 1
  };
  const MIN = 1.04, MAX = 32;                     // planet radii: Hubert's floor, about 1,000 km above Neptune's clouds
  const scan = makeScanner({ vistas, camera, audio });
  const album = makeAlbum(ship.screens.album, scan);   // André's light table on the desk
  scan.onSeen = () => album.refresh();
  const ar = makeSkyAR({ vistas, camera, space, scene: crew.group.parent, scan, ship });   // brackets on the glass + edge arrows (I)
  let arT = 0;
  const tile = ship.screens.scanTile;                 // the SCANNER tile on André's touch strip: tap it to scan, like U
  tile.mesh.userData.click = (uv) => { if (uv.x > 2 / 3 && S.on && !S.photo) scan.toggle(); };
  tile.mesh.userData.hint = (uv) => uv.x > 2 / 3 && S.on && !S.photo ? 'SCAN' : null;
  let tileText = '';
  const keys = new Set();
  const FLY = new Set(['ShiftLeft', 'ShiftRight', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'KeyZ', 'KeyX', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
  const typing = (e) => ['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target?.tagName);
  addEventListener('keydown', e => {
    if (!S.on || typing(e)) return;
    const lensKey = S.photo && (e.code === 'KeyZ' || e.code === 'KeyX');
    if (lensKey) keys.add(e.code);
    else if (S.pilot && FLY.has(e.code)) { keys.add(e.code); S.touched = true; S.assist = null; if (e.code.startsWith('Arrow')) e.preventDefault(); }
    if (e.code === 'Tab' && S.photo) e.preventDefault();
    if (e.repeat) return;
    if (e.code === 'Tab' && S.photo) nextMoon();
    if (S.photo && /^Digit[1-7]$/.test(e.code)) setFilter(FILTER_ORDER[+e.code.slice(5) - 1]);
    if (e.code === 'KeyU' && !S.photo) scan.toggle();
    if (e.code === 'KeyV') setOutside(!S.outside);
    if (e.code === 'KeyI' && !S.photo) { ar.toggle(); audio.click(); modes(); }
    if (e.code === 'KeyT' && !S.photo) choose(S.pilot ? 'off' : 'fly');
    if (S.pilot && e.code === 'KeyY') facePlanet();
    if (e.code === 'KeyO' && (S.pilot || S.photo)) toggleOrbit();
    if (e.code === 'KeyF') setPhoto(!S.photo);
    if (e.code === 'KeyJ' && !S.photo) api.onMap?.();
    if (e.code === 'KeyH' && S.photo && !S.outside) { S.cabin = !S.cabin; syncCabin(); }
  });
  addEventListener('keyup', e => keys.delete(e.code));
  addEventListener('blur', () => keys.clear());
  renderer.domElement.addEventListener('wheel', e => {
    if (!S.on) return;
    e.preventDefault();
    if (S.photo) setFocal(S.mmT * Math.exp(-e.deltaY * 0.0016));
    else if (S.outside) S.outDist = THREE.MathUtils.clamp(S.outDist * Math.exp(e.deltaY * 0.001), 2, 9);
    else if (S.pilot && S.mode === 'orbit') { S.dist = THREE.MathUtils.clamp(MIN + (S.dist - MIN) * Math.exp(e.deltaY * 0.0006), MIN, 24); if (e.deltaY < 0 && S.dist < MIN + 0.006) api.onFloor?.(); }
  }, { passive: false });

  // ---------- overlay ----------
  const st = document.createElement('style');
  st.textContent = `
  .fl { position: fixed; inset: 0; pointer-events: none; z-index: 6; display: none; font-family: ui-monospace, Menlo, monospace; color: #cfe6ff; }
  .fl-read { position: absolute; left: 25px; top: 18px; font-size: 12px; letter-spacing: .08em; color: #ffd36b; text-shadow: 0 1px 3px #000; }
  .fl-frame { position: absolute; inset: 5vmin; display: none; }
  .fl-frame i { position: absolute; width: 34px; height: 34px; border: 2px solid #fff; }
  .fl-frame i:nth-child(1) { left: 0; top: 0; border-right: 0; border-bottom: 0; } .fl-frame i:nth-child(2) { right: 0; top: 0; border-left: 0; border-bottom: 0; }
  .fl-frame i:nth-child(3) { left: 0; bottom: 0; border-right: 0; border-top: 0; } .fl-frame i:nth-child(4) { right: 0; bottom: 0; border-left: 0; border-top: 0; }
  .fl-flash { position: absolute; inset: 0; background: #fff; opacity: 0; transition: opacity .28s; }
  .fl-card { position: absolute; right: 16px; bottom: 16px; width: min(210px, calc(100vw - 32px)); box-sizing: border-box; display: none; padding: 7px 7px 8px; background: #f4ecd6; color: #15121c; border: 3px solid #15121c;
    box-shadow: 4px 5px 0 rgba(0,0,0,.5); transform: rotate(1.5deg); pointer-events: auto; font-size: 11px; }
  .fl-card .x { position: absolute; top: -12px; right: -12px; width: 24px; height: 24px; padding: 0; border-radius: 50%; border: 2px solid #15121c; background: #f4ecd6; color: #15121c; font: 700 15px/1 system-ui, sans-serif; cursor: pointer; box-shadow: 2px 2px 0 rgba(0,0,0,.5); }
  .fl-card .x:hover { background: #ffd36b; }
  .fl-card img { cursor: zoom-in; display: block; width: 100%; aspect-ratio: 16 / 10; object-fit: cover; background: #000; }
  .fl-card div { display: flex; justify-content: space-between; align-items: center; margin-top: 6px; }
  .fl-card a { color: #17388f; font-weight: 700; }
  html.photo-on .act-bubble, html.photo-on .act-counters, html.photo-on .act-bar, html.photo-on .act-spot, html.photo-on .lil-gui { display: none !important; }
  .fl-filters { position: absolute; left: 50%; bottom: 16px; transform: translateX(-50%); display: none; gap: 4px; padding: 5px; max-width: calc(100vw - 32px); box-sizing: border-box; flex-wrap: wrap; justify-content: center;
    background: rgba(6,9,16,.86); border: 1px solid #5fb7ff44; border-radius: 6px; pointer-events: auto; }
  html.photo-on .fl-filters { display: flex; }
  .fl-filters button { font: 700 11px ui-monospace, Menlo, monospace; letter-spacing: .06em; padding: 7px 10px; cursor: pointer; color: #cfe6ff; background: transparent; border: 1px solid transparent; border-radius: 4px; }
  .fl-filters button:hover { border-color: #5fb7ff55; } .fl-filters button.on { color: #15121c; background: #ffd36b; }
  .fl-filters button span { opacity: .55; margin-right: 6px; }
  .fl-filters i { width: 1px; align-self: stretch; margin: 3px 4px; background: #5fb7ff44; }
  .fl-filters button[data-f="6"] { border-color: #ffd36b66; color: #ffd36b; } .fl-filters button[data-f="6"].on { color: #15121c; }
  .fl-stack { position: absolute; left: 50%; bottom: 62px; transform: translateX(-50%); width: max-content; display: none; align-items: center; gap: 6px; padding: 6px 8px; max-width: calc(100vw - 32px); box-sizing: border-box; flex-wrap: wrap; justify-content: center;
    background: rgba(6,9,16,.86); border: 1px solid #5fb7ff44; border-radius: 6px; pointer-events: auto; font-size: 10px; letter-spacing: .12em; }
  html.photo-on .fl.stack-on .fl-stack { display: flex; }
  .fl-stack b { color: #8fdcff; font-weight: 400; margin-right: 2px; }
  .fl-stack button { font: 700 11px ui-monospace, Menlo, monospace; letter-spacing: .04em; padding: 6px 8px; cursor: pointer; color: #cfe6ff; background: transparent; border: 1px solid #5fb7ff55; border-radius: 4px; }
  .fl-stack button:hover { border-color: #8fdcff; } .fl-stack button.on { color: #15121c; background: #ffd36b; border-color: #ffd36b; }
  .fl-stack label { display: flex; align-items: center; gap: 5px; color: var(--ch); font-weight: 700; }
  .fl-stack select { font: 700 11px ui-monospace, Menlo, monospace; letter-spacing: .04em; padding: 5px 6px; cursor: pointer; color: #cfe6ff; background: #0d1420; border: 1px solid #5fb7ff55; border-left: 4px solid var(--ch); border-radius: 4px; }
  .fl-stack [hidden] { display: none !important; } .fl-name { display: flex; gap: 4px; }
  .fl-name input { font: 700 11px ui-monospace, Menlo, monospace; letter-spacing: .04em; width: 13ch; padding: 5px 6px; color: #ffd36b; background: #0d1420; border: 1px solid #ffd36b; border-radius: 4px; outline: none; text-transform: uppercase; }
  .fl-stack select:hover, .fl-stack select:focus { border-color: #8fdcff; border-left-color: var(--ch); outline: none; } .fl-stack i { width: 1px; align-self: stretch; margin: 2px 4px; background: #5fb7ff33; }
  .fl-cam { position: absolute; right: 16px; top: 92px; width: min(232px, calc(100vw - 32px)); box-sizing: border-box; display: none; padding: 9px 11px 10px; background: rgba(6,9,16,.86); border: 1px solid #5fb7ff44; border-radius: 6px; pointer-events: auto; font-size: 11px; }
  html.photo-on .fl-cam { display: block; }
  .fl-cam header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px; color: #ffd36b; letter-spacing: .12em; font-weight: 700; }
  .fl-cam header button { font: 700 10px ui-monospace, Menlo, monospace; letter-spacing: .06em; padding: 3px 5px; white-space: nowrap; color: #cfe6ff; background: transparent; border: 1px solid #5fb7ff55; border-radius: 3px; cursor: pointer; }
  .fl-cam label { display: grid; grid-template-columns: 74px 1fr 40px; align-items: center; gap: 6px; margin: 5px 0 0; letter-spacing: .06em; }
  .fl-cam input { width: 100%; accent-color: #ffd36b; } .fl-cam output { text-align: right; color: #ffd36b; }
  .fl-lens { display: flex; gap: 3px; margin: 6px 0 4px; padding-bottom: 7px; border-bottom: 1px solid #5fb7ff33; }
  .fl-lens button { flex: 1 1 0; min-width: 0; font: 700 10px ui-monospace, Menlo, monospace; padding: 4px 0; color: #cfe6ff; background: transparent; border: 1px solid #5fb7ff55; border-radius: 3px; cursor: pointer; }
  .fl-lens button:hover { border-color: #8fdcff; } .fl-lens button.on { color: #15121c; background: #ffd36b; border-color: #ffd36b; }
  html.photo-on .fl-frame { display: block; } html.photo-on .fl-modes { display: none !important; }
  .fl-modes { position: absolute; left: 50%; bottom: 66px; transform: translateX(-50%); width: max-content; display: none; gap: 3px; padding: 4px; max-width: calc(100vw - 32px); box-sizing: border-box; flex-wrap: wrap; justify-content: center;
    background: rgba(6,9,16,.86); border: 1px solid #5fb7ff44; border-radius: 10px; pointer-events: auto; }
  .fl-modes button { position: relative; display: flex; flex-direction: column; align-items: center; gap: 3px; width: 66px; padding: 7px 0 6px; cursor: pointer; color: #cfe6ff; background: transparent;
    border: 1px solid transparent; border-radius: 7px; font: 700 9px ui-monospace, Menlo, monospace; letter-spacing: .1em; }
  .fl-modes button svg { width: 24px; height: 24px; fill: none; stroke: currentColor; stroke-width: 1.6; stroke-linecap: round; stroke-linejoin: round; }
  .fl-modes button:hover { border-color: #5fb7ff55; } .fl-modes button.on { color: #15121c; background: #ffd36b; } .fl-modes button[hidden] { display: none; }
  .fl-modes button:disabled { opacity: .3; cursor: default; border-color: transparent; }
  .fl-modes kbd { position: absolute; top: 3px; right: 5px; font: 700 8px ui-monospace, Menlo, monospace; opacity: .5; }
  .fl-modes i { width: 1px; margin: 6px 3px; background: #5fb7ff33; }
  .fl-modes [data-m="yoke"]:not(.on) { color: #ffd36b; }
  .fl-cam header span { display: flex; gap: 4px; } .fl-cam header button.on { color: #15121c; background: #ffd36b; }
  .fl-exit { position: absolute; left: 16px; bottom: 16px; display: none; align-items: center; gap: 8px; padding: 9px 14px; cursor: pointer; pointer-events: auto;
    font: 700 12px ui-monospace, Menlo, monospace; letter-spacing: .1em; color: #15121c; background: #ffd36b; border: 0; border-radius: 8px; box-shadow: 0 2px 12px rgba(0,0,0,.5); }
  .fl-exit:hover { background: #ffe39a; } .fl-exit kbd { font: inherit; font-size: 9px; padding: 1px 5px; border: 1px solid #15121c66; border-radius: 3px; opacity: .7; }
  html.photo-on .fl-exit { display: flex; }`;
  document.head.appendChild(st);
  const root = document.createElement('div'); root.className = 'fl';
  root.innerHTML = `<div class="fl-frame"><i></i><i></i><i></i><i></i></div><div class="fl-flash"></div><div class="fl-read"></div>
    <button class="fl-exit" title="Put the camera down (F)">← EXIT CAMERA <kbd>F</kbd></button>
    <div class="fl-cam" role="group" aria-label="Camera settings"><header>CAMERA<span><button data-reset>RESET</button><button data-orbit title="Circle the planet (O)">ORBIT</button><button data-close title="Put the camera down (F)">× CLOSE</button></span></header>
      <label>FOCAL MM<input type="range" data-lens min="0" max="1" step="0.001" aria-label="Focal length"><output></output></label>
      <div class="fl-lens" role="group" aria-label="Lenses">${[24, 50, 135, 400, 1200, 4000].map(m => `<button data-mm="${m}" title="${m} mm lens">${m}</button>`).join('')}</div>
      <label>EXPOSURE<input type="range" data-k="ev" min="-2" max="5" step="0.1"><output></output></label>
      <label>CONTRAST<input type="range" data-k="contrast" min="0.5" max="2" step="0.01"><output></output></label>
      <label>COLOUR<input type="range" data-k="sat" min="0" max="2" step="0.01"><output></output></label>
      <label>FOCUS<input type="range" data-k="focus" min="0" max="1" step="0.001"><output></output></label>
      <label>APERTURE<input type="range" data-k="ap" min="0" max="1" step="0.01"><output></output></label></div>
    <div class="fl-stack" role="group" aria-label="Blend: one filter per colour channel"><b>BLEND</b>
      ${['R', 'G', 'B'].map((c, k) => `<label style="--ch:${['#ff5a4a', '#5fe07a', '#6c8cff'][k]}">${c}<select data-c="${k}" aria-label="${['Red', 'Green', 'Blue'][k]} channel filter">${['ORANGE', 'GREEN', 'BLUE', 'VIOLET', 'CLEAR', 'METHANE'].map((n, j) => `<option value="${j}">${n}</option>`).join('')}</select></label>`).join('')}<i></i>
      <button data-t="stretch" title="Contrast-stretch each frame, like the 1989 composites">STRETCH</button><button data-t="drift" title="18 minutes between frames: the clouds move, so they fringe">DRIFT</button><i></i>
      <label style="--ch:#ffd36b">PRESET<select data-p aria-label="Blend preset"></select></label><button data-t="del" title="Delete this preset" aria-label="Delete this preset" hidden>×</button><button data-t="save" title="Save this blend as a preset">SAVE</button>
      <span class="fl-name" hidden><input maxlength="18" placeholder="NAME" aria-label="Preset name"><button data-t="ok">OK</button></span></div>
    <div class="fl-filters" role="toolbar" aria-label="Camera filters">${FILTER_ORDER.map((i, n) => `${i === 6 ? '<i></i>' : ''}<button data-f="${i}"><span>${n + 1}</span>${FILTERS[i]}</button>`).join('')}</div>
    <div class="fl-modes" role="toolbar" aria-label="Ship">${TOOLS.map(t => t === '|' ? '<i></i>' : `<button data-m="${t[0]}" title="${t[3]}">${ICON[t[0]]}<b>${t[1]}</b><kbd>${t[2]}</kbd></button>`).join('')}</div>
    <div class="fl-card"><button class="x" aria-label="Close" title="Close">×</button><img alt="Your latest photo"><div><span class="fl-rate"></span><a download>SAVE</a></div></div>`;
  document.body.appendChild(root);
  const $ = s => root.querySelector(s);
  function legend() {                                // no key list on screen: the toolbar shows what can be done, its corners the shortcuts
    $('.fl-read').style.display = S.pilot || S.photo || S.outside ? 'block' : 'none';
    modes();
  }
  function modes() {                                  // the toolbar: always there in flight (not in the camera), outside view included
    const bar = $('.fl-modes'); bar.style.display = S.on ? 'flex' : 'none';
    const on = { yoke: S.pilot, orbit: S.pilot && S.mode === 'orbit', camera: S.photo, scan: scan.isOpen, out: S.outside, ar: ar.on };
    bar.querySelectorAll('button').forEach(b => {
      const m = b.dataset.m;
      b.classList.toggle('on', !!on[m]);
      if (m === 'yoke') b.querySelector('b').textContent = S.pilot ? 'LET GO' : 'YOKE';
      if (m === 'orbit') b.disabled = !S.pilot;
    });
    $('.fl-cam [data-orbit]').classList.toggle('on', S.pilot && S.mode === 'orbit');
    scanLit = scan.isOpen;
  }
  let scanLit = false;
  const walking = () => { walker.noWalk = S.on && (S.pilot || S.photo || S.outside); walker.dragHook = S.on && (S.pilot || S.outside) ? steer : null; };
  function choose(m) {
    if (m === 'camera') { setPhoto(true); return; }   // setPhoto clicks itself
    audio.click();
    if (m === 'out') { setOutside(!S.outside); return; }
    if (m === 'map') { api.onMap?.(); return; }
    if (m === 'ar') { ar.toggle(); modes(); return; }
    if (m === 'scan') { scan.toggle(); modes(); return; }
    if (m === 'orbit') { if (S.pilot) toggleOrbit(); return; }
    if (m === 'yoke') m = S.pilot ? 'off' : 'fly';
    if (m === 'take') m = 'fly';
    if (m === 'off') { S.pilot = false; S.speed = 0; keys.clear(); ship.joystick.override = null; setOutside(false); walking(); legend(); hints.dismiss('fly'); hints.dismiss('orbit'); return; }
    const first = !S.pilot;
    S.pilot = true; S.assist = null; walking();
    setMode(m);
    hints.show(m, HINTS[m]);
    if (first) { if (m === 'fly' && S.outside) S.turnTo = 'horizon'; api.onPilot?.(); }   // the view stays as it was (Nejat, 2026-12-06): OUTSIDE / V for the chase camera
    legend();
  }
  function toggleOrbit() {                            // also from the camera (Nejat, 2026-12-09): Botch flies the orbit while André shoots
    if (!S.pilot) choose('fly');
    setMode(S.mode === 'fly' ? 'orbit' : 'fly');
    if (!S.photo) hints.show(S.mode, HINTS[S.mode]);
    legend(); modes();
  }
  $('.fl-cam [data-orbit]').addEventListener('click', e => { e.currentTarget.blur(); audio.click(); toggleOrbit(); });
  root.querySelectorAll('.fl-modes button').forEach(b => b.addEventListener('click', () => { b.blur(); choose(b.dataset.m); }));
  $('.fl-cam [data-close]').addEventListener('click', e => { e.currentTarget.blur(); setPhoto(false); });
  $('.fl-exit').addEventListener('click', e => { e.currentTarget.blur(); setPhoto(false); });
  const canTake = () => S.on && !S.pilot && !S.photo && !S.outside;
  ship.joystick.hit.userData.click = () => { if (canTake()) choose('fly'); };   // click the yoke: Botch flies
  ship.joystick.hit.userData.hint = () => canTake() ? 'BOTCH · TAKE THE YOKE' : null;
  // camera settings: they start from the untouched image every time the camera opens, and leave the game's own grade as it was
  const CAM0 = { ev: 0, contrast: 1, sat: 1, focus: .55, ap: 0 };
  const cam = { ...CAM0 };
  let gradeBase = null;
  const focusDist = f => 2 * Math.pow(700 / 2, f);        // 2 to 700 render units, slider is logarithmic
  function camApply() {
    if (!post || !gradeBase) return;
    const g = post.grade.uniforms;
    g.exposure.value = Math.pow(2, cam.ev);
    g.contrast.value = gradeBase.contrast * cam.contrast;
    g.saturation.value = gradeBase.saturation * cam.sat;
    post.bokeh.enabled = cam.ap > 0.001;
    post.bokeh.uniforms.focus.value = focusDist(cam.focus);
    post.bokeh.uniforms.aperture.value = cam.ap * cam.ap * 0.0006;
    const fmt = { ev: v => (v > 0 ? '+' : '') + v.toFixed(1), contrast: v => v.toFixed(2), sat: v => v.toFixed(2), focus: v => focusDist(v) < 30 ? 'NEAR' : focusDist(v) < 200 ? 'MID' : 'FAR', ap: v => v < .001 ? 'OFF' : `f/${(16 / (1 + v * 15)).toFixed(1)}` };
    root.querySelectorAll('.fl-cam input[data-k]').forEach(inp => { const k = inp.dataset.k; inp.value = cam[k]; inp.nextElementSibling.textContent = fmt[k](cam[k]); });
  }
  function camOpen(v) {
    if (!post) return;
    if (v) { const g = post.grade.uniforms; gradeBase = { contrast: g.contrast.value, saturation: g.saturation.value }; Object.assign(cam, CAM0); camApply(); }
    else if (gradeBase) { const g = post.grade.uniforms; g.exposure.value = 1; g.contrast.value = gradeBase.contrast; g.saturation.value = gradeBase.saturation; post.bokeh.enabled = false; gradeBase = null; }
  }
  root.querySelectorAll('.fl-cam input[data-k]').forEach(inp => inp.addEventListener('input', () => { cam[inp.dataset.k] = +inp.value; camApply(); }));
  root.querySelector('.fl-cam [data-reset]').addEventListener('click', e => { e.currentTarget.blur(); Object.assign(cam, CAM0); camApply(); audio.click(); });
  function setFilter(i) { vistas.setFilter(i); audio.click(); root.querySelectorAll('.fl-filters button').forEach(b => b.classList.toggle('on', +b.dataset.f === i)); root.classList.toggle('stack-on', i === 6); stackUI(); }
  // blend: pick a filter for each channel from its list; STRETCH and DRIFT switch; 1989 puts Voyager's set back
  function stackUI() {
    const st = vistas.stack, strip = root.querySelector('.fl-filters');
    if (strip.offsetHeight) root.querySelector('.fl-stack').style.bottom = `${16 + strip.offsetHeight + 8}px`;   // sits just above the filter strip, however it wraps
    root.querySelectorAll('.fl-stack select').forEach(sel => { sel.value = String(st.slots[+sel.dataset.c]); });
    root.querySelector('.fl-stack [data-t="stretch"]').classList.toggle('on', st.stretch);
    root.querySelector('.fl-stack [data-t="drift"]').classList.toggle('on', st.drift);
    // presets: Voyager's 1989 set, then the player's own; the list shows the one that matches the blend, or CUSTOM
    const all = presets(), key = p => `${p.slots.join()}|${+p.stretch}|${+p.drift}`, now = key(st);
    const hit = all.findIndex(p => key(p) === now);
    presetSel.innerHTML = (hit < 0 ? '<option value="-1">CUSTOM</option>' : '') + all.map((p, i) => `<option value="${i}">${p.name.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`)}</option>`).join('');
    presetSel.value = String(hit);
    root.querySelector('.fl-stack [data-t="del"]').hidden = hit < 1;     // 1989 stays
  }
  const PRESET_KEY = 'saucer.blend.v1', VOYAGER = { name: '1989 · VOYAGER', slots: [0, 1, 3], stretch: true, drift: true };
  function ownPresets() { try { const a = JSON.parse(localStorage.getItem(PRESET_KEY) || '[]'); return Array.isArray(a) ? a.filter(p => p && Array.isArray(p.slots) && p.slots.length === 3) : []; } catch { return []; } }
  function presets() { return [VOYAGER, ...ownPresets()]; }
  function keepPresets(a) { try { localStorage.setItem(PRESET_KEY, JSON.stringify(a)); } catch { /* private window: presets last until reload */ } }
  const presetSel = root.querySelector('.fl-stack [data-p]'), nameBox = root.querySelector('.fl-name'), nameIn = nameBox.querySelector('input');
  presetSel.addEventListener('change', () => {
    const p = presets()[+presetSel.value]; presetSel.blur();
    if (p) { vistas.setStack({ slots: p.slots, stretch: p.stretch, drift: p.drift }); audio.click(); }
    stackUI();
  });
  function naming(on) {
    nameBox.hidden = !on; root.querySelector('.fl-stack [data-t="save"]').hidden = on;
    if (on) { nameIn.value = ''; nameIn.focus(); } else nameIn.blur();
    stackUI();
  }
  function savePreset() {
    const name = nameIn.value.trim().toUpperCase().slice(0, 18);
    if (!name) { nameIn.focus(); return; }
    const st = vistas.stack, own = ownPresets().filter(p => p.name !== name);   // the same name replaces the old one
    own.push({ name, slots: [...st.slots], stretch: st.stretch, drift: st.drift }); keepPresets(own);
    audio.click(); naming(false);
  }
  // typing a name must not fly the ship or change filters
  nameIn.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') savePreset(); else if (e.key === 'Escape') naming(false); });
  nameIn.addEventListener('keyup', e => e.stopPropagation());
  addEventListener('resize', () => { if (root.classList.contains('stack-on')) stackUI(); });
  root.querySelectorAll('.fl-stack button').forEach(b => b.addEventListener('click', () => {
    b.blur(); audio.click();
    const st = vistas.stack, t = b.dataset.t;
    if (t === 'save') return naming(true);
    if (t === 'ok') return savePreset();
    if (t === 'del') { const p = presets()[+presetSel.value]; if (p && p !== VOYAGER) keepPresets(ownPresets().filter(q => q.name !== p.name)); }
    else vistas.setStack({ [t]: !st[t] });
    stackUI();
  }));
  root.querySelectorAll('.fl-stack select').forEach(sel => sel.addEventListener('change', () => {
    const slots = [...vistas.stack.slots]; slots[+sel.dataset.c] = +sel.value;
    vistas.setStack({ slots }); stackUI(); audio.click(); sel.blur();     // blur: the number keys go back to the filters
  }));
  root.querySelectorAll('.fl-filters button').forEach(b => b.addEventListener('click', () => { b.blur(); setFilter(+b.dataset.f); }));
  root.querySelector('.fl-card img').addEventListener('click', () => album.open(0));   // the latest photo opens André's gallery
  root.querySelector('.fl-card .x').addEventListener('click', e => { e.currentTarget.blur(); root.querySelector('.fl-card').style.display = 'none'; audio.click(); });   // the next photo brings the card back

  // the ship from outside: one plain volume at its real proportions, drawn at 0.04 scale and shot on a long lens
  const HULL_W = 24, VOL = 0.04, OUT_FOV = 32;   // a long lens: the ship stays big in frame and the planet looms behind it
  const hullMat = new THREE.ShaderMaterial({
    uniforms: { uL: { value: new THREE.Vector3(0, 1, 0) } },
    vertexShader: `varying vec3 vN; void main() { vN = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: `uniform vec3 uL; varying vec3 vN; void main() { float d = dot(normalize(vN), uL);
      vec3 c = d > .62 ? vec3(.34, .36, .4) : d > .3 ? vec3(.2, .22, .27) : d > .02 ? vec3(.1, .115, .15) : vec3(.03, .037, .06); gl_FragColor = vec4(c, 1.); }`
  });
  const outer = new THREE.Group(); outer.visible = false; outer.scale.setScalar(VOL);
  outer.rotation.x = 0.3;                             // tipped toward the chase camera so you can see its top
  {
    // canopy and upper hull are the real cabin and hull sizes; the belly isn't designed yet, so it's a simple mirror-ish guess
    const P = [[0, -3], [6, -2.85], [11, -2.05], [12, -1.57], [5.25, -0.07], [5.25, 1.55]];
    for (let k = 1; k <= 12; k++) { const a = k / 12 * Math.PI / 2; P.push([2.7 + 2.55 * Math.cos(a), 1.55 + 1.7 * Math.sin(a)]); }
    P.push([0, 3.62]);
    const geo = new THREE.LatheGeometry(P.reverse().map(([x, y]) => new THREE.Vector2(x, y)), 96);   // top to bottom: faces point outward
    const hull = new THREE.Mesh(geo, hullMat); outer.add(hull);
    const person = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 1.14, 4, 12), new THREE.MeshBasicMaterial({ color: 0xff7a2f }));
    person.position.set(5.7, -0.05, 0.8); outer.add(person);                     // 1.7 m tall, for scale
    outer.traverse(o => o.layers.set(1));
  }
  crew.group.parent.add(outer);
  function syncCabin() { const v = !S.outside && (!S.photo || S.cabin); ship.group.visible = v; crew.group.visible = v; outer.visible = S.outside; }
  function setOutside(v) {
    if (S.outside === v) return;
    vistas.setLens(v ? 72 / OUT_FOV : 1);
    if (S.photo) setFocal(fovToMm(v ? OUT_FOV : 72), true);
    S.outside = v; S.cabin = false; syncCabin(); walking(); legend();
    if (v && !S.photo && S.on && S.pilot) hints.show('outside', HINTS.outside);   // (EXPLORE opens outside before Botch flies: the flight hint comes first)
  }
  // dragging turns the ship; the camera never moves relative to it
  function steer(dx, dy) {
    if (!S.pilot || (S.photo && S.track >= 0)) return;  // locked on a moon: the lens holds it
    const g = (S.outside ? 0.7 : 1) * (S.photo ? S.fov / 72 : 1);   // a long lens needs a finer hand
    S.touched = true; S.assist = null; S.turnTo = false;
    if (S.mode === 'orbit') {
      S.aimY -= dx * g;
      S.aimP = THREE.MathUtils.clamp(S.aimP - dy * g, -1.55, 1.55);
    } else {
      vistas.quat.multiply(q.setFromAxisAngle(AX.y, -dx * g)).multiply(q.setFromAxisAngle(AX.x, -dy * g)).normalize();
      vistas.applyPose();
    }
  }
  function setPhoto(v) {
    if (S.photo === v) return;
    S.photo = v; audio.click();
    document.documentElement.classList.toggle('photo-on', v);
    if (v) { setFocal(fovToMm(S.outside ? OUT_FOV : 72), true); setFilter(0); }   // starts on the view's own lens, in visible light
    else { vistas.setFilter(0); S.fov = null; S.eye.set(0, 0, 0); S.compL = 1; vistas.setEye(S.eye); S.cabin = false; S.track = -1; S.trackK = 0; walker.lookScale = 1; vistas.setZoomDetail(0); keys.delete('KeyZ'); keys.delete('KeyX'); }
    camOpen(v);
    syncCabin(); walking();
    if (v) scan.hide();
    if (v) hints.show('camera', HINTS.camera); else hints.dismiss('camera');
    legend();
  }
  // the lens, as a focal length on a full-frame camera (vertical): 16 mm wide, 8000 mm a telescope (the small moons need it)
  const MM_MIN = 16, MM_MAX = 8000;
  function fovToMm(f) { return 12 / Math.tan(THREE.MathUtils.degToRad(f) / 2); }
  function setFocal(mm, instant) {
    S.mmT = THREE.MathUtils.clamp(mm, MM_MIN, MM_MAX);
    if (instant) { S.mm = S.mmT; applyFocal(); }
  }
  function applyFocal() {
    S.fov = THREE.MathUtils.radToDeg(2 * Math.atan(12 / S.mm));
    vistas.setZoomDetail(THREE.MathUtils.smoothstep(S.mm, 90, 500));
  }
  // the lens in the camera panel: a slider (logarithmic, so every lens gets room) and six classic lenses.
  // It drives the same setFocal as the wheel, Z / X and Tab, and follows them; RESET leaves the lens alone.
  const lensIn = $('.fl-cam [data-lens]'), lensOut = lensIn.nextElementSibling, lensBtns = root.querySelectorAll('.fl-lens button');
  const mmToV = mm => Math.log(mm / MM_MIN) / Math.log(MM_MAX / MM_MIN), vToMm = v => MM_MIN * Math.pow(MM_MAX / MM_MIN, v);
  let lensShown = 0, lensT = 0;
  lensIn.addEventListener('input', () => setFocal(vToMm(+lensIn.value)));
  lensIn.addEventListener('change', () => lensIn.blur());   // Z / X and the number keys work again straight away
  lensBtns.forEach(b => b.addEventListener('click', () => { b.blur(); audio.click(); setFocal(+b.dataset.mm); }));
  function lensUI() {
    const mm = Math.round(S.mm);
    if (mm !== lensShown) { lensShown = mm; lensOut.textContent = mm; if (document.activeElement !== lensIn) lensIn.value = mmToV(S.mm); }
    if (S.mmT !== lensT) { lensT = S.mmT; lensBtns.forEach(b => b.classList.toggle('on', Math.abs(Math.log(S.mmT / +b.dataset.mm)) < 0.03)); }
  }
  // Telephoto compression: a real long lens is used from far away, so whatever is behind the subject looms large.
  // The viewpoint backs away from the moon in frame while the lens narrows by the same amount: the moon keeps its size,
  // and Neptune behind it grows.
  const eyeT = new THREE.Vector3(), toM = new THREE.Vector3();
  function compress(dt) {
    const p = vistas.pos;
    eyeT.set(0, 0, 0);
    let focus = S.focusD, f = S.track;
    if (S.mm > 60) {
      if (f < 0) {                                    // not locked: the visible moon nearest the middle of the frame
        camera.getWorldDirection(fwd).applyQuaternion(vistas.quat);
        let best = THREE.MathUtils.degToRad(S.fov) * 0.6;
        for (let i = 0; i < vistas.moonCount; i++) {
          if (vistas.moonHidden(i)) continue;
          const a = toM.copy(vistas.moonAt(i)).sub(p).angleTo(fwd);
          if (a < best) { best = a; f = i; }
        }
      }
      if (f >= 0) {
        toM.copy(vistas.moonAt(f)).sub(p);
        focus = toM.length();
        const back = toM.clone().normalize().negate(), l = THREE.MathUtils.clamp(Math.pow(S.mm / 60, 0.55), 1, 14);
        let c = focus * (l - 1);
        const b = p.dot(back), disc = b * b - (p.lengthSq() - 1.21);   // never back through the planet
        if (disc > 0) { const hit = -b - Math.sqrt(disc); if (hit > 0) c = Math.min(c, hit * 0.9); }
        eyeT.copy(back).multiplyScalar(c);
      }
    }
    const k = 1 - Math.exp(-dt * 5);
    S.eye.lerp(eyeT, k); S.focusD += (focus - S.focusD) * k;
    S.compL = 1 + S.eye.length() / Math.max(S.focusD, 1e-3);
    vistas.setEye(S.eye);
  }
  // Tab: the next moon, framed to fill about half the picture; after the last one, back to free
  function nextMoon() {
    if (!vistas.moonCount) return;
    let n = S.track + 1;                              // moons behind the planet can't be seen, so they're skipped
    while (n < vistas.moonCount && vistas.moonHidden(n)) n++;
    S.track = n >= vistas.moonCount ? -1 : n;
    audio.click();
    if (S.track < 0) return;
    S.trackLast = S.track;
    const fov = vistas.moonView(S.track).angle / 0.48;
    setFocal(12 / Math.tan(fov / 2));
  }
  function facePlanet() {                             // one key: nose on the planet (in orbit, press again for the horizon)
    S.assist = null; S.touched = true; S.aimP = S.aimY = 0;
    if (S.mode === 'orbit') S.faceT = S.faceT ? 0 : 1; else S.turnTo = true;
  }
  function setMode(m) {
    S.mode = m; S.speed = 0; S.aimP = S.aimY = 0; S.turnTo = false; S.ease = m === 'orbit' ? 1 : 0;
    if (m === 'orbit') {                              // take up the orbit from wherever the ship is
      const p = vistas.pos; S.dist = THREE.MathUtils.clamp(p.length(), MIN, 24);
      S.az = Math.atan2(p.x, p.z); S.el = Math.asin(THREE.MathUtils.clamp(p.y / p.length(), -1, 1)); S.roll = 0;
    }
    legend();
  }

  // ---------- flying ----------
  const tc = new THREE.Vector3(), pu = new THREE.Vector3(), ps = new THREE.Vector3(), aim = new THREE.Vector3(), up = new THREE.Vector3();
  const fwd = new THREE.Vector3(), q = new THREE.Quaternion(), m = new THREE.Matrix4(), ORIGIN = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  const AX = { x: new THREE.Vector3(1, 0, 0), y: new THREE.Vector3(0, 1, 0), z: new THREE.Vector3(0, 0, 1) };
  const boost = () => (keys.has('ShiftLeft') || keys.has('ShiftRight') ? 4 : 1);
  const faceQ = new THREE.Quaternion();
  const axis = (a, b) => (keys.has(a) ? 1 : 0) - (keys.has(b) ? 1 : 0);
  const facing = (pos, roll, out, liftK = 1, horizon = 0) => {
    // far out: look at the planet. Close in: lift the nose to the horizon, toward the Sun when it's near the edge
    const d = pos.length(), edge = Math.asin(Math.min(1, 1 / d)), low = (1 - THREE.MathUtils.smoothstep(d, 1.12, 1.5)) * edge,
      lift = (low + (Math.max(0, edge - 0.06) - low) * horizon) * liftK;   // horizon 1: the planet's edge sits just above the nose
    tc.copy(pos).negate().normalize();
    pu.copy(UP).addScaledVector(tc, -UP.dot(tc)).normalize();
    ps.copy(vistas.sunDir).addScaledVector(tc, -vistas.sunDir.dot(tc)).normalize();
    const toSun = Math.acos(THREE.MathUtils.clamp(vistas.sunDir.dot(tc), -1, 1));
    pu.lerp(ps, 1 - THREE.MathUtils.smoothstep(toSun, edge + 0.15, edge + 0.7)).normalize();
    aim.copy(pos).addScaledVector(tc, Math.cos(lift)).addScaledVector(pu, Math.sin(lift));
    up.copy(UP).lerp(pu, Math.min(1, lift / Math.max(edge, 1e-3))).normalize();   // close in, the planet is always below the horizon
    m.lookAt(pos, aim, up); out.setFromRotationMatrix(m);
    if (roll) out.multiply(q.setFromAxisAngle(AX.z, roll));
    return out;
  };
  function update(dt) {
    if (!S.on) return;
    const p = vistas.pos, Q = vistas.quat;
    S.hK += THREE.MathUtils.clamp((S.outside ? 1 : 0) - S.hK, -dt * 1.5, dt * 1.5);
    if (S.assist) {                                   // Hubert takes the yoke if nobody does
      const k = 1 - Math.exp(-dt * S.assist.rate);
      p.lerp(S.assist.pos, k);
      Q.slerp(facing(p, 0, new THREE.Quaternion()), Math.min(1, k * 2.4));
      if (p.distanceTo(S.assist.pos) < 0.012) { if (S.mode === 'orbit') setMode('orbit'); S.assist = null; }
    } else if (S.mode === 'orbit') {
      const low = THREE.MathUtils.clamp((S.dist - 1.02) / 1.3, 0.12, 1) * boost();   // close in, the surface crawls past: it's enormous
      // W A S D go where they point on screen, whatever Q / E have rolled the view to (the camera's right and up, in east/north)
      const ix = axis('KeyD', 'KeyA'), iy = axis('KeyW', 'KeyS'), cr = Math.cos(S.roll), sr = Math.sin(S.roll);
      S.az += (ix * cr - iy * sr) * dt * 0.16 * low;
      S.el = THREE.MathUtils.clamp(S.el + (ix * sr + iy * cr) * dt * 0.13 * low, -1.45, 1.45);
      if (!S.photo) {                                 // in the camera, Z / X are the lens
        S.dist = THREE.MathUtils.clamp(MIN + (S.dist - MIN) * Math.exp(axis('KeyX', 'KeyZ') * dt * 0.2 * boost()), MIN, 24);
        if (keys.has('KeyZ') && S.dist < MIN + 0.006) api.onFloor?.();
      }
      S.roll += axis('KeyQ', 'KeyE') * dt * 0.6;
      p.set(Math.sin(S.az) * Math.cos(S.el), Math.sin(S.el), Math.cos(S.az) * Math.cos(S.el)).multiplyScalar(S.dist);
      S.faceK += THREE.MathUtils.clamp(S.faceT - S.faceK, -dt * 1.4, dt * 1.4);
      S.aimY += axis('ArrowLeft', 'ArrowRight') * dt * 0.75;
      S.aimP = THREE.MathUtils.clamp(S.aimP + axis('ArrowUp', 'ArrowDown') * dt * 0.6, -1.55, 1.55);
      facing(p, S.roll, faceQ, 1 - S.faceK, S.hK);
      faceQ.multiply(q.setFromAxisAngle(AX.y, S.aimY)).multiply(q.setFromAxisAngle(AX.x, S.aimP));
      if (S.ease > 0) { Q.slerp(faceQ, 1 - Math.exp(-dt * 3.2)); S.ease -= dt / 1.4; } else Q.copy(faceQ);   // swings round, never snaps
    } else {
      if (['KeyA', 'KeyD', 'KeyQ', 'KeyE', 'ArrowUp', 'ArrowDown'].some(k => keys.has(k))) S.turnTo = false;
      if (S.turnTo) {
        if (S.turnTo.isVector3) { m.lookAt(p, S.turnTo, UP); faceQ.setFromRotationMatrix(m); }
        else if (S.turnTo === 'horizon') facing(p, 0, faceQ, 1, 1);
        else facing(p, 0, faceQ, 0);
        Q.slerp(faceQ, 1 - Math.exp(-dt * 2.6));
        if (Q.angleTo(faceQ) < 0.01) S.turnTo = false;
      }
      Q.multiply(q.setFromAxisAngle(AX.y, axis('KeyA', 'KeyD') * dt * 0.75));
      Q.multiply(q.setFromAxisAngle(AX.x, axis('ArrowUp', 'ArrowDown') * dt * 0.6));
      Q.multiply(q.setFromAxisAngle(AX.z, axis('KeyQ', 'KeyE') * dt * 0.9)).normalize();
      S.speed += axis('KeyW', 'KeyS') * dt * 1.5;
      if (!keys.has('KeyW') && !keys.has('KeyS')) S.speed *= Math.exp(-dt * 0.9);
      S.speed = THREE.MathUtils.clamp(S.speed, -0.5, 1);
      const v = S.speed * Math.max(0.1, p.length() - MIN) * 0.025 * boost();   // the planet grows ~2.5%/s on full thrust: slow, so it reads as enormous (Nejat, 2026-12-09; was .06)
      p.addScaledVector(fwd.set(0, 0, -1).applyQuaternion(Q), v * dt);
      if (p.length() < MIN + 0.006 && S.speed * fwd.dot(p) < 0) api.onFloor?.();   // pushing down at the floor
    }
    if (S.pilot) {                                    // Botch's hands on the yoke
      const o = ship.joystick.override || (ship.joystick.override = { x: 0, z: 0 }), k = 1 - Math.exp(-dt * 9);
      const push = S.mode === 'orbit' ? axis('KeyW', 'KeyS') : axis('KeyW', 'KeyS') * 0.6 + axis('ArrowUp', 'ArrowDown') * 0.4;
      o.x += (push * 0.5 - o.x) * k; o.z += (axis('KeyD', 'KeyA') * 0.5 - o.z) * k;
    }
    vistas.clearMoons(p);                             // no flying through a moon
    const d = p.length();
    if (d < MIN) { p.setLength(MIN); S.speed = Math.min(S.speed, 0) * 0.5; }   // settles above the clouds, no crash
    else if (d > MAX) { p.setLength(MAX); S.speed = 0; }
    vistas.applyPose();
    hullMat.uniforms.uL.value.copy(vistas.sunNow);
    scan.update(dt);
    if (scan.isOpen !== scanLit) modes();
    arT += dt; ar.update(arT, S.photo || S.outside);
    const tt = scan.scanning ? 'SCANNING…' : `${scan.seen}/${scan.bodies().length} FOUND`;
    if (tt !== tileText) { tileText = tt; tile.set(tt); }
    if (S.photo) {
      const z = axis('KeyX', 'KeyZ');
      if (z) setFocal(S.mmT * Math.exp(-z * dt * 1.25));
      S.mm *= Math.pow(S.mmT / S.mm, 1 - Math.exp(-dt * 7));     // the lens racks smoothly
      applyFocal(); lensUI();
      S.trackK = THREE.MathUtils.clamp(S.trackK + (S.track >= 0 ? dt : -dt) * 2.2, 0, 1);
      walker.lookScale = S.pilot ? 1 : S.fov / 72;
      compress(dt);
    }
    if (S.outside) outer.visible = !(S.photo && (S.trackK > 0 || S.mm > 85));   // the hull would fill a long lens
    $('.fl-read').textContent = S.photo ? `CAMERA · ${Math.round(S.mm)} MM · ${FILTERS[vistas.filter]} · ${S.track >= 0 ? `${scan.label(S.track)} · ${Math.round(vistas.moonView(S.track).km).toLocaleString('en-US')} KM` : `${(Math.max(0, d - 1) * vistas.km / 1000).toFixed(0)} THOUSAND KM`}` : S.outside ? `HUBCAP ${HULL_W} M · ${vistas.label} ABOUT ${Math.round(vistas.km * 2000 / HULL_W / 1e5) / 10} MILLION TIMES WIDER` : `${S.photo ? 'CAMERA' : S.mode === 'orbit' ? 'ORBIT' : 'FLIGHT'} · ${(Math.max(0, d - 1) * vistas.km / 1000).toFixed(0)} THOUSAND KM`;
  }

  // ---------- photos ----------
  function shoot() {
    if (!S.on || S.pending) return;
    S.pending = true; audio.click();
    const f = $('.fl-flash'); f.style.transition = 'none'; f.style.opacity = 0.9; void f.offsetWidth; f.style.transition = ''; f.style.opacity = 0;
  }
  const ndc = new THREE.Vector3();
  function afterDraw() {
    if (!S.pending) return;
    S.pending = false;
    ndc.copy(vistas.planetWorld()).applyMatrix4(camera.matrixWorldInverse);
    const ahead = ndc.z < 0;                          // in front of the lens; the far plane does not matter (the planet sits right at it)
    ndc.applyMatrix4(camera.projectionMatrix);
    const inFrame = ahead && Math.abs(ndc.x) < 1.15 && Math.abs(ndc.y) < 1.15;
    const onMoon = S.track >= 0 && S.trackK > 0.9;      // no scores: André takes the photos, and art is his own business
    const eclipse = inFrame && !onMoon ? vistas.glare : 0, n = S.shots.length + 1;
    renderer.domElement.toBlob(b => {
      if (!b) return;
      const url = URL.createObjectURL(b), shot = { url, eclipse };
      S.shots.push(shot); album.add(url);
      $('.fl-card img').src = url; $('.fl-card').style.display = 'block';
      $('.fl-rate').textContent = `PHOTO ${n} · ANDRÉ`;
      const a = $('.fl-card a'); a.href = url; a.download = `saucer-${vistas.name || 'space'}-${String(n).padStart(2, '0')}.png`;
      api.onShot?.(shot);
    });
  }

  const api = {
    get on() { return S.on; }, get outside() { return S.outside; }, get pilot() { return S.pilot; }, get photo() { return S.photo; }, get fov() { return S.fov === null ? (S.outside ? OUT_FOV : null) : THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(S.fov) / 2) / S.compL)); },
    get shots() { return S.shots; }, get touched() { return S.touched; }, get mode() { return S.mode; },
    onShot: null, onPilot: null, onFloor: null, onMap: null,
    start(mode = 'fly') {
      S.on = true; S.pilot = false; S.speed = 0; S.touched = false; S.assist = null; S.pending = false;
      S.aimP = S.aimY = S.faceK = S.faceT = S.hK = S.ease = 0; S.turnTo = false; walker.pitchMax = 1.55;   // free to look straight down at the planet
      scan.applyNames();
      root.style.display = 'block'; walking();
      setMode(mode); legend();
    },
    stop() {
      if (!S.on) return;
      scan.hide(); ar.hide(); setOutside(false); setPhoto(false); ship.joystick.override = null;
      S.on = false; S.pilot = false; S.assist = null; S.pending = false; keys.clear();
      for (const s of S.shots) URL.revokeObjectURL(s.url);
      S.shots = []; tile.set('READY'); tileText = '';
      $('.fl-card').style.display = 'none'; $('.fl-card img').removeAttribute('src');
      root.style.display = 'none'; walker.noWalk = false; walker.dragHook = null; walker.pitchMax = 1.2;
    },
    takeControls() { if (!S.pilot) choose('fly'); },
    aimAt(point) {                                    // swing the nose onto something the story wants you to see
      if (!S.pilot) return;
      if (S.mode === 'orbit') setMode('fly');
      S.turnTo = point.clone();
    },
    scan, setMode, setPhoto, setOutside, shoot, update, afterDraw,
    applyCamera() {                                   // outside: the same look direction, pulled back from the ship
      if (!S.on) return;
      if (S.outside) {                                // locked behind the ship, looking where it looks; the ship sits a little below the middle
        camera.quaternion.identity();
        camera.position.set(0, 0.03 + S.outDist * 0.06, S.outDist);
      }
      if (S.photo && S.trackK > 0 && S.trackLast >= 0) {   // the lens swings onto the locked moon and holds it
        vistas.moonWorld(S.trackLast, aim);
        m.lookAt(camera.position, aim, UP); q.setFromRotationMatrix(m);
        const e = S.trackK * S.trackK * (3 - 2 * S.trackK);
        camera.quaternion.slerp(q, e);
      }
      camera.updateMatrixWorld(); scan.overlay();
    },
    assist(pos, rate = 0.42) { S.assist = { pos: pos.clone(), rate }; },
    get assisting() { return !!S.assist; }
  };
  return api;
}
