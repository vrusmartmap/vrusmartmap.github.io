import './scene3d/style.css';
import './app.css';
import { BLDGS, byCode, byNum, findBuilding, findRoomExact, findRooms, type Bld, type Pt } from './catalog.ts';
import { CATS, ZONES, type CatKey, type ZoneNum } from './data/services.ts';
import { closePanel, esc, initPanel, openPanel, panelBuilding, panelSheet, toast, type PanelOpt } from './panel.ts';
import { isPhone } from './sheet.ts';
import { fitRoute, flyPt, flyTo, goZone, initMap, onViewChange, zoomBy, setCategory, setLayer, setMe, setRoute, setSelected, zoneAtView, type LayerName } from './map2d.ts';
import { M_PER_PT, type Route } from './route.ts';
import { closeRoute, initRoute, openRoute, openRouteUrl, pickOnMap, placeOf, routeLink, routeSheet, routeState, routing, showMe, type Me } from './routeui.ts';
import { toggleWalk, walkState } from './walk.ts';
import { popularTasks, search, type Hit } from './search.ts';
import { isNight, setTheme } from './theme.ts';

const $ = (id: string) => document.getElementById(id)!;
const isMobile = isPhone;

// ---------- มุมมอง 3D (lazy-load: three.js โหลดเมื่อกดครั้งแรกเท่านั้น) ----------
/** API ของ scene3d/app.ts (ไฟล์นั้นยังเป็น @ts-nocheck จึงประกาศ type ไว้ที่นี่) */
interface Scene3D {
  setHooks(h: { pick(code: string): void; closed(): void; insets(): { top: number; right: number; bottom: number } }): void;
  focus(code: string, floor?: number | null): void;
  setFloorOf(code: string, floor: number | null): void;
  clear(): void;
  goZone(z: ZoneNum): void;
  setActive(on: boolean): void;
  setLayer(name: LayerName, on: boolean): void;
  setNight(on: boolean, instant?: boolean): void;
  setRoute(r: Route | null, ends: string[], fit: boolean): void;
  setMe(p: Pt | null): void;
  followWalker(): void;
}
let scene3d: Scene3D | null = null, loading3d: Promise<Scene3D | null> | null = null, is3d = false;
let curFloor: number | null = null;

