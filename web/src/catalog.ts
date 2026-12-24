/**
 * รวมข้อมูลอาคารทุกหลังให้หน้า 2D / panel / ค้นหาใช้ร่วมกัน (ไม่พึ่ง three.js)
 * - รูปทรงและตำแหน่ง: plan.json (รูปทรงจากแผนผัง 2559, เลขตามแผนผังใหม่ 1–57 + U1–U11)
 * - ข้อมูลที่ตรวจแล้วจาก Sheet: buildings.json, rooms.json, services.json (npm run import)
 * - ข้อมูลบริการจากเว็บไซต์มหาวิทยาลัย (ยังไม่ตรวจ): services.ts
 * - ห้องจากระบบจองห้อง V Rooms ของมหาวิทยาลัย: vrooms.json (npm run import:vrooms)
 * ลำดับความน่าเชื่อถือของห้อง: ชีตที่ตรวจแล้ว (แทนทั้งอาคาร) > ป้ายห้องที่ทีมถ่าย + V Rooms (รวมกัน)
 */
import plan from './data/plan.json';
import sheetBuildings from './data/buildings.json';
import sheetRooms from './data/rooms.json';
import sheetServices from './data/services.json';
import photoData from './data/photos.json';
import pendingData from './data/pending.json';
import vroomsData from './data/vrooms.json';
import { ABBR, ALIAS, BCODE, SERVICES, ZONE_Y, type BuildingServices, type CatKey, type ZoneNum } from './data/services.ts';
import type { Building, FloorService, Room, Zone } from './types.ts';

/** [x, y, กว้าง, ลึก, ชั้น?, องศา?, สีหลังคา?, ชนิดหลังคา?] */
export type Rect = [number, number, number, number, (number | null)?, number?, string?, string?];
export interface Look { wall: string; accent: string; glass?: string; facade?: string }
type PlanRow = [number, string, string, number, Rect[], (string | null)?, (Look | null)?];
export type Pt = [number, number];
export interface PlanMap {
  /** [กว้าง, จุด, 1 = รอทีมยืนยันแนว] */ roads: [number, Pt[], number?][]; water: Pt[][]; forest: Pt[][]; parking: Pt[][]; field: Pt[][]; garden: Pt[][];
  courts: [number, number, number, number][]; trees: [number, number, number][];
  stadium: { cx: number; cy: number; L: number; W: number };
  deco: { fountains: Pt[]; island: [number, number, number, number][]; waterTower: Pt; pavilions: [number, number, number][]; sheds: [number, number, number, number, string][]; decks: [number, number, number, number][] };
}

/** by: vru = แผนที่ทางการของมหาวิทยาลัย · team = ทีมถ่ายเอง */
export interface Photo { src: string; caption: string; by?: 'vru' | 'team' }

export interface Bld {
  /** เลขในแผนผังใหม่: 1–57, 101–111 (= U1–U11 ไม่มีเลขในแผนผัง) */
  num: number;
  /** รหัสใน Sheet: B08, U1 */
  code: string;
  name: string;
  planName: string;
  cat: CatKey;
  floors: number;
  rects: Rect[];
  kind?: string;
  /** สีจริงจากรูปอาคาร (scripts/lib/aerial.ts) */
  look: Look | null;
  /** พิกัดปลายทางนำทาง จากแผนที่ทางการของมหาวิทยาลัย */
  gps: [number, number];
  /** จุดกลางกรอบอาคารบนแผนผัง (pt) */
  cx: number;
  cy: number;
  /** ขนาดกรอบอาคาร (pt) */
  w: number;
  h: number;
  zone: ZoneNum;
  alias: string[];
  note: string;
  /** แถวในแท็บอาคารที่ import แล้ว (null = ยังไม่ตรวจ) */
  sheet: Building | null;
  rooms: Room[];
  services: FloorService[];
  /** รูปอ้างอิงจุดสำคัญ (คัดแล้ว: ไม่มีคน ลบ EXIF) */
  photos: Photo[];
  /** บริการจากเว็บไซต์มหาวิทยาลัย (รอตรวจสอบ) */
  web: BuildingServices | null;
}

const ZONE_NUM: Record<Zone, ZoneNum> = { front: 1, middle: 2, back: 3 };
const NOTE: Record<number, string> = {
  ...(plan as unknown as { NOTE?: Record<number, string> }).NOTE,
};

