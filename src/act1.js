// Act 1 (script: docs/act-1-script.md, Draft 4). Built: Scene 1 ("A Light Day"), Scene 2 ("The Drama"), Scene 3 ("Hello") and Scene 4 ("The Address").
//
// How it runs: each scene is a generator. It yields what it is waiting for:
//   { wait: seconds }       a pause
//   { line: ... }           a speech bubble; done after its duration, or earlier on click / Space
//   { until: () => bool }   a condition (a click, a countdown)
// The runner is stepped from main.js with the game's dt, so paused test frames are exact:
// ?paused&play=s5&t=20 is always the same frame.
import * as THREE from 'three';
import { makeAudio } from './audio.js';
import { makeDrama } from './drama.js';
import { makeHologram } from './hologram.js';
import { makeFlight } from './flight.js';
import { makeSysMap } from './sysmap.js';
import { PLANETS } from './planets.js';
import { ORBITS } from './skyar.js';

const NAMES = { andre: 'ANDRÉ', botch: 'BOTCH', hubert: 'HUBERT', record: 'THE RECORD', translator: 'GIBBERISH-TO-GIST 3000', sultan: 'SULTAN ALPTEKIN · TRANSLATED', vizier: 'GRAND VIZIER CEVDET · TRANSLATED' };
const PROBE_FROM = new THREE.Vector3(-22, 5, -48);   // where Voyager comes from: in view through the front window
const MOOD_CSS = { neutral: '#5fb7ff', disapproval: '#ffb347', delighted: '#ff6ad5', alarm: '#ff2a1a' };

