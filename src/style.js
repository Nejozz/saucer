// Art-direction pass (look development). Runs last, in display colours, after the ink pass.
// Four candidate styles to compare on the real scene:
//   1 mignola   spotted blacks: everything below a light threshold goes to solid ink; few flatc colours
//   2 comicbook   clean flatc colour bands, shadows become cool tints (no black), airy depth haze
//   3 verse     printed comic: halftone dots in the shadows, slightly misregistered colour plates
//   4 painted   Kuwahara brush filter and canvas grain; lines thinned out by the preset
// ?style=mignola (or K to cycle) picks one. 0 = off.
import * as THREE from 'three';

export const STYLES = ['off', 'mignola', 'comicbook', 'verse', 'painted'];

// what each style also changes in the ink pass (line weight and hatching)
export const STYLE_INK = {
  off: null,
  mignola: { thickness: 2.0, hatch: 0 },
  comicbook: null,                      // the comic book look sets its own lines (look.js)
  verse: { thickness: 2.2, hatch: 0 },
  painted: { thickness: 0.7, hatch: 0 }
};

// final colour grade: contrast / brightness / saturation (sRGB, after everything else)
export const GradeShader = {
  uniforms: { tDiffuse: { value: null }, exposure: { value: 1 }, contrast: { value: 1.12 }, brightness: { value: 0 }, midtones: { value: 1.12 }, saturation: { value: 0.85 },
    cool: { value: 0.55 }, vignette: { value: 0.45 } },   // cool: blue-steel shadows, neutral highlights; vignette: darker corners
  vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `uniform sampler2D tDiffuse; uniform float exposure, contrast, brightness, midtones, saturation, cool, vignette; varying vec2 vUv;
void main() {
  vec4 c = texture2D(tDiffuse, vUv);
  // the photo camera's exposure (1 = untouched). Above 1, highlights roll off like film instead of clipping to flat white
  vec3 x = c.rgb * exposure, knee = 0.75 + 0.25 * (1.0 - exp(-(x - 0.75) / 0.25));
  c.rgb = mix(x, mix(x, knee, step(0.75, x)), clamp(exposure - 1.0, 0.0, 1.0));
  vec3 g = (c.rgb - 0.5) * contrast + 0.5 + brightness;
  g = pow(clamp(g, 0.0, 1.0), vec3(midtones));   // >1 darkens the room, whites (screen text, stars) stay white
  float l = dot(g, vec3(0.299, 0.587, 0.114));
  g = mix(vec3(l), g, saturation);
  g *= mix(vec3(1.0), mix(vec3(0.62, 0.82, 1.12), vec3(1.0), smoothstep(0.05, 0.75, l)), cool);
  g *= 1.0 - vignette * smoothstep(0.3, 0.8, length(vUv - 0.5));
  gl_FragColor = vec4(clamp(g, 0.0, 1.0), c.a);
}`
};

