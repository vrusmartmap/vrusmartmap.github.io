/**
 * หาเส้นทางเดินในมหาวิทยาลัยจากแนวถนนใน plan.json (Dijkstra) + คำบอกทางเป็นภาษาไทย
 * พิกัดเป็น pt ของแผนผัง: บน = ตะวันออก, ซ้าย = เหนือ (ไม่กลับด้าน ซ้าย–ขวาบนจอ = ซ้าย–ขวาจริง)
 * ข้อจำกัด: ยังไม่มีข้อมูลทางเดินเท้าและประตูอาคาร → จบที่จุดบนถนนที่ใกล้อาคารที่สุด แล้วลากเส้นประเข้าอาคาร
 */
import plan from './data/plan.json' with { type: 'json' };
import { BLDGS, MAP, type Bld, type Pt, type Rect } from './catalog.ts';

const GEO = (plan as unknown as { GEO: { lat: number[]; lng: number[] } }).GEO;
const [A, B, C] = GEO.lat, [D, E, F] = GEO.lng, DET = A * E - B * D;
const M_LAT = 110650, M_LNG = 111320 * Math.cos((C * Math.PI) / 180);
export const toGps = ([x, y]: Pt): [number, number] => [A * x + B * y + C, D * x + E * y + F];
export const fromGps = (lat: number, lng: number): Pt => { const u = lat - C, v = lng - F; return [(u * E - B * v) / DET, (A * v - D * u) / DET]; };
/** เมตรจริงระหว่างจุดบนแผนผัง: [เหนือ, ตะวันออก] */
const ne = (p: Pt, q: Pt) => { const x = q[0] - p[0], y = q[1] - p[1]; return [(A * x + B * y) * M_LAT, (D * x + E * y) * M_LNG]; };
export const metres = (p: Pt, q: Pt) => Math.hypot(...(ne(p, q) as [number, number]));
/** เมตรต่อ 1 pt (เฉลี่ยสองแกน) ใช้วาดวงความคลาดเคลื่อน */
export const M_PER_PT = (metres([0, 0], [1, 0]) + metres([0, 0], [0, 1])) / 2;
const WALK = 75; // เมตรต่อนาที (4.5 กม./ชม.)

