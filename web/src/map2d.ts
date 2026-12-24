/**
 * แผนผัง 2D (SVG) วาดจาก plan.json — หน้าแรกที่โหลดเร็ว ไม่พึ่ง three.js
 * พิกัดทั้งหมดเป็น pt ของแผนผัง: บน (y น้อย, ถนนพหลโยธิน) = ตะวันออก, ขวา (x มาก) = ใต้, ซ้าย = เหนือ
 * ป้ายชื่อและจุดบริการเป็น HTML ทับบน SVG (คลาส .tag / .svcpin เดียวกับฉาก 3D)
 */
import { BLDGS, MAP, byNum, type Bld, type Pt, type Rect } from './catalog.ts';
import { CATS, ZONE_Y, type CatKey, type ZoneNum } from './data/services.ts';
import { lampPoints } from './lamps.ts';
import { stepWalk } from './walk.ts';

type Mark = { p: Pt; el: HTMLElement };
export type LayerName = 'buildings' | 'labels' | 'zones' | 'services' | 'trees';

const NS = 'http://www.w3.org/2000/svg';
/** ขอบเขตแผนผัง (pt) เดียวกับมินิแมปของ v0.5 */
const BOUNDS = { x0: 38, y0: 117, x1: 622, y1: 2106 };
const ZONE_CENTER: Record<ZoneNum, number> = { 1: 420, 2: 1010, 3: 1760 };
const ZONE_SPAN: Record<ZoneNum, [number, number]> = { 1: [117, ZONE_Y[0]], 2: [ZONE_Y[0], ZONE_Y[1]], 3: [ZONE_Y[1], BOUNDS.y1] };
const phone = matchMedia('(max-width:760px)');
const NAME_SCALE = 1.35; // px ต่อ pt ที่เริ่มแสดงชื่ออาคารเต็ม

interface Handlers { onPick(b: Bld): void; onEmpty(): void }
interface Insets { top: number; right: number; bottom: number; left: number }

let svg: SVGSVGElement, host: HTMLElement, tagsEl: HTMLElement;
let W = 0, H = 0;
const view = { x: 337, y: 400, s: 1 };
let anim: { from: typeof view; to: typeof view; t0: number; d: number } | null = null;
let selected: Bld | null = null;
let h: Handlers;
let insets: () => Insets = () => ({ top: 0, right: 0, bottom: 0, left: 0 });
const layers: Record<LayerName, boolean> = { buildings: true, labels: true, zones: true, services: true, trees: true };
const tags = new Map<number, HTMLElement>();
const pins: { b: Bld; el: HTMLElement }[] = [];
const bldEls = new Map<number, SVGGElement>();
let dirty = true;

const el = <K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number>, parent?: Element) => {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  parent?.appendChild(e);
  return e;
};
const pts = (p: Pt[]) => p.map(([x, y]) => `${x},${y}`).join(' ');
const short = (n: string) => n.replace(/^อาคาร/, '').replace(/\s*\(.*?\)/, (m) => (m.length > 14 ? '' : m)).trim();

export function initMap(container: HTMLElement, tagLayer: HTMLElement, handlers: Handlers, getInsets: () => Insets) {
  host = container; tagsEl = tagLayer; h = handlers; insets = getInsets;
  svg = el('svg', { id: 'svg2d', tabindex: 0, role: 'application', 'aria-label': 'แผนผังมหาวิทยาลัย ใช้ปุ่มลูกศรเพื่อเลื่อน เครื่องหมายบวกและลบเพื่อขยายหรือย่อ หรือเปิดรายการอาคารที่ปุ่มมุมขวาบน' }) as SVGSVGElement;
  host.appendChild(svg);
  draw();
  resize();
  Object.assign(view, zoneView(1));
  clampView(view);
  bindInput();
  addEventListener('resize', () => { resize(); dirty = true; });
  requestAnimationFrame(loop);
}

