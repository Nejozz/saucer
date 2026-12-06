// Procedural surface kit: small shared canvas textures that give the ship panel lines,
// rivets, wear, grip plates, stitching and stencils. Each texture is mostly white with darker
// detail, so it tints whatever colour the material already has. In the realistic look the same
// canvas is also used as a bump map, so seams read as real grooves.
import * as THREE from 'three';

// small deterministic random, so the textures are identical on every load
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

function canvasTexture(size, draw, { repeat = [1, 1], color = true } = {}) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(...repeat);
  t.anisotropy = 8;
  return t;
}

function grime(g, s, r, amount = 0.05) {
  const grd = g.createLinearGradient(0, 0, 0, s);
  grd.addColorStop(0, 'rgba(0,0,0,0)'); grd.addColorStop(0.75, 'rgba(0,0,0,0)'); grd.addColorStop(1, `rgba(40,35,30,${amount * 2})`);
  g.fillStyle = grd; g.fillRect(0, 0, s, s);
  for (let i = 0; i < 260; i++) {                 // speckle
    g.fillStyle = `rgba(0,0,0,${0.02 + r() * 0.04})`;
    g.fillRect(r() * s, r() * s, 1 + r() * 2, 1 + r() * 2);
  }
}
function scratches(g, s, r, n = 10, alpha = 0.12) {
  g.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const x = r() * s, y = r() * s, a = r() * Math.PI, l = 10 + r() * 60;
    g.strokeStyle = `rgba(30,30,35,${alpha * (0.5 + r())})`; g.lineWidth = 0.6 + r();
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
  }
}
function rivet(g, x, y) {
  g.fillStyle = 'rgba(0,0,0,0.28)'; g.beginPath(); g.arc(x + 1, y + 1, 4, 0, 7); g.fill();
  g.fillStyle = '#ffffff'; g.beginPath(); g.arc(x, y, 3.2, 0, 7); g.fill();
  g.fillStyle = 'rgba(0,0,0,0.18)'; g.beginPath(); g.arc(x, y, 1.6, 0, 7); g.fill();
}

// one panel per texture tile: seam border, bevel highlight, corner rivets, optional stencil
function panel(label, seed) {
  return (g, s) => {
    const r = rng(seed);
    g.fillStyle = '#f4f4f4'; g.fillRect(0, 0, s, s);
    grime(g, s, r);
    scratches(g, s, r, 8);
    g.strokeStyle = 'rgba(25,28,35,0.75)'; g.lineWidth = 5; g.strokeRect(2.5, 2.5, s - 5, s - 5);   // seam
    g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 2; g.strokeRect(8, 8, s - 16, s - 16);     // bevel
    for (const [x, y] of [[18, 18], [s - 18, 18], [18, s - 18], [s - 18, s - 18]]) rivet(g, x, y);
    if (label) {
      g.fillStyle = 'rgba(40,44,52,0.55)';
      g.font = `bold ${Math.round(s * 0.11)}px "Courier New", monospace`;
      g.fillText(label, s * 0.1, s * 0.2);
      g.fillRect(s * 0.1, s * 0.24, s * 0.3, 3);
    }
  };
}

