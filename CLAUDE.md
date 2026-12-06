# Saucer: notes for Claude

Story-first 3D game about André and Botch. Story bible and Act 1 script live in the claude.ai Project "Saucer".

## Stack
- three.js **r186** (`three@0.186.1`) as ES modules through the import map in `index.html`. No build step.
- WebGLRenderer + EffectComposer: RenderPass → GTAOPass → UnrealBloomPass → ink ShaderPass (`src/ink.js`) → OutputPass.
- lil-gui for the settings panel (G key). Look settings are saved per look in localStorage (`saucer.look.v2`).

## Skills
three.js skills from github.com/CloudAI-X/threejs-skills (MIT, written for r186). Install once, from this folder:

    npx skills add cloudai-x/threejs-skills

(or copy its `skills/*` into `.claude/skills/`). Read the matching skill before touching that area, and check its
**Common Mistakes** list. Most used here: lighting, postprocessing, materials, geometry, shaders, performance.

Game-production skills from github.com/majidmanzarpour/threejs-game-skills (MIT): install with

    npx skills add majidmanzarpour/threejs-game-skills --skill threejs-aaa-graphics-builder threejs-qa-release threejs-debug-profiler threejs-game-director -a claude-code

Their 3D, image and audio generator skills need paid API keys (Tripo, Gemini, ElevenLabs); leave them out unless wanted.

## Cinematics (Theatre.js)
`src/cinema.js`. @theatre/core (Apache-2.0) plays timelines; the editor @theatre/studio (AGPL-3.0) loads only with
`?studio` and never ships in the game. Animatable objects: Camera (take over, position, lookAt, fov, roll), Ship (roll,
speed), Hubert (mood). The timeline lives in the artifact database (`settings/theatre`) or `cinema/saucer.theatre.json`.
P plays it. Test a moment with `&seq=1.8`.

## Rules of this project
- Every light has a visible source (see `src/lighting.js`). No sky light in deep space; the Sun follows inverse-square
  by distance in AU. Point lights are physical units (candela, decay 2).
- Hubert's mood colour lights the room; `alarm` takes over all lighting.
- Materials are made with `toon(color, { kind })` in `src/ship.js`; `src/look.js` builds the physically based version
  from `kind`. Tag new materials with a kind.
- Objects that should not get hatching: `userData.noHatch = true`. Space, glass: layer 1 (never inked).
- Characters: IK limbs, gaze targets, `say()`, expressions (`src/characters.js`).

## Render budget (desktop starting point: 300 calls, 750k triangles, 300 geometries, 60 textures)
- Measured 21 Nov 2026 with the QA canvas inspector (front/back views, real look): ~770 calls, triangles and geometries
  within budget. Was 3,342 calls before the performance pass.
- How: static ship meshes merged by material (`mergeStatic` in `src/ship.js`, 377 → 62); materials shared via the
  toon/glow caches; running lights and buttons are InstancedMeshes; the cabin light is a spot (one shadow render, not a
  six-face cube); only crew, seats, console, food pod, crates and Hubert's eye cast shadows; GTAO reuses the ink pass's
  depth + normals (`setGBuffer`).
- Accepted overrun: the two characters are ~158 separate meshes (IK limbs, fingers, lids) drawn in 3 passes. The real fix
  is skinned single-mesh characters (one draw call each) once they move to authored models.
- Anything that moves must be flagged `dynamic` (or it gets merged); anything that should cast a shadow, `caster`.

## Version control (git, since 2026-12-06)
- The folder is a git repo (branch `main`). `backups/`, zips and `Claude outputs/` are ignored; no more manual
  backup copies: commit before a risky pass, and go back with git instead.
- Several sessions share this folder: commit only the files you changed, never reset, stash or switch branches here.
  Big parallel work goes in its own worktree.

## Checking changes
- Test mode: `?paused&t=6&view=front` (also `&look=comic`, `&off=hatch,lines,ink,crew,space,ao,bloom,shadows`,
  `&act=andre-talk,botch-jazz,hubert-alarm`, `&cam=x,y,z,lx,ly,lz`). Same URL = same frame.
- `python3 tools/shot.py <dir> "view=front&t=6" ...` captures settled frames and prints console warnings.
- `python3 tools/diff.py a.png b.png --out diff.png` compares decoded pixels.
- A change that must not alter the image must be pixel-identical. Look at screenshots of every change.
- Style tools (G settings panel, L look, K style, and their hint text) are developer-only: on for localhost / 127.0.0.1 /
  file, or with `?dev`; off on the published game (`test.dev` in testmode.js). `?player` turns them off locally to
  preview what players see. Players get the look saved with "Save as default" (`assets/look-defaults.json`).