export const MAP = (plan as unknown as { MAP: PlanMap }).MAP;
const GEO = (plan as unknown as { GEO: { at: Record<number, [number, number]> } }).GEO;
/** รหัสเดิมที่รวมกับอาคารอื่นแล้ว (QR/ลิงก์เก่ายังใช้ได้) */
const MERGED = (plan as unknown as { MERGED: Record<number, number> }).MERGED;
export const codeOf = (num: number) => (num > 100 ? 'U' + (num - 100) : 'B' + String(num).padStart(2, '0'));
export const zoneOfY = (y: number): ZoneNum => (y < ZONE_Y[0] ? 1 : y < ZONE_Y[1] ? 2 : 3);

const sheetById = new Map((sheetBuildings as Building[]).map((b) => [b.id, b]));

/** ข้อมูลจากทีมที่ยังไม่ "ตรวจแล้ว" ใน Sheet (verified:false = ติดป้ายรอตรวจสอบ)
 *  แยกไฟล์ไว้ไม่ให้ npm run import เขียนทับ · เมื่อ Sheet มีข้อมูลที่ตรวจแล้ว ใช้ของ Sheet แทนอัตโนมัติ */
const PENDING_DATA = pendingData as unknown as Record<string, { floors?: number; note?: string; rooms?: Room[]; services?: FloorService[]; photos?: Photo[] }>;

/** V Rooms: แหล่งข้อมูลทางการแต่ยังไม่ตรวจหน้างาน */
export const VROOMS_SOURCE = (vroomsData as { source: string }).source;
const TH_MONTH = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
/** วันที่ของไฟล์ V Rooms จากชื่อไฟล์ vrooms-2569-12-15.csv → "15 ธ.ค. 2569" */
export const VROOMS_DATE = ((m) => (m ? `${+m[3]} ${TH_MONTH[+m[2] - 1]} ${m[1]}` : VROOMS_SOURCE))(VROOMS_SOURCE.match(/(\d{4})-(\d{2})-(\d{2})/));
const VROOMS = new Map<string, Room[]>();
for (const r of (vroomsData as { rooms: Room[] }).rooms) VROOMS.set(r.buildingId, [...(VROOMS.get(r.buildingId) ?? []), r]);

const keyOf = (s: string) => s.toLowerCase().replace(/^(ห้อง|room|rm\.?)/, '').replace(/[‐-―−_.\s-]/g, '');
const srcList = (r: Room) => (Array.isArray(r.src) ? r.src : r.src ? [r.src] : []);

/** อาคารที่เจ้าของโค้ดยืนยัน 22 ธ.ค. 2569 ว่าทีมตรวจห้องแล้วทั้งหมด (100 ปี, 75 ปี, เรียนรวมวิทยาศาสตร์) */
export const TEAM_CONFIRMED = new Set(['B02', 'B12', 'B29']);
/** ห้องถือว่าตรวจสอบแล้วเมื่อรู้ชั้น และ (ทีมยืนยันอาคารนั้น หรือมีในระบบจองห้อง V Rooms ที่ระบุอาคารได้ชัด)
 *  V Rooms ที่ไม่แยกอาคารย่อย (เช่น B38/B39) ยังรอตรวจ เพราะยังไม่รู้ว่าอยู่หลังไหน */
const confirmed = (r: Room) => r.floor > 0 && (TEAM_CONFIRMED.has(r.buildingId) || (srcList(r).includes('vrooms') && !/ไม่แยกอาคาร/.test(r.note ?? '')));

/** รวมห้องจากป้ายที่ทีมถ่าย (field) กับ V Rooms: เลขห้อง/ชั้นตามป้ายจริง, ชื่อ/ความจุตาม V Rooms */
function mergeRooms(field: Room[], vr: Room[]): Room[] {
  const out = new Map<string, Room>();
  for (const r of field) out.set(keyOf(r.roomNumber), { ...r, src: ['field'] });
  for (const v of vr) {
    const k = keyOf(v.roomNumber), f = out.get(k);
    if (!f) { out.set(k, { ...v, src: ['vrooms'] }); continue; }
    out.set(k, {
      ...f,
      floor: f.floor || v.floor,
      type: f.type ?? v.type,
      note: [v.note, f.note && f.note !== v.note ? f.note : null].filter(Boolean).join(' · ') || null,
      capacity: v.capacity ?? null,
      src: ['field', 'vrooms'],
    });
  }
  return [...out.values()].map((r) => ({ ...r, verified: confirmed(r) })).sort((a, b) => (a.floor || 99) - (b.floor || 99) || a.roomNumber.localeCompare(b.roomNumber, 'th', { numeric: true }));
}
export const roomSources = srcList;
/** อาคารที่จำนวนชั้นถูกปรับขึ้นตามเลขห้อง (ให้ check-data รายงาน) */
export const FLOORS_RAISED: { code: string; from: number; to: number }[] = [];