export function makeSurfaceKit() {
  const kit = {
    panel: canvasTexture(256, panel(null, 1)),
    panelO2: canvasTexture(256, panel('O2', 2)),
    panel03: canvasTexture(256, panel('03', 3)),
    // floor: grip plate tiles with raised diagonal ribs
    floor: canvasTexture(256, (g, s) => {
      const r = rng(4);
      g.fillStyle = '#e9e9e9'; g.fillRect(0, 0, s, s);
      g.strokeStyle = 'rgba(0,0,0,0.12)'; g.lineWidth = 2;
      for (let y = 8; y < s; y += 16) for (let x = 8; x < s; x += 16) {
        const d = ((x + y) / 16) % 2 ? 1 : -1;
        g.beginPath(); g.moveTo(x - 4, y - 4 * d); g.lineTo(x + 4, y + 4 * d); g.stroke();
      }
      grime(g, s, r, 0.04); scratches(g, s, r, 14, 0.15);
      g.strokeStyle = 'rgba(15,18,22,0.7)'; g.lineWidth = 4; g.strokeRect(2, 2, s - 4, s - 4);
    }),
    // seat cushions: quilted channels with dashed stitching
    fabric: canvasTexture(256, (g, s) => {
      g.fillStyle = '#f0f0f0'; g.fillRect(0, 0, s, s);
      for (let y = 0; y < s; y += 64) {
        const grd = g.createLinearGradient(0, y, 0, y + 64);
        grd.addColorStop(0, 'rgba(0,0,0,0.22)'); grd.addColorStop(0.15, 'rgba(255,255,255,0.0)');
        grd.addColorStop(0.85, 'rgba(0,0,0,0.0)'); grd.addColorStop(1, 'rgba(0,0,0,0.25)');
        g.fillStyle = grd; g.fillRect(0, y, s, 64);
        g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 2; g.setLineDash([6, 5]);
        g.beginPath(); g.moveTo(0, y + 6); g.lineTo(s, y + 6); g.stroke();
        g.setLineDash([]);
      }
    }),
    // console and dark parts: brushed, scratched
    brushed: canvasTexture(256, (g, s) => {
      const r = rng(5);
      g.fillStyle = '#eeeeee'; g.fillRect(0, 0, s, s);
      for (let y = 0; y < s; y += 2) { g.fillStyle = `rgba(0,0,0,${r() * 0.05})`; g.fillRect(0, y, s, 1); }
      scratches(g, s, r, 18, 0.2);
    }),
    // outer hull: bigger plates with rivet rows
    hull: canvasTexture(256, (g, s) => {
      const r = rng(6);
      g.fillStyle = '#f2f2f2'; g.fillRect(0, 0, s, s);
      grime(g, s, r, 0.06); scratches(g, s, r, 12, 0.18);
      g.strokeStyle = 'rgba(25,28,35,0.7)'; g.lineWidth = 4; g.strokeRect(2, 2, s - 4, s - 4);
      for (let x = 14; x < s; x += 24) { rivet(g, x, 12); rivet(g, x, s - 12); }
    })
  };
  return kit;
}

// Hull decal: the ship's name in Botch's handwriting, and the word someone else scratched under it.
export function hullNameTexture() {
  // the decal covers ~8 m x 1.5 m of hull, so the canvas has the same proportions (no squashed letters)
  const c = document.createElement('canvas'); c.width = 2048; c.height = 384;
  const g = c.getContext('2d');
  g.save(); g.translate(1024, 175); g.rotate(-0.03);
  g.fillStyle = 'rgba(30,60,150,0.95)';
  g.font = 'bold 150px "Bradley Hand", "Segoe Print", "Marker Felt", sans-serif';
  g.textAlign = 'center';
  g.fillText('THE INFINITE WONDER', 0, 0);
  g.restore();
  g.save(); g.translate(1330, 290); g.rotate(0.06);
  g.strokeStyle = 'rgba(35,35,40,0.9)'; g.lineWidth = 4;
  g.font = '90px "Courier New", monospace'; g.textAlign = 'center';
  g.strokeText('hubcap', 0, 0);
  g.restore();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  return tex;
}

// Hazard stripes (yellow/black), for floor markings
export function hazardTexture() {
  return canvasTexture(128, (g, s) => {
    g.fillStyle = '#ffd34a'; g.fillRect(0, 0, s, s);
    g.fillStyle = '#1d1a22';
    for (let i = -s; i < s * 2; i += 32) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 16, 0); g.lineTo(i + 16 - s, s); g.lineTo(i - s, s); g.closePath(); g.fill(); }
  }, { repeat: [4, 1] });
}

// Scale a geometry's UVs so one texture tile covers about `tile` metres.
export function tileUV(geo, uLen, vLen, tile = 1.2) {
  const uv = geo.attributes.uv; if (!uv) return geo;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * uLen / tile, uv.getY(i) * vLen / tile);
  uv.needsUpdate = true;
  return geo;
}
