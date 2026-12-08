import * as T from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { buildParking as build } from './parking.js';
import { Painter, makeFloorMaterial, applyDesign } from './floor.js';
import { PARK as DESIGNS } from './designs.js';

const $ = (id) => document.getElementById(id);
const Q = new URLSearchParams(location.search);
const mobile = Q.has('mobile') || matchMedia('(pointer: coarse)').matches || Math.min(innerWidth, innerHeight) < 600;
const EYE = 1.6;
const KEY = 'park', EMB = false;

// ---------- renderer ----------
const renderer = new T.WebGLRenderer({ antialias: mobile, powerPreference: 'high-performance', stencil: false });
let dpr = Math.min(devicePixelRatio, mobile ? 1.5 : 2);
renderer.setPixelRatio(dpr);
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = T.SRGBColorSpace;
renderer.toneMapping = T.NeutralToneMapping;
renderer.toneMappingExposure = 1.0;
$('scene').appendChild(renderer.domElement);
renderer.domElement.addEventListener('webglcontextlost', (e) => { e.preventDefault(); $('load-text').textContent = 'Телефон сбросил 3D. Обновите страницу.'; $('loading').classList.remove('done'); });

const scene = new T.Scene();
scene.background = new T.Color(0x0e0f11);
const camera = new T.PerspectiveCamera(mobile ? 70 : 62, innerWidth / innerHeight, 0.05, 120);
camera.rotation.order = 'YXZ';
scene.add(new T.HemisphereLight(0xf4f6f8, 0x5a5550, 0.12));

const aniso = Math.min(mobile ? 4 : 8, renderer.capabilities.getMaxAnisotropy());
let dirtyFlag = true; const dirty = () => { dirtyFlag = true; };
const ctx = { mobile, aniso, dirty };

// ---------- planar reflection (shared) ----------
const reflector = new Reflector(new T.PlaneGeometry(1, 1), {
  textureWidth: Math.round(innerWidth * (mobile ? 0.75 : 0.7)), textureHeight: Math.round(innerHeight * (mobile ? 0.75 : 0.7)), clipBias: 0.003, multisample: 0,
});
reflector.rotation.x = -Math.PI / 2; reflector.material.colorWrite = false; reflector.material.depthWrite = false;
reflector.renderOrder = -1000; reflector.frustumCulled = false;
const reflRT = reflector.getRenderTarget();
reflRT.texture.generateMipmaps = true; reflRT.texture.minFilter = T.LinearMipmapLinearFilter;
scene.add(reflector);
// the floor samples this texture, so it must not be drawn into it (feedback loop on phones)
const reflDraw = reflector.onBeforeRender;
reflector.onBeforeRender = function (...a) {
  const f = room?.floor; const was = f?.visible; if (f) f.visible = false;
  reflDraw.apply(this, a);
  if (f) f.visible = was;
};

// ---------- post (desktop only) ----------
let composer = null, bloom = null;
if (!mobile) {
  composer = new EffectComposer(renderer, new T.WebGLRenderTarget(innerWidth, innerHeight, { type: T.HalfFloatType, samples: 4 }));
  composer.addPass(new RenderPass(scene, camera));
  bloom = new UnrealBloomPass(new T.Vector2(innerWidth / 2, innerHeight / 2), 0.16, 0.12, 1.2);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  composer.setPixelRatio(dpr);
}

// ---------- environment from the room itself ----------
const pmrem = new T.PMREMGenerator(renderer);
const cubeRT = new T.WebGLCubeRenderTarget(mobile ? 128 : 256, { type: T.HalfFloatType });
const cubeCam = new T.CubeCamera(0.05, 80, cubeRT);
let envRT = null;
function captureEnv(room) {
  reflector.visible = false; room.floorMat.U.uHasRefl.value = 0;
  cubeCam.position.copy(room.center); cubeCam.update(renderer, scene);
  const next = pmrem.fromCubemap(cubeRT.texture);
  scene.environment = next.texture; if (envRT) envRT.dispose(); envRT = next;
  reflector.visible = true; room.floorMat.U.uHasRefl.value = 1;
}

