// Ink pass: draws comic-style ink lines and cross-hatching over the rendered scene.
//
// How it works (the technique worth knowing):
// 1. Every frame we render the ship a second time into an offscreen "G-buffer"
//    that stores each pixel's surface normal (which way it faces) and depth.
// 2. This shader compares each pixel with its neighbours. Where the depth jumps
//    (a silhouette) or the normal turns sharply (a crease), we paint ink.
// 3. Dark areas get diagonal hatching, and the darkest get cross-hatching,
//    like an inker shading a panel. Objects flagged `noHatch` (screens, lights) are skipped.
import * as THREE from 'three';

// Writes view-space normal into RGB and a "hatch me" mask into alpha.
export function makeNormalMaterial(hatch = 1) {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    blending: THREE.NoBlending,
    uniforms: { uMask: { value: hatch } },
    vertexShader: /* glsl */`
      varying vec3 vN;
      void main(){
        vec4 p = vec4(position, 1.0);
        vec3 n = normal;
        #ifdef USE_INSTANCING
          p = instanceMatrix * p;              // instanced meshes (rim lights, buttons)
          n = mat3(instanceMatrix) * n;
        #endif
        vN = normalize(normalMatrix * n);
        gl_Position = projectionMatrix * modelViewMatrix * p;
      }`,
    fragmentShader: /* glsl */`
      uniform float uMask;
      varying vec3 vN;
      void main(){
        vec3 n = normalize(vN);
        if(!gl_FrontFacing) n = -n;
        gl_FragColor = vec4(n*0.5+0.5, uMask);
      }`
  });
}

export const InkShader = {
  uniforms: {
    tDiffuse: { value: null },
    tNormal: { value: null },
    tDepth: { value: null },
    resolution: { value: new THREE.Vector2(1, 1) },
    dpr: { value: 1 },
    near: { value: 0.05 },
    far: { value: 1500 },
    thickness: { value: 1.6 },
    depthK: { value: 1.0 },
    normalK: { value: 1.0 },
    inkColor: { value: new THREE.Color(0x120d18) },
    hatch: { value: 1 },
    hatchSpacing: { value: 5.0 },
    hatchMid: { value: 0.11 },
    hatchDark: { value: 0.045 },
    grain: { value: 0.04 },
    silhouette: { value: 0 },
    dynamicWeight: { value: 0 },
    screenHatch: { value: 1 }    // 0 in the comic book look (its materials hatch themselves)
  },
  vertexShader: /* glsl */`
    varying vec2 vUv;
    void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse, tNormal, tDepth;
    uniform vec2 resolution;
    uniform float dpr, near, far, thickness, depthK, normalK, hatch, hatchSpacing, hatchMid, hatchDark, grain, silhouette, dynamicWeight, screenHatch;
    uniform vec3 inkColor;
    varying vec2 vUv;

    float linDepth(vec2 uv){
      float z = texture2D(tDepth, uv).x * 2.0 - 1.0;
      return 2.0 * near * far / (far + near - z * (far - near));
    }
    vec3 nrm(vec2 uv){ return texture2D(tNormal, uv).xyz * 2.0 - 1.0; }
    float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
    // light strips carry this exact mask: no ink lands on them, and they draw no outline around themselves
    bool isGlow(vec2 uv){ return abs(texture2D(tNormal, uv).a - 134.0 / 255.0) < 0.002; }

    void main(){
      vec4 col = texture2D(tDiffuse, vUv);
      if (isGlow(vUv)) { gl_FragColor = vec4(col.rgb, 1.0); return; }
      // Line weight: a brush, not a pen. With dynamicWeight on, lines are heavier up close and lighter
      // far away, characters get a bolder line than the set, and the width swells and thins along
      // each stroke (a slow noise over the screen).
      float d0 = linDepth(vUv);
      float wgt = 1.0;
      if (dynamicWeight > 0.0) {
        float nearK = mix(1.7, 0.55, smoothstep(1.2, 7.0, d0));
        vec2 g = gl_FragCoord.xy;
        float swell = 0.85 + 0.3 * sin(g.x * 0.021 + g.y * 0.017) + 0.18 * sin(g.x * 0.0065 - g.y * 0.013);
        float crew = step(0.99, texture2D(tNormal, vUv).a);   // characters carry hatch mask 1
        wgt = mix(1.0, nearK * swell * mix(1.0, 1.35, crew), dynamicWeight);
      }
      vec2 px = thickness * wgt * dpr / resolution;

      float d = linDepth(vUv);
      vec3 n = nrm(vUv);
      float mask = texture2D(tNormal, vUv).a;

      // Compare with 8 neighbours (Sobel-ish cross + diagonals)
      float dEdge = 0.0, nEdge = 0.0;
      for(int i=0;i<8;i++){
        float a = float(i) * 0.785398;
        vec2 o = vec2(cos(a), sin(a)) * px;
        if (isGlow(vUv + o)) continue;
        float di = linDepth(vUv + o);
        dEdge = max(dEdge, abs(di - d) / min(d, di));
        nEdge = max(nEdge, length(nrm(vUv + o) - n));
      }
      float edge = max(
        smoothstep(0.06, 0.14, dEdge * depthK),
        smoothstep(0.35, 0.6, nEdge * normalK)
      );
      // line weight: big depth jumps (silhouettes against what's behind) get a second, wider ring,
      // so outlines are bold and interior creases stay fine, like a brush-inked page
      if (silhouette > 0.0) {
        float dBig = 0.0;
        for (int i = 0; i < 8; i++) {
          float a = float(i) * 0.785398 + 0.39;
          vec2 q = vUv + vec2(cos(a), sin(a)) * px * 2.2;
          if (isGlow(q)) continue;
          float di = linDepth(q);
          dBig = max(dBig, (di - d) / min(d, di));          // only the near side of the edge darkens
        }
        edge = max(edge, smoothstep(0.25, 0.6, dBig * depthK) * silhouette);
      }

      // Hatching in shadowed areas (screen-space, like pen strokes on a page)
      vec2 f = gl_FragCoord.xy / dpr;
      float s = hatchSpacing;
      float lum = dot(col.rgb, vec3(0.2126, 0.7152, 0.0722));
      float jitter = hash(floor(f / 3.0)) * 0.6;
      float line1 = 1.0 - smoothstep(0.6, 1.4 + jitter, mod(f.x + f.y, s));
      float line2 = 1.0 - smoothstep(0.6, 1.4 + jitter, mod(f.x - f.y + 2.0, s));
      // mask = how much this surface gets hatched (0 = none, 1 = full).
      // Lower mask: only darker areas get hatched, and the lines are lighter.
      float hm = max(hatchMid * mask, 1e-4), hd = max(hatchDark * mask, 1e-4);
      float h = line1 * (1.0 - smoothstep(hm * 0.55, hm, lum));
      h = max(h, line2 * (1.0 - smoothstep(hd * 0.5, hd, lum)));
      h *= hatch * screenHatch * step(0.001, mask) * mix(0.5, 1.0, mask) * 0.8;

      vec3 outc = col.rgb * (1.0 - grain + grain * hash(f));
      outc = mix(outc, inkColor, clamp(max(edge, h), 0.0, 1.0));
      gl_FragColor = vec4(outc, 1.0);
    }`
};
InkShader.glowMask = 134 / 255;     // normal-pass mask for userData.glowLine meshes (see isGlow)
