/**
 * ตรวจข้อมูลก่อนขึ้นเว็บ (รันใน CI ก่อน build): npm run data:check
 * ข้อผิดพลาด (ERROR) = หยุด deploy · คำเตือน (WARN) = แสดงให้ทีมไปตรวจหน้างาน
 */
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BLDGS, byCode } from '../src/catalog.ts';
import { TASKS } from '../src/data/services.ts';
import { FLOORS_RAISED, roomSources } from '../src/catalog.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const errors: string[] = [];
const warns: string[] = [];
const err = (m: string) => errors.push(m);
const warn = (m: string) => warns.push(m);
const key = (s: string) => s.toLowerCase().replace(/[‐-―−_.\s-]/g, '');

// 1) ข้อมูลส่วนตัวต้องไม่หลุดขึ้นเว็บ: ไฟล์ข้อมูลที่ build เข้าเว็บและ CSV ของ V Rooms ห้ามมีชื่อบุคคล
const PERSON = /(^|[\s,"(])(นาย|นางสาว|นาง|ดร\.|ผศ\.|รศ\.)\s?[ก-๙]{2,}/;
const dataFiles = [
  ...readdirSync(join(ROOT, 'src/data')).filter((f) => f.endsWith('.json')).map((f) => join(ROOT, 'src/data', f)),
  ...readdirSync(join(ROOT, 'data/vrooms')).filter((f) => f.endsWith('.csv')).map((f) => join(ROOT, 'data/vrooms', f)),
];
for (const f of dataFiles) {
  const lines = readFileSync(f, 'utf8').split('\n');
  lines.forEach((l, i) => { if (PERSON.test(l)) err(`${f.slice(ROOT.length + 1)}:${i + 1} มีชื่อบุคคล: ${l.trim().slice(0, 80)}`); });
}

// 2) ห้อง: เลขห้องไม่ว่าง ชั้นไม่ติดลบ ไม่เกินจำนวนชั้นอาคารมากเกินไป และเลขห้องไม่ซ้ำข้ามอาคาร
const owner = new Map<string, string>();
let rooms = 0, noFloor = 0;
for (const b of BLDGS) for (const r of b.rooms) {
  rooms++;
  if (!r.roomNumber.trim()) err(`${b.code}: ห้องไม่มีเลขห้อง`);
  if (!byCode.has(r.buildingId)) err(`${r.roomNumber}: รหัสอาคาร ${r.buildingId} ไม่มีในแผนผัง`);
  if (!Number.isInteger(r.floor) || r.floor < 0) err(`${b.code} ${r.roomNumber}: ชั้น ${r.floor} ไม่ถูกต้อง`);
  if (!r.floor) noFloor++;
  else if (r.floor > b.floors) warn(`${b.code} ${r.roomNumber}: ชั้น ${r.floor} สูงกว่าจำนวนชั้นอาคาร (${b.floors}) — ตรวจจำนวนชั้นหรือเลขห้อง`);
  const k = key(r.roomNumber), o = owner.get(k);
  if (o && o !== b.code) warn(`เลขห้อง ${r.roomNumber} อยู่ทั้ง ${o} และ ${b.code} — ค้นหาจะได้ 2 ผล`);
  owner.set(k, b.code);
}

for (const f of FLOORS_RAISED) warn(`${f.code}: แผนผังบอก ${f.from} ชั้น แต่มีเลขห้องถึงชั้น ${f.to} — เว็บแสดง ${f.to} ชั้น (ประมาณ) ให้ทีมนับชั้นจริง`);

// 3) งานที่ค้นหา (TASKS) ต้องชี้ไปอาคารที่มีอยู่
for (const t of TASKS) if (!BLDGS.some((b) => b.num === t.b)) err(`งาน "${t.l}" ชี้ไปอาคารเลข ${t.b} ที่ไม่มีในแผนผัง`);

const bySrc = { sheet: 0, field: 0, vrooms: 0, both: 0 };
for (const b of BLDGS) for (const r of b.rooms) {
  const s = roomSources(r);
  if (s.includes('sheet')) bySrc.sheet++;
  else if (s.includes('field') && s.includes('vrooms')) bySrc.both++;
  else if (s.includes('field')) bySrc.field++;
  else if (s.includes('vrooms')) bySrc.vrooms++;
}
const withRooms = BLDGS.filter((b) => b.rooms.length).length;
console.log(`ห้องทั้งหมด ${rooms} ใน ${withRooms}/${BLDGS.length} อาคาร · ตรวจแล้ว ${bySrc.sheet} · ป้ายตรง V Rooms ${bySrc.both} · ป้ายอย่างเดียว ${bySrc.field} · V Rooms อย่างเดียว ${bySrc.vrooms} · ไม่ทราบชั้น ${noFloor}`);
for (const w of warns) console.log('WARN  ' + w);
for (const e of errors) console.log('ERROR ' + e);
console.log(`${errors.length} ข้อผิดพลาด, ${warns.length} คำเตือน`);
if (errors.length) process.exit(1);
