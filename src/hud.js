// AR on the windows: the glass marks what's out there and shows a few live readouts.
//   markers: brackets + labels pinned to things in the sky (Sol, two neighbour stars, home galaxy).
//            They live in the space group, so they track through a barrel roll like real AR.
//   gauges:  thin cyan readouts drawn on the glass of each pane (speed, heading tape, hull, distance).
// Alarm mode turns everything red. Act 1 can pin an UNKNOWN marker to the incoming object.
import * as THREE from 'three';

const CYAN = '#7fe9ff', AMBER = '#ffd36b', RED = '#ff4a3a';

function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return { c, g: c.getContext('2d') }; }
const font = (px, wt = 500) => `${wt} ${px}px "Helvetica Neue", Arial, sans-serif`;

export function makeWindowHUD({ ship, space }) {
  const state = { alert: false, unknown: null };
  const all = [];

  // ---------- sky markers ----------
  function marker(name, sub, dir, col = CYAN, size = 1) {
    const { c, g } = canvas(1024, 256);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: true, depthWrite: false, sizeAttenuation: false, blending: THREE.AdditiveBlending });
    const sp = new THREE.Sprite(mat);
    sp.center.set(64 / 512, 0.5);                      // the bracket sits on the target
    sp.scale.set(0.34 * size, 0.085 * size, 1);
    sp.position.copy(dir).normalize().multiplyScalar(480);
    sp.renderOrder = 10; sp.layers.set(1);
    space.group.add(sp);
    const m = { sp, g, c, tex, name, sub, col };
    m.draw = (t = 0) => {
      const cl = state.alert ? RED : m.col;
      g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, 1024, 256);
      g.setTransform(2, 0, 0, 2, 0, 0);                              // draw at 2x: hairline strokes stay crisp
      const s = 20 + Math.sin(t * 2) * 1.5, x = 64, y = 64, k = 8;
      const paint = () => {
        for (const [dx, dy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
          g.beginPath(); g.moveTo(x + dx * s, y + dy * (s - k)); g.lineTo(x + dx * s, y + dy * s); g.lineTo(x + dx * (s - k), y + dy * s); g.stroke();
        }
        g.beginPath(); g.arc(x, y, 1.6, 0, 7); g.fill();
        g.beginPath(); g.moveTo(x + s + 6, y); g.lineTo(x + s + 40, y); g.stroke();
        g.letterSpacing = '7px'; g.font = '100 30px "Helvetica Neue", "Avenir Next", "Segoe UI", sans-serif';
        g.fillText(m.name, x + s + 48, y + 2);
        g.letterSpacing = '3px'; g.font = '200 15px "Helvetica Neue", "Avenir Next", "Segoe UI", sans-serif';
        g.globalAlpha *= 0.7; g.fillText(m.sub, x + s + 49, y + 28);
      };
      g.strokeStyle = cl; g.fillStyle = cl; g.lineWidth = 0.8;
      // glow pass: soft and dim, underneath
      g.globalAlpha = 0.45; g.shadowColor = cl; g.shadowBlur = 9; paint();
      // crisp pass on top
      g.globalAlpha = 1; g.shadowBlur = 0; paint();
      g.globalAlpha = 1; g.letterSpacing = '0px';
      tex.needsUpdate = true;
    };
    m.draw(); all.push(m);
    return m;
  }
  // From out here they only know there's a star with something going round it: no planet names yet.
  const sol = marker('SOL', 'STAR SYSTEM · 173 AU · 1 LIGHT-DAY', space.sunDir, AMBER, 1.1);
  // real positions (right ascension in hours, declination in degrees)
  marker('ALPHA CEN', '4.4 LY · TRIPLE STAR', space.skyDir(14.6601, -60.835));
  marker('SIRIUS', '8.6 LY · BINARY', space.skyDir(6.7525, -16.716));
  marker('ANDROMEDA', 'HOME · 2.5 MLY', space.skyDir(0.7123, 41.269), '#c9a7ff');   // dead behind the ship: we came from there
  void sol;
  const unknown = marker('UNKNOWN', '', new THREE.Vector3(0.3, -0.05, -1), RED, 1.2);
  unknown.sp.visible = false;

  // ---------- gauges on the glass ----------
  const R = ship.window.R, panes = ship.panes;
  const gauges = [];
  // ---------- holo readouts ----------
  // Flat, upright panels hanging in the air just inside the windows, facing the middle of the room.
  // No box, no background: thin glowing lines and light type, like the sky labels. Being flat and
  // upright, they keep their shape from wherever you look (nothing is bent onto the curved glass).
  const THIN = (px, wt = 200) => `${wt} ${px}px "Helvetica Neue", "Avenir Next", "Segoe UI", sans-serif`;
  function gauge(a, y, w, h, draw) {
    const W = 1024, H = Math.round(1024 * h / w);
    const { c, g } = canvas(W, H);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
    // hang just inside the curved glass at this height (the shell narrows toward the ceiling)
    const k = Math.min(1, (y + h / 2 - 1.55) / 1.7), r = 2.7 + 2.3 * Math.sqrt(1 - k * k) - 0.2;
    mesh.position.set(Math.sin(a) * r, y, Math.cos(a) * r);
    mesh.lookAt(0, y, 0);
    mesh.layers.set(1); mesh.renderOrder = 9;
    ship.group.add(mesh);
    const gg = { g, c, tex, draw, mesh };
    gauges.push(gg);
    return gg;
  }
  // draw a readout twice: a soft glow under a crisp hairline layer
  const glowDraw = (g, cl, paint) => {
    g.strokeStyle = cl; g.fillStyle = cl;
    g.globalAlpha = 0.5; g.shadowColor = cl; g.shadowBlur = 14; paint();
    g.globalAlpha = 1; g.shadowBlur = 0; paint();
  };
  const corners = (g, w, h, k = 26) => {
    for (const [x, y, dx, dy] of [[3, 3, 1, 1], [w - 3, 3, -1, 1], [w - 3, h - 3, -1, -1], [3, h - 3, 1, -1]]) {
      g.beginPath(); g.moveTo(x, y + dy * k); g.lineTo(x, y); g.lineTo(x + dx * k, y); g.stroke();
    }
  };
  const col = () => state.alert ? RED : CYAN;
  const D = THREE.MathUtils.degToRad;

  // all along the top of the front window, above the console screens
  gauge(Math.PI + D(40), 2.82, 0.8, 0.4, (g, w, h, t) => {          // left: velocity
    const v = 17 + Math.sin(t * 0.3) * 0.08;
    glowDraw(g, col(), () => {
      g.lineWidth = 2; corners(g, w, h);
      g.lineWidth = 3; g.globalAlpha *= 0.35; g.beginPath(); g.arc(h * 0.5, h * 0.55, h * 0.34, Math.PI * 0.75, Math.PI * 2.25); g.stroke();
      g.globalAlpha /= 0.35; g.beginPath(); g.arc(h * 0.5, h * 0.55, h * 0.34, Math.PI * 0.75, Math.PI * (0.75 + 1.5 * v / 30)); g.stroke();
      g.letterSpacing = '2px'; g.font = THIN(h * 0.24, 100); g.textAlign = 'center'; g.fillText(v.toFixed(1), h * 0.5, h * 0.62);
      g.letterSpacing = '6px'; g.font = THIN(h * 0.065, 300); g.fillText('KM/S', h * 0.5, h * 0.78);
      g.textAlign = 'left'; g.font = THIN(h * 0.075, 300); g.fillText('VELOCITY', h * 1.05, h * 0.3);
      g.letterSpacing = '4px'; g.font = THIN(h * 0.14, 100); g.fillText('DRIFT', h * 1.05, h * 0.52);
      g.font = THIN(h * 0.06, 300); g.globalAlpha *= 0.7; g.fillText('FOLD DRIVE IDLE', h * 1.05, h * 0.68);
    });
  });
  gauge(Math.PI, 3.02, 1.3, 0.16, (g, w, h, t) => {                // top centre: heading tape
    const hd = (t * 0.6) % 360;
    glowDraw(g, col(), () => {
      g.lineWidth = 2;
      for (let d = -60; d <= 60; d += 5) {
        const x = w / 2 + (d - (hd % 5)) * (w / 130), big = Math.round(hd + d) % 15 === 0;
        const a0 = g.globalAlpha; g.globalAlpha = a0 * (1 - Math.abs(d) / 66);
        g.beginPath(); g.moveTo(x, h - 4); g.lineTo(x, h - (big ? h * 0.42 : h * 0.22)); g.stroke();
        if (big) { g.letterSpacing = '3px'; g.font = THIN(h * 0.3, 200); g.textAlign = 'center'; g.fillText(String((Math.round(hd + d) + 360) % 360).padStart(3, '0'), x, h * 0.36); }
        g.globalAlpha = a0;
      }
      g.textAlign = 'left';
      g.beginPath(); g.moveTo(w / 2 - 10, 2); g.lineTo(w / 2, 16); g.lineTo(w / 2 + 10, 2); g.stroke();
    });
  });
  gauge(Math.PI + D(18), 2.86, 0.66, 0.33, (g, w, h, t) => {         // middle right: ship status bars
    const rows = [['HULL', 0.97], ['SHIELD', 0.82], ['RAD', 0.12 + Math.sin(t) * 0.01], ['COLD', 0.96]];
    glowDraw(g, col(), () => {
      g.lineWidth = 2; corners(g, w, h);
      rows.forEach(([n, v], i) => {
        const y = h * (0.24 + i * 0.19);
        g.letterSpacing = '4px'; g.font = THIN(h * 0.075, 300); g.fillText(n, w * 0.06, y + h * 0.03);
        const x0 = w * 0.3, x1 = w * 0.82;
        g.lineWidth = 1.5; g.beginPath(); g.moveTo(x0, y); g.lineTo(x1, y); const a0 = g.globalAlpha; g.globalAlpha *= 0.3; g.stroke(); g.globalAlpha = a0;
        g.lineWidth = 5; g.beginPath(); g.moveTo(x0, y); g.lineTo(x0 + (x1 - x0) * v, y); g.stroke();
        g.letterSpacing = '1px'; g.font = THIN(h * 0.07, 200); g.fillText(Math.round(v * 100) + '%', x1 + w * 0.03, y + h * 0.025);
      });
    });
  });
  gauge(Math.PI - D(27), 2.86, 0.66, 0.33, (g, w, h, t) => {  // right: distance to Sol
    const s = 59 - Math.floor(t % 60);
    glowDraw(g, state.alert ? RED : AMBER, () => {
      g.lineWidth = 2; corners(g, w, h);
      g.letterSpacing = '5px'; g.font = THIN(h * 0.075, 300); g.fillText('DISTANCE TO SOL', w * 0.07, h * 0.25);
      g.letterSpacing = '2px'; g.font = THIN(h * 0.3, 100); const nw = g.measureText('173.0').width; g.fillText('173.0', w * 0.07, h * 0.6);
      g.letterSpacing = '4px'; g.font = THIN(h * 0.1, 200); g.fillText('AU', w * 0.07 + nw + 14, h * 0.6);
      g.letterSpacing = '4px'; g.font = THIN(h * 0.065, 300); g.globalAlpha *= 0.75; g.fillText('LIGHT TIME  23:59:' + String(s).padStart(2, '0'), w * 0.07, h * 0.8);
    });
  });

  // ---------- update ----------
  let last = -1;
  function update(t) {
    if (t - last < 0.2) return;                         // 5 Hz is plenty for readouts
    last = t;
    for (const gg of gauges) {
      const W = gg.c.width, H = gg.c.height;
      gg.g.clearRect(0, 0, W, H); gg.g.letterSpacing = '0px'; gg.g.textAlign = 'left';
      // a soft dark backing so the readout stays legible over the stars (fades out at the edges)
      const bg = gg.g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.2, W / 2, H / 2, Math.max(W, H) * 0.62);
      bg.addColorStop(0, state.alert ? 'rgba(24,2,2,.62)' : 'rgba(2,8,14,.62)'); bg.addColorStop(1, 'rgba(2,8,14,.38)');
      gg.g.fillStyle = bg; gg.g.beginPath(); gg.g.roundRect(0, 0, W, H, Math.min(W, H) * 0.12); gg.g.fill();
      gg.draw(gg.g, gg.c.width, gg.c.height, t); gg.tex.needsUpdate = true;
    }
    for (const m of all) m.draw(t);
    if (state.unknown !== null) { unknown.sub = `${state.unknown.toFixed(0)} KM · CLOSING`; }
  }
  ship.hubert.listeners.push(m => { state.alert = m === 'alarm'; last = -1; });
  return {
    update,
    setUnknown(km, dir) {
      state.unknown = km; unknown.sp.visible = km !== null;
      if (dir) unknown.sp.position.copy(dir).normalize().multiplyScalar(480);
      last = -1;
    },
    setGauges(v) { gauges.forEach(g => { g.mesh.visible = v; }); },
    setVisible(v) { all.forEach(m => m.sp.visible = v && (m !== unknown || state.unknown !== null)); gauges.forEach(g => g.tex && (g.tex.needsUpdate = true)); }
  };
}
