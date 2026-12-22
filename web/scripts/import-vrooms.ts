/**
 * นำเข้าห้องจากระบบจองห้อง V Rooms ของมหาวิทยาลัย → src/data/vrooms.json
 *   npx tsx scripts/import-vrooms.ts [data/vrooms/<ไฟล์>.csv]   (ค่าเริ่มต้น: ไฟล์ล่าสุดในโฟลเดอร์)
 * ไฟล์ CSV ตัดชื่อเจ้าหน้าที่ผู้ดูแลห้องออกแล้ว (ได้รับอนุญาตจากเจ้าหน้าที่ 15 ธ.ค. 2569) — ห้ามใส่คอลัมน์ชื่อบุคคลกลับเข้ามา
 * - จับคู่ชื่ออาคาร V Rooms → รหัสอาคารแผนผังใหม่ (BUILDING) · ไม่มีในตาราง = ข้าม + แจ้งในรายงาน
 * - ชั้นอนุมานจากรูปแบบเลขห้อง (floorInferred) · อ่านไม่ออก = 0 (ไม่ทราบชั้น)
 * - สถานะ Cancelled ไม่ขึ้นเว็บ · Maintenance ขึ้นพร้อมหมายเหตุ
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseCsv } from './lib/csv.ts';
import type { Room, RoomType } from '../src/types.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIR = join(ROOT, 'data/vrooms');

/** ชื่ออาคารใน V Rooms → [รหัสอาคาร, หมายเหตุเมื่อจับคู่ไม่แน่ชัด] */
const BUILDING: Record<string, [string, string?] | null> = {
  'อาคาร 100 ปี สมเด็จพระศรีนครินทร์': ['B02'],
  'อาคารเรียนรวมสังคมศาสตร์': ['B33'],
  'อาคารเรียนรวมวิทยาศาสตร์': ['B29'],
  'อาคารคณะเทคโนโลยีอุตสาหกรรม': ['B39', 'V Rooms ไม่แยกอาคาร B38/B39'],
  'อาคารคณะวิทยาการจัดการ': ['B28'],
  'อาคารคณะมนุษยศาสตร์และสังคมศาสตร์': ['B32'],
  'อาคารศูนย์วิทยาศาสตร์': ['B13'],
  'อาคารส่งเสริมการเรียนรู้': ['B08'], // ห้อง สสร.904 อยู่ชั้น 9 และรูปอาคารสูง ~10 ชั้น,
  'อาคารคณะเทคโนโลยีการเกษตร': ['B15', 'V Rooms ไม่แยกอาคาร B14/B15'],
  'อาคาร 75 ปี วไลยอลงกรณ์': ['B12'],
  'อาคารคณะครุศาสตร์': ['B17'],
  'อาคารคหกรรมศาสตร์': ['B25'],
  'อาคารคณะวิทยาศาสตร์และเทคโนโลยี': ['B19'],
  'อาคารสำนักวิทยบริการและเทคโนโลยีสารสนเทศ': ['B31'],
  'อาคารโครงการอนุรักษ์พันธุกรรมพืช': ['B54', 'V Rooms ไม่แยกอาคาร B53/B54'],
  'อาคาร 50 ปี ในพระบรมราชูปถัมภ์': ['B58'],
  'หอประชุมวไลยอลงกรณ์': ['B09'],
  'อาคารปฏิบัติการด้านธุรกิจบริการ': ['B07'],
  'อาคาร 60 ปี เพชรบุรีวิทยาลงกรณ์': ['B24'],
  'อาคารปฏิบัติการจัดการขยะชุมชน': ['B06'],
  'เรือนไทย วไลยอลงกรณ์ฯ': ['B36'],
  'สนามกีฬา , โรงยิม , ลานกิจกรรม/วัฒนธรรม': null, // หลายสถานที่รวมกัน ไม่รู้ว่าอาคารไหน
};

/** อาคารที่ปิดการจองในระบบทั้งหลัง แต่ห้องยังใช้เรียนจริง → นำ Cancelled เข้ามาด้วย (เจ้าของโค้ดยืนยัน 15 ธ.ค. 2569) */
const KEEP_CANCELLED: Record<string, string> = {
  'อาคารคณะครุศาสตร์': 'ปิดการจองในระบบ V Rooms (ห้องยังใช้งาน)',
};

/** ห้องที่ V Rooms จัดกลุ่มรวม (สนามกีฬา/โรงยิม/ลาน) → จับคู่รายห้อง · null = ยังไม่รู้ว่าที่ไหน */
const ROOM_BUILDING: Record<string, string | null> = {
  'R2-forecourt': 'B09', // ลานด้านหน้าหอประชุมวไลยอลงกรณ์
  'R27': 'B11', // โรงยิมเนเซียม 1
  'R29': 'B57', // สนามกีฬากลาง (หลังมอ) — เจ้าของโค้ดยืนยัน
  'R28': null, // โรงยิมเนเซียม 3 — แผนผังมียิม 1 (B11), ยิม 2 (B42) ยังไม่รู้ว่ายิม 3 คือหลังไหน
};