export function makeAct1({ scene, camera, renderer, ship, crew, space, lights, walker, VIEWS, test, hud, vistas, hover, hints, post }) {
  const audio = makeAudio();
  // STORY is locked on the published game for now (Nejat, 2026-12-07); it still plays locally and with ?dev
  const storyLocked = !test.dev;
  const ui = buildUI(storyLocked);
  const hub = ship.hubert;
  const flight = makeFlight({ vistas, walker, camera, ship, crew, renderer, audio, test, post, space, hints });

  // ---------- state ----------
  const S = {
    on: false, t: 0, threads: [], line: null, skip: false,
    counters: { incidents: 3, sighs: 30, repair: 0 },
    clickables: {}, seen: new Set(), hubertClicks: 0,
    roll: null, flash: 0, fovKick: 0, shake: 0, warp: 0,
    stick: { armed: false, pulled: false, early: 0 }, hopPressed: false,
    probe: null, chapter: 0, paused: false
  };

  // ---------- clickable spots (invisible spheres on layer 3; the camera never renders them) ----------
  const ray = new THREE.Raycaster(); ray.layers.set(3);
  const spots = new THREE.Group(); scene.add(spots);
  const spot = (name, label, pos, r) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(r, 8, 6), new THREE.MeshBasicMaterial());
    m.position.copy(pos); m.layers.set(3); m.userData.spot = name; spots.add(m);
    const el = document.createElement('div'); el.className = 'act-spot'; el.innerHTML = `<i></i><span>${label}</span>`;
    ui.root.appendChild(el);
    S.clickables[name] = { name, label, mesh: m, el, active: false };
  };
  const A = ship.anchors;
  spot('pod', 'Food pod', A.pod, 0.75);
  spot('board', 'Research board', A.board, 0.8);
  spot('window', 'Window', A.window, 0.7);
  spot('joystick', 'Yoke', A.joystick, 0.35);
  spot('hubert', 'Hubert', A.hubert, 0.6);
  spot('hop', 'HOP (SHORT)', A.hop, 0.22);
  spot('botch', 'Botch · Pilot', A.joystick, 0.5);   // only while there's a ship to fly (see update)
  const setActive = (names) => { for (const k in S.clickables) S.clickables[k].active = names.includes(k); };

  // pointer: a click is a press and release without much drag (dragging looks around)
  const dom = renderer.domElement;
  const ndc = new THREE.Vector2();
  let down = null;
  const spotHit = () => {
    const hits = ray.intersectObjects(spots.children.filter(m => S.clickables[m.userData.spot].active));
    return hits.length ? hits[0].object.userData.spot : null;
  };
  const pick = (e) => {
    const r = dom.getBoundingClientRect();
    ndc.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1);
    ray.setFromCamera(ndc, camera);
    return spotHit();
  };
  // a story spot under the mouse: hand cursor only (its ring and label are already on screen)
  hover?.add(r => {
    if (!S.on || S.paused || flight.photo) return null;
    ray.ray.copy(r.ray);
    return spotHit() ? { label: null } : null;
  }, true);
  dom.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY }; audio.unlock(); });
  dom.addEventListener('pointerup', e => {
    if (!S.on || S.paused || !down) { down = null; return; }
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y); down = null;
    if (moved > 6) return;
    if (flight.photo) return;                     // clicks don't skip lines behind the camera
    const name = pick(e);
    if (S.jumpTh) { S.jumpSkip = true; return; }   // a click skips the jump
    if (name) onClick(name); else S.skip = true;
  });
  addEventListener('keydown', e => {
    if (!S.on || test.paused) return;
    if (['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target?.tagName)) return;   // typing in the settings panel
    if (e.code === 'KeyM') audio.toggle();
    if (e.code === 'Space') { e.preventDefault(); if (S.paused) return; if (flight.photo) flight.shoot(); else if (S.stick.armed) onClick('joystick'); else S.skip = true; }
    if (e.repeat) return;
    if (S.freeFly) { if (e.code === 'Escape') toMenu(); return; }   // no story to pause or skip
    if (e.code === 'Escape') setPaused(!S.paused);
    if (e.code === 'KeyB') jump(S.chapter - 1);
    if (e.code === 'KeyN') jump(S.chapter + 1);
    if (e.code === 'KeyR') jump(S.chapter);
  });
  ui.root.querySelector('.act-skipcard button')?.addEventListener('click', () => { S.skip = true; });

  // ---------- script helpers ----------
  const words = s => s.split(/\s+/).length;
  const say = (who, text, o = {}) => ({ line: { who, text, dur: o.dur ?? Math.min(7.5, Math.max(2, 1.2 + words(text) * 0.34)), mood: o.mood, expr: o.expr, sfx: o.sfx } });
  const wait = s => ({ wait: s });
  const until = f => ({ until: f });
  const mood = m => ({ act: () => hub.setMood(m) });
  const act = f => ({ act: f });
  const counter = (k, v) => act(() => { S.counters[k] = v; ui.counter(k, v); audio.tick(); });
  const look = (who, target) => act(() => { crew[who].gaze.target.copy(typeof target === 'function' ? target() : target); });

  const RADAR = new THREE.Vector3(0, 1.2, -3.7 + ship.CK);   // the radar lies on the desk

  // ---------- Scene 1: "A Light Day" ----------
  const AHEAD = new THREE.Vector3(0, 1.7, -40);
  function* s1Open() {
    walker.goTo(...VIEWS.front, 1.4);                 // facing the crew: we meet them first
    crew.setScripted(true);
    hub.setMood('neutral');
    ui.counters(true);
    S.counters.incidents = 3; S.counters.sighs = 31; S.counters.repair = 61;
    ui.counter('incidents', 3); ui.counter('sighs', 31); ui.counter('repair', 61);
    yield look('andre', AHEAD); yield look('botch', A.joystick);
    yield wait(1.2);
    yield say('botch', 'Almost… almost… got it!');
    yield act(() => { audio.clunk(); S.flash = 0.25; S.shake = 0.35; crew.botch.excited(1.5); });
    yield wait(0.55);
    yield look('andre', () => crew.botch.eyeHeight());
    yield say('andre', "That's the third time today the ship has made that noise.", { expr: 'annoyed' });
    yield mood('disapproval');
    yield act(() => audio.chirp());
    yield say('hubert', "Fourth. I'm rounding down out of kindness.");
    yield counter('incidents', 4);
    yield look('botch', A.hubert);
    yield say('botch', 'Thank you, Hubert!', { expr: 'excited' });
    yield say('hubert', 'It was not a compliment.');
    yield look('botch', () => crew.andre.eyeHeight());
    yield say('botch', "It's the noise of progress!");
    yield say('andre', `It's the noise of "we're all going to die." Subtle difference.`, { expr: 'annoyed' });
    yield mood('neutral');
    yield act(() => { audio.ping(); ship.radar.ping = 3; crew.botch.excited(2); });
    yield wait(0.5);
    yield look('botch', RADAR);
    yield say('botch', "André. ANDRÉ. The dish works! We're getting something!", { expr: 'excited' });
    yield look('andre', RADAR);
    yield say('andre', 'Static.');
    yield say('botch', "Static with *structure*. Hubert, where's it coming from?");
    yield act(() => walker.goTo(...VIEWS.pilot, 1.8));   // turn round: the yellow star, dead ahead
    yield look('andre', AHEAD); yield look('botch', AHEAD);
    yield wait(0.9);
    yield say('hubert', "That small yellow star, dead ahead. Distance: one hundred and seventy-three AU. Twenty-five point nine billion kilometers. In units you'll appreciate: one light-day.");
    yield look('andre', () => crew.botch.eyeHeight());
    yield say('andre', 'A light day. Finally. I could use one of those.');
    yield look('botch', () => crew.andre.eyeHeight());
    yield say('botch', "It's a *distance*, André.");
    yield say('andre', 'I know. Let me have this.');
    yield say('hubert', 'Light takes a full day to get here. Every broadcast we receive is already a day old.');
    yield say('andre', "So we're about to watch yesterday. Great. I don't need more of that.");
    yield wait(1.2);
    crew.setScripted(false);
  }

  // optional: what each object says when clicked. Never required; the story waits for it.
  const CLICKS = ['pod', 'board', 'window', 'joystick', 'hubert'];
  const EXCHANGES = {
    pod: [
      say('andre', 'Left side is mine. It contains one lunch.'),
      say('botch', 'And the right side is *ours*!', { expr: 'excited' }),
      say('andre', 'The right side is yours. It contains a crime scene.'),
      say('botch', 'It says "help yourself"!'),
      say('andre', 'So does the mold.', { expr: 'annoyed' })
    ],
    board: [
      say('botch', 'My Fascinating Things! Three hundred and twelve entries. Did you know Andromeda is heading straight for this galaxy?', { expr: 'excited' }),
      say('andre', "So we'll be neighbors. Great. I'll start complaining about the noise now."),
    ],
    window: [
      say('andre', "Nice view. It's the same one as yesterday. Fun fact: it's mostly nothing."),
      say('hubert', 'For the record, "mostly nothing" is accurate. I\'d like that logged.'),
      say('botch', 'You said "Andromeda" this morning like it\'s a swear word.'),
      say('andre', 'I said it like I miss it. It has a nice bar.')
    ],
    joystick: [
      say('botch', "Don't touch that, it's load-bearing."),
      say('andre', 'Everything on this ship is load-bearing, according to you.'),
      say('hubert', 'The ship disagrees. Out loud. Every day.')
    ]
  };
  function* exchange(name) {
    if (name === 'hubert') {
      S.hubertClicks++;
      const before = hub.mood;                    // the scene's mood comes back afterwards
      if (S.hubertClicks === 1) { hub.setMood('disapproval'); yield say('hubert', "Please don't click me."); }
      else if (S.hubertClicks === 2) yield say('hubert', "I'm choosing to read that as affection.");
      else { hub.setMood('delighted'); yield say('hubert', '…Fine. It\'s nice.'); yield wait(1.2); }
      hub.setMood(before);
      return;
    }
    for (const step of EXCHANGES[name]) yield step;
  }

  // ---------- Scene 2: "The Drama" (on the big screen on Botch's side) ----------
  const drama = makeDrama(ship.screens.map);
  const TV = new THREE.Vector3(Math.sin(Math.PI - THREE.MathUtils.degToRad(44)) * 4.18, 1.91, Math.cos(Math.PI - THREE.MathUtils.degToRad(44)) * 4.18 + ship.CK);   // the merged screen mesh has no useful position
  const CAMS = {
    tv: [new THREE.Vector3(-0.1, 1.86, -2.42), new THREE.Vector3(1.75, 1.52, -1.05)],   // Botch, his bowl and the screen
    two: VIEWS.front                                                                    // both of them, for the bickering
  };
  const cut = (name) => act(() => walker.goTo(...CAMS[name], 0.01));
  const shot = (name) => act(() => drama.show(name));
  const dun = () => act(() => audio.dun());
  function* s2Drama() {
    crew.setScripted(true);
    yield look('botch', RADAR);
    yield say('botch', 'Somebody down there is *broadcasting*. Picture *and* sound. Hold on.');
    yield act(() => { audio.zap(); S.flash = 0.2; S.shake = 0.15; drama.show('snow'); walker.goTo(...CAMS.tv, 1.5); });
    yield look('botch', TV);
    yield wait(0.9);
    yield shot('title');
    yield say('botch', "It's a TV!", { expr: 'excited' });
    yield look('andre', TV);
    yield cut('two');
    yield say('andre', "Of course it is. I'm going to need a lie-down.");
    yield act(() => { takeBowl(true); crew.botch.snack(true); });
    yield wait(0.7);
    yield cut('tv');
    yield shot('wide');
    yield wait(1);
    yield say('botch', "Translator's ready. It's about eighty percent accurate.");
    yield cut('two');
    yield say('andre', 'Eighty percent of what?');
    yield cut('tv');
    yield shot('sultan');
    yield say('sultan', 'You have betrayed the… carpet.');
    yield dun();
    yield shot('vizier'); yield wait(0.95);
    yield shot('eyebrow'); yield wait(0.85);
    yield shot('goblet'); yield wait(1.1);
    yield shot('vizier');
    yield say('botch', 'I think it\'s "kingdom."');
    yield cut('two');
    yield look('andre', () => crew.botch.eyeHeight());
    yield say('andre', "You're chewing on the dramatic pause.");
    yield say('botch', "I'm *enhancing* it.");
    yield say('andre', 'Four arms, and not one of them has a napkin.');
    yield look('andre', TV);
    yield cut('tv');
    yield say('vizier', 'My lord. I would never. I just came for the… lunch.');
    yield cut('two');
    yield say('andre', "Nobody's that angry about a rug.");
    yield cut('tv');
    yield shot('goblet'); yield wait(1);
    yield shot('drop');
    yield wait(0.95);
    yield shot('gasp');
    yield dun();
    yield wait(1.25);
    yield cut('two');
    yield act(launchSnack);
    yield wait(0.74);
    yield act(() => { audio.boink(); S.shake = 0.08; crew.andre.state.blink = 0; });
    yield wait(0.7);
    yield say('andre', "That's mine now.");
    yield mood('disapproval');
    yield act(() => audio.chirp());
    yield say('hubert', "Incident five: airborne snack. No injuries. André's dignity is under review.");
    yield counter('incidents', 5);
    yield mood('neutral');
    yield cut('tv');
    yield shot('eyebrow');
    yield say('botch', 'Three out of four arms! Three dramatic zooms! It\'s a *genre*!');
    yield cut('two');
    yield say('andre', "It's a hostage situation, and we're the hostages.");
    yield shot('wide');
    yield act(() => crew.andre.eat());
    yield wait(1.6);
    yield cut('tv');
    yield shot('cousin');
    yield wait(0.9);
    yield cut('two');
    yield say('andre', "…Wait, who's the one in the green?");
    yield say('botch', "The Sultan's cousin. Don't worry, she's about to be betrayed.");
    yield say('andre', 'Good. I like her.');
    yield cut('tv');
    yield act(() => { audio.zap(); drama.show('snow'); }); yield wait(0.7);
    yield shot('ad'); yield wait(0.9);
    yield shot('snow'); yield wait(0.8);
    yield cut('two');
    yield say('andre', 'What was that? That person was inflated. And very happy about a small bucket.');
    yield say('botch', 'Interference. It always cuts out when the people in the bright colors show up.');
    yield look('andre', A.hubert);
    yield say('andre', 'Hubert. Is that interference?');
    yield act(() => audio.chirp());
    yield say('hubert', "That's what Botch calls it.");
    yield say('andre', "That's not an answer.");
    yield say('hubert', "It's a true statement.");
    yield look('andre', TV);
    yield shot('wide');
    yield say('botch', 'Note to self. Everyone down there wears robes, tall hats and enormous sleeves.');
    yield say('andre', 'Everyone? Every day?');
    yield say('botch', 'Excellent question. Yes.');
    yield wait(0.8);
    crew.setScripted(false);
  }

  // the bowl leaves the tray for Botch's hand
  const trayBowl = ship.group.userData.snackBowl;
  function takeBowl(v) { if (trayBowl) trayBowl.visible = !v; }

  // the one snack no arm caught
  const flyer = new THREE.Mesh(new THREE.IcosahedronGeometry(0.036, 0), new THREE.MeshLambertMaterial({ color: 0xffd36b, emissive: 0x4a3510 }));
  flyer.layers.set(1); flyer.visible = false; scene.add(flyer);
  const fly = S.fly = { on: false, t: 0, a: new THREE.Vector3(), b: new THREE.Vector3(), c: new THREE.Vector3() };
  function launchSnack() {
    crew.botch.toss(); S.shake = 0.12;
    fly.on = true; fly.t = 0; flyer.visible = true;
    fly.a.copy(crew.botch.bowlWorld()); fly.b.copy(crew.andre.forehead());
    fly.c.copy(fly.b).add(new THREE.Vector3(-0.1, -0.5, -0.24));
  }
  function updateFlyer(dt) {
    if (!fly.on) return;
    fly.t += dt;
    if (fly.t < 0.74) {                               // up out of the bowl, across the cabin, into his forehead
      const k = fly.t / 0.74; flyer.position.lerpVectors(fly.a, fly.b, k); flyer.position.y += Math.sin(k * Math.PI) * 0.26;
    } else if (fly.t < 1.25) {                        // and straight down into his waiting hand
      const k = (fly.t - 0.74) / 0.51; flyer.position.lerpVectors(fly.b, fly.c, k); flyer.position.y += Math.sin(k * Math.PI) * 0.1;
    } else { fly.on = false; flyer.visible = false; crew.andre.eat(); audio.crunch(); }
    flyer.rotation.x += dt * 14; flyer.rotation.y += dt * 9;
  }
  function clearDrama() {
    drama.off(); takeBowl(false); crew.botch.snack(false);
    fly.on = false; flyer.visible = false; clearScatter();
  }

  // ---------- Scene 3: "Hello" ----------
  // Voyager comes in on the radar and through the window while neither of them will look away.
  const approach = { on: false, k: 0, target: 0 };
  function setApproach(k) {
    approach.k = k;
    ship.radar.blip = { x: 0.78 * (1 - k), y: -0.62 * (1 - k) };
    hud?.setUnknown(Math.max(0, (1 - k) * 200), PROBE_FROM);
    S.probe.approach(k);
  }
  function stopApproach() {
    approach.on = false; approach.k = 0; approach.target = 0;
    ship.radar.blip = null; ship.radar.label = ''; hud?.setUnknown(null); S.probe.approach(0);
  }
  const closeTo = (k) => act(() => { approach.on = true; approach.target = k; });
  function enterDrama() {
    takeBowl(true); crew.botch.snack(true);
    if (!drama.on) drama.show('court');
    walker.goTo(...CAMS.tv, 0.6);
  }
  function* s3Climax() {
    crew.setScripted(true);
    hub.setMood('neutral');
    ui.counters(true);
    if (!drama.on) enterDrama();
    S.quietYoke = true; setActive(['joystick']);    // touching it early gets a "Shh"
    yield look('andre', TV); yield look('botch', TV);
    yield cut('tv');
    yield shot('court');
    yield wait(1.5);
    yield shot('sultan');
    yield say('sultan', 'One among you has betrayed the carpet.');
    yield dun();
    yield wait(1.2);
    yield act(() => { audio.ping(); ship.radar.ping = 3; audio.probeTone(true); setApproach(0.02); });
    yield closeTo(0.2);
    yield shot('vizier');
    yield wait(0.8);
    yield say('hubert', 'Excuse me.');
    yield say('botch', 'Shh!');
    yield closeTo(0.38);
    yield shot('sultan');
    yield say('sultan', 'And that person… is in this room.');
    yield dun();
    yield shot('vizier'); yield wait(0.9);
    yield shot('cousin'); yield wait(0.9);
    yield shot('goblet'); yield wait(0.9);
    yield mood('disapproval');
    yield act(() => audio.chirp());
    yield closeTo(0.5);
    yield say('hubert', 'A small point of order.');
    yield cut('two');
    yield say('andre', 'Not now, Hubert.');
    yield say('hubert', 'Noted.');
    yield cut('tv');
    yield shot('court');
    yield closeTo(0.62);
    yield say('botch', "It's the cousin. It's *definitely* the cousin.");
    yield cut('two');
    yield say('andre', "It's not the cousin. She wouldn't.");
    yield say('botch', "You don't know her!");
    yield say('andre', 'I know her better than I know you.');
    yield cut('tv');
    yield shot('point');
    yield wait(0.9);
  }

  function* s3Count() {
    crew.setScripted(true);
    S.quietYoke = true; setActive(['joystick']);
    yield* countdown();
  }

  function* hop() {
    if (test.paused) console.warn('[act1] hop at', S.t.toFixed(2));
    S.hopPressed = true;
    ship.hop.press(1);
    audio.whump();
    S.flash = 0.9; S.fovKick = 1; S.shake = 0.6;
    crew.botch.excited(3); crew.andre.shocked(2);
    const t0 = S.t;
    while (S.t - t0 < 1.4) {
      const k = (S.t - t0) / 1.4;
      S.warp = Math.sin(Math.PI * k);
      space.state.speed = 14 + 600 * S.warp;
      if (k > 0.4) ship.hop.press(1 - (k - 0.4) / 0.6);
      flicker((S.t * 23 % 1) > 0.5 ? 0.25 : 1);
      yield wait(0);
    }
    S.warp = 0; space.state.speed = 14; ship.hop.press(0); flicker(1);
  }

  // the countdown: Hubert counts, nobody listens, then everybody does. Comedy seconds: 24 real
  // seconds read as "nine", and the player gets the yoke at "three".
  function* countdown() {
    const T = 24, t0 = S.t, k0 = Math.max(0.62, approach.k);
    approach.on = false;
    const left = () => Math.max(0, T - (S.t - t0));
    const shown = (l) => Math.max(0, Math.ceil((l >= 6.2 ? 5 + (l - 6.2) * 4 / 17.8 : l >= 3.4 ? 3 + (l - 3.4) * 2 / 2.8 : l * 3 / 3.4) - 0.4));
    const toWindow = () => {
      hub.setMood('alarm'); audio.alarm(); crew.andre.shocked(5);
      look('andre', PROBE_FROM).act(); look('botch', PROBE_FROM).act();
      walker.goTo(...VIEWS.pilot, 0.01);
    };
    const plan = [
      [24, () => drama.show('point'), ['hubert', 'Nine.', 1.2]],
      [22.6, () => walker.goTo(...CAMS.two, 0.01), ['andre', 'Nine what?', 1.2]],
      [21.2, null, ['hubert', 'Eight.', 1.1]],
      [20, null, ['andre', 'Hubert. Eight *what*?', 1.4]],
      [18.4, null, ['hubert', 'Seconds. Until that object hits us.', 2]],
      [16.2, toWindow, null],
      [15.8, null, ['andre', 'Why didn\'t you *say* something?', 1.9]],
      [13.8, null, ['hubert', 'I said "excuse me." You said "shh."', 2.1]],
      [11.6, () => crew.botch.excited(4), ['botch', "It's coming to say hello!", 1.4]],
      [10.1, () => crew.andre.annoyed(2), ['andre', "It's coming to say hello *through* us.", 1.7]],
      [8.3, () => look('botch', () => crew.andre.eyeHeight()).act(), ['botch', 'Okay okay okay, we should move. Or we wave. Or we wave *while* moving…', 2.0]],
      [6.2, null, ['hubert', 'Five.', 0.8]],
      [5.4, null, ['botch', "…because look at it, André, it's *polite*, and polite things don't…", 2.0]],
      [3.4, () => { walker.goTo(...CAMS.tv, 0.01); drama.show('finger'); }, ['andre', 'Botch.', 0.8]],
      [2.6, () => { S.stick.armed = true; S.quietYoke = false; setActive(['joystick']); ui.prompt('TURN THE YOKE!  [Space / click]'); audio.prompt(); }, ['hubert', 'Three.', 0.7]],
      [1.9, null, ['sultan', 'The traitor is…', 1.7]]
    ];
    let i = 0;
    while (left() > 0 && !S.stick.pulled) {
      const l = left(), n = shown(l);
      ship.radar.label = String(n); ui.impact(n);
      setApproach(k0 + (1 - k0) * (1 - l / T));
      audio.radarTick(n);
      while (i < plan.length && l <= plan[i][0]) {
        const [, f, ln] = plan[i++];
        if (f) f();
        if (ln) showLine({ who: ln[0], text: ln[1], dur: ln[2] });
      }
      if (l < 0.35) { S.stick.pulled = true; S.stick.auto = true; }    // Botch's gesturing arm does it anyway
      yield wait(0);
    }
    S.stick.armed = false; S.quietYoke = false; setActive([]); ui.prompt(null); ui.impact(null);
    stopApproach();
  }

  function* barrelRoll() {
    if (test.paused) console.warn('[act1] roll at', S.t.toFixed(2));
    crew.setScripted(true);
    stopApproach();
    hub.setMood('alarm');
    walker.goTo(...VIEWS.pilot, 0.01);
    ship.joystick.override = { x: 0.1, z: -0.55 };
    audio.yank(); audio.zap(); audio.probeTone(false);
    drama.show('snow');                                // one word before the name
    crew.botch.toss(); scatterSnacks(); crew.botch.snack(false);
    crew.botch.excited(4); crew.andre.shocked(3);
    const t0 = S.t, D = 2.2;
    S.probe.start(t0);
    while (S.t - t0 < D) {
      const k = (S.t - t0) / D;
      const e = k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2;
      S.roll = e * Math.PI * 2;
      S.shake = 0.25 * Math.sin(Math.PI * k);
      space.state.speed = 14 + 220 * Math.sin(Math.PI * k);
      yield wait(0);
    }
    S.roll = null; space.state.speed = 14;
    ship.joystick.override = null;
    audio.grind();
  }

  // everything in the bowl goes up during the roll
  const scatter = Array.from({ length: 9 }, (_, i) => {
    const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.034, 0), new THREE.MeshLambertMaterial({ color: [0x9c5cff, 0x5ce0a0, 0xffd36b][i % 3], emissive: 0x24202c }));
    m.layers.set(1); m.visible = false; scene.add(m);
    return { m, v: new THREE.Vector3() };
  });
  function scatterSnacks() {
    const o = crew.botch.bowlWorld();
    S.scatterT = 0;
    scatter.forEach((s, i) => {
      s.m.position.copy(o); s.m.visible = true;
      s.v.set(Math.cos(i * 2.4) * (0.45 + (i % 3) * 0.2), 0.75 + (i % 4) * 0.22, Math.sin(i * 2.4) * (0.45 + (i % 2) * 0.25));
    });
  }
  function updateScatter(dt) {
    if (S.scatterT == null) return;
    S.scatterT += dt;
    const g = S.scatterT > 1.5 ? 3.4 : 0.15;           // weightless through the roll, then they drop
    for (const s of scatter) {
      s.v.y -= g * dt; s.m.position.addScaledVector(s.v, dt);
      s.m.rotation.x += dt * 5; s.m.rotation.y += dt * 4;
      if (s.m.position.y < 0.12) s.m.visible = false;
    }
    if (S.scatterT > 3.1) clearScatter();
  }
  function clearScatter() { S.scatterT = null; for (const s of scatter) s.m.visible = false; }

  function* s3After() {
    crew.setScripted(true);
    hub.setMood('neutral');
    yield act(() => { walker.goTo(...CAMS.two, 0.01); drama.show('snow'); });
    yield look('andre', TV); yield look('botch', TV);
    yield wait(1.7);                                   // nobody speaks: they stare at the dead screen
    yield say('botch', '…Who was it?');
    yield say('andre', 'Hubert. Get it back.');
    yield mood('disapproval');
    yield act(() => audio.chirp());
    yield counter('incidents', 6);
    yield say('hubert', "Incident six. The signal is gone. You're welcome for the survival.");
    yield look('andre', () => crew.botch.eyeHeight());
    yield say('andre', 'Seatbelt. Always. You should try it.');
    yield look('botch', () => crew.andre.eyeHeight());
    yield say('botch', 'It *waved*, André!', { expr: 'excited' });
    yield say('andre', 'It tried to hit us.');
    yield say('botch', "In space, that's the same thing!");
    yield say('andre', "It's a rock.");
    yield say('botch', 'Rocks don\'t *whisper*, André. Listen.');
    yield mood('neutral');
    yield act(() => audio.probeTone(true));
    yield wait(2.2);
    yield say('hubert', 'Signal analysis: old design. Very low power. Still trying.');
    yield say('andre', 'Nobody leaves messages in the middle of nowhere.');
    yield say('botch', 'Somebody did.');
    yield act(() => audio.probeTone(false));
    yield look('andre', TV);
    yield wait(0.8);
    yield act(() => { crew.andre.eat(); audio.crunch(); });
    yield wait(1.6);
    yield say('andre', 'That thing cost me the ending.');
    yield counter('sighs', 32);
    yield say('hubert', 'Thirty-two.');
    yield say('andre', "That wasn't a sigh. That was rage.");
    yield say('hubert', "I'll open a second counter.");
    yield look('botch', PROBE_FROM);
    yield say('botch', "And now it's gone. We didn't even get a look at it.");
    yield say('hubert', 'I scanned it on the way past.');
    yield look('andre', A.hubert); yield look('botch', A.hubert);
    yield wait(0.7);
    yield say('andre', 'You what.');
    yield say('botch', "Why didn't you *say* so?");
    yield say('hubert', 'Nobody asked.');
    yield wait(0.9);
  }

  // ---------- Scene 4: "The Address" ----------
  const EMITTER = ship.group.userData.holoEmitter;
  const HOLO = EMITTER.pos.clone().add(new THREE.Vector3(0, 0.68, 0));   // standing in the projector's beam
  const holo = makeHologram(scene, HOLO, EMITTER);
  CAMS.holo = [new THREE.Vector3(0, 2.25, 0.35), new THREE.Vector3(0, 1.6, -2.2)];   // high enough that the projector clears the caption
  // the cabin goes quiet round the hologram
  function dimRoom(on) {
    if (on && !S.dimBase) {
      S.dimBase = [lights.cabin.intensity, lights.front.intensity, lights.cabinFill.intensity];
      lights.cabin.intensity *= 0.32; lights.front.intensity *= 0.32; lights.cabinFill.intensity *= 0.42;
    } else if (!on && S.dimBase) {
      [lights.cabin.intensity, lights.front.intensity, lights.cabinFill.intensity] = S.dimBase;
      S.dimBase = null;
    }
  }
  const atHolo = () => { look('andre', HOLO).act(); look('botch', HOLO).act(); };
  function* s4Scan() {
    crew.setScripted(true);
    yield act(() => { audio.zap(); S.flash = 0.14; drama.off(); takeBowl(false); holo.show(); dimRoom(true); walker.goTo(...CAMS.holo, 1.3); atHolo(); });
    yield wait(1.8);
    yield say('botch', 'Look at it. Look at that *antenna*. Somebody built this with their hands.');
    yield say('hubert', 'Forty-nine years old. Still transmitting. Nobody has ever sent anything farther.');
    yield cut('two');
    yield say('andre', "Forty-nine years, and it's alone out here, still working.");
    yield say('hubert', 'Yes.');
    yield say('andre', 'I respect that. Six out of ten.');
    yield cut('holo');
    yield act(() => holo.open());
    yield wait(1.9);
    yield say('botch', "There's a *plate* on it. A gold plate! Hubert, read the plate!", { expr: 'excited' });
  }
  function* s4Record() {
    crew.setScripted(true);
    yield act(() => holo.record());
    yield say('hubert', 'It is a record. Solid optimism, gold-plated. I copied that too. Playing it now.');
    yield act(() => audio.crackle());
    yield wait(1.2);
    yield say('record', 'Hello from the children of planet Earth.', { dur: 3.6 });
    yield mood('delighted');
    yield wait(1.5);
    yield cut('two');
    yield say('botch', 'They said hello.');
    yield say('andre', '…Yeah.');
    yield wait(0.9);
    yield mood('neutral');
    yield cut('holo');
    yield act(() => audio.crackle());
    yield wait(0.7);
    yield say('record', 'Sayın Türkçe bilen arkadaşlarımız, sabah şerifleriniz hayrolsun.', { dur: 4.2 });
    yield say('translator', '"Dear Turkish-speaking friends, may the honors of the morning be upon your heads."', { dur: 4.6 });
    yield cut('two');
    yield act(() => { crew.botch.excited(5); crew.botch.toss(); look('botch', () => crew.andre.eyeHeight()).act(); audio.chirp(); });
    yield say('botch', '"Honors of the morning"! Upon your *heads*! That\'s where the hats go! It\'s the palace! I TOLD you!');
    yield say('andre', '…I hate that this is evidence.');
    yield say('hubert', 'There are fifty-four other languages on this record.');
    yield say('botch', "Hubert, are the Sultan's people on this planet?");
    yield say('hubert', 'The language from the drama is on this planet.');
    yield say('andre', "That's not what he asked.");
    yield say('hubert', "It's a true statement.");
    yield cut('holo');
    yield act(() => { audio.crackle(); audio.jazz(); crew.botch.jazz(true); atHolo(); });
    yield wait(2.4);
    yield say('botch', 'JAZZ! They sent jazz! Into *space*!', { expr: 'excited' });
    yield cut('two');
    yield say('andre', "That's heavy.");
    yield say('botch', "It's *smooth*!");
    yield say('hubert', 'You may continue this argument on your own time.');
    yield act(() => crew.botch.jazz(false));
    yield say('andre', 'Four out of ten.');
  }
  function* s4Earth() {
    crew.setScripted(true);
    yield cut('holo');
    yield act(() => { holo.map(); atHolo(); audio.chirp(); });
    yield wait(1.6);
    yield say('botch', "What's the drawing?");
    yield say('hubert', 'A map. To their star. Third planet.');
    yield act(() => { holo.show(false); ship.radar.earth = true; ship.radar.ping = 3; audio.ping(); walker.goTo(new THREE.Vector3(0.05, 1.72, -1.3), RADAR, 0.8); });
    yield wait(1.7);
    yield cut('two');
    yield look('andre', () => crew.botch.eyeHeight());
    yield say('andre', 'Let me understand this. They put their home address on a probe and threw it at strangers.');
    yield say('hubert', 'In gold.');
    yield wait(0.8);
    yield say('botch', 'Should we go after it?');
    yield say('andre', "Leave it. It's got somewhere to be.");
    yield act(() => { dimRoom(false); walker.goTo(...VIEWS.pilot, 1.5); });
    yield look('botch', AHEAD); yield look('andre', AHEAD);
    yield wait(1.8);
  }
  function* s4Leave() {
    crew.setScripted(true);
    yield say('botch', 'Okay okay okay. Hubert! One big hop to Earth!', { expr: 'excited' });
    yield act(() => audio.grind());
    yield say('hubert', 'Regarding that grinding noise. Hop drive status: thirty-eight percent. I can manage one planet at a time.');
    yield say('botch', 'I can fix it. Mostly.');
    yield say('andre', "So we hop past every planet in this system, one by one, in a ship that's thirty-eight percent ship.");
    yield say('botch', "It's a *tour*!", { expr: 'excited' });
    yield say('hubert', 'Nearest planet on the way in: the eighth. I know where it is. I know nothing else about it.');
    yield say('botch', "Then we'd better pack. We're going to need bigger sleeves.");
    yield say('andre', 'No.');
    yield counter('sighs', 33);
    yield say('hubert', 'Thirty-three.');
    yield say('andre', "I didn't sigh.");
    yield say('hubert', 'You were about to.');
    yield look('botch', A.hop);
    S.hopPressed = false; setActive(['hop']); ui.goal('Press the HOP button');
    const t0 = S.t;
    yield until(() => S.hopPressed || S.t - t0 > 8);
    setActive([]); ui.goal(null);
    yield* hop();
    yield wait(0.4);
    ui.title(true);
    yield wait(4.5);
  }

  // ---------- Act 2, Scene 2: "The Vizier" (Neptune; script: docs/act-2-script.md) ----------
  // The player flies from here on: dialogue runs while they steer, and nothing is on rails.
  CAMS.nep = [new THREE.Vector3(0, 2.25, 0.35), new THREE.Vector3(0, 1.75, -2.2)];   // both pilots, the planet through the window
  const OUTSIDE = new THREE.Vector3(0.2, 2.1, -7);
  const eyeOn = (who, other) => look(who, () => crew[other].eyeHeight());
  function setNeptune(d, storm, mode, planet = 'neptune') {
    drama.off();
    vistas.show(planet); vistas.place(d); vistas.storm(storm, true);
    space.sun.scale.setScalar(ORBITS.neptune[2] / ORBITS[planet][2]);   // the Sun as drawn at Neptune, bigger the closer in we are
    sysmap.visit(planet);
    walker.goTo(...CAMS.nep, 0.01);
    look('andre', OUTSIDE).act(); look('botch', OUTSIDE).act();
    flight.start(mode);
  }
  flight.onFloor = () => {                            // the lowest safe orbit
    if (S.floorSaid || S.freeFly) return;
    S.floorSaid = true; audio.chirp();
    showLine({ who: 'hubert', text: 'That is as low as I go. Any lower and we do not get back out.', dur: 3.6 });
  };
  flight.onPilot = () => { walker.goTo(...CAMS.nep, 0.01); if (!S.line && !S.freeFly) showLine({ who: 'botch', text: 'Engineer *and* pilot. Watch this.', dur: 2.2 }); };
  flight.onShot = (s) => { if (s.eclipse > 0.55) S.eclipseShot = s; };   // the Sun on his edge: the shot Botch asked for

  // ---------- Botch's system map and the jump (sysmap.js; roadmap item 5) ----------
  // Botch is the pilot, so the map is on his desk screen and the jump is his. EXPLORE jumps freely; the story will open jumps itself.
  const sysmap = makeSysMap({ scan: flight.scan, audio, ready: Object.keys(PLANETS), canJump: () => S.freeFly && !S.jumpTh, onJump: to => { S.jumpTh = run(jumpTo(to)); } });
  const openMap = () => { if (flight.on && !flight.photo && !S.jumpTh) { audio.click(); sysmap.open(vistas.name); } };
  flight.onMap = openMap;
  { const traj = ship.screens.traj, plot = traj.draw;
    traj.draw = (g, w, h, t) => (vistas.on ? sysmap.drawMini(g, w, h, t, vistas.name) : plot(g, w, h, t));   // a planet: the trajectory plot becomes his map
    traj.mesh.userData.click = openMap;
    traj.mesh.userData.hint = () => (flight.on && !flight.photo && !S.jumpTh ? 'BOTCH · SYSTEM MAP' : null); }
  const LIGHT_S = 499;                                // seconds light takes for one AU
  function* jumpTo(to) {
    const from = vistas.name, au = sysmap.au(from, to), hours = au * LIGHT_S / 3600;
    S.jumpSkip = false;
    yield act(() => { flight.setPhoto(false); flight.setOutside(false); flight.scan.hide(); flight.takeControls(); walker.goTo(...CAMS.nep, 0.8); crew.botch.excited(4); });
    yield say('botch', 'Hold on to something.', { dur: 1.4 });
    // the fold drive charges on André's desk, then Botch hits HOP
    let t0 = S.t;
    yield until(() => { const k = Math.min(1, (S.t - t0) / 1.3); ship.screens.charge = Math.round(61 + 39 * k); return k >= 1 || S.jumpSkip; });
    yield act(() => { ship.hop.press(1); audio.whump(); S.fovKick = 1; S.shake = 0.5; crew.andre.shocked(2); });
    t0 = S.t; let swapped = false;
    const swap = () => {                              // at the brightest moment: we're somewhere else
      swapped = true; S.flash = 1;
      setNeptune(40, 1, 'fly', to); flight.takeControls();
    };
    yield until(() => {
      const k = Math.min(1, (S.t - t0) / 1.6);
      S.warp = Math.sin(Math.PI * k); space.state.speed = 14 + 600 * S.warp;
      if (k > 0.4) ship.hop.press(1 - (k - 0.4) / 0.6);
      flicker((S.t * 23 % 1) > 0.5 ? 0.3 : 1);
      if (!swapped && (k >= 0.5 || S.jumpSkip)) swap();
      return k >= 1 || S.jumpSkip;
    });
    yield act(() => { S.warp = 0; space.state.speed = 14; ship.hop.press(0); flicker(1); ship.screens.charge = null; });
    // coming in: the planet grows out of the dark
    t0 = S.t;
    yield until(() => {
      const k = S.jumpSkip ? 1 : Math.min(1, (S.t - t0) / 5), e = 1 - Math.pow(1 - k, 3);
      vistas.place(40 + (14 - 40) * e);                // stops far out: the planet should feel enormous, not close
      return k >= 1;
    });
    yield say('hubert', `${au.toFixed(1)} AU. Light needs ${hours.toFixed(1)} hours for that. We took six seconds.`);
  }
  addEventListener('keydown', e => { if (S.jumpTh && (e.code === 'Space' || e.code === 'Escape')) { S.jumpSkip = true; e.stopImmediatePropagation(); } }, true);

  const autopilotLine = () => { if (!S.line) showLine({ who: 'hubert', text: 'Nobody is flying. I will.', dur: 2.2 }); };

  // the first scan of the planet: Hubert finds its human name in the leaked broadcasts
  function* namesTalk() {
    yield act(() => audio.chirp());
    yield say('hubert', 'Their broadcasts call it Neptune. A god of the sea.');
    yield say('botch', "It's the Vizier.");
    yield say('andre', "They named a ball of gas after someone who doesn't exist.");
    yield say('hubert', 'All its moons, too.');
    yield say('botch', '…So the Vizier has *staff*.', { expr: 'excited' });
  }
  flight.scan.onScan = (i) => {
    if (i >= 0 || S.freeFly || S.namesSaid || S.side) return;
    S.namesSaid = true; S.side = run(namesTalk());
  };

  function* n1Arrive() {
    crew.setScripted(true);
    yield act(() => { ui.title(false); S.floorSaid = false; S.namesSaid = false; setNeptune(20, 1, 'fly'); audio.whump(); S.flash = 0.7; S.shake = 0.4; });
    yield wait(1.6);
    yield say('botch', 'There! The little blue one!', { expr: 'excited' });
    yield say('andre', "It's a dot.");
    yield say('hubert', 'It is forty-nine thousand kilometers wide. You are simply far away.');
    yield say('botch', 'Okay okay okay. Somebody hand me the yoke.');
    const t0 = S.t, HOME = new THREE.Vector3(...[-0.968, 0.1, -0.25]).normalize().multiplyScalar(1.45);
    yield until(() => {
      ui.goal(flight.pilot ? (flight.mode === 'orbit' ? 'Fly closer  ·  hold Z' : 'Fly closer  ·  hold W') : 'Take the yoke  ·  click Botch or T');
      if (!flight.pilot && !flight.assisting && S.t - t0 > (test.paused ? 14 : 35)) { flight.assist(HOME, 0.16); autopilotLine(); }   // nobody took the yoke
      return vistas.dist < 2;
    });
    yield act(() => ui.goal(null));
    yield wait(1.2);
    yield say('botch', 'Oh.', { dur: 1.6 });
    yield wait(2);
    yield say('andre', "It's big.");
    yield say('botch', 'That is the nicest thing you have ever said.');
    yield wait(0.5);
  }
  function* n2Vizier() {
    crew.setScripted(true);
    yield act(() => flight.aimAt(vistas.stormPoint()));   // if the player is flying, the nose swings onto the storm
    yield wait(1.2);
    yield say('botch', 'André. Is it looking at us?');
    yield say('andre', "It's weather.");
    yield act(() => { S.wasChase = flight.outside; flight.setOutside(false); if (flight.photo) flight.setPhoto(false); walker.goTo(TV.clone().lerp(new THREE.Vector3(0, TV.y, ship.CK), 0.3), TV, 0.01); drama.show('eyebrow'); look('botch', TV).act(); });
    yield wait(0.25);
    yield dun();
    yield wait(1.25);
    yield act(() => { drama.off(); walker.goTo(...CAMS.nep, 0.01); look('botch', OUTSIDE).act(); if (S.wasChase) flight.setOutside(true); });
    yield wait(1);
    yield say('botch', "It's the *VIZIER*!", { expr: 'excited' });
    yield say('andre', "It's not the Vizier.");
    yield say('botch', "He knows we saw the goblet! I'm naming it the Vizier. Hubert, write that down.");
    yield say('hubert', 'Logged. Winds around the Vizier: two thousand kilometers an hour.');
    yield say('botch', "He's *furious*. I need a picture of that eyebrow.");
    yield act(() => { audio.chirp(); flight.setMode('orbit'); });
    yield say('hubert', 'Orbit locked. André, the camera is yours. F.');
    const n = flight.shots.length, t0 = S.t;
    yield act(() => ui.goal('Take a photo  ·  F, then Space'));
    yield until(() => flight.shots.length > n || (test.paused && S.t - t0 > 1) || S.t - t0 > 45);
    yield act(() => ui.goal(null));
  }
  function* n3Eclipse() {
    crew.setScripted(true);
    yield wait(1.2);                                  // a moment to see the photo card
    yield act(() => { flight.setPhoto(false); if (flight.mode !== 'orbit') flight.setMode('orbit'); });
    if (!S.eclipseShot) {
      yield eyeOn('andre', 'botch');
      yield say('andre', flight.shots.length ? "It's a planet. Where is the drama?" : "No picture? Fine. Where would the drama even go?");
      yield say('botch', 'Then get the Sun right behind him. *Villain lighting!*', { expr: 'excited' });
    }
    const t0 = S.t;
    while (!S.eclipseShot) {
      ui.goal(vistas.glare > 0.55 ? 'NOW!  ·  F, then Space' : flight.pilot ? null : 'Take the yoke (T), then O for orbit');
      if (!flight.pilot && !flight.assisting && S.t - t0 > (test.paused ? 22 : 40)) { flight.assist(vistas.eclipsePos(Math.max(1.6, vistas.dist)), 0.22); autopilotLine(); }
      if (test.paused && vistas.glare > 0.55) S.eclipseShot = { url: null, eclipse: vistas.glare };
      yield wait(0);
    }
    yield act(() => { ui.goal(null); });
    yield wait(0.9);
    yield act(() => { flight.setPhoto(false); look('andre', OUTSIDE).act(); look('botch', () => crew.andre.eyeHeight()).act(); });
    yield wait(1.6);
    yield say('andre', "I'm keeping this one.");
    yield say('botch', 'You never keep *anything*!', { expr: 'excited' });
    yield say('andre', "Don't make it weird.");
  }
  function* n4After() {
    crew.setScripted(true);
    yield act(() => { if (flight.photo) flight.setPhoto(false); ui.note(S.eclipseShot?.url || null); audio.click(); });
    yield wait(5.6);
    yield act(() => ui.note(false));
    yield look('botch', OUTSIDE); yield look('andre', OUTSIDE);
    yield wait(1.6);
    yield counter('sighs', 34);
    yield say('hubert', 'Sigh thirty-four.');
    yield say('andre', 'That one was a good one.');
    yield say('hubert', "I've filed it separately.");
    yield look('botch', A.hop);
    S.hopPressed = false; setActive(['hop']); ui.goal('Stay as long as you like  ·  HOP when ready');
    const t0 = S.t;
    yield until(() => S.hopPressed || (test.paused && S.t - t0 > 8));   // no rush: keep flying and shooting
    setActive([]); ui.goal(null);
    yield act(() => flight.setPhoto(false));
    yield* hop();
    yield act(() => { flight.stop(); vistas.show(null); });
    yield wait(1);
  }

  // ---------- chapters: the points the player can jump to ----------
  // Played in order they run straight on with no reset. A jump clears the stage, then `cam`,
  // `counters`, `scripted` and `prep` put it in the state that chapter expects.
  const C4 = [4, 31, 61], C5 = [5, 31, 61], C6 = [6, 32, 61];
  const CH = [
    { id: 'open', name: 'Scene 1 · A Light Day', run: s1Open, counters: [3, 31, 61], clicks: true },
    { id: 'drama', name: 'Scene 2 · The Drama', run: s2Drama, cam: 'pilot', counters: C4 },
    { id: 's5', name: 'Scene 3 · Hello', run: s3Climax, counters: C5, scripted: true, prep: enterDrama },
    { id: 'count', name: 'Scene 3 · Nine', run: s3Count, counters: C5, scripted: true, prep() { enterDrama(); setApproach(0.62); drama.show('point'); } },
    { id: 'roll', name: 'Scene 3 · The Dodge', run: barrelRoll, counters: C5, scripted: true, prep() { enterDrama(); drama.show('finger'); } },
    { id: 'after', name: 'Scene 3 · Aftermath', run: s3After, counters: C5, scripted: true, prep() { takeBowl(true); drama.show('snow'); walker.goTo(...CAMS.two, 0.6); } },
    { id: 'scan', name: 'Scene 4 · The Scan', run: s4Scan, counters: C6, scripted: true },
    { id: 'record', name: 'Scene 4 · The Record', run: s4Record, counters: C6, scripted: true, prep() { holo.set({ open: 1 }); dimRoom(true); walker.goTo(...CAMS.holo, 0.6); atHolo(); } },
    { id: 'earth', name: 'Scene 4 · The Address', run: s4Earth, counters: C6, scripted: true, prep() { holo.set({ open: 1, rec: 1 }); dimRoom(true); walker.goTo(...CAMS.holo, 0.6); atHolo(); } },
    { id: 'leave', name: 'Scene 4 · A Tour', run: s4Leave, cam: 'pilot', counters: C6, scripted: true, prep() { ship.radar.earth = true; look('andre', AHEAD).act(); look('botch', AHEAD).act(); } },
    { id: 'neptune', name: 'Act 2 · Neptune', run: n1Arrive, counters: [6, 33, 61], scripted: true },
    { id: 'vizier', name: 'Act 2 · The Vizier', run: n2Vizier, counters: [6, 33, 61], scripted: true, prep() { setNeptune(1.45, 1, 'fly'); } },
    { id: 'eclipse', name: 'Act 2 · Villain Lighting', run: n3Eclipse, counters: [6, 33, 61], scripted: true, prep() { setNeptune(1.45, 1, 'orbit'); } },
    { id: 'filed', name: 'Act 2 · Filed Separately', run: n4After, counters: [6, 33, 61], scripted: true, prep() { setNeptune(1.45, 1, 'orbit'); } }
  ];
  function* playFrom(i) {
    for (; i < CH.length; i++) {
      S.chapter = i; ui.chapter(i);
      setActive(CH[i].clicks ? CLICKS : []);
      yield* CH[i].run();
      if (CH[i].clicks) { S.atBreak = true; yield until(() => !S.queued && !S.side); S.atBreak = false; }
    }
    end();
  }

  // put everything a scene can leave behind back to normal
  function resetStage() {
    if (S.freeFly) { S.freeFly = false; audio.hold(false); ui.bar(!test.paused); }
    dimRoom(false); holo.hide(); ship.radar.earth = false;
    flight.stop(); vistas.show(null); ui.note(false); S.eclipseShot = null;
    flicker(1);
    S.line = null; ui.bubble(null);
    S.side = null; S.queued = null; S.atBreak = false; S.skip = false;
    S.roll = null; S.flash = S.fovKick = S.shake = S.warp = 0; ui.flash(0, false);
    S.jumpTh = null; S.jumpSkip = false; ship.screens.charge = null; sysmap.close(); space.sun.scale.setScalar(1);
    space.setWarp(0); space.state.speed = 14; space.group.rotation.z = 0;
    if (camera.fov !== baseFov) { camera.fov = baseFov; camera.updateProjectionMatrix(); }
    S.stick = { armed: false, pulled: false, early: 0 }; S.hopPressed = false;
    setActive([]); S.seen.clear(); S.hubertClicks = 0;
    for (const k in S.clickables) { const c = S.clickables[k]; c.el.style.display = 'none'; c.el.classList.remove('seen'); }
    ui.goal(null); ui.prompt(null); ui.impact(null); ui.card(null); ui.title(false);
    hud?.setUnknown(null);
    ship.radar.blip = null; ship.radar.label = ''; ship.radar.ping = 1;
    ship.hop.press(0); ship.joystick.override = null;
    audio.probeTone(false); S.probe.stop();
    clearDrama(); stopApproach(); S.quietYoke = false;
    hub.setMood('neutral');
    crew.andre.neutral(); crew.botch.neutral();
    crew.andre.state.talkUntil = crew.botch.state.talkUntil = -1;
    crew.setScripted(false);
  }
  function setPaused(v) {
    if (S.paused === v) return;
    S.paused = v; audio.hold(v); ui.paused(v);
  }
  function jump(i) {
    if (i >= CH.length) { toMenu(); return; }
    i = Math.max(0, i);
    setPaused(false);
    resetStage();
    const c = CH[i];
    ui.counters(true);
    [S.counters.incidents, S.counters.sighs, S.counters.repair] = c.counters;
    for (const k of ['incidents', 'sighs', 'repair']) ui.counter(k, S.counters[k]);
    if (c.scripted) crew.setScripted(true);
    if (c.cam) walker.goTo(...VIEWS[c.cam], 0.8);
    c.prep?.();
    S.chapter = i; ui.chapter(i);
    S.mainTh = run(playFrom(i));
  }
  function toMenu() {
    setPaused(false);
    resetStage();
    S.mainTh = null; S.on = false;
    document.documentElement.classList.remove('act-on');
    ui.counters(false); ui.bar(false); ui.menu(true);
  }

  // ---------- runner ----------
  function showLine(l) {
    S.line = { ...l, t0: S.t };
    const who = crew[l.who];
    if (who) {
      who.say(l.dur);
      if (l.expr === 'annoyed') who.annoyed?.(l.dur + 0.5);
      if (l.expr === 'shocked') who.shocked?.(l.dur + 0.5);
      if (l.expr === 'excited') who.excited?.(l.dur + 0.5);
    }
    audio.voice(l.who, l.text);
    ui.bubble(l.who, l.text);
  }
  function run(gen) { return { gen, wait: 0, until: null, line: null }; }
  function stepThread(th, dt) {
    if (th.line) {
      if (S.t - th.line.t0 < th.line.dur && !S.skip) return true;
      const skipped = S.skip;
      th.line = null; S.skip = false;
      if (th === S.mainTh && S.side) return true;   // someone clicked something: the story waits for it
      if (!skipped) { th.wait = 0.4; return true; } // a breath between lines, so jokes can land
    }
    if (th.wait > 0) { th.wait -= dt; if (th.wait > 0) return true; }
    if (th.until) { if (!th.until()) return true; th.until = null; }
    for (let guard = 0; guard < 50; guard++) {
      const r = th.gen.next();
      if (r.done) return false;
      const y = r.value;
      if (y.act) { y.act(); continue; }
      if (y.line) { showLine(y.line); th.line = { t0: S.t, dur: y.line.dur }; return true; }
      if (y.wait !== undefined) { th.wait = y.wait; if (y.wait > 0) return true; return true; }
      if (y.until) { th.until = y.until; return true; }
    }
    return true;
  }

  function onClick(name) {
    audio.click();
    if (name === 'botch') { flight.takeControls(); return; }
    if (name === 'hop') { S.hopPressed = true; return; }
    if (name === 'joystick' && S.stick.armed) { S.stick.pulled = true; return; }
    if (name === 'joystick' && S.quietYoke) { S.stick.early = 1; return; }
    if (name === 'joystick' && S.main === 'countdown') { S.stick.early = 1; return; }
    if (S.side || S.queued) return;               // one exchange at a time
    S.seen.add(name);
    S.clickables[name].el.classList.add('seen');
    S.queued = name;                              // plays at the next break, so it never cuts a joke in half
  }

  function flicker(k) {
    if (lights.alarm) return;
    if (k === 1) {                                // back to the room's real level (the player's saved lights)
      if (S.cabinBase != null) lights.cabin.intensity = S.cabinBase;
      S.cabinBase = null;
      return;
    }
    S.cabinBase ??= lights.cabin.intensity;
    lights.cabin.intensity = S.cabinBase * k;
  }

  // ---------- the probe (a spindly silhouette, a glint, gone) ----------
  S.probe = makeProbe(space);

  // ---------- per-frame ----------
  const baseFov = camera.fov;
  const v = new THREE.Vector3();
  function update(dt) {
    if (!S.on || S.paused) return;
    S.t += dt;
    if (S.queued && S.atBreak && !S.side) { S.side = run(exchange(S.queued)); S.queued = null; }
    if (S.side && !S.mainTh?.line && !stepThread(S.side, dt)) S.side = null;   // after the current line
    if (S.mainTh && (!S.side || S.mainTh.line) && !stepThread(S.mainTh, dt)) S.mainTh = null;
    if (S.jumpTh && !stepThread(S.jumpTh, dt)) S.jumpTh = null;
    if (S.stick.early && !S.stick.armed) {             // reaching for the yoke before it's time
      S.stick.early = 0; showLine({ who: 'botch', text: hub.mood === 'alarm' ? 'Hold on, I have a point!' : "Shh, it's the good part!", dur: 1.2 });
    }
    if (approach.on && approach.k < approach.target) setApproach(Math.min(approach.target, approach.k + dt * 0.045));
    flight.update(dt);
    const pilotSpot = S.clickables.botch;
    pilotSpot.active = flight.on && !flight.photo && !flight.outside && !flight.pilot;
    if (pilotSpot.active) pilotSpot.mesh.position.copy(crew.botch.eyeHeight());
    updateFlyer(dt); updateScatter(dt); drama.update(S.t); holo.update(dt);
    S.skip = false;
    if (S.line && S.t - S.line.t0 > S.line.dur + 0.15) { S.line = null; ui.bubble(null); }
    ship.radar.ping = Math.max(1, ship.radar.ping - dt * 0.8);
    space.setWarp(S.warp);
    S.probe.update(S.t);
    S.flash = Math.max(0, S.flash - dt * 2.2);
    S.fovKick = Math.max(0, S.fovKick - dt * 1.3);
    ui.flash(S.flash, hub.mood === 'alarm');
  }
  // camera effects are applied after the walker sets the camera each frame
  function applyCamera() {
    if (!S.on) return;
    flight.applyCamera();
    const fov0 = flight.fov ?? baseFov;              // the photo mode zooms
    if (S.fovKick > 0 || camera.fov !== fov0) {
      camera.fov = fov0 + 22 * Math.sin(Math.min(1, S.fovKick) * Math.PI) * S.fovKick;
      camera.updateProjectionMatrix();
    }
    if (S.roll !== null) {
      space.group.rotation.z = -S.roll;           // the stars spin round the cabin
      camera.rotateZ(Math.sin(S.roll) * 0.22);    // and we lean into it a little
    } else if (!test.has('seq')) space.group.rotation.z = 0;
    if (S.shake > 0) {
      camera.position.x += (Math.sin(S.t * 71) * 0.5 + Math.sin(S.t * 37) * 0.5) * 0.03 * S.shake;
      camera.position.y += Math.sin(S.t * 53) * 0.02 * S.shake;
      S.shake = Math.max(0, S.shake - 0.016);
    }
    // overlays: bubble over the speaker's head, markers over clickables
    camera.updateMatrixWorld(); camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
    const W = innerWidth, H = innerHeight;
    const proj = (p) => { v.copy(p).project(camera); return { x: (v.x + 1) / 2 * W, y: (1 - v.y) / 2 * H, in: v.z < 1 && Math.abs(v.x) < 0.95 && Math.abs(v.y) < 0.95 }; };
    if (S.line) {
      const c = crew[S.line.who];
      const p = c ? proj(c.eyeHeight().add(new THREE.Vector3(0, 0.5, 0))) : null;
      ui.placeBubble(p && p.in ? p : null, hub.mood);
    }
    for (const k in S.clickables) {
      const c = S.clickables[k];
      if (!c.active || (S.quietYoke && k === 'joystick')) { c.el.style.display = 'none'; continue; }
      const p = proj(c.mesh.position);
      c.el.style.display = p.in ? 'block' : 'none';
      c.el.style.transform = `translate(${p.x}px, ${p.y}px)`;
    }
  }

  // just flying: no story, no dialogue, no sound
  function startFly() {
    S.on = true; S.t = 0;
    document.documentElement.classList.add('act-on');
    ui.menu(false);
    setPaused(false);
    resetStage();
    S.mainTh = null; S.freeFly = true;
    audio.hold(true);
    ui.counters(false); ui.bar(!test.paused, true, true);
    // EXPLORE opens where the crew last was (Botch's map jumps between planets); &planet=uranus opens one directly
    const want = new URLSearchParams(location.search).get('planet') || sysmap.last;
    const planet = PLANETS[want] ? want : 'neptune';
    setNeptune(4, 1, 'fly', planet);
    flight.takeControls();                        // EXPLORE starts inside, Botch already flying (Nejat, 2026-12-07); V for the outside view
  }
  function start(which = 'all') {
    if (which === 'fly') return startFly();
    if (storyLocked) return;
    S.on = true; S.t = 0;
    document.documentElement.classList.add('act-on');
    ui.menu(false); ui.bar(!test.paused);
    if (!test.paused) audio.unlock();
    jump(which === 'all' ? 0 : Math.max(0, CH.findIndex(c => c.id === which)));
    S.main = 'run';
  }
  function end() {
    clearDrama(); stopApproach(); dimRoom(false); holo.hide(); ship.radar.earth = false;
    flight.stop(); vistas.show(null); ui.note(false); S.eclipseShot = null;
    S.jumpTh = null; ship.screens.charge = null; sysmap.close(); space.sun.scale.setScalar(1);
    crew.setScripted(false);
    ui.counters(false); ui.bar(false);
    S.on = false;
    document.documentElement.classList.remove('act-on');
    setTimeout(() => { ui.title(false); ui.menu(true, true); }, 0);
  }

  // the control bar and the scene list on the start menu
  ui.chapters(CH.map(c => c.name));
  if (!test.paused) ui.onControl((what, i) => {
    if (what === 'menu') toMenu();
    else if (what === 'pick') { if (S.on) jump(i); else start(CH[i].id); }
    else if (!S.on) return;
    else if (what === 'pause') setPaused(!S.paused);
    else if (what === 'prev') jump(S.chapter - 1);
    else if (what === 'next') jump(S.chapter + 1);
    else if (what === 'restart') jump(S.chapter);
  });

  // in test mode: &play=1 runs Act 1 from the start, &play=s5 from Scene 5; &pick=pod,board auto-clicks
  if (test.has('play')) {
    const p = new URLSearchParams(location.search).get('play');
    start(p === 'fly' || CH.some(c => c.id === p) ? p : 'all');   // &play=<chapter id>, e.g. &play=record
    const picks = (new URLSearchParams(location.search).get('pick') || '').split(',').filter(Boolean);
    let pi = 0;
    S.autopick = () => { if (S.clickables.pod.active && !S.side && pi < picks.length) onClick(picks[pi++]); };
    const u = update; S.update = (dt) => { S.autopick(); u(dt); };
  } else if (!test.paused) ui.menu(true);
  // the menu's buttons must work however the page was opened: after MENU from a ?play= link they did nothing
  if (!test.paused) ui.onStart(start);

  // countdown phase flag for "early" joystick clicks
  Object.defineProperty(S, 'main', { get() { return ship.radar.blip ? 'countdown' : 'run'; }, set() {} });

  return {
    get on() { return S.on; },
    get paused() { return S.paused; },
    chapters: CH, jump, toMenu, setPaused,
    start, update: (dt) => (S.update ? S.update(dt) : update(dt)), applyCamera, afterDraw: () => flight.afterDraw(), flight, state: S
  };
}

