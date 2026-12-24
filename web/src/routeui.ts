/** แผงเส้นทาง: เลือกจุดเริ่มต้น–ปลายทาง แสดงระยะ เวลา คำบอกทาง และตำแหน่งปัจจุบัน (ใช้ร่วมกัน 2D / 3D) */
import { findBuilding, type Bld, type Pt } from './catalog.ts';
import { esc, toast } from './panel.ts';
import { findRoute, fromGps, GATE, metres, offRoad, roundM, toGps, type Place, type Route } from './route.ts';
import { search, type Hit } from './search.ts';
import { isPhone, makeSheet } from './sheet.ts';
import { setWalk, walkState } from './walk.ts';

export interface Me { at: Pt; acc: number }
interface Handlers {
  /** วาดเส้นทาง (fit = ปรับมุมมองให้เห็นทั้งเส้น) */
  draw(r: Route | null, from: Place | null, to: Place | null, fit: boolean): void;
  me(m: Me | null): void;
  look(p: Pt): void;
  /** เล่น/หยุดตัวละครเดินตามเส้นทาง */
  walk(): void;
  open(on: boolean): void;
  view(): void;
}
const $ = (id: string) => document.getElementById(id)!;
const input = { from: $('rFrom') as HTMLInputElement, to: $('rTo') as HTMLInputElement };
type Side = keyof typeof input;
const val: Record<Side, Place | null> = { from: null, to: null };
let h: Handlers, on = false, edit: Side | null = null, route: Route | null = null, hits: Hit[] = [], watch = 0, lastAt: Pt | null = null;

/** มือถือ: ได้เส้นทางแล้วย่อเหลือเวลา ระยะ และปุ่ม ให้เห็นแผนที่ */
export const routeSheet = makeSheet($('route'), $('rHead'), () => $('rHead').offsetTop + $('rHead').offsetHeight);
const done = (d: boolean) => { const was = $('route').classList.contains('done'); $('route').classList.toggle('done', d); if (!d) routeSheet.auto(); else if (!was) routeSheet.set(false); else routeSheet.set(routeSheet.isFull()); };
export const routing = () => on;
export const routeState = () => ({ route, from: val.from, to: val.to });
export const placeOf = (b: Bld, label = b.name, floor?: number | null): Place => ({ kind: 'b', b, label, floor });
const hitPlace = (x: Hit): Place =>
  x.type === 'room' ? placeOf(x.b, `ห้อง ${x.r.roomNumber} ${x.b.name}`, x.r.floor) : x.type === 'task' ? placeOf(x.b, `${x.t.u?.n ?? x.t.l} ${x.b.name}`, x.t.f) : placeOf(x.b);