function draw() {
  const g = (id: string) => el('g', { id }, svg);
  const ground = g('m-ground');
  el('rect', { x: -900, y: -700, width: 2500, height: 3500, class: 'm-out' }, ground);
  el('rect', { x: 42, y: 215, width: 578, height: 1890, class: 'm-campus' }, ground);
  el('rect', { x: -900, y: 137, width: 2500, height: 78, class: 'm-hwy' }, ground);
  for (const p of MAP.field) el('polygon', { points: pts(p), class: 'm-field' }, ground);
  for (const p of MAP.garden) el('polygon', { points: pts(p), class: 'm-garden' }, ground);
  for (const p of MAP.forest) el('polygon', { points: pts(p), class: 'm-forest' }, ground);
  for (const p of MAP.parking) el('polygon', { points: pts(p), class: 'm-park' }, ground);
  for (const p of MAP.water) el('polygon', { points: pts(p), class: 'm-water' }, ground);
  for (const [x, y, w, hh] of MAP.courts) el('rect', { x, y, width: w, height: hh, class: y > 1850 ? 'm-court sand' : 'm-court' }, ground);
  // ถนน: ขอบทาง → ผิวถนน → เส้นกลาง (เส้นประ = รอทีมยืนยันแนว)
  const rc = el('g', { class: 'm-rcase' }, ground), rf = el('g', { class: 'm-roads' }, ground), rl = el('g', { class: 'm-rline' }, ground);
  for (const [w, p, guess] of MAP.roads) {
    el('polyline', { points: pts(p), 'stroke-width': w + 1.8, class: guess ? 'gs' : '' }, rc);
    el('polyline', { points: pts(p), 'stroke-width': w, class: w < 6 ? 'path' : '' }, rf);
    if (w >= 9 && !guess) el('polyline', { points: pts(p) }, rl);
  }
  const deco = el('g', { class: 'm-deco' }, ground), D = MAP.deco;
  for (const [x, y, rx, ry] of D.island) el('ellipse', { cx: x, cy: y, rx, ry, class: 'm-garden' }, deco);
  for (const [x, y] of D.fountains) for (const r of [5, 2]) el('circle', { cx: x, cy: y, r, class: 'm-fount' }, deco);
  for (const [x, y, w, hh] of D.decks) el('rect', { x, y, width: w, height: hh, class: 'm-deck' }, deco);
  for (const [x, y, w, hh] of D.sheds) el('rect', { x, y, width: w, height: hh, rx: 1, class: 'm-shed' }, deco);
  for (const [x, y, r] of D.pavilions) el('circle', { cx: x, cy: y, r, class: 'm-pav' }, deco);
  el('circle', { cx: D.waterTower[0], cy: D.waterTower[1], r: 5, class: 'm-tower' }, deco);

  const text = g('m-text');
  for (const [x, y, t] of [[330, 194, 'ถนนพหลโยธิน'], [355, 233, 'ออก'], [431, 233, 'เข้า'], [345, 1391, 'คลอง']] as [number, number, string][]) el('text', { x, y, class: t.length < 5 ? 'minor' : '' }, text).textContent = t;

  const zones = g('m-zones');
  for (const z of [1, 2, 3] as ZoneNum[]) {
    const [a, b] = ZONE_SPAN[z];
    el('rect', { x: 42, y: Math.max(a, 215), width: 578, height: b - Math.max(a, 215), class: `m-zone z${z}` }, zones);
  }
  for (const y of ZONE_Y) el('line', { x1: 30, x2: 635, y1: y, y2: y, class: 'm-zline' }, zones);

  // ต้นไม้: path เดียว (เบากว่า circle 1,000 กว่าวง)
  const trees = g('m-trees');
  const d = MAP.trees.map(([x, y, s]) => { const r = 3.9 * s; return `M${x - r},${y}a${r},${r} 0 1,0 ${2 * r},0a${r},${r} 0 1,0 ${-2 * r},0`; }).join('');
  el('path', { d, class: 'm-tree' }, trees);

  // เงาตามความสูงจริง (จำนวนชั้น) แยกชั้นไว้ใต้อาคารทุกหลัง
  const rot = (r: Rect): Record<string, string> => (r[5] ? { transform: `rotate(${r[5]} ${r[0] + r[2] / 2} ${r[1] + r[3] / 2})` } : {});
  const sh = g('m-shadow');
  for (const b of BLDGS) for (const r of b.rects) {
    const hgt = Math.min(12, (r[4] || b.floors) * 0.95), q = el('g', { transform: `translate(${-hgt * 0.62} ${hgt})` }, sh);
    el('rect', { x: r[0], y: r[1], width: r[2], height: r[3], rx: 1.2, ...rot(r) }, q);
  }
  // กลางคืน (แสดงด้วย CSS เมื่อ data-theme=night): แสงฟุ้งรอบอาคาร + โคมไฟริมถนน
  const glow = g('m-glow');
  for (const b of BLDGS) if (b.kind !== 'stand' && b.kind !== 'greenhouse') for (const r of b.rects) for (const o of b.kind === 'houses' ? [1.6] : [2.2, 5.5]) el('rect', { x: r[0] - o, y: r[1] - o, width: r[2] + 2 * o, height: r[3] + 2 * o, rx: o + 1, ...rot(r) }, glow);
  const lamps = lampPoints(MAP.roads), dots = (r: number) => lamps.map(([x, y]) => `M${(x - r).toFixed(1)},${y.toFixed(1)}a${r},${r} 0 1,0 ${2 * r},0a${r},${r} 0 1,0 ${-2 * r},0`).join('');
  for (const r of [9, 5, 1.3]) el('path', { d: dots(r), class: r < 2 ? 'lamp' : 'halo' }, glow);
  const blds = g('m-blds');
  for (const b of BLDGS) {
    const gb = el('g', { class: 'm-b', 'data-n': b.num, style: `--c:${CATS[b.cat].c}` }, blds) as SVGGElement;
    el('title', {}, gb).textContent = `${b.code} ${b.name}`;
    if (b.kind === 'stand') { // สนามกีฬา: กดที่ลู่หรือสนามก็เลือกได้
      const { cx, cy, L, W: w } = MAP.stadium;
      const oval = (i: number, cls: string) => el('rect', { x: cx - L / 2 + i, y: cy - w / 2 + i, width: L - 2 * i, height: w - 2 * i, rx: w / 2 - i, class: cls }, gb);
      oval(0, 'm-track'); for (const i of [4, 8]) oval(i, 'm-lane'); oval(12.5, 'm-pitch');
      const x0 = cx - 73, x1 = cx + 73, y0 = cy - w / 2 + 16, y1 = cy + w / 2 - 16;
      el('path', { d: `M${x0},${y0}H${x1}V${y1}H${x0}ZM${cx},${y0}V${y1}`, class: 'm-mark' }, gb); el('circle', { cx, cy, r: 12, class: 'm-mark' }, gb);
    }
    for (const r of b.rects) {
      const [x, y, w, hh] = r, box = el('g', rot(r), gb), t = r[7];
      el('rect', { x, y, width: w, height: hh, rx: b.kind === 'octagon' ? w * 0.3 : 1.2, class: 'm-roof' }, box);
      if (b.kind === 'pool') { el('rect', { x: 203, y: 390, width: 21, height: 37, class: 'm-poolw' }, box); continue; }
      if (w * hh < 160 || b.kind === 'stand') continue;
      // เส้นหลังคา: จั่ว/ปั้นหยา = สันกลาง, แบน = ขอบดาดฟ้า
      const long = w >= hh, m = Math.min(w, hh), i = t === 'hip' || !t ? m * 0.42 : 0;
      if (t === 'flat') el('rect', { x: x + 2, y: y + 2, width: w - 4, height: hh - 4, class: 'm-ridge' }, box);
      else {
        const a = long ? [x + i, y + hh / 2] : [x + w / 2, y + i], c = long ? [x + w - i, y + hh / 2] : [x + w / 2, y + hh - i];
        el('path', { d: `M${a}L${c}` + (i ? (long ? `M${x},${y}L${a}L${x},${y + hh}M${x + w},${y}L${c}L${x + w},${y + hh}` : `M${x},${y}L${a}L${x + w},${y}M${x},${y + hh}L${c}L${x + w},${y + hh}`) : ''), class: 'm-ridge' }, box);
        el('rect', long ? { x, y: y + hh / 2, width: w, height: hh / 2, class: 'm-shade' } : { x: x + w / 2, y, width: w / 2, height: hh, class: 'm-shade' }, box);
      }
    }
    bldEls.set(b.num, gb);
  }

  const rg = g('m-route'); // เส้นทาง + วงความคลาดเคลื่อนของตำแหน่งปัจจุบัน
  rtEl = { acc: el('circle', { r: 0, class: 'acc' }, rg), door: el('path', { class: 'door' }, rg), edge: el('path', { class: 'edge' }, rg), line: el('path', { class: 'line' }, rg) };
  for (const [k, cls] of [['from', 'rmk s'], ['to', 'rmk e'], ['me', 'rmk me']] as const) { const e = document.createElement('div'); e.className = cls + ' hide'; tagsEl.appendChild(e); marks[k] = { p: [0, 0], el: e }; }
  walkEl = document.createElement('div'); walkEl.className = 'wkr hide'; tagsEl.appendChild(walkEl);
  walkEl.innerHTML = '<svg viewBox="0 0 32 44"><ellipse cx="16" cy="41" rx="9" ry="2.6" fill="rgba(0,0,0,.28)"/><g class="b"><path class="l1" d="M14 27v11"/><path class="l2" d="M18 27v11"/><rect x="8" y="14" width="6" height="12" rx="2.5" fill="#1f7a4c"/><rect x="10" y="13" width="12" height="16" rx="5" fill="#fff" stroke="#1d3327" stroke-width="1.4"/><circle cx="16" cy="8" r="6" fill="#f0c49a" stroke="#1d3327" stroke-width="1.4"/><path d="M10 7a6 6 0 0 1 12 0c-3-1-4-2-6-2s-3 1-6 2z" fill="#2b1d14"/></g></svg>'.replace(/\.(\d)00"/g, '.$1"');
  for (const b of BLDGS) {
    const t = document.createElement('div');
    t.className = 'tag';
    t.style.setProperty('--c', CATS[b.cat].c);
    t.innerHTML = `<i></i>${b.code[0]==='U'?b.code:b.code.slice(1)}<span>${short(b.name)}</span>`;
    t.addEventListener('click', (e) => { e.stopPropagation(); h.onPick(b); });
    tagsEl.appendChild(t);
    tags.set(b.num, t);
    if (b.web || b.services.length) {
      const p = document.createElement('div');
      p.className = 'svcpin';
      p.title = 'มีข้อมูลบริการ: ' + b.name;
      p.innerHTML = '<svg viewBox="0 0 24 24"><path d="M12 11v6"/><path d="M12 7h.01"/></svg>';
      p.addEventListener('click', (e) => { e.stopPropagation(); h.onPick(b); });
      tagsEl.appendChild(p);
      pins.push({ b, el: p });
    }
  }
}

let rtEl: Record<'acc' | 'door' | 'edge' | 'line', SVGElement>;
let walkEl: HTMLElement;
const marks = {} as Record<'from' | 'to' | 'me', Mark>, keep = new Set<Bld>();
let rtBox: [number, number, number, number] | null = null, rtPts: Pt[] = [];
const mark = (k: keyof typeof marks, p: Pt | null) => { marks[k].el.classList.toggle('hide', !p); if (p) marks[k].p = p; dirty = true; };
/** วาดเส้นทาง · ends = อาคารต้นทาง/ปลายทาง ให้ป้ายชื่อเต็มแสดงเสมอ */
export function setRoute(r: { path: Pt[]; from: Pt; to: Pt } | null, ends: Bld[]) {
  const d = r ? 'M' + r.path.map((p) => p.map((v) => v.toFixed(1)).join()).join('L') : '';
  rtEl.line.setAttribute('d', d); rtEl.edge.setAttribute('d', d);
  rtEl.door.setAttribute('d', r ? `M${r.from}L${r.path[0]}M${r.path[r.path.length - 1]}L${r.to}` : '');
  rtPts = r ? r.path.flatMap((p, i) => { const a = r.path[i - 1] ?? p, n = Math.max(1, Math.ceil(Math.hypot(p[0] - a[0], p[1] - a[1]) / 12)); return Array.from({ length: n }, (_, k): Pt => [a[0] + ((p[0] - a[0]) * (k + 1)) / n, a[1] + ((p[1] - a[1]) * (k + 1)) / n]); }) : [];
  mark('from', r && r.from); mark('to', r && r.to);
  keep.clear(); ends.forEach((b) => keep.add(b));
  const P = r ? [...r.path, r.from, r.to] : []; rtBox = r ? [Math.min(...P.map((p) => p[0])), Math.min(...P.map((p) => p[1])), Math.max(...P.map((p) => p[0])), Math.max(...P.map((p) => p[1]))] : null;
}
export function fitRoute() {
  if (!rtBox) return; const [x0, y0, x1, y1] = rtBox, i = insets();
  const s = Math.max(0.35, Math.min(2.4, (W - i.left - i.right - 80) / (x1 - x0 + 24), (H - i.top - i.bottom - 96) / (y1 - y0 + 12)));
  animateTo(viewFor((x0 + x1) / 2, (y0 + y1) / 2 - 22 / s, s)); // เผื่อป้ายชื่อเหนือหมุดบนสุด
}
/** ตำแหน่งปัจจุบัน (r = ความคลาดเคลื่อน หน่วย pt) */
export function setMe(p: Pt | null, r = 0) { for (const [k, v] of [['cx', p?.[0] ?? 0], ['cy', p?.[1] ?? 0], ['r', p ? r : 0]] as const) rtEl.acc.setAttribute(k, String(v)); mark('me', p); }
export const flyPt = (p: Pt) => animateTo(viewFor(p[0], p[1], Math.max(view.s, 1.9)), 500);

function resize() {
  const r = host.getBoundingClientRect();
  W = r.width; H = r.height;
}

const minScale = () => Math.min(W / (BOUNDS.x1 - BOUNDS.x0 + 40), H / (BOUNDS.y1 - BOUNDS.y0 + 40));
function clampView(v: typeof view) {
  v.s = Math.min(8, Math.max(minScale(), v.s));
  // เผื่อขอบ (px บนจอ) ให้เลื่อนอาคารริมแผนผังออกมาพ้นแถบค้นหา / panel ได้
  const i = insets();
  const hw = W / 2 / v.s, hh = H / 2 / v.s;
  const sx0 = (40 + i.left) / v.s, sx1 = (40 + i.right) / v.s, sy0 = (40 + i.top) / v.s, sy1 = (40 + i.bottom) / v.s;
  v.x = Math.min(BOUNDS.x1 + sx1 - hw, Math.max(BOUNDS.x0 - sx0 + hw, v.x));
  v.y = Math.min(BOUNDS.y1 + sy1 - hh, Math.max(BOUNDS.y0 - sy0 + hh, v.y));
  if (BOUNDS.x1 - BOUNDS.x0 + sx0 + sx1 <= hw * 2) v.x = (BOUNDS.x0 - sx0 + BOUNDS.x1 + sx1) / 2;
  if (BOUNDS.y1 - BOUNDS.y0 + sy0 + sy1 <= hh * 2) v.y = (BOUNDS.y0 - sy0 + BOUNDS.y1 + sy1) / 2;
}

const toWorld = (sx: number, sy: number) => ({ x: view.x + (sx - W / 2) / view.s, y: view.y + (sy - H / 2) / view.s });
const toScreen = (x: number, y: number) => ({ x: (x - view.x) * view.s + W / 2, y: (y - view.y) * view.s + H / 2 });

function zoomAt(sx: number, sy: number, factor: number) {
  const w = toWorld(sx, sy);
  view.s *= factor;
  clampView(view);
  view.x = w.x - (sx - W / 2) / view.s;
  view.y = w.y - (sy - H / 2) / view.s;
  clampView(view);
  dirty = true;
}

function bindInput() {
  const ptrs = new Map<number, { x: number; y: number }>();
  let start: { x: number; y: number; t: number; target: EventTarget | null; moved: boolean } | null = null;
  let pinch: { d: number; mx: number; my: number } | null = null;
  const local = (e: PointerEvent | WheelEvent) => { const r = svg.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };

  svg.addEventListener('pointerdown', (e) => {
    svg.setPointerCapture(e.pointerId);
    ptrs.set(e.pointerId, local(e));
    anim = null;
    if (ptrs.size === 1) start = { ...local(e), t: performance.now(), target: e.target, moved: false };
    else { start && (start.moved = true); pinch = null; }
  });
  svg.addEventListener('pointermove', (e) => {
    const prev = ptrs.get(e.pointerId);
    if (!prev) return;
    const p = local(e);
    ptrs.set(e.pointerId, p);
    if (ptrs.size === 1) {
      if (start && Math.hypot(p.x - start.x, p.y - start.y) > 6) start.moved = true;
      if (start?.moved) { view.x -= (p.x - prev.x) / view.s; view.y -= (p.y - prev.y) / view.s; clampView(view); dirty = true; }
    } else if (ptrs.size === 2) {
      const [a, b] = [...ptrs.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      if (pinch) {
        view.x -= (mx - pinch.mx) / view.s; view.y -= (my - pinch.my) / view.s;
        zoomAt(mx, my, d / pinch.d);
      }
      pinch = { d, mx, my };
    }
  });
  const end = (e: PointerEvent) => {
    ptrs.delete(e.pointerId);
    if (ptrs.size < 2) pinch = null;
    if (ptrs.size === 0 && start && !start.moved && performance.now() - start.t < 600) {
      const g = (start.target as Element | null)?.closest?.('.m-b') as SVGGElement | null;
      const b = g && byNum.get(Number(g.dataset.n));
      if (b) h.onPick(b); else h.onEmpty();
    }
    if (ptrs.size === 0) start = null;
  };
  svg.addEventListener('pointerup', end);
  svg.addEventListener('pointercancel', end);
  svg.addEventListener('keydown', (e) => {
    const mv = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, number[]>)[e.key];
    if (mv) { e.preventDefault(); animateTo({ x: view.x + (mv[0] * 90) / view.s, y: view.y + (mv[1] * 90) / view.s, s: view.s }, 160); }
    else if (e.key === '+' || e.key === '=') zoomBy(1.4);
    else if (e.key === '-') zoomBy(1 / 1.4);
  });
  svg.addEventListener('wheel', (e) => {
    e.preventDefault();
    const p = local(e);
    anim = null;
    zoomAt(p.x, p.y, Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)));
  }, { passive: false });
}

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
function animateTo(to: typeof view, d = 650) {
  clampView(to);
  anim = { from: { ...view }, to, t0: performance.now(), d };
}

