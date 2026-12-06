// First-use hints: the moment a control is first needed, a small card shows 1-3 keys for it.
// Each key chip dims as soon as the player uses it; the card fades when all are used (or after a while).
// A hint is shown once ever (localStorage); `?hints=reset` or SAUCER.hints.reset() brings them back.
const KEY = 'saucer.hints.v1';
const CSS = `
  .hints { position: fixed; left: 50%; bottom: 142px; transform: translate(-50%, 8px); z-index: 7; pointer-events: none; display: flex; gap: 6px;
    padding: 6px 8px; background: rgba(6,9,16,.86); border: 1px solid #ffd36b55; border-radius: 8px; opacity: 0; transition: opacity .35s, transform .35s;
    font: 700 11px ui-monospace, Menlo, monospace; letter-spacing: .06em; color: #cfe6ff; white-space: nowrap; }
  .hints.on { opacity: 1; transform: translate(-50%, 0); }
  .hints span { display: flex; align-items: center; gap: 6px; padding: 3px 7px; border-radius: 5px; transition: opacity .3s; }
  .hints kbd { font: inherit; color: #15121c; background: #ffd36b; padding: 1px 6px; border-radius: 3px; }
  .hints span.done { opacity: .28; }
  html.photo-on .hints { bottom: 112px; }
`;

export function makeHints(dom) {
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  const el = document.createElement('div'); el.className = 'hints'; el.setAttribute('role', 'status');
  document.body.appendChild(el);
  let seen = {};
  try { seen = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { seen = {}; }
  if (new URLSearchParams(location.search).get('hints') === 'reset') seen = {};
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(seen)); } catch { /* private mode */ } };

  let cur = null, timer = 0, queue = [];
  function hide() {
    el.classList.remove('on'); cur = null; clearTimeout(timer);
    if (queue.length) setTimeout(() => { const [id, chips] = queue.shift(); show(id, chips); }, 450);
  }
  // chips: [{ keys: 'W / S', label: 'thrust', on: ['KeyW', 'KeyS'] }]; on holds key codes, 'drag' or 'wheel'
  function show(id, chips) {
    if (seen[id]) return;
    if (cur) {                                     // one card at a time: the next waits, and the current one hurries up
      if (cur.id !== id && !queue.some(q => q[0] === id)) { queue.push([id, chips]); clearTimeout(timer); timer = setTimeout(hide, 6000); }
      return;
    }
    seen[id] = 1; save();
    cur = { id, chips: chips.map(c => ({ ...c, done: false })) };
    el.innerHTML = cur.chips.map(c => `<span><kbd>${c.keys}</kbd>${c.label}</span>`).join('');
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
    dismiss(id) { if (cur?.id === id) hide(); queue = queue.filter(q => q[0] !== id); },   // the moment has passed (e.g. let go of the yoke)
    reset() { seen = {}; save(); }
  };
}