export const BLDGS: Bld[] = (plan as unknown as { B: PlanRow[] }).B.map(([num, planName, cat, floors, rects, kind, look]) => {
  const code = codeOf(num);
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  // บ้านพักกระจายทั่วหลังมอ: กรอบป้ายชื่อใช้กลุ่มใหญ่ด้านล่างสุด (ตรงกับ scripts/lib/official.ts)
  for (const [x, y, w, h, , rot] of kind === 'houses' ? rects.filter((r) => r[1] > 1985 && r[0] > 355 && r[0] < 580) : rects) {
    // กรอบที่หมุนใช้ด้านยาวสุดเป็นกรอบ (ประมาณ ให้เหมือนฉาก 3D)
    const r = rot ? Math.max(w, h) / 2 : 0;
    const cx = x + w / 2, cy = y + h / 2;
    x0 = Math.min(x0, r ? cx - r : x); x1 = Math.max(x1, r ? cx + r : x + w);
    y0 = Math.min(y0, r ? cy - r : y); y1 = Math.max(y1, r ? cy + r : y + h);
  }
  // โซนใช้ค่าเฉลี่ยจุดกลางของแต่ละกรอบ เหมือน v0.5
  const ys = rects.map((r) => r[1] + r[3] / 2);
  const py = ys.reduce((a, c) => a + c, 0) / ys.length;
  const sheet = sheetById.get(code) ?? null;
  const pend = PENDING_DATA[code];
  const sRooms = (sheetRooms as Room[]).filter((r) => r.buildingId === code);
  const sServices = (sheetServices as FloorService[]).filter((s) => s.buildingId === code);
  const rooms = sRooms.length ? sRooms.map((r) => ({ ...r, src: ['sheet'] as Room['src'] })) : mergeRooms(pend?.rooms ?? [], VROOMS.get(code) ?? []);
  // จำนวนชั้นในแผนผังปี 2559 อาจต่ำกว่าเลขห้องจริง → ใช้ชั้นสูงสุดของห้องแทน (ยกเว้นชีตที่ตรวจแล้ว)
  const baseFloors = pend?.floors ?? floors;
  const topRoom = Math.max(0, ...rooms.map((r) => r.floor));
  if (!sheet?.floors && topRoom > baseFloors) FLOORS_RAISED.push({ code, from: baseFloors, to: topRoom });
  return {
    num, code, planName, cat: cat as CatKey, rects, kind: kind ?? undefined, look: look ?? null, gps: GEO.at[num],
    name: sheet?.name || planName,
    floors: sheet?.floors ?? Math.max(baseFloors, topRoom),
    cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, w: x1 - x0, h: y1 - y0,
    zone: sheet ? ZONE_NUM[sheet.zone] : zoneOfY(py),
    alias: [...(ALIAS[num] ?? []), ...(ABBR[num] ? [ABBR[num]] : [])],
    note: NOTE[num] ?? ((!sheet && pend?.note) || (cat === 'unknown' ? 'ไม่มีหมายเลขในแผนผัง — รอตรวจสอบ' : '')),
    sheet,
    rooms,
    services: sServices.length ? sServices : pend?.services ?? [],
    photos: [...((photoData as Record<string, Photo[]>)[code] ?? []), ...(pend?.photos ?? [])],
    web: SERVICES[num] ?? null,
  };
});

export const byNum = new Map(BLDGS.map((b) => [b.num, b]));
export const byCode = new Map(BLDGS.map((b) => [b.code, b]));

/** หาอาคารจาก "B08", "b8", "8", "U1", "101" */
export function findBuilding(s: string): Bld | undefined {
  const v = s.trim().toUpperCase();
  const m = v.match(/^B?0*(\d{1,3})$/);
  if (m) return byNum.get(Number(m[1]));
  const u = v.match(/^U(\d{1,2})$/);
  if (u) { const n = 100 + Number(u[1]); return byNum.get(MERGED[n] ?? n); }
  return byCode.get(v);
}

