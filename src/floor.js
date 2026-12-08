// Epoxy floor: a design is painted on two canvases in metres (colour + finish mask),
// fine detail (flakes, quartz, metallic swirl) is generated in the shader in world space,
// gloss comes from a planar reflection plus the room environment.
import * as T from 'three';

export const PAL = { white: '#f2f1ec', navy: '#2b3c53', grey: '#c9ccd0', dark: '#1c1e21', red: '#b3262f', yellow: '#e2b326', black: '#151617' };

export class Painter {
  constructor(rect, ppm) {
    this.rect = rect; this.ppm = ppm;
    const w = Math.round((rect.x1 - rect.x0) * ppm), h = Math.round((rect.z1 - rect.z0) * ppm);
    this.color = document.createElement('canvas'); this.mask = document.createElement('canvas');
    for (const c of [this.color, this.mask]) { c.width = w; c.height = h; }
    this.g = this.color.getContext('2d'); this.m = this.mask.getContext('2d');
    for (const c of [this.g, this.m]) c.setTransform(ppm, 0, 0, ppm, -rect.x0 * ppm, -rect.z0 * ppm);
  }
  begin(d) {
    this.d = d;
    this.gloss = d.gloss ?? 0.9;
    for (const c of [this.g, this.m]) { c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, this.color.width, this.color.height); c.restore(); }
    this.fill('base');
  }
  col(kind) { return this.d.c?.[kind] || (kind === 'base' ? this.d.base : kind === 'base2' ? (this.d.base2 || this.d.base) : PAL[kind] || kind); }
  msk(kind) {
    const isBase = kind === 'base' || kind === 'base2';
    const fl = isBase && this.d.flake && (!this.d.flakeOn || this.d.flakeOn === kind) ? 1 : 0;
    const mt = isBase && this.d.metal && !(kind === 'base2' && this.d.metal2 === false) ? 1 : 0;
    const gl = kind === 'base2' && this.d.gloss2 != null ? this.d.gloss2 : this.gloss;
    return `rgb(${Math.round(fl * 255)},${Math.round(gl * 255)},${Math.round(mt * 255)})`;
  }
  _both(kind, fn) { this.g.fillStyle = this.g.strokeStyle = this.col(kind); this.m.fillStyle = this.m.strokeStyle = this.msk(kind); fn(this.g); fn(this.m); }
  fill(kind) { const r = this.rect; this.rectF(r.x0, r.z0, r.x1, r.z1, kind); }
  rectF(x0, z0, x1, z1, kind) { this._both(kind, (c) => c.fillRect(x0, z0, x1 - x0, z1 - z0)); }
  frame(x0, z0, x1, z1, w, kind) { this._both(kind, (c) => { c.lineWidth = w; c.lineJoin = 'miter'; c.strokeRect(x0 + w / 2, z0 + w / 2, x1 - x0 - w, z1 - z0 - w); }); }
  line(pts, w, kind, dash, cap = 'butt') {
    this._both(kind, (c) => { c.save(); c.lineWidth = w; c.lineCap = cap; c.lineJoin = 'miter'; if (dash) c.setLineDash(dash); c.beginPath(); pts.forEach(([x, z], i) => (i ? c.lineTo(x, z) : c.moveTo(x, z))); c.stroke(); c.restore(); });
  }
  poly(pts, kind) { this._both(kind, (c) => { c.beginPath(); pts.forEach(([x, z], i) => (i ? c.lineTo(x, z) : c.moveTo(x, z))); c.closePath(); c.fill(); }); }
  circle(x, z, r, kind, ring) {
    this._both(kind, (c) => { c.beginPath(); c.arc(x, z, ring ? r - ring / 2 : r, 0, Math.PI * 2); if (ring) { c.lineWidth = ring; c.stroke(); } else c.fill(); });
  }
  text(str, x, z, size, kind, rot = 0, weight = 800) {
    this._both(kind, (c) => { c.save(); c.translate(x, z); c.rotate(rot); c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `${weight} ${size}px "Arial Black", "Helvetica Neue", Arial, sans-serif`; c.fillText(str, 0, 0); c.restore(); });
  }
  clip(fn, draw) { for (const c of [this.g, this.m]) { c.save(); c.beginPath(); fn(c); c.clip(); } draw(); for (const c of [this.g, this.m]) c.restore(); }
  image(img, x, z, size, rot = 0) {
    // emblem: drawn on the colour canvas, mask gets plain gloss without flakes
    const w = size, h = size * (img.height / img.width || 1);
    this.g.save(); this.g.translate(x, z); this.g.rotate(rot); this.g.drawImage(img, -w / 2, -h / 2, w, h); this.g.restore();
    this.m.save(); this.m.translate(x, z); this.m.rotate(rot);
    // silhouette of the emblem into the mask
    const tmp = document.createElement('canvas'); tmp.width = 512; tmp.height = Math.round(512 * h / w);
    const t = tmp.getContext('2d'); t.drawImage(img, 0, 0, tmp.width, tmp.height); t.globalCompositeOperation = 'source-in'; t.fillStyle = `rgb(0,${Math.round(this.gloss * 255)},0)`; t.fillRect(0, 0, tmp.width, tmp.height);
    this.m.drawImage(tmp, -w / 2, -h / 2, w, h); this.m.restore();
  }
}