/** วางจุด (x,y) ไว้กลางพื้นที่ที่ไม่ถูก panel / แถบค้นหาบัง */
function viewFor(x: number, y: number, s: number) {
  const i = insets();
  const sx = i.left + (W - i.left - i.right) / 2, sy = i.top + (H - i.top - i.bottom) / 2;
  return { x: x - (sx - W / 2) / s, y: y - (sy - H / 2) / s, s };
}

/** ปุ่มซูมและแป้นพิมพ์: ซูมรอบกลางพื้นที่ที่มองเห็น */
export function zoomBy(k: number) {
  const i = insets(), sx = i.left + (W - i.left - i.right) / 2, sy = i.top + (H - i.top - i.bottom) / 2, w = toWorld(sx, sy);
  animateTo(viewFor(w.x, w.y, Math.min(8, Math.max(minScale(), view.s * k))), 220);
}

export function flyTo(b: Bld) {
  const i = insets();
  const aw = W - i.left - i.right, ah = H - i.top - i.bottom;
  const s = Math.min(2.6, Math.max(1.4, Math.min(aw / (b.w + 160), ah / (b.h + 160))));
  animateTo(viewFor(b.cx, b.cy, s));
}

function zoneView(z: ZoneNum) {
  const [a, b] = ZONE_SPAN[z];
  const i = insets();
  const s = Math.min((W - i.left - i.right) / 596, (H - i.top - i.bottom) / (b - a + 40));
  // จอสูงกว่าโซน (มือถือ): ชิดขอบแผนผัง ไม่เหลือที่ว่างเหนือถนน
  const half = (H - i.top - i.bottom) / s / 2, lo = BOUNDS.y0 + half - 6, hi = BOUNDS.y1 - half + 6;
  return viewFor(331, lo > hi ? ZONE_CENTER[z] : Math.min(hi, Math.max(lo, ZONE_CENTER[z])), s);
}
export const goZone = (z: ZoneNum) => animateTo(zoneView(z));

