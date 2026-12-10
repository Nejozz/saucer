// Hubert's scanner (U): reads whatever the ship is looking at. Hubert gives the real numbers, Botch adds his own theory.
// The crew doesn't know human names. A scan matches the body against Earth's leaked broadcasts and unlocks its real name;
// Botch goes on using the name he gave it, after someone in SARAY'IN SIRRI.
// Facts checked against NASA/JPL, SLAC and Hubble releases (2026-11-24). `air` and `made` values are shares, or words when
// nobody has a reliable percentage.
import * as THREE from 'three';

const NEPTUNE = {
  name: 'THE VIZIER', real: 'NEPTUNE', kind: 'ICE GIANT',
  air: [['HYDROGEN', 80], ['HELIUM', 19], ['METHANE', 1.5]],
  made: 'Water, ammonia and methane ices round a rocky core',
  rows: [['WIDTH', '49,528 km'], ['CLOUD TOPS', '-201 °C'], ['WINDS', 'up to 2,000 km/h'], ['DAY', '16.1 hours'], ['YEAR', '60,189 days']],
  hubert: 'Deep inside, the pressure can crush carbon into diamond. It very likely rains diamonds.',
  spectrum: { lines: [[543, .25], [619, .6], [727, .75], [890, 1]], note: 'Dark bands: methane. It drinks the red, so the planet looks blue.', botch: 'Somebody scratched the rainbow.' },
  botch: 'He is SITTING on the treasury!!'
};
const MOONS = [
  { name: 'THE COUSIN', real: 'TRITON', kind: 'CAPTURED ICE WORLD', air: [['NITROGEN', 'most'], ['METHANE', 'trace']], made: 'Frozen nitrogen over ice and rock',
    rows: [['WIDTH', '2,707 km'], ['SURFACE', '-235 °C'], ['ACTIVE', 'nitrogen geysers']],
    hubert: 'It orbits backwards, against the planet. It is also slowly falling in.', botch: 'Going the wrong way ON PURPOSE. I said it was the cousin.' },
  { name: 'THE GOBLET', real: 'PROTEUS', kind: 'BATTERED MOON', air: null, made: 'Dark, heavily cratered ice and rock',
    rows: [['WIDTH', 'about 420 km'], ['SHAPE', 'not quite round']],
    hubert: 'One impact left a crater so large it nearly broke this moon apart.', botch: 'Somebody DROPPED it. Dun dun dun.' },
  { name: 'THE CRUMB', real: 'HIPPOCAMP', kind: 'TINY MOON', air: null, made: 'Probably the same stuff as the Goblet',
    rows: [['WIDTH', 'about 34 km'], ['FOUND', 'hiding by the Goblet']],
    hubert: 'It may be a chip knocked off the Goblet by that impact. May be.', botch: 'Evidence!! Bagging it.' },
  { name: 'THE CARPET', real: 'LARISSA', kind: 'INNER MOON', air: null, made: 'Dark, cratered ice and rock',
    rows: [['WIDTH', 'about 190 km'], ['SHAPE', 'elongated']],
    hubert: 'Long, lumpy and covered in craters.', botch: 'You can tell it has been betrayed.' },
  { name: 'THE GUARD', real: 'GALATEA', kind: 'SHEPHERD MOON', air: null, made: 'Dark ice and rock',
    rows: [['WIDTH', 'about 176 km'], ['JOB', 'herds a ring']],
    hubert: 'Its gravity keeps the particles of a thin ring in a narrow band.', botch: 'Palace guard. Keeps everyone in line. Trust no one.' },
  { name: 'THE HANDMAID', real: 'DESPINA', kind: 'INNER MOON', air: null, made: 'Dark ice and rock',
    rows: [['WIDTH', 'about 150 km'], ['ORBIT', 'just inside a ring']],
    hubert: 'It may be holding the edge of that ring in place.', botch: 'Follows the ring around all day. Knows EVERYTHING.' },
  { name: 'THE EX', real: 'THALASSA', kind: 'INNER MOON', air: null, made: 'Dark ice and rock',
    rows: [['WIDTH', 'about 80 km'], ['CLOSEST TO THE OTHER EX', '3,540 km']],
    hubert: 'It and its neighbor pass each other forever and never get any closer.', botch: 'They are not speaking.' },
  { name: 'THE OTHER EX', real: 'NAIAD', kind: 'INNER MOON', air: null, made: 'Dark ice and rock',
    rows: [['WIDTH', 'about 66 km'], ['ORBIT', 'tilted, to dodge the Ex']],
    hubert: 'Its tilted orbit swings above and below the other one on every pass.', botch: 'She changed her whole route. Iconic.' }
];
// Uranus (facts: NASA/JPL, Voyager 2). Botch's names here are placeholders until Nejat picks them (2026-12-08).
const URANUS = {
  name: 'THE FAINTING SULTANA', real: 'URANUS', kind: 'ICE GIANT',
  air: [['HYDROGEN', 83], ['HELIUM', 15], ['METHANE', 2.3]],
  made: 'Water, ammonia and methane ices round a small rocky core',
  rows: [['WIDTH', '51,118 km'], ['CLOUD TOPS', '-224 °C'], ['WINDS', 'up to 900 km/h'], ['DAY', '17.2 hours'], ['YEAR', '30,687 days']],
  hubert: 'It rolls round the Sun on its side. Each pole gets 42 years of daylight, then 42 years of night.',
  spectrum: { lines: [[543, .2], [619, .55], [727, .8], [890, 1]], note: 'Dark bands: methane again. More of it high up, so it looks paler than the Vizier.', botch: 'Same scratch. Copycat.' },
  botch: 'She FAINTED. Season 3. Nobody has helped her up since.'
};
const URANUS_MOONS = [
  { name: 'THE SEAMSTRESS', real: 'MIRANDA', kind: 'PATCHWORK MOON', air: null, made: 'Ice and rock, broken and pieced back together',
    rows: [['WIDTH', '472 km'], ['TALLEST CLIFF', 'about 20 km']],
    hubert: 'A rock dropped off its tallest cliff would fall for about twelve minutes.', botch: 'Sewn together from leftovers. Like the finale.' },
  { name: 'THE PEARL', real: 'ARIEL', kind: 'ICE MOON', air: null, made: 'Water ice and rock',
    rows: [['WIDTH', '1,158 km'], ['FACE', 'the brightest and youngest here']],
    hubert: 'Long canyons and very few craters. Something smoothed it over not long ago.', botch: 'Smooth skin. Suspicious. Who is she hiding from.' },
  { name: 'THE WIDOW', real: 'UMBRIEL', kind: 'ICE MOON', air: null, made: 'Dark ice and rock',
    rows: [['WIDTH', '1,169 km'], ['FACE', 'the darkest here']],
    hubert: 'Almost all of it is dark. One bright ring sits near its edge.', botch: 'In black since episode 12. Still wears the ring.' },
  { name: 'THE HEIR', real: 'TITANIA', kind: 'ICE MOON', air: null, made: 'Ice and rock',
    rows: [['WIDTH', '1,577 km'], ['RANK', 'the largest moon here']],
    hubert: 'Its canyons run for over a thousand kilometres.', botch: 'Next in line. Look at her, waiting.' },
  { name: 'THE OLD KHAN', real: 'OBERON', kind: 'ICE MOON', air: null, made: 'Ice and rock, a little red',
    rows: [['WIDTH', '1,523 km'], ['FACE', 'craters on craters']],
    hubert: 'The oldest face here. One mountain stands about 11 km high.', botch: 'Retired. Still watching everybody.' },
  { name: 'THE PAGE', real: 'PUCK', kind: 'SMALL MOON', air: null, made: 'Dark ice and rock',
    rows: [['WIDTH', 'about 162 km'], ['FOUND', '1985']],
    hubert: 'The probe you met found this one on its way past.', botch: 'Carries the messages. Reads all of them.' }
];
// Saturn (facts: NASA/JPL, Cassini). Botch's names are placeholders until Nejat picks them (2026-12-09).
const SATURN = {
  name: 'THE QUEEN MOTHER', real: 'SATURN', kind: 'GAS GIANT',
  air: [['HYDROGEN', 96], ['HELIUM', 3.3], ['METHANE', .5]],
  made: 'Hydrogen and helium, squeezed into metal deep down, round a rocky core',
  rows: [['WIDTH', '120,536 km'], ['CLOUD TOPS', '-178 °C'], ['WINDS', 'up to 1,800 km/h'], ['DAY', '10.7 hours'], ['YEAR', '10,759 days']],
  hubert: 'It is lighter than water. In a big enough bath, it would float.',
  spectrum: { lines: [[619, .35], [727, .55], [890, .8]], note: 'Faint methane bands under a lot of haze. The haze is why it looks like butter.', botch: 'Butter. I knew it.' },
  botch: 'The Queen Mother. Wears every jewel she owns, all at once, in a ring.'
};
const SATURN_MOONS = [
  { name: 'THE EYE', real: 'MIMAS', kind: 'ICE MOON', air: null, made: 'Water ice and a little rock',
    rows: [['WIDTH', '396 km'], ['CRATER', 'Herschel, 139 km']],
    hubert: 'The crater is a third as wide as the moon. A slightly harder hit would have broken it.', botch: 'One eye. Always open. She sees everything.' },
  { name: 'THE WEEPING BRIDE', real: 'ENCELADUS', kind: 'ICE MOON', air: null, made: 'Ice over a salty ocean',
    rows: [['WIDTH', '504 km'], ['FACE', 'the whitest in the Solar System']],
    hubert: 'Geysers at its south pole spray its ocean into space. The spray feeds one of the rings.', botch: 'She cried so much she made a ring out of it. Season 2.' },
  { name: 'THE NURSE', real: 'TETHYS', kind: 'ICE MOON', air: null, made: 'Almost pure water ice',
    rows: [['WIDTH', '1,062 km'], ['CANYON', 'Ithaca Chasma, 2,000 km']],
    hubert: 'A canyon runs three quarters of the way round it.', botch: 'Carries the trays. Knows which cup is poisoned.' },
  { name: 'THE MAID', real: 'DIONE', kind: 'ICE MOON', air: null, made: 'Ice and rock',
    rows: [['WIDTH', '1,123 km'], ['FACE', 'bright ice cliffs']],
    hubert: 'Its bright streaks are ice cliffs hundreds of metres high.', botch: 'Sweeps the corridors. Hears everything.' },
  { name: 'THE TREASURER', real: 'RHEA', kind: 'ICE MOON', air: null, made: 'Mostly ice, a little rock',
    rows: [['WIDTH', '1,527 km'], ['RANK', 'the second-largest moon here']],
    hubert: 'Cold, old and covered in craters.', botch: 'Counts the gold. Twice.' },
  { name: 'THE PASHA', real: 'TITAN', kind: 'HAZY MOON', air: [['NITROGEN', 95], ['METHANE', 5]], made: 'Ice and rock under a thick orange haze',
    rows: [['WIDTH', '5,150 km'], ['SURFACE', 'methane lakes, -179 °C']],
    hubert: "Its air is thicker than Earth's. It rains methane, into lakes.", botch: 'Big, orange, wrapped in a robe. Nobody has seen his face.' },
  { name: 'THE TWO-FACED ADVISOR', real: 'IAPETUS', kind: 'TWO-TONE MOON', air: null, made: 'Ice and rock, one side coated in dark dust',
    rows: [['WIDTH', '1,469 km'], ['FACE', 'one side soot, one side snow']],
    hubert: 'A ridge runs round its middle like a seam.', botch: 'Two faces. He told me so himself. With the other face.' },
  { name: 'THE SPY', real: 'PAN', kind: 'RING MOON', air: null, made: 'Ice, with a rim of ring dust it swept up',
    rows: [['WIDTH', '34 km'], ['HOME', 'the Encke Gap'], ['SHAPE', 'a flying saucer']],
    hubert: 'It sweeps its gap in the rings clean. The dust it collects piles up round its middle.', botch: "That's a ship. That's one of OURS. Why is it parked here? Who sent it? …Don't wave." },
  { name: "THE SPY'S DOUBLE", real: 'ATLAS', kind: 'RING MOON', air: null, made: 'Ice, with a wide skirt of ring dust',
    rows: [['WIDTH', '41 km'], ['HOME', 'the A ring\'s outer edge']],
    hubert: 'It keeps the outer edge of the A ring sharp.', botch: 'Two of them. Same hat. One is the real spy and one is the decoy. Season 3, episode 40.' },
  { name: 'THE MESSENGER', real: 'DAPHNIS', kind: 'RING MOON', air: null, made: 'Ice and ring dust',
    rows: [['WIDTH', '8 km'], ['HOME', 'the Keeler Gap'], ['WAVES', 'up to 1.5 km high']],
    hubert: 'Its pull raises waves along both edges of its gap.', botch: 'Small, fast, makes a scene wherever it goes. Every palace has one.' }
];
const CATALOG = { neptune: { planet: NEPTUNE, moons: MOONS }, uranus: { planet: URANUS, moons: URANUS_MOONS }, saturn: { planet: SATURN, moons: SATURN_MOONS } };
const SAVE = 'saucer.scans.v1';

