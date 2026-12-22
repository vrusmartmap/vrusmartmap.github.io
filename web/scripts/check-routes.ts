/** ตรวจเส้นทางเดินทุกคู่อาคาร (npm run routes:check): ต้องหาได้ครบ ไม่ตัดผ่านอาคาร/น้ำ ไม่อ้อมผิดปกติ */
import { BLDGS, MAP } from '../src/catalog.ts';
import { findRoute, fromGps, GATE, metres, toGps, type Place } from '../src/route.ts';
const pl = (n: number): Place => { const b = BLDGS.find((x) => x.num === n)!; return { kind: 'b', b, label: b.name }; };
let bad = 0, n = 0; const odd: [number, string][] = [], doors: [number, string][] = [];
const t0 = performance.now();
const asym: string[] = [];
const L = new Map<string, number>();
for (const a of BLDGS) for (const b of BLDGS) {
  if (a === b) continue;
  const r = findRoute(pl(a.num), pl(b.num)); n++;
  if (!r || r.steps.some((s) => /undefined|NaN/.test(s.t))) { bad++; console.log('ไม่พบ', a.code, b.code); continue; }
  L.set(a.code + b.code, r.m);
  const d = metres(r.from, r.to); if (r.m > 150 && r.m / Math.max(d, 40) > 3) odd.push([r.m / d, `${a.code}→${b.code} ${Math.round(r.m)} ม. (ตรง ${Math.round(d)})`]);
  if (a.num === 1 || (a.num === 2 && b.num === 1)) doors.push([metres(r.path[r.path.length - 1], r.to), b.code]);
}
for (const a of BLDGS) for (const b of BLDGS) if (a.num < b.num && Math.abs(L.get(a.code + b.code)! - L.get(b.code + a.code)!) > 1) asym.push(a.code + b.code);
const back = Math.max(...BLDGS.map((b) => { const [la, lo] = toGps([b.cx, b.cy]), p = fromGps(la, lo); return Math.hypot(p[0] - b.cx, p[1] - b.cy); }));
console.log(`${n} คู่ · หาไม่ได้ ${bad} · ไป–กลับไม่เท่ากัน ${asym.length} · ${(performance.now() - t0).toFixed(0)} ms · แปลง GPS กลับไปมาคลาดเคลื่อน ${back.toExponential(1)} pt · ถนน ${MAP.roads.length}`);
console.log('อ้อมมากสุด', odd.sort((x, y) => y[0] - x[0]).slice(0, 8).map((x) => x[1]).join(' | '));
console.log('ห่างถนนมากสุด (ม.)', doors.sort((x, y) => y[0] - x[0]).slice(0, 12).map((x) => `${x[1]} ${Math.round(x[0])}`).join(' | '));
if (process.argv[2]) for (const [f, t] of process.argv.slice(2).map((x) => x.split('-').map(Number))) { const r = findRoute(f ? pl(f) : GATE, pl(t))!; console.log(`\n${f ? pl(f).label : GATE.label} → ${pl(t).label}: ${Math.round(r.m)} ม. ${r.min} นาที${r.guess ? ' (มีช่วงรอตรวจสอบ)' : ''}`); r.steps.forEach((s, i) => console.log(` ${i + 1}. ${s.t}`)); }
if (bad || asym.length) process.exit(1);
