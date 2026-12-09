// Cabin lighting. Rule: every light has a source you can see in the scene.
//
//   cabin lights   the white light ring on the ceiling (main light, casts shadows)
//   bounce         light bouncing off the white walls (soft fill, no direction)
//   Hubert         his mood ring: whatever colour he's in tints the room
//   screens        the console screens light the pilots' faces from below
//   Sun            strength falls with the square of the distance:
//                  at 1 AU (Earth) it's bright, at 173 AU (one light-day, Act 1) it's ~0
//   planet sky     a planet's atmosphere (hemisphere light): 0 in space; set per planet later
import * as THREE from 'three';

// Every lit screen in the room, grouped (a wall of small screens counts as one source).
function findScreens(ship) {
  ship.group.updateWorldMatrix(true, true);
  const found = [], box = new THREE.Box3(), size = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3();
  ship.group.traverse(o => {
    if (!o.isMesh || !o.userData.noHatch || !o.material?.isMeshBasicMaterial || !o.material.map) return;
    o.geometry.computeBoundingBox(); o.geometry.boundingBox.getSize(size);
    const area = size.x * size.y;
    if (size.z > 0.02 || area < 0.08) return;
    box.setFromObject(o); box.getCenter(c);
    n.set(0, 0, 1).transformDirection(o.matrixWorld);
    if (Math.abs(n.y) > 0.9 || Math.hypot(c.x, c.z) > 5.2) return;     // floor decals, the corridor sign
    const p = c.clone().addScaledVector(n, 0.55);                      // just in front of the glass: no hot spot on it
    const near = found.find(f => f.p.distanceTo(p) < 1);
    if (near) { near.p.lerp(p, area / (near.area + area)); near.area += area; } else found.push({ p, area });
  });
  return found;
}

