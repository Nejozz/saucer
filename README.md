# Saucer

A story-first 3D game about André, Botch and Hubert, one light-day from a small yellow star.

## ▶ [Play it in your browser](https://nejozz.github.io/saucer/)

**https://nejozz.github.io/saucer/** — nothing to install. Click the link, then STORY or EXPLORE.
Works best in desktop Chrome, Edge or Firefox with a mouse and keyboard.

---

## For developers
Three.js (ES modules via import map), custom ink shader.

### Run it locally
ES modules need a local web server (opening index.html directly won't work):

    cd ~/Saucer
    python3 tools/serve.py

Then open http://localhost:8000. With this server, **Save as default** in the settings panel writes `assets/look-defaults.json`, so every browser opens with that look.

### Files
- `index.html`: page and import map (Three.js 0.186 and lil-gui from jsDelivr)
- `src/main.js`: renderer, lights, ink pipeline, tuning panel, game loop
- `src/ink.js`: the ink shader (edge lines from normals and depth, hatching in shadows)
- `src/ship.js`: the saucer cabin (toon materials, console, seats, Hubert, props)
- `src/space.js`: stars, Sun, nebulae, space dust
- `src/controls.js`: first-person look and walk, camera moves
- `src/characters.js`: André and Botch (capsule limbs with two-bone IK, gaze, blinks, idle motion)
- `src/testmode.js`: URL options for testing (paused frames, switches, seeded randomness)
- `tools/shot.py`, `tools/diff.py`: capture paused frames and compare them pixel by pixel

### Controls
Drag to look · WASD / arrows to walk (Shift = faster) · C = pilot view · L = comic / real look · G = settings panel

In the settings panel, **Save → Save this look** keeps your settings for the current look in this browser.
**Copy settings** copies them as text, so they can be made the defaults in the code.

### Test mode (for checking changes)
Add options to the URL:

- `?paused&t=12`: freeze at 12 seconds. The same URL draws the same frame on every load.
- `&view=front`: start from a camera view (`back`, `pilot`, `front`, `andre`, `botch`, `console`, `fridge`, `board`).
- `&off=hatch,lines,ink,crew,space,ao,bloom,shadows`: switch parts off, to find what causes a visual problem.
- `&look=comic`: start in the comic look. `&act=andre-talk,botch-jazz,hubert-alarm`: trigger expressions.
- `&cam=x,y,z,lookX,lookY,lookZ`: put the camera anywhere (close-ups).
- `&lowres`: half resolution. `&seed=7`: different stars and dust.

Capture and compare:

    python3 tools/shot.py shots/before "view=front&t=6" "view=pilot&t=6"
    python3 tools/shot.py shots/after  "view=front&t=6" "view=pilot&t=6"
    python3 tools/diff.py "shots/before/view=front_t=6.png" "shots/after/view=front_t=6.png" --out diff.png

The checking methods are adapted from Ponlai (github.com/HuberyLL/ponlai, MIT).

---

## Credits

Saucer stands on these open-source libraries and open data. Thank you to everyone who made them.

- **[Three.js](https://threejs.org)** r186: 3D rendering. MIT License. Loaded from jsDelivr.
- **[lil-gui](https://lil-gui.georgealways.com)** 0.19: the developer settings panel. MIT License. Loaded from jsDelivr.
- **[Theatre.js](https://www.theatrejs.com)** 0.7.2 by Aria Minaei and contributors: cinematic timelines. `@theatre/core` and `@theatre/dataverse` are Apache-2.0; the `@theatre/studio` timeline editor (developer only, opened with `?studio`) is AGPL-3.0. The copies in `vendor/` come with their license texts and a link to their source code (see `vendor/README.md`).
- **[HYG Database](https://codeberg.org/astronexus/hyg)** v4.4 by David Nash: real star positions and colours. CC BY-SA 4.0; see `assets/CREDITS.md`. Also credited in the game.
- **[Ponlai](https://github.com/HuberyLL/ponlai)**: the visual testing methods. MIT License.

Made by Nejat Ozalp, built with [Claude Code](https://claude.com/claude-code).
