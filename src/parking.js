// Underground parking from the Natural Floor photos and video IMG_2484 (sizes approximate, metres).
// Cast concrete walls, columns, beams and slab are kept as they are: CC0 Poly Haven textures.
import * as T from 'three';
import { makeTubeLight, bakeAO, occ } from './light.js';

export const W = 30, D = 18, H = 3.0, BEAM = 0.45;
export const COLS = []; for (const x of [6, 12, 18, 24]) for (const z of [6, 12]) COLS.push([x, z]);
const CS = 0.5; // column size
const GATE = { z0: 7.4, z1: 10.6, h: 2.6 }; // entrance opening in the x = W wall

export const layout = {
  name: 'park', rect: { x0: 0, x1: W, z0: 0, z1: D }, W, D, cols: COLS, cs: CS,
  lane: { z0: 5.3, z1: 12.7 }, gate: GATE,
  rows: [{ z0: 0.25, z1: 5.3, dir: 1 }, { z0: 12.7, z1: 17.75, dir: -1 }],
  stalls: [],
};
for (const r of layout.rows) for (let b = 0; b < 5; b++) {
  for (const o of [0.45, 3.05]) { if (b === 4 && o > 1 && r.dir < 0) continue; layout.stalls.push({ x0: b * 6 + o, x1: b * 6 + o + 2.5, z0: r.z0, z1: r.z1, dir: r.dir }); }
}

function tubeLayout() {
  const out = [], y = H - 0.06;
  for (const x of [3, 9, 15, 21, 27]) for (const z of [2.8, 9, 15.2]) out.push({ a: [x - 0.6, y, z], b: [x + 0.6, y, z], power: 1.25 });
  return out;
}