## Act 1 (src/act1.js, src/audio.js)
- **Saucer is a game and visual art, not an educational app.** No Fact Check, info popups, quizzes or lesson recaps. Real space is setting and joke material. Botch's notebook can collect planets and human culture, but only in his funny, wrong, in-character voice (not built yet).
- Scenes are generators that yield `{line}`, `{wait}`, `{until}` or `{act}`; the runner is stepped by main.js, so paused frames are exact.
- Script is Draft 4 (`docs/act-1-script.md`): Scene 1 "A Light Day", Scene 2 "The Drama", Scene 3 "Hello" (Voyager arrives mid-episode), Scene 4 "The Address" (Golden Record). The music fight moved to the start of Act 2. Built: all four scenes (about 9.5 minutes unskipped). Internal chapter id `s5` is Scene 3. Cabin clicks are optional: a click is queued (`S.queued`) and plays at the chapter's break, so it never cuts a joke in half.
- Ship hooks: `ship.radar` (blip, label), `ship.joystick.override`, `ship.hop.press(k)`, `ship.anchors` (click points). `space.setWarp(0..1)` draws hop streaks.
- Test: `?paused&play=s5&t=16` (climax), `t=55` (alarm, window), `t=66.6` (yoke prompt), `t=68.3` (roll), `t=75` (aftermath); `&play=1&t=5` (Scene 1); `&play=<chapter id>` opens any chapter, e.g. `&play=record&t=9`. The roll time is logged as a console warning in paused mode. Paused frames need a fronted tab: a background tab renders black.
- Audio is synthesised (WebAudio), no files. M mutes.
- Pacing: a line lasts 1.2 s + 0.34 s per word (2 to 7.5 s), with a 0.4 s breath after it unless the player skipped. Do not drive the user's open tab with automated skips: test in a separate tab, or step `SAUCER.act1.update(1/30)` (background tabs are throttled).
- Scene 2: `src/drama.js` draws SARAY'IN SIRRI live and swaps it onto the map screen on Botch's side (`show(shot)`, `off()`; always episode 147). Merged screen meshes have no useful world position, so the TV gaze target is computed from the screen's angle. Botch: `snack(on)` (bowl in lower left hand, upper right hand feeds him), `toss()`. André: `eat()`, `forehead()`. Camera cuts between `tv` (Botch + screen) and `two` (both pilots).
- Scene 3: Voyager closes in during the episode (`setApproach(k)` drives radar, UNKNOWN marker and window glint). The countdown is 24 real seconds shown as "nine". The yoke is quiet until "three" (`S.quietYoke`); touching it early gets a line from Botch. The roll cuts the show one word before the traitor's name.
- Scene 4: `src/hologram.js` draws the scanned probe on layer 1, standing in the cone of light from the desk projector (`ship.group.userData.holoEmitter`: lens + world position; API `show`, `open`, `record`, `map`, `set` for scene jumps). Beam, lens glow and its point light switch with the hologram (`showRig`). `CAMS.holo` is high enough that the projector clears the caption. Keep the record above the desk line: ink edges of layer 0 draw over layer 1 objects. The record is a line-for-line redraw of the real cover, measured from NASA's public-domain photo (stylus diagrams, video signal, scan raster, calibration circle, pulsar map, hydrogen); keep it accurate and do not spin it. `ship.radar.earth` marks Earth on the radar. No real Golden Record audio: the voices are captions and the jazz is an original stand-in.

### Scene controls (2026-11-23)
- Act 1 is a `CH` chapter table (open, drama, s5, count, roll, after, scan, record, earth, leave). `playFrom(i)` runs them in order with no reset, so timing is unchanged. New scene beats: add a generator + a CH row (`cam`, `counters`, `scripted`, `prep` restore the state when jumped into).
- `jump(i)` = `resetStage()` + chapter prep. Anything a scene can leave switched on must be cleared in `resetStage()`.
- Bottom bar (hidden in `?paused`): MENU, previous, pause, next, restart, scene select; start menu has a scene list. Keys while playing: Esc pause, B previous, N next, R restart.
- Pause: `act1.paused` makes main.js step the world with dt 0 (the player can still look and walk); `audio.hold()` suspends sound.
- Alarm remembers the room's real light levels and restores them (`lights.held`), and non-alarm mood changes no longer touch the lights: saved looks survive a scene.

