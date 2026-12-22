/** ภาพชวนลองเว็บ + ประเมิน (1080×1350 ส่งใน LINE/พิมพ์ได้): npx tsx scripts/make-share.ts <ไฟล์ .html ปลายทาง> แล้วถ่ายด้วย Edge */
import { readFileSync, writeFileSync } from 'node:fs';
import QRCode from 'qrcode';
const form = readFileSync(new URL('../index.html', import.meta.url), 'utf8').match(/https:\/\/docs\.google\.com\/forms\/[^"]+/)![0];
const qr = (u: string) => QRCode.toString(u, { type: 'svg', errorCorrectionLevel: 'M', margin: 3 });
const card = async (n: string, h: string, p: string, u: string, c: string) => `<div class="c"><b style="background:${c}">${n}</b><h2>${h}</h2><div class="q">${await qr(u)}</div><p>${p}</p></div>`;
writeFileSync(process.argv[2], `<!doctype html><html lang="th"><meta charset="utf-8"><link href="https://fonts.googleapis.com/css2?family=Prompt:wght@500;600&family=Sarabun:wght@400;600&display=block" rel="stylesheet"><style>
*{margin:0;box-sizing:border-box}body{width:1080px;height:1350px;background:#e9eee0;color:#17191d;font:400 30px/1.5 Sarabun;padding:72px 64px;display:flex;flex-direction:column}
h1{font:600 84px/1.15 Prompt}.l{font-size:36px;margin-top:14px}.r{display:grid;grid-template-columns:1fr 1fr;gap:32px;margin-top:52px}
.c{background:#fffdf8;border-radius:24px;padding:32px 28px;text-align:center}.c b{display:inline-block;color:#fff;font:600 28px Prompt;border-radius:12px;padding:6px 22px}.c h2{font:600 38px/1.3 Prompt;margin-top:16px}.q svg{display:block;width:100%}.c p{font-size:28px}
.t{margin-top:44px;font-size:32px}.t strong{font-family:Prompt;font-weight:600}.f{margin-top:auto;font-size:25px;color:#4b5146}</style>
<h1>VRU Smart Map</h1><p class="l">แผนที่ค้นหาอาคารและห้องเรียน มรภ.วไลยอลงกรณ์</p>
<div class="r">${await card('1 ลองใช้', 'เปิดเว็บ', 'vrusmartmap.github.io', 'https://vrusmartmap.github.io/', '#17191d')}${await card('2 หลังลองใช้', 'ประเมินเว็บ', 'ประมาณ 2 นาที', form, '#b8441a')}</div>
<p class="t"><strong>ลองทำ 3 อย่างก่อนประเมิน</strong><br>ค้นเลขห้องที่ตัวเองเรียน · กดดูอาคาร · กดปุ่ม 3D</p>
<p class="f">ไม่เก็บชื่อ รหัสนักศึกษา อีเมล หรือเบอร์โทร · โครงงานนักศึกษา VGE117</p></html>`);
