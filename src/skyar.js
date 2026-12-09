// AR on the glass at a planet: the Sun, the other planets, this planet and its moons, marked like the old SOL bracket.
// The brackets are depth-tested sprites, so they only show through the windows. Anything off screen gets an arrow
// on the edge of the view pointing the way. One switch turns it all on or off (I, or AR on the flight bar).
// The planets sit where they really are today (circular orbits, good to a few degrees), turned so the Sun stays
// where the game puts it.
import * as THREE from 'three';

const CYAN = '#7fe9ff', AMBER = '#ffd36b', MOON = '#bfeaff';
const SAVE = 'saucer.ar.v2';            // v2: starts on again
const ROW = 40;                                     // canvas px between label rows (512 x 256 layout)
const ROWS = [0, 1, -1, 2, -2];
const THIN = (px, wt = 200) => `${wt} ${px}px "Helvetica Neue", "Avenir Next", "Segoe UI", sans-serif`;

// mean longitude at J2000 (deg), daily motion (deg/day), distance (AU)
export const ORBITS = {
  mercury: [252.25, 4.09233, 0.387], venus: [181.98, 1.60213, 0.723], earth: [100.46, 0.98561, 1], mars: [355.43, 0.52403, 1.524],
  jupiter: [34.40, 0.08309, 5.203], saturn: [49.94, 0.03346, 9.537], uranus: [313.23, 0.01173, 19.19], neptune: [304.88, 0.005981, 30.07]
};
const INNER = ['mercury', 'venus', 'earth', 'mars'];          // within 2° of the Sun from out here: dots, not labels
const OUTER = ['jupiter', 'saturn', 'uranus', 'neptune'];   // minus the one we're at

export function helio(name, days) {
  const [L0, n, a] = ORBITS[name], L = THREE.MathUtils.degToRad(L0 + n * days);
  return new THREE.Vector3(Math.cos(L) * a, Math.sin(L) * a, 0);   // ecliptic: x to the equinox, z to ecliptic north
}

export const SKY_DAYS = (Date.UTC(2026, 10, 24) - Date.UTC(2000, 0, 1, 12)) / 864e5;   // the sky's date: 24 Nov 2026