/** จำข้ามการโหลดหน้า: '1' = เพิ่งโหลดใหม่เพื่อเข้า 3D · 'done' = ลองแล้ว ไม่โหลดวนซ้ำ */
function again(v: 'get' | '1' | 'done' | '') { try { if (v === 'get') return sessionStorage.getItem('vru-3d'); if (v) sessionStorage.setItem('vru-3d', v); else sessionStorage.removeItem('vru-3d'); } catch { return 'done'; } return null; }
function load3d() {
  loading3d ??= import('./scene3d/app.ts').then((mod) => {
    const m = mod as unknown as Scene3D;
    m.setHooks({ pick: (code: string) => { const b = byCode.get(code); if (b) onPick(b); }, closed: () => deselect(true), insets: panelInsets });
    for (const [k, on] of Object.entries(layerState)) m.setLayer(k as LayerName, on);
    m.setNight(isNight(), true);
    return (scene3d = m);
  }).catch((err) => {
    console.error(err);
    loading3d = null;
    // เปิดหน้าเว็บค้างไว้ก่อนมีเวอร์ชันใหม่ → ไฟล์ 3D ชุดเดิมไม่มีแล้ว: โหลดหน้าใหม่หนึ่งครั้งแล้วเข้า 3D ต่อเอง
    const missing = /dynamically imported|import|fetch|load/i.test(String((err as Error)?.message));
    if (missing && navigator.onLine && again('get') !== 'done') { again('1'); location.reload(); return null; }
    toast(!navigator.onLine ? 'ไม่มีสัญญาณอินเทอร์เน็ต จึงยังเปิดมุมมอง 3 มิติไม่ได้ แผนที่ 2 มิติยังใช้ได้ตามปกติ'
      : missing ? 'โหลดมุมมอง 3 มิติไม่สำเร็จ โปรดตรวจสอบอินเทอร์เน็ต แล้วโหลดหน้าเว็บใหม่'
      : 'อุปกรณ์ยังไม่พร้อมแสดงมุมมอง 3 มิติ โปรดปิดแอปอื่น แล้วโหลดหน้าเว็บใหม่');
    setView(false);
    return null;
  });
  return loading3d;
}
async function setView(three: boolean) {
  is3d = three;
  document.body.classList.toggle('mode3d', three);
  document.body.classList.toggle('mode2d', !three);
  for (const k of ['tViewT', 'pViewT', 'bViewT', 'rmVT']) $(k).textContent = three ? '2D' : '3D';
  $('tView').title = $('pView').title = $('rView').title = three ? 'แผนผัง 2 มิติ' : 'มุมมอง 3 มิติ';
  if (!three) {
    scene3d?.setActive(false);
    const b = panelBuilding();
    if (b) requestAnimationFrame(() => flyTo(b));
    else if (routing()) requestAnimationFrame(fitRoute);
    return;
  }
  if (lost3d) { toast('โปรดโหลดหน้าเว็บใหม่เพื่อเปิดมุมมอง 3 มิติ'); setView(false); return; }
  const m = await load3d();
  if (!m || !is3d) return;
  m.setActive(true); again('');
  const b = panelBuilding();
  if (b) m.focus(b.code, curFloor);
  else if (routing()) { const r = routeState(); m.setRoute(r.route, endsOf(r.from, r.to).map((x) => x.code), true); m.setMe(me?.at ?? null); }
}
// WebGL ถูกเบราว์เซอร์ปิด (หน่วยความจำมือถือไม่พอ): กลับแผนผัง 2D ที่ใช้ได้เสมอ
let lost3d = false;
addEventListener('vru:3dlost', () => {
  lost3d = true;
  if (is3d) setView(false);
  toast('มุมมอง 3 มิติหยุดทำงาน เนื่องจากหน่วยความจำของอุปกรณ์ไม่เพียงพอ ยังใช้แผนผัง 2 มิติได้ตามปกติ');
});
// ---------- กลางวัน / กลางคืน ----------
const nightUi = () => { const n = isNight(), t = $('tNight'); t.setAttribute('aria-pressed', String(n)); t.title = n ? 'โหมดกลางวัน' : 'โหมดกลางคืน'; };
nightUi();
$('tNight').onclick = () => {
  const root = document.documentElement;
  root.classList.add('theming'); setTimeout(() => root.classList.remove('theming'), 700); // ไล่สีเฉพาะตอนสลับ
  setTheme(!isNight()); nightUi(); scene3d?.setNight(isNight());
};
$('tView').onclick = $('bView').onclick = () => setView(!is3d);
$('pView').onclick = () => setView(!is3d);

// ---------- เลือกอาคาร ----------
const list = $('list') as HTMLDialogElement;
/** แตะอาคารบนแผนที่: ระหว่างค้นหาเส้นทาง = เลือกจุดเริ่มต้น/ปลายทาง */
const onPick = (b: Bld) => (routing() ? pickOnMap(b) : select(b));
function select(b: Bld, opt: PanelOpt = {}) {
  closeRoute();
  closeResults();
  list.close();
  setSelected(b);
  openPanel(b, opt);
  curFloor = opt.room?.floor ?? opt.task?.f ?? opt.floor ?? null;
  setUrl(opt.room ? { r: opt.room.roomNumber } : { b: b.code });
  if (is3d && scene3d) scene3d.focus(b.code, curFloor || null);
  // รอให้ panel วางตัวก่อน แล้วค่อยคำนวณพื้นที่ที่ไม่ถูกบัง
  else requestAnimationFrame(() => flyTo(b));
}
/** from3d = ฉาก 3D กลับสู่เส้นทางบินเอง (ไม่ต้องสั่งกลับ) */
function deselect(from3d = false) {
  if (!panelBuilding()) return;
  setSelected(null);
  closePanel();
  setUrl({});
  curFloor = null;
  if (!from3d) scene3d?.clear();
}

