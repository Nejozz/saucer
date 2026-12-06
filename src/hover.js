import * as THREE from 'three';

// One look for everything you can touch: a hand cursor, a ring and a small label beside it.
// Story spots (act1.js) wear the same ring and label all the time and pulse while the story waits for them;
// devices (fabricator, camera station, scanner tile, yoke...) show it only under the mouse.
// Providers are asked in order; each gets the ray and returns null, or { label, point } (label null = cursor only).
const CSS = `
  .touch { position: fixed; left: 0; top: 0; pointer-events: none; z-index: 6; display: none; }
  .touch i, .act-spot i { position: absolute; left: -11px; top: -11px; width: 18px; height: 18px; border: 3px solid #ffd36b; border-radius: 50%;
    box-shadow: 0 0 0 3px rgba(0,0,0,.45), 0 0 12px #ffd36b66; }
  .touch span, .act-spot span { position: absolute; left: 14px; top: -10px; white-space: nowrap; background: rgba(8,8,18,.8); color: #ffd36b; padding: 1px 7px;
    font: 700 11px ui-monospace, Menlo, monospace; letter-spacing: .08em; border-radius: 2px; }
`;

export function makeHover(dom, camera) {
  const style = document.createElement('style'); style.textContent = CSS; document.head.appendChild(style);
  const tag = document.createElement('div'); tag.className = 'touch'; tag.innerHTML = '<i></i><span></span>';
  document.body.appendChild(tag);
  const label = tag.querySelector('span');
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), v = new THREE.Vector3();
  const providers = [];
  let at = null, held = false;

  function hide() { tag.style.display = 'none'; if (!held) dom.style.cursor = 'grab'; }
  function refresh() {
    if (!at || held) return hide();
    const r = dom.getBoundingClientRect();
    ndc.set((at.x - r.left) / r.width * 2 - 1, -(at.y - r.top) / r.height * 2 + 1);
    ray.setFromCamera(ndc, camera);
    let got = null;
    for (const p of providers) { got = p(ray); if (got) break; }
    if (!got) return hide();
    dom.style.cursor = 'pointer';
    if (!got.label) { tag.style.display = 'none'; return; }
    v.copy(got.point).project(camera);
    label.textContent = got.label;
    tag.style.transform = `translate(${(v.x + 1) / 2 * r.width + r.left}px, ${(1 - v.y) / 2 * r.height + r.top}px)`;
    tag.style.display = 'block';
  }
  dom.addEventListener('pointermove', e => { at = { x: e.clientX, y: e.clientY }; refresh(); });
  dom.addEventListener('pointerdown', () => { held = true; tag.style.display = 'none'; });
  addEventListener('pointerup', () => { held = false; refresh(); });
  dom.addEventListener('pointerleave', () => { at = null; hide(); });

  return {
    add(p, first) { first ? providers.unshift(p) : providers.push(p); },
    update: refresh                 // every frame: the camera moves under a still mouse
  };
}
