/**
 * QR ชวนลองเว็บ + ทำแบบประเมิน: npx tsx scripts/make-share.ts <โฟลเดอร์ปลายทาง> <ภาพกลางวัน.jpg> <ภาพกลางคืน.jpg>
 *   ได้ line_formal/line_casual.html (1080×1350 ส่งในแชต) · a4_*.html (พิมพ์ติดบอร์ด) · web.html / form.html (QR เดี่ยว 1080×1080) แล้วถ่าย/พิมพ์ด้วย Edge
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import QRCode from 'qrcode';

const [out, day, night] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const WEB = 'https://vrusmartmap.github.io/';
const FORM = readFileSync(new URL('../index.html', import.meta.url), 'utf8').match(/https:\/\/docs\.google\.com\/forms\/[^"]+/)![0];
const img = (p: string) => `data:image/jpeg;base64,${readFileSync(p).toString('base64')}`;
const qr = (u: string) => QRCode.toString(u, { type: 'svg', errorCorrectionLevel: 'M', margin: 4 });
const card = async (n: string, h: string, p: string, u: string) => `<div class="c"><b>${n}</b><h2>${h}</h2><div class="q">${await qr(u)}</div><p>${p}</p></div>`;
const page = (css: string, body: string) => `<!doctype html><html lang="th"><meta charset="utf-8"><link href="https://fonts.googleapis.com/css2?family=Prompt:wght@500;600&family=Sarabun:wght@400;600&display=block" rel="stylesheet"><style>
*{margin:0;box-sizing:border-box}html{-webkit-print-color-adjust:exact;print-color-adjust:exact}body{background:#dfeadb;color:#14231b;font-family:Sarabun;display:flex;flex-direction:column}
h1,h2,strong,.c b{font-family:Prompt;font-weight:600}.c{background:#fff;text-align:center}.c b{display:inline-block;background:#1f5c3f;color:#fff}.q svg{display:block;width:100%}.s{display:grid;grid-template-columns:1fr 1fr}.s div{background-size:cover;background-position:50% 45%}.r{display:grid;grid-template-columns:1fr 1fr}.f{margin-top:auto;color:#3d5145}
${css}</style>${body}</html>`;

// ทางการ = ใบ A4/ภาพสำหรับอาจารย์และบอร์ด · กันเอง = ส่งในกลุ่มเพื่อน
const TXT = {
  formal: { h: 'ขอความร่วมมือประเมินเว็บไซต์', l: 'VRU Smart Map แผนที่ค้นหาอาคารและห้องเรียน มหาวิทยาลัยราชภัฏวไลยอลงกรณ์', a: ['1 ทดลองใช้เว็บไซต์', 'ค้นหาห้องหรืออาคาร'], b: ['2 ตอบแบบประเมิน', 'ใช้เวลาประมาณ 2 นาที', 'โปรดตอบตามความเป็นจริง'], t: 'โปรดทดลองใช้งานก่อนตอบแบบประเมิน', s: 'ค้นหาเลขห้อง · เปิดดูข้อมูลอาคาร · เปิดมุมมอง 3 มิติ', f: 'ข้อมูลบางส่วนรอตรวจสอบ หากพบข้อผิดพลาดโปรดระบุในแบบประเมิน' },
  casual: { h: 'หลงตึก หาห้องไม่เจอ?', l: 'ลองใช้ VRU Smart Map แผนที่ค้นหาอาคารและห้องเรียน มรภ.วไลยอลงกรณ์', a: ['1 ลองใช้เว็บ', 'ค้นห้องที่ตัวเองเรียน'], b: ['2 ช่วยประเมิน', 'ใช้เวลาประมาณ 2 นาที', 'ตอบตามจริง ติได้เต็มที่'], t: 'ลองให้ครบก่อนประเมิน', s: 'ค้นเลขห้อง · กดดูอาคาร · กดปุ่ม 3D', f: 'ข้อมูลบางส่วนยังรอตรวจสอบ เจอจุดผิดบอกในแบบประเมินได้เลย' },
};
const body = async (x: typeof TXT.formal) => `<h1>${x.h}</h1><p class="l">${x.l}</p>
<div class="s"><div style="background-image:url(${img(day)})"></div><div style="background-image:url(${img(night)})"></div></div>
<div class="r">${await card(x.a[0], x.a[1], 'vrusmartmap.github.io', WEB)}${await card(x.b[0], x.b[1], x.b[2], FORM)}</div>
<p class="t"><strong>${x.t}</strong><br>${x.s}</p>
<p class="f">แบบประเมินไม่เก็บชื่อ รหัสนักศึกษา อีเมล หรือเบอร์โทร<br>${x.f} · โครงงานนักศึกษา VGE117</p>`;
// u = หน่วยเทียบกับความกว้างหน้า ใช้เลย์เอาต์เดียวกันทั้งภาพแชตและ A4
const css = (u: string, w: string, h: string, strip: number) => { const x = (n: number) => `calc(${u}*${n})`; return `body{width:${w};height:${h};padding:${x(52)} ${x(60)} ${x(40)};font-size:${x(29)};line-height:1.45;overflow:hidden}
h1{font-size:${x(74)};line-height:1.2}.l{font-size:${x(31)};margin-top:${x(8)}}.s{gap:${x(20)};margin-top:${x(26)}}.s div{height:${x(strip)};border-radius:${x(20)}}
.r{gap:${x(24)};margin-top:${x(24)}}.c{border-radius:${x(24)};padding:${x(24)} ${x(24)} ${x(20)}}.c b{font-size:${x(29)};border-radius:${x(12)};padding:${x(5)} ${x(22)}}.c h2{font-size:${x(33)};margin-top:${x(10)}}.q{width:${x(390)};margin:0 auto}.c p{font-size:${x(28)}}
.t{margin-top:${x(22)};font-size:${x(31)}}.f{font-size:${x(24)}}`; };
for (const k of ['formal', 'casual'] as const) {
  const small = k === 'formal' ? 'h1{font-size:calc(U*62)}.l{font-size:calc(U*26)}' : '';
  writeFileSync(join(out, `line_${k}.html`), page(css('1px', '1080px', '1350px', 230) + small.replaceAll('U', '1px'), await body(TXT[k])));
  writeFileSync(join(out, `a4_${k}.html`), page('@page{size:A4;margin:0}' + css('.19444mm', '210mm', '296.5mm', 350) + small.replaceAll('U', '.19444mm'), await body(TXT[k])));
}

const one = async (f: string, h: string, p: string, u: string) => writeFileSync(join(out, f), page(`body{width:1080px;height:1080px;padding:44px;align-items:center;text-align:center}h1{font-size:62px;line-height:1.25}.q{width:790px;background:#fff;border-radius:28px;overflow:hidden;margin:20px 0}p{font-size:36px}`, `<h1>${h}</h1><div class="q">${await qr(u)}</div><p>${p}</p>`));
await one('web.html', 'VRU Smart Map', 'สแกนเพื่อเปิดแผนที่ · vrusmartmap.github.io', WEB);
await one('form.html', 'แบบประเมิน VRU Smart Map', 'โปรดทดลองใช้เว็บไซต์ก่อนตอบ · ประมาณ 2 นาที', FORM);