// ---------- rooms ----------
const rooms = {};
const emblems = [];
function getRoom(key) {
  if (rooms[key]) return rooms[key];
  const built = build(ctx);
  const L = built.layout, big = mobile ? 2048 : 4096;
  const ppm = Math.floor(big / Math.max(L.rect.x1 - L.rect.x0, (L.rect.z1 - L.rect.z0) * 1.4));
  const painter = new Painter(L.rect, ppm);
  const floorMat = makeFloorMaterial(painter, built.tube, { aniso });
  built.floor.material = floorMat.mat;
  floorMat.U.tReflect.value = reflRT.texture;
  floorMat.U.uTexMat.value = reflector.material.uniforms.textureMatrix.value;
  built.tube.bake(built.group);
  const room = { key, ...built, painter, floorMat, designs: DESIGNS, design: 0, emblem: EMB ? 1 : 0, pos: null };
  scene.add(built.group); built.group.visible = false;
  rooms[key] = room;
  return room;
}

let room = null;
function placeReflector(r) {
  const b = r.bounds;
  reflector.position.set((b.x0 + b.x1) / 2, 0, (b.z0 + b.z1) / 2); reflector.scale.set(b.x1 - b.x0, b.z1 - b.z0, 1); reflector.updateMatrixWorld(true);
  r.floorMat.U.uReflInv.value.copy(reflector.matrixWorld).invert();
}

function setDesign(i, recapture = true) {
  const r = room; r.design = (i + r.designs.length) % r.designs.length;
  const d = r.designs[r.design];
  const em = EMB && r.emblem > 0 ? emblems[r.emblem - 1] : null;
  applyDesign(r.floorMat, r.painter, d, r.layout, em && em.complete ? em : null);
  $('design-title').textContent = d.name;
  $('count').textContent = `${r.design + 1} / ${r.designs.length}`;
  document.querySelectorAll('#chips button').forEach((b, k) => b.setAttribute('aria-pressed', String(k === r.design)));
  $('chips').children[r.design]?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
  if (recapture) requestAnimationFrame(() => { captureEnv(r); dirty(); });
  dirty();
}

function thumbs(r) {
  const box = $('chips'); box.innerHTML = '';
  const L = r.layout, tp = new Painter(L.rect, Math.max(6, Math.round(90 / (L.rect.x1 - L.rect.x0))));
  r.designs.forEach((d, k) => {
    tp.begin(d); d.draw?.(tp, L, d);
    const b = document.createElement('button'); b.className = 'chip'; b.title = d.name; b.setAttribute('aria-label', d.name);
    const img = new Image(); img.src = tp.color.toDataURL(); img.alt = '';
    const n = document.createElement('span'); n.textContent = k + 1;
    b.append(img, n); b.onclick = () => setDesign(k); box.appendChild(b);
  });
}

function emblemRow(r) {
  const row = $('emblems'); row.hidden = !EMB; if (row.hidden) return;
  if (!row.dataset.ready) {
    row.dataset.ready = '1';
    const mk = (k, src, label) => { const b = document.createElement('button'); b.className = 'em'; b.title = label; b.setAttribute('aria-label', label);
      if (src) { const i = new Image(); i.src = src; i.alt = ''; b.appendChild(i); } else b.textContent = 'Без';
      b.onclick = () => { room.emblem = k; markEmblem(); setDesign(room.design); }; row.querySelector('.list').appendChild(b); };
    mk(0, null, 'Без эмблемы');
    emblems.forEach((img, k) => mk(k + 1, img.src, `Эмблема ${k + 1}`));
  }
  markEmblem();
}
function markEmblem() { document.querySelectorAll('#emblems .em').forEach((b, k) => b.setAttribute('aria-pressed', String(k === room.emblem))); }

