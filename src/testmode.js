// Test mode and switches, read from the URL (query string or hash).
//
//   ?paused&t=12            freeze time at 12 seconds; the frame is identical on every load
//   &view=pilot             start from a named camera view (see VIEWS in main.js)
//   &off=hatch,ink,space    switch parts off, to find which part causes a visual problem
//   &cam=x,y,z,lx,ly,lz     camera at x,y,z looking at lx,ly,lz
//   &act=andre-talk,botch-jazz   trigger expressions (see ACTS in main.js)
//   &seq=1.8               put the cinematic timeline at 1.8 s (Theatre.js)
//   &vista=neptune         show a planet vista outside the window
//   ?studio                open the Theatre.js timeline editor
//   &look=comic             start in the comic look (default: real)
//   &off=ao,bloom,shadows   (realistic-look parts)
//   &lowres                 render at half resolution (fast screenshots)
//   &play=1 / &play=s5      run Act 1 from the start / from Scene 5 (&pick=pod,board auto-clicks)
//   &seed=7                 change the random seed (stars, dust)
//   ?dev                    style tools (G settings panel, L look, K style) on a public copy;
//                           they are always on when the game runs on this machine (localhost)
//   ?player                 turn them off locally, to see the game as players will
//
// When a paused frame is final, window.SAUCER.ready becomes true and the
// <html> element gets data-ready="1". Screenshot tools wait for that, never for a fixed time.

const raw = (location.search.slice(1) + '&' + location.hash.slice(1)).split('&').filter(Boolean);
const P = {};
for (const kv of raw) { const [k, v = ''] = kv.split('='); P[decodeURIComponent(k)] = decodeURIComponent(v); }

export const test = {
  paused: 'paused' in P,
  t: P.t !== undefined ? parseFloat(P.t) : 0,
  view: P.view || null,
  lowres: 'lowres' in P,
  look: (P.look === 'moebius' ? 'comicbook' : P.look) || null,   // the comic book look was called moebius until 2026-12-07
  cam: P.cam || null,
  act: P.act || null,
  seq: P.seq || null,
  vista: P.vista || null,
  seed: P.seed ? parseInt(P.seed, 10) : 1,
  off: new Set((P.off || '').split(',').filter(Boolean)),
  has: (k) => k in P,
  // style tools: on for the local dev server, off for players on the published game
  dev: !('player' in P) && ('dev' in P || ['localhost', '127.0.0.1', '[::1]', ''].includes(location.hostname))
};

// Seeded random (mulberry32): same seed, same stars, same dust, every load.
let s = test.seed >>> 0;
export function rand() {
  s |= 0; s = (s + 0x6D2B79F5) | 0;
  let t = Math.imul(s ^ (s >>> 15), 1 | s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
