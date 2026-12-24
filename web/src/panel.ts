/** Panel อาคาร (ใช้ร่วมกันทั้งหน้า 2D และฉาก 3D) — หน้าตาเดิมจาก v0.5 */
import { BLDGS, roomSources, TEAM_CONFIRMED, VROOMS_DATE, type Bld, type RoomHit } from './catalog.ts';
import { CATS, SRC, STLABEL, ZONES, type ServiceUnit, type Task } from './data/services.ts';
import { heroSvg } from './hero.ts';
import { isNight } from './theme.ts';
import { isPhone, makeSheet } from './sheet.ts';
import type { FloorService, Room } from './types.ts';

export interface PanelOpt {
  room?: RoomHit;
  task?: Task;
  floor?: number | null;
}
interface Handlers {
  onClose(): void;
  onFloor(b: Bld, floor: number | null): void;
  onSelect(b: Bld): void;
  onRoute(b: Bld): void;
}

const $ = (id: string) => document.getElementById(id)!;
export const esc = (t: unknown) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const PENDING = '<span class="pend">รอตรวจสอบ</span>';
const ORDER = BLDGS.map((b) => b.num);

type Tab = 'rooms' | 'svc' | 'info';
const TABS: Tab[] = ['rooms', 'svc', 'info'], TB: Record<Tab, string> = { rooms: 'tbRooms', svc: 'tbSvc', info: 'tbInfo' };
function setTab(k: Tab) {
  $('panel').dataset.tab = k;
  for (const x of TABS) { const on = x === k; $(TB[x]).setAttribute('aria-selected', String(on)); $(TB[x]).tabIndex = on ? 0 : -1; }
}
/** แผงล่างบนมือถือ: ย่อ = หัวแผง + แถบแท็บ */
const sheet = makeSheet($('panel'), $('pHead'), () => $('pHead').offsetTop + $('pHead').offsetHeight + ($('pTabs').hidden ? 0 : $('pTabs').offsetHeight) + 1);
export const panelSheet = sheet;

let current: Bld | null = null;
let h: Handlers = { onClose() {}, onFloor() {}, onSelect() {}, onRoute() {} };

export const panelBuilding = () => current;
// สลับกลางวัน/กลางคืน: วาดภาพอาคารใหม่ให้ตรงธีม
addEventListener('vru:theme', () => { const s = document.querySelector('#pPhoto.drawn svg'); if (s && current) s.outerHTML = heroSvg(current, isNight()); });
export const panelEl = () => $('panel');

export function initPanel(handlers: Handlers) {
  h = handlers;
  $('pClose').onclick = () => h.onClose();
  for (const k of TABS) $(TB[k]).onclick = () => {
    setTab(k);
    ($('panel').querySelector('.p-body') as HTMLElement).scrollTop = isPhone() ? 0 : Math.min(($('panel').querySelector('.p-body') as HTMLElement).scrollTop, $('pPhoto').offsetHeight + 16);
    if (isPhone()) sheet.set(true);
    // ค้นหาบริการมา: เลื่อนไปที่บริการนั้นเลย
    const c = k === 'svc' && isPhone() ? $('pSvc').querySelector<HTMLElement>('.sc.hl') : null;
    if (c) setTimeout(() => ($('panel').querySelector('.p-body') as HTMLElement).scrollTo({ top: c.offsetTop - ($('panel').querySelector('.p-body') as HTMLElement).offsetTop - 60, behavior: 'smooth' }), 320);
  };
  $('pTabs').addEventListener('keydown', (e) => {
    const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (!d) return;
    const L = TABS.filter((k) => !$(TB[k]).hidden), i = L.indexOf($('panel').dataset.tab as Tab), n = L[(i + d + L.length) % L.length]; setTab(n); $(TB[n]).focus();
  });
  $('pPrev').onclick = () => { if (current) h.onSelect(step(-1)); };
  $('pNext').onclick = () => { if (current) h.onSelect(step(1)); };
  $('pNav').onclick = () => { if (current) h.onRoute(current); };
  $('pCopy').onclick = async () => {
    if (!current) return;
    const url = linkFor(current);
    try { await navigator.clipboard.writeText(url); toast('คัดลอกลิงก์เรียบร้อยแล้ว'); } catch { toast(url); }
  };
}
const step = (d: number) => {
  const i = ORDER.indexOf(current!.num);
  return BLDGS[(i + d + ORDER.length) % ORDER.length];
};

