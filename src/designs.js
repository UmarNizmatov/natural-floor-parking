// 45 epoxy designs for the underground parking (grey with white).
// All drawing is in metres on the room's floor plan.
const cornerMarks = (p, b, len = 0.6, w = 0.1, kind = 'white', inset = 0.35) => {
  const x0 = b.x0 + inset, x1 = b.x1 - inset, z0 = b.z0 + inset, z1 = b.z1 - inset;
  for (const [x, z, sx, sz] of [[x0, z0, 1, 1], [x1, z0, -1, 1], [x0, z1, 1, -1], [x1, z1, -1, -1]]) p.line([[x + sx * len, z], [x, z], [x, z + sz * len]], w, kind);
};
const checker = (p, x0, z0, x1, z1, s, k1 = 'white', k2 = null) => { for (let x = x0, i = 0; x < x1 - 1e-6; x += s, i++) for (let z = z0, j = 0; z < z1 - 1e-6; z += s, j++) if ((i + j) % 2 === 0) p.rectF(x, z, Math.min(x + s, x1), Math.min(z + s, z1), k1); else if (k2) p.rectF(x, z, Math.min(x + s, x1), Math.min(z + s, z1), k2); };

// ---------- parking ----------
const P1 = '#c3c6c6', P2 = '#a3a8ab', P3 = '#868b8f', P4 = '#5e6368', P5 = '#43474c', SILVER = '#b2b6ba';
const stallLines = (p, L, w = 0.12, kind = 'white', opts = {}) => {
  for (const r of L.rows) {
    const zIn = r.dir > 0 ? r.z1 : r.z0, zOut = r.dir > 0 ? r.z0 + 0.3 : r.z1 - 0.3;
    const xs = new Set(); L.stalls.filter((s) => s.dir === r.dir).forEach((s) => { xs.add(+s.x0.toFixed(2)); xs.add(+s.x1.toFixed(2)); });
    for (const x of xs) p.line([[x, zOut], [x, zIn]], w, kind, opts.dash);
    if (opts.stop) p.line([[0.3, zOut + r.dir * 0.4], [L.W - 0.3, zOut + r.dir * 0.4]], w * 0.6, kind);
    if (opts.closed) p.line([[0.3, zIn], [L.W - 0.3, zIn]], w, kind);
  }
};
const doubleLines = (p, L, w = 0.08, gap = 0.12) => { for (const r of L.rows) { const zIn = r.dir > 0 ? r.z1 : r.z0, zOut = r.dir > 0 ? r.z0 + 0.3 : r.z1 - 0.3; const xs = new Set(); L.stalls.filter((s) => s.dir === r.dir).forEach((s) => { xs.add(s.x0); xs.add(s.x1); }); for (const x of xs) for (const o of [-gap / 2 - w / 2, gap / 2 + w / 2]) p.line([[x + o, zOut], [x + o, zIn]], w, 'white'); } };
const numbers = (p, L, size = 0.5, kind = 'white') => L.stalls.forEach((s, i) => p.text(String(i + 1), (s.x0 + s.x1) / 2, s.dir > 0 ? s.z0 + 1.0 : s.z1 - 1.0, size, kind, s.dir > 0 ? 0 : Math.PI));
const laneArrows = (p, L, kind = 'white') => { const zc = (L.lane.z0 + L.lane.z1) / 2; for (const x of [4.5, 13.5, 22.5]) for (const [z, d] of [[zc - 1.6, -1], [zc + 1.6, 1]]) { const dir = d; const x0 = x - dir * 0.9; p.rectF(Math.min(x0, x0 + dir * 1.2), z - 0.12, Math.max(x0, x0 + dir * 1.2), z + 0.12, kind); p.poly([[x0 + dir * 1.2, z - 0.4], [x0 + dir * 1.2, z + 0.4], [x0 + dir * 1.9, z]], kind); } };
const centerDash = (p, L, kind = 'white', w = 0.1) => { const zc = (L.lane.z0 + L.lane.z1) / 2; p.line([[0.8, zc], [L.W - 0.5, zc]], w, kind, [1.0, 0.8]); };
const colHatch = (p, L, kind = 'white') => L.cols.forEach(([x, z]) => { p.clip((c) => c.rect(x - 0.7, z - 0.7, 1.4, 1.4), () => { for (let t = -1.5; t < 1.5; t += 0.24) p.line([[x + t - 0.8, z + 0.8], [x + t + 0.8, z - 0.8]], 0.08, kind); }); p.frame(x - 0.72, z - 0.72, x + 0.72, z + 0.72, 0.06, kind); });
const zebra = (p, L, kind = 'white') => { const g = L.gate; for (let z = g.z0 - 1.5; z < g.z1 + 1.5; z += 0.6) p.rectF(L.W - 3.2, z, L.W - 1.4, z + 0.3, kind); };
const walkway = (p, L, kind = 'white', w = 0.08) => p.frame(0.25, 0.25, L.W - 0.25, L.D - 0.25, w, kind);
const lane2 = (p, L, kind = 'base2') => p.rectF(0, L.lane.z0, L.W, L.lane.z1, kind);
const herringLane = (p, L, kind = 'white') => { const zc = (L.lane.z0 + L.lane.z1) / 2; for (let x = 1; x < L.W - 1; x += 0.6) { p.line([[x, zc - 0.4], [x + 0.3, zc]], 0.06, kind); p.line([[x, zc + 0.4], [x + 0.3, zc]], 0.06, kind); } };
const flakesG = { colors: ['#f2f1ec', '#2b2d30', '#9ea3a8', '#d5d8da'], size: 0.0075, density: 0.4 };