export function setSelected(b: Bld | null) {
  if (selected) bldEls.get(selected.num)?.classList.remove('sel');
  selected = b;
  if (b) bldEls.get(b.num)?.classList.add('sel');
  dirty = true;
}

let only: CatKey | null = null;
/** แสดงเฉพาะหมวด (null = ทุกหมวด) */
export function setCategory(c: CatKey | null) {
  only = c;
  for (const b of BLDGS) bldEls.get(b.num)!.classList.toggle('dim', !!c && b.cat !== c);
  dirty = true;
}

export function setLayer(name: LayerName, on: boolean) {
  layers[name] = on;
  const id = { buildings: 'm-blds', zones: 'm-zones', trees: 'm-trees' } as Record<string, string>;
  if (name === 'buildings') for (const q of ['#m-shadow', '#m-glow']) svg.querySelector(q)!.classList.toggle('off', !on);
  if (id[name]) svg.querySelector('#' + id[name])!.classList.toggle('off', !on);
  dirty = true;
}

export const zoneAtView = (): ZoneNum => {
  const i = insets();
  const y = toWorld(W / 2, i.top + (H - i.top - i.bottom) / 2).y;
  return y < ZONE_Y[0] ? 1 : y < ZONE_Y[1] ? 2 : 3;
};
let onView: (() => void) | null = null;
export const onViewChange = (fn: () => void) => { onView = fn; };