/** ลิงก์ตรงของอาคาร (ใช้ทำ QR) */
export const linkFor = (b: Bld, room?: string) =>
  location.origin + location.pathname + (room ? `?r=${encodeURIComponent(room)}` : `?b=${b.code}`);

export function toast(t: string) {
  const el = $('toast');
  el.textContent = t;
  el.classList.add('on');
  clearTimeout((toast as unknown as { _t?: number })._t);
  (toast as unknown as { _t?: number })._t = window.setTimeout(() => el.classList.remove('on'), Math.max(1800, t.length * 65)); // ข้อความยาวค้างนานขึ้นให้อ่านทัน
}

export function closePanel() {
  current = null;
  $('panel').classList.remove('open');
  ($('panel') as HTMLElement).inert = true;
  document.body.classList.remove('focus');
}

const floorLabel = (f: number | null | undefined) => (f ? 'ชั้น ' + f : 'ไม่ระบุชั้น');
const roomFloor = (f: number) => (f ? 'ชั้น ' + f : 'ไม่ระบุชั้น');

/** บอกที่มาของข้อมูลห้องตรง ๆ ให้ผู้ใช้รู้ว่าเชื่อได้แค่ไหน */
function roomSrcLabel(room: Room | null): string {
  if (!room) return '';
  const src = roomSources(room);
  if (src.includes('sheet')) return 'ตรวจสอบแล้ว';
  const fl = room.floorInferred ? ' · ชั้นอนุมานจากเลขห้อง' : '';
  if (room.verified && src.includes('field') && src.includes('vrooms')) return 'ตรวจสอบแล้ว · ป้ายหน้าห้องตรงกับระบบจองห้องของมหาวิทยาลัย (V Rooms)';
  if (room.verified && TEAM_CONFIRMED.has(room.buildingId)) return 'ตรวจสอบแล้ว · ยืนยันโดยคณะผู้จัดทำ';
  if (room.verified) return 'ตรวจสอบแล้ว · อ้างอิงระบบจองห้องของมหาวิทยาลัย (V Rooms)' + fl;
  if (src.includes('vrooms')) return 'จากระบบจองห้องของมหาวิทยาลัย (V Rooms) · รอตรวจสอบ' + fl;
  return 'จากภาพถ่ายป้ายหน้าห้องของคณะผู้จัดทำ · รอตรวจสอบ';
}

