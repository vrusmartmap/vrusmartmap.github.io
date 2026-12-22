/** ภาพวาดอาคารแบบไอโซเมตริก (SVG) บนหัวแผงข้อมูล: วาดจากฐาน จำนวนชั้น และสีจริงใน plan.json ใช้แทนช่อง "ยังไม่มีรูป" */
import type { Bld, Rect } from './catalog.ts';

type V = [number, number];
const FH = 4.6; // ความสูงชั้นในหน่วย pt (3.5 ม.)
const iso = (x: number, y: number, z: number): V => [(x - y) * 0.866, (x + y) * 0.5 - z];
const shade = (hex: string, k: number) => '#' + [1, 3, 5].map((i) => Math.max(0, Math.min(255, Math.round(parseInt(hex.slice(i, i + 2), 16) * k))).toString(16).padStart(2, '0')).join('');
const P = (pts: V[]) => pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
const poly = (pts: V[], fill: string, extra = '') => `<polygon points="${P(pts)}" fill="${fill}" ${extra}/>`;

export function heroSvg(b: Bld, night = false): string {
  const mul = (hex: string, k: number) => shade(hex, night ? k * 0.34 : k);
  let lit = b.num * 7 + 3; // สุ่มหน้าต่างที่เปิดไฟ (คงที่ต่ออาคาร)
  const glow = () => ((lit = (lit * 16807) % 2147483647) % 100 < 58 ? ['#ffd483', '#ffe3ae', '#ffc766'][lit % 3] : null);
  const wall = b.look?.wall ?? '#ece8de', accent = b.look?.accent ?? '#cfc8b8', glass = b.look?.glass ?? '#5c6d78';
  // เรือนไทย 3 จั่ว: แยกหลังคาเป็น 3 ผืน · อนุสาวรีย์: ลานขั้นบันได
  const [r0] = b.rects, rects: Rect[] = b.kind === 'houses' ? b.rects.slice(62, 74)
    : b.kind === 'thai' ? [0, 1, 2].map((i) => [r0[0] + (r0[2] / 3) * i + 0.7, r0[1] + (i === 1 ? 0 : 2), r0[2] / 3 - 1.4, r0[3] - (i === 1 ? 0 : 4), 1, 0, '#c8693f', 'gable'] as Rect) : b.rects;
  const x0 = Math.min(...rects.map((r) => r[0])), x1 = Math.max(...rects.map((r) => r[0] + r[2])), y0 = Math.min(...rects.map((r) => r[1])), y1 = Math.max(...rects.map((r) => r[1] + r[3]));
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const all: V[] = []; // เก็บจุดไว้หากรอบภาพ
  const at = (x: number, y: number, z: number) => { const p = iso(x - cx, y - cy, z); all.push(p); return p; };
  const out: string[] = [];
  const sorted = [...rects].sort((a, c) => a[0] + a[2] / 2 + a[1] + a[3] / 2 - (c[0] + c[2] / 2 + c[1] + c[3] / 2));
  const box = (r: Rect) => {
    const [x, y, w, h, fo, rot, roofC, roofT] = r;
    const fl = b.kind === 'houses' || b.kind === 'greenhouse' || b.kind === 'pool' || b.kind === 'octagon' || b.kind === 'stand' ? 1 : fo || b.floors, H = fl * FH;
    const mx = x + w / 2, my = y + h / 2, a = ((rot ?? 0) * Math.PI) / 180;
    const C = (dx: number, dy: number): V => [mx + dx * Math.cos(a) - dy * Math.sin(a), my + dx * Math.sin(a) + dy * Math.cos(a)];
    const q: V[] = [C(-w / 2, -h / 2), C(w / 2, -h / 2), C(w / 2, h / 2), C(-w / 2, h / 2)];
    // เงาบนพื้น
    out.push(poly(q.map(([px, py]) => at(px + 3, py + 5, 0)), 'rgba(30,45,30,.18)'));
    for (let i = 0; i < 4; i++) {
      const [p, n] = [q[i], q[(i + 1) % 4]], nx = n[1] - p[1], ny = -(n[0] - p[0]);
      if (nx + ny <= 0.01) continue; // ด้านหลัง มองไม่เห็น
      const k = nx > ny ? 0.8 : 1; // ผนังด้านขวาเข้มกว่าด้านซ้าย
      out.push(poly([at(...p, 0), at(...n, 0), at(...n, H), at(...p, H)], mul(wall, k)));
      const len = Math.hypot(n[0] - p[0], n[1] - p[1]), bays = Math.max(2, Math.round(len / 6));
      const L = (t: number): V => [p[0] + (n[0] - p[0]) * t, p[1] + (n[1] - p[1]) * t];
      for (let f = 0; f < fl; f++) {
        const z = f * FH, open = f === 0 && fl > 2;
        out.push(poly([at(...L(0.02), z + FH * 0.12), at(...L(0.98), z + FH * 0.12), at(...L(0.98), z + FH * 0.24), at(...L(0.02), z + FH * 0.24)], mul(accent, k)));
        for (let j = 0; j < bays; j++) { const s = (j + 0.14) / bays, e = (j + 0.86) / bays; out.push(poly([at(...L(s), z + FH * (open ? 0.05 : 0.36)), at(...L(e), z + FH * (open ? 0.05 : 0.36)), at(...L(e), z + FH * 0.82), at(...L(s), z + FH * 0.82)], (night && glow()) || mul(glass, k * (open ? 0.55 : 1)))); }
      }
    }
    const c = roofC ?? (b.kind === 'thai' ? '#c96a3a' : b.kind === 'greenhouse' ? '#e3ecee' : b.kind === 'octagon' ? '#4a4c4e' : b.kind === 'stand' ? '#2f6b45' : '#8b837c');
    const top = q.map(([px, py]) => at(px, py, H));
    if (b.kind === 'pool') { out.push(poly(top, mul(c, 1))); out.push(poly([C(-w * 0.21, -h * 0.17), C(w * 0.15, -h * 0.17), C(w * 0.15, h * 0.4), C(-w * 0.21, h * 0.4)].map((v) => at(...v, H)), '#38b6dc', 'stroke="#fff" stroke-width=".8"')); return; }
    if (roofT === 'flat' || (!roofT && b.kind === 'octagon')) {
      out.push(poly(top, mul(c, 1), `stroke="${mul(wall, 1.05)}" stroke-width="1.1" stroke-linejoin="round"`));
      if (w * h > 700) { const u = Math.min(w, h) * 0.2, z = H + 4; const s: V[] = [C(-u, -h * 0.2 - u), C(u, -h * 0.2 - u), C(u, -h * 0.2 + u), C(-u, -h * 0.2 + u)]; out.push(poly([at(...s[1], H), at(...s[2], H), at(...s[2], z), at(...s[1], z)], mul(wall, 0.76)), poly([at(...s[2], H), at(...s[3], H), at(...s[3], z), at(...s[2], z)], mul(wall, 0.9)), poly(s.map((v) => at(...v, z)), mul(wall, 1.02))); }
      return;
    }
    const long = w >= h, m = Math.min(w, h), rh = roofT === 'shed' ? m * 0.08 : b.kind === 'thai' ? m * 0.6 : m * 0.28, ins = roofT === 'hip' || !roofT ? m * 0.45 : 0;
    const r0 = long ? C(-w / 2 + ins, 0) : C(0, -h / 2 + ins), r1 = long ? C(w / 2 - ins, 0) : C(0, h / 2 - ins), R0 = at(...r0, H + rh), R1 = at(...r1, H + rh);
    const sides: [V[], number][] = long ? [[[top[0], top[1], R1, R0], 0.82], [[top[1], top[2], R1], 0.7], [[top[3], top[0], R0], 0.9], [[top[2], top[3], R0, R1], 1.08]] : [[[top[0], top[1], R0], 0.86], [[top[3], top[0], R0, R1], 1.1], [[top[1], top[2], R1, R0], 0.84], [[top[2], top[3], R1], 0.98]];
    for (const [pts, k] of sides) out.push(poly(pts, mul(c, k), `stroke="${mul(c, k)}" stroke-width=".4"`));
  };
  sorted.forEach(box);
  const pad = 16, bx0 = Math.min(...all.map((p) => p[0])) - pad, bx1 = Math.max(...all.map((p) => p[0])) + pad, by0 = Math.min(...all.map((p) => p[1])) - pad, by1 = Math.max(...all.map((p) => p[1])) + pad;
  // กรอบภาพ 16:8 ครอบอาคาร
  let w = bx1 - bx0, h = by1 - by0; const mx = (bx0 + bx1) / 2, my = (by0 + by1) / 2;
  if (w / h < 2) w = h * 2; else h = w / 2;
  const u = w / 100, tree = (x: number, y: number, s: number) => `<ellipse cx="${mx + x * u}" cy="${my + y * u}" rx="${s * 1.1 * u}" ry="${s * 0.4 * u}" fill="rgba(30,45,30,.16)"/><circle cx="${mx + x * u}" cy="${my + (y - s) * u}" r="${s * u}" fill="${mul('#5f9150', 1)}"/><circle cx="${mx + (x - s * 0.3) * u}" cy="${my + (y - s * 1.3) * u}" r="${s * 0.6 * u}" fill="${mul('#7bab62', 1)}"/>`;
  return `<svg viewBox="${mx - w / 2} ${my - h / 2} ${w} ${h}" role="img" aria-label="ภาพวาด${b.name.replace(/[<>&"]/g, '')}"><defs><linearGradient id="hsky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${night ? '#0b1430' : '#cfe3ee'}"/><stop offset=".62" stop-color="${night ? '#263655' : '#eaf1ea'}"/><stop offset=".63" stop-color="${night ? '#20362a' : '#cfe0b8'}"/><stop offset="1" stop-color="${night ? '#182a20' : '#b9d19c'}"/></linearGradient></defs><rect x="${mx - w / 2}" y="${my - h / 2}" width="${w}" height="${h}" fill="url(#hsky)"/>${tree(-44, 8, 3.4)}${tree(-37, 13, 2.6)}${tree(43, 7, 3)}${out.join('')}${tree(38, 19, 3.6)}${tree(-41, 21, 3.8)}</svg>`;
}