// ---------- ตำแหน่งปัจจุบัน (อยู่ในอุปกรณ์เท่านั้น ไม่ส่งออก ไม่บันทึก) ----------
const OUT = 150; // เมตรจากถนนในมหาวิทยาลัย
const toMe = (p: GeolocationPosition): Me => ({ at: fromGps(p.coords.latitude, p.coords.longitude), acc: p.coords.accuracy });
const geoErr = (e: GeolocationPositionError) => (e.code === 1 ? 'ไม่ได้รับอนุญาตให้ใช้ตำแหน่งปัจจุบัน โปรดเปิดสิทธิ์ตำแหน่งในเบราว์เซอร์ หรือเลือกจุดเริ่มต้นด้วยตนเอง' : 'ไม่สามารถระบุตำแหน่งปัจจุบันได้ โปรดลองใหม่ในที่โล่ง หรือเลือกจุดเริ่มต้นด้วยตนเอง');
const locate = () => new Promise<Me>((ok, no) => {
  if (!navigator.geolocation) { no(new Error('อุปกรณ์นี้ไม่รองรับการระบุตำแหน่ง โปรดเลือกจุดเริ่มต้นด้วยตนเอง')); return; }
  navigator.geolocation.getCurrentPosition((p) => ok(toMe(p)), (e) => no(new Error(geoErr(e))), { enableHighAccuracy: true, timeout: 12000, maximumAge: 5000 });
});
const outside = (m: Me) => offRoad(m.at) > OUT;
/** ปุ่มตำแหน่งปัจจุบันบนแผนที่ (ไม่เปิดแผงเส้นทาง) */
export async function showMe() {
  toast('กำลังระบุตำแหน่งปัจจุบัน');
  try {
    const m = await locate();
    if (outside(m)) { h.me(null); toast('ตำแหน่งปัจจุบันอยู่นอกพื้นที่มหาวิทยาลัย'); return; }
    h.me(m); h.look(m.at); toast(`ตำแหน่งปัจจุบัน คลาดเคลื่อนประมาณ ${Math.round(m.acc)} เมตร`);
  } catch (e) { toast((e as Error).message); }
}
async function useMe() {
  msg('กำลังระบุตำแหน่งปัจจุบัน');
  let m: Me; const side = edit ?? 'from';
  try { m = await locate(); } catch (e) { if (on) { options(); msg((e as Error).message, true); } return; }
  if (!on) return;
  if (outside(m)) {
    const km = metres(m.at, [411, 212]) / 1000; h.me(null); options();
    msg(`ตำแหน่งปัจจุบันอยู่นอกพื้นที่มหาวิทยาลัย (ห่างจากประตูทางเข้าประมาณ ${km < 1 ? roundM(km * 1000) : Math.round(km).toLocaleString('th-TH') + ' กิโลเมตร'}) โปรดเดินทางมายังมหาวิทยาลัยด้วย Google Maps หรือเลือกจุดเริ่มต้นภายในมหาวิทยาลัย`, true);
    return;
  }
  h.me(m); set(side, { kind: 'me', label: 'ตำแหน่งปัจจุบัน', at: m.at, acc: m.acc });
  if (side === 'from') follow();
}
/** ติดตามตำแหน่งระหว่างเดิน: ขยับเกิน 12 เมตรจึงคำนวณใหม่ */
function follow() {
  stop(); lastAt = val.from?.kind === 'me' ? val.from.at : null;
  watch = navigator.geolocation.watchPosition((p) => {
    const m = toMe(p); if (outside(m) || val.from?.kind !== 'me') return;
    h.me(m);
    if (m.acc > 60 || (lastAt && metres(lastAt, m.at) < 12)) return;
    lastAt = m.at; val.from = { ...val.from, at: m.at, acc: m.acc }; if (!edit) compute(false);
  }, () => {}, { enableHighAccuracy: true, maximumAge: 3000 });
}
const stop = () => { if (watch) navigator.geolocation.clearWatch(watch); watch = 0; };

// ---------- แผง ----------
export function openRoute(p: { from?: Place | null; to?: Place | null } = {}) {
  on = true; $('route').classList.add('open'); ($('route') as HTMLElement).inert = false; document.body.classList.add('focus', 'routing');
  if (p.from !== undefined) val.from = p.from; if (p.to !== undefined) val.to = p.to;
  h.open(true); sync(); next();
}
export function closeRoute() {
  if (!on) return;
  on = false; stop(); route = null; edit = null; val.from = val.to = null;
  done(false); $('route').classList.remove('open', 'edit'); ($('route') as HTMLElement).inert = true; document.body.classList.remove('focus', 'routing');
  setWalk(null); h.draw(null, null, null, false); h.me(null); h.open(false);
}
/** แตะอาคารบนแผนที่ระหว่างเลือกจุด */
export function pickOnMap(b: Bld) { const s = edit ?? (!val.from ? 'from' : !val.to ? 'to' : null); if (s) set(s, placeOf(b)); }
const sync = () => { for (const s of ['from', 'to'] as Side[]) input[s].value = val[s]?.label ?? ''; };
function set(s: Side, p: Place) { if (s === 'from' && p.kind !== 'me') { stop(); h.me(null); } val[s] = p; edit = null; input[s].blur(); sync(); next(); }
function next() {
  const s: Side | null = !val.from ? 'from' : !val.to ? 'to' : null;
  if (!s) { edit = null; $('route').classList.remove('edit'); compute(true); return; }
  route = null; setWalk(null); done(false); h.draw(null, val.from, val.to, false); edit = s; options();
}
const ORDER = { bld: 0, task: 1, room: 2 };
/** ตัวเลือกของช่องที่กำลังแก้ */
function options() {
  const s = edit!, q = input[s].value.trim(), typed = q && q !== val[s]?.label;
  for (const k of ['from', 'to'] as Side[]) input[k].parentElement!.classList.toggle('act', k === s);
  hits = typed ? search(q) : [];
  if (!/\d{3}/.test(q)) hits = [...hits].sort((a, b) => ORDER[a.type] - ORDER[b.type]); // ไม่ได้พิมพ์เลขห้อง: อาคารมาก่อน
  const li = (ic: string, t: string, sub: string, at: string) => `<button class="res" ${at}><span class="ico">${ic}</span><span>${t}${sub ? `<span class="sub">${sub}</span>` : ''}</span></button>`;
  const fixed = typed ? '' : (s === 'from' ? li(IC.me, 'ตำแหน่งปัจจุบัน', 'ใช้ภายในอุปกรณ์นี้เท่านั้น ไม่มีการจัดเก็บหรือส่งออก', 'data-me') : '') + li(IC.gate, GATE.label, 'ถนนพหลโยธิน', 'data-gate');
  $('rBody').innerHTML = '<div id="rMsg" role="status"></div>' + `<p class="rt-tip">${s === 'from' ? 'เลือกจุดเริ่มต้น' : 'เลือกปลายทาง'} โดยพิมพ์ค้นหา หรือแตะอาคารบนแผนที่</p>` + fixed +
    hits.map((x, i) => li(IC.bld, esc(x.type === 'room' ? 'ห้อง ' + x.r.roomNumber : x.type === 'task' ? x.t.l : x.b.name), x.type === 'bld' ? x.b.code : `${x.b.code} ${esc(x.b.name)}`, `data-i="${i}"`)).join('') +
    (typed && !hits.length ? '<div class="res empty">ไม่พบข้อมูลที่ค้นหา</div>' : '');
  ($('rFoot') as HTMLElement).hidden = true;
  $('rBody').querySelectorAll<HTMLElement>('button').forEach((b) => (b.onclick = () => { if ('me' in b.dataset) useMe(); else if ('gate' in b.dataset) set(s, GATE); else set(s, hitPlace(hits[Number(b.dataset.i)])); }));
}
const msg = (t: string, warn = false) => { const m = $('rMsg'); if (!m) return; m.textContent = t; m.className = warn ? 'warn' : 'info'; m.scrollIntoView({ block: 'nearest' }); };