export function openPanel(b: Bld, opt: PanelOpt = {}) {
  current = b;
  const wasFull = document.body.classList.contains('focus') && !document.body.classList.contains('routing') && sheet.isFull();
  const z = ZONES[b.zone], r = opt.room, t = opt.task;
  $('pCode').textContent = b.code;
  $('pName').textContent = b.name;
  const verified = !!b.sheet?.verified, okRooms = b.rooms.filter((x) => x.verified).length;
  const type = r?.room?.type === 'แล็บ' ? 'ห้องปฏิบัติการ' : r?.room?.type === 'อื่น ๆ' ? null : r?.room?.type;
  // หัวแผง: ค้นห้อง = เลขห้องตัวใหญ่ + ชั้น · ค้นบริการ = ชื่อบริการ + ชั้น
  const pend = (ok: boolean) => (ok ? '' : PENDING);
  $('pHit').innerHTML = r
    ? `<b class="hn">${esc(r.roomNumber)}</b><span class="fl">${roomFloor(r.floor)}</span>${pend(!r.inferred && !!r.room && (r.room.verified || roomSources(r.room).includes('sheet')))}`
    : t ? `<b class="ht">${esc(t.l)}</b>${t.f ? `<span class="fl">${floorLabel(t.f)}</span>` : ''}${PENDING}` : '';
  $('panel').classList.toggle('hit', !!(r || t));
  $('pMeta').textContent = [z.short, ...(r ? [type, r.room?.capacity ? r.room.capacity + ' คน' : null] : t ? [t.u?.n && !t.u.n.startsWith(t.l) ? t.u.n : null]
    : [b.kind === 'monument' || b.kind === 'houses' ? null : `${b.sheet?.floors ? '' : 'ประมาณ '}${b.floors} ชั้น`, b.rooms.length ? `${b.rooms.length} ห้อง` : null])].filter(Boolean).join(' · ');
  $('pChips').innerHTML =
    `<span class="pc" style="--c:${CATS[b.cat].c}"><i></i>${esc(CATS[b.cat].name)}</span>` +
    (okRooms ? `<span class="pc ok">ห้องตรวจสอบแล้ว ${okRooms === b.rooms.length ? 'ทั้งหมด ' + okRooms : `${okRooms} จาก ${b.rooms.length}`} ห้อง</span>` : '') +
    (verified ? '<span class="pc ok">ตรวจสอบแล้ว</span>' : okRooms && /รอตรวจสอบ/.test(b.note) ? '' : `<span class="pc warn">${okRooms ? 'รายละเอียดอาคาร' : ''}รอตรวจสอบ</span>`) +
    (b.note ? `<span class="pc warn">${esc(b.note)}</span>` : '');

  // รายละเอียดของห้องที่ค้นหา
  $('pRoom').innerHTML = r
    ? `<div class="roomcard">${r.room?.note ? `<p class="rn">${esc(r.room.note)}</p>` : ''}` +
      `<p>${r.floor ? `เข้าทางประตูหลักของอาคาร แล้ว${b.sheet?.lift === true ? 'ใช้ลิฟต์หรือบันได' : b.sheet?.lift === false ? 'ใช้บันได' : ''}ขึ้นไปยังชั้น ${r.floor}` : 'ไม่ทราบชั้นที่ตั้ง โปรดสอบถามเจ้าหน้าที่ประจำอาคาร'}</p>` +
      `<span class="sample">${r.inferred ? 'อนุมานจากรูปแบบเลขห้อง · รอตรวจสอบ' : roomSrcLabel(r.room)}</span></div>`
    : '';

  const photo = b.sheet?.photo;
  $('pPhoto').classList.toggle('gallery', b.photos.length > 0);
  $('pPhoto').classList.toggle('one', b.photos.length === 1);
  $('pPhoto').scrollLeft = 0;
  $('pPhoto').classList.toggle('drawn', !b.photos.length && !photo);
  $('pPhoto').innerHTML = b.photos.length
    ? b.photos.map((p, i) => {
      const u = esc(encodeURI(import.meta.env.BASE_URL + p.src));
      return `<figure><a href="${u}" target="_blank" rel="noopener"><img src="${u}" alt="${esc(p.caption)}" loading="lazy" decoding="async"></a><figcaption>${b.photos.length > 1 ? `<b>${i + 1}/${b.photos.length}</b> ` : ''}${esc(p.caption)}<span class="by">ภาพ: ${p.by === 'vru' ? 'แผนที่ทางการของมหาวิทยาลัย (map.vru.ac.th)' : 'คณะผู้จัดทำ'}</span></figcaption></figure>`;
    }).join('')
    : photo
    ? `<img src="${esc(import.meta.env.BASE_URL + photo)}" alt="${esc(b.name)}" loading="lazy" decoding="async">`
    : `${heroSvg(b, isNight())}<span class="pcap">ภาพจำลองตามขนาดและ${b.look ? 'สีจริง' : 'ตำแหน่งจริง'} · ไม่ใช่ภาพถ่าย</span>`;

  renderGrid(b);
  const hl = opt.floor ?? r?.floor ?? t?.f ?? null;
  renderRooms(b, hl);
  renderSvc(b, t ? t.f : hl, t?.k);

  // แท็บ: ซ่อนแท็บที่ไม่มีข้อมูล
  const has: Record<Tab, boolean> = { rooms: b.rooms.length > 0 || !!r, svc: !!$('pSvc').innerHTML, info: true };
  for (const k of TABS) $(TB[k]).hidden = !has[k];
  $('pTabs').hidden = !has.rooms && !has.svc;
  setTab(t && has.svc ? 'svc' : has.rooms ? 'rooms' : has.svc ? 'svc' : 'info');

  const pb = $('panel').querySelector('.p-body') as HTMLElement;
  pb.scrollTop = 0;
  if (t && !isPhone()) setTimeout(() => {
    const c = $('pSvc').querySelector('.sc.hl') as HTMLElement | null;
    if (c) pb.scrollTo({ top: c.offsetTop - pb.offsetTop - 110, behavior: 'smooth' });
  }, 450);
  ($('panel') as HTMLElement).inert = false;
  $('panel').classList.add('open');
  document.body.classList.add('focus');
  sheet.set(wasFull);
}

