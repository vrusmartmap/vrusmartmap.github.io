/**
 * เก็บภาพหน้าตาเว็บของแต่ละเวอร์ชันด้วยมุมเดียวกันทุกครั้ง (ใช้ทำคลิป/สไลด์ก่อน–หลัง)
 * ใช้: node scripts/snap-version.mjs <url> <โฟลเดอร์ปลายทาง> [port] [เลขภาพ]
 * เปิด Edge แบบไม่มีหน้าต่างเอง ถ่าย 1920×1080 (คอม) และ 390×844 ×3 (มือถือ) แล้วปิดเอง
 */
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { constants, setPriority, tmpdir } from 'node:os';
setPriority(constants.priority.PRIORITY_BELOW_NORMAL); // ไม่แย่งเครื่องกับงานอื่นของเจ้าของเครื่อง
import { join } from 'node:path';
const [url, out, port = '9400', only] = process.argv.slice(2); // only = เลขภาพที่ต้องการ เช่น 01,02,08
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
mkdirSync(out, { recursive: true });
const edge = spawn('C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), 'snap-'))}`, '--no-first-run', '--hide-scrollbars', '--use-angle=d3d11', 'about:blank'], { stdio: 'ignore' });
const zone = (z) => `document.querySelector('.zbtn[data-z="${z}"]')?.click()`;
const d3 = `if(document.getElementById('tView')&&!document.body.classList.contains('mode3d'))document.getElementById('tView').click()`;
const night = `if(document.documentElement.dataset.theme!=='night')document.getElementById('tNight')?.click()`, tour = `document.getElementById('cTour')?.click()`;
const D = { w: 1920, h: 1080 }, P = { w: 390, h: 844, m: true };
const shots = [
  ['01_คอม_หน้าแรก', D, '', [], 4000], ['02_คอม_กลางมอ', D, null, [zone(2)], 3500], ['03_คอม_หลังมอ', D, null, [zone(3)], 3500],
  ['04_คอม_แผงอาคาร_B02', D, '?b=B02#b2', [], 5000],
  ['05_คอม_3D_หน้ามอ', D, '', [d3], 11000], ['06_คอม_3D_กลางมอ', D, null, [zone(2)], 5000], ['07_คอม_3D_หลังมอ', D, null, [zone(3)], 5000],
  ['08_มือถือ_หน้าแรก', P, '', [], 4000], ['09_มือถือ_แผงอาคาร_B02', P, '?b=B02#b2', [], 5000], ['10_มือถือ_3D', P, '', [d3], 11000],
  // v0.9 ขึ้นไป: โหมดกลางคืน + บินตามทาง (เวอร์ชันเก่าไม่มีปุ่ม จะได้ภาพเดิม)
  ['11_คอม_บินตามทาง', D, '', [d3, 6000, tour], 4000], ['12_คอม_กลางคืน', D, '', [night], 3000], ['13_คอม_3D_กลางคืน', D, '', [night, d3], 9000], ['14_มือถือ_กลางคืน', P, '', [night], 3000], ['15_มือถือ_3D_กลางคืน', P, '', [night, d3], 9000],
  // v0.10 ขึ้นไป: เส้นทางเดิน
  ['16_คอม_เส้นทาง', D, '?from=B19&to=U12', [], 4000], ['17_คอม_3D_เส้นทาง', D, '?from=B19&to=U12', [d3], 9000], ['18_มือถือ_เส้นทาง', P, '?from=B19&to=U12', [], 4000],
];
try {
  let page; for (let i = 0; i < 40 && !page; i++) { await sleep(250); page = await fetch(`http://127.0.0.1:${port}/json/list`).then((r) => r.json()).then((l) => l.find((t) => t.type === 'page')).catch(() => null); }
  const ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
  let id = 0; const pend = new Map();
  ws.onmessage = (m) => { const d = JSON.parse(m.data); pend.get(d.id)?.(d); pend.delete(d.id); };
  const send = (method, params = {}) => new Promise((r) => { pend.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  await send('Page.enable'); await send('Runtime.enable');
  for (const [name, v, path, js, wait] of shots) {
    if (only && !only.split(',').includes(name.slice(0, 2))) continue;
    if (path !== null) {
      await send('Emulation.setDeviceMetricsOverride', { width: v.w, height: v.h, deviceScaleFactor: v.m ? 3 : 1, mobile: !!v.m });
      await send('Emulation.setTouchEmulationEnabled', { enabled: !!v.m });
      await send('Page.navigate', { url: 'about:blank' }); await send('Page.navigate', { url: url + path }); if (js.length) await sleep(2500);
    }
    for (const e of js) { if (typeof e === 'number') await sleep(e); else await send('Runtime.evaluate', { expression: e }); } // ตัวเลข = รอ (ms)
    await sleep(wait);
    const r = await send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(join(out, name + '.png'), Buffer.from(r.result.data, 'base64')); console.log('ok', name);
  }
  send('Browser.close'); await sleep(1500); ws.close(); // ปิด Edge ทั้งชุด (kill อย่างเดียวไม่พอ เพราะ Edge เปิดตัวเองใหม่)
} finally { edge.kill(); }