export const StyleShader = {
  uniforms: {
    tDiffuse: { value: null },
    tDepth: { value: null },
    resolution: { value: new THREE.Vector2(1, 1) },
    near: { value: 0.05 }, far: { value: 1500 },
    mode: { value: 0 },
    inkColor: { value: new THREE.Color(0x120d18) },
    paper: { value: new THREE.Color(0xf2e8d2) }
  },
  vertexShader: /* glsl */`
    varying vec2 vUv;
    void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */`
    #include <packing>
    uniform sampler2D tDiffuse, tDepth;
    uniform vec2 resolution;
    uniform float near, far;
    uniform int mode;
    uniform vec3 inkColor, paper;
    varying vec2 vUv;

    float lum(vec3 c){ return dot(c, vec3(0.299, 0.587, 0.114)); }
    float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
      return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
    float depthM(vec2 uv){ float d = texture2D(tDepth, uv).x; if (d >= 1.0) return far;
      return -perspectiveDepthToViewZ(d, near, far); }
    vec3 sat(vec3 c, float s){ float l = lum(c); return mix(vec3(l), c, s); }

    // ---------- 1. Mignola: spotted blacks ----------
    vec3 mignola(vec3 c, vec2 px){
      float L = lum(c);
      // a slightly wobbly threshold so black shapes have hand-cut edges
      float th = 0.30 + (vnoise(px / 9.0) - 0.5) * 0.06;
      if (L < th) return inkColor;
      // bright, saturated light sources (Hubert, screens, lamps) stay glowing inside the blacks
      float chroma = max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b));
      vec3 hue = c / max(1e-3, max(c.r, max(c.g, c.b)));
      float band = L < 0.55 ? 0.62 : 1.0;                         // two flatc tones above the black
      vec3 flatc = mix(paper * band, hue * band * mix(paper, vec3(1.0), 0.5), clamp(0.6 + chroma * 1.2, 0.0, 1.0));
      flatc = mix(flatc, c * 1.1, step(0.85, L) * chroma * 1.2);   // keep hot lights hot
      return flatc;
    }

    // ---------- 2. Comic book finish (the bands themselves are in the materials, look.js) ----------
    // black space, cold dark haze in the cabin
    vec3 comicbook(vec3 c, vec2 uv, vec2 px){
      float dist = depthM(uv);
      if (dist >= far * 0.99) {
        return c * 1.25;                     // space stays black: only stars and the Sun
      }
      float haze = smoothstep(3.5, 10.0, dist) * 0.1;
      return mix(c, vec3(0.08, 0.12, 0.2), haze);   // cold, dark aerial haze
    }

    // ---------- 3. Verse: halftone + misregistration ----------
    vec3 verse(vec2 uv, vec2 px){
      vec2 off = vec2(1.6, -1.0) / resolution;
      vec3 c;
      c.r = texture2D(tDiffuse, uv + off).r;
      c.g = texture2D(tDiffuse, uv).g;
      c.b = texture2D(tDiffuse, uv - off).b;
      c = sat(c, 1.35);
      c = (c - 0.5) * 1.15 + 0.5;
      float L = lum(c);
      // dot screen at 45 degrees; dot size grows in the shadows
      mat2 R = mat2(0.7071, -0.7071, 0.7071, 0.7071);
      vec2 g = R * px / 7.0;
      vec2 cell = fract(g) - 0.5;
      float r = sqrt(clamp(1.0 - L * 1.35, 0.0, 1.0)) * 0.62;
      float dotv = 1.0 - smoothstep(r - 0.06, r + 0.06, length(cell));
      vec3 col = mix(c, c * 0.25 + inkColor * 0.6, dotv * smoothstep(0.75, 0.25, L));
      // magenta Ben-Day dots in the midtones
      vec2 g2 = px / 5.0; vec2 c2 = fract(g2) - 0.5;
      float md = 1.0 - smoothstep(0.16, 0.22, length(c2));
      col = mix(col, col * vec3(1.0, 0.72, 0.9), md * smoothstep(0.35, 0.6, L) * smoothstep(0.9, 0.6, L) * 0.6);
      return col;
    }

    // ---------- 4. Painted: Kuwahara (4 sectors) + canvas ----------
    vec3 painted(vec2 uv, vec2 px){
      const int R = 6;
      vec3 m[4]; vec3 s[4];
      for (int k = 0; k < 4; k++) { m[k] = vec3(0); s[k] = vec3(0); }
      for (int j = -R; j <= R; j++) for (int i = -R; i <= R; i++) {
        vec3 c = texture2D(tDiffuse, uv + vec2(i, j) / resolution).rgb;
        if (i <= 0 && j <= 0) { m[0] += c; s[0] += c * c; }
        if (i >= 0 && j <= 0) { m[1] += c; s[1] += c * c; }
        if (i <= 0 && j >= 0) { m[2] += c; s[2] += c * c; }
        if (i >= 0 && j >= 0) { m[3] += c; s[3] += c * c; }
      }
      float n = float((R + 1) * (R + 1));
      float best = 1e9; vec3 col = vec3(0);
      for (int k = 0; k < 4; k++) {
        vec3 mu = m[k] / n; vec3 v = abs(s[k] / n - mu * mu);
        float sv = v.r + v.g + v.b;
        if (sv < best) { best = sv; col = mu; }
      }
      col = sat(col, 1.15);
      // canvas weave and brush grain
      float weave = sin(px.x * 1.9) * sin(px.y * 1.9) * 0.025;
      float grain = (vnoise(px / 2.5) - 0.5) * 0.08 + (vnoise(px / 40.0) - 0.5) * 0.07;
      col *= 1.0 + weave + grain;
      return mix(col, col * vec3(1.04, 1.0, 0.92), 0.5);
    }

    void main(){
      vec2 px = vUv * resolution;
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      vec3 o = c;
      if (mode == 1) o = mignola(c, px);
      else if (mode == 2) o = comicbook(c, vUv, px);
      else if (mode == 3) o = verse(vUv, px);
      else if (mode == 4) o = painted(vUv, px);
      // print paper grain for the ink styles
      if (mode == 1 || mode == 2 || mode == 3) o *= 1.0 + (hash(floor(px)) - 0.5) * 0.05;
      gl_FragColor = vec4(o, 1.0);
    }`
};