function renderGrid(b: Bld) {
  const s = b.sheet;
  const yn = (v: boolean | null | undefined) => (v === true ? 'มี' : v === false ? 'ไม่มี' : null);
  const fl = b.kind === 'monument' ? '—' : b.kind === 'houses' ? '1–2' : String(b.floors);
  // แสดงเฉพาะช่องที่มีข้อมูล ที่เหลือสรุปบรรทัดเดียว
  const all: [string, string | null, string?][] = [
    ['จำนวนชั้น', fl, s?.verified ? '' : ' <em>(ประมาณจากภาพถ่าย)</em>'], ['ห้องที่มีข้อมูล', b.rooms.length ? `${b.rooms.length} ห้อง` : null],
    ['เวลาเปิด–ปิด', s?.hours ?? null], ['ลิฟต์', yn(s?.lift)], ['ทางลาด', yn(s?.ramp)], ['ห้องน้ำสำหรับคนพิการ', s?.accessibleWc ? 'ชั้น ' + s.accessibleWc : null],
  ];
  const known = all.filter((c) => c[1]), miss = all.slice(2).filter((c) => !c[1]).map((c) => c[0]);
  $('pGrid').innerHTML = known.map(([label, val, sub]) => `<div class="cell"><small>${label}</small><b>${esc(val)}${sub ?? ''}</b></div>`).join('') +
    (miss.length ? `<div class="miss">ข้อมูลที่รอตรวจสอบ: ${miss.join(' · ')}</div>` : '');
}

/** ย่อเลขห้องที่ต่อกันเป็นช่วง เช่น 15-401, 15-402, 15-403 → 15-401–15-403 */
function ranges(rs: Room[]): string {
  const out: string[] = [];
  let a: Room | null = null, prev: Room | null = null;
  const num = (r: Room) => r.roomNumber.match(/^(.*?)(\d+)$/);
  const flush = () => { if (a) out.push(a === prev ? a.roomNumber : `${a.roomNumber}–${prev!.roomNumber}`); };
  for (const r of [...rs].sort((x, y) => x.roomNumber.localeCompare(y.roomNumber, 'th', { numeric: true }))) {
    const m = num(r), pm = prev && num(prev);
    if (a && m && pm && m[1] === pm[1] && Number(m[2]) === Number(pm[2]) + 1) { prev = r; continue; }
    flush(); a = prev = r;
  }
  flush();
  return out.join(', ');
}