const GLSL_NOISE = `
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec2 h22(vec2 p){ float n = h21(p); return vec2(n, h21(p + n + 17.17)); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1,0)), u.x), mix(h21(i + vec2(0,1)), h21(i + vec2(1,1)), u.x), u.y); }
float fbm(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++){ s += a * vn(p); p = p * 2.03 + 11.7; a *= 0.5; } return s; }
`;

// Static noise used on every floor pixel, computed once into a tiling texture instead of per frame.
// R: 5-octave value-noise fbm, 10 cells per tile (sampled at world * 0.13, tile about 7.7 m).
// G: single-octave value noise, 9 cells per 1 m tile (roughness jitter).
let noiseTex = null;
function floorNoise() {
  if (noiseTex) return noiseTex;
  const S = 512, data = new Uint8Array(S * S * 4);
  const lat = (n, seed) => { const a = new Float32Array(n * n); let x = seed; for (let i = 0; i < a.length; i++) { x = (x * 1664525 + 1013904223) >>> 0; a[i] = x / 4294967296; } return a; };
  const vn = (g, n, u, v) => { const x = u * n, y = v * n, i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j;
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy), i0 = i % n, j0 = j % n, i1 = (i0 + 1) % n, j1 = (j0 + 1) % n;
    const a = g[j0 * n + i0], b = g[j0 * n + i1], c = g[j1 * n + i0], d = g[j1 * n + i1];
    return (a + (b - a) * sx) + ((c + (d - c) * sx) - (a + (b - a) * sx)) * sy; };
  const oct = [10, 20, 40, 80, 160].map((n, k) => ({ n, g: lat(n, 7 + k * 101), w: 0.5 / 2 ** k })), g9 = lat(9, 991);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const u = x / S, v = y / S; let f = 0; for (const o of oct) f += o.w * vn(o.g, o.n, u, v);
    const i = (y * S + x) * 4; data[i] = Math.round(f * 255); data[i + 1] = Math.round(vn(g9, 9, u, v) * 255); data[i + 3] = 255;
  }
  noiseTex = new T.DataTexture(data, S, S); noiseTex.wrapS = noiseTex.wrapT = T.RepeatWrapping;
  noiseTex.magFilter = T.LinearFilter; noiseTex.minFilter = T.LinearMipmapLinearFilter; noiseTex.generateMipmaps = true; noiseTex.needsUpdate = true;
  return noiseTex;
}