function fillStops(r) {
  const list = $('places'); list.innerHTML = '';
  r.stops.forEach((s, i) => { const b = document.createElement('button'); b.role = 'menuitem'; b.textContent = s.name; b.onclick = () => { closeMenu(); goStop(i); }; list.appendChild(b); });
}

async function switchRoom(key) {
  if (room?.key === key) return;
  $('loading').classList.remove('done'); $('load-text').textContent = 'Готовим стоянку…';
  await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 30)));
  if (room) { room.pos = { p: camera.position.clone(), yaw, pitch, top: topView }; room.group.visible = false; }
  room = getRoom(key); room.group.visible = true;
  placeReflector(room); thumbs(room); emblemRow(room); fillStops(room);
  setDesign(room.design, false);
  if (room.pos) { camera.position.copy(room.pos.p); yaw = room.pos.yaw; pitch = room.pos.pitch; setTop(room.pos.top, true); }
  else { setTop(false, true); goStop(0, true); }
  await new Promise((r) => setTimeout(r, 60));
  captureEnv(room); captureEnv(room);
  $('loading').classList.add('done'); dirty();
}

// ---------- camera control ----------
let yaw = 0, pitch = -6, topView = false, orbit = { yaw: 30, pitch: 58, dist: 14 };
let tween = null; const keys = new Set();
function dirVec() { const y = T.MathUtils.degToRad(yaw); return new T.Vector3(Math.sin(y), 0, Math.cos(y)); }
function applyCam() {
  if (topView) {
    const t = room.top.target, py = T.MathUtils.degToRad(orbit.pitch), ry = T.MathUtils.degToRad(orbit.yaw);
    camera.position.set(t.x + Math.cos(py) * Math.sin(ry) * orbit.dist, Math.sin(py) * orbit.dist, t.z + Math.cos(py) * Math.cos(ry) * orbit.dist);
    camera.lookAt(t);
  } else camera.rotation.set(T.MathUtils.degToRad(pitch), T.MathUtils.degToRad(yaw) + Math.PI, 0);
}
function setTop(on, instant) {
  topView = on;
  for (const o of room.hideTop) o.visible = !on;
  if (on) { orbit.dist = room.top.dist; orbit.pitch = 62; orbit.yaw = 180; }
  else if (!instant) goStop(0);
  applyCam(); dirty();
}
function goStop(i, instant) {
  const s = room.stops[i]; if (!s) return;
  const to = new T.Vector3(s.p[0], EYE, s.p[1]);
  if (topView) setTop(false, true);
  if (instant) { camera.position.copy(to); yaw = s.yaw; pitch = s.pitch; applyCam(); dirty(); return; }
  tween = { from: camera.position.clone(), to, y0: yaw, y1: yaw + (((s.yaw - yaw) % 360) + 540) % 360 - 180, p0: pitch, p1: s.pitch, t: 0, dur: Math.min(2.2, 0.6 + camera.position.distanceTo(to) / 5) };
}
function walkTo(x, z) {
  if (!room.walk(x, z)) return;
  const to = new T.Vector3(x, EYE, z);
  tween = { from: camera.position.clone(), to, y0: yaw, y1: yaw, p0: pitch, p1: pitch, t: 0, dur: Math.min(1.8, 0.35 + camera.position.distanceTo(to) / 4.5) };
}