function renderRooms(b: Bld, floor: number | null) {
  const el = $('pRooms');
  if (!b.rooms.length) {
    el.innerHTML = '<div class="todo">ยังไม่มีข้อมูลเลขห้องของอาคารนี้</div>';
    return;
  }
  const byF = new Map<number, Room[]>();
  for (const r of b.rooms) byF.set(r.floor, [...(byF.get(r.floor) ?? []), r]);
  // ชั้นที่ไม่ทราบ (0) ไว้ล่างสุด · สรุปเป็นจำนวนตามประเภท ไม่ใส่ชื่อห้องยาว ๆ ทุกห้อง
  const order = [...byF.keys()].sort((x, y) => (y || -1) - (x || -1));
  el.innerHTML = '<div class="floors">' + order.map((f) => {
    const rs = byF.get(f)!;
    const types = new Map<string, number>();
    for (const r of rs) { const k = r.type === 'แล็บ' ? 'ห้องปฏิบัติการ' : r.type ?? 'ไม่ระบุประเภท'; types.set(k, (types.get(k) ?? 0) + 1); };
    const sum = [...types].map(([t, c]) => `${t} ${c}`).join(' · ');
    const pend = rs.some((r) => !r.verified && !roomSources(r).includes('sheet'));
    return `<button class="frow${f && f === floor ? ' on' : ''}" data-f="${f}" aria-pressed="${!!f && f === floor}"><span class="f">${roomFloor(f)}</span><span class="r">${esc(ranges(rs))}</span>` +
      `<span class="nm"><span class="ty">${esc(sum)}</span>${pend ? ' ' + PENDING : ''}</span></button>`;
  }).join('') + '</div>' +
    (b.rooms.some((r) => roomSources(r).includes('vrooms')) ? `<p class="srcnote">ข้อมูลห้องส่วนใหญ่อ้างอิงจากระบบจองห้อง V Rooms ของมหาวิทยาลัย (${esc(VROOMS_DATE)}) · ไม่รวมห้องที่ยกเลิกการใช้งานในระบบ</p>` : '');
  el.querySelectorAll<HTMLElement>('.frow').forEach((row) => (row.onclick = () => {
    const f = Number(row.dataset.f);
    const on = !row.classList.contains('on');
    el.querySelectorAll('.frow').forEach((x) => { x.classList.remove('on'); x.setAttribute('aria-pressed', 'false'); });
    if (on) { row.classList.add('on'); row.setAttribute('aria-pressed', 'true'); }
    h.onFloor(b, on && f ? f : null);
  }));
}

