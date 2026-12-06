// Cinematics with Theatre.js: keyframe the camera, the ship and Hubert on a timeline.
//
// - @theatre/core (Apache-2.0) always loads; it plays timelines.
// - The visual editor, @theatre/studio (AGPL-3.0), loads only when the page is opened with ?studio.
//   It is a design-time tool and never ships inside the game.
//
// Where the timeline comes from, first match wins:
//   1. the artifact's database (document settings/theatre), when running on claude.ai
//   2. the project file cinema/saucer.theatre.json
// In the editor: drag values, press keyframe dots, Space plays. "Save timeline" in the settings
// panel stores it (database on claude.ai; it also downloads the JSON so it can go into cinema/).
import * as THREE from 'three';

const STUDIO_URL = new URL('../vendor/theatre-studio.js', import.meta.url).href;   // served with the game
const within = (p, ms) => Promise.race([p, new Promise(r => setTimeout(() => r(null), ms))]);

export async function makeCinema({ camera, ship, space, test }) {
  // loaded on demand: if Theatre.js can't load, only the cinematics are missing, never the game
  const { getProject, types } = await import('@theatre/core');
  let studio = null;
  if (test.has('studio')) {
    try { studio = (await import(STUDIO_URL)).default; studio.initialize(); }
    catch (e) { console.warn('Theatre studio could not load:', e); }
  }

  // ---- load a saved timeline
  let state = null, doc = null;
  try {
    if (window.claude && typeof window.claude.use === 'function') {
      const db = await within(window.claude.use('db'), 4000);
      if (db) {
        doc = db.doc('settings/theatre');
        const snap = await within(doc.get(), 6000);
        if (snap && snap.exists && snap.data().state) state = JSON.parse(JSON.stringify(snap.data().state));
      }
    }
  } catch (e) { console.warn('Timeline database not available:', e && e.code); }
  if (!state) {
    try { const r = await fetch('./cinema/saucer.theatre.json'); if (r.ok) state = await r.json(); } catch {}
  }

  const project = getProject('Saucer', state ? { state } : undefined);
  const sheet = project.sheet('Act 1');
  const fine = { nudgeMultiplier: 0.02 };

  // ---- what can be animated
  const camObj = sheet.object('Camera', {
    takeOver: types.boolean(false, { label: 'take over camera' }),
    position: types.compound({ x: types.number(0, fine), y: types.number(1.9, fine), z: types.number(0.3, fine) }),
    lookAt: types.compound({ x: types.number(0, fine), y: types.number(1.35, fine), z: types.number(-5, fine) }),
    fov: types.number(62, { range: [20, 110] }),
    roll: types.number(0, { range: [-3.15, 3.15] })
  });
  const shipObj = sheet.object('Ship', {
    roll: types.number(0, { range: [-6.3, 6.3], nudgeMultiplier: 0.05 }),   // barrel roll: the stars spin round the cabin
    speed: types.number(14, { range: [0, 400] })                              // space dust speed
  });
  const hubObj = sheet.object('Hubert', {
    mood: types.stringLiteral('neutral', { neutral: 'neutral', disapproval: 'disapproval', delighted: 'delighted', alarm: 'alarm' })
  });

  // The timeline only drives the scene while it plays, while the editor is open, or in a test (&seq=).
  // Otherwise the game runs as normal and the saved timeline just waits.
  let playing = false;
  const driving = () => playing || !!studio || test.has('seq');
  const C = { active: false, pos: new THREE.Vector3(), look: new THREE.Vector3(), fov: 62, roll: 0, was: false };
  let lastShip = null, lastMood = null;
  // Values are read straight from the objects every frame (obj.value is synchronous),
  // so a paused test frame shows exactly the timeline position it asked for.
  function read() {
    const v = camObj.value;
    C.active = v.takeOver;
    C.pos.set(v.position.x, v.position.y, v.position.z);
    C.look.set(v.lookAt.x, v.lookAt.y, v.lookAt.z);
    C.fov = v.fov; C.roll = v.roll;
    lastShip = shipObj.value;
    lastMood = hubObj.value.mood;
  }

  await project.ready;
  if (test.has('seq')) sheet.sequence.position = parseFloat(test.seq) || 0;

  const userFov = camera.fov;
  return {
    sheet, project, studio,
    // call after the walker has placed the camera: the timeline wins while "take over camera" is on
    get playing() { return playing; },
    apply() {
      if (!driving()) return;
      read();
      if (lastShip) { space.group.rotation.z = -lastShip.roll; space.state.speed = lastShip.speed; }
      if (lastMood && ship.hubert.mood !== lastMood) ship.hubert.setMood(lastMood);
      if (C.active) {
        C.was = true;
        camera.position.copy(C.pos);
        camera.lookAt(C.look);
        camera.rotateZ(C.roll);
        if (camera.fov !== C.fov) { camera.fov = C.fov; camera.updateProjectionMatrix(); }
      } else if (C.was) { C.was = false; camera.fov = userFov; camera.updateProjectionMatrix(); }
    },
    async play() {
      sheet.sequence.position = 0; playing = true;
      await sheet.sequence.play({ iterationCount: 1 });
      playing = false;
      space.group.rotation.z = 0; space.state.speed = 14;
      ship.hubert.setMood('neutral');
      if (C.was) { C.was = false; camera.fov = userFov; camera.updateProjectionMatrix(); }
    },
    stop() { sheet.sequence.pause(); },
    async save() {
      if (!studio) return 'Open the editor first (?studio)';
      const content = studio.createContentOfSaveFile('Saucer');
      let where = [];
      if (doc) { try { await doc.set({ state: content }); where.push('saved'); } catch (e) { console.warn(e); } }
      try {   // also offer the file, for cinema/saucer.theatre.json in the project folder
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([JSON.stringify(content, null, 2)], { type: 'application/json' }));
        a.download = 'saucer.theatre.json'; a.click();
        where.push('downloaded');
      } catch {}
      return where.length ? 'Timeline ' + where.join(' and ') : 'Could not save the timeline here';
    }
  };
}