// ---------- ห้อง ----------
export const normRoom = (s: string) =>
  s.toLowerCase().replace(/^(ห้อง|room|rm\.?)/, '').replace(/[‐-―−_.\s]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
const roomKey = (s: string) => normRoom(s).replace(/-/g, '');

const roomIndex = new Map<string, { room: Room; b: Bld }[]>();
for (const b of BLDGS) for (const room of b.rooms) {
  const k = roomKey(room.roomNumber);
  roomIndex.set(k, [...(roomIndex.get(k) ?? []), { room, b }]);
}

/** รหัสอาคารในเลขห้อง → อาคาร: จาก Sheet ที่ตรวจแล้ว + รูปแบบจากเว็บไซต์มหาวิทยาลัย (15 = B08) */
const ROOM_CODE = new Map<string, { b: Bld; verified: boolean }>();
for (const [rc, num] of Object.entries(BCODE)) { const b = byNum.get(num); if (b) ROOM_CODE.set(rc, { b, verified: false }); }
for (const b of BLDGS) if (b.sheet?.roomCode) ROOM_CODE.set(b.sheet.roomCode, { b, verified: b.sheet.verified });

export interface RoomHit {
  b: Bld;
  roomNumber: string;
  floor: number;
  room: Room | null;
  /** true = อนุมานจากรูปแบบเลขห้อง ไม่มีในข้อมูลห้องที่ตรวจแล้ว */
  inferred: boolean;
}

/** ค้นเลขห้อง: ตรงตัวก่อน แล้วขึ้นต้นด้วย แล้วอนุมานจากรูปแบบ "รหัสอาคาร-ชั้นเลขห้อง" */
export function findRooms(q: string, limit = 6): RoomHit[] {
  const n = normRoom(q);
  const k = n.replace(/-/g, '');
  if (!/\d/.test(k) || k.length < 2) return [];
  const out: RoomHit[] = [];
  const seen = new Set<string>();
  const push = (h: RoomHit) => { const id = h.b.code + ':' + h.roomNumber; if (!seen.has(id)) { seen.add(id); out.push(h); } };
  for (const { room, b } of roomIndex.get(k) ?? []) push({ b, roomNumber: room.roomNumber, floor: room.floor, room, inferred: false });
  if (k.length >= 3) for (const [key, list] of roomIndex) {
    if (out.length >= limit) break;
    if (key.startsWith(k)) for (const { room, b } of list) push({ b, roomNumber: room.roomNumber, floor: room.floor, room, inferred: false });
  }
  // พิมพ์แค่ท้ายเลข เช่น "1203" → 15-1203 (เฉพาะเลขล้วน 3–4 หลัก)
  if (!out.length && /^\d{3,4}$/.test(k)) for (const [key, list] of roomIndex) {
    if (out.length >= limit) break;
    if (key.endsWith(k) && /^\d{1,2}$/.test(key.slice(0, -k.length)))
      for (const { room, b } of list) push({ b, roomNumber: room.roomNumber, floor: room.floor, room, inferred: false });
  }
  if (!out.length) {
    // ไม่มีขีด: "15409" / "151601" = 15-409 / 15-1601 เมื่อขึ้นต้นด้วยรหัสอาคารที่รู้จัก
    let nn = n;
    if (/^\d{4,6}$/.test(k)) for (const rc of ROOM_CODE.keys()) if (k.startsWith(rc) && /^\d{3,4}$/.test(k.slice(rc.length))) { nn = `${rc}-${k.slice(rc.length)}`; break; }
    // เลขล้วน 4 หลัก = ชั้นสองหลัก (15-1203 → ชั้น 12) · นอกนั้นชั้นหลักเดียว (15-409, 15-4GS9)
    const m = nn.match(/^(\d{1,2})-(\d{2})(\d{2})$/) ?? nn.match(/^(\d{1,2})-(\d)([0-9a-z]{1,3})$/);
    const hit = m && ROOM_CODE.get(m[1]);
    if (m && hit) push({ b: hit.b, roomNumber: `${m[1]}-${m[2]}${m[3].toUpperCase()}`, floor: Number(m[2]), room: null, inferred: true });
  }
  return out.slice(0, limit);
}

export function findRoomExact(q: string): RoomHit | undefined {
  const k = roomKey(q);
  return findRooms(q, 1).find((h) => roomKey(h.roomNumber) === k);
}