export function makeScanner({ vistas, camera, audio }) {
  const st = document.createElement('style');
  st.textContent = `
  .sc-ring { position: fixed; left: 0; top: 0; width: 0; height: 0; z-index: 6; pointer-events: none; display: none; }
  .sc-ring svg { position: absolute; overflow: visible; left: 0; top: 0; }
  .sc-ring span { position: absolute; left: 0; white-space: nowrap; transform: translateX(-50%); color: #8fdcff; font: 700 11px ui-monospace, Menlo, monospace; letter-spacing: .14em; text-shadow: 0 1px 3px #000; }
  .sc { position: fixed; right: 16px; top: 92px; z-index: 7; width: min(292px, calc(100vw - 32px)); max-height: calc(100vh - 170px); overflow-y: auto; box-sizing: border-box; display: none; padding: 12px 14px 13px;
    background: rgba(9,14,24,.93); color: #cfe6ff; border: 1px solid #5fb7ff77; border-radius: 5px; box-shadow: 0 0 18px #5fb7ff33; font: 12px/1.45 ui-monospace, Menlo, monospace; pointer-events: auto; }
  html.photo-on .sc, html.photo-on .sc-ring { display: none !important; }
  .sc header { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; }
  .sc .x { margin-left: 2px; width: 22px; height: 22px; flex: none; align-self: center; display: grid; place-items: center; padding: 0; cursor: pointer;
    background: none; border: 1px solid #5fb7ff55; border-radius: 50%; color: #8fdcff; font: 15px/1 "Helvetica Neue", Arial, sans-serif; }
  .sc .x:hover { background: #5fb7ff22; color: #fff; border-color: #8fdcff; }
  .sc header small { margin-left: auto; }
  .sc .nv { width: 22px; height: 22px; flex: none; align-self: center; display: grid; place-items: center; padding: 0; cursor: pointer;
    background: none; border: 1px solid #5fb7ff55; border-radius: 4px; color: #8fdcff; font: 17px/1 "Helvetica Neue", Arial, sans-serif; }
  .sc .nv:hover { background: #5fb7ff22; color: #fff; border-color: #8fdcff; }
  .sc h4 { margin: 0; color: #ffd36b; font-size: 16px; letter-spacing: .1em; } .sc header small { opacity: .7; white-space: nowrap; }
  .sc .nick { margin: 1px 0 3px; color: #f4ecd6; font: 16px/1.15 "Bradley Hand", "Segoe Print", "Marker Felt", cursive; }
  .sc .k { margin: 1px 0 9px; font-size: 10px; letter-spacing: .14em; opacity: .75; }
  .sc h5 { margin: 9px 0 4px; font-size: 10px; font-weight: 400; letter-spacing: .14em; color: #8fdcff; }
  .sc .bar { display: grid; grid-template-columns: 82px 1fr 42px; align-items: center; gap: 7px; margin: 2px 0; font-size: 11px; }
  .sc .bar i { display: block; height: 5px; background: #1b2a40; } .sc .bar b { display: block; height: 100%; background: #6cc4ea; }
  .sc .bar em { font-style: normal; text-align: right; }
  .sc .row { display: flex; justify-content: space-between; gap: 12px; margin: 1px 0; font-size: 11px; } .sc .row span:first-child { opacity: .7; } .sc .row span:last-child { text-align: right; }
  .sc canvas { display: block; width: 100%; height: 26px; margin: 2px 0 3px; border: 1px solid #5fb7ff44; }
  .sc .sp { font-size: 11px; opacity: .85; } .sc .sp em { font-style: normal; font: 14px "Bradley Hand", "Segoe Print", "Marker Felt", cursive; color: #f4ecd6; }
  .sc .hub { margin: 10px 0 0; padding-top: 8px; border-top: 1px solid #5fb7ff33; color: #e8f4ff; }
  .sc .bot { margin: 9px -4px 0; padding: 7px 10px; background: #f4ecd6; color: #1c2238; transform: rotate(-1deg); font: 16px/1.25 "Bradley Hand", "Segoe Print", "Marker Felt", cursive; }`;
  document.head.appendChild(st);
  const panel = document.createElement('div'); panel.className = 'sc'; panel.setAttribute('role', 'status');
  const ring = document.createElement('div'); ring.className = 'sc-ring';
  ring.innerHTML = `<svg width="1" height="1"><circle fill="none" stroke="#5fb7ff55" stroke-width="1"/><circle class="p" fill="none" stroke="#8fdcff" stroke-width="2"/></svg><span>SCANNING</span>`;
  document.body.append(panel, ring);
  for (const ev of ['pointerdown', 'mousedown', 'click', 'wheel']) panel.addEventListener(ev, e => e.stopPropagation());   // clicks here never reach the cabin
  panel.addEventListener('click', e => {
    if (e.target.closest('.x')) { hide(); audio.click(); return; }
    const nv = e.target.closest('.nv'); if (nv) { flip(+nv.dataset.d); audio.click(); }
  });
  const circles = ring.querySelectorAll('circle'), label = ring.querySelector('span');

  let seen = new Set();
  try { seen = new Set(JSON.parse(localStorage.getItem(SAVE) || '[]')); } catch { /* private window: this session only */ }
  // the planet the ship is at; Neptune's finds keep their old keys (-1, 0, 1 ...), other planets' are 'uranus:-1' and so on
  const cat = () => CATALOG[vistas.name] || CATALOG.neptune;
  const key = (i) => (!vistas.name || vistas.name === 'neptune' ? i : `${vistas.name}:${i}`);
  const has = (i) => seen.has(key(i));
  let job = null, open = false, msgT = 0;
  const tgt = new THREE.Vector3(), dir = new THREE.Vector3(), v = new THREE.Vector3();

  const world = (i, out) => (i < 0 ? out.copy(vistas.planetWorld()) : vistas.moonWorld(i, out));
  // a moon near the middle of the view wins; otherwise the planet if it's in frame; otherwise the nearest moon in frame
  function pick() {
    camera.getWorldDirection(dir);
    const half = THREE.MathUtils.degToRad(camera.fov) / 2 * 1.15;
    let best = -2, bestA = Infinity;
    for (let i = 0; i < vistas.moonCount; i++) {
      if (vistas.moonHidden(i)) continue;
      const a = vistas.moonWorld(i, tgt).sub(camera.position).angleTo(dir);
      if (a < bestA) { bestA = a; best = i; }
    }
    if (best >= 0 && bestA < half * 0.45) return best;
    const pa = v.copy(vistas.planetWorld()).sub(camera.position).angleTo(dir), pr = Math.asin(Math.min(1, 1 / vistas.dist));
    if (pa - pr < half) return -1;
    return best >= 0 && bestA < half ? best : -2;
  }
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
  // ‹ › leaf through everything already scanned (planet first, then the moons in order), without scanning again
  let shown = -1;
  const found = () => [-1, ...cat().moons.map((_, k) => k)].filter(has);
  function flip(d) {
    const f = found(); if (f.length < 2) return;
    show(f[(Math.max(0, f.indexOf(shown)) + d + f.length) % f.length]);
  }
  function show(i) {
    const d = i < 0 ? cat().planet : cat().moons[i]; shown = i;
    const f = found(), nav = f.length > 1;
    const air = d.air ? `<h5>ATMOSPHERE</h5>${d.air.map(([n, p]) => {
      const num = typeof p === 'number', w = num ? p : p === 'most' ? 95 : 3;
      return `<div class="bar"><span>${esc(n)}</span><i><b style="width:${Math.max(2, w)}%"></b></i><em>${num ? `${p}%` : esc(p)}</em></div>`;
    }).join('')}` : '<h5>ATMOSPHERE</h5><div class="row"><span>none</span><span></span></div>';
    panel.innerHTML = `<header><h4>${esc(d.real)}</h4><small>${f.length}/${1 + cat().moons.length}</small>${nav ? '<button class="nv" data-d="-1" aria-label="Previous find" title="Previous find">‹</button><button class="nv" data-d="1" aria-label="Next find" title="Next find">›</button>' : ''}<button class="x" aria-label="Close" title="Close (U)">×</button></header><div class="nick">no, it's ${esc(d.name.toLowerCase())}</div><div class="k">${esc(d.kind)}</div>${air}
      ${d.spectrum ? `<h5>SPECTRUM · 400-950 NM</h5><canvas width="520" height="40"></canvas><div class="sp">${esc(d.spectrum.note)} <em>${esc(d.spectrum.botch)}</em></div>` : ''}<h5>MADE OF</h5><div>${esc(d.made)}</div><h5>READINGS</h5>${d.rows.map(([a, b]) => `<div class="row"><span>${esc(a)}</span><span>${esc(b)}</span></div>`).join('')}
      <p class="hub">${esc(d.hubert)}</p><p class="bot">${esc(d.botch)}</p>`;
    panel.scrollTop = 0; panel.style.display = 'block'; open = true;
    const cv = panel.querySelector('canvas');
    if (cv && d.spectrum) {                               // a rainbow with the absorption bands cut into it (red runs into infrared at the right)
      const g = cv.getContext('2d'), W = cv.width, H = cv.height, x = nm => (nm - 400) / 550 * W;
      for (let i = 0; i < W; i++) {
        const nm = 400 + i / W * 550, hue = 270 - Math.min(1, (nm - 400) / 300) * 270, light = nm > 700 ? Math.max(14, 50 - (nm - 700) / 6) : 50;
        g.fillStyle = `hsl(${hue}, 85%, ${light}%)`; g.fillRect(i, 0, 1, H);
      }
      for (const [nm, k] of d.spectrum.lines) { g.fillStyle = `rgba(4,6,14,${0.35 + k * 0.6})`; const w = 4 + k * 10; g.fillRect(x(nm) - w / 2, 0, w, H); }
    }
  }
  function note(text) {
    panel.innerHTML = `<div>${esc(text)}</div>`;
    panel.style.display = 'block'; open = false; msgT = 2.2;
  }
  function hide() { job = null; open = false; msgT = 0; panel.style.display = 'none'; ring.style.display = 'none'; }

  const api = {
    onScan: null, onSeen: null,
    bodies() { const c = cat(); return [c.planet, ...c.moons].map((d, k) => ({ real: d.real, name: d.name, seen: has(k - 1) })); },   // this planet first (index -1)
    applyNames() { cat().moons.forEach((m, i) => { if (has(i) && i < vistas.moonCount) vistas.setMoonName(i, m.real); }); },   // after a planet is (re)built
    label(i) { return has(i) ? cat().moons[i].real : `MOON ${i + 1}/${vistas.moonCount}`; },
    planet(name) { const c = CATALOG[name]; return c && { nick: c.planet.name, real: c.planet.real, scanned: seen.has(name === 'neptune' ? -1 : `${name}:-1`) }; },   // for Botch's system map
    hide,
    get scanning() { return !!job; },
    get isOpen() { return open; },
    get seen() { return found().length; },
    toggle() {
      if (job || open) { hide(); audio.click(); return; }
      const i = pick();
      if (i === -2) { audio.click(); note('Nothing in the scanner. Point the ship at something.'); return; }
      panel.style.display = 'none'; msgT = 0;
      job = { i, t: 0, dur: has(i) ? 0.7 : 1.9 };
      audio.ping();
    },
    update(dt) {
      if (msgT > 0) { msgT -= dt; if (msgT <= 0) panel.style.display = 'none'; }
      if (!job) return;
      job.t += dt;
      if (job.t < job.dur) return;
      const i = job.i; job = null; ring.style.display = 'none';
      seen.add(key(i));
      if (i >= 0) vistas.setMoonName(i, cat().moons[i].real);
      try { localStorage.setItem(SAVE, JSON.stringify([...seen])); } catch { /* not saved: fine */ }
      audio.chirp();
      show(i);
      api.onScan?.(i); api.onSeen?.();
    },
    overlay() {                                           // the sweep ring round the target
      if (!job) return;
      world(job.i, tgt);
      v.copy(tgt).project(camera);
      if (v.z >= 1) { ring.style.display = 'none'; return; }
      const dist = tgt.distanceTo(camera.position);
      const ang = job.i < 0 ? 2 * Math.asin(Math.min(1, 1 / vistas.dist)) : vistas.moonView(job.i).angle;
      const px = innerHeight / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
      const r = THREE.MathUtils.clamp(Math.tan(ang / 2) * px + 12, 34, Math.min(innerWidth, innerHeight) * 0.42);
      const len = 2 * Math.PI * r, k = Math.min(1, job.t / job.dur);
      ring.style.display = 'block';
      ring.style.transform = `translate(${(v.x + 1) / 2 * innerWidth}px, ${(1 - v.y) / 2 * innerHeight}px)`;
      circles.forEach(c => c.setAttribute('r', r));
      circles[1].setAttribute('stroke-dasharray', `${len * k} ${len}`);
      circles[1].setAttribute('transform', 'rotate(-90)');
      label.style.top = `${r + 7}px`;
      void dist;
    }
  };
  return api;
}
