// SARAY'IN SIRRI ("The Palace's Secret"): the fictional Ottoman soap the crew picks up in Act 1.
// Drawn live on one of the console screens: flat, warm, over-lit TV, with far too many close-ups.
import * as THREE from 'three';

const W = 960, H = 570, INK = '#1a0e12', GOLD = '#e5b64f';
const SKIN = '#d9a27c';

export function makeDrama(screen) {
  const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
  const g = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const mat = screen.mesh.material, base = mat.map;

  // small buffer for the snow, scaled up so it looks like a bad signal
  const snowC = document.createElement('canvas'); snowC.width = 160; snowC.height = 95;
  const snowG = snowC.getContext('2d'), snowI = snowG.createImageData(160, 95);

  let on = false, shot = 'snow', shotT = 0, now = 0, lastFrame = -1;
  const EPISODE = 147;

  // ---------- people ----------
  // Origin at the base of the neck. Head about 90 units tall, whole figure about 450.
  function figure(o) {
    g.lineJoin = 'round'; g.lineCap = 'round'; g.strokeStyle = INK; g.lineWidth = 5;
    if (o.veil) {           // long hair and veil behind the shoulders
      g.fillStyle = o.veil; g.beginPath(); g.moveTo(-46, -100);
      g.quadraticCurveTo(-96, 30, -82, 150); g.lineTo(82, 150); g.quadraticCurveTo(96, 30, 46, -100); g.closePath(); g.fill(); g.stroke();
    }
    // robe with enormous sleeves
    g.fillStyle = o.robe; g.beginPath(); g.moveTo(-68, 8);
    g.quadraticCurveTo(-128, 56, -150, 190); g.lineTo(-88, 214); g.quadraticCurveTo(-82, 130, -60, 96);
    g.lineTo(-76, 340); g.lineTo(76, 340); g.lineTo(60, 96); g.quadraticCurveTo(82, 130, 88, 214);
    g.lineTo(150, 190); g.quadraticCurveTo(128, 56, 68, 8); g.quadraticCurveTo(0, -10, -68, 8); g.closePath(); g.fill(); g.stroke();
    // gold-trimmed kaftan front
    g.fillStyle = o.inner || '#f0e0bd'; g.beginPath(); g.moveTo(-24, 2); g.lineTo(-30, 340); g.lineTo(30, 340); g.lineTo(24, 2); g.closePath(); g.fill();
    g.strokeStyle = GOLD; g.lineWidth = 6; g.stroke();
    g.fillStyle = GOLD; for (let i = 0; i < 7; i++) { g.beginPath(); g.arc(0, 34 + i * 42, 5, 0, 7); g.fill(); }
    g.strokeStyle = GOLD; g.lineWidth = 5;
    for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * 148, 188); g.lineTo(s * 90, 212); g.stroke(); }
    g.strokeStyle = INK; g.lineWidth = 5;
    // neck and head
    g.fillStyle = o.skin || SKIN; g.fillRect(-16, -22, 32, 34); g.strokeRect(-16, -22, 32, 34);
    g.beginPath(); g.ellipse(0, -54, 37, 45, 0, 0, 7); g.fill(); g.stroke();
    if (o.beard) {
      g.fillStyle = o.beard; g.beginPath(); g.moveTo(-36, -52); g.quadraticCurveTo(-34, -6, 0, 16);
      g.quadraticCurveTo(34, -6, 36, -52); g.quadraticCurveTo(20, -26, 0, -30); g.quadraticCurveTo(-20, -26, -36, -52); g.fill(); g.stroke();
    }
    // face: everyone in this show is permanently suspicious
    const b = o.brow ?? 0.25, lk = o.look ?? 0;
    for (const s of [-1, 1]) {
      g.fillStyle = '#fff6e6'; g.beginPath(); g.ellipse(s * 15, -60, 10, o.wide ? 8 : 5.5, 0, 0, 7); g.fill(); g.lineWidth = 2.5; g.stroke();
      g.fillStyle = INK; g.beginPath(); g.arc(s * 15 + lk * 4, -60, 3.6, 0, 7); g.fill();
      g.lineWidth = 6; g.beginPath(); g.moveTo(s * 4, -70 + b * 7); g.lineTo(s * 28, -72 - b * 8); g.stroke();
    }
    g.lineWidth = 3; g.beginPath(); g.moveTo(1, -56); g.lineTo(5, -43); g.lineTo(-2, -42); g.stroke();
    if (o.gasp) { g.fillStyle = '#4a1720'; g.beginPath(); g.ellipse(0, -26, 8, 11, 0, 0, 7); g.fill(); g.stroke(); }
    else { g.beginPath(); g.moveTo(-12, -28); g.quadraticCurveTo(0, -31 + (o.smirk ? 5 : 0), 13, -30 - (o.smirk ? 4 : 0)); g.stroke(); }
    g.lineWidth = 5;
    if (o.turban) {
      g.fillStyle = o.turban; g.beginPath(); g.ellipse(0, -112, 62, 46, 0, 0, 7); g.fill(); g.stroke();
      g.lineWidth = 3; for (let i = -2; i <= 2; i++) { g.beginPath(); g.moveTo(-54, -104 + i * 12); g.quadraticCurveTo(0, -130 + i * 15, 54, -112 + i * 11); g.stroke(); }
      g.lineWidth = 5; g.fillStyle = o.cap || '#a31c2d'; g.beginPath(); g.ellipse(0, -151, 22, 14, 0, 0, 7); g.fill(); g.stroke();
      g.fillStyle = GOLD; g.beginPath(); g.arc(0, -92, 10, 0, 7); g.fill(); g.stroke();
      if (o.plume) { g.fillStyle = '#f7efe0'; g.beginPath(); g.moveTo(0, -96); g.quadraticCurveTo(-24, -160, 16, -214); g.quadraticCurveTo(24, -150, 0, -96); g.fill(); g.stroke(); }
    }
    if (o.hat) {
      g.fillStyle = o.hat; g.beginPath(); g.moveTo(-40, -88); g.lineTo(-26, -196); g.quadraticCurveTo(0, -212, 26, -196); g.lineTo(40, -88); g.quadraticCurveTo(0, -102, -40, -88); g.fill(); g.stroke();
      g.strokeStyle = GOLD; g.beginPath(); g.moveTo(-38, -104); g.quadraticCurveTo(0, -118, 38, -104); g.stroke(); g.strokeStyle = INK;
    }
  }
  const SULTAN = { robe: '#8f1730', inner: '#f2dfae', turban: '#f4ecd8', cap: '#a31c2d', plume: true, beard: '#2a1b1a', brow: 0.45 };
  const VIZIER = { robe: '#20434f', inner: '#caa968', turban: '#26313a', cap: '#1a5a5d', beard: '#6b6459', skin: '#c4916d', brow: 0.75, look: -1, smirk: true };
  const COUSIN = { robe: '#22794f', inner: '#e8d9a8', hat: '#17583b', veil: '#3a2018', skin: '#e2b08f', brow: 0.05, look: 1 };

  // ---------- sets ----------
  function hall() {
    const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#2d0b14'); bg.addColorStop(0.68, '#5b1820'); bg.addColorStop(0.69, '#260a10'); bg.addColorStop(1, '#120508');
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 5; i++) {                 // tiled arches
      const x = 96 + i * 192;
      g.fillStyle = '#0d4247'; g.beginPath(); g.moveTo(x - 72, 392); g.lineTo(x - 72, 170); g.quadraticCurveTo(x - 66, 96, x, 48); g.quadraticCurveTo(x + 66, 96, x + 72, 170); g.lineTo(x + 72, 392); g.closePath(); g.fill();
      g.strokeStyle = GOLD; g.lineWidth = 5; g.stroke();
      g.fillStyle = '#1a0a14'; g.beginPath(); g.moveTo(x - 50, 392); g.lineTo(x - 50, 188); g.quadraticCurveTo(x - 44, 130, x, 96); g.quadraticCurveTo(x + 44, 130, x + 50, 188); g.lineTo(x + 50, 392); g.closePath(); g.fill();
    }
    // THE carpet
    g.fillStyle = '#9a1c2c'; g.beginPath(); g.moveTo(300, 392); g.lineTo(660, 392); g.lineTo(880, H); g.lineTo(80, H); g.closePath(); g.fill();
    g.strokeStyle = GOLD; g.lineWidth = 7; g.stroke();
    g.lineWidth = 3; g.beginPath(); g.moveTo(342, 416); g.lineTo(618, 416); g.lineTo(758, 548); g.lineTo(202, 548); g.closePath(); g.stroke();
    for (let i = 0; i < 6; i++) {                 // candles
      const x = 40 + i * 176, y = 360 - (i % 2) * 18, f = 0.8 + 0.2 * Math.sin(now * 13 + i * 2.1);
      const r = g.createRadialGradient(x, y - 28, 0, x, y - 28, 78 * f); r.addColorStop(0, 'rgba(255,214,130,.8)'); r.addColorStop(1, 'rgba(255,160,60,0)');
      g.fillStyle = r; g.fillRect(x - 90, y - 118, 180, 180);
      g.fillStyle = '#f4e6c8'; g.fillRect(x - 5, y - 18, 10, 36); g.fillStyle = '#ffd77a'; g.beginPath(); g.ellipse(x, y - 28, 4.5, 10 * f, 0, 0, 7); g.fill();
    }
  }
  function throne(x, y) {
    g.fillStyle = '#b98a2e'; g.strokeStyle = INK; g.lineWidth = 5; g.beginPath(); g.moveTo(x - 122, y + 310); g.lineTo(x - 122, y - 90);
    g.quadraticCurveTo(x, y - 262, x + 122, y - 90); g.lineTo(x + 122, y + 310); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = '#6d1022'; g.beginPath(); g.moveTo(x - 92, y + 300); g.lineTo(x - 92, y - 74); g.quadraticCurveTo(x, y - 214, x + 92, y - 74); g.lineTo(x + 92, y + 300); g.closePath(); g.fill();
  }
  function goblet(x, y, k, tilt = 0, spill = 0) {
    g.save(); g.translate(x, y); g.rotate(tilt); g.scale(k, k); g.strokeStyle = INK; g.lineWidth = 5; g.lineJoin = 'round';
    if (spill > 0) { g.fillStyle = '#7e1024'; g.beginPath(); g.moveTo(42, -88); g.quadraticCurveTo(120 + spill * 60, -70, 104 + spill * 90, 50 + spill * 130); g.quadraticCurveTo(70, -20, 22, -70); g.fill(); }
    g.fillStyle = GOLD; g.beginPath(); g.moveTo(-58, -110); g.quadraticCurveTo(-50, -14, -10, 4); g.lineTo(-10, 78); g.lineTo(-48, 100); g.lineTo(48, 100); g.lineTo(10, 78); g.lineTo(10, 4); g.quadraticCurveTo(50, -14, 58, -110); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = '#6d0f22'; g.beginPath(); g.ellipse(0, -110, 58, 13, 0, 0, 7); g.fill(); g.stroke();
    for (const [a, c] of [[-24, '#20a0a0'], [0, '#c0283c'], [24, '#20a0a0']]) { g.fillStyle = c; g.beginPath(); g.arc(a, -54, 8, 0, 7); g.fill(); g.lineWidth = 3; g.stroke(); }
    g.restore();
  }
  // a slow push in, the only camera move this show owns
  function closeUp(o, zoom, focusY = -54, dx = 0) {
    hall(); g.fillStyle = 'rgba(20,3,8,.42)'; g.fillRect(0, 0, W, H);
    g.save(); g.translate(W / 2 + dx, H * 0.52); g.scale(zoom, zoom); g.translate(0, -focusY); figure(o); g.restore();
  }

  // the Sultan's accusing finger, coming straight at the viewer
  function finger(x, y, s) {
    g.save(); g.translate(x, y); g.scale(s, s); g.strokeStyle = INK; g.lineWidth = 6; g.lineJoin = 'round';
    g.fillStyle = SULTAN.robe; g.beginPath(); g.moveTo(-118, 280); g.quadraticCurveTo(-96, 90, -50, 54); g.lineTo(50, 54); g.quadraticCurveTo(96, 90, 118, 280); g.closePath(); g.fill(); g.stroke();
    g.strokeStyle = GOLD; g.beginPath(); g.moveTo(-54, 66); g.lineTo(54, 66); g.stroke(); g.strokeStyle = INK;
    g.fillStyle = SKIN; g.beginPath(); g.ellipse(0, 18, 62, 52, 0, 0, 7); g.fill(); g.stroke();
    g.beginPath(); g.ellipse(4, -34, 27, 62, 0, 0, 7); g.fill(); g.stroke();
    g.fillStyle = '#f0c8ad'; g.beginPath(); g.ellipse(4, -70, 16, 19, 0, 0, 7); g.fill(); g.lineWidth = 3; g.stroke();
    g.fillStyle = GOLD; g.lineWidth = 4; g.beginPath(); g.ellipse(4, -8, 29, 8, 0, 0, 7); g.fill(); g.stroke();
    g.restore();
  }

  // ---------- shots ----------
  const SHOTS = {
    wide(k) {
      hall(); throne(480, 208);
      g.save(); g.translate(480, 196); g.scale(0.72, 0.72); figure(SULTAN); g.restore();
      g.save(); g.translate(742, 226); g.scale(0.68, 0.68); figure({ ...VIZIER, look: -1 }); g.restore();
      g.save(); g.translate(206, 244); g.scale(0.58, 0.58); figure(COUSIN); g.restore();
      void k;
    },
    title() {
      SHOTS.wide(0); g.fillStyle = 'rgba(16,4,8,.68)'; g.fillRect(0, 0, W, H);
      g.textAlign = 'center'; g.fillStyle = GOLD; g.font = '700 86px "Didot", "Bodoni 72", Georgia, serif'; g.fillText("SARAY'IN SIRRI", W / 2, 285);
      g.strokeStyle = GOLD; g.lineWidth = 3; g.beginPath(); g.moveTo(230, 320); g.lineTo(730, 320); g.stroke();
      g.fillStyle = '#f2e3c2'; g.font = 'italic 34px "Didot", "Bodoni 72", Georgia, serif'; g.fillText(`${EPISODE}. Bölüm`, W / 2, 372); g.textAlign = 'left';
    },
    sultan(k) { closeUp(SULTAN, 2.1 + k * 0.55, -70); },
    vizier(k) { closeUp(VIZIER, 2.1 + k * 0.6, -64); },
    cousin(k) { closeUp(COUSIN, 1.9 + k * 0.45, -86); },
    gasp(k) { closeUp({ ...COUSIN, gasp: true, wide: true, brow: 0.8 }, 2.2 + k * 1.1, -58); },
    eyebrow(k) { closeUp({ ...SULTAN, brow: 0.95 }, 7.2 + k * 1.8, -66, 90); },
    court(k) {
      g.save(); g.translate(W / 2, H * 0.46); g.scale(1 + k * 0.16, 1 + k * 0.16); g.translate(-W / 2, -H * 0.46); SHOTS.wide(0); g.restore();
    },
    point(k) { closeUp({ ...SULTAN, brow: 0.9 }, 2 + k * 0.3, -66, -80); finger(610 - k * 60, 610 - k * 190, 0.8 + k * 0.25); },
    finger(k) { closeUp({ ...SULTAN, brow: 1 }, 2.3, -66); finger(W / 2, 520 - k * 150, 1.1 + k * 1.5); },
    goblet(k) { hall(); g.fillStyle = 'rgba(20,3,8,.55)'; g.fillRect(0, 0, W, H); goblet(W / 2, 312, 2 + k * 0.35); },
    drop(k) {
      hall(); g.fillStyle = 'rgba(20,3,8,.55)'; g.fillRect(0, 0, W, H);
      goblet(W / 2 + k * 120, 280 + k * k * 240, 2.1, k * 1.9, k);
    },
    credits() {
      SHOTS.wide(0); g.fillStyle = 'rgba(12,3,6,.72)'; g.fillRect(0, 0, W, H);
      g.textAlign = 'center'; g.fillStyle = GOLD; g.font = 'italic 44px "Didot", "Bodoni 72", Georgia, serif'; g.fillText('Devam edecek…', W / 2, H / 2 + 14); g.textAlign = 'left';
    },
    // the "interference": a modern ad, half a second at a time
    ad() {
      const bg = g.createLinearGradient(0, 0, W, H); bg.addColorStop(0, '#fff06a'); bg.addColorStop(1, '#ff5fa8'); g.fillStyle = bg; g.fillRect(0, 0, W, H);
      g.strokeStyle = INK; g.lineWidth = 6; g.lineJoin = 'round';
      g.fillStyle = '#16b7ff';                    // the puffy jacket
      for (let i = 0; i < 5; i++) { g.beginPath(); g.ellipse(430, 268 + i * 62, 132 - Math.abs(i - 2) * 6, 36, 0, 0, 7); g.fill(); g.stroke(); }
      for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { g.beginPath(); g.ellipse(430 + s * (146 + i * 16), 290 + i * 56, 42, 34, s * 0.4, 0, 7); g.fill(); g.stroke(); }
      g.fillStyle = SKIN; g.beginPath(); g.ellipse(430, 160, 58, 68, 0, 0, 7); g.fill(); g.stroke();
      g.fillStyle = INK; for (const s of [-1, 1]) { g.beginPath(); g.arc(430 + s * 22, 150, 6, 0, 7); g.fill(); }
      g.lineWidth = 5; g.beginPath(); g.arc(430, 170, 28, 0.2, Math.PI - 0.2); g.stroke();
      g.fillStyle = '#fff'; g.lineWidth = 6; g.beginPath(); g.moveTo(610, 250); g.lineTo(730, 250); g.lineTo(710, 390); g.lineTo(630, 390); g.closePath(); g.fill(); g.stroke();
      g.fillStyle = '#ff3e7f'; g.fillRect(622, 296, 96, 44);
      g.fillStyle = INK; g.font = '900 54px "Avenir Next", "Helvetica Neue", Arial, sans-serif'; g.fillText('YO!', 54, 96);
    },
    snow() {
      let seed = (Math.floor(now * 18) * 2654435761) >>> 0;
      const d = snowI.data;
      for (let i = 0; i < d.length; i += 4) {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        const v = (seed >>> 24) * 0.72 + 18;
        d[i] = v; d[i + 1] = v; d[i + 2] = v * 1.06; d[i + 3] = 255;
      }
      snowG.putImageData(snowI, 0, 0);
      g.imageSmoothingEnabled = false; g.drawImage(snowC, 0, 0, W, H); g.imageSmoothingEnabled = true;
    }
  };
  const LEN = { sultan: 3.2, vizier: 3.2, cousin: 3.2, gasp: 1.4, eyebrow: 2, goblet: 2, drop: 0.75, wide: 4, court: 6, point: 7, finger: 2.4 };

  function draw() {
    g.setTransform(1, 0, 0, 1, 0, 0);
    const k = Math.min(1, (now - shotT) / (LEN[shot] || 3));
    SHOTS[shot](k * k * (3 - 2 * k));
    if (shot !== 'snow') {                         // old broadcast: soft scanlines and a faint roll
      g.fillStyle = 'rgba(0,0,0,.11)'; for (let y = 0; y < H; y += 4) g.fillRect(0, y, W, 2);
      const roll = (now * 46) % H; g.fillStyle = 'rgba(255,255,255,.035)'; g.fillRect(0, roll, W, 26);
    }
    if (!['snow', 'ad', 'title', 'credits'].includes(shot)) {   // channel bug
      g.fillStyle = 'rgba(255,240,205,.72)'; g.font = '600 20px "Avenir Next", "Helvetica Neue", Arial, sans-serif'; g.fillText(`${EPISODE}. BÖLÜM`, W - 136, 38);
    }
    tex.needsUpdate = true;
  }

  return {
    get on() { return on; },
    show(name) {
      if (!SHOTS[name]) return;
      shot = name; shotT = now; lastFrame = -1;
      if (!on) { on = true; mat.map = tex; mat.needsUpdate = true; }
    },
    off() {
      if (!on) return;
      on = false; mat.map = base; mat.needsUpdate = true;
    },
    update(t) {
      now = t;
      if (!on) return;
      const frame = Math.floor(t * 15);
      if (frame === lastFrame) return;
      lastFrame = frame; draw();
    }
  };
}