// ============================================================ Voyager-like probe
// A spindly silhouette: a big dish, a ten-sided bus, three booms. It whips past the window
// during the barrel roll. It stays unnamed: the crew finds out what it is in Act 2.
function makeProbe(space) {
  const g = new THREE.Group();
  const M = new THREE.MeshBasicMaterial({ color: 0x8c93a3 });
  const Dk = new THREE.MeshBasicMaterial({ color: 0x3a3f4c });
  const dish = new THREE.Mesh(new THREE.SphereGeometry(1.9, 24, 8, 0, Math.PI * 2, 0, 0.55), new THREE.MeshBasicMaterial({ color: 0xe4e7ee, side: THREE.DoubleSide }));
  dish.rotation.x = Math.PI; dish.position.y = 1.4; g.add(dish);
  const bus = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 0.5, 10), Dk); g.add(bus);
  const boom = (len, dir, r = 0.04) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 5), M);
    m.position.copy(dir).multiplyScalar(len / 2); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir); g.add(m); return m;
  };
  boom(13, new THREE.Vector3(0.4, -0.1, 1).normalize(), 0.03);          // magnetometer boom
  boom(3.2, new THREE.Vector3(-1, -0.15, -0.3).normalize(), 0.07);      // RTG boom
  for (let i = 0; i < 3; i++) {
    const rt = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.55, 8), Dk);
    rt.position.set(-1.4 - i * 0.6, -0.2 - i * 0.09, -0.42 - i * 0.18); rt.rotation.z = Math.PI / 2; g.add(rt);
  }
  boom(3.6, new THREE.Vector3(1, 0.1, -0.4).normalize(), 0.06);         // science boom
  const plat = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.5, 0.5), Dk); plat.position.set(3.3, 0.35, -1.3); g.add(plat);
  // glint: a soft sprite that flares as it passes
  const gc = document.createElement('canvas'); gc.width = gc.height = 64;
  const cx = gc.getContext('2d'); const gr = cx.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.2, 'rgba(255,240,210,.6)'); gr.addColorStop(1, 'rgba(255,240,210,0)');
  cx.fillStyle = gr; cx.fillRect(0, 0, 64, 64);
  const glint = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(gc), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  glint.position.y = 1.2; g.add(glint);
  // ghost copies for a cheap motion blur
  const ghosts = [];
  for (let i = 0; i < 4; i++) {
    const c = g.clone(); c.traverse(o => { if (o.material) { o.material = o.material.clone(); o.material.transparent = true; o.material.opacity = 0.32 - i * 0.07; o.material.depthWrite = false; } });
    ghosts.push(c); space.group.add(c); c.visible = false;
  }
  g.visible = false; g.scale.setScalar(1.1);
  ghosts.forEach(c => c.scale.setScalar(1.1));
  space.group.add(g);
  g.traverse(o => o.layers.set(1)); ghosts.forEach(c => c.traverse(o => o.layers.set(1)));

  const far = new THREE.Sprite(glint.material.clone()); far.visible = false; far.layers.set(1); space.group.add(far);
  let t0 = -1;
  const P0 = PROBE_FROM.clone(), P1 = new THREE.Vector3(40, -1, -10);   // comes in through the front window and whips past
  const at = (k, out) => out.lerpVectors(P0, P1, k);
  const tmp = new THREE.Vector3();
  return {
    start(t) { t0 = t; far.visible = false; },
    stop() { t0 = -1; g.visible = false; ghosts.forEach(c => { c.visible = false; }); far.visible = false; },
    // the glint growing in the window before the fly-by (k: 0 far, 1 here)
    approach(k) {
      far.visible = k > 0;
      if (k <= 0) return;
      far.position.copy(P0).normalize().multiplyScalar(THREE.MathUtils.lerp(420, P0.length(), k * k));
      far.scale.setScalar(2.2 + k * k * k * 9);
      far.material.opacity = 0.45 + k * 0.55;
    },
    update(t) {
      if (t0 < 0) return;
      const k = (t - t0 - 0.7) / 0.55;              // the pass itself lasts about half a second
      const vis = k > 0 && k < 1.05;
      g.visible = vis;
      ghosts.forEach((c, i) => { c.visible = vis; if (vis) { at(Math.max(0, k - 0.05 * (i + 1)), c.position); c.rotation.copy(g.rotation); } });
      if (!vis) { if (k > 1.05) t0 = -1; return; }
      at(k, g.position);
      g.rotation.set(0.4, t * 3, 0.3);
      glint.material.opacity = Math.max(0, 1 - Math.abs(k - 0.55) * 3);
      glint.scale.setScalar(3 + 8 * glint.material.opacity);
      void tmp;
    }
  };
}