// ---------- ลิงก์ตรง: ?b=B08, ?r=15-409 และ #b8 แบบเดิมของ v0.5 ----------
function setUrl(p: { b?: string; r?: string; from?: string; to?: string }) {
  const u = new URL(location.href);
  for (const k of ['b', 'r', 'from', 'to']) u.searchParams.delete(k); u.hash = '';
  if (p.b) u.searchParams.set('b', p.b);
  if (p.r) u.searchParams.set('r', p.r);
  if (p.from) u.searchParams.set('from', p.from);
  if (p.to) u.searchParams.set('to', p.to);
  try { history.replaceState(null, '', u); } catch { /* file:// */ }
}
function openFromUrl(): boolean {
  const sp = new URLSearchParams(location.search);
  if (openRouteUrl(sp)) return true;
  const r = sp.get('r'), bq = sp.get('b');
  const hm = location.hash.match(/^#b(\d+)$/i);
  if (r) {
    const hit = findRoomExact(r) ?? findRooms(r, 1)[0];
    if (hit) { select(hit.b, { room: hit }); return true; }
    toast(`ไม่พบข้อมูลห้อง ${r}`);
  }
  const b = bq ? findBuilding(bq) : hm ? byNum.get(Number(hm[1])) : undefined;
  if (b) { select(b); return true; }
  if (bq || hm) toast(`ไม่พบข้อมูลอาคาร ${bq ?? location.hash}`);
  return false;
}
addEventListener('hashchange', () => {
  const m = location.hash.match(/^#b(\d+)$/i);
  if (m && panelBuilding()?.num !== Number(m[1])) openFromUrl();
});

initPanel({
  onClose: () => deselect(),
  onFloor: (b, f) => { curFloor = f; scene3d?.setFloorOf(b.code, f); },
  onSelect: (b) => select(b),
  onRoute: (b) => { const f = curFloor; deselect(); openRoute({ from: null, to: placeOf(b, b.name, f) }); },
});

// ---------- เส้นทาง + ตำแหน่งปัจจุบัน ----------
let me: Me | null = null;
type P = ReturnType<typeof routeState>['from'];
const endsOf = (...p: P[]) => p.flatMap((x) => (x?.kind === 'b' ? [x.b] : []));
initRoute({
  draw: (r, from, to, fit) => {
    const ends = endsOf(from, to);
    setRoute(r, ends); scene3d?.setRoute(r, ends.map((b) => b.code), fit && is3d);
    if (routing()) { const u = new URL(routeLink()).searchParams; setUrl({ from: u.get('from') ?? '', to: u.get('to') ?? '' }); }
    if (fit && !is3d) requestAnimationFrame(fitRoute);
  },
  me: (m) => { me = m; setMe(m?.at ?? null, m ? m.acc / M_PER_PT : 0); scene3d?.setMe(m?.at ?? null); },
  look: (p) => { if (!is3d) flyPt(p); },
  walk: () => { toggleWalk(is3d); if (is3d && walkState().playing) scene3d?.followWalker(); },
  // จัดแผนที่ใหม่ให้พ้นแผง (เปิด) / กลับมุมมองโซน (ปิด) · ถ้ามีเส้นทางหรือเลือกอาคารต่อ คำสั่งนั้นจะทับเอง
  open: (on) => { closeResults(); list.close(); if (!on) setUrl({}); if (!is3d) { const z = zoneAtView(); requestAnimationFrame(() => goZone(z)); } },
  view: () => setView(!is3d),
});
$('tRoute').onclick = () => { deselect(); openRoute(); };
$('zMe').onclick = $('bMe').onclick = () => showMe();


/** พื้นที่ที่แถบค้นหาและ panel บังอยู่ (px) — ใช้วางอาคารที่เลือกให้อยู่ในช่องที่มองเห็น ทั้ง 2D และ 3D */
function panelInsets() {
  const top = $('top').getBoundingClientRect().bottom + 8;
  const open = !!panelBuilding() || routing(), home = $('home');
  const p = $(routing() ? 'route' : 'panel');
  return {
    top,
    // แถบหน้าแรกบังแผนที่ซ้ายมือ (คอม) / ด้านล่าง (มือถือ)
    left: !open && !is3d && !isMobile() ? home.offsetWidth + 24 : 0,
    right: isMobile() ? 0 : open ? p.offsetWidth + 24 : is3d ? 0 : 64,
    bottom: !isMobile() ? 0 : open ? (routing() ? routeSheet : panelSheet).peek() : is3d ? 0 : home.offsetHeight,
  };
}
initMap($('map2d'), $('tags2d'), { onPick, onEmpty: () => { closeResults(); } }, panelInsets);

// ---------- โซน ----------
let curZone = 0;
onViewChange(() => {
  if (is3d) return;
  const z = zoneAtView();
  if (z === curZone) return;
  curZone = z;
  document.querySelectorAll<HTMLElement>('.zbtn').forEach((b) => { const on = Number(b.dataset.z) === z; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
});
$('zIn').onclick = () => zoomBy(1.5);
$('zOut').onclick = () => zoomBy(1 / 1.5);
document.querySelectorAll<HTMLElement>('.zbtn').forEach((btn) => (btn.onclick = () => {
  const z = Number(btn.dataset.z) as ZoneNum;
  if (is3d && scene3d) scene3d.goZone(z); else goZone(z);
}));

// ---------- ค้นหา ----------
const q = $('q') as HTMLInputElement, res = $('results');
let hits: Hit[] = [], act = 0;
const IC = {
  room: '<svg viewBox="0 0 24 24"><path d="M5 21V4a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v17"/><path d="M3 21h18"/><circle cx="15" cy="12" r="1"/></svg>',
  bld: '<svg viewBox="0 0 24 24"><path d="M4 21V8l8-5 8 5v13"/><path d="M9 21v-6h6v6"/></svg>',
  task: '<svg viewBox="0 0 24 24"><path d="M9 11l3 3 8-8"/><path d="M20 12v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h9"/></svg>',
};
const closeResults = () => { res.classList.remove('on'); q.setAttribute('aria-expanded', 'false'); q.removeAttribute('aria-activedescendant'); };
const openResults = () => { res.classList.add('on'); q.setAttribute('aria-expanded', 'true'); };

function quickTasks() {
  hits = popularTasks();
  res.innerHTML = `<div class="rh">บริการที่ใช้บ่อย</div><div class="qt">${hits.map((h, i) => `<button data-i="${i}">${esc(h.type === 'task' ? h.t.l : '')}</button>`).join('')}</div>`;
  openResults();
  res.querySelectorAll<HTMLElement>('.qt button').forEach((btn) => (btn.onclick = () => { q.blur(); pick(hits[Number(btn.dataset.i)]); }));
}
function doSearch() {
  if (!q.value.trim()) { if (document.activeElement === q) quickTasks(); else closeResults(); return; }
  hits = search(q.value);
  act = 0;
  renderRes();
}
function renderRes() {
  let html = '', last = '';
  hits.forEach((h, i) => {
    const T = h.type;
    if (T !== last) { html += `<div class="rh">${T === 'room' ? 'ห้อง' : T === 'task' ? 'บริการ' : 'อาคาร'}</div>`; last = T; }
    const bn = `${h.b.code} ${esc(h.b.name)}`, a = i === act ? ' act' : '', at = `id="res${i}" role="option" aria-selected="${i === act}" tabindex="-1" data-i="${i}"`;
    if (h.type === 'task') html += `<button class="res task${a}" ${at}><span class="ico">${IC.task}</span><span>${esc(h.t.l)}<span class="sub">${esc(h.t.u?.n ?? '')} · ${h.t.f ? 'ชั้น ' + h.t.f : 'ไม่ระบุชั้น'} · ${bn}</span></span></button>`;
    else if (h.type === 'room') html += `<button class="res room${a}" ${at}><span class="ico">${IC.room}</span><span>ห้อง <b class="mono">${esc(h.r.roomNumber)}</b> · ${h.r.floor ? 'ชั้น ' + h.r.floor : 'ไม่ระบุชั้น'}${h.r.inferred || !h.r.room?.verified ? ' <span class="pend">รอตรวจสอบ</span>' : ''}<span class="sub">${h.r.room?.note ? esc(h.r.room.note.replace(/^รหัสในระบบจองห้อง[^·]*· /, '').slice(0, 48)) + ' · ' : ''}${bn} · ${ZONES[h.b.zone].short}</span></span></button>`;
    else html += `<button class="res${a}" ${at}><span class="ico">${IC.bld}</span><span class="n">${h.b.code}</span>${esc(h.b.name)}<span class="z">${ZONES[h.b.zone].short}</span></button>`;
  });
  res.innerHTML = html || '<div class="res empty">ไม่พบข้อมูลที่ค้นหา โปรดระบุชื่อบริการ เช่น ชำระค่าลงทะเบียน, กยศ. หรือเลขห้อง เช่น 15-409</div>';
  openResults();
  if (hits[act]) { q.setAttribute('aria-activedescendant', 'res' + act); $('res' + act).scrollIntoView({ block: 'nearest' }); } else q.removeAttribute('aria-activedescendant');
  res.querySelectorAll<HTMLElement>('.res[data-i]').forEach((el) => (el.onclick = () => { pick(hits[Number(el.dataset.i)]); q.blur(); }));
}
function pick(h?: Hit) {
  if (!h) return;
  if (h.type === 'task') select(h.b, { task: h.t });
  else if (h.type === 'room') select(h.b, { room: h.r });
  else select(h.b);
}
q.addEventListener('input', doSearch);
q.addEventListener('focus', doSearch);
q.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowDown') { act = Math.min(act + 1, hits.length - 1); renderRes(); e.preventDefault(); }
  else if (e.key === 'ArrowUp') { act = Math.max(act - 1, 0); renderRes(); e.preventDefault(); }
  else if (e.key === 'Enter' && hits[act]) { pick(hits[act]); q.blur(); }
  else if (e.key === 'Escape') { closeResults(); q.blur(); }
});
document.addEventListener('pointerdown', (e) => { if (!(e.target as Element).closest('.search')) closeResults(); });
addEventListener('keydown', (e) => {
  if (e.target === q) return;
  if (e.key === '/') { e.preventDefault(); q.focus(); }
  else if (e.key === 'Escape') { if (list.open) return; if (layersEl.classList.contains('on')) { showLayers(false); $('tLayers').focus(); return; } if (routing()) closeRoute(); else deselect(); }
});

// ---------- แผงชั้นข้อมูล ----------
const layerState: Record<LayerName, boolean> = { buildings: true, labels: true, zones: true, services: true, trees: true };
const layersEl = $('layers');
const showLayers = (on: boolean) => { layersEl.classList.toggle('on', on); $('tLayers').setAttribute('aria-expanded', String(on)); };
$('tLayers').onclick = (e) => { e.stopPropagation(); showLayers(!layersEl.classList.contains('on')); };
document.addEventListener('pointerdown', (e) => { if (!(e.target as Element).closest('#layers,#tLayers')) showLayers(false); });
layersEl.querySelectorAll<HTMLInputElement>('input[data-layer]').forEach((inp) => (inp.onchange = () => {
  const k = inp.dataset.layer as LayerName;
  layerState[k] = inp.checked;
  setLayer(k, inp.checked);
  scene3d?.setLayer(k, inp.checked);
}));

// ---------- รายการอาคาร ----------
$('tList').onclick = () => list.showModal();
$('lClose').onclick = () => list.close();
list.addEventListener('click', (e) => { if (e.target === list) list.close(); });
$('listBody').innerHTML = ([1, 2, 3] as ZoneNum[]).map((z) =>
  `<div class="zone-h">โซน ${z} · ${ZONES[z].name}</div>` +
  BLDGS.filter((b) => b.zone === z).map((b) => `<button class="li" data-n="${b.num}"><span class="n">${b.code}</span><span class="d" style="background:${CATS[b.cat].c}"></span>${esc(b.name)}</button>`).join('')).join('');
$('listBody').querySelectorAll<HTMLElement>('.li').forEach((el) => (el.onclick = () => select(byNum.get(Number(el.dataset.n))!)));

// ---------- แถบหน้าแรก: บริการที่ใช้บ่อย + กรองตามหมวด ----------
{
  const tasks = popularTasks();
  $('hTasks').innerHTML = tasks.map((h, i) => `<button data-i="${i}">${esc(h.type === 'task' ? h.t.l : '')}</button>`).join('');
  $('hTasks').querySelectorAll<HTMLElement>('button').forEach((b) => (b.onclick = () => pick(tasks[Number(b.dataset.i)])));
  const used = (Object.keys(CATS) as CatKey[]).filter((c) => BLDGS.some((b) => b.cat === c));
  $('hCats').innerHTML = used.map((c) => `<button data-c="${c}" aria-pressed="false" style="--c:${CATS[c].c}"><i></i>${esc(CATS[c].name)}</button>`).join('');
  $('hCats').querySelectorAll<HTMLElement>('button').forEach((b) => (b.onclick = () => {
    const on = b.getAttribute('aria-pressed') !== 'true';
    $('hCats').querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', 'false'));
    b.setAttribute('aria-pressed', String(on));
    toast(on ? `แสดงเฉพาะ${CATS[b.dataset.c as CatKey].name}` : 'แสดงทุกหมวด');
    setCategory(on ? (b.dataset.c as CatKey) : null);
  }));
}

// ---------- เมนูมือถือ ----------
{
  const menu = $('menu') as HTMLDialogElement, close = () => menu.close();
  // ตัวกรองหมวดอยู่ในเมนูบนมือถือ และอยู่บนหน้าแรกในคอม/iPad
  const mq = matchMedia('(max-width:760px)'), place = () => (mq.matches ? $('mCats') : $('home')).append($('hCats'));
  mq.addEventListener('change', () => { close(); place(); }); place();
  $('hCats').addEventListener('click', () => { if (menu.open) close(); });
  $('tMenu').onclick = () => {
    $('mNight').setAttribute('aria-checked', String(isNight()));
    $('mCam').hidden = !is3d; $('mMsg').textContent = ''; $('mInstall').hidden = matchMedia('(display-mode:standalone)').matches;
    document.querySelectorAll<HTMLElement>('#mCam button').forEach((b) => b.setAttribute('aria-pressed', $(b.dataset.c!).getAttribute('aria-pressed') ?? 'false'));
    closeResults(); menu.showModal();
  };
  $('mClose').onclick = close;
  menu.addEventListener('click', (e) => { if (e.target === menu) close(); });
  $('mZones').onclick = (e) => { const z = (e.target as HTMLElement).dataset.z; if (z) { close(); deselect(); closeRoute(); requestAnimationFrame(() => document.querySelector<HTMLElement>(`.zbtn[data-z="${z}"]`)!.click()); } };
  $('mCam').onclick = (e) => { const c = (e.target as HTMLElement).dataset.c; if (c) { close(); $(c).click(); } };
  $('mList').onclick = () => { close(); list.showModal(); };
  $('mLayers').onclick = () => { close(); showLayers(true); };
  $('mNight').onclick = () => { $('tNight').click(); $('mNight').setAttribute('aria-checked', String(isNight())); };
  $('mShare').onclick = () => { close(); $('hShare').click(); };
  // เพิ่มไอคอนไว้ที่หน้าจอ: Android ใช้หน้าต่างติดตั้งของเบราว์เซอร์ · iPhone/เบราว์เซอร์ในแอปบอกวิธี
  let ask: (Event & { prompt(): Promise<unknown> }) | null = null;
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); ask = e as typeof ask; });
  $('mInstall').onclick = async () => {
    if (ask) { const a = ask; ask = null; close(); await a.prompt(); return; }
    const ua = navigator.userAgent;
    $('mMsg').textContent = /Line\/|FBAN|FBAV|Instagram/i.test(ua) ? 'โปรดเปิดเว็บไซต์ด้วย Chrome หรือ Safari ก่อน แล้วเลือกเมนูนี้อีกครั้ง'
      : /iPhone|iPad|iPod/.test(ua) ? 'กดปุ่มแชร์ของ Safari แล้วเลือก "เพิ่มไปยังหน้าจอโฮม"' : 'เปิดเมนูของเบราว์เซอร์ แล้วเลือก "เพิ่มลงในหน้าจอหลัก" หรือ "ติดตั้งแอป"';
  };
}

$('hShare').onclick = async () => {
  const url = location.origin + location.pathname;
  if (navigator.share) { try { await navigator.share({ title: 'VRU Smart Map', text: 'แผนที่ค้นหาอาคารและห้องเรียน มหาวิทยาลัยราชภัฏวไลยอลงกรณ์ ในพระบรมราชูปถัมภ์', url }); return; } catch (e) { if ((e as Error).name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(url); toast('คัดลอกลิงก์เว็บไซต์เรียบร้อยแล้ว'); } catch { toast(url); }
};

openFromUrl();
if (again('get') === '1') { again('done'); setView(true); }

// ---------- ใช้ได้ตอนเน็ตไม่ดี: service worker (เฉพาะเว็บที่ build แล้ว) ----------
if (import.meta.env.PROD && 'serviceWorker' in navigator && location.protocol !== 'file:') {
  addEventListener('load', () => { navigator.serviceWorker.register('./sw.js').catch((e) => console.warn('sw', e)); });
}
