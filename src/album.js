// André's light table: a small screen on his side of the desk. He is the ship's photographer, so his photos land
// here (newest first, small thumbnails underneath), next to the scan log. No scores: the photos are just his.
// Click the light table (or the photo card in flight) to open the gallery: full-size photos, arrows, SAVE, Esc closes.
const FONT = '"Helvetica Neue", Arial, sans-serif';
const ACC = '#ff9a6b';                      // André's orange (his seat stripe)
const KEEP = 8;

export function makeAlbum(screen, scan) {
  const { ctx: g, canvas, tex, mesh } = screen;
  const S2 = canvas.width / 512, W = 512, H = canvas.height / S2;   // laid out at 512 wide, drawn sharper
  const shots = [];                         // own small copies: the flight's blob URLs are freed when it stops
  let cur = 0, count = 0;

  const PX = 14, PY = 44, PW = 300, PH = Math.round(PW * 10 / 16), TY = PY + PH + 10, TW = 54, TH = 34, CX = PX + PW + 18;
  function draw() {
    g.setTransform(S2, 0, 0, S2, 0, 0);
    const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#16110f'); gr.addColorStop(1, '#090708');
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    g.font = `600 14px ${FONT}`; const t = 'ANDRÉ · PHOTOS', tw = g.measureText(t).width;
    g.fillStyle = ACC + '22'; g.strokeStyle = ACC + '99'; g.lineWidth = 1.2;
    g.beginPath(); g.roundRect(PX, 12, tw + 20, 22, 11); g.fill(); g.stroke();
    g.fillStyle = ACC; g.fillText(t, PX + 10, 28);
    // the photo
    g.save(); g.beginPath(); g.roundRect(PX, PY, PW, PH, 6); g.clip();
    g.fillStyle = '#000'; g.fillRect(PX, PY, PW, PH);
    if (shots.length) g.drawImage(shots[cur].img, PX, PY, PW, PH);
    else {
      g.fillStyle = 'rgba(255,154,107,.55)'; g.font = `500 13px ${FONT}`; g.textAlign = 'center';
      g.fillText('NO PHOTOS YET', PX + PW / 2, PY + PH / 2 + 4); g.textAlign = 'left';
    }
    g.restore();
    g.strokeStyle = 'rgba(255,154,107,.35)'; g.lineWidth = 1; g.beginPath(); g.roundRect(PX + .5, PY + .5, PW - 1, PH - 1, 6); g.stroke();
    if (shots.length) {
      g.font = `600 11px ${FONT}`; g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(PX + 6, PY + PH - 22, 86, 16);
      g.fillStyle = '#f4ecd6'; g.fillText(`PHOTO ${shots[cur].n}`, PX + 11, PY + PH - 10);
    }
    // thumbnails
    for (let k = 0; k < 5; k++) {
      const x = PX + k * (TW + 7), s = shots[k];
      g.fillStyle = '#000'; g.fillRect(x, TY, TW, TH);
      if (s) g.drawImage(s.img, x, TY, TW, TH);
      g.strokeStyle = s && k === cur ? ACC : 'rgba(255,154,107,.25)'; g.lineWidth = s && k === cur ? 2 : 1;
      g.strokeRect(x + .5, TY + .5, TW - 1, TH - 1);
    }
    // scan log
    const list = scan.bodies(), done = list.filter(b => b.seen).length;
    g.font = `600 12px ${FONT}`; g.fillStyle = '#8fdcff'; g.fillText('SCANS', CX, 28);
    g.textAlign = 'right'; g.fillStyle = 'rgba(143,220,255,.6)'; g.fillText(`${done}/${list.length}`, W - 14, 28); g.textAlign = 'left';
    const rowH = (H - PY - 8) / list.length;
    list.forEach((b, k) => {
      const y = PY + k * rowH + rowH * 0.62;
      g.fillStyle = b.seen ? '#8fdcff' : 'rgba(143,220,255,.32)';
      g.beginPath(); g.arc(CX + 4, y - 4, 3.2, 0, 7); g.fill();
      g.font = `${b.seen ? 600 : 500} 13px ${FONT}`;
      g.fillStyle = b.seen ? '#e6f6ff' : 'rgba(143,220,255,.45)';
      g.fillText(b.seen ? b.real : '· · ·', CX + 14, y);
      if (b.seen) {                         // Botch's name for it, small, the way André hears it every day
        g.font = `italic 400 10px ${FONT}`; g.fillStyle = 'rgba(255,154,107,.7)';
        g.textAlign = 'right'; g.fillText(b.name.replace(/^THE /, '').toLowerCase(), W - 14, y); g.textAlign = 'left';
      }
    });
    tex.needsUpdate = true;
  }

  // the gallery: the light table opened up to full screen, every photo he kept at full size, with a SAVE link
  const st = document.createElement('style');
  st.textContent = `
  .gal { position: fixed; inset: 0; z-index: 60; display: none; place-items: center; background: rgba(4,3,6,.82); font: 600 12px "Helvetica Neue", Arial, sans-serif; letter-spacing: .08em; color: #f4ecd6; }
  .gal.on { display: grid; }
  .gal-box { position: relative; width: min(1100px, calc(100vw - 32px)); max-height: calc(100vh - 32px); box-sizing: border-box; display: flex; flex-direction: column; gap: 10px; padding: 14px; background: #16110f; border: 1px solid ${ACC}66; border-radius: 10px; box-shadow: 0 20px 60px rgba(0,0,0,.6); }
  .gal-top { display: flex; align-items: center; gap: 12px; }
  .gal-top b { color: ${ACC}; border: 1px solid ${ACC}99; background: ${ACC}22; border-radius: 11px; padding: 4px 10px; font-weight: 600; }
  .gal-top span { flex: 1; opacity: .7; } .gal-top a { color: #ffd36b; text-decoration: none; border: 1px solid #ffd36b88; border-radius: 4px; padding: 5px 10px; }
  .gal-top a:hover { background: #ffd36b; color: #16110f; }
  .gal .x { width: 26px; height: 26px; padding: 0; border-radius: 50%; border: 1px solid ${ACC}99; background: transparent; color: #f4ecd6; font: 400 17px/1 system-ui, sans-serif; cursor: pointer; }
  .gal .x:hover { background: ${ACC}33; }
  .gal-big { position: relative; min-height: 0; flex: 1; display: grid; place-items: center; }
  .gal-big img { max-width: 100%; max-height: calc(100vh - 190px); border-radius: 6px; display: block; background: #000; }
  .gal-big button { position: absolute; top: 50%; transform: translateY(-50%); width: 38px; height: 54px; border: 0; border-radius: 6px; background: rgba(0,0,0,.45); color: #f4ecd6; font: 400 26px/1 system-ui, sans-serif; cursor: pointer; }
  .gal-big button:hover { background: rgba(0,0,0,.7); } .gal-big .p { left: 6px; } .gal-big .n { right: 6px; }
  .gal.empty .gal-big, .gal.empty .gal-strip, .gal.empty .gal-top a { display: none; }
  .gal-strip { display: flex; gap: 7px; overflow-x: auto; padding-bottom: 2px; }
  .gal-strip img { width: 96px; aspect-ratio: 16 / 10; object-fit: cover; border-radius: 3px; border: 2px solid transparent; cursor: pointer; opacity: .65; flex: none; }
  .gal-strip img:hover { opacity: 1; } .gal-strip img.on { border-color: ${ACC}; opacity: 1; }`;
  document.head.appendChild(st);
  const gal = document.createElement('div'); gal.className = 'gal'; gal.setAttribute('role', 'dialog'); gal.setAttribute('aria-label', "André's photos");
  gal.innerHTML = `<div class="gal-box"><div class="gal-top"><b>ANDRÉ · PHOTOS</b><span></span><a download>SAVE</a><button class="x" aria-label="Close" title="Close (Esc)">×</button></div>
    <div class="gal-big"><img alt=""><button class="p" aria-label="Previous photo">‹</button><button class="n" aria-label="Next photo">›</button></div><div class="gal-strip"></div></div>`;
  document.body.appendChild(gal);
  const $g = s => gal.querySelector(s);
  function galShow() {
    gal.classList.toggle('empty', !shots.length);
    if (!shots.length) { $g('.gal-top span').textContent = 'NO PHOTOS YET · TAKE THE YOKE, THEN F FOR THE CAMERA'; return; }
    const s = shots[cur], src = t => t.url || (t.thumb ||= t.img.toDataURL('image/jpeg', .9));   // the small copy until the full one is ready
    $g('.gal-big img').src = src(s); $g('.gal-big img').alt = `Photo ${s.n}`;
    $g('.gal-top span').textContent = `PHOTO ${s.n} · ${cur + 1} / ${shots.length}`;
    const a = $g('.gal-top a'); a.href = s.url || src(s); a.download = `saucer-andre-${String(s.n).padStart(2, '0')}.png`;
    $g('.gal-strip').innerHTML = shots.map((t, k) => `<img data-k="${k}" class="${k === cur ? 'on' : ''}" src="${src(t)}" alt="Photo ${t.n}">`).join('');
    $g('.gal-big .p').hidden = $g('.gal-big .n').hidden = shots.length < 2;
    draw();
  }
  function open(k = cur) { cur = k; gal.classList.add('on'); galShow(); }
  function close() { gal.classList.remove('on'); }
  const step = d => { if (!shots.length) return; cur =(cur + d + shots.length) % shots.length; galShow(); };
  gal.addEventListener('pointerdown', e => e.stopPropagation());
  gal.addEventListener('click', e => {
    if (e.target === gal || e.target.closest('.x')) return close();
    if (e.target.closest('.p')) return step(-1);
    if (e.target.closest('.n')) return step(1);
    const t = e.target.closest('.gal-strip img'); if (t) { cur = +t.dataset.k; galShow(); }
  });
  // while it's open the keys belong to the gallery, not the ship
  const keyTrap = e => {
    if (!gal.classList.contains('on')) return;
    e.stopImmediatePropagation();
    if (e.type !== 'keydown') return;
    if (e.key === 'Escape') close(); else if (e.key === 'ArrowLeft') step(-1); else if (e.key === 'ArrowRight') step(1);
    e.preventDefault();
  };
  addEventListener('keydown', keyTrap, true); addEventListener('keyup', keyTrap, true);

  mesh.userData.click = (uv) => {
    if (!shots.length) return open();
    const x = uv.x * W, y = (1 - uv.y) * H;
    if (y >= TY && y <= TY + TH) {
      const k = Math.floor((x - PX) / (TW + 7));
      if (k >= 0 && k < shots.length && k < 5) open(k);
    } else open(cur);                       // anywhere else on the light table opens the gallery
  };

  if (screen.hit) screen.hit.userData.click = () => open(cur);   // anywhere on the camera station
  mesh.userData.hint = () => 'PHOTOS';
  if (screen.hit) screen.hit.userData.hint = () => 'PHOTOS';

  draw();
  return {
    open, close, get isOpen() { return gal.classList.contains('on'); },
    add(url) {                              // a copy at screen size, made before the blob URL is freed
      const n = ++count, im = new Image();
      im.onload = () => {
        const c = document.createElement('canvas'); c.width = PW * 2; c.height = PH * 2;
        const ar = im.width / im.height, want = 16 / 10;
        let sw = im.width, sh = im.height, sx = 0, sy = 0;
        if (ar > want) { sw = sh * want; sx = (im.width - sw) / 2; } else { sh = sw / want; sy = (im.height - sh) / 2; }
        c.getContext('2d').drawImage(im, sx, sy, sw, sh, 0, 0, c.width, c.height);
        const shot = { img: c, n, url: null }; shots.unshift(shot);
        if (shots.length > KEEP) { const old = shots.pop(); if (old.url) URL.revokeObjectURL(old.url); }
        cur = 0; draw(); if (gal.classList.contains('on')) galShow();
        fetch(url).then(r => r.blob()).then(b => { shot.url = URL.createObjectURL(b); if (gal.classList.contains('on')) galShow(); }).catch(() => {});   // own full-size copy: the flight frees its blob URLs when it stops
      };
      im.src = url;
    },
    refresh: draw,
    get count() { return shots.length; }
  };
}