function webCard(u: ServiceUnit, hl: boolean) {
  return `<div class="sc${hl ? ' hl' : ''}" data-k="${u.k}"><b>${esc(u.n)}</b>` +
    (u.hot ? `<div class="hot"><b>กำหนดการ:</b> ${esc(u.hot)}</div>` : '') +
    (u.t ? `<div class="lbl">บริการที่ให้</div><div class="chips">${u.t.map((x) => `<span>${esc(x)}</span>`).join('')}</div>` : '') +
    (u.d ? `<div class="lbl">เอกสารที่ต้องเตรียม</div><ul class="docs">${u.d.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : '') +
    (u.tip ? `<div class="tip"><b>ข้อแนะนำ:</b> ${esc(u.tip)}</div>` : '') +
    (u.room ? `<div class="room">ห้อง: ${esc(u.room)}</div>` : '') +
    (u.ph ? `<div class="ph">โทรศัพท์ ${esc(u.ph)}</div>` : '') +
    (u.note ? `<div class="note"><b>หมายเหตุ:</b> ${esc(u.note)}</div>` : '') +
    `<div class="src">${u.s.map((id) => `<a href="${SRC[id].u}" target="_blank" rel="noopener">${esc(SRC[id].t)} · ${esc(SRC[id].y)} ↗</a>`).join('')}` +
    `<span class="st ${u.st}">รอตรวจสอบ · ${STLABEL[u.st]}</span></div></div>`;
}

function sheetCard(s: FloorService) {
  return `<div class="sc"><b>${esc(s.unit)}</b>` +
    (s.tasks.length ? `<div class="lbl">บริการที่ให้</div><div class="chips">${s.tasks.map((x) => `<span>${esc(x)}</span>`).join('')}</div>` : '') +
    (s.docs.length ? `<div class="lbl">เอกสารที่ต้องเตรียม</div><ul class="docs">${s.docs.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : '') +
    (s.hours ? `<div class="ph">เวลาทำการ ${esc(s.hours)}</div>` : '') +
    (s.queue ? `<div class="hot"><b>ช่วงที่มีผู้ใช้บริการมาก:</b> ${esc(s.queue)}</div>` : '') +
    (s.online ? `<div class="tip"><b>ช่องทางออนไลน์:</b> ${esc(s.online)}</div>` : '') +
    (s.tip ? `<div class="tip"><b>ข้อแนะนำ:</b> ${esc(s.tip)}</div>` : '') +
    (s.room ? `<div class="room">ห้อง: ${esc(s.room)}</div>` : '') +
    (s.phone ? `<div class="ph">โทรศัพท์ ${esc(s.phone)}</div>` : '') +
    `<div class="src"><span class="st ${s.verified ? 'ok' : 'web'}">${s.verified ? 'ตรวจสอบแล้ว' : 'รอตรวจสอบ'}</span></div></div>`;
}

function renderSvc(b: Bld, openF: number | null | undefined, hlKey?: string) {
  const W = b.web;
  $('pAbout').innerHTML = W
    ? `<div class="about">${esc(W.about)}${W.extra ? `<span class="ex">${esc(W.extra.t)} · <a href="${SRC[W.extra.s[0]].u}" target="_blank" rel="noopener">แหล่งข้อมูล ↗</a></span>` : ''}</div>`
    : '';
  // รวมชั้น: 0 = ไม่ระบุชั้น
  const floors = new Map<number, { sheet: FloorService[]; web: ServiceUnit[] }>();
  const slot = (f: number) => floors.get(f) ?? (floors.set(f, { sheet: [], web: [] }), floors.get(f)!);
  for (const s of b.services) slot(s.floor ?? 0).sheet.push(s);
  if (W) for (const [f, us] of Object.entries(W.floors)) slot(Number(f)).web.push(...us);
  if (!floors.size) { $('pSvc').innerHTML = ''; return; }
  const fs = [...floors.keys()].sort((x, y) => (y || -1) - (x || -1));
  $('pSvc').innerHTML = `<div><div class="svc">` +
    fs.map((f) => {
      const { sheet, web } = floors.get(f)!;
      const open = openF !== undefined && openF !== null ? f === openF : fs.length === 1;
      const names = [...sheet.map((s) => s.unit), ...web.map((u) => u.n)];
      return `<div class="sf${open ? ' open' : ''}" data-f="${f}"><button class="sfh" aria-expanded="${open}"><span class="fl">${floorLabel(f)}</span>` +
        `<span class="nm">${names.map(esc).join(' · ')}</span><span class="ch">›</span></button>` +
        `<div class="sfb">${sheet.map(sheetCard).join('')}${web.map((u) => webCard(u, u.k === hlKey)).join('')}</div></div>`;
    }).join('') +
    `</div>${W ? '<div class="todo" style="margin-top:8px">ข้อมูลที่มีสถานะ "รอตรวจสอบ" ยังไม่ผ่านการตรวจสอบในสถานที่จริง โปรดติดต่อหน่วยงานก่อนเดินทาง</div>' : ''}</div>`;
  $('pSvc').querySelectorAll<HTMLElement>('.sf').forEach((row) => ((row.querySelector('.sfh') as HTMLElement).onclick = () => {
    const f = Number(row.dataset.f), was = row.classList.contains('open');
    $('pSvc').querySelectorAll('.sf').forEach((x) => { x.classList.remove('open'); x.querySelector('.sfh')!.setAttribute('aria-expanded', 'false'); });
    if (!was) { row.classList.add('open'); row.querySelector('.sfh')!.setAttribute('aria-expanded', 'true'); }
    h.onFloor(b, !was && f ? f : null);
  }));
}
