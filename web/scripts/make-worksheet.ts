/**
 * แผนที่สำหรับขีดแก้/ออกแบบ (npm run worksheet [-- โฟลเดอร์ปลายทาง])
 *   แผนที่ขีดแก้.html  A4 4 หน้า: ภาพรวม + 3 โซน มีเลขถนน R / แหล่งน้ำ W / รหัสอาคาร / ตารางพิกัด
 *   แผนที่ต้นแบบ.svg   แยกเลเยอร์ (น้ำ ถนน อาคาร ป้าย) เปิดใน Figma / Illustrator / Canva ได้
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { BLDGS, MAP, type Pt } from '../src/catalog.ts';
import { CATS, ZONES, type ZoneNum } from '../src/data/services.ts';

const out = resolve(process.argv[2] ?? '../checklist'); mkdirSync(out, { recursive: true });
const P = (p: Pt[]) => p.map((q) => q.join()).join(' ');
const polys = (ps: Pt[][], fill: string, ex = '') => ps.map((p) => `<polygon points="${P(p)}" fill="${fill}" ${ex}/>`).join('');
const mid = (p: Pt[]): Pt => { // จุดกึ่งกลางตามความยาวเส้น
  const L = p.slice(1).map((q, i) => Math.hypot(q[0] - p[i][0], q[1] - p[i][1])); let t = L.reduce((a, b) => a + b, 0) / 2;
  for (let i = 0; i < L.length; i++) { if (t <= L[i]) return [p[i][0] + ((p[i + 1][0] - p[i][0]) * t) / L[i], p[i][1] + ((p[i + 1][1] - p[i][1]) * t) / L[i]]; t -= L[i]; }
  return p[0];
};
const cen = (p: Pt[]): Pt => [(Math.min(...p.map((q) => q[0])) + Math.max(...p.map((q) => q[0]))) / 2, (Math.min(...p.map((q) => q[1])) + Math.max(...p.map((q) => q[1]))) / 2];
const chip = ([x, y]: Pt, t: string, bg: string, s: number) => `<g transform="translate(${x} ${y}) scale(${s})"><rect x="${-t.length * 3.1 - 2}" y="-5.5" width="${t.length * 6.2 + 4}" height="11" rx="3" fill="${bg}" stroke="#fff" stroke-width="1"/><text text-anchor="middle" y="3.6" font-size="10" font-weight="700" fill="#fff">${t}</text></g>`;

function layers(s: number, codes: boolean): string {
  const st = MAP.stadium;
  return `<g id="พื้นที่เขียว">${polys(MAP.field, '#e6efd6')}${polys(MAP.garden, '#dbe9c6')}${polys(MAP.forest, '#cfe0c0')}</g><g id="ลานจอดรถ">${polys(MAP.parking, '#e3e4e6')}</g>
<g id="แหล่งน้ำ">${polys(MAP.water, '#c3e2f1', 'stroke="#4d9dc0" stroke-width="1"')}</g>
<g id="สนาม">${MAP.courts.map(([x, y, w, h]) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#bfe0d0" stroke="#5fa48a" stroke-width=".7"/>`).join('')}<rect x="${st.cx - st.L / 2}" y="${st.cy - st.W / 2}" width="${st.L}" height="${st.W}" rx="${st.W / 2}" fill="#ecc7b8" stroke="#c9694f"/></g>
<g id="ถนน" fill="none" stroke-linecap="round" stroke-linejoin="round">${MAP.roads.map(([w, p]) => `<polyline points="${P(p)}" stroke="#777" stroke-width="${w + 1.6}"/>`).join('')}${MAP.roads.map(([w, p]) => `<polyline points="${P(p)}" stroke="#fff" stroke-width="${w}"/>`).join('')}${MAP.roads.filter((r) => r[2]).map(([, p]) => `<polyline points="${P(p)}" stroke="#e2571c" stroke-width="1.6" stroke-dasharray="4 5"/>`).join('')}</g>
<g id="อาคาร">${BLDGS.map((b) => `<g id="${b.code}">${b.rects.map(([x, y, w, h, , r]) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#fff"${r ? ` transform="rotate(${r} ${x + w / 2} ${y + h / 2})"` : ''}/><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${CATS[b.cat].c}" fill-opacity=".32" stroke="#333" stroke-width=".8"${r ? ` transform="rotate(${r} ${x + w / 2} ${y + h / 2})"` : ''}/>`).join('')}</g>`).join('')}</g>
<g id="รหัสอาคาร" font-weight="700" text-anchor="middle">${BLDGS.map((b) => `<text x="${b.kind === 'houses' ? 470 : b.cx}" y="${(b.kind === 'houses' ? 1987 : b.cy) + 4 * s}" font-size="${11 * s}" stroke="#fff" stroke-width="${2.6 * s}" paint-order="stroke" fill="#111">${b.code}</text>`).join('')}</g>
${codes ? `<g id="เลขแหล่งน้ำ">${MAP.water.map((p, i) => chip(cen(p), 'W' + (i + 1), '#1f7ba6', s)).join('')}</g><g id="เลขถนน">${MAP.roads.map((r, i) => chip(mid(r[1]), 'R' + (i + 1), r[2] ? '#e2571c' : '#555', s * 0.72)).join('')}</g>` : ''}`;
}
const grid = (y0: number, y1: number) => { // ช่องละ 100 pt (~70 × 76 ม.)
  let g = ''; for (let x = 50; x <= 650; x += 100) g += `<line x1="${x}" x2="${x}" y1="${y0}" y2="${y1}"/>`; for (let y = Math.ceil(y0 / 100) * 100; y <= y1; y += 100) g += `<line x1="40" x2="650" y1="${y}" y2="${y}"/>`;
  let t = ''; for (let i = 0; i < 6; i++) t += `<text x="${100 + i * 100}" y="${y0 + 11}">${'ABCDEF'[i]}</text>`; for (let y = Math.floor(y0 / 100) * 100; y < y1; y += 100) { const c = Math.max(y0 + 22, y + 54); if (c < y1) t += `<text x="46" y="${c}">${y / 100 - 1}</text>`; }
  return `<g stroke="#000" stroke-opacity=".16" stroke-width=".6" stroke-dasharray="2 3">${g}</g><g font-size="11" font-weight="700" fill="#b0451a" text-anchor="middle">${t}</g>`;
};
const HWY = '<rect x="0" y="137" width="700" height="68" fill="#bbb"/><text x="337" y="176" text-anchor="middle" font-size="13" fill="#333">ถนนพหลโยธิน (ทิศตะวันออก ↑ · ทิศเหนืออยู่ซ้ายมือ ←)</text>';
const svg = (y0: number, y1: number, s: number, codes: boolean, st = '') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="36 ${y0} 618 ${y1 - y0}" font-family="'Leelawadee UI','Sarabun',sans-serif" style="${st}"><rect x="36" y="${y0}" width="618" height="${y1 - y0}" fill="#fbfbf7"/>${HWY}${layers(s, codes)}${grid(y0, y1)}</svg>`;
writeFileSync(join(out, 'แผนที่ต้นแบบ.svg'), svg(130, 2085, 1, false));

const SPAN: Record<ZoneNum, [number, number]> = { 1: [130, 800], 2: [740, 1410], 3: [1390, 2080] };
const names = (z: ZoneNum) => BLDGS.filter((b) => b.zone === z).map((b) => `<b>${b.code}</b> ${b.name.replace(/</g, '&lt;')}`).join(' · ');
const legend = '<p class="lg"><b class="r">R</b> เลขถนน · <b class="o">R</b> ถนนเส้นประส้ม = เห็นไม่ชัด ช่วยยืนยัน · <b class="w">W</b> เลขแหล่งน้ำ · ช่องตาราง ≈ 70 × 76 ม. เรียกตำแหน่งแบบ “C5”</p>';
writeFileSync(join(out, 'แผนที่ขีดแก้.html'), `<!doctype html><html lang="th"><meta charset="utf-8"><title>แผนที่ขีดแก้ VRU Smart Map</title><style>@page{size:A4;margin:9mm}*{margin:0;box-sizing:border-box}body{font:11px/1.5 'Leelawadee UI','Sarabun',sans-serif;color:#18191d;-webkit-print-color-adjust:exact;print-color-adjust:exact}.pg{height:278mm;break-after:page;display:flex;flex-direction:column;gap:2mm}.pg:last-child{break-after:auto}h1{font-size:17px}.lg b{color:#fff;border-radius:3px;padding:0 4px}.r{background:#555}.o{background:#e2571c}.w{background:#1f7ba6}svg{display:block;border:1px solid #999}.nm{font-size:8.6px;line-height:1.45}.two{display:flex;gap:6mm;flex:1;min-height:0}.how{flex:1;font-size:13px;line-height:1.8}.how h2{font-size:15px;margin:10px 0 2px}.how .ln{border-bottom:1px solid #999;height:8.4mm}</style>
<div class="pg"><h1>แผนที่ VRU ฉบับปัจจุบัน — ภาพรวม</h1><div class="two">${svg(130, 2085, 1.5, false, 'height:262mm;width:auto;flex:none')}<div class="how"><h2>ทิศ</h2>บน = ตะวันออก (ถนนพหลโยธิน)<br>ซ้าย = เหนือ · ขวา = ใต้<br>ล่าง = ตะวันตก<h2>วิธีกำกับ</h2>ดู 3 หน้าถัดไป แล้วบอกตามเลข เช่น<br>• “R12 ไม่มีจริง”<br>• “R30 ต้องต่อไปถึง B17”<br>• “W4 แห้งแล้ว / W2 กว้างไปทางขวาอีก”<br>• “ช่อง C5 มีซอยเพิ่ม” แล้ววาดเส้น<br>ถ่ายรูปกระดาษที่ขีดส่งมาก็ได้<h2>ถนนที่ต้องยืนยัน</h2>${MAP.roads.map((r, i) => (r[2] ? 'R' + (i + 1) : '')).filter(Boolean).join(', ')}<h2>บันทึก</h2>${'<div class="ln"></div>'.repeat(14)}</div></div></div>
${([1, 2, 3] as ZoneNum[]).map((z) => `<div class="pg"><h1>โซน ${z} · ${ZONES[z].name}</h1>${legend}${svg(...SPAN[z], 0.92, true, 'width:100%')}<p class="nm">${names(z)}</p></div>`).join('')}</html>`);
console.log(`เขียนแผนที่ → ${out} · ถนน ${MAP.roads.length} · แหล่งน้ำ ${MAP.water.length}`);