const dist = (p: Pt, q: Pt) => Math.hypot(p[0] - q[0], p[1] - q[1]);
const onSeg = (p: Pt, a: Pt, b: Pt): [Pt, number] => {
  const x = b[0] - a[0], y = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * x + (p[1] - a[1]) * y) / (x * x + y * y || 1e-9)));
  return [[a[0] + t * x, a[1] + t * y], t];
};
/** จุดบนขอบอาคารที่ใกล้ p ที่สุด (อยู่ในอาคาร = p เอง) รองรับกรอบที่หมุน */
function onRect(p: Pt, r: Rect): Pt {
  const cx = r[0] + r[2] / 2, cy = r[1] + r[3] / 2, a = ((r[5] ?? 0) * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
  const x = p[0] - cx, y = p[1] - cy, u = Math.max(-r[2] / 2, Math.min(r[2] / 2, x * c + y * s)), v = Math.max(-r[3] / 2, Math.min(r[3] / 2, -x * s + y * c));
  return [cx + u * c - v * s, cy + u * s + v * c];
}
const inPoly = (p: Pt, q: Pt[]) => { let k = false; for (let i = 0, j = q.length - 1; i < q.length; j = i++) if (q[i][1] > p[1] !== q[j][1] > p[1] && p[0] < ((q[j][0] - q[i][0]) * (p[1] - q[i][1])) / (q[j][1] - q[i][1]) + q[i][0]) k = !k; return k; };
/** บ้านพักบุคลากรกระจายหลายหลัง: ใช้กลุ่มเดียวกับป้ายชื่อ */
const rectsOf = (b: Bld) => (b.kind === 'houses' ? b.rects.filter((r) => Math.abs(r[0] + r[2] / 2 - b.cx) < 60 && Math.abs(r[1] + r[3] / 2 - b.cy) < 60) : b.rects);
const edgeOf = (b: Bld, p: Pt) => { let best: Pt = [b.cx, b.cy], d = Infinity; for (const r of rectsOf(b)) { const q = onRect(p, r), k = dist(p, q); if (k < d) { d = k; best = q; } } return [best, d] as const; };

// ---------- โครงข่ายถนน ----------
interface Edge { to: number; w: number; guess: boolean }
interface Door { node: number; at: Pt; w: number }
interface Net { P: Pt[]; adj: Edge[][]; doors: Map<number, Door[]>; segs: [Pt, Pt, number, number, boolean][] }
let net: Net | null = null;
function build(): Net {
  const P: Pt[] = [], adj: Edge[][] = [], ids = new Map<string, number>();
  const node = (p: Pt) => { const k = Math.round(p[0] * 4) + ',' + Math.round(p[1] * 4); let i = ids.get(k); if (i === undefined) { ids.set(k, (i = P.length)); P.push(p); adj.push([]); } return i; };
  const link = (i: number, j: number, guess: boolean) => { if (i === j) return; const w = metres(P[i], P[j]); adj[i].push({ to: j, w, guess }); adj[j].push({ to: i, w, guess }); };
  const S = MAP.roads.flatMap(([, p, g], road) => p.slice(1).map((b, i) => ({ a: p[i], b, road, g: !!g, cut: [[p[i], 0], [b, 1]] as [Pt, number][] })));
  for (const s of S) for (const o of S) {
    if (s === o) continue;
    const x = s.b[0] - s.a[0], y = s.b[1] - s.a[1], u = o.b[0] - o.a[0], v = o.b[1] - o.a[1], k = x * v - y * u;
    if (Math.abs(k) > 1e-9) { const t = ((o.a[0] - s.a[0]) * v - (o.a[1] - s.a[1]) * u) / k, r = ((o.a[0] - s.a[0]) * y - (o.a[1] - s.a[1]) * x) / k; if (t >= 0 && t <= 1 && r >= 0 && r <= 1) s.cut.push([[s.a[0] + t * x, s.a[1] + t * y], t]); }
    if (o.road !== s.road) for (const q of [o.a, o.b]) { const [z, t] = onSeg(q, s.a, s.b); if (dist(z, q) < 6) s.cut.push([z, t]); }
  }
  // ทางเข้าอาคาร (ประมาณ): จุดบนถนนแต่ละเส้นที่ใกล้ขอบอาคาร ไม่ลากผ่านอาคารอื่นหรือแหล่งน้ำ
  const pending: [number, Pt, Pt, number][] = [];
  for (const b of BLDGS) {
    const others = BLDGS.filter((o) => o !== b && Math.abs(o.cy - b.cy) < 260);
    const clear = (p: Pt, q: Pt) => { const n = Math.ceil(dist(p, q) / 2); for (let i = 1; i < n; i++) { const z: Pt = [p[0] + ((q[0] - p[0]) * i) / n, p[1] + ((q[1] - p[1]) * i) / n]; if (others.some((o) => o.rects.some((r) => dist(onRect(z, r), z) < 0.01)) || MAP.water.some((w) => inPoly(z, w))) return false; } return true; };
    const c: { d: number; z: Pt; at: Pt; s: (typeof S)[number]; ok: boolean }[] = [];
    MAP.roads.forEach((_, road) => {
      let m: (typeof c)[number] | null = null, low = Infinity;
      for (const s of S) if (s.road === road) { const n = Math.max(1, Math.ceil(dist(s.a, s.b) / 4)); for (let i = 0; i <= n; i++) { const z: Pt = [s.a[0] + ((s.b[0] - s.a[0]) * i) / n, s.a[1] + ((s.b[1] - s.a[1]) * i) / n], [at, d] = edgeOf(b, z); const k = d + 0.2 * dist(z, [b.cx, b.cy]); /* อาคารยาวขนานถนน: เลือกช่วงกลางอาคาร */ if (d < 140 && k < low - 0.01) { low = k; m = { d, z, at, s, ok: true }; } } }
      if (m) c.push(m);
    });
    for (const k of c) k.ok = clear(k.z, k.at);
    c.sort((p, q) => p.d - q.d);
    const good = c.filter((k) => k.ok), use = good.length ? good.filter((k) => k.d <= good[0].d + 15) : c.slice(0, 1);
    for (const k of use) { k.s.cut.push([k.z, onSeg(k.z, k.s.a, k.s.b)[1]]); pending.push([b.num, k.z, k.at, metres(k.z, k.at)]); }
  }
  const segs: Net['segs'] = [];
  for (const s of S) { s.cut.sort((p, q) => p[1] - q[1]); for (let i = 1; i < s.cut.length; i++) { const p = node(s.cut[i - 1][0]), q = node(s.cut[i][0]); link(p, q, s.g); if (p !== q) segs.push([P[p], P[q], p, q, s.g]); } }
  // ปลายถนนที่เกือบชนกัน (< 6 pt) ถือว่าต่อกัน
  for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) if (dist(P[i], P[j]) < 6 && !adj[i].some((e) => e.to === j)) link(i, j, false);
  const doors = new Map<number, Door[]>();
  for (const [num, z, at, w] of pending) doors.set(num, [...(doors.get(num) ?? []), { node: node(z), at, w }]);
  return { P, adj, doors, segs };
}