function compute(fit: boolean) {
  const { from, to } = val; if (!from || !to) return;
  for (const k of ['from', 'to'] as Side[]) input[k].parentElement!.classList.remove('act');
  const same = (from.kind === 'b' && to.kind === 'b' && from.b === to.b) || (from.kind === 'gate' && to.kind === 'gate');
  route = same ? null : findRoute(from, to);
  ($('rFoot') as HTMLElement).hidden = false;
  if (!route) { setWalk(null); done(false); $('rBody').innerHTML = `<div class="todo">${same ? 'จุดเริ่มต้นและปลายทางเป็นสถานที่เดียวกัน' : 'ไม่พบเส้นทางระหว่างสถานที่ที่เลือก'}</div>`; h.draw(null, from, to, fit); return; }
  const r = route, near = from.kind === 'me' && r.m < 30;
  const warn = [r.guess ? 'เส้นทางบางช่วงรอตรวจสอบ' : '', to.kind === 'b' && to.b.num === 113 || from.kind === 'b' && from.b.num === 113 ? 'ยังไม่ยืนยันว่าที่ทำการไปรษณีย์มีทางเข้าจากภายในมหาวิทยาลัย' : ''].filter(Boolean);
  $('rBody').innerHTML = `<div class="rt-sum" role="status"><b>${near ? 'ใกล้ถึงปลายทางแล้ว' : `${r.min} นาที`}</b><span>${roundM(r.m)} · เดินเท้า · โดยประมาณ</span><button class="rt-play" data-walk></button></div>` +
    warn.map((w) => `<div class="rt-warn">${w}</div>`).join('') +
    `<ol class="rt-steps">${r.steps.map((s, i) => `<li><button data-s="${i}"><span class="ico">${IC[s.turn]}</span><span>${esc(s.t)}</span></button></li>`).join('')}</ol>` +
    `<p class="rt-note">เส้นทางคำนวณตามแนวถนนภายในมหาวิทยาลัย ยังไม่รวมทางเดินเท้า และตำแหน่งประตูอาคารรอตรวจสอบ${from.kind === 'me' ? ` · ตำแหน่งปัจจุบันอาจคลาดเคลื่อนประมาณ ${Math.max(10, Math.round(from.acc))} เมตรขึ้นไป` : ''}</p>`;
  $('rBody').querySelectorAll<HTMLElement>('[data-s]').forEach((b) => (b.onclick = () => h.look(r.steps[Number(b.dataset.s)].at)));
  $('rmT').textContent = near ? 'ใกล้ถึงแล้ว' : `${r.min} นาที`; $('rmM').textContent = `${roundM(r.m)} · โดยประมาณ`; $('rmP').textContent = `${from.label} → ${to.label}`;
  done(true);
  if (fit) $('rBody').scrollTop = 0;
  // เส้นทางใหม่: ตัวละครเดินให้ดูทันที · อัปเดตจาก GPS: เริ่มที่ตำแหน่งใหม่โดยไม่เล่นซ้ำ
  setWalk([r.from, ...r.path, r.to], r.m, fit);
  playUi();
  h.draw(r, from, to, fit);
}