/**
 * V Rooms บอกแค่ชื่อคณะ แต่รหัสห้องบอกหลังได้ (หลักฐานจากรูปอาคารใน map.vru.ac.th 22 ธ.ค. 2569):
 * - ป้ายหน้า B17 เขียน "อาคาร ๗" และเห็นเลขห้อง 7104 → 7xxx = B17, 6xxx = B16 · ป้ายบน B32 "อาคาร ๘" → 8xxx
 * - ก101–ก404 มี 4 ชั้น = B14 (อาคารปฏิบัติการเทคโนโลยีการเกษตร สูง 4 ชั้น) ส่วน B15 เป็นอาคารชั้นเดียว
 * - ป1xxx–ป4xxx = โรงปฏิบัติการ 4 หลังของ B38 · R42/R43 ชื่อห้องระบุอาคารศูนย์ประสานงานฯ = B53
 */
const BY_CODE: [string, RegExp, string][] = [
  ['B17', /^6\d{3}$/, 'B16'], ['B17', /^7\d{3}$/, 'B17'], ['B15', /^ก\.?\s?\d{3}$/, 'B14'], ['B39', /^ป\d{4}$/, 'B38'], ['B39', /^9\d{3}$/, 'B39'], ['B54', /^R4[23]$/, 'B53'], ['B54', /^R45$/, 'B54'],
];
/** ชั้นที่รู้จากแหล่งอื่นในเว็บ: ห้องประชุมผู้บริหาร (บริการ B02 ชั้น 3), Inspiration Lab (B31 ชั้น 2), Learning Space (ARIT004–006 อยู่ชั้น 1) */
const KNOWN_FLOOR: Record<string, number> = { RVIP01: 3, RVIP02: 3, RVIP03: 3, ARIT002: 2, ARIT025: 1 };

/** จำนวนชั้นจากแผนผัง: อาคารชั้นเดียวให้ห้องอยู่ชั้น 1 */
const PLAN_FLOORS = new Map<string, number>((JSON.parse(readFileSync(join(ROOT, 'src/data/plan.json'), 'utf8')).B as [number, string, string, number][])
  .map(([n, , , f]) => [n > 100 ? 'U' + (n - 100) : 'B' + String(n).padStart(2, '0'), f]));

const TYPE: Record<string, RoomType> = {
  'ห้องเรียน': 'ห้องเรียน', 'ห้องประชุม': 'ห้องประชุม',
  'ห้องปฏิบัติการคอมพิวเตอร์': 'แล็บ', 'ห้องปฏิบัติการวิทยาศาสตร์': 'แล็บ', 'ห้องปฏิบัติการอื่นๆ': 'แล็บ',
};

/** เลขห้องรูปแบบป้ายจริง: "SCC 2201" = "SCC2 201" · "8203 - 1" = "8203-1" */
export function canonRoom(s: string): string {
  let v = s.trim().replace(/\s*-\s*/g, '-').replace(/\s+/g, ' ');
  const scc = v.match(/^SCC ?2(\d)(\d{2})$/i);
  if (scc) v = `SCC2 ${scc[1]}${scc[2]}`;
  return v;
}

/** ชั้นจากเลขห้อง · 0 = อ่านไม่ออก */
export function floorOf(code: string, bId: string, name = ''): number {
  const c = code.toUpperCase();
  let m: RegExpMatchArray | null;
  if ((m = name.match(/ชั้น\s?(\d{1,2})(?!\d)/))) return +m[1];
  if ((m = name.match(/15-(\d)GS/i))) return +m[1];
  if ((m = c.match(/F(\d)$/))) return +m[1]; // SCCF1, SLBF1 = โถงชั้น 1
  // ทั้งอาคาร/ลาน/สนามที่จองเป็นสถานที่เดียว → ทางเข้าชั้น 1
  if (['R2', 'R2-FORECOURT', 'R27', 'R29', 'R48', 'R44'].includes(c)) return 1;
  if ((m = c.match(/^15-(\d{2})(\d{2})$/))) return +m[1];
  if ((m = c.match(/^15-(\d)[0-9A-Z]{2,3}$/))) return +m[1];
  if ((m = c.match(/^SCC2 (\d)\d{2}$/))) return +m[1];
  if ((m = c.match(/^สสร\.?\s?(\d{1,2})\d{2}$/))) return +m[1];
  if ((m = c.match(/^(?:IT|MS|ศว\.?|ก\.?)\s?(\d)\d{2}$/))) return +m[1];
  if ((m = c.match(/^LC(\d{1,2})\d{2}$/))) return +m[1];
  if ((m = c.match(/^SLB ?(\d)\d{2}$/))) return +m[1];
  if ((m = c.match(/^ป\d(\d)\d{2}$/))) return +m[1];
  // อาคารคณะใช้เลข 4 หลัก: หลักแรก = เลขอาคารของคณะ, หลักสอง = ชั้น (8203 → ชั้น 2)
  if (['B16', 'B17', 'B19', 'B32', 'B39'].includes(bId) && (m = c.match(/^(?:HUSO )?[5-9](\d)\d{2}(?:-\d)?$/))) return +m[1];
  return 0;
}