// ---------- จุดเริ่มต้น / ปลายทาง ----------
export type Place = { kind: 'b'; b: Bld; label: string; floor?: number | null } | { kind: 'gate'; label: string } | { kind: 'me'; label: string; at: Pt; acc: number };
/** ประตูทางเข้าด้านถนนพหลโยธิน (ป้าย "เข้า" บนแผนที่) */
export const GATE: Place = { kind: 'gate', label: 'ประตูทางเข้าด้านหน้ามหาวิทยาลัย' };
const GATE_AT: Pt = [411, 212];
/** ระยะ (เมตร) จากจุดถึงถนนที่ใกล้ที่สุด ใช้ตรวจว่าอยู่ในมหาวิทยาลัยหรือไม่ */
export const offRoad = (p: Pt) => { net ??= build(); let d = Infinity; for (const [a, b] of net.segs) d = Math.min(d, metres(p, onSeg(p, a, b)[0])); return d; };

export interface Step { t: string; m: number; at: Pt; turn: 'start' | 'left' | 'right' | 'straight' | 'end' }
export interface Route { path: Pt[]; from: Pt; to: Pt; m: number; min: number; steps: Step[]; guess: boolean }

export function findRoute(from: Place, to: Place): Route | null {
  net ??= build();
  const { P, adj, doors, segs } = net;
  const ends = (p: Place): { w: number; node: number; via: Pt[]; at: Pt }[] => {
    if (p.kind === 'b') return (doors.get(p.b.num) ?? []).map((d) => ({ w: d.w, node: d.node, via: [], at: d.at }));
    const at = p.kind === 'gate' ? GATE_AT : p.at;
    let best = Infinity, r: { w: number; node: number; via: Pt[]; at: Pt }[] = [];
    for (const [a, b, i, j] of segs) { const [z] = onSeg(at, a, b), d = metres(at, z); if (d < best) { best = d; r = [i, j].map((n) => ({ w: d + metres(z, P[n]), node: n, via: [z], at })); } }
    return r;
  };
  const S = ends(from), T = ends(to);
  const best = new Array<number>(P.length).fill(Infinity), prev = new Array<number>(P.length).fill(-1), g = new Array<boolean>(P.length).fill(false), done = new Set<number>();
  for (const s of S) best[s.node] = Math.min(best[s.node], s.w);
  for (;;) { // โหนดไม่กี่ร้อย ค้นแบบเส้นตรงเร็วพอ
    let i = -1; for (let k = 0; k < P.length; k++) if (!done.has(k) && best[k] < Infinity && (i < 0 || best[k] < best[i])) i = k;
    if (i < 0) break; done.add(i);
    for (const e of adj[i]) if (best[i] + e.w < best[e.to]) { best[e.to] = best[i] + e.w; prev[e.to] = i; g[e.to] = e.guess; }
  }
  const t = T.filter((k) => best[k.node] < Infinity).sort((p, q) => best[p.node] + p.w - best[q.node] - q.w)[0];
  if (!t) return null;
  const nodes = [t.node]; let guess = false;
  while (prev[nodes[0]] >= 0) { guess ||= g[nodes[0]]; nodes.unshift(prev[nodes[0]]); }
  const s = S.filter((k) => k.node === nodes[0]).sort((p, q) => p.w - q.w)[0];
  const raw = [...s.via, ...nodes.map((n) => P[n]), ...[...t.via].reverse()];
  const path = raw.filter((p, i) => !i || dist(p, raw[i - 1]) > 0.3), m = best[t.node] + t.w;
  return { path, from: s.at, to: t.at, m, min: Math.max(1, Math.round(m / WALK)), steps: describe(path, from, to, s.at, t.at), guess };
}

