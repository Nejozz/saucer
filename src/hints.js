// Control hints: each time a control is needed (taking the yoke, orbit, camera...), a small card shows 1-3 keys for it.
// Each key chip dims as soon as the player uses it; the card fades when all are used (or after a while).
// Shown every time (Nejat, 2026-12-07; they used to show once ever). The card sits just above the toolbar.
const CSS = `
  .hints { position: fixed; left: 50%; bottom: 142px; transform: translate(-50%, 8px); z-index: 7; pointer-events: none; display: flex; gap: 6px;
    padding: 6px 8px; background: rgba(6,9,16,.86); border: 1px solid #ffd36b55; border-radius: 8px; opacity: 0; transition: opacity .35s, transform .35s;
    font: 700 11px ui-monospace, Menlo, monospace; letter-spacing: .06em; color: #cfe6ff; white-space: nowrap; }
  .hints.on { opacity: 1; transform: translate(-50%, 0); }
  .hints span { display: flex; align-items: center; gap: 6px; padding: 3px 7px; border-radius: 5px; transition: opacity .3s; }
  .hints kbd { font: inherit; color: #15121c; background: #ffd36b; padding: 1px 6px; border-radius: 3px; }
  .hints span.done { opacity: .28; }
`;

export function makeHints(dom) {
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  const el = document.createElement('div'); el.className = 'hints'; el.setAttribute('role', 'status');
  document.body.appendChild(el);
  // keep the card 10 px above whatever bar is showing at the bottom (the toolbar wraps to two rows in narrow windows)
  function place() {
    let top = innerHeight - 24;
    for (const b of document.querySelectorAll('.fl-modes, .fl-filters, .fl-stack, .act-bar')) {
      const r = b.getBoundingClientRect();
      if (r.height && r.bottom > innerHeight * 0.5 && getComputedStyle(b).display !== 'none' && getComputedStyle(b).visibility !== 'hidden') top = Math.min(top, r.top);
    }
    el.style.bottom = (innerHeight - top + 10) + 'px';
  }
  let cur = null, timer = 0, follow = 0;
  function hide() {
    el.classList.remove('on'); cur = null; clearTimeout(timer); clearInterval(follow);
  }
  // chips: [{ keys: 'W / S', label: 'thrust', on: ['KeyW', 'KeyS'] }]; on holds key codes, 'drag' or 'wheel'
  function show(id, chips) {
    if (cur?.id === id) return;                    // already showing
    // a new control replaces the card at once: the moment for the old one has passed
    cur = { id, chips: chips.map(c => ({ ...c, done: false })) };
    el.innerHTML = cur.chips.map(c => `<span><kbd>${c.keys}</kbd>${c.label}</span>`).join('');
    place(); clearInterval(follow); follow = setInterval(place, 250);   // bars come and go (camera panel, filter strip)
    requestAnimationFrame(() => el.classList.add('on'));
    clearTimeout(timer); timer = setTimeout(hide, 22000);
  }
  function used(what) {
    if (!cur) return;
    cur.chips.forEach((c, i) => { if (!c.done && c.on.includes(what)) { c.done = true; el.children[i]?.classList.add('done'); } });
    if (cur.chips.every(c => c.done)) { clearTimeout(timer); timer = setTimeout(hide, 900); }
  }
  addEventListener('keydown', e => used(e.code));
  dom.addEventListener('wheel', () => used('wheel'), { passive: true });
  let down = null;
  dom.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY }; });
  dom.addEventListener('pointermove', e => { if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 12) { used('drag'); down = null; } });
  addEventListener('pointerup', () => { down = null; });

  return {
    show,
    dismiss(id) { if (cur?.id === id) hide(); },   // the moment has passed (e.g. let go of the yoke)
    reset() {}                      // nothing to reset any more: hints show every time
  };
}