## Planet vistas (src/planets.js, Act 2)
- Art target (Nejat's references, 2026-11-24): **Jean Giraud** for the line (thin, sure, broken contours; one-direction hatching that follows the form) and **Fiona Staples** for colour (painted gouache washes, cool violet shadow against warm light). Influence only, never copy their artwork. Hatching must stay visible at every distance (`hatchLines`: constant on-screen width and spacing, attached to the surface). The darkness is built with it: lines thicken toward the night side and the deepest shadow adds long solid brush strokes along the wind (a crossed second pass made a mechanical diamond net). No halftone dots, no cross-hatch grids, no near-black poster look (a harder pass was rejected as too hard). The atmosphere is 2-3 painted washes plus thin broken pen lines. Moons use the same language: painted rock, pen-drawn crater rims, violet shadow; Triton has its pale frozen cap and dark streaks. Layer 1, all drawn in the planet shader.
- `PLANETS` holds one entry per planet (size, position, palette, bands, storm). `vistas.show(name)` turns the sky so the real Sun lights it from the side, hides the HUD and adds planetshine; `show(null)` restores everything.
- Test: `?paused&t=6&look=moebius&vista=neptune&cam=0,2.25,0.35,0,1.75,-2.2`.
- Everything outside the ship hangs from `turn` (identity outside vistas, so Act 1 stays pixel-identical). The ship's pose (`vistas.pos` in planet radii, `vistas.quat`) has the planet at the origin and the real sky fixed. The planet is drawn scaled about the camera to stay in front of the stars at the true apparent size.
- Botch is the engineer and pilot: the flight controls start the moment he takes the yoke (click his marker, click the yoke (`ship.joystick.hit`), T, or the bar's TAKE THE YOKE). No pilot menu (Nejat, 2026-11-24). Toolbar (2026-12-06, `.fl-modes`, above the story bar, built from `TOOLS` + `ICON` in flight.js): icon buttons YOKE/LET GO (T), ORBIT (O, dim until Botch flies), CAMERA (F), SCAN (U), OUTSIDE (V), AR (I); the key sits small in each button's corner. No key list on screen any more (`LEGEND` is kept only as source text for the coming help page). The camera panel has × CLOSE. Outside view works at any time in flight. Until then WASD walks the camera as usual (`walker.noWalk` is only set while piloting or in the camera).
- `src/flight.js`: free flight (WASD, arrows, Q/E), orbit (O; Z/X or wheel for distance), photo mode (F; Space shoots, wheel zooms, H shows the cockpit). Photos are real PNG blobs read right after the frame (`act1.afterDraw`), with a SAVE link, signed by André. André is the ship's photographer and nobody scores photos (Nejat: art is personal). `walker.noWalk` stops the same keys walking the camera.
- Scale (Nejat asked for real proportions): arrival at 20 radii, just beyond Triton; about 45 s to come in on plain thrust, Shift boosts. Hubert's floor is 1.04 radii (about 1,000 km above the clouds) and he says so once. No crash. Finer cloud streaks fade in below about 2 radii (`uDetail`). In orbit below 1.5 radii the nose lifts to the horizon (toward the Sun when near the edge), planet at the bottom of the frame. The night side keeps its bands in deep ink blue.
- Moons: `moons` in `PLANETS` holds real km sizes and distances (Triton, Proteus, Hippocamp, Larissa, Galatea, Despina, Thalassa, Naiad). Each small moon has its own body (`moonShape`): real three-axis proportions (Thalassa is a flattened disc, Naiad long, Proteus nearly round with one huge crater), its own lumps and impact dents. Art scale: from far away each moon keeps a minimum readable apparent size (`min`), so it shows beside Neptune; up close it is true size. Positions are fixed, nothing orbits or spins on screen. Drawn at true angles (per-moon distance clamp 40..650 render units), labelled MOON through the glass until scanned, then by real name, and the ship cannot pass through them.
- Sky AR at a planet (`src/skyar.js`, 2026-11-24): brackets on the glass (depth-tested sprites, so only through the windows) for SOL, the other planets, this planet (only while it's small, `dist` > 8) and its moons; anything off screen gets an arrow on the edge of the view (between the readouts at the top and the bars at the bottom; arrows on one edge spread apart, labels that collide move a row with a leader line). I or AR on the flight bar toggles it, saved in localStorage (`saucer.ar.v1`); hidden in photo mode. Planets sit at their real heliocentric longitudes for 24 Nov 2026 (circular orbits), turned so the Sun stays at `space.sunDir` with the ecliptic pole from `skyDir`. The four inner planets are within 3° of the Sun from Neptune: unlabelled dots, and SOL's line says so. Other planets are labelled PLANET + AU (nobody has named them); moons use `scan.label`. It replaced the old moon tag sprites (`labels` stays false in planets.js).
- Rings (`rings`, `arcs` in `PLANETS`, `ringMaterial`): Galle, Le Verrier, Lassell, Arago and Adams at their real radii and widths, in the planet's equator; narrow rings keep at least a pen line on screen. Adams carries its five bright arcs inside 45°, just behind Galatea. Brightness is artistic (the real rings are nearly invisible). The planet casts its shadow across them. Premultiplied blending: the rings add their light AND cover what's behind them (`occ`: narrow rings .85, dusty ones .2-.5), so they no longer look see-through over the disc; in shadow they keep a faint line of their own colour instead of vanishing.
- Outside view (V, or the flight bar): one plain lathe volume in `flight.js`, 24 m wide, with the real cabin and upper hull proportions; the belly is a guess until the exterior is designed. An orange 1.7 m capsule shows scale. Shot on a longer lens (`OUT_FOV` 32°; 10° only showed a blue wall): the ship stays big in frame, and entering the chase camera swings the nose to the horizon so Neptune's curve fills the view. Nejat rejected both a small ship and a planet that looks small. The story orbit is 1.45 radii, where the planet overflows the window.
- Start menu has two modes: STORY (Act 1 onward) and EXPLORE (`?play=fly`, code still calls it free fly). EXPLORE: free roam round Neptune with no story, dialogue, counters or sound; starts already piloting in the chase camera. Esc or MENU leaves. New planets should be reachable from here.
- Piloting: taking the yoke keeps the view you were in (Nejat, 2026-12-06; it used to jump to the chase camera). OUTSIDE / V opens the chase camera, locked behind the ship (`flight.applyCamera`); EXPLORE still starts outside. Mouse drag steers the ship in both views (`walker.dragHook`), never the camera.
- Turning: in orbit the arrows aim the nose anywhere and Y swings it onto the planet (again: back to the horizon). In free flight Y turns the ship to face the planet.
- Camera lens (F): focal length 16 to 8000 mm (wheel or Z / X, racks smoothly). Tab locks onto the next visible moon (those behind Neptune are skipped) and frames it to about half the picture; the readout shows mm and true distance. Telephoto compression (`compress` in flight.js, above 60 mm): the viewpoint backs away from the moon in frame by (mm/60)^0.55 (max 14x), less than the lens narrows, so the moon still grows a little while Neptune behind it looms. Only Neptune and its moons move with it; the Sun, stars and other planets stay at fixed directions (physically right: they are too far for the move to matter). The Sun disc is drawn about 4x its true size at Neptune and the other planets are fixed-size AR dots; Nejat kept this as is (2026-12-06).
- Scanner (U, `src/scanner.js`): scans what the ship faces (moon near centre, else the planet). Panel: atmosphere, what it's made of, a few real readings, one strange true thing from Hubert, then Botch's wrong theory in his handwriting. Nejat asked for it; keep it a game toy, never a lesson: short, no quiz. The panel shows the real name with Botch's name from the show under it (Neptune THE VIZIER, Triton THE COUSIN, Proteus THE GOBLET...). The first planet scan in the story plays one short exchange (`namesTalk`). Progress is saved in localStorage (`saucer.scans.v1`). With 2+ finds the panel header has ‹ › buttons that leaf through everything already scanned (planet first, then moons in order, wrapping), without rescanning (`flip`). Buttons only: the arrow keys steer the ship.
- Filter wheel (camera; keys and strip order: 1 ENHANCED COLOUR = the game's art blue, like NASA's contrast-boosted composites, 2 TRUE COLOUR = what an eye would see, Irwin et al. 2024's pale greenish blue, 7 BLEND (last, set apart in the strip) = Voyager's method in the player's hands (2026-11-25, replaced the fixed VOYAGER 1989): three black-and-white frames, one per channel, each through a filter picked from a dropdown per channel (ORANGE, GREEN, BLUE, VIOLET, CLEAR, METHANE), plus STRETCH (per-filter contrast stretch, `STACK_LO`/`STACK_GAIN` in planets.js) and DRIFT (18 minutes between frames: the R and B frames see the clouds, the storm and its eyebrow shifted ±0.12 rad in longitude and a little in latitude, so they fringe pink/cyan; exaggerated about 7x, the real shift is invisible; `storm()` in the planet shader. Paused test frames stop after 3 draws, so check filter changes in a live tab); PRESET dropdown: 1989 · VOYAGER (orange/green/violet + stretch + drift, the old look; can't be deleted) then the player's own, shows CUSTOM when nothing matches; SAVE opens a name box (Enter saves, Esc cancels, same name replaces, keys don't reach the game), × deletes the selected own preset; stored in localStorage `saucer.blend.v1`. `vistas.setStack`, uniforms `uSlot`/`uSLo`/`uSGain`/`uDrift`, air `uAirK`. Panel `.fl-stack` sits above the filter strip in photo mode. Keys 3-6 are methane, infrared, thermal, ultraviolet; shader indices 0..6 via `FILTER_ORDER`). Older names: VISIBLE was renamed because it read as 'what the eye sees': VISIBLE, METHANE 890 NM (planet dark, high clouds bright), INFRARED (Webb's real record: a dark disc with bright high clouds, a thin equator line, glowing rings, Triton blazing with eight-point spikes; Nejat raises the exposure for the published look), THERMAL (VLT VISIR: whole disc glows, limb-bright, hot south pole; no sunlight shading or hatching; moons and rings cold), ULTRAVIOLET (Hubble WFPC2: nearly featureless, limb-darkened, thin bright haze rim). Methane follows Hubble 619/890 nm: dark disc, tropics ~20% darker, high clouds bright. Every shader has `uFilter`; `vistas.setFilter`. Ink lines stay in every filter. The Neptune scan shows its spectrum with methane bands (543/619/727/890 nm).
- Camera settings panel (photo mode) starts with FOCAL MM (2026-12-05): a logarithmic slider over the same 16–8000 mm `setFocal` as the wheel, Z / X and Tab, plus six lens buttons (24, 50, 135, 400, 1200, 4000). Both follow the lens however it changes (`lensUI`); RESET leaves the lens alone. Then EXPOSURE (EV -2 to +5, `GradeShader.exposure`; above 0 the highlights roll off like film instead of clipping), CONTRAST and COLOUR (relative to the game's grade), FOCUS and APERTURE (depth of field, a `BokehPass` that is off unless the aperture is open). Every camera session starts from the untouched image and restores the grade on exit. Infrared starts at Webb's real dark disc; raising the exposure gives the published NASA look.
- André's light table (`src/album.js`, `ship.screens.album`): a small camera station standing on the desk at 21°, beside the throttle (not behind it), turned toward André's head (0.36 x 0.22 m, 1024 px canvas, kept under 0.08 m² so findScreens gives it no light: that light made a hot spot on the throttle), with a viewfinder on its right and a shelf of dials, mode keys, a zoom lever and a red shutter. The fold-drive CHARGE desk screen keeps the left half of André's desk (27-44°). Keep the station clear of the touch strips. André's touch strip ends in a SCANNER tile (`ship.screens.scanTile.set(text)`, shows n/9 FOUND in flight; tapping it scans like U). Shows his photos (own copies, newest first, 8 kept). Clicking anywhere on the camera station (an invisible hitbox `screens.album.hit` behind the screen face covers viewfinder, shelf and stand), or the photo card in flight, opens the gallery (empty: NO PHOTOS YET) (`album.open`): a full-screen overlay with the full-size photo, ‹ › and arrow keys, thumbnails, SAVE, × or Esc to close; while open it takes all keys (capture listener) so nothing reaches the ship and the scan log (`scan.bodies()`: real name once scanned, Botch's name small beside it). Fed by `album.add(url)` in flight's afterDraw and `scan.onSeen`. Desk screens (`mkScreen(..., onDesk)`) tilt toward the room centre.
- Sun behind the limb: `vistas.glare` (1 on the edge, 0 clear or fully hidden) drives the atmosphere ring, starburst and ghost rings. A photo with glare > .55 is the eclipse shot the story waits for (`shot.eclipse`).
- Act 2 Scene 2 "The Vizier" (`docs/act-2-script.md`, Draft 2) lives in `src/act1.js` as chapters `neptune`, `vizier`, `eclipse`, `filed`, played straight after the Act 1 title. The Dial (music fight) is not built yet. Nejat rejected an on-rails wind ride: planets are for flying round and photographing. The planet never rotates (Nejat: it spun far too fast); the storm is fixed on the arrival side. If nobody takes the yoke, Hubert's autopilot (`flight.assist`) moves the ship after 35 s (approach) or 40 s (eclipse) and says so.
- Botch names each planet after someone in SARAY'IN SIRRI. Real names unlock by scanning: Hubert matches the body against Earth's leaked broadcasts, then the window label and his panel show it (with Botch's "no, it's the vizier" under it). Only Hubert uses real names; André and Botch keep Botch's names.

## Ship v3 (rounded, modern) and window AR
- The wall is ONE continuous plate all the way round (seam at the back), floor to the top band, no separate window frame. It is floor (0.04) to 2.74 m, with 3 rounded openings (middle one double width, 10 cm mullions) and a slim tube lip; tessellated and bent onto the cylinder. `ship.panes` lists the openings (0 right, 1 middle, 2 left). The hull outside sits one storey lower.
- Screens: rounded OLED faces (`rface`) with a 6 mm bezel (`rslab`). Screens: map, radar (Act 1 driven), signal. The Hubert status screen is gone.
- Touch strips on the desk replace the old buttons and toggles. The yoke (in front of Botch) replaces the joystick: `ship.joystick.override = {x, z}` turns it; Botch's upper-left hand holds `seats.botch.userData.grip`.
- Back wall: modules per slot (locker, vent, light, display) + the fabricator (FAB-3) at slot 8: a small printer INSIDE a hatch-sized cabinet (rounded glass window, head, a hyperspanner growing on a 14 s loop). Keep it hatch-sized; the user does not want a big machine.
- src/hud.js: AR markers in the sky (depth-tested, so only visible through glass), gauges on each pane; red in alarm; `hud.setUnknown(km, dir)` for Act 1.
- Views: `view=yoke`, `view=fab`.

- Gotcha: invisible click hitboxes need `mesh.visible = false`, not just an invisible material: the ink pass's normal render outlines them. The raycaster still hits hidden meshes.
- Gotcha: bent/tessellated meshes must not use bump maps (wallplate kind has bump 0). A NaN in bump mapping becomes a white screen through bloom.

## Canopy shell (v4)
- The cabin is a revolved profile: straight wall to YS = 1.55 m, then a quarter ellipse in to RT = 2.7 m at YC = 3.25 m, then a shallow ceiling cap. `ship.shell(a, s, inset)` / `ship.shellNormal(a, s)` give points on it (s = distance along the profile from the floor).
- The shell is one mesh: flat shape with 3 rounded holes, triangulated, refined with `refineConforming` (no T-junctions, so no cracks when bent), normals from the profile, triangles wound to face the room. Don't go back to TessellateModifier: its T-junctions open hairline cracks that the ink pass turns into black speckles.
- Windows run up the wall and two thirds of the way over the curve (`S_WIN`). Panes carry s0/s1; the HUD places gauges with `ship.shell`.
- The shell receives no shadows (`userData.noShadow`): the cabin light grazes it and causes acne.
- Window readouts are flat upright holo panels hanging 0.7 m inside the glass, facing the room centre: no box, no fill, thin glowing lines and light type (hud.js `gauge`). Do not bend or project them onto the curved glass: from anywhere but the seats that looks warped. Sky labels: ultra-thin type drawn at 2x, a dim blurred glow pass under a crisp pass.
- Openings (v6): ONE front window (sill at s 0.4, up to 84% of the curve, big rounded corners) + a horizontal band of 3 windows in the upper half of each side wall (front to back, between ribs) + the back door, all cut into the one shell (seam at 330°: the seam must never cross an opening, or that opening silently fills in). Every opening gets a sculpted bezel swept along its edge (profile SEC in ship.js) with a dark inner rim, like the reference corridor window the user sent.
- Back door: automatic, two sliding panels (`ship.door.target`, set in main.js from the camera's distance). Behind it a short lit corridor with a sign: BUNKS / ENGINE ROOM (placeholder until the story decides what's there).
- Research board: a wall touch screen (no Botch name, no handwriting), between ribs at 70°.
- Fonts: NEVER Comic Sans. Notes use HAND (Bradley Hand, Segoe Print, Marker Felt); UI uses Helvetica Neue / Avenir Next.
- Food pod: recessed bay cut into the shell at 290°, same size as a wall module (0.92 x 1.2 m), door flush with the wall.
- Cockpit island (v7): console, screens, seats, yoke, HOP, throttle live in `ship.cockpit`, shifted CK = 1.6 m toward the room centre; seats sit over the centre plate and you can walk all round the console (Walker.console keeps you out of its arc). Anything placed in the cockpit uses cockpit-local coords; lookAt targets add CK; world anchors add CK. Characters read seat WORLD transforms.
- Console: one lathe-swept profile (narrow foot, sweeps out into a flat top, raised instrument ledge, rounded lips) like a TNG bridge desk; screens stand on the ledge (side ones 1.45 x 0.86 m).
- Research board: SOLAR SYSTEM RESEARCH (knowledge rule: layout + leaked radio/TV only, nothing about Earth up close).
- Cockpit platform: a 10 cm oval step (centre z -1.2, 8.3 x 3.9 m) under seats and console; the cockpit group sits at y 0.1. Old centre plate and floor rings/seams are gone.
- Sun dead ahead (sunDir 0, 0.2, -1) with soft diffraction spikes; AR draws the Solar System round it to scale (8 orbits, giants labelled, Kuiper belt 30-50 AU) and an OORT CLOUD note (2,000-100,000 AU: not visible).
- Moebius look hatches in the MATERIAL (look.js mb_hatchK): every surface, single lines in shadow, cross-hatch in deep shadow. Ink lines use dynamicWeight: heavier near, thinner far, characters bolder, swelling along strokes.
- The Hatching panel drives the Moebius look too: Moebius materials share the ink uniforms (on/off, spacing, single/cross thresholds) and the ship/character masks via linkMoebiusHatch(); in Moebius the screen-space ink hatch is off (screenHatch 0) so there's no double hatching.
- Wall modules lean in 0.06 rad (the shell starts curving at 1.55 m; upright panels poke through it at the top).
- AR: only "SOL · STAR SYSTEM" (they haven't discovered the planets yet; no orbits, no planet names).
- Each look (comic/real/moebius) sets its own hatching defaults on switch (spacing, thresholds, masks): the panel is shared, so values must not leak between looks. Moebius hatch: graded (fades in with darkness), strength = mask*1.4*0.8.
- No sky drift (space.group.rotation.y stays 0): Sol must stay dead ahead.
- Ribs: floor to top, r 3.5 cm, taper to a closed tip over the top 40% (taperedTube). Snack bowl sits in a round holder at the desk's left end. Back-left: dining table + 3 tub chairs (walker obstacle).
- Back-left wall (from the room, R->L): DECK 1 display (272.5°), food pod (290°), galley module (coffee machine, cookie jar, microwave; 307.5°), dining table growing out of the module at 325° (two tub chairs, pendant lamp with a warm point light). Snack bowl sits on a side tray clipped to the console's left end.
- Clicking things: ship.clickables (meshes with userData.click(uv)); main.js raycasts on a click (no drag), max 4 m. Keep clickable meshes `dynamic` so mergeStatic doesn't swallow them.
- Touchable look (`src/hover.js`, 2026-12-06): one hand cursor + yellow ring + small label for everything clickable. Devices give `userData.hint(uv)` → label, or null when the click would do nothing (keep it in step with `click`). Story spots (`.act-spot`) wear the same ring and pulse; their provider runs first and only sets the cursor. Plan for the new controls: `docs/roadmap.md` item 1.
- Fabricator: idle until you tap one of 3 tiles on its screen (HYPERSPANNER, SPARE MUG, SNACK CLIP); prints in 8 s. Filament cabinet underneath.
- Galley: cups by the coffee machine, dishwasher under it. Table module: glass-fronted cupboard (spices, plates, bowls, mugs). DECK 1 module: schematic + gauge column (hull, power, temp, gravity, pressure, system lights). Vent at 87.5°: proper fan shroud with grille.
- Console: cables leave from the back and run round the right end. Botch's side: bolt-on service bay with the hatch hanging open, circuit boards inside, screwdriver on the floor.
- Built-in bays (v11): bay(A, {...}) recesses a module into the wall (hole in the shell + same dark frame as panel modules). Cupboard = slot 3, fabricator = slot 7 (screen on top, chamber behind glass, filament drawer at the floor), vent = slot 10 (face plate with a round hole, shroud, fan inside, grille), dishwasher = floor bay under the galley (slot 2). Hole points are jittered before triangulation: exact shared heights caused T-junction cracks (black speckles after bending).
- Lights (v11): ceiling spot + fill sit at the ceiling light ring's height (ship.ceilingLight); Hubert's 3 mood lights sit on his rail. Presets are much darker; GUI light sliders have small ranges/steps and new names (old brighter saves no longer load).
- Floor LED: an aluminium channel with a glowing diffuser. Exterior running lights removed; dish turns slowly. Side windows: 12° wide, bottom 20 cm higher.
- Hubert's light: 6 point lights spaced just under the glowing band below his rail (the band is the visible source); setGlow spreads the same total over them.
- DECK 1 module: 4 screens on a grid (4 cm margins, 3 cm gaps): schematic, gauge rings, ship log + clock, environment bars + power trace + system lights; plain wallplate background (no texture lines). Wall light line runs at 2.17 m (between module tops and side windows), broken over the back door.
- Wall modules and frames are plain (no panel textures). Food pod: LED strip + soft point light inside; status strip sits on the fixed frame's top margin, not on the door.

### Cockpit ergonomics (2026-11-21)
- Console raised: CH 0.97, desk top 0.98, ledge 1.28; foot moved back (3.98–4.2 at floor) for knee/foot room. Screens at 1.38+h/2.
- Seats now at r 2.85 (cockpit local) — knees under the desk lip (3.24).
- Yoke sits ON the desk top in front of Botch (at(3.52, YA, 0.98)), short column leaning toward him, wheel at +0.24; YW_Z = 0.1.
- André: forearms on the desk, palms down near touch strips (wrist target V(s*0.22, 1.0, -0.52)).
- Service bay moved to r 3.74, cable start r 4.22; camera views andre/botch/front pulled back over the console.

### Leg room, darkness, colour grade (2026-11-22)
- Console undercut deeper: foot 4.2 (front) / 4.36 (back); thin desk lip. Service bay at r 4.17, tilted back (rotateX 0.49), hatch hinge 0.6. Cables from r 4.38.
- Botch legs: hips at (±0.17, 0.8, -0.05), thighs on the cushion, knees bend over the front edge (pole (0,1.2,-0.6)).
- Moebius darkness: key-direction bands now scale with real light (mbLit); unlit surfaces drop to MOEBIUS.floor (0.1, GUI "unlit darkness"). keyK 0.6. Moebius preset cabin 8, bounce 0.06.
- GradeShader (style.js) as the last pass: contrast (1.15) / brightness / saturation — GUI folder "Colour grade".
- testmode: &off=lights turns ceiling, fill, bounce, screen lights and Hubert off.

### Even Hubert glow, darker looks (2026-11-22)
- Hubert: 4 soft point lights (decay 1.2, dist 8) at r HUB_R*0.5, HUB_Y-0.45 — no pools on the dome; setGlow v*1.6/N.
- Moebius bands darker (shadow .46/.45/.68, mid .9, high 1.04, lift .12) + MOEBIUS.falloff 0.55 (bands dim away from the lights). Preset cabin 7.
- Real preset: cabin 3, bounce .02, hubert 2.5, screens 2, exposure .85, env .03. Screens light moved to (0,1.85,-4.1+CK) — no hot pool on the desk.
- Colour grade: brightness slider replaced by "room light (keeps screens)" (scales all cabin lights from the preset) and "darken midtones" (gamma; whites stay white).

### Character redesign pass 1 (2026-11-22)
- André: small almond eyes sunk into the skull (r .05, onFace sink .024) with socket ridges, neutral lid -0.4; tiny nose bump (y .17); wide mouth (y .112) with upper/lower lips (C_LIP 0x4f7556), lower lip drops when talking.
- Botch → ladybird (ref: slim dark slate insect, orange spotted elytra): slate chitin body, ribbed belly plates, narrow thorax + neck Bone, big orange spotted wing-case dome (elytraTexture), small dark compound eyes with glints, brow ridges, hooked mandibles, 9-segment organic feelers (joints share the bend), thin knobbly arms/legs (knob 1.35), clawed hands, 3-claw feet.
- Moebius: crew (MB_CREW) skip the desert palette, get 0.3× lift and full-strength maps.

### Character pass 2 (2026-11-22)
- André: squarer shoulders (torso lathe), deltoid spheres at shoulder points, trapezius pads; shorter thicker neck into the skull underside (head y 1.2); skin lids with a dark lash rim (no dark shells, no under-eye bags); nose = soft wide bump with userData.noInk (hidden in the ink normal pass → shaded, not outlined) + two slits.
- Botch: purple veined wing cases (not ladybird), hunched (torso rot.x -0.28, head (0,1.5,-0.06), shoulders forward), bristles() hair on thorax, back of head, elbows, forearms, knees; arms 0.3+0.31; upper-left claws wrap the yoke grip (yoke now at r 3.42).
- Ceiling spot moved forward: (0, CY, -1.25) aimed at (0, 0.9, -1.75) — pilots and desk lit. Dining pendant 2.2 cd, range 3.5.
- main.js ink pass: userData.noInk meshes hidden during the normal pass.

### André head sculpt, front light (2026-11-22)
- Bristles removed from Botch.
- André head = one sculpted surface: lathe cranium (spline-resampled, 96 seg) + FACE list of gaussian bumps/dents (sockets, brow, cheekbones, hollow cheeks, nose bridge/tip/wings, muzzle, lips, chin, jaw, temples), applied only on the face side. onFace() follows the sculpt; eyes sit in the sockets (r .05, skin lids with noInk + lash rim, neutral lid -0.75); mouth = thin dark line in the lip groove. Separate nose/lip meshes removed. Slimmer delts/traps.
- Main spot now comes from a curved light bar hung under the front of Hubert's rail (FL_R 2.25, FL_Y 3.02, ±24°), ship.frontLight {pos, target (0,1.1,-1.0)}. Ceiling ring = fill only.

### Lights split, André pass 3, Botch lighter (2026-11-22)
- lights.cabin = ceiling light again (ring centre, slider "ceiling light"); new lights.front SpotLight at ship.frontLight (light bar under the rail front), slider "front light (pilots)", preset key `front` (comic 7, real 2.5, moebius 6); room-light master and alarm scale it too.
- André: bigger almond eyes (r .066, sink .026) in bigger sockets; rounder back of the skull (+4.5 cm bulge at y .36) with a nape dip; neck goes from between the shoulders into the back underside of the skull + neckBase collar blend; seat at r 3.02 (mkSeat r param), hands at z -0.42.
- Botch colours lightened (shell 0x7c7aa6, belly 0x9c97c4, wings 0xb27cf5).

### André: eyes closer, brows, Squidward-ish acting (2026-11-22)
- Eyes at x ±0.062 (sockets moved too), pivot yaw ±0.28. Sculpted brow ridge = 3 small bumps along an arch following the eye tilt.
- Movable brows: skin ridges (noInk) over the arch; state.brow (-1 frown … +1 raised), rest = weary (inner ends slightly up). shocked/annoyed/neutral set browTarget.
- Idle business every 4–11 s (not while talking): 'sigh' (shoulders+head up, then sag, lids droop), 'roll' (eye-roll: head lifts, lids heavy, brows up, slight roll), 'tilt' (long bored head tilt to one side). Drives head roll/pitch/position, torso slump, shoulder lift. Blinks slower (0.24 s).
- (later) Toned down — André is dry and calm, not grumpy: brows level and slightly raised at rest (browTarget 0.25, y .302), lids more open (neutral -0.85, open factor 1.3), softer brow ridge. Idle acts: curious tilt 35%, small "hm" nod 30%, small sigh 20%, small eye-roll 15%, every 6–14 s.
- (later) Older André: greyer skin (0x7fa686), longer chin, deeper cheek hollows, under-eye bags + crease, nose-to-mouth lines, soft jowls, 3 forehead lines + a crease between the brows (sculpt, lathe now 150×128), eyes r .06, thinner neck with an Adam's apple (noInk).
- (later) André back to his thirties: wrinkles/bags/jowls removed; defined jaw (jaw-angle bumps + shadowed edge under the jaw), squarer chin, broader lower face in the outline, firmer cheekbones, faint nose-to-mouth lines only; skin 0x83ae8a, eyes r .062, neck .076/.058.
- (later) André head re-proportioned toward a human man: smaller cranium (max r .194, top .233), long broad lower face, jaw angles + squarer chin lower (chin ~head y 0), mouth/lips lowered 1.5 cm, back-of-skull bulge halved, eyes r .058; head pivot y 1.235, neck top (0,.08,.085).
- (later) André: narrower jaw (outline + small jaw-angle bumps), eyes/sockets/brows/cheekbones 2.2 cm lower (eyes y .216), narrower smaller eyes (r .054, scale y .64), nose bridge removed → tiny button nose (y .152) with clearly visible nostrils (r .006).
- (later) Brow ridge sculpt reduced to a hint (amps .002–.003), movable brows flattened (scale .2/.18, sink .004); nose, mouth, lips, muzzle moved up 8 mm (nose .16, mouth line .105).
- (later, ref: classic grey alien painting) André's cranium sweeps up and BACK above the brow (shear nz += 0.1·t², back drawn out ×(1+0.45t) + occiput bump over the neck), forehead slopes away; narrow pointed chin, a bit lower and pushed forward (outline bottom -0.262, chin bump .022); long slim neck leaning forward into the back underside of the skull (r .062/.048), two neck tendons (Bones) from behind the jaw to the collar; head pivot (0, 1.275, 0.11).
- (later, user unhappy with the swept head) Rolled back: forehead smooth (no brow-ridge sculpt, brow meshes replaced by empty groups), back sweep reduced to a slight lean (0.035·t², ×1+0.12t), small chin (outline bottom -0.245, chin bump .008), neck = one smooth column (r .064/.056) whose top runs up inside the skull (0,.12,.05) — no tendons; head pivot (0, 1.25, 0.13).
- (later) Flat forehead: front of the skull above the eyes pulled back (nz ×(1-0.38·sin(u·π/2)) for yh .235→.435, face side only); eye sockets shallower (-0.018) so the brow doesn't overhang.
- (later) Back of André's skull drawn out further behind: nz>0 ×(1+0.65·t) above the brow; forehead untouched.
- (later) Back-stretch replaced (looked silly): cranium above y .25 is BENT back round a pivot (angle 0.42·u^1.4) so it stays round, back only ×(1+0.15t); nape dent softened to .004.
- (later, refs: 3 classic grey aliens) André head = inverted teardrop: wide at the temples (r .198), V-taper to a small pointed chin (no jaw angles), cranium bent back; long slanted almond eyes (x ±.068, roll ±.36, scale 1.3×.62, r .058); thin neck (.056/.048).
- (later, user: "iyice bozdun") REVERTED André's head to the 12:22 state the user liked (outline, jaw angles + edge, square chin, eyes x .062 roll .28 scale 1.15×.64 r .054, cheekbones .012) keeping only: flat forehead, no brows, smooth neck column. Teardrop/bend experiments removed. Change ONE thing at a time from here.
- (later, from Nejat's purple sketch over a side view) André head = smooth union (smin k .075) of: FACE volume (12:22 lathe, cut short on top at y .095, lower face leaning forward, underside cut by a jaw plane rising from the chin back to under the ear) and a CRANIUM egg tipped back (centre (0,.29,.1), tilt .5, .19×.22×.178) that overhangs the neck behind. Built by ray-marching a sphere onto the SDF; onFace() raycasts the mesh. Slim neck (.05/.043) enters behind the jaw. Jaw angles/square chin removed, lower face narrower.
- (later) André head built FROM Nejat's purple sketch: the stroke was registered onto the render (template match, scale .73), unprojected to the head's sagittal plane (head matrix + camera), and hand-traced into PROFILE ([y,z] head space). headSDF = smax(smin(face lathe, profile cranium (PROFILE_C rounded across, width .075→.195), .04), extruded PROFILE cut, .008): nothing sticks out of the outline. Neck from under the jaw leaning back (r .062/.056, top (0,.07,.035), base z .2). Tools in /tmp/reg (not kept).
- (later, Nejat's white front-view line) FRONT_W cut: below the eyes the face narrows (half-width .13 at eye bottom → .073 at the mouth → rounded chin at y .06), widening quadratically toward the back (smax k .03). Cheekbone bumps and old chin/jaw-edge bumps removed; nose wings added (x ±.02, y .153); eyes/sockets moved in to x ±.054.
- (later) Eyes much closer: x ±.036 (sockets too), outward yaw .2.
- (later) Mouth group (muzzle, lips, mouth line, open mouth) raised 1.5 cm: mouth line y .12.
- (later) Brow held back: face lathe radius ×(1-0.17·smoothstep(yh,.205,.265)) on the front; profile forehead points moved back ~2 cm; eyes sunk a bit more (sink .034). NOTE: PROFILE must stay star-shaped from C0 (ray-march takes the first exit) and have no duplicate points (NaN).

### André's head = a model (2026-11-22)
- Nejat supplied a free rigged grey alien GLB (alien-grey-rigged.glb, glTF-Transform, 300k tris, 24-joint Mixamo-like rig, walk/run; CC0 per the source — confirm the source and credit if needed). The HEAD was cut out (triangles weighted >0.3 to Head/head_end/headfront and above y 1.1, 30k tris), rotated to face -z, scaled ×1.45 and aligned (chin → head y .06, face front → z -0.17), and baked to assets/andre_head.js (base64 of the binary; the artifact host does not serve .bin): [nv, nSkin, nEye, 0] u32, pos f32×3, normal i8×4, skin idx u16, dark idx u16. Dark triangles (eyes, nostrils, mouth) were split by sampling the model's base-colour texture (< .12) → C.eye mesh. No texture shipped.
- characters.js imports HEAD_B64 and decodes it to HEAD_BIN. Old SDF head code (PROFILE, FACE, faceAt…) still in the file but unused for the mesh. Lids/brows are empty now (no eyelid acting); talking uses the small dark mouthOpen disc (hidden when closed). Neck top (0,.06,.045).
- Rebuild steps: /tmp scripts were extract.py (parse GLB → numpy), head.py (cut), bake.py (transform + split + write) — redo from the GLB if the head needs changing.
- (later) Neck fix: head cut now includes the model's own neck down to model y 1.105 (above the shoulder flare that made a flap), adam's apple removed, our neck tube (r .07/.064) slides up inside the model neck (top head-local (0,.045,.049)). A 'skirt' extrusion of the rim was tried and dropped (dark seams).
- (later) Neck now entirely from the model: cut at model y 1.09 (above the shoulder flare); below model y 1.14 the neck is stretched ×3.35 down into the suit and leans back 2 cm; our neck tube and neckBase are hidden.

### Art direction: cool, dark, artistic (2026-11-23)
- Real sky: `assets/stars.js` = HYG v4.4 (CC BY-SA 4.0, see `assets/CREDITS.md`; the credit must also appear in any shipped game), 15,597 stars to magnitude 7, one Points draw call. space.js: Sol stays dead ahead, the point opposite Andromeda maps onto it (the crew came from Andromeda, so it is dead behind), SKY_ROLL 130° frames Alpha Centauri and the Southern Cross in the front window. `space.skyDir(raHours, decDeg)` gives a real direction for HUD markers.
- Milky Way (space.js, 2026-11-24): a faint painted band on the real galactic plane (violet washes, warm core in Sagittarius, dust rifts), so it crosses the front window by the Southern Cross. It keeps the same brightness in every view: Nejat compared exposure dimming near bright planets and chose no dimming. Away from the band, space stays black.
- Space is true black (SKY 0x000000, median sky pixel 0), nebulae at opacity .015, window glass at .003. The Moebius finish pass (style.js) must not paint a sky behind the stars.
- Cabin lights are cool (spot/fill 0xbcd2f5, front 0xcfe0ff, bounce 0x7f9bc7); all three look presets are darker. Moebius palette is blue-black / steel / pale ice. Sol stays the one warm accent.
- GradeShader adds `cool` (blue-steel shadows, .55) and `vignette` (.45); defaults contrast 1.12, midtones 1.12, saturation .85. GUI: Colour grade.
- Room light: the ceiling ring's fill is a decay-1 point light (`lights.fillK` 0.2 of the ceiling slider), so it reaches every wall. "screen glow" drives one soft point light per screen group (`findScreens` in lighting.js finds them: 3 console, status wall, fabricator, research board). Window readouts sit in one row along the top of the front window (y 2.82), above the console screens. The radar lies on the desk at r 3.7, tilted 28° toward the pilots (`mkScreen(..., onDesk)`), so it no longer blocks the window.
- Moebius bands: characters keep crisp edges (`soft` .03); the ship uses `wallSoft` .34, because hard band edges turned overlapping lights into patches on the walls.
- Screen frames are light steel (`BEZEL` in ship.js). Keep a frame's front face several mm behind its screen: rslab's front is z + depth + bevel, and equal depth z-fights (this garbled the fabricator screen). Thin light strips (wall, platform foot, desk lip) are `dynamic` with `userData.glowLine`: they write a special mask (`InkShader.glowMask`) in the normal pass, so the ink pass draws nothing on them and no outline around them. Do not use `noInk` for these: edges of the surface behind still cut the strip into dashes at some camera angles. The platform foot light is a true normal offset from the oval (scaling its axes made it dip into the bevel).
- Run the game with `python3 tools/serve.py` (127.0.0.1:8000, no browser cache). "Save as default" POSTs to `/__look`, which writes `assets/look-defaults.json`: the project-wide default for every browser. Include that file when publishing. On claude.ai it saves to the artifact database instead. "Save this look" stays in this browser; the newest save of a look wins (`at` timestamp).
- Save folder: "Save as default" also stores `_defaults[mode]` + `_defaultMode` in the browser; "Clear my default" goes back to built-in. A snapshot is [real, ink, hatching, lights, {art: 1, at, grade}]. Saves without `art` keep ink/hatching but skip their old, brighter lights.
- Frame dt is clamped to 0..0.05: a negative first-frame dt made every damp() explode (heads spinning on load).