export function makeSkyAR({ vistas, camera, space, scene, scan, ship, home = 'neptune' }) {
  // the front window's outline, in ship space: the arrows sit on its frame as you see it from where you stand
  const FW = ship.panes[0], rim = [];
  for (let i = 0; i <= 8; i++) {
    const a = FW.a0 + (FW.a1 - FW.a0) * i / 8, s = FW.s0 + (FW.s1 - FW.s0) * i / 8;
    rim.push(ship.shell(a, FW.s0), ship.shell(a, FW.s1), ship.shell(FW.a0, s), ship.shell(FW.a1, s));
  }
  // the top edge itself, a little inside the glass, rounded corners included (they drop the edge near the sides)
  const topRim = [], RW = ship.window.R, RC = 0.9;
  for (let i = 0; i <= 40; i++) {
    const a = FW.a0 + (FW.a1 - FW.a0) * i / 40, dx = Math.min(a - FW.a0, FW.a1 - a) * RW;
    const drop = dx < RC ? RC - Math.sqrt(Math.max(0, RC * RC - (RC - dx) ** 2)) : 0;
    topRim.push(ship.shell(a, FW.s1 - 0.14 - drop));
  }
  let topPts = [];
  const topAt = (x) => {                                     // screen y of the glass's top edge at screen x
    if (!topPts.length) return -Infinity;
    if (x <= topPts[0].x) return topPts[0].y;
    for (let i = 1; i < topPts.length; i++) if (x <= topPts[i].x) { const A = topPts[i - 1], Bp = topPts[i], k = (x - A.x) / Math.max(1e-6, Bp.x - A.x); return A.y + (Bp.y - A.y) * k; }
    return topPts[topPts.length - 1].y;
  };
  const ledge = new THREE.Vector3(0, 1.3, -4.2);          // cockpit space: the console's instrument ledge, straight ahead
  const rw = new THREE.Vector3(), rc = new THREE.Vector3();
  // the glass you can see: the window's outline on screen (a side that wraps past you opens to the screen edge),
  // down to the console ledge, inside the safe area
  function windowBox(vw, vh, safe) {
    let l = Infinity, r = -Infinity, t = Infinity, openL = false, openR = false, any = false;
    for (const p of rim) {
      ship.group.localToWorld(rw.copy(p));
      rc.copy(rw).sub(camera.position).applyQuaternion(camQ);
      if (rc.z > -0.05) { if (rc.x < 0) openL = true; else openR = true; continue; }
      rw.project(camera); any = true;
      const x = (rw.x + 1) / 2 * vw, y = (1 - rw.y) / 2 * vh;
      l = Math.min(l, x); r = Math.max(r, x); t = Math.min(t, y);
    }
    if (!any) { topPts = []; return safe; }
    topPts = [];
    for (const p of topRim) {
      ship.group.localToWorld(rw.copy(p));
      if (rc.copy(rw).sub(camera.position).applyQuaternion(camQ).z > -0.05) continue;
      rw.project(camera); topPts.push({ x: (rw.x + 1) / 2 * vw, y: (1 - rw.y) / 2 * vh });
    }
    topPts.sort((p1, p2) => p1.x - p2.x);
    let b = safe.b;
    ship.cockpit.localToWorld(rw.copy(ledge));
    if (rc.copy(rw).sub(camera.position).applyQuaternion(camQ).z < 0) { rw.project(camera); b = Math.min(b, (1 - rw.y) / 2 * vh - 10); }
    const box = { l: openL ? safe.l : Math.max(safe.l, l + 12), r: openR ? safe.r : Math.min(safe.r, r - 12), t: Math.max(safe.t, t + 12), b: Math.max(safe.t + 140, b) };
    return box.r - box.l > 220 ? box : safe;
  }
  let on = true;
  try { on = localStorage.getItem(SAVE) !== '0'; } catch { /* private window */ }

  // ---------- where the planets are, seen from here, in the system frame (the Sun at space.sunDir) ----------
  const days = SKY_DAYS;
  const S = space.sunDir.clone().normalize();
  const N = space.skyDir(18, 66.5607); N.addScaledVector(S, -N.dot(S)).normalize();   // the ecliptic pole, square to the Sun
  const W = new THREE.Vector3().crossVectors(N, S);
  function planetsFrom(home) {                            // the other planets, seen from `home`
    const here = helio(home, days);
    const s = here.clone().negate().normalize(), n = new THREE.Vector3(0, 0, 1), w = new THREE.Vector3().crossVectors(n, s);
    const toGame = (v) => new THREE.Vector3().addScaledVector(S, v.dot(s)).addScaledVector(N, v.dot(n)).addScaledVector(W, v.dot(w)).normalize();
    return [...INNER, ...OUTER.filter(o => o !== home)].map(name => {
      const rel = helio(name, days).sub(here);
      return { name, dir: toGame(rel), au: rel.length(), inner: INNER.includes(name) };
    });
  }

  // ---------- the brackets (canvas sprites, drawn at 2x like the window HUD) ----------
  const root = new THREE.Group(); root.visible = false; scene.add(root);
  function bracket(col, size = 1, dot = false) {
    const c = document.createElement('canvas'); c.width = 1024; c.height = 512;
    const g = c.getContext('2d'), tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: true, depthWrite: false, sizeAttenuation: false, blending: THREE.AdditiveBlending }));
    sp.center.set(64 / 512, 0.5); sp.scale.set(0.34 * size, 0.17 * size, 1); sp.userData.size = size; sp.renderOrder = 10; sp.layers.set(1);
    root.add(sp);
    const m = { sp, text: null, col };
    m.row = 0;
    m.draw = (name, sub, row = m.row) => {
      const key = name + '|' + sub + '|' + row;
      if (key === m.text) return;
      m.text = key; m.row = row;
      g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, 1024, 512); g.setTransform(2, 0, 0, 2, 0, 0);
      const x = 64, y = 128, ly = y + row * ROW, r = dot ? 7 : 20, k = dot ? 4 : 8;
      const paint = () => {
        if (dot) { g.beginPath(); g.moveTo(x, y - r); g.lineTo(x + r, y); g.lineTo(x, y + r); g.lineTo(x - r, y); g.closePath(); g.stroke(); return; }
        for (const [dx, dy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
          g.beginPath(); g.moveTo(x + dx * r, y + dy * (r - k)); g.lineTo(x + dx * r, y + dy * r); g.lineTo(x + dx * (r - k), y + dy * r); g.stroke();
        }
        g.beginPath(); g.arc(x, y, 1.6, 0, 7); g.fill();
        g.beginPath(); g.moveTo(x + r + 6, y); g.lineTo(x + r + 22, ly); g.lineTo(x + r + 34, ly); g.stroke();
        g.letterSpacing = '7px'; g.font = THIN(28, 100); g.fillText(name, x + r + 42, ly + 2);
        if (sub) { g.letterSpacing = '3px'; g.font = THIN(14, 200); g.globalAlpha *= 0.7; g.fillText(sub, x + r + 43, ly + 26); }
      };
      g.strokeStyle = col; g.fillStyle = col; g.lineWidth = dot ? 1.2 : 0.8;
      g.globalAlpha = 0.45; g.shadowColor = col; g.shadowBlur = 9; paint();
      g.globalAlpha = 1; g.shadowBlur = 0; paint();
      g.letterSpacing = '0px';
      tex.needsUpdate = true;
    };
    return m;
  }

  // ---------- the arrows on the edge of the view ----------
  const st = document.createElement('style');
  st.textContent = `
  .ar-edge { position: fixed; inset: 0; pointer-events: none; z-index: 5; display: none; }
  html.photo-on .ar-edge { display: none !important; }
  .ar-edge div { position: absolute; left: 0; top: 0; display: flex; align-items: center; gap: 6px; white-space: nowrap; font: 300 11px "Helvetica Neue", "Avenir Next", Arial, sans-serif; letter-spacing: .16em; text-shadow: 0 0 6px currentColor, 0 1px 2px #000; }
  .ar-edge svg { flex: none; overflow: visible; filter: drop-shadow(0 0 3px currentColor); }
  .ar-edge .r { flex-direction: row-reverse; }`;
  document.head.appendChild(st);
  const edge = document.createElement('div'); edge.className = 'ar-edge'; document.body.appendChild(edge);
  function arrow(col) {
    const el = document.createElement('div'); el.style.color = col;
    el.innerHTML = '<svg width="14" height="14" viewBox="-7 -7 14 14"><path d="M-4 -6 L6 0 L-4 6 L-1.5 0 Z" fill="currentColor"/></svg><span></span>';
    edge.appendChild(el);
    return { el, svg: el.firstChild, label: el.lastChild };
  }

  // ---------- the targets ----------
  const T = [];
  const add = (kind, col, size, dot, extra) => { const t = { kind, m: bracket(col, size, dot), a: dot ? null : arrow(col), pos: new THREE.Vector3(), name: '', sub: '', ...extra }; T.push(t); return t; };
  add('sun', AMBER, 1.05, false);
  add('home', CYAN, 1, false);
  let moonT = [], planetT = [], homeName = null;
  const drop = (list) => { for (const m of list) { root.remove(m.m.sp); m.m.sp.material.map.dispose(); m.m.sp.material.dispose(); m.a?.el.remove(); T.splice(T.indexOf(m), 1); } };
  function setHome(name) {                                // a new planet: the others move in the sky
    drop(planetT); homeName = name;
    planetT = planetsFrom(name).map(p => add('planet', CYAN, p.inner ? 1 : 0.9, p.inner, { p }));
  }
  setHome(home);

  // what the crew calls another planet: its real name once scanned, Botch's once they've been there (sysmap.js keeps the list)
  function crewName(n) {
    const p = scan.planet?.(n);
    if (p?.scanned) return p.real;
    let been = false; try { been = (JSON.parse(localStorage.getItem('saucer.places.v1') || '{}').seen || []).includes(n); } catch { /* private window */ }
    return p && been ? p.nick : 'PLANET';
  }
  const inv = new THREE.Quaternion(), d = new THREE.Vector3(), q = new THREE.Vector3(), camQ = new THREE.Quaternion();
  const R = 470;
  let lastText = -1, count = -1;
  function place(t) {
    if (t.kind === 'sun') { t.pos.copy(vistas.sunNow).multiplyScalar(R); t.name = 'SOL'; t.sub = 'STAR · 4 SMALL PLANETS CLOSE IN'; }
    else if (t.kind === 'planet') {
      t.pos.copy(t.p.dir).applyQuaternion(inv).multiplyScalar(R);
      t.name = crewName(t.p.name); t.sub = `${t.p.au.toFixed(1)} AU`;
    } else if (t.kind === 'home') {
      t.pos.copy(vistas.planetWorld());
      const seen = scan.bodies()[0].seen;
      t.name = seen ? scan.bodies()[0].real : 'PLANET'; t.sub = `${Math.round(Math.max(0, vistas.dist - 1) * vistas.km / 1000).toLocaleString('en-US')} THOUSAND KM`;
    } else {
      vistas.moonWorld(t.i, t.pos);
      t.name = scan.label(t.i); t.sub = `${Math.round(vistas.moonView(t.i).km).toLocaleString('en-US')} KM`;
      t.hidden = vistas.moonHidden(t.i);
    }
    if (t.kind === 'sun' || t.kind === 'planet') t.pos.add(camera.position);   // directions, from the eye; the rest are world positions
  }
  // brackets on a body sit just in front of it (its middle is behind its own surface and the depth test would hide it)
  function front(tg) {
    const dist = tg.pos.distanceTo(camera.position);
    let r = 0;
    if (tg.kind === 'home') r = dist / Math.max(1.0001, vistas.dist);
    else if (tg.kind === 'moon') r = dist * Math.tan(vistas.moonView(tg.i).angle / 2);
    tg.m.sp.position.copy(tg.pos).lerp(camera.position, Math.min(0.98, (r * 1.15) / dist));
  }

  function update(t, hidden) {                              // hidden: photo mode or the chase camera (AR is on the cabin glass)
    const show = on && vistas.on && !hidden;
    root.visible = show; edge.style.display = show ? 'block' : 'none';
    if (!show) return;
    if (vistas.name && vistas.name !== homeName) { setHome(vistas.name); count = -1; }
    if (count !== vistas.moonCount) {                         // a new planet: one target per moon
      drop(moonT);
      count = vistas.moonCount;
      moonT = Array.from({ length: count }, (_, i) => add('moon', MOON, 0.9, false, { i }));
    }
    inv.copy(vistas.quat).invert();
    const redraw = t - lastText > 0.25; if (redraw) lastText = t;
    camera.updateMatrixWorld();
    camQ.copy(camera.quaternion).invert();
    const vw = innerWidth, vh = innerHeight, M = 26;
    const B = windowBox(vw, vh, { l: M, r: vw - M, t: 92, b: vh - 122 });   // between the readouts at the top and the bars at the bottom
    const edges = [], tags = [];
    for (const tg of T) {
      place(tg);
      if (tg.kind === 'moon' || tg.kind === 'home') front(tg); else tg.m.sp.position.copy(tg.pos);
      // the planet itself only gets a bracket while it's small in the window; a moon behind it gets none
      tg.m.sp.visible = !tg.hidden && !(tg.kind === 'home' && vistas.dist < 8);
      d.copy(tg.pos).sub(camera.position).applyQuaternion(camQ);   // camera space: -z ahead
      q.copy(tg.m.sp.position).project(camera);
      const sx = (q.x + 1) / 2 * vw, sy = (1 - q.y) / 2 * vh;
      const onScreen = d.z < 0 && Math.abs(q.x) < 0.97 && Math.abs(q.y) < 0.94;
      const inside = onScreen && sx > B.l && sx < B.r && sy > B.t && sy < B.b;   // in the window: the bracket says it all
      if (onScreen && tg.m.sp.visible) tags.push({ tg, sx, sy });
      else if (tg.m.text === null) tg.m.draw(tg.name, tg.sub, 0);
      if (!tg.a) continue;
      if (inside) { tg.a.el.style.display = 'none'; continue; }
      let ax = d.x, ay = d.y;
      if (Math.hypot(ax, ay) < 1e-6) ay = -1;                 // dead behind: point down
      edges.push({ tg, ang: Math.atan2(ay, ax) });
    }
    // labels that would overlap move up or down a row (a leader line keeps them on their bracket); first come, first served
    const P11 = camera.projectionMatrix.elements[5], kept = [];
    for (const { tg, sx, sy } of tags) {
      if (!tg.a) { tg.m.draw('', '', 0); continue; }          // the small inner planets: a dot, no words
      const k = tg.m.sp.userData.size * 0.17 * P11 * vh / 2 / 256;   // screen px per canvas px
      const x0 = sx + 60 * k, x1 = x0 + Math.max(tg.name.length * 23, tg.sub.length * 12) * k + 8;
      let row = tg.m.row, best = null;
      for (const r of [tg.m.row, ...ROWS]) {
        const y0 = sy + (r * ROW - 26) * k, y1 = sy + (r * ROW + 32) * k;
        if (!kept.some(o => x0 < o.x1 && x1 > o.x0 && y0 < o.y1 && y1 > o.y0)) { best = { x0, x1, y0, y1 }; row = r; break; }
      }
      if (!best) { row = 0; best = { x0, x1, y0: sy - 26 * k, y1: sy + 32 * k }; }
      kept.push(best);
      if (redraw || row !== tg.m.row || tg.m.text === null) tg.m.draw(tg.name, tg.sub, row);
    }
    // arrows on the frame of the front window (or of the view, when the window isn't in front of you)
    const top = B.t, bot = B.b, left = B.l, right = B.r, cx0 = (left + right) / 2, cy0 = (top + bot) / 2, hw = (right - left) / 2, hh = (bot - top) / 2;
    const sides = { l: [], r: [], t: [], b: [] };
    for (const e of edges) {
      const cx = Math.cos(e.ang), cy = -Math.sin(e.ang);       // screen y runs down
      const k = Math.min(hw / Math.max(1e-6, Math.abs(cx)), hh / Math.max(1e-6, Math.abs(cy)));
      e.x = cx0 + cx * k; e.y = cy0 + cy * k;
      const a = e.tg.a;
      a.el.style.display = 'flex';
      a.label.textContent = e.tg.name;
      a.svg.style.transform = `rotate(${-e.ang}rad)`;
      a.el.style.opacity = e.tg.hidden ? 0.45 : 1;
      e.w = a.el.offsetWidth;
      const onSide = Math.abs(cx) * hh >= Math.abs(cy) * hw;
      sides[onSide ? (cx < 0 ? 'l' : 'r') : (cy < 0 ? 't' : 'b')].push(e);
    }
    const spread = (list, key, gap, lo, hi) => {          // keep order along the edge, push neighbours apart, stay inside [lo, hi]
      list.sort((a, b) => a[key] - b[key]);
      for (let i = 1; i < list.length; i++) list[i][key] = Math.max(list[i][key], list[i - 1][key] + gap(list[i - 1], list[i]));
      const over = list.length ? list[list.length - 1][key] - hi : 0;
      if (over > 0) for (let i = list.length - 1; i >= 0; i--) list[i][key] = Math.max(lo, i === list.length - 1 ? hi : Math.min(list[i][key], list[i + 1][key] - gap(list[i], list[i + 1])));
    };
    spread(sides.l, 'y', () => 18, top, bot); spread(sides.r, 'y', () => 18, top, bot);
    for (const e of [...sides.t, ...sides.b]) e.x -= e.w / 2;     // centred on their direction
    spread(sides.t, 'x', (a) => a.w + 14, left, right); spread(sides.b, 'x', (a) => a.w + 14, left, right);
    for (const e of sides.t) e.x += e.w / 2; for (const e of sides.b) e.x += e.w / 2;
    for (const [key, list] of Object.entries(sides)) { let prevY = -Infinity; for (const e of list) {
      const a = e.tg.a, rt = key === 'r';
      a.el.classList.toggle('r', rt);
      const x = rt ? e.x - e.w : key === 'l' ? e.x : e.x - e.w / 2;
      const px = Math.min(right - e.w, Math.max(left, x));
      // never above the glass: follow its curved top edge (the arrow's whole label must fit under it)
      const under = Math.max(topAt(px), topAt(px + e.w)) + 16;
      let py = Math.max(e.y, under);
      if (key === 'l' || key === 'r') { py = Math.max(py, prevY + 18); prevY = py; }   // pushed down: keep the stack apart
      a.el.style.transform = `translate(${Math.round(px)}px, ${Math.round(Math.min(bot, py) - 7)}px)`;
    } }
  }

  return {
    update,
    get on() { return on; },
    toggle(v = !on) { on = v; try { localStorage.setItem(SAVE, on ? '1' : '0'); } catch { /* private window */ } },
    hide() { root.visible = false; edge.style.display = 'none'; }
  };
}
