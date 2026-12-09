// Botch's system map: the Sun and the eight planets where they really are today (24 Nov 2026), distances squeezed
// (square root of the real ones, or the inner four would sit inside the Sun). Botch is the pilot, so the map is his:
// it lives on his desk screen (click it, the MAP button or J) and the jump is his. Labels follow what the crew knows:
// a planet nobody has been to is "PLANET ?", one they've been to wears Botch's name, and once scanned, Hubert's real name.
import { ORBITS, helio, SKY_DAYS } from './skyar.js';

const ORDER = ['mercury', 'venus', 'earth', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune'];
const HAND = '"Bradley Hand", "Segoe Print", "Marker Felt", cursive';
const UIF = '"Helvetica Neue", "Avenir Next", Arial, sans-serif';
const ACC = '#c9a7ff';                    // Botch's purple (his side of the console)
const SAVE = 'saucer.places.v1';          // { seen: [...planets visited], last: 'uranus' }
const MAXA = Math.sqrt(ORBITS.neptune[2]);

// Botch on the planets he can't fly to yet (in his voice; nobody knows their names)
const NOT_YET = {
  mercury: 'Too close to the Sun. My feelers curl just looking at it.',
  venus: 'Not that one. It has a bad feeling about it. I have a bad feeling about it.',
  earth: "That's where the TV comes from. We do NOT just drop in.",
  mars: 'Small and red. Like a warning light. Not yet.',
  jupiter: "Too big. I'd need to stretch first.",
  saturn: 'The one with the hat. Hubert is still working out the hat.'
};

function places() {
  try { const p = JSON.parse(localStorage.getItem(SAVE) || '{}'); return { seen: Array.isArray(p.seen) ? p.seen : [], last: p.last || null }; } catch { return { seen: [], last: null }; }
}

export function makeSysMap({ scan, audio, ready, canJump = () => true, onJump = () => {} }) {
  const pos = {};                          // map position of each planet: unit circle scaled by sqrt(distance)
  for (const n of ORDER) { const v = helio(n, SKY_DAYS), a = Math.sqrt(ORBITS[n][2]) / MAXA, L = Math.atan2(v.y, v.x); pos[n] = { r: a, x: Math.cos(L) * a, y: Math.sin(L) * a }; }
  let here = null, sel = null, hover = null, note = '';

  const label = (n) => {                   // what the crew calls it
    const p = scan.planet(n), seen = places().seen.includes(n) || n === here;
    if (p && p.scanned) return { main: p.real, nick: p.nick };
    if (p && seen) return { main: p.nick, nick: null };
    return { main: 'PLANET ?', nick: null };
  };
  const au = (a, b) => helio(a, SKY_DAYS).distanceTo(helio(b, SKY_DAYS));

  // ---------- the full-screen map ----------
  const st = document.createElement('style');
  st.textContent = `
  .smap { position: fixed; inset: 0; z-index: 60; display: none; place-items: center; background: rgba(5,4,10,.8); font: 600 12px ${UIF}; letter-spacing: .08em; color: #e9e2ff; }
  .smap.on { display: grid; }
  .smap-box { position: relative; width: min(1060px, calc(100vw - 32px)); max-height: calc(100vh - 32px); box-sizing: border-box; display: grid; grid-template-columns: 1fr 260px; gap: 14px; padding: 14px;
    background: #0d0f1e; border: 1px solid ${ACC}66; border-radius: 10px; box-shadow: 0 20px 60px rgba(0,0,0,.6); }
  .smap-top { grid-column: 1 / -1; display: flex; align-items: center; gap: 12px; }
  .smap-top b { color: ${ACC}; border: 1px solid ${ACC}99; background: ${ACC}22; border-radius: 11px; padding: 4px 10px; font-weight: 600; }
  .smap-top span { flex: 1; opacity: .6; font-weight: 500; }
  .smap .x { width: 26px; height: 26px; padding: 0; border-radius: 50%; border: 1px solid ${ACC}99; background: transparent; color: #e9e2ff; font: 400 17px/1 system-ui, sans-serif; cursor: pointer; }
  .smap .x:hover { background: ${ACC}33; }
  .smap canvas { width: 100%; aspect-ratio: 1 / 1; max-height: calc(100vh - 110px); object-fit: contain; display: block; cursor: default; border-radius: 6px; background: #06060c; }
  .smap-side { display: flex; flex-direction: column; gap: 10px; min-width: 0; }
  .smap-side h3 { margin: 4px 0 0; font: 600 20px ${UIF}; letter-spacing: .12em; color: #ffd36b; }
  .smap-side .nick { margin: -4px 0 0; font: 17px/1.2 ${HAND}; color: #f4ecd6; letter-spacing: 0; }
  .smap-side .row { display: flex; justify-content: space-between; font-weight: 500; opacity: .8; }
  .smap-side .go { margin-top: 4px; padding: 13px 0; border: 0; border-radius: 8px; background: #ffd36b; color: #15121c; font: 700 14px ui-monospace, Menlo, monospace; letter-spacing: .16em; cursor: pointer; }
  .smap-side .go:hover { background: #ffe39a; } .smap-side .go[hidden] { display: none; }
  .smap-side .bot { margin: 4px -2px 0; padding: 8px 11px; background: #f4ecd6; color: #1c2238; transform: rotate(-1.2deg); font: 16px/1.25 ${HAND}; letter-spacing: 0; }
  .smap-side .bot:empty { display: none; }
  .smap-side .tip { margin-top: auto; opacity: .45; font-weight: 500; line-height: 1.5; }
  @media (max-width: 720px) { .smap-box { grid-template-columns: 1fr; } }`;
  document.head.appendChild(st);
  const el = document.createElement('div'); el.className = 'smap'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', "Botch's system map");
  el.innerHTML = `<div class="smap-box"><div class="smap-top"><b>BOTCH · SYSTEM MAP</b><span>DISTANCES SQUEEZED · WHERE EVERYTHING IS TODAY</span><button class="x" aria-label="Close" title="Close (Esc)">×</button></div>
    <canvas width="1200" height="1200"></canvas>
    <div class="smap-side"><h3></h3><div class="nick"></div><div class="row"><span>FROM HERE</span><span class="d"></span></div>
      <button class="go">JUMP</button><div class="bot"></div><div class="tip">CLICK A PLANET · ESC CLOSES</div></div></div>`;
  document.body.appendChild(el);
  const $ = s => el.querySelector(s), cv = $('canvas'), g = cv.getContext('2d');
  const W = cv.width, C = W / 2, R = W * 0.44;
  const toPx = (n) => [C + pos[n].x * R, C - pos[n].y * R];

  function drawBig(t = performance.now() / 1000) {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#06060c'; g.fillRect(0, 0, W, W);
    // the orbits: thin pen circles, the Kuiper belt a dotted wash outside Neptune
    g.strokeStyle = 'rgba(201,167,255,.18)'; g.lineWidth = 1.5;
    for (const n of ORDER) { g.beginPath(); g.arc(C, C, pos[n].r * R, 0, 7); g.stroke(); }
    g.setLineDash([2, 9]); g.strokeStyle = 'rgba(201,167,255,.12)';
    for (const k of [1.06, 1.12]) { g.beginPath(); g.arc(C, C, R * k, 0, 7); g.stroke(); }
    g.setLineDash([]);
    // the Sun
    const sg = g.createRadialGradient(C, C, 0, C, C, 46); sg.addColorStop(0, '#fff6dd'); sg.addColorStop(.3, '#ffd36b'); sg.addColorStop(1, 'rgba(255,180,80,0)');
    g.fillStyle = sg; g.beginPath(); g.arc(C, C, 46, 0, 7); g.fill();
    g.font = `600 22px ${UIF}`; g.fillStyle = '#ffd36b'; g.textAlign = 'center'; g.fillText('SOL', C, C + 68);
    // the jump line from here to the picked planet
    if (here && sel && sel !== here) {
      const [x0, y0] = toPx(here), [x1, y1] = toPx(sel);
      g.setLineDash([14, 10]); g.lineDashOffset = -t * 40; g.strokeStyle = ready.includes(sel) ? '#ffd36b' : 'rgba(201,167,255,.4)'; g.lineWidth = 3;
      g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); g.setLineDash([]);
    }
    for (const n of ORDER) {
      const [x, y] = toPx(n), ok = ready.includes(n), big = ['jupiter', 'saturn', 'uranus', 'neptune'].includes(n), rad = big ? 13 : 7;
      g.globalAlpha = ok ? 1 : .45;
      if (n === sel || n === hover) { g.strokeStyle = n === sel ? '#ffd36b' : ACC; g.lineWidth = 3; g.beginPath(); g.arc(x, y, rad + 11, 0, 7); g.stroke(); }
      g.fillStyle = ok ? '#8fdcff' : '#9a93b8'; g.beginPath(); g.arc(x, y, rad, 0, 7); g.fill();
      if (n === 'saturn') { g.strokeStyle = '#9a93b8'; g.lineWidth = 3; g.beginPath(); g.ellipse(x, y, rad * 2, rad * .6, -.4, 0, 7); g.stroke(); }
      if (ORDER.indexOf(n) >= 4 || n === sel || n === hover) {       // the inner four only get a label when you point at them
        const L = label(n), dx = x > W - 300 ? -1 : x < 300 ? 1 : x > C ? 1 : -1;   // near the edge the label goes inward
        g.textAlign = dx > 0 ? 'left' : 'right';
        g.font = `600 22px ${UIF}`; g.fillStyle = ok ? '#e9e2ff' : '#9a93b8'; g.fillText(L.main, x + dx * (rad + 16), y + 7);
        if (L.nick) { g.font = `22px ${HAND}`; g.fillStyle = '#f4ecd6'; g.fillText(L.nick, x + dx * (rad + 16), y + 34); }
      }
      g.globalAlpha = 1;
    }
    // the ship: a little saucer on the planet we're at
    if (here) {
      const [x, y] = toPx(here);
      g.save(); g.translate(x, y - 34 + Math.sin(t * 2.4) * 3);
      g.fillStyle = '#ffd36b'; g.beginPath(); g.ellipse(0, 0, 18, 6, 0, 0, 7); g.fill(); g.beginPath(); g.ellipse(0, -4, 8, 6, 0, Math.PI, 0); g.fill();
      g.restore();
      g.font = `21px ${HAND}`; g.fillStyle = '#ffd36b'; g.textAlign = 'center'; g.fillText("we're here", x, y - 52);
    }
    g.textAlign = 'left';
  }

  function side() {
    if (!sel) { $('h3').textContent = 'PICK A PLANET'; $('.nick').textContent = ''; $('.row').style.visibility = 'hidden'; $('.go').hidden = true; $('.bot').textContent = note; return; }
    const L = label(sel), ok = ready.includes(sel);
    $('h3').textContent = L.main; $('.nick').textContent = L.nick || '';
    $('.row').style.visibility = sel === here ? 'hidden' : 'visible';
    $('.row .d').textContent = here ? `${au(here, sel).toFixed(1)} AU` : '';
    const go = ok && sel !== here && canJump();
    $('.go').hidden = !go;
    $('.bot').textContent = sel === here ? "We're here. Look out the window." : !ok ? NOT_YET[sel] || 'Not yet.' : !canJump() ? 'Not now. André has a list.' : '';
  }
  function pickAt(e) {
    const b = cv.getBoundingClientRect(), s = Math.min(b.width, b.height) / W;
    const ox = b.left + (b.width - W * s) / 2, oy = b.top + (b.height - W * s) / 2;
    const mx = (e.clientX - ox) / s, my = (e.clientY - oy) / s;
    let best = null, bd = 44;
    for (const n of ORDER) { const [x, y] = toPx(n), d = Math.hypot(mx - x, my - y); if (d < bd) { bd = d; best = n; } }
    return best;
  }
  let raf = 0;
  const loop = () => { drawBig(); raf = el.classList.contains('on') ? requestAnimationFrame(loop) : 0; };
  function open(at) {
    here = at; sel = null; note = 'Pick one. I fly, Hubert does the maths.';
    el.classList.add('on'); side(); if (!raf) loop();
  }
  function close() { el.classList.remove('on'); }
  el.addEventListener('pointerdown', e => e.stopPropagation());
  el.addEventListener('pointermove', e => { if (e.target !== cv) return; const n = pickAt(e); if (n !== hover) { hover = n; cv.style.cursor = n ? 'pointer' : 'default'; } });
  el.addEventListener('click', e => {
    if (e.target === el || e.target.closest('.x')) { close(); audio.click(); return; }
    if (e.target.closest('.go')) { const to = sel; close(); onJump(to); return; }
    if (e.target === cv) { const n = pickAt(e); if (n) { sel = n; audio.click(); side(); } }
  });
  const keyTrap = e => {                   // while it's open the keys belong to the map, not the ship
    if (!el.classList.contains('on')) return;
    e.stopImmediatePropagation();
    if (e.type === 'keydown' && (e.key === 'Escape' || e.code === 'KeyJ')) { close(); audio.click(); }
    if (e.type === 'keydown' && e.key === 'Enter' && sel && !$('.go').hidden) { const to = sel; close(); onJump(to); }
    e.preventDefault();
  };
  addEventListener('keydown', keyTrap, true); addEventListener('keyup', keyTrap, true);

  // ---------- the small one on Botch's desk screen (1024 x 192 strip) ----------
  function drawMini(c, w, h, t, at = here) {
    const bg = c.createLinearGradient(0, 0, 0, h); bg.addColorStop(0, '#0d0f1e'); bg.addColorStop(1, '#06060c');
    c.fillStyle = bg; c.fillRect(0, 0, w, h);
    c.font = `600 22px ${UIF}`; const tw = c.measureText('SYSTEM MAP').width;
    c.fillStyle = ACC + '22'; c.strokeStyle = ACC + 'aa'; c.lineWidth = 1.5; c.beginPath(); c.roundRect(16, 14, tw + 28, 34, 17); c.fill(); c.stroke();
    c.fillStyle = ACC; c.fillText('SYSTEM MAP', 30, 39);
    c.font = `500 20px ${UIF}`; c.fillStyle = 'rgba(233,226,255,.55)'; c.fillText('TAP TO OPEN', 16, h - 24);
    const cx = w * 0.62, cy = h / 2, r = h * 0.46;
    c.strokeStyle = 'rgba(201,167,255,.25)'; c.lineWidth = 1;
    for (const n of ORDER) { c.beginPath(); c.arc(cx, cy, pos[n].r * r, 0, 7); c.stroke(); }
    c.fillStyle = '#ffd36b'; c.beginPath(); c.arc(cx, cy, 5, 0, 7); c.fill();
    for (const n of ORDER) {
      const x = cx + pos[n].x * r, y = cy - pos[n].y * r;
      c.fillStyle = ready.includes(n) ? '#8fdcff' : '#6d6788'; c.beginPath(); c.arc(x, y, n === at ? 6 : 3.5, 0, 7); c.fill();
      if (n === at) { c.strokeStyle = '#ffd36b'; c.lineWidth = 2; c.beginPath(); c.arc(x, y, 11 + Math.sin(t * 3) * 2, 0, 7); c.stroke(); }
    }
  }

  return {
    open, close, drawMini,
    get isOpen() { return el.classList.contains('on'); },
    visit(n) { const p = places(); if (!p.seen.includes(n)) p.seen.push(n); p.last = n; try { localStorage.setItem(SAVE, JSON.stringify(p)); } catch { /* private window */ } },
    get last() { return places().last; },
    au
  };
}