const el = renderer.domElement;
let drag = null; const ptrs = new Map();
el.addEventListener('pointerdown', (e) => { el.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY }); drag = { x: e.clientX, y: e.clientY, moved: 0, pinch: ptrs.size === 2 ? pinchDist() : 0 }; hideHint(); });
el.addEventListener('pointermove', (e) => {
  if (!ptrs.has(e.pointerId)) { hover(e); return; }
  const prev = ptrs.get(e.pointerId); ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (ptrs.size === 2) { const d = pinchDist(); if (drag.pinch) { const k = d / drag.pinch; if (topView) orbit.dist = T.MathUtils.clamp(orbit.dist / k, 4, 40); else camera.fov = T.MathUtils.clamp(camera.fov / k, 35, 80), camera.updateProjectionMatrix(); } drag.pinch = d; drag.moved = 99; applyCam(); dirty(); return; }
  const dx = e.clientX - prev.x, dy = e.clientY - prev.y; drag.moved += Math.abs(dx) + Math.abs(dy);
  const k = mobile ? 0.28 : 0.18;
  if (topView) { orbit.yaw -= dx * 0.3; orbit.pitch = T.MathUtils.clamp(orbit.pitch + dy * 0.25, 20, 89); }
  else { yaw += dx * k; pitch = T.MathUtils.clamp(pitch + dy * k, -80, 60); tween = null; }
  applyCam(); dirty();
});
const up = (e) => {
  if (!ptrs.has(e.pointerId)) return; ptrs.delete(e.pointerId);
  if (drag && drag.moved < 6 && !topView && ptrs.size === 0) { const h = floorHit(e); if (h) walkTo(h.x, h.z); }
  if (ptrs.size === 0) drag = null;
};
el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
function pinchDist() { const [a, b] = [...ptrs.values()]; return Math.hypot(a.x - b.x, a.y - b.y); }
el.addEventListener('wheel', (e) => {
  e.preventDefault();
  if (topView) orbit.dist = T.MathUtils.clamp(orbit.dist * (1 + Math.sign(e.deltaY) * 0.08), 4, 40);
  else { const d = dirVec().multiplyScalar(-Math.sign(e.deltaY) * 0.5); const nx = camera.position.x + d.x, nz = camera.position.z + d.z; if (room.walk(nx, nz)) camera.position.set(nx, EYE, nz); }
  applyCam(); dirty();
}, { passive: false });

const ray = new T.Raycaster(), ndc = new T.Vector2(), floorPlane = new T.Plane(new T.Vector3(0, 1, 0), 0), hitP = new T.Vector3();
function floorHit(e) {
  ndc.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera);
  return ray.ray.intersectPlane(floorPlane, hitP) && hitP.distanceTo(camera.position) < 40 ? hitP.clone() : null;
}
const ringM = new T.Mesh(new T.RingGeometry(0.2, 0.26, 40), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false }));
ringM.rotation.x = -Math.PI / 2; ringM.visible = false; ringM.renderOrder = 10; scene.add(ringM);
function hover(e) {
  if (mobile || topView) return; const h = floorHit(e);
  const ok = h && room.walk(h.x, h.z); ringM.visible = !!ok; if (ok) ringM.position.set(h.x, 0.01, h.z); dirty();
}
addEventListener('keydown', (e) => { keys.add(e.code); hideHint(); });
addEventListener('keyup', (e) => keys.delete(e.code));

function hideHint() { $('hint').hidden = true; }

