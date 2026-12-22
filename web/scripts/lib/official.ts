/**
 * พิกัดอาคารจากแผนที่ทางการของมหาวิทยาลัย (map.vru.ac.th อ่าน 22 ธ.ค. 2569) → data/vrumap/official-map-2569.csv
 * ใช้ 2 อย่าง: พิกัดปลายทางของปุ่มนำทาง และตรวจความคลาดของกรอบพิกัด
 */
import { readFileSync } from 'node:fs';
import { parseCsv } from './csv.ts';
import type { PdfBuilding } from './plan.ts';

const FILE = new URL('../../data/vrumap/official-map-2569.csv', import.meta.url);
/** พิกัดในแหล่งทางการที่ไม่ใช้ fit: 26/27 ขัดกับหมุดและรูปในหน้าเดียวกัน, 34 ซ้ำกับ 33 */
export const GPS_CONFLICT = [26, 27, 34];
const LAT0 = 14.1337, KY = 110574, KX = 111320 * Math.cos((LAT0 * Math.PI) / 180);

export function readOfficial(): Map<number, [number, number]> {
  return new Map(parseCsv(readFileSync(FILE, 'utf8')).slice(1).filter((r) => r.length >= 5).map((r) => [+r[0], [+r[3], +r[4]]]));
}
/** บ้านพักกระจายทั่วหลังมอ: ป้ายชื่อและปลายทางนำทางใช้กลุ่มใหญ่ด้านล่างสุดของแผนผัง */
const HOUSE_BLOCK = (r: PdfBuilding[4][number]) => r[1] > 1985 && r[0] > 355 && r[0] < 580;
const center = (b: PdfBuilding): [number, number] => {
  const R = b[5] === 'houses' ? b[4].filter(HOUSE_BLOCK) : b[4];
  const x0 = Math.min(...R.map((r) => r[0])), x1 = Math.max(...R.map((r) => r[0] + r[2])), y0 = Math.min(...R.map((r) => r[1])), y1 = Math.max(...R.map((r) => r[1] + r[3]));
  return [(x0 + x1) / 2, (y0 + y1) / 2];
};
export interface Geo { /** lat = la·x + lb·y + lc, lng = ga·x + gb·y + gc */ lat: number[]; lng: number[]; /** ปลายทางนำทาง [lat, lng] ตามเลขอาคาร */ at: Record<number, [number, number]>; /** ระยะคลาด (ม.) ของแต่ละอาคาร */ err: Record<number, number>; median: number }
/**
 * กรอบพิกัดของแผนผัง (pt → องศา) ล็อกไว้ตายตัวตั้งแต่ v0.7 (least squares จากหมุดทางการ) เพราะ v0.8 วัดทุกอย่างบนกรอบนี้
 * ตรวจกับหมุด Google Maps 8 จุด (เซเว่น ไปรษณีย์ B13 B15 B17 B22 B32 B33) ตกบนตัวอาคารทุกจุด — ถ้าเปลี่ยนค่า ต้องวัด aerial.ts ใหม่ทั้งหมด
 */
export const FRAME = { lat: [-0.000006349149047257713, 2.461465856706057e-9, 14.135947455578583], lng: [-1.8719646237106622e-7, -0.0000070150622964534654, 100.61962076790572] };
export function gpsFit(B: PdfBuilding[], off: Map<number, [number, number]>): Geo {
  const { lat, lng } = FRAME;
  const err = (b: PdfBuilding) => { const [x, y] = center(b), o = off.get(b[0])!; return Math.hypot((lng[0] * x + lng[1] * y + lng[2] - o[1]) * KX, (lat[0] * x + lat[1] * y + lat[2] - o[0]) * KY); };
  const e: Record<number, number> = {}, at: Record<number, [number, number]> = {};
  const r6 = (v: number) => Math.round(v * 1e6) / 1e6;
  for (const b of B) {
    const [x, y] = center(b), o = off.get(b[0]);
    if (o) e[b[0]] = Math.round(err(b));
    // ใช้พิกัดทางการเมื่อสอดคล้องกับแผนผัง ไม่งั้นคำนวณจากแผนผัง
    at[b[0]] = o && err(b) < 25 && !GPS_CONFLICT.includes(b[0]) ? [r6(o[0]), r6(o[1])] : [r6(lat[0] * x + lat[1] * y + lat[2]), r6(lng[0] * x + lng[1] * y + lng[2])];
  }
  const s = Object.values(e).sort((a, b) => a - b);
  return { lat, lng, at, err: e, median: s[s.length >> 1] };
}