export function makeFloorMaterial(painter, tube, opts) {
  const colorTex = new T.CanvasTexture(painter.color); colorTex.colorSpace = T.SRGBColorSpace;
  const maskTex = new T.CanvasTexture(painter.mask); maskTex.colorSpace = T.NoColorSpace;
  for (const t of [colorTex, maskTex]) { t.anisotropy = opts.aniso; t.minFilter = T.LinearMipmapLinearFilter; }
  const U = {
    tMask: { value: maskTex }, tReflect: { value: null }, uTexMat: { value: new T.Matrix4() }, uReflInv: { value: new T.Matrix4() },
    uReflK: { value: 1 }, uHasRefl: { value: 0 },
    uFl0: { value: new T.Color() }, uFl1: { value: new T.Color() }, uFl2: { value: new T.Color() }, uFl3: { value: new T.Color() },
    uFlSize: { value: 0.006 }, uFlDens: { value: 0.4 }, uFlMix: { value: 1 },
    uMetC: { value: new T.Color() }, uMetScale: { value: 0.6 }, uMetAmt: { value: 0.0 },
    uMicro: { value: 0.03 }, tNoise: { value: floorNoise() },
  };
  const mat = new T.MeshStandardMaterial({ map: colorTex, roughness: 1, metalness: 0, vertexColors: true, envMapIntensity: 0.55 });
  const extra = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform mat4 uTexMat, uReflInv; varying vec4 vRefl; varying vec2 vW;')
      .replace('#include <project_vertex>', '#include <project_vertex>\n{ vec4 fw = modelMatrix * vec4(transformed, 1.0); vW = fw.xz; vRefl = uTexMat * uReflInv * fw; }');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
uniform sampler2D tMask, tReflect, tNoise; uniform float uReflK, uHasRefl, uFlSize, uFlDens, uFlMix, uMetScale, uMetAmt, uMicro;
uniform vec3 uFl0, uFl1, uFl2, uFl3, uMetC; varying vec4 vRefl; varying vec2 vW;
vec4 fmask; float metalM;
${GLSL_NOISE}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
fmask = texture2D(tMask, vMapUv);
// metallic swirl
metalM = 0.0;
if (fmask.b > 0.01 && uMetAmt > 0.0) {
  vec2 q = vW / uMetScale;
  vec2 w = vec2(fbm(q + vec2(1.7, 9.2)), fbm(q + vec2(8.3, 2.8)));
  float m = fbm(q + 3.2 * w);
  float vein = smoothstep(0.42, 0.62, m) - 0.6 * smoothstep(0.62, 0.8, m);
  metalM = clamp(vein, 0.0, 1.0) * fmask.b * uMetAmt;
  diffuseColor.rgb = mix(diffuseColor.rgb, uMetC, metalM);
  diffuseColor.rgb *= 0.86 + 0.28 * fbm(q * 4.0);
}
// flakes (chips): one flake per cell, rotated squares
if (fmask.r > 0.01) {
  vec2 p = vW / uFlSize; vec2 c = floor(p); vec2 f = fract(p);
  float best = 0.0; vec3 fc = vec3(0.0);
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 o = vec2(float(i), float(j)); vec2 hh = h22(c + o);
    if (hh.x > uFlDens) continue;
    vec2 d = f - (o + hh);
    float a = hh.y * 6.2831; d = mat2(cos(a), -sin(a), sin(a), cos(a)) * d;
    float r = 0.34 + 0.32 * fract(hh.y * 7.13);
    float s = max(abs(d.x) * (1.0 + fract(hh.x * 13.1) * 0.8), abs(d.y));
    float inside = 1.0 - smoothstep(r - 0.06, r + 0.06, s);
    if (inside > best) { best = inside; float k = fract(hh.x * 31.7 + hh.y * 3.1);
      fc = k < 0.25 ? uFl0 : k < 0.5 ? uFl1 : k < 0.75 ? uFl2 : uFl3; fc *= 0.85 + 0.3 * fract(hh.y * 91.3); }
  }
  diffuseColor.rgb = mix(diffuseColor.rgb, fc, best * fmask.r * uFlMix);
}
// micro variation so big plain areas are not CG-flat
diffuseColor.rgb *= 1.0 + (texture2D(tNoise, vW * 0.13).r - 0.5) * uMicro * 2.0;`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
roughnessFactor = mix(0.78, 0.07, fmask.g) + (texture2D(tNoise, vW).g - 0.5) * 0.05 - metalM * 0.03;`)
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = metalM * 0.55;')
      .replace('#include <opaque_fragment>', `
if (uHasRefl > 0.5) {
  vec2 ruv = vRefl.xy / vRefl.w + normal.xz * 0.0;
  float lod = clamp(roughnessFactor * 9.0, 0.0, 6.0);
  vec3 rc = textureLod(tReflect, ruv, lod).rgb * 0.4;
  vec2 o = vec2(0.0015, 0.0025) * (1.0 + lod * 1.5);
  rc += textureLod(tReflect, ruv + vec2(o.x, 0.0), lod).rgb * 0.15;
  rc += textureLod(tReflect, ruv - vec2(o.x, 0.0), lod).rgb * 0.15;
  rc += textureLod(tReflect, ruv + vec2(0.0, o.y), lod).rgb * 0.15;
  rc += textureLod(tReflect, ruv - vec2(0.0, o.y), lod).rgb * 0.15;
  float ndv = clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
  float fres = 0.04 + 0.96 * pow(1.0 - ndv, 5.0);
  float k = clamp(fres * uReflK * fmask.g * fmask.g, 0.0, 0.85);
  outgoingLight = outgoingLight * (1.0 - k * 0.35) + rc * k;
}
#include <opaque_fragment>`);
  };
  extra.key = 'floor';
  tube.patch(mat, extra);
  return { mat, U, colorTex, maskTex };
}

export function applyDesign(floor, painter, d, layout, emblem) {
  painter.begin(d);
  d.draw?.(painter, layout, d);
  if (emblem && layout.emblemSpots && d.emblem !== false) for (const s of layout.emblemSpots) painter.image(emblem, s.x, s.z, s.size, s.rot);
  floor.colorTex.needsUpdate = true; floor.maskTex.needsUpdate = true;
  const U = floor.U, fl = d.flake;
  if (fl) {
    [U.uFl0, U.uFl1, U.uFl2, U.uFl3].forEach((u, i) => u.value.set(fl.colors[i % fl.colors.length]).convertSRGBToLinear());
    U.uFlSize.value = fl.size ?? 0.007; U.uFlDens.value = fl.density ?? 0.45; U.uFlMix.value = fl.mix ?? 1;
  }
  if (d.metal) { U.uMetC.value.set(d.metal.c).convertSRGBToLinear(); U.uMetScale.value = d.metal.scale ?? 0.7; U.uMetAmt.value = d.metal.amount ?? 1; } else U.uMetAmt.value = 0;
  U.uMicro.value = d.micro ?? 0.035;
}