export function buildParking(ctx) {
  const { aniso } = ctx;
  const group = new T.Group(), upper = new T.Group(); group.add(upper);
  const tubes = tubeLayout();
  const tube = makeTubeLight(tubes, 0xf6f7fb, 8.5);
  const tl = new T.TextureLoader();
  const load = (f, srgb, rep) => { const t = tl.load('tex/' + f + '?v=2', () => ctx.dirty()); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = aniso; if (srgb) t.colorSpace = T.SRGBColorSpace; if (rep) t.repeat.set(...rep); return t; };
  const conc = (rep, tint = 0xd9d6d0, set = 'concrete_wall_008') => tube.patch(new T.MeshStandardMaterial({
    map: load(set + '_diff.jpg', true, rep), normalMap: load(set + '_nor_gl.jpg', false, rep), roughnessMap: load(set + '_arm.jpg', false, rep),
    color: tint, roughness: 1, metalness: 0, vertexColors: true, envMapIntensity: 1.4, normalScale: new T.Vector2(0.7, 0.7),
  }));
  const dist2col = (x, z) => { let d = 9; for (const [cx, cz] of COLS) d = Math.min(d, Math.hypot(Math.max(Math.abs(x - cx) - CS / 2, 0), Math.max(Math.abs(z - cz) - CS / 2, 0))); return d; };
  const ao = (x, y, z, nx, ny) => {
    let a = 1;
    if (ny > 0.5) a *= occ(Math.min(x, W - x, z, D - z), 1.0, 0.5) * occ(dist2col(x, z), 0.7, 0.45);
    else if (ny < -0.5) { a *= occ(Math.min(x, W - x, z, D - z), 0.8, 0.4); for (const bz of [6, 12]) a *= occ(Math.abs(z - bz) - 0.2, 0.5, 0.35); for (const bx of [6, 12, 18, 24]) a *= occ(Math.abs(x - bx) - 0.2, 0.5, 0.25); }
    else { a *= occ(y, 0.7, 0.45) * occ(H - y, 0.6, 0.35); if (Math.abs(nx) < 0.5) a *= occ(Math.min(x, W - x), 0.6, 0.3); }
    return a;
  };
  const addAO = (m) => { bakeAO(m.geometry, m, ao); return m; };

  // floor (material set by main)
  const fg = new T.PlaneGeometry(W, D, 240, 144); fg.rotateX(-Math.PI / 2); fg.translate(W / 2, 0, D / 2);
  const floor = new T.Mesh(fg, new T.MeshBasicMaterial()); bakeAO(fg, floor, ao); group.add(floor);

  // walls
  const wallM = (len) => conc([len / 2.4, H / 2.4], 0xe2e2e0);
  const wall = (len, x, z, ry) => { const m = new T.Mesh(new T.PlaneGeometry(len, H, Math.round(len / 0.4), 8), wallM(len)); m.position.set(x, H / 2, z); m.rotation.y = ry; addAO(m); group.add(m); return m; };
  wall(W, W / 2, 0, 0); wall(W, W / 2, D, Math.PI); wall(D, 0, D / 2, Math.PI / 2);
  // entrance wall with an opening and a ramp going up
  const segA = GATE.z0, segB = D - GATE.z1;
  let m = new T.Mesh(new T.PlaneGeometry(segA, H, 18, 8), wallM(segA)); m.position.set(W, H / 2, segA / 2); m.rotation.y = -Math.PI / 2; addAO(m); group.add(m);
  m = new T.Mesh(new T.PlaneGeometry(segB, H, 18, 8), wallM(segB)); m.position.set(W, H / 2, D - segB / 2); m.rotation.y = -Math.PI / 2; addAO(m); group.add(m);
  m = new T.Mesh(new T.PlaneGeometry(GATE.z1 - GATE.z0, H - GATE.h, 8, 2), wallM(3)); m.position.set(W, (H + GATE.h) / 2, (GATE.z0 + GATE.z1) / 2); m.rotation.y = -Math.PI / 2; group.add(m);
  const rampM = conc([2, 4], 0xbdbab4, 'concrete_slab_wall');
  const rg = new T.PlaneGeometry(9.4, GATE.z1 - GATE.z0, 12, 4); rg.rotateX(-Math.PI / 2);
  const ramp = new T.Mesh(rg, rampM); ramp.rotation.z = 0.27; ramp.position.set(W + 4.5, 1.22, (GATE.z0 + GATE.z1) / 2); group.add(ramp);
  for (const s of [GATE.z0, GATE.z1]) { const sw = new T.Mesh(new T.PlaneGeometry(9, 4), wallM(9)); sw.position.set(W + 4.5, 2, s); sw.rotation.y = s === GATE.z0 ? 0 : Math.PI; group.add(sw); }
  const glow = new T.Mesh(new T.PlaneGeometry(GATE.z1 - GATE.z0, 4), new T.MeshBasicMaterial({ color: 0xe9eef2, toneMapped: false })); glow.position.set(W + 8.9, 2.6, (GATE.z0 + GATE.z1) / 2); glow.rotation.y = -Math.PI / 2; group.add(glow);

  // slab, beams, columns
  const slab = new T.Mesh(new T.PlaneGeometry(W, D, 60, 36), conc([W / 3, D / 3], 0xd6d6d4, 'concrete_slab_wall')); slab.rotation.x = Math.PI / 2; slab.position.set(W / 2, H, D / 2); addAO(slab); upper.add(slab);
  const beamM = conc([8, 0.3], 0xdadad8, 'concrete_slab_wall');
  for (const z of [6, 12]) { const b = new T.Mesh(new T.BoxGeometry(W, BEAM, 0.4, 60, 2, 1), beamM); b.position.set(W / 2, H - BEAM / 2, z); addAO(b); upper.add(b); }
  for (const x of [6, 12, 18, 24]) { const b = new T.Mesh(new T.BoxGeometry(0.4, BEAM, D, 1, 2, 36), beamM); b.position.set(x, H - BEAM / 2, D / 2); addAO(b); upper.add(b); }
  const colM = conc([0.25, 1.2], 0xe8e8e6);
  for (const [x, z] of COLS) { const c = new T.Mesh(new T.BoxGeometry(CS, H, CS, 2, 12, 2), colM); c.position.set(x, H / 2, z); addAO(c); group.add(c); }

  // orange pipes under the slab
  const pipeM = tube.patch(new T.MeshStandardMaterial({ color: 0xb4532e, roughness: 0.45, vertexColors: false, envMapIntensity: 0.5 }));
  const pipe = (a, b, r = 0.08) => { const v = new T.Vector3().subVectors(b, a); const p = new T.Mesh(new T.CylinderGeometry(r, r, v.length(), 16, Math.max(1, Math.round(v.length() / 0.5))), pipeM); p.position.copy(a).addScaledVector(v, 0.5); p.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), v.normalize()); upper.add(p); return p; };
  pipe(new T.Vector3(0, 2.38, 5.55), new T.Vector3(W, 2.38, 5.55)); pipe(new T.Vector3(0, 2.4, 12.45), new T.Vector3(W, 2.4, 12.45), 0.07);
  pipe(new T.Vector3(0.35, 2.5, 0), new T.Vector3(0.35, 2.5, D), 0.06);
  const clampM = tube.patch(new T.MeshStandardMaterial({ color: 0x8d8f91, metalness: 0.6, roughness: 0.4 }));
  for (let x = 1.5; x < W; x += 1.5) for (const z of [5.55, 12.45]) { const c = new T.Mesh(new T.BoxGeometry(0.03, 0.55, 0.03), clampM); c.position.set(x, 2.66, z); upper.add(c); }

  // fluorescent fixtures
  const body = new T.BoxGeometry(1.25, 0.06, 0.14), lens = new T.BoxGeometry(1.2, 0.02, 0.09);
  const bodyM = tube.patch(new T.MeshStandardMaterial({ color: 0xdedfe0, roughness: 0.5 }), null, true);
  const lensM = new T.MeshBasicMaterial({ color: new T.Color(0xfff6ea).multiplyScalar(ctx.mobile ? 1.5 : 3) });
  const bi = new T.InstancedMesh(body, bodyM, tubes.length), li = new T.InstancedMesh(lens, lensM, tubes.length), mx = new T.Matrix4();
  tubes.forEach((t, i) => { bi.setMatrixAt(i, mx.makeTranslation((t.a[0] + t.b[0]) / 2, H - 0.03, t.a[2])); li.setMatrixAt(i, mx.makeTranslation((t.a[0] + t.b[0]) / 2, H - 0.07, t.a[2])); });
  li.userData.emit = true; upper.add(bi, li);

  group.updateMatrixWorld(true);
  group.traverse((o) => { if (o.isMesh && !o.isInstancedMesh && o.material.vertexColors && !o.geometry.attributes.color) bakeAO(o.geometry, o, ao); });
  const walk = (x, z, r = 0.3) => {
    if (x < r || x > W - r || z < r || z > D - r) return false;
    for (const [cx, cz] of COLS) if (Math.abs(x - cx) < CS / 2 + r && Math.abs(z - cz) < CS / 2 + r) return false;
    return true;
  };
  const stops = [
    { name: 'Въезд', p: [28.6, 9], yaw: -90, pitch: -6 },
    { name: 'Центр проезда', p: [15, 9], yaw: -70, pitch: -8 },
    { name: 'Ряд мест', p: [9, 10.5], yaw: 200, pitch: -14 },
    { name: 'Дальний угол', p: [1.2, 16.8], yaw: 125, pitch: -6 },
  ];
  return { group, floor, layout, tube, walk, stops, center: new T.Vector3(W / 2, 1.4, D / 2), bounds: { x0: 0, x1: W, z0: 0, z1: D, h: H },
    top: { target: new T.Vector3(W / 2, 0, D / 2), dist: 26 }, hideTop: [upper] };
}
