/**
 * ใบตรวจหน้างาน (พิมพ์ A4) จากข้อมูลห้องปัจจุบัน แยกตามโซน: npm run checklist → ../checklist/ใบตรวจหน้างาน.html
 * รันใหม่ทุกครั้งที่ข้อมูลเปลี่ยน รายการที่ตรวจแล้วจะหายไปเอง
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BLDGS, FLOORS_RAISED, roomSources, type Bld } from '../src/catalog.ts';
import { ZONES } from '../src/data/services.ts';
import type { Room } from '../src/types.ts';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'checklist');
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const clean = (n: string | null) => (n ?? '').replace(/^รหัสในระบบจองห้อง[^·]*· /, '').replace(/ · V Rooms ไม่แยกอาคาร.*$/, '').replace(/ · ปิดการจอง.*$/, '');

/** งานที่ต้องถามหน้างาน ที่ไม่ใช่รายห้อง */
const EXTRA: Record<string, string[]> = {
  B02: ['ถ่ายป้ายผังชั้น + ป้ายเลขห้อง <b>ชั้น 1–3</b> (ทะเบียน การเงิน — ไม่มีในระบบจองห้อง ปี 1 ใช้มากที่สุด)'],
  B15: ['อาคารสำนักงานคณะคือหลังไหนในกลุ่มนี้ (วงในแผนที่)'],
  B26: ['ตำแหน่งจริง: ☐ ข้างอาคาร B06 (หน้ามอ) ☐ ที่อื่น ______________'],
  B38: ['โรงฝึกงาน ป1–ป4 คือหลังไหนใน 4 หลัง (เรียงจากซ้ายไปขวาในแผนที่ = เหนือไปใต้): ____ / ____ / ____ / ____'],
  B21: ['Tops daily อยู่ที่นี่จริงไหม (Google Maps ปักไว้ใกล้อาคาร 23): ☐ ใช่ ☐ ไม่ใช่ อยู่ที่ ______________'],
  B34: ['อาคาร 34 คือหลังไหนในกลุ่มนี้ (วงในแผนที่)'],
  U13: ['ไปรษณีย์: เข้าจากในมหาวิทยาลัยได้ไหม ☐ ได้ ☐ ไม่ได้ · เวลาเปิด–ปิด ______________ · กี่ชั้น ______'],
  U12: ['7-Eleven: ตำแหน่งในแผนที่ถูกไหม ☐ ถูก ☐ ผิด · เวลาเปิด–ปิด ______________ · เข้าจากในมหาวิทยาลัยได้ไหม ☐ ได้ ☐ ไม่ได้'],
  U5: ['อาคารนี้คือ "ยิมเนเซียม 3" ในระบบจองห้องหรือไม่: ☐ ใช่ ☐ ไม่ใช่ ชื่อจริง ______________'],
  ...Object.fromEntries(['B40', 'B41', 'B47', 'B49', 'B50', 'B51', 'B52'].map((c) => [c, ['นับจำนวนชั้นจริง: ______ ชั้น']])),
};

const blocks = new Map<number, string[]>();
const add = (b: Bld, html: string) => blocks.set(b.zone, [...(blocks.get(b.zone) ?? []), html]);
let nRooms = 0, nSpot = 0;
for (const b of BLDGS) {
  const vr = b.rooms.filter((r) => roomSources(r).includes('vrooms'));
  const unknown = b.rooms.filter((r) => !r.floor);
  const raised = FLOORS_RAISED.find((f) => f.code === b.code);
  // สุ่มตรวจ: ห้องชั้นต่ำสุดและสูงสุดที่ยังไม่มีป้ายยืนยัน
  const cand = vr.filter((r) => r.floor && !roomSources(r).includes('field') && !r.note?.startsWith('รหัสในระบบจองห้อง')).sort((x, y) => x.floor - y.floor);
  const spot: Room[] = cand.length >= 4 ? [cand[0], cand[cand.length - 1]] : cand.slice(0, 1);
  const extra = EXTRA[b.code] ?? [];
  if (!unknown.length && !raised && !spot.length && !extra.length) continue;
  nRooms += unknown.length; nSpot += spot.length;
  let h = `<section><h3><span class="code">${b.code}</span> ${esc(b.name)}</h3>`;
  for (const e of extra) h += `<div class="task">☐ ${e}</div>`;
  if (raised) h += `<div class="task">☐ นับชั้นจริง: <span class="blank"></span> ชั้น <small>(แผนผังเก่าบอก ${raised.from} แต่ระบบจองห้องมีห้องถึงชั้น ${raised.to})</small></div>`;
  if (unknown.length) {
    h += `<table><tr><th>รหัสในระบบ</th><th>ชื่อห้อง</th><th>อยู่ชั้น</th><th>เลขป้ายหน้าห้องจริง</th></tr>`;
    for (const r of unknown) h += `<tr><td class="mono">${esc(r.roomNumber)}</td><td>${esc(clean(r.note).slice(0, 60))}</td><td class="w"></td><td class="w2"></td></tr>`;
    h += '</table>';
  }
  if (spot.length) {
    h += `<div class="spot">สุ่มตรวจว่าป้ายหน้าห้องตรงกับเว็บ:</div><table class="sp"><tr><th>เลขห้อง</th><th>เว็บบอกชั้น</th><th>ผล</th></tr>`;
    for (const r of spot) h += `<tr><td class="mono">${esc(r.roomNumber)}</td><td>${r.floor}</td><td>☐ ตรง ☐ ไม่ตรง: ________</td></tr>`;
    h += '</table>';
  }
  add(b, h + '</section>');
}