function loop(now: number) {
  requestAnimationFrame(loop);
  if (anim) {
    const k = Math.min(1, (now - anim.t0) / anim.d), e = ease(k);
    // ซูมแบบ log ให้ความเร็วดูสม่ำเสมอ
    view.s = Math.exp(Math.log(anim.from.s) + (Math.log(anim.to.s) - Math.log(anim.from.s)) * e);
    view.x = anim.from.x + (anim.to.x - anim.from.x) * e;
    view.y = anim.from.y + (anim.to.y - anim.from.y) * e;
    if (k >= 1) anim = null;
    dirty = true;
  }
  // ตัวละคร: ขยับเฉพาะตัวมันเอง ไม่ต้องจัดป้ายใหม่ทั้งแผนที่ · ฉาก 3D เปิดอยู่ให้ฉากนั้นเดินแทน
  if (!document.body.classList.contains('mode3d')) {
    const w = stepWalk(now); walkEl.classList.toggle('hide', !w);
    if (w) { const p = toScreen(...w.at); walkEl.style.transform = `translate(${p.x}px,${p.y}px) scaleX(${w.dir[0] < -0.2 ? -1 : 1})`; walkEl.classList.toggle('go', w.playing); }
  }
  if (!dirty) return;
  dirty = false;
  svg.setAttribute('viewBox', `${view.x - W / 2 / view.s} ${view.y - H / 2 / view.s} ${W / view.s} ${H / view.s}`);
  svg.classList.toggle('far', view.s < 1);
  placeTags();
  onView?.();
}

