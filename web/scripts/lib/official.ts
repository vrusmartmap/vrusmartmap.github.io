/**
 * พิกัดอาคารจากแผนที่ทางการของมหาวิทยาลัย (map.vru.ac.th อ่าน 22 ธ.ค. 2569) → data/vrumap/official-map-2569.csv
 * ใช้ 2 อย่าง: พิกัดปลายทางของปุ่มนำทาง และ fit affine แผนผัง (pt) → lat/lng
 */
import { readFileSync } from 'node:fs';
import { parseCsv } from './csv.ts';
import type { PdfBuilding } from './plan.ts';

const FILE = new URL('../../data/vrumap/official-map-2569.csv', import.meta.url);
/** พิกัดในแหล่งทางการที่ไม่ใช้ fit: 26/27 ขัดกับหมุดและรูปในหน้าเดียวกัน, 34 ซ้ำกับ 33 */
export const GPS_CONFLICT = [26, 27, 34];
const LAT0 = 14.1337, LNG0 = 100.6115, KY = 110574, KX = 111320 * Math.cos((LAT0 * Math.PI) / 180);

export function readOfficial(): Map<number, [number, number]> {
  return new Map(parseCsv(readFileSync(FILE, 'utf8')).slice(1).filter((r) => r.length >= 5).map((r) => [+r[0], [+r[3], +r[4]]]));
}
const center = (b: PdfBuilding): [number, number] => {
  const x0 = Math.min(...b[4].map((r) => r[0])), x1 = Math.max(...b[4].map((r) => r[0] + r[2])), y0 = Math.min(...b[4].map((r) => r[1])), y1 = Math.max(...b[4].map((r) => r[1] + r[3]));
  return [(x0 + x1) / 2, (y0 + y1) / 2];
};
/** least squares 3 ตัวแปร: v ≈ a·x + b·y + c */
function lsq(P: [number, number][], v: number[]): [number, number, number] {
  const A = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]];
  P.forEach(([x, y], i) => { const r = [x, y, 1]; for (let j = 0; j < 3; j++) { for (let k = 0; k < 3; k++) A[j][k] += r[j] * r[k]; A[j][3] += r[j] * v[i]; } });
  for (let i = 0; i < 3; i++) { const p = A[i][i]; for (let k = i; k < 4; k++) A[i][k] /= p; for (let j = 0; j < 3; j++) if (j !== i) { const f = A[j][i]; for (let k = i; k < 4; k++) A[j][k] -= f * A[i][k]; } }
  return [A[0][3], A[1][3], A[2][3]];
}

export interface Geo { /** lat = la·x + lb·y + lc, lng = ga·x + gb·y + gc */ lat: number[]; lng: number[]; /** ปลายทางนำทาง [lat, lng] ตามเลขอาคาร */ at: Record<number, [number, number]>; /** ระยะคลาด (ม.) ของแต่ละอาคาร */ err: Record<number, number>; median: number }
export function gpsFit(B: PdfBuilding[], off: Map<number, [number, number]>): Geo {
  let use = B.filter((b) => off.has(b[0]) && !GPS_CONFLICT.includes(b[0]));
  let mx: number[] = [], my: number[] = [];
  const err = (b: PdfBuilding) => { const [x, y] = center(b), o = off.get(b[0])!; return Math.hypot(mx[0] * x + mx[1] * y + mx[2] - (o[1] - LNG0) * KX, my[0] * x + my[1] * y + my[2] - (o[0] - LAT0) * KY); };
  for (let i = 0; i < 6; i++) {
    const P = use.map(center);
    mx = lsq(P, use.map((b) => (off.get(b[0])![1] - LNG0) * KX)); my = lsq(P, use.map((b) => (off.get(b[0])![0] - LAT0) * KY));
    const next = use.filter((b) => err(b) < 25); if (next.length === use.length) break; use = next;
  }
  const lat = [my[0] / KY, my[1] / KY, my[2] / KY + LAT0], lng = [mx[0] / KX, mx[1] / KX, mx[2] / KX + LNG0];
  const e: Record<number, number> = {}, at: Record<number, [number, number]> = {};
  const r6 = (v: number) => Math.round(v * 1e6) / 1e6;
  for (const b of B) {
    const [x, y] = center(b), o = off.get(b[0]);
    if (o) e[b[0]] = Math.round(err(b));
    // ใช้พิกัดทางการเมื่อสอดคล้องกับแผนผัง ไม่งั้นคำนวณจากแผนผัง
    at[b[0]] = o && err(b) < 40 && !GPS_CONFLICT.includes(b[0]) ? [r6(o[0]), r6(o[1])] : [r6(lat[0] * x + lat[1] * y + lat[2]), r6(lng[0] * x + lng[1] * y + lng[2])];
  }
  const s = Object.values(e).sort((a, b) => a - b);
  return { lat, lng, at, err: e, median: s[s.length >> 1] };
}