const files = readdirSync(DIR).filter((f) => f.endsWith('.csv')).sort();
const file = process.argv[2] ?? join(DIR, files.at(-1)!);
const rows = parseCsv(readFileSync(file, 'utf8'));
const head = rows.shift()!;
const col = (n: string) => { const i = head.indexOf(n); if (i < 0) throw new Error(`ไม่พบคอลัมน์ "${n}" ใน ${file}`); return i; };
const C = { code: col('รหัสห้อง'), name: col('ชื่อห้อง'), det: col('รายละเอียด'), bld: col('อาคาร'), type: col('ประเภท'), cap: col('ความจุ'), st: col('สถานะ') };

const out = new Map<string, Room>();
const rep = { total: rows.length, cancelled: 0, unmapped: new Map<string, number>(), dup: [] as string[], noFloor: 0, byB: new Map<string, number>() };
for (const r of rows) {
  const name = r[C.bld]?.trim() ?? '';
  const keep = KEEP_CANCELLED[name];
  if (r[C.st] === 'Cancelled' && !keep) { rep.cancelled++; continue; }
  const code0 = r[C.code].trim();
  const map: [string, string?] | null | undefined = code0 in ROOM_BUILDING ? (ROOM_BUILDING[code0] ? [ROOM_BUILDING[code0]!] : null) : BUILDING[name];
  if (!map) { rep.unmapped.set(`${name} / ${code0} ${r[C.name]}`, (rep.unmapped.get(`${name} / ${code0} ${r[C.name]}`) ?? 0) + 1); continue; }
  const hit = BY_CODE.find(([b, re]) => b === map[0] && re.test(canonRoom(code0)));
  const [bId, mapNote0]: [string, string?] = hit ? [hit[2]] : map;
  const mapNote = [r[C.st] === 'Cancelled' ? keep : '', mapNote0].filter(Boolean).join(' · ');
  const roomNumber = canonRoom(r[C.code]);
  const id = `${bId}:${roomNumber}`;
  if (out.has(id)) { rep.dup.push(`${r[C.code]} (= ${roomNumber})`); continue; }
  const floor = KNOWN_FLOOR[roomNumber] || floorOf(roomNumber, bId, r[C.name] ?? '') || (PLAN_FLOORS.get(bId) === 1 ? 1 : 0);
  const bookingId = /^(ARIT|RVIP|R\d|FMSCA|SCCF|AGRI|\d{7})/i.test(roomNumber);
  if (!floor) rep.noFloor++;
  const label = [r[C.name], r[C.det]].map((s) => s?.trim()).filter((s) => s && s !== '-' && s !== roomNumber).join(' · ');
  out.set(id, {
    id, roomNumber, buildingId: bId, floor,
    type: TYPE[r[C.type]] ?? 'อื่น ๆ',
    note: [bookingId ? 'รหัสในระบบจองห้อง (อาจไม่ตรงป้ายหน้าห้อง)' : '', label, r[C.st] === 'Maintenance' ? 'ปิดปรับปรุง (ตามระบบจองห้อง)' : '', mapNote].filter(Boolean).join(' · ') || null,
    verified: false,
    src: 'vrooms', capacity: /^[01]\s*-\s*([01]|max)$/i.test(r[C.cap] ?? '') ? null : r[C.cap]?.replace(/^(\d+)\s*-\s*\1$/, '$1').replace(/\s*-\s*/, '–') || null, floorInferred: floor > 0,
  });
  rep.byB.set(bId, (rep.byB.get(bId) ?? 0) + 1);
}

const list = [...out.values()].sort((a, b) => a.buildingId.localeCompare(b.buildingId) || a.floor - b.floor || a.roomNumber.localeCompare(b.roomNumber, 'th'));
writeFileSync(join(ROOT, 'src/data/vrooms.json'), JSON.stringify({ source: basename(file), rooms: list }, null, 1) + '\n');
console.log(`V Rooms ${basename(file)}: ${rep.total} แถว → ขึ้นเว็บ ${list.length} ห้อง ใน ${rep.byB.size} อาคาร`);
console.log(`  ไม่ขึ้นเว็บ: Cancelled ${rep.cancelled} · ซ้ำ ${rep.dup.length} · อาคารจับคู่ไม่ได้ ${[...rep.unmapped.values()].reduce((a, b) => a + b, 0)}`);
for (const [n, c] of rep.unmapped) console.log(`    - "${n}" ${c} ห้อง (เพิ่มใน BUILDING ถ้ารู้ว่าอาคารไหน)`);
if (rep.dup.length) console.log(`    - ซ้ำ: ${rep.dup.join(', ')}`);
console.log(`  ชั้นอ่านจากเลขห้องไม่ได้ ${rep.noFloor} ห้อง (แสดง "ชั้นรอตรวจ")`);
console.log('  ' + [...rep.byB].map(([b, c]) => `${b} ${c}`).join(' · '));