// ============================================================ UI (DOM overlay)
function buildUI(locked) {
  const css = `
  .act-ui { position: fixed; inset: 0; pointer-events: none; font-family: "Avenir Next", "Helvetica Neue", "Segoe UI", Arial, sans-serif; z-index: 5; }
  .act-bubble { position: absolute; left: 0; top: 0; max-width: 340px; padding: 10px 14px 11px; background: #fffdf4; color: #15121c;
    border: 3px solid #15121c; border-radius: 18px; box-shadow: 4px 5px 0 rgba(0,0,0,.35); font-size: 16px; line-height: 1.32;
    text-transform: uppercase; letter-spacing: .02em; opacity: 0; transition: opacity .12s; }
  .act-bubble.show { opacity: 1; }
  .act-bubble::after { content: ""; position: absolute; left: 34px; bottom: -16px; border: 9px solid transparent; border-top: 14px solid #15121c; }
  .act-bubble::before { content: ""; position: absolute; left: 37px; bottom: -9px; border: 6px solid transparent; border-top: 10px solid #fffdf4; z-index: 1; }
  .act-bubble b { display: block; font-size: 11px; letter-spacing: .14em; opacity: .55; margin-bottom: 2px; font-family: ui-monospace, Menlo, monospace; }
  .act-bubble em { font-style: normal; color: #c0301c; font-weight: bold; }
  .act-bubble.caption { border-radius: 4px; }
  .act-bubble.caption::after, .act-bubble.caption::before { display: none; }
  .act-bubble.hubert { background: #0d1420; color: #e8f4ff; border-color: var(--hc, #5fb7ff); border-radius: 6px; font-family: ui-monospace, Menlo, monospace;
    text-transform: none; font-size: 15px; box-shadow: 0 0 18px var(--hc, #5fb7ff); }
  .act-bubble.hubert::after, .act-bubble.hubert::before { display: none; }
  .act-bubble.hubert b { color: var(--hc); opacity: 1; }
  .act-counters { position: absolute; right: 16px; top: 14px; background: rgba(9,12,20,.82); color: #cfe6ff; border: 2px solid #5fb7ff55;
    border-radius: 4px; padding: 8px 12px; font: 12px/1.6 ui-monospace, Menlo, monospace; display: none; min-width: 170px; }
  .act-counters div { display: flex; justify-content: space-between; gap: 18px; }
  .act-counters span { color: #ffd36b; }
  .act-counters .bump { animation: bump .5s; }
  @keyframes bump { 0% { transform: scale(1.8); color: #fff; } 100% { transform: scale(1); } }
  .act-goal, .act-prompt { position: absolute; left: 50%; bottom: 64px; transform: translateX(-50%); padding: 8px 16px; border-radius: 3px;
    font: 700 14px ui-monospace, Menlo, monospace; letter-spacing: .08em; display: none; }
  .act-goal { background: rgba(8,8,18,.8); color: #efe4c8; border: 2px solid #120d18; }
  .act-prompt { background: #ff2a1a; color: #fff; border: 3px solid #15121c; font-size: 22px; bottom: 90px; white-space: nowrap; animation: blink .35s steps(2) infinite; }
  @keyframes blink { 50% { background: #ffd36b; color: #15121c; } }
  .act-impact { position: absolute; left: 50%; top: 16px; transform: translateX(-50%); display: none; background: rgba(30,4,2,.85); color: #ff5a3c;
    border: 3px solid #ff2a1a; padding: 4px 18px; font: 900 30px/1.1 ui-monospace, Menlo, monospace; letter-spacing: .12em; box-shadow: 0 0 24px #ff2a1a88; }
  .act-impact span { color: #fff; }
  .act-spot { position: absolute; left: 0; top: 0; display: none; }
  .act-spot i { animation: pulse 1.4s infinite; }   /* ring + label look: hover.js (shared with every device) */
  .act-spot.seen i { border-color: #8b93a3; animation: none; } .act-spot.seen span { color: #8b93a3; }
  @keyframes pulse { 50% { transform: scale(1.35); } }
  .act-flash { position: absolute; inset: 0; background: #fff; opacity: 0; }
  .act-card, .act-menu, .act-title { position: absolute; inset: 0; display: none; align-items: center; justify-content: center; flex-direction: column;
    background: rgba(4,5,11,.72); color: #efe4c8; pointer-events: auto; text-align: center; }
  .act-card h2, .act-menu h1, .act-title h1 { font: 900 44px/1 Impact, "Arial Black", sans-serif; letter-spacing: .08em; margin: 0 0 8px; color: #ffd36b;
    -webkit-text-stroke: 2px #15121c; text-shadow: 4px 4px 0 #15121c; }
  .act-title h1 { font-size: 120px; }
  .act-menu p, .act-card p { font: 15px/1.5 ui-monospace, Menlo, monospace; max-width: 460px; margin: 6px 0 18px; opacity: .85; }
  .act-ui button { font: 700 15px ui-monospace, Menlo, monospace; letter-spacing: .08em; padding: 10px 18px; margin: 4px; cursor: pointer;
    background: #ffd36b; color: #15121c; border: 3px solid #15121c; border-radius: 3px; box-shadow: 3px 3px 0 #15121c; }
  .act-ui button.alt { background: #efe4c8; }
  .act-modes { display: flex; flex-wrap: wrap; justify-content: center; gap: 10px; margin-bottom: 6px; }
  .act-ui .act-modes button { display: flex; flex-direction: column; align-items: center; gap: 4px; width: min(250px, calc(100vw - 48px)); padding: 14px 16px; }
  .act-ui .act-modes button.soon { background: #3a3d48; color: #b9bdc8; cursor: default; box-shadow: none; }
  .act-modes b { font-size: 20px; letter-spacing: .16em; } .act-modes small { font-size: 11px; font-weight: 400; letter-spacing: .02em; opacity: .8; }
  html.act-on #hint { display: none; }
  .act-note { position: absolute; right: max(16px, 6vw); top: 50%; width: min(280px, calc(100vw - 32px)); box-sizing: border-box; padding: 16px 20px 18px; display: none;
    transform: translateY(-50%) rotate(-2.5deg); background: #f4ecd6; color: #1c2238; border: 3px solid #15121c; box-shadow: 6px 7px 0 rgba(0,0,0,.5);
    background-image: repeating-linear-gradient(transparent 0 25px, #9fb4d455 25px 26px); font-family: "Bradley Hand", "Segoe Print", "Marker Felt", cursive; }
  .act-note h3 { margin: 0 0 4px; font-size: 25px; line-height: 1.1; color: #17388f; }
  .act-note svg { display: block; width: 104px; height: 104px; margin: 2px auto 4px; }
  .act-note .pic { display: none; width: 100%; aspect-ratio: 16 / 10; object-fit: cover; margin: 4px 0 6px; border: 2px solid #15121c; transform: rotate(1deg); }
  .act-note.has .pic { display: block; } .act-note.has svg { display: none; }
  .act-note p { margin: 0; font-size: 19px; line-height: 26px; }
  .act-note .a { margin-top: 6px; font-size: 15px; color: #6b6f7b; text-align: right; }
  .act-bar { position: absolute; left: 50%; bottom: 14px; transform: translateX(-50%); z-index: 4; display: none; align-items: center; gap: 3px; padding: 5px;
    max-width: calc(100vw - 32px); box-sizing: border-box; background: rgba(6,9,16,.88); border: 1px solid #5fb7ff44; border-radius: 6px; pointer-events: auto; }
  .act-bar.free { left: 16px; top: 14px; bottom: auto; transform: none; }
  .act-bar.free [data-c="prev"], .act-bar.free [data-c="pause"], .act-bar.free [data-c="next"], .act-bar.free [data-c="restart"] { display: none; }
  .act-ui .act-bar button { font: 700 12px/1 ui-monospace, Menlo, monospace; letter-spacing: .06em; margin: 0; padding: 8px 10px; min-width: 34px; flex: none;
    background: transparent; color: #cfe6ff; border: 1px solid transparent; border-radius: 4px; box-shadow: none; }
  .act-ui .act-bar button:hover { background: #5fb7ff22; border-color: #5fb7ff55; }
  .act-ui .act-bar button.on { color: #ffd36b; border-color: #ffd36b77; }
  .act-bar.fly { left: 16px; top: auto; bottom: 14px; transform: none; } .act-bar.fly .act-sel { display: none; }
  .act-bar select { font: 12px ui-monospace, Menlo, monospace; background: #0d1420; color: #cfe6ff; border: 1px solid #5fb7ff44; border-radius: 4px; padding: 6px; cursor: pointer; }
  .act-bar select { flex: 0 1 230px; min-width: 0; }
  .act-paused { position: absolute; left: 50%; top: 50%; transform: translate(-50%,-50%); display: none; padding: 8px 20px; color: #cfe6ff; background: rgba(6,9,16,.72);
    border: 1px solid #5fb7ff55; border-radius: 4px; font: 700 15px ui-monospace, Menlo, monospace; letter-spacing: .3em; }
  `;
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
  const root = document.createElement('div'); root.className = 'act-ui';
  root.innerHTML = `
    <div class="act-flash"></div>
    <div class="act-bubble"><b></b><div class="txt"></div></div>
    <div class="act-counters"><div>INCIDENTS <span data-k="incidents">0</span></div><div>SIGHS <span data-k="sighs">0</span></div><div>REPAIR <span><span data-k="repair">0</span>%</span></div></div>
    <div class="act-impact">IMPACT <span>12</span></div><div class="act-goal"></div><div class="act-prompt"></div>
    <div class="act-card act-skipcard"><h2></h2><p></p><button></button></div>
    <div class="act-menu"><h1>SAUCER</h1><p>André, Botch and Hubert, one light-day from a small yellow star.</p>
      <div class="act-modes"><button data-go="all"${locked ? ' disabled class="soon"' : ''}><b>STORY</b><small>${locked ? 'Coming soon' : 'The whole adventure'}</small></button><button data-go="fly"><b>EXPLORE</b><small>Fly the Solar System. No story, no sound</small></button></div>
      <p style="font-size:12px;margin-top:14px"${locked ? ' hidden' : ''}>Click or Space: next line · Esc: pause · B / N: previous / next scene · R: restart · M: mute</p>
      <p style="font-size:11px;margin:2px 0 0;opacity:.6">Star data: <a href="https://codeberg.org/astronexus/hyg" target="_blank" rel="noopener" style="color:inherit">HYG Database</a> by David Nash, <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener" style="color:inherit">CC BY-SA 4.0</a></p></div>
    <div class="act-title"><h1>SAUCER</h1></div>
    <div class="act-note"><h3>THE VIZIER</h3>
      <svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="42" fill="#2e7ae6" stroke="#15121c" stroke-width="3"/><path d="M12 36 Q50 26 88 38M9 62 Q50 72 91 60" fill="none" stroke="#15121c" stroke-width="2"/><ellipse cx="50" cy="55" rx="20" ry="9" fill="#15121c"/><circle cx="55" cy="54" r="2.4" fill="#fff"/><path d="M26 42 Q48 26 75 39" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"/></svg>
      <img class="pic" alt="Your photo of the Vizier"><p>Big. Blue.<br>Knows what we did.</p><p class="a">photo: André</p></div>
    <div class="act-paused">PAUSED</div>
    <div class="act-bar" role="toolbar" aria-label="Scene controls">
      <button data-c="menu" title="Back to the menu">MENU</button>
      <button data-c="prev" title="Previous scene (B)" aria-label="Previous scene">◀&#xFE0E;◀&#xFE0E;</button>
      <button data-c="pause" title="Pause (Esc)" aria-label="Pause">❚❚</button>
      <button data-c="next" title="Next scene (N)" aria-label="Next scene">▶&#xFE0E;▶&#xFE0E;</button>
      <button data-c="restart" title="Restart this scene (R)" aria-label="Restart this scene">↺</button>
      <select class="act-sel" aria-label="Scene"></select>
    </div>`;
  document.body.appendChild(root);
  const $ = s => root.querySelector(s);
  const bubble = $('.act-bubble'), flashEl = $('.act-flash');
  const barEl = $('.act-bar'), selEl = $('.act-sel'), pauseBtn = $('[data-c="pause"]');
  let startCb = null, controlCb = null, bubbleWho = null;
  const showBar = (on, free, fly) => { barEl.style.display = on ? 'flex' : 'none'; barEl.classList.toggle('free', !!free); barEl.classList.toggle('fly', !!fly); };
  root.querySelectorAll('.act-menu button').forEach(b => b.addEventListener('click', () => {
    startCb && startCb(b.dataset.go);
  }));
  // focus leaves the controls after use, so Space and the shortcut keys keep driving the scene
  barEl.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    b.blur(); controlCb && controlCb(b.dataset.c);
  });
  selEl.addEventListener('change', () => { selEl.blur(); controlCb && controlCb('pick', +selEl.value); });
  const fmt = s => s.replace(/\*(.+?)\*/g, '<em>$1</em>');
  return {
    root,
    onStart(f) { startCb = f; },
    onControl(f) { controlCb = f; },
    chapters(names) {
      names.forEach((n, i) => { selEl.add(new Option(n, String(i))); });
    },
    chapter(i) { selEl.value = String(i); },
    bar: showBar,
    paused(on) {
      $('.act-paused').style.display = on ? 'block' : 'none';
      pauseBtn.textContent = on ? '▶︎' : '❚❚';
      pauseBtn.classList.toggle('on', on);
      pauseBtn.title = on ? 'Resume (Esc)' : 'Pause (Esc)';
      pauseBtn.setAttribute('aria-label', on ? 'Resume' : 'Pause');
    },
    menu(on, again) { $('.act-menu').style.display = on ? 'flex' : 'none'; if (again) $('.act-menu button b').textContent = 'PLAY AGAIN'; },
    bubble(who, text) {
      bubbleWho = who;
      if (!who) { bubble.classList.remove('show'); return; }
      bubble.querySelector('b').textContent = NAMES[who] || who;
      bubble.querySelector('.txt').innerHTML = fmt(text);
      bubble.className = 'act-bubble show' + (who === 'hubert' ? ' hubert' : '');
    },
    placeBubble(p, mood) {
      if (!bubbleWho) return;
      const W = innerWidth, H = innerHeight, bw = bubble.offsetWidth, bh = bubble.offsetHeight;
      if (bubbleWho === 'hubert') {
        bubble.style.setProperty('--hc', MOOD_CSS[mood] || MOOD_CSS.neutral);
        bubble.style.transform = `translate(${(W - bw) / 2}px, 74px)`;
        return;
      }
      if (!p) { bubble.classList.add('caption'); const lift = $('.act-prompt').style.display === 'block' ? 176 : 120;   // stays clear of the yoke prompt
        bubble.style.transform = `translate(${(W - bw) / 2}px, ${H - bh - lift}px)`; return; }
      bubble.classList.remove('caption');
      const x = Math.min(W - bw - 10, Math.max(10, p.x - 42)), y = Math.min(H - bh - 10, Math.max(70, p.y - bh - 20));
      bubble.style.transform = `translate(${x}px, ${y}px)`;
    },
    counters(on) { $('.act-counters').style.display = on ? 'block' : 'none'; },
    counter(k, v) {
      const el = root.querySelector(`[data-k="${k}"]`); if (!el) return;
      el.textContent = v; el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump');
    },
    goal(text) { const g = $('.act-goal'); g.style.display = text ? 'block' : 'none'; if (text) g.textContent = text; },
    prompt(text) { const g = $('.act-prompt'); g.style.display = text ? 'block' : 'none'; if (text) g.textContent = text; },
    card(title, text, btn) {
      const c = $('.act-skipcard'); c.style.display = title ? 'flex' : 'none';
      if (title) { c.querySelector('h2').textContent = title; c.querySelector('p').textContent = text; c.querySelector('button').textContent = btn; }
    },
    impact(n) { const e = $('.act-impact'); e.style.display = n === null ? 'none' : 'block'; if (n !== null) e.querySelector('span').textContent = n; },
    flash(k, red) { flashEl.style.opacity = k; flashEl.style.background = red ? '#ff2a1a' : '#fff'; },
    note(v) {                                     // false hides it; a URL shows the player's photo; null shows Botch's doodle
      const n = $('.act-note'); n.style.display = v === false ? 'none' : 'block';
      n.classList.toggle('has', !!v); if (v) n.querySelector('.pic').src = v;
    },
    title(on) { const t = $('.act-title'); t.style.display = on ? 'flex' : 'none'; t.style.background = 'rgba(4,5,11,.55)'; }
  };
}