/** ป้ายชื่อ: เรียงความสำคัญ แล้วซ่อนป้ายที่ทับกัน */
function placeTags() {
  const near = view.s >= NAME_SCALE;
  const boxes: [number, number, number, number][] = [];
  // เส้นทาง: กันพื้นที่ไว้ก่อน ป้ายอาคารอื่นไม่ทับเส้นและหมุด
  if (rtBox) { rtPts.forEach((q) => { const p = toScreen(...q); boxes.push([p.x - 7, p.y - 7, p.x + 7, p.y + 7]); }); for (const k of ['from', 'to'] as const) { const p = toScreen(...marks[k].p); boxes.push([p.x - 13, p.y - 30, p.x + 13, p.y + 12]); } }
  const order = [...BLDGS].sort((a, b) => prio(b) - prio(a));
  for (const b of order) {
    const t = tags.get(b.num)!;
    const p = toScreen(b.cx, b.cy - b.h / 2);
    const isSel = selected === b || keep.has(b);
    const show = (layers.labels && layers.buildings && (!only || b.cat === only)) || isSel;
    const wpx = near || isSel ? 30 + short(b.name).length * 6.2 : 30 + b.code.length * 7;
    const box: [number, number, number, number] = [p.x - wpx / 2, p.y - 30, p.x + wpx / 2, p.y - 6];
    const off = p.x < -60 || p.x > W + 60 || p.y < -20 || p.y > H + 40;
    const hit = !isSel && boxes.some((o) => box[0] < o[2] && box[2] > o[0] && box[1] < o[3] && box[3] > o[1]);
    if (!show || off || hit) { t.classList.add('hide'); continue; }
    boxes.push(box);
    t.classList.remove('hide');
    t.classList.toggle('near', near || isSel);
    t.classList.toggle('sel', isSel);
    t.style.transform = `translate(${p.x}px,${p.y}px) translate(-50%,calc(-100% - 6px))`;
  }
  for (const m of Object.values(marks)) { const p = toScreen(...m.p); m.el.style.transform = `translate(${p.x}px,${p.y}px)`; }
  for (const { b, el: pe } of pins) {
    const p = toScreen(b.cx + b.w / 2, b.cy - b.h / 2);
    // มือถือ: ภาพรวมไม่แสดงจุดบริการ (บังป้ายอาคาร) ซูมเข้าไปจึงเห็น
    const hide = !layers.services || (phone.matches && (view.s < 1.9 || !!selected)) || (!!only && b.cat !== only) || p.x < -30 || p.x > W + 30 || p.y < -30 || p.y > H + 30;
    pe.classList.toggle('hide', hide);
    if (!hide) pe.style.transform = `translate(${p.x - 13}px,${p.y - 13}px)`;
  }
}
const prio = (b: Bld) => (selected === b || keep.has(b) ? 1e9 : 0) + (b.web ? 5e5 : 0) + (b.cat === 'landmark' ? 3e5 : 0) + b.w * b.h;