export function makeLighting(scene, ship, space) {
  // Point lights use physical units (candela, decay 2 = inverse square), as three.js expects.
  // The ceiling ring is a wide spot pointing down: one shadow render per frame instead of six
  // (a point light renders its shadow into all six faces of a cube). A soft, shadowless fill
  // from the same ring lights the dome and walls above it.
  const cabin = new THREE.SpotLight(0xbcd2f5, 60, 12, 1.3, 0.9, 2);
  // from the ceiling light ring itself (its height comes from the ship)
  const CY = ship.ceilingLight ? ship.ceilingLight.y : 3.2;
  cabin.position.set(0, CY, 0); cabin.target.position.set(0, 0, 0);
  // front light: the light bar above the front window, aimed at the pilots (own slider)
  const front = new THREE.SpotLight(0xcfe0ff, 20, 7, 0.9, 0.8, 2);
  const FP = ship.frontLight || { pos: new THREE.Vector3(0, 2.9, -2.25), target: new THREE.Vector3(0, 1.1, -1) };
  front.position.copy(FP.pos); front.target.position.copy(FP.target);
  front.castShadow = true; front.shadow.mapSize.set(1024, 1024);
  front.shadow.bias = -0.004; front.shadow.normalBias = 0.05; front.shadow.radius = 3; front.shadow.camera.near = 0.2;
  // the ring's all-round light: a gentle falloff (decay 1) so it reaches every wall evenly
  const FILL = 0.2;
  const cabinFill = new THREE.PointLight(0xbcd2f5, 12, 15, 1);
  cabinFill.position.set(0, CY - 0.1, 0);
  cabin.castShadow = true;
  cabin.shadow.mapSize.set(1024, 1024);
  // bias pushes the shadow test off the surface; too little gives 'shadow acne' (ring patterns)
  cabin.shadow.bias = -0.006;
  cabin.shadow.normalBias = 0.06;
  cabin.shadow.radius = 3;
  cabin.shadow.camera.near = 0.3;

  const bounce = new THREE.AmbientLight(0x7f9bc7, 0.9);
  const planetSky = new THREE.HemisphereLight(0x9fc7ff, 0x3a2f28, 0);
  // Screen glow comes from every screen; the one "screen glow" value drives them all (bigger screens give more)
  const screenLights = findScreens(ship).map(({ p, area }) => {
    const l = new THREE.PointLight(0x8fe8c0, 0, 4.5, 2);
    l.position.copy(p); l.userData.k = 0.3 + 0.35 * Math.min(1, area / 1.2);
    return l;
  });
  const screens = {
    value: 5,
    get intensity() { return this.value; },
    set intensity(v) { this.value = v; for (const l of screenLights) l.intensity = v * l.userData.k; }
  };

  const sun = new THREE.DirectionalLight(0xfff4e6, 0);
  sun.position.copy(space.sunDir).multiplyScalar(20);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 1, far: 45 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  sun.shadow.radius = 4;

  scene.add(cabin, cabin.target, front, front.target, cabinFill, bounce, planetSky, ...screenLights, sun, sun.target);
  screens.intensity = 5;

  const L = {
    cabin, front, cabinFill, fillK: FILL, bounce, planetSky, screens, screenLights, sun,
    hubert: ship.hubert,
    levels: { hubert: 6, sunAt1AU: 2.5, eye: 360 },
    sunAU: 173,
    setSunDistance(au) {
      L.sunAU = au;
      sun.intensity = L.levels.sunAt1AU / (au * au);
      sun.castShadow = sun.intensity > 0.02;
      space.setSunDistance(au);
    },
    // At a planet the Sun shines in through the windows from where it really is, by inverse square of the distance.
    // Eyes adapt out here, so the whole curve is lifted by `levels.eye` (at Neptune, 30 AU, it would be almost nothing).
    // dir = toward the Sun in the cabin's frame (vistas.sunDir), vis = 0 behind the planet; dir null = back to deep space.
    atPlanet: false,
    planetSun(dir, au, vis = 1) {
      if (!dir) { if (L.atPlanet) { L.atPlanet = false; sun.position.copy(space.sunDir).multiplyScalar(20); L.setSunDistance(L.sunAU); } return; }
      L.atPlanet = true;
      sun.position.copy(dir).multiplyScalar(20);
      sun.intensity = L.levels.sunAt1AU * L.levels.eye / (au * au) * vis;
      sun.castShadow = sun.intensity > 0.02;
    },
    // ALARM: Hubert takes over the room. Everything else dims, the wall bounce turns red,
    // and his ring pulses like a siren. Other moods only tint the room.
    alarm: false, preset: null,
    update(t) {
      if (!L.alarm) return;
      const pulse = 0.55 + 0.45 * Math.max(0, Math.sin(t * 5.5));
      ship.hubert.setGlow(L.levels.hubert * 4 * pulse);
      bounce.intensity = (L.held ? L.held.bounce : L.preset ? L.preset.bounce : 0.5) * 0.6 * pulse;
    },
    // every Hubert mood change lands here: leaving a non-alarm mood must not touch the lights.
    // The alarm remembers the room as it was (the player's saved lights), and puts it back.
    held: null,
    setAlarm(on) {
      if (!on && !L.alarm) return;
      L.alarm = on;
      const p = L.preset; if (!p) return;
      if (on && !L.held) L.held = { cabin: cabin.intensity, front: front.intensity, fill: cabinFill.intensity,
        screens: screens.intensity, bounce: bounce.intensity, env: scene.environmentIntensity };
      const h = L.held || { cabin: p.cabin, front: p.front ?? p.cabin, fill: p.cabin * FILL, screens: p.screens, bounce: p.bounce, env: p.env || 0 };
      cabin.intensity = on ? h.cabin * 0.08 : h.cabin; front.intensity = on ? 0 : h.front;
      cabinFill.intensity = on ? h.fill * 0.1 : h.fill;
      screens.intensity = on ? h.screens * 0.3 : h.screens;
      bounce.color.setHex(on ? 0xff2a1a : 0x7f9bc7);
      bounce.intensity = on ? h.bounce * 0.6 : h.bounce;
      ship.hubert.setGlow(on ? L.levels.hubert * 4 : L.levels.hubert);
      scene.environmentIntensity = on ? h.env * 0.1 : h.env;   // white reflections off too
      if (!on) L.held = null;
    },
    // look presets (comic / real) call this
    apply(p) {
      L.preset = p; L.held = null;
      scene.environmentIntensity = p.env || 0;
      cabin.intensity = p.cabin; front.intensity = p.front ?? p.cabin; cabinFill.intensity = p.cabin * FILL; bounce.intensity = p.bounce; screens.intensity = p.screens;
      L.levels.hubert = p.hubert; ship.hubert.setGlow(p.hubert);
      L.levels.sunAt1AU = p.sunAt1AU; if (!L.atPlanet) L.setSunDistance(L.sunAU);
      if (L.alarm) L.setAlarm(true);
    }
  };
  ship.hubert.listeners.push(m => L.setAlarm(m === 'alarm'));
  return L;
}
