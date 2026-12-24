/** ตัวละครเดินตามเส้นทาง: เก็บตำแหน่งกลางไว้ที่เดียว ให้แผนผัง 2D และฉาก 3D อ่านค่าเดียวกัน (สลับ 2D/3D แล้วเดินต่อจากเดิม) */
import type { Pt } from './catalog.ts';

let path: Pt[] = [], cum: number[] = [], total = 0, dur = 0, k = 0, last = 0, playing = false, follow = false;
const changed = () => dispatchEvent(new CustomEvent('vru:walk'));
export const reduced = () => matchMedia('(prefers-reduced-motion:reduce)').matches;

export interface Walker { at: Pt; dir: Pt; /** 0–1 */ k: number; playing: boolean; follow: boolean; /** ระยะที่เดินแล้ว (pt) ใช้แกว่งขา */ d: number }
/** ตั้งเส้นทางใหม่ (null = เลิก) · play = เดินทันที · ปรับเส้นระหว่างติดตาม GPS (play=false) ไม่เริ่มเดินใหม่ */
export function setWalk(p: Pt[] | null, metres = 0, play = false) {
  path = p ?? []; cum = [0];
  for (let i = 1; i < path.length; i++) cum.push(cum[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]));
  // หยุดก่อนถึงหมุดเล็กน้อย ตัวละครจะได้ไม่ยืนหลังหมุดปลายทาง
  const all = cum[cum.length - 1] ?? 0; total = Math.max(all - 9, all * 0.9);
  dur = Math.min(20, Math.max(6, metres / 32)) * 1000; // เร่งความเร็ว: 500 ม. ใช้ราว 16 วินาที
  k = 0; follow = false; playing = !!p && play && !reduced(); last = performance.now();
  changed();
}
export function toggleWalk(withCamera: boolean) {
  if (!total) return;
  if (playing) playing = false;
  else { if (k >= 1) k = 0; playing = true; last = performance.now(); }
  follow = playing && withCamera;
  changed();
}
/** หยุดรอ (กล้องกำลังบินไปหาตัวละคร) */
export const holdWalk = () => { last = performance.now(); };
export const walkState = () => ({ playing, done: k >= 1, k });
/** เรียกทุกเฟรม: เลื่อนตัวละครแล้วคืนตำแหน่ง */
export function stepWalk(now: number): Walker | null {
  if (!total) return null;
  if (playing) { k = Math.min(1, k + Math.min(100, Math.max(0, now - last)) / dur); if (k >= 1) { playing = false; changed(); } }
  last = now;
  const d = k * total;
  let i = 1; while (i < cum.length - 1 && cum[i] < d) i++;
  const a = path[i - 1], b = path[i], s = cum[i] - cum[i - 1] || 1, t = Math.min(1, (d - cum[i - 1]) / s);
  return { at: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], dir: [(b[0] - a[0]) / s, (b[1] - a[1]) / s], k, playing, follow, d };
}