export const PARK = [
  { name: 'Светло-серый, белая разметка мест', base: P1, draw: (p, L) => { stallLines(p, L, 0.12); } },
  { name: 'Серый, разметка и номера мест', base: P2, draw: (p, L) => { stallLines(p, L, 0.12); numbers(p, L); } },
  { name: 'Графит, белые линии', base: P5, draw: (p, L) => { stallLines(p, L, 0.12); centerDash(p, L); } },
  { name: 'Два тона: проезд темнее', base: P1, base2: P3, draw: (p, L) => { lane2(p, L); stallLines(p, L, 0.12); } },
  { name: 'Серый, белые стрелки движения', base: P2, draw: (p, L) => { stallLines(p, L, 0.12); laneArrows(p, L); } },
  { name: 'Серая крошка, белые линии', base: '#9a9fa3', flake: flakesG, gloss: 0.85, draw: (p, L) => { stallLines(p, L, 0.12); } },
  { name: 'Закрытые места П-образно', base: P2, draw: (p, L) => { stallLines(p, L, 0.12, 'white', { closed: true }); } },
  { name: 'Зебра у въезда', base: P3, draw: (p, L) => { stallLines(p, L, 0.12); zebra(p, L); } },
  { name: 'Штриховка вокруг колонн', base: P2, draw: (p, L) => { stallLines(p, L, 0.1); colHatch(p, L); } },
  { name: 'Серый с красной осевой', base: P2, draw: (p, L) => { stallLines(p, L, 0.12); centerDash(p, L, '#b3262f', 0.12); } },
  { name: 'Светлый кварц, сатин', base: '#b9bcbd', flake: { colors: ['#e9eaea', '#8f9497', '#5b5f63', '#cfd2d3'], size: 0.0022, density: 0.9, mix: 0.5 }, gloss: 0.62, draw: (p, L) => { stallLines(p, L, 0.12); } },
  { name: 'Серебристый металлик', base: '#8a8f94', metal: { c: '#d7dade', scale: 1.1 }, draw: (p, L) => { stallLines(p, L, 0.12); } },
  { name: 'Антрацит, широкие белые линии', base: '#383c41', draw: (p, L) => { stallLines(p, L, 0.18); walkway(p, L, 'white', 0.12); } },
  { name: 'Серый, белая рамка по периметру', base: P2, draw: (p, L) => { walkway(p, L, 'white', 0.1); stallLines(p, L, 0.12); } },
  { name: 'Крупные номера и стоп-линии', base: P3, draw: (p, L) => { stallLines(p, L, 0.12, 'white', { stop: true }); numbers(p, L, 0.85); } },
  { name: 'Ёлочка по проезду', base: P2, draw: (p, L) => { stallLines(p, L, 0.12); herringLane(p, L); } },
  { name: 'Светлый серый, плитка 1 м', base: P1, draw: (p, L) => { for (let x = 1; x < L.W; x += 1) p.line([[x, 0], [x, L.D]], 0.015, '#a9adb0'); for (let z = 1; z < L.D; z += 1) p.line([[0, z], [L.W, z]], 0.015, '#a9adb0'); stallLines(p, L, 0.12); } },
  { name: 'Белые уголки вместо линий', base: P3, draw: (p, L) => { L.stalls.forEach((s) => cornerMarks(p, s, 0.5, 0.1, 'white', 0.08)); } },
  { name: 'Шахматка у въезда', base: P2, draw: (p, L) => { stallLines(p, L, 0.12); checker(p, L.W - 3.0, L.lane.z0 + 0.4, L.W - 0.4, L.lane.z1 - 0.4, 0.5, 'white'); } },
  { name: 'Двойные линии между местами', base: P2, draw: (p, L) => { doubleLines(p, L); } },
  { name: 'Крошка, линии и номера', base: '#8d9296', flake: flakesG, draw: (p, L) => { stallLines(p, L, 0.12); numbers(p, L, 0.5); } },
  { name: 'Тёмные места, светлый проезд', base: P4, base2: P2, draw: (p, L) => { lane2(p, L); stallLines(p, L, 0.12); laneArrows(p, L); } },
  { name: 'Серебро, белые и красные стрелки', base: SILVER, draw: (p, L) => { stallLines(p, L, 0.12); laneArrows(p, L, '#b3262f'); centerDash(p, L, 'white', 0.08); } },
  { name: 'Серый, пунктир по осям', base: P3, draw: (p, L) => { stallLines(p, L, 0.1, 'white', { dash: [0.5, 0.3] }); centerDash(p, L); } },
  { name: 'Под шлифованный бетон', base: '#a7a39d', metal: { c: '#c2beb7', scale: 2.4, amount: 0.7 }, gloss: 0.7, micro: 0.09, draw: (p, L) => { stallLines(p, L, 0.12); } },
  // ---------- second set: 20 more ----------
  { name: 'Места заливкой темнее', base: P1, base2: P3, draw: (p, L) => { L.stalls.forEach((s) => p.rectF(s.x0, s.z0, s.x1, s.z1, 'base2')); stallLines(p, L, 0.12); } },
  { name: 'Номера в кругах', base: P1, draw: (p, L) => { stallLines(p, L, 0.12); L.stalls.forEach((s, i) => { const x = (s.x0 + s.x1) / 2, z = s.dir > 0 ? s.z0 + 1.0 : s.z1 - 1.0; p.circle(x, z, 0.42, 'white', 0.06); p.text(String(i + 1), x, z, 0.42, 'white', s.dir > 0 ? 0 : Math.PI); }); } },
  { name: 'Графит, пунктир мест', base: P5, draw: (p, L) => { stallLines(p, L, 0.1, 'white', { dash: [0.3, 0.2] }); walkway(p, L, 'white', 0.06); } },
  { name: 'Тёмная крошка на сером', base: '#9b9fa2', flake: { colors: ['#2b2d30', '#43474c', '#f2f1ec', '#6d7176'], size: 0.008, density: 0.5 }, draw: (p, L) => { stallLines(p, L, 0.12); } },
  { name: 'Белые колёсные упоры', base: P2, draw: (p, L) => { stallLines(p, L, 0.12); L.stalls.forEach((s) => { const z = s.dir > 0 ? s.z0 + 0.7 : s.z1 - 0.7; p.rectF(s.x0 + 0.5, z - 0.08, s.x1 - 0.5, z + 0.08, 'white'); }); } },
  { name: 'Края проезда белым', base: P2, draw: (p, L) => { stallLines(p, L, 0.12); for (const z of [L.lane.z0 + 0.2, L.lane.z1 - 0.2]) p.line([[0.4, z], [L.W - 0.4, z]], 0.1, 'white'); } },
  { name: 'Дорожка для пешеходов', base: P2, draw: (p, L) => { stallLines(p, L, 0.12); p.frame(0.3, L.lane.z0 - 0.0, 1.5, L.lane.z1, 0.06, 'white'); for (let z = L.lane.z0 + 0.3; z < L.lane.z1 - 0.2; z += 0.5) p.rectF(0.5, z, 1.3, z + 0.25, 'white'); } },
  { name: 'Шашки у колонн', base: P2, draw: (p, L) => { stallLines(p, L, 0.1); L.cols.forEach(([x, z]) => checker(p, x - 0.75, z - 0.75, x + 0.75, z + 0.75, 0.25, 'white', P5)); } },
  { name: 'Номера на проезде', base: P3, draw: (p, L) => { stallLines(p, L, 0.12); L.stalls.forEach((s, i) => p.text(String(i + 1), (s.x0 + s.x1) / 2, s.dir > 0 ? L.lane.z0 + 0.6 : L.lane.z1 - 0.6, 0.5, 'white', s.dir > 0 ? 0 : Math.PI)); } },
  { name: 'Места через одно', base: P2, base2: P1, draw: (p, L) => { L.stalls.forEach((s, i) => { if (i % 2) p.rectF(s.x0, s.z0, s.x1, s.z1, 'base2'); }); stallLines(p, L, 0.1); } },
  { name: 'Бетон, белая сетка 1,5 м', base: '#a9a7a2', micro: 0.07, draw: (p, L) => { for (let x = 1.5; x < L.W; x += 1.5) p.line([[x, 0], [x, L.D]], 0.02, 'white'); for (let z = 1.5; z < L.D; z += 1.5) p.line([[0, z], [L.W, z]], 0.02, 'white'); stallLines(p, L, 0.12); } },
  { name: 'Ёлочка и зебра', base: P2, draw: (p, L) => { stallLines(p, L, 0.12); herringLane(p, L); zebra(p, L); } },
  { name: 'Тёмный кварц, сатин', base: '#6f7378', flake: { colors: ['#9ea3a8', '#4a4e53', '#d5d8da', '#2b2d30'], size: 0.0022, density: 0.9, mix: 0.5 }, gloss: 0.6, draw: (p, L) => { stallLines(p, L, 0.12); } },
  { name: 'Антрацит металлик', base: '#3d4146', metal: { c: '#8a9096', scale: 1.0 }, draw: (p, L) => { stallLines(p, L, 0.12); centerDash(p, L, 'white', 0.08); } },
  { name: 'Двойная сплошная осевая', base: P2, draw: (p, L) => { stallLines(p, L, 0.12); const zc = (L.lane.z0 + L.lane.z1) / 2; for (const o of [-0.1, 0.1]) p.line([[0.8, zc + o], [L.W - 0.5, zc + o]], 0.07, 'white'); } },
  { name: 'Тёмная кромка проезда', base: P1, draw: (p, L) => { p.rectF(0, L.lane.z0, L.W, L.lane.z0 + 0.35, P4); p.rectF(0, L.lane.z1 - 0.35, L.W, L.lane.z1, P4); stallLines(p, L, 0.12); } },
  { name: 'Каждое место в рамке', base: P2, draw: (p, L) => { L.stalls.forEach((s) => p.frame(s.x0 + 0.1, s.z0 + 0.15, s.x1 - 0.1, s.z1 - 0.15, 0.08, 'white')); } },
  { name: 'Стрелки разворота у въезда', base: P3, draw: (p, L) => { stallLines(p, L, 0.12); const cx = L.W - 3.5, cz = (L.lane.z0 + L.lane.z1) / 2; const pts = []; for (let a = 0.3; a < Math.PI * 1.6; a += 0.1) pts.push([cx + Math.cos(a) * 1.6, cz + Math.sin(a) * 1.6]); p.line(pts, 0.18, 'white'); const a = Math.PI * 1.6; p.poly([[cx + Math.cos(a) * 1.25, cz + Math.sin(a) * 1.25], [cx + Math.cos(a) * 1.95, cz + Math.sin(a) * 1.95], [cx + Math.cos(a + 0.35) * 1.6, cz + Math.sin(a + 0.35) * 1.6]], 'white'); } },
  { name: 'Т-метки по углам мест', base: P2, draw: (p, L) => { for (const r of L.rows) { const zIn = r.dir > 0 ? r.z1 : r.z0; const xs = new Set(); L.stalls.filter((s) => s.dir === r.dir).forEach((s) => { xs.add(s.x0); xs.add(s.x1); }); for (const x of xs) { p.line([[x - 0.35, zIn], [x + 0.35, zIn]], 0.1, 'white'); p.line([[x, zIn], [x, zIn - r.dir * 0.6]], 0.1, 'white'); } } } },
  { name: 'Тёплый серый, стоп-линии', base: '#b0aca6', draw: (p, L) => { stallLines(p, L, 0.12, 'white', { stop: true }); } },
];