// ---------- คำบอกทาง ----------
const sp = (t: string) => (/^[\w]/.test(t) ? ' ' : '') + t; // เว้นวรรคหน้าชื่อที่ขึ้นต้นด้วยตัวเลข/อังกฤษ
const nameOf = (b: Bld) => sp(b.name.replace(/\s*\(.*?\)/, '').trim());
export const roundM = (m: number) => (m < 1000 ? `${Math.max(10, Math.round(m / 10) * 10)} เมตร` : `${(m / 1000).toFixed(1)} กิโลเมตร`);
const DIR = ['เหนือ', 'ตะวันออกเฉียงเหนือ', 'ตะวันออก', 'ตะวันออกเฉียงใต้', 'ใต้', 'ตะวันตกเฉียงใต้', 'ตะวันตก', 'ตะวันตกเฉียงเหนือ'];
const compass = (p: Pt, q: Pt) => { const [n, e] = ne(p, q); return DIR[(Math.round(Math.atan2(e, n) / (Math.PI / 4)) + 8) % 8]; };
/** ลดจุดบนเส้น (Douglas–Peucker) ให้เหลือเฉพาะหัวเลี้ยว */
function simplify(p: Pt[], tol: number): Pt[] {
  if (p.length < 3) return p;
  let k = 0, d = 0; for (let i = 1; i < p.length - 1; i++) { const x = dist(p[i], onSeg(p[i], p[0], p[p.length - 1])[0]); if (x > d) { d = x; k = i; } }
  return d <= tol ? [p[0], p[p.length - 1]] : [...simplify(p.slice(0, k + 1), tol).slice(0, -1), ...simplify(p.slice(k), tol)];
}
const angle = (a: Pt, b: Pt, c: Pt) => { const x = b[0] - a[0], y = b[1] - a[1], u = c[0] - b[0], v = c[1] - b[1]; return (Math.atan2(x * v - y * u, x * u + y * v) * 180) / Math.PI; }; // + = ขวา
/** อาคารที่สังเกตง่ายใกล้จุด p */
const landmark = (p: Pt, max: number, skip: Bld[]) => {
  let best: Bld | null = null, s = Infinity;
  for (const b of BLDGS) { if (skip.includes(b) || b.cat === 'unknown' || b.kind === 'houses') continue; const d = edgeOf(b, p)[1]; if (d < max && d < s) { s = d; best = b; } }
  return best;
};
function describe(path: Pt[], from: Place, to: Place, start: Pt, end: Pt): Step[] {
  const ends = [from, to].flatMap((p) => (p.kind === 'b' ? [p.b] : []));
  const q = simplify(path, 4), len = (i: number, j: number) => { let m = 0; for (let k = i; k < j; k++) m += metres(q[k], q[k + 1]); return m; };
  // หัวเลี้ยวที่ติดกัน (ถนนโค้ง) รวมเป็นการเลี้ยวครั้งเดียว
  const turns: { i: number; j: number; a: number }[] = [];
  for (let i = 1; i < q.length - 1; i++) { const a = angle(q[i - 1], q[i], q[i + 1]), l = turns[turns.length - 1]; if (Math.abs(a) < 12) continue; if (l && dist(q[l.j], q[i]) < 26 && Math.sign(l.a) === Math.sign(a)) { l.a += a; l.j = i; } else turns.push({ i, j: i, a }); }
  const real = turns.filter((t) => Math.abs(t.a) >= 35);
  const steps: Step[] = [], legEnd = (n: number) => real[n]?.i ?? q.length - 1;
  const pass = (i: number, j: number) => { if (len(i, j) < 110) return ''; const a = q[i], b = q[Math.min(i + 1, j)], l = landmark([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], 42, ends); return l ? ` ผ่าน${nameOf(l)}` : ''; };
  const n0 = from.kind === 'me' ? 'ตำแหน่งปัจจุบัน' : from.label;
  if (q.length > 1) { const m = metres(start, path[0]) + len(0, legEnd(0)); steps.push({ t: `ออกจาก${sp(n0)} มุ่งหน้าไปทางทิศ${compass(q[0], q[1])} ${roundM(m)}${pass(0, legEnd(0))}`, m, at: path[0], turn: 'start' }); }
  real.forEach((t, k) => {
    const m = len(t.j, legEnd(k + 1)), l = landmark(q[t.i], 48, []), side = t.a > 0 ? 'ขวา' : 'ซ้าย', big = Math.abs(t.a);
    steps.push({ t: `${big > 150 ? 'กลับหลัง' : big < 60 ? 'เบี่ยง' + side : 'เลี้ยว' + side}${l ? `บริเวณ${nameOf(l)}` : ''} แล้วเดินตรงไป ${roundM(m)}${pass(t.j, legEnd(k + 1)).replace(l ? ` ผ่าน${nameOf(l)}` : '\0', '')}`, m, at: q[t.i], turn: t.a > 0 ? 'right' : 'left' });
  });
  const a = q[q.length - 2] ?? start, b = q[q.length - 1], s = angle(a, b, end), side = dist(b, end) < 2 || Math.abs(s) < 20 ? '' : s > 0 ? ' อยู่ทางขวามือ' : ' อยู่ทางซ้ายมือ';
  steps.push({ t: `ถึง${sp(to.label)}${side}${to.kind === 'b' && to.floor ? ` จากนั้นขึ้นไปยังชั้น ${to.floor}` : ''}`.replace(/ จากนั้นขึ้นไปยังชั้น 1$/, ' ห้องอยู่ชั้น 1'), m: 0, at: end, turn: 'end' });
  return steps;
}