/** ป้ายปุ่มเล่นตามสถานะ (มี 2 ที่: แผงย่อบนมือถือ และหัวผลลัพธ์) */
function playUi() {
  const { playing, done: end } = walkState(), t = playing ? 'หยุดจำลองการเดิน' : end ? 'เดินใหม่อีกครั้ง' : 'จำลองการเดิน';
  document.querySelectorAll<HTMLElement>('[data-walk]').forEach((b) => { b.innerHTML = svg(playing ? '<path d="M8 5v14M16 5v14"/>' : '<path d="M7 4.500v15l12-7.500z"/>'.replace(/500/g, '5')) + (b.id === 'rmW' ? '' : t); b.title = t; b.setAttribute('aria-label', t); });
}
const svg = (d: string) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const IC: Record<string, string> = {
  me: svg('<circle cx="12" cy="12" r="4"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/>'), gate: svg('<path d="M4 21V9a8 8 0 0 1 16 0v12M12 21V5M4 21h16"/>'), bld: svg('<path d="M4 21V8l8-5 8 5v13"/><path d="M9 21v-6h6v6"/>'),
  start: svg('<path d="M12 20V5M6 11l6-6 6 6"/>'), straight: svg('<path d="M12 20V5M6 11l6-6 6 6"/>'), left: svg('<path d="M19 20v-7a4 4 0 0 0-4-4H5M10 4 5 9l5 5"/>'), right: svg('<path d="M5 20v-7a4 4 0 0 1 4-4h10M14 4l5 5-5 5"/>'), end: svg('<path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.3"/>'),
};

/** ลิงก์ของเส้นทางนี้ (ตำแหน่งปัจจุบันไม่ใส่ในลิงก์) */
const key = (p: Place | null) => (p?.kind === 'b' ? p.b.code : p?.kind === 'gate' ? 'gate' : '');
export const routeLink = () => { const u = new URL(location.origin + location.pathname); const f = key(val.from), t = key(val.to); if (f) u.searchParams.set('from', f); if (t) u.searchParams.set('to', t); return u.toString(); };
export function openRouteUrl(sp: URLSearchParams): boolean {
  const get = (k: string): Place | null => { const v = sp.get(k); if (!v) return null; if (v === 'gate') return GATE; const b = findBuilding(v); return b ? placeOf(b) : null; };
  const from = get('from'), to = get('to'); if (!from && !to) return false;
  openRoute({ from, to }); return true;
}

export function initRoute(handlers: Handlers) {
  h = handlers;
  for (const s of ['from', 'to'] as Side[]) {
    const i = input[s];
    i.onfocus = () => { edit = s; i.select(); if (isPhone()) $('route').classList.add('edit'); options(); };
    i.oninput = () => { edit = s; options(); };
    i.onkeydown = (e) => { if (e.key === 'Enter' && hits[0]) set(s, hitPlace(hits[0])); else if (e.key === 'Escape') { e.stopPropagation(); i.blur(); if (val.from && val.to) { sync(); next(); } else closeRoute(); } };
  }
  // มือถือ: แตะแผนที่/เลิกพิมพ์แล้วคืนขนาดแผง
  $('route').addEventListener('focusout', () => setTimeout(() => { if (!$('route').contains(document.activeElement)) $('route').classList.remove('edit'); }, 150));
  $('rClose').onclick = closeRoute;
  $('rSwap').onclick = () => { stop(); [val.from, val.to] = [val.to, val.from]; if (val.from?.kind === 'me') follow(); sync(); next(); };
  $('rView').onclick = $('rmV').onclick = () => h.view();
  $('rmS').onclick = () => routeSheet.set(true);
  addEventListener('vru:walk', playUi);
  $('route').addEventListener('click', (e) => { if ((e.target as Element).closest('[data-walk]')) { if (isPhone()) routeSheet.set(false); h.walk(); } });
  $('rCopy').onclick = async () => { const u = routeLink(); try { await navigator.clipboard.writeText(u); toast('คัดลอกลิงก์เส้นทางเรียบร้อยแล้ว'); } catch { toast(u); } };
  $('rG').onclick = () => {
    const at = (p: Place | null) => (p?.kind === 'b' ? p.b.gps : p?.kind === 'gate' ? toGps([411, 212]) : null)?.map((v) => v.toFixed(6)).join(','); // ตำแหน่งปัจจุบันไม่ใส่ในลิงก์ ให้ Google Maps ใช้ของตัวเอง
    const o = at(val.from), d = at(val.to); if (d) open(`https://www.google.com/maps/dir/?api=1&travelmode=walking${o ? `&origin=${o}` : ''}&destination=${d}`, '_blank', 'noopener');
  };
}