const html = `<!doctype html><html lang="th"><meta charset="utf-8"><title>ใบตรวจหน้างาน VRU Smart Map</title>
<style>
@page{size:A4;margin:12mm}body{font-family:'Leelawadee UI','Sarabun',sans-serif;font-size:12.5px;color:#18191d}
h1{font-size:22px;margin:0}h2{font-size:17px;margin:18px 0 6px;padding:6px 10px;background:#18191d;color:#fff;border-radius:6px;break-after:avoid}
.lead{color:#555;margin:4px 0 10px;line-height:1.5}section{border:1px solid #ccc;border-radius:8px;padding:8px 10px;margin:8px 0;break-inside:avoid}
h3{font-size:14px;margin:0 0 6px}.code{background:#ff5a28;color:#fff;border-radius:4px;padding:1px 6px;margin-right:4px}
table{width:100%;border-collapse:collapse;margin-top:4px}th,td{border:1px solid #bbb;padding:4px 6px;text-align:left;vertical-align:top}th{background:#f1efe9;font-size:11.5px}
.mono{font-family:Consolas,monospace;white-space:nowrap}.w{width:60px}.w2{width:150px}.task{margin:4px 0}.blank{display:inline-block;width:60px;border-bottom:1px dotted #333}
.spot{margin-top:6px;font-weight:600}.sp td:nth-child(2){width:80px}.rules{border:2px solid #18191d;border-radius:8px;padding:8px 12px;margin:10px 0;line-height:1.6}
</style>
<h1>ใบตรวจหน้างาน VRU Smart Map</h1>
<p class="lead">ข้อมูลห้องจากระบบจองห้อง V Rooms ของมหาวิทยาลัย (15 ธ.ค. 2569) · ห้องที่ยังไม่รู้ว่าอยู่ชั้นไหน ${nRooms} ห้อง · สุ่มตรวจป้าย ${nSpot} ห้อง · แบ่งทีมตามโซน เดินโซนเดียวจบ</p>
<div class="rules">ทำอย่างไร: เดินไปที่อาคาร → ถามเจ้าหน้าที่/ดูป้ายผังชั้น → กรอกช่องว่าง + ถ่ายรูปป้าย (ชื่อไฟล์ <b>รหัสอาคาร_ป้ายผังชั้นN_1.jpg</b>)<br>
ส่งผล: ถ่ายรูปใบนี้ที่กรอกแล้ว ส่งเข้ากลุ่ม หรือพิมพ์ลงแท็บ "ห้อง" ในชีต · ไม่ต้องถ่ายในห้อง ไม่ถ่ายหน้าคน</div>
${[1, 2, 3].filter((z) => blocks.has(z)).map((z) => `<h2>โซน ${z} · ${ZONES[z as 1 | 2 | 3].name}</h2>${blocks.get(z)!.join('')}`).join('')}
</html>`;
mkdirSync(OUT, { recursive: true });
writeFileSync(join(OUT, 'ใบตรวจหน้างาน.html'), html);
console.log(`เขียน checklist/ใบตรวจหน้างาน.html · ห้องไม่ทราบชั้น ${nRooms} · สุ่มตรวจ ${nSpot} · ${[...blocks].map(([z, l]) => `โซน ${z}: ${l.length} อาคาร`).join(' · ')}`);
