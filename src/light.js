// Cheap "baked-at-runtime" lighting for linear LED tubes.
// Each tube becomes a few point samples; irradiance is evaluated per vertex (geometry is
// subdivided where it matters) and added as indirect diffuse. No dynamic lights, no shadows:
// the empty rooms barely need them, and phones stay fast.
import * as T from 'three';

export function tubeSamples(tubes, per = 3) {
  const out = [];
  for (const t of tubes) {
    const len = Math.hypot(t.b[0] - t.a[0], t.b[1] - t.a[1], t.b[2] - t.a[2]);
    for (let i = 0; i < per; i++) {
      const k = (i + 0.5) / per;
      out.push(new T.Vector4(t.a[0] + (t.b[0] - t.a[0]) * k, t.a[1] + (t.b[1] - t.a[1]) * k, t.a[2] + (t.b[2] - t.a[2]) * k, (t.power ?? 1) * len / per));
    }
  }
  return out;
}

const LIVE = typeof location !== 'undefined' && new URLSearchParams(location.search).has('live'); // for speed comparison only

export function makeTubeLight(tubes, color = 0xfff6ea, gain = 1) {
  const samples = tubeSamples(tubes);
  const uniforms = { uTL: { value: samples }, uTubeColor: { value: new T.Color(color).multiplyScalar(gain) } };
  const N = samples.length;
  // Lights and walls never move, so the tube irradiance is computed once per vertex on load
  // (same formula as before, stored in the tubeE attribute). Only instanced meshes keep the live loop.
  const vertBaked = (s) => s
    .replace('#include <common>', `#include <common>\nattribute float tubeE; uniform vec3 uTubeColor; varying vec3 vTubeE;`)
    .replace('#include <project_vertex>', `#include <project_vertex>\nvTubeE = uTubeColor * tubeE;`);
  const vertLive = (s) => s
    .replace('#include <common>', `#include <common>\nuniform vec4 uTL[${N}]; uniform vec3 uTubeColor; varying vec3 vTubeE;`)
    .replace('#include <project_vertex>', `#include <project_vertex>
{
  vec4 twp = modelMatrix * vec4(transformed, 1.0);
  vec3 twn = normalize(mat3(modelMatrix) * objectNormal);
  float te = 0.0;
  for (int i = 0; i < ${N}; i++) {
    vec3 L = uTL[i].xyz - twp.xyz; float d2 = dot(L, L); L *= inversesqrt(d2);
    float cr = max(dot(twn, L), 0.0);
    float ce = 0.25 + 0.75 * max(-L.y, 0.0);
    te += uTL[i].w * cr * ce / (d2 + 0.08);
  }
  vTubeE = uTubeColor * te;
}`);
  const frag = (s) => s
    .replace('#include <common>', '#include <common>\nvarying vec3 vTubeE;')
    .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.indirectDiffuse += vTubeE * BRDF_Lambert(diffuseColor.rgb);');
  function patch(mat, extra, live = false) {
    live = live || LIVE;
    const prev = mat.onBeforeCompile;
    mat.userData.tube = live ? 'live' : 'baked';
    mat.onBeforeCompile = (sh, r) => {
      Object.assign(sh.uniforms, uniforms);
      sh.vertexShader = (live ? vertLive : vertBaked)(sh.vertexShader);
      sh.fragmentShader = frag(sh.fragmentShader);
      if (extra) extra(sh, r);
      if (prev && prev !== T.Material.prototype.onBeforeCompile) prev(sh, r);
    };
    mat.customProgramCacheKey = () => 'tube' + (live ? 'L' + N : 'B') + (extra ? extra.key || 'x' : '');
    return mat;
  }
  // write tubeE for every mesh whose material uses the baked variant
  const owner = new WeakMap();
  function bakeMesh(mesh) {
    let geo = mesh.geometry;
    if (owner.has(geo) && owner.get(geo) !== mesh) { geo = mesh.geometry = geo.clone(); }
    owner.set(geo, mesh);
    mesh.updateMatrixWorld(true);
    const pos = geo.attributes.position, nor = geo.attributes.normal, n = pos.count;
    const out = new Float32Array(n), S = samples.length, sp = new Float32Array(S * 4);
    samples.forEach((v, i) => { sp[i * 4] = v.x; sp[i * 4 + 1] = v.y; sp[i * 4 + 2] = v.z; sp[i * 4 + 3] = v.w; });
    const m = mesh.matrixWorld.elements, nm = new T.Matrix3().getNormalMatrix(mesh.matrixWorld).elements;
    for (let i = 0; i < n; i++) {
      const x0 = pos.getX(i), y0 = pos.getY(i), z0 = pos.getZ(i);
      const x = m[0] * x0 + m[4] * y0 + m[8] * z0 + m[12], y = m[1] * x0 + m[5] * y0 + m[9] * z0 + m[13], z = m[2] * x0 + m[6] * y0 + m[10] * z0 + m[14];
      let nx = 0, ny = 1, nz = 0;
      if (nor) { const a = nor.getX(i), b = nor.getY(i), c = nor.getZ(i); nx = nm[0] * a + nm[3] * b + nm[6] * c; ny = nm[1] * a + nm[4] * b + nm[7] * c; nz = nm[2] * a + nm[5] * b + nm[8] * c; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l; }
      let te = 0;
      for (let k = 0; k < S * 4; k += 4) {
        let lx = sp[k] - x, ly = sp[k + 1] - y, lz = sp[k + 2] - z; const d2 = lx * lx + ly * ly + lz * lz, il = 1 / Math.sqrt(d2);
        lx *= il; ly *= il; lz *= il;
        const cr = nx * lx + ny * ly + nz * lz; if (cr <= 0) continue;
        te += sp[k + 3] * cr * (0.25 + 0.75 * Math.max(-ly, 0)) / (d2 + 0.08);
      }
      out[i] = te;
    }
    geo.setAttribute('tubeE', new T.BufferAttribute(out, 1));
  }
  function bake(root) {
    root.updateMatrixWorld(true);
    root.traverse((o) => {
      if (!o.isMesh || o.isInstancedMesh) return;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      if (mats.some((mm) => mm.userData.tube === 'baked')) bakeMesh(o);
    });
  }
  return { uniforms, patch, bake, samples };
}

// Vertex ambient occlusion: darken vertices near inside corners. aoFn(x,y,z,nx,ny,nz) -> 0..1
export function bakeAO(geo, mesh, aoFn) {
  mesh.updateMatrixWorld(true);
  const pos = geo.attributes.position, nor = geo.attributes.normal;
  const col = new Float32Array(pos.count * 3);
  const v = new T.Vector3(), n = new T.Vector3(), nm = new T.Matrix3().getNormalMatrix(mesh.matrixWorld);
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
    n.fromBufferAttribute(nor, i).applyMatrix3(nm).normalize();
    const a = aoFn(v.x, v.y, v.z, n.x, n.y, n.z);
    col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = a;
  }
  geo.setAttribute('color', new T.BufferAttribute(col, 3));
}

// soft occlusion term for distance d to an occluder edge
export const occ = (d, r = 0.7, k = 0.45) => 1 - k * (1 - Math.min(1, Math.max(0, d / r))) ** 2;