// ---------- loop ----------
const clock = new T.Clock(); let frames = 0, acc = 0, slow = 0;
function frame() {
  requestAnimationFrame(frame);
  const dt = Math.min(clock.getDelta(), 0.1);
  if (!room) return;
  let moving = false;
  if (tween) {
    tween.t += dt / tween.dur; const k = tween.t >= 1 ? 1 : 1 - Math.pow(1 - tween.t, 3);
    camera.position.lerpVectors(tween.from, tween.to, k); yaw = tween.y0 + (tween.y1 - tween.y0) * k; pitch = tween.p0 + (tween.p1 - tween.p0) * k;
    if (tween.t >= 1) tween = null; moving = true; applyCam();
  }
  if (!topView) {
    let f = 0, s = 0, t = 0;
    if (keys.has('KeyW') || keys.has('ArrowUp')) f += 1; if (keys.has('KeyS') || keys.has('ArrowDown')) f -= 1;
    if (keys.has('KeyA')) s -= 1; if (keys.has('KeyD')) s += 1;
    if (keys.has('ArrowLeft')) t += 1; if (keys.has('ArrowRight')) t -= 1;
    if (t) { yaw += t * 90 * dt; moving = true; }
    if (f || s) {
      const d = dirVec(), r = new T.Vector3(-d.z, 0, d.x), sp = 2.2 * dt;
      const nx = camera.position.x + (d.x * f + r.x * s) * sp, nz = camera.position.z + (d.z * f + r.z * s) * sp;
      if (room.walk(nx, nz)) camera.position.set(nx, EYE, nz); else if (room.walk(nx, camera.position.z)) camera.position.x = nx; else if (room.walk(camera.position.x, nz)) camera.position.z = nz;
      tween = null; moving = true;
    }
    if (moving) applyCam();
  }
  if (!moving && !dirtyFlag) return;
  dirtyFlag = false;
  if (composer) composer.render(); else renderer.render(scene, camera);
  // adaptive resolution on phones
  if (mobile && (moving || drag)) { acc += dt; frames++; if (frames >= 30) { const ft = acc / frames; if (ft > 0.028 && dpr > 1.05) { dpr -= 0.15; renderer.setPixelRatio(dpr); slow++; } else if (ft < 0.017 && dpr < Math.min(devicePixelRatio, 1.5) && slow < 3) { dpr += 0.1; renderer.setPixelRatio(dpr); } frames = 0; acc = 0; } }
}

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight); composer?.setSize(innerWidth, innerHeight);
  reflRT.setSize(Math.round(innerWidth * (mobile ? 0.75 : 0.7)), Math.round(innerHeight * (mobile ? 0.75 : 0.7)));
  dirty();
});

// ---------- UI ----------
$('prev').onclick = () => setDesign(room.design - 1);
$('next').onclick = () => setDesign(room.design + 1);
const pbtn = $('places-btn');
function closeMenu() { $('places').hidden = true; pbtn.setAttribute('aria-expanded', 'false'); }
pbtn.onclick = (e) => { e.stopPropagation(); const open = $('places').hidden; $('places').hidden = !open; pbtn.setAttribute('aria-expanded', String(open)); hideHint(); };
addEventListener('pointerdown', (e) => { if (!$('places-wrap').contains(e.target)) closeMenu(); });
addEventListener('keydown', (e) => { if (e.code === 'Escape') closeMenu(); });
$('toggle-panel').onclick = () => document.body.classList.toggle('panel-min');
addEventListener('keydown', (e) => { if (e.code === 'BracketRight' || e.code === 'KeyE') setDesign(room.design + 1); if (e.code === 'BracketLeft' || e.code === 'KeyQ') setDesign(room.design - 1); });
if (mobile) document.body.classList.add('touch');

// emblems from Codex
if (EMB) fetch('emblems/list.json?v=2').then((r) => r.json()).then((list) => {
  list.forEach((e) => { const i = new Image(); i.src = 'emblems/' + e.file; i.onload = () => { if (room && emblems.indexOf(i) === room.emblem - 1) setDesign(room.design); }; emblems.push(i); });
  if (room) { $('emblems').dataset.ready = ''; $('emblems').querySelector('.list').innerHTML = ''; emblemRow(room); }
}).catch(() => {});

$('load-progress').value = 60;
switchRoom(KEY).then(() => {
  if (!sessionStorage.getItem('hint')) { $('hint').hidden = false; sessionStorage.setItem('hint', '1'); setTimeout(hideHint, 9000); }
});
frame();
const bench = (n = 20) => { const gl = renderer.getContext(), px = new Uint8Array(4); renderer.render(scene, camera); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); const t = performance.now(); for (let i = 0; i < n; i++) { renderer.render(scene, camera); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); } return { ms: +((performance.now() - t) / n).toFixed(1), calls: renderer.info.render.calls, tris: renderer.info.render.triangles, dpr: renderer.getPixelRatio() }; };
window.__app = { bench, scene, get room() { return room; }, dirty, captureEnv, applyCam: () => applyCam(), get yaw() { return yaw; }, set yaw(v) { yaw = v; }, set pitch(v) { pitch = v; }, reflector, setDesign, switchRoom, setTop, goStop, camera, renderer };
