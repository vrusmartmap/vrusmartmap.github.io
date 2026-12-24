/**
 * รายละเอียดนูน/ลึกของอาคาร 3D: ฐาน คิ้วพื้น เสา ระเบียง ระแนง กันสาด ทางเข้า ของบนหลังคา
 * ทุกชิ้นของอาคารหนึ่งหลังเก็บใน geometry เดียว สีอยู่ที่จุดยอด (1 คำสั่งวาดต่ออาคาร)
 * รูปแบบเทียบจากรูปอาคารในแผนที่ทางการ (ดูอ้างอิงเท่านั้น) · ตำแหน่งทางเข้า = ด้านที่ใกล้ถนน เป็นการประมาณ
 */
import * as THREE from 'three';
import type { Look } from './builder.ts';

const cc = new Map<string, [number, number, number]>();
const rgb = (c: string) => { let v = cc.get(c); if (!v) { const k = new THREE.Color(c); cc.set(c, (v = [k.r, k.g, k.b])); } return v; };
export const tint = (c: string, k: number) => '#' + new THREE.Color(c).multiplyScalar(k).getHexString();
/** สุ่มแบบคงที่: โหลดกี่ครั้งก็ได้อาคารหน้าตาเดิม */
const rand = (a: number, b: number) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };

type V = [number, number, number];
export class Kit {
  pos: number[] = []; nor: number[] = []; col: number[] = [];
  private ox = 0; private oz = 0; private ry = 0; private c = 1; private s = 0; private half = 0;
  W = 0; D = 0;
  /** กรอบของก้อนอาคาร (จุดกลางฐาน + องศา) */
  frame(ox: number, oz: number, ry: number, W: number, D: number) { this.ox = ox; this.oz = oz; this.ry = ry; this.W = W; this.D = D; return this.mid(); }
  /** วางจากกลางอาคาร */
  mid() { this.c = Math.cos(this.ry); this.s = Math.sin(this.ry); this.half = 0; return this; }
  /** วางบนผนังด้าน s: 0 = +z, 1 = +x, 2 = −z, 3 = −x · แกน z ของชิ้น = ระยะยื่นจากผนัง */
  on(s: number) { const a = this.ry + (s * Math.PI) / 2; this.c = Math.cos(a); this.s = Math.sin(a); this.half = (s % 2 ? this.W : this.D) / 2; return this; }
  len(s: number) { return s % 2 ? this.D : this.W; }
  at(x: number, y: number, z: number): V { z += this.half; return [this.ox + x * this.c + z * this.s, y, this.oz - x * this.s + z * this.c]; }
  tri(a: V, b: V, c: V, color: string) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz) || 1, k = rgb(color);
    this.pos.push(...a, ...b, ...c);
    for (let i = 0; i < 3; i++) { this.nor.push(nx / l, ny / l, nz / l); this.col.push(k[0], k[1], k[2]); }
  }
  /** กล่อง 8 มุม: ล่าง 0–3 (−x−z, +x−z, +x+z, −x+z) แล้วบน 4–7 */
  hex(p: V[], color: string) {
    for (const [a, b, c, d] of [[0, 1, 2, 3], [4, 7, 6, 5], [0, 4, 5, 1], [3, 2, 6, 7], [0, 3, 7, 4], [1, 5, 6, 2]]) { this.tri(p[a], p[b], p[c], color); this.tri(p[a], p[c], p[d], color); }
  }
  /** กล่อง: x = กึ่งกลาง, y = ก้นกล่อง, z = ขอบใน (บนผนัง) หรือกึ่งกลาง (กลางอาคาร) */
  box(x: number, y: number, z: number, w: number, h: number, d: number, color: string) { return this.slope(x, y, z, w, h, d, 0, color); }
  /** แผ่นเอียง: ปลายด้านนอกต่ำลง drop */
  slope(x: number, y: number, z: number, w: number, h: number, d: number, drop: number, color: string) {
    const z0 = this.half ? z : z - d / 2, z1 = z0 + d, a = x - w / 2, b = x + w / 2;
    this.hex([this.at(a, y, z0), this.at(b, y, z0), this.at(b, y - drop, z1), this.at(a, y - drop, z1), this.at(a, y + h, z0), this.at(b, y + h, z0), this.at(b, y + h - drop, z1), this.at(a, y + h - drop, z1)], color);
    return this;
  }
  cyl(x: number, y: number, z: number, r: number, h: number, color: string, seg = 10, r1 = r) {
    for (let i = 0; i < seg; i++) {
      const a = (i / seg) * Math.PI * 2, b = ((i + 1) / seg) * Math.PI * 2, p = (t: number, q: number, yy: number) => this.at(x + Math.sin(t) * q, yy, z + Math.cos(t) * q);
      this.tri(p(a, r, y), p(b, r, y), p(b, r1, y + h), color); this.tri(p(a, r, y), p(b, r1, y + h), p(a, r1, y + h), color); this.tri(p(a, r1, y + h), p(b, r1, y + h), this.at(x, y + h, z), color);
    }
    return this;
  }
  /** หลังคาโค้งยื่นจากผนัง (โค้งตามแนวผนัง) */
  arch(x: number, y: number, z: number, w: number, h: number, d: number, color: string, seg = 10) {
    const p = (i: number, q: number, dy = 0): V => { const a = Math.PI * (i / seg); return this.at(x - (Math.cos(a) * w) / 2, y + Math.sin(a) * h + dy, q); };
    for (let i = 0; i < seg; i++) {
      this.tri(p(i, z + d), p(i + 1, z + d), p(i + 1, z), color); this.tri(p(i, z + d), p(i + 1, z), p(i, z), color); // บน
      this.tri(p(i, z, -.03), p(i + 1, z, -.03), p(i + 1, z + d, -.03), tint(color, .7)); this.tri(p(i, z, -.03), p(i + 1, z + d, -.03), p(i, z + d, -.03), tint(color, .7)); // ท้อง
      this.tri(p(i, z + d, -.03), p(i + 1, z + d, -.03), p(i + 1, z + d), color); this.tri(p(i, z + d, -.03), p(i + 1, z + d), p(i, z + d), color); // ขอบ
    }
    return this;
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    return g;
  }
}

/** ปรับเฉพาะหลังตามรูปจริง */
export interface Style { end?: string; rail?: string; louv?: string; post?: string; band?: string; foot?: string; wide?: number; ent?: 'slab' | 'barrel' | 'portal' | 'columns' | 'hall' | 'none'; entC?: string; ac?: boolean; fascia?: string; eave?: string }
export const STYLE: Record<string, Style> = {
  B03: { ent: 'none' },
  B04: { ent: 'none', fascia: '#2f3236' },
  B06: { ent: 'hall', entC: '#5b6066', fascia: '#4b5056' }, B07: { ent: 'hall', entC: '#5b6066', fascia: '#4b5056' }, B26: { ent: 'hall', entC: '#5b6066', fascia: '#4b5056' },
  B08: { ent: 'barrel', entC: '#c9b592' },
  B09: { ent: 'none' }, B10: { ent: 'none' },
  B13: { ent: 'portal', entC: '#f3f4f5', ac: true },
  B14: { end: '#2857b8', rail: '#f3f5f7', louv: '#a4a9ae', post: '#f3f5f7', band: '#f3f5f7', foot: '#2857b8' },
  B16: { end: '#8f908e', rail: '#63676a', louv: '#a9abaa', post: '#eceeef', band: '#d8232f' }, B17: { end: '#8f908e', rail: '#d9dbdc', louv: '#a9abaa', post: '#eceeef', band: '#d8232f' },
  B18: { ent: 'slab', entC: '#1f7a55' },
  B19: { end: '#efeee8', rail: '#f3f2ec', louv: '#b4b8ba', post: '#dcd7ca', band: '#f3f2ec', foot: '#e2b23a' },
  B20: { ent: 'slab', entC: '#55b5aa', ac: true },
  B23: { ent: 'columns', entC: '#f0c9a6', eave: '#e9a13b' },
  B25: { ent: 'slab', entC: '#e07a2e' },
  B27: { ent: 'slab', entC: '#ef9a3c' },
  B28: { ent: 'none' },
  B31: { ent: 'none' },
  B32: { end: '#7f97b0', rail: '#8ba2ba', louv: '#b5805a', post: '#6d859e', band: '#8ba2ba' },
  B33: { ent: 'hall', entC: '#eef1f2', fascia: '#eef1f2' }, B34: { ent: 'hall', entC: '#eef1f2', fascia: '#eef1f2' },
  B35: { end: '#f1ead9', rail: '#f4efe2', louv: '#dfe3e2', post: '#e39a68', band: '#f1ead9', wide: 0.13 },
  B42: { ent: 'slab', entC: '#9fa7a8' },
  B53: { ent: 'columns', entC: '#b5653a', eave: '#2f8f72' },
  B54: { ent: 'columns', entC: '#8d8a84', eave: '#c4452f' },
  B56: { ent: 'none' },
  U12: { ent: 'none' },
};

export interface Block { W: number; D: number; H: number; fl: number; FH: number; roof: string; roofC: string; main: boolean; front: number; look: Look; code: string; light: boolean; seed: number }
export const BAY = 0.95;
export const bays = (len: number) => Math.max(1, Math.round(len / BAY));
/** ความลึกของระเบียงทางเดินหน้าห้อง */
export const RECESS = 0.26;
export const isOpenGround = (f: string | undefined, fl: number) => fl >= 3 && (f === 'dorm' || f === 'pillar');

/** ตกแต่งอาคาร 1 ก้อน (เรียกหลัง kit.frame) */
export function dress(k: Kit, o: Block) {
  const { W, D, H, fl, FH, look: L, light, front, main } = o, f = L.facade ?? 'plain', st = STYLE[o.code] ?? {};
  const wall = L.wall, A = L.accent, long = W >= D ? [0, 2] : [1, 3], all = [0, 1, 2, 3], big = all.filter((s) => k.len(s) > 1.6);
  const low = tint(wall, 0.9), dark = '#2c3338';
  /** ทุกช่วงเสา (จุดขอบช่อง) ของด้าน s */
  const lines = (s: number, fn: (u: number) => void, step = 1) => { const n = bays(k.len(s)) * step, L0 = k.len(s); for (let i = 0; i <= n; i++) fn(-L0 / 2 + (i * L0) / n); };
  const cells = (s: number, fn: (u: number, i: number, w: number) => void) => { const n = bays(k.len(s)), w = k.len(s) / n; for (let i = 0; i < n; i++) fn(-k.len(s) / 2 + (i + 0.5) * w, i, w); };
  const ring = (y: number, h: number, out: number, c: string) => k.mid().box(0, y, 0, W + out * 2, h, D + out * 2, c);

  // ฐาน + ทางเท้ารอบอาคาร
  if (f !== 'open') ring(0, 0.045, 0.2, '#c4c1b7');
  if (f !== 'open' && !isOpenGround(f, fl) && f !== 'glass') ring(0, 0.09, 0.03, tint(wall, 0.72));

  switch (f) {
    case 'corridor': { // อาคารเรียนระเบียงทางเดิน: พื้นยื่น ราวกันตก ระแนง เสา (14 16 17 19 32 35)
      const s = front, n = k.len(s), rail = st.rail ?? wall, band = st.band ?? wall, louv = st.louv ?? '#a9adaf', post = st.post ?? wall, r = RECESS, w = st.wide ?? 0.06;
      k.on(s);
      for (let i = 1; i <= fl; i++) {
        const y = i * FH;
        k.box(0, y - 0.05, -r, n, 0.05, r + 0.02, tint(wall, 0.96)); k.box(0, y - 0.055, 0.02, n, 0.07, 0.03, band);
        if (i < fl) k.box(0, y + 0.015, 0, n, 0.13, 0.025, rail);
        if (light) k.slope(0, y - 0.13, 0.02, n, 0.07, 0.05, 0.03, louv); else for (let j = 0; j < 3; j++) k.slope(0, y - 0.085 - j * 0.035, 0.02, n, 0.012, 0.075, 0.03, louv);
      }
      lines(s, (u) => { k.box(Math.max(-n / 2 + w / 2, Math.min(n / 2 - w / 2, u)), 0, -0.05, w, H, w + 0.01, post); if (st.foot) k.box(Math.max(-n / 2 + w, Math.min(n / 2 - w, u)), 0, -0.06, w + 0.05, FH - 0.06, w + 0.06, st.foot); });
      // หัวท้ายทึบ
      for (const e of [(s + 1) % 4, (s + 3) % 4]) { k.on(e); k.box(0, 0, -0.05, k.len(e), H, 0.07, st.end ?? wall); if (!light && k.len(e) > 1.4) for (let i = 1; i < fl; i++) k.box(0, i * FH + 0.14, 0.02, 0.3, 0.2, 0.012, tint(L.glass ?? dark, 0.8)); }
      const back = (s + 2) % 4; k.on(back); for (let i = 1; i <= fl; i++) { k.box(0, i * FH - 0.03, 0, k.len(back), 0.05, 0.05, wall); k.slope(0, (i - 1) * FH + 0.355, 0, k.len(back), 0.02, 0.1, 0.02, louv); }
      break;
    }
    case 'louver': // โรงยิม: ชั้นล่างทึบ ชั้นบนบานเกล็ดยื่นเรียงกัน (11 U5)
      for (const s of big) {
        const n = k.len(s); k.on(s); k.box(0, 0, 0, n, FH * 0.95, 0.03, wall);
        const q = light ? 4 : 6; for (let i = 0; i < q; i++) k.slope(0, FH + ((H - FH) * (i + 0.6)) / q, 0.02, n + 0.06, 0.022, 0.17, 0.07, i % 2 ? '#dfe3e6' : '#cfd5d9');
        lines(s, (u) => k.box(u, 0, 0, 0.07, H, 0.05, wall));
        cells(s, (u, i, w) => { if (i % 3 === 1) k.box(u, 0.04, 0.03, w * 0.6, FH * 0.66, 0.012, '#6d747a'); });
      }
      break;
    case 'dorm': { // หอพัก: ใต้ถุนโล่ง กรอบหน้าต่างสีประจำหอ
      for (const s of long) {
        cells(s, (u, _i, w) => {
          k.on(s); const x0 = w * 0.235, t = 0.05;
          for (let i = 1; i < fl; i++) {
            const y = i * FH, b = y + FH * 0.22, h = FH * 0.63; if (light) { k.box(u, b - 0.02, 0, x0 * 2 + 0.06, 0.03, t, A); continue; }
            k.box(u - x0, b, 0, 0.035, h, t, A); k.box(u + x0, b, 0, 0.035, h, t, A); k.box(u, b + h, 0, x0 * 2 + 0.035, 0.03, t + 0.03, A); k.box(u, b - 0.03, 0, x0 * 2 + 0.035, 0.03, t + 0.02, A);
            k.box(u, b + h * 0.36, 0.02, x0 * 2, 0.012, 0.012, '#6f777c'); if (rand(o.seed + u, i) > 0.55) k.box(u + w * 0.37, y + 0.1, 0, 0.12, 0.09, 0.07, '#dfe3e4');
          }
        });
        k.on(s); for (let i = 1; i < fl; i++) k.box(0, i * FH - 0.02, 0, k.len(s), 0.035, 0.025, low);
      }
      break;
    }
    case 'frame': // หอนานาชาติ: ตารางเสา–คานเขียวยื่น
      for (const s of big) { k.on(s); const n = k.len(s); for (let i = 1; i <= fl; i++) k.box(0, i * FH - 0.02, 0, n + 0.06, 0.028, 0.04, '#2f8f47'); lines(s, (u) => k.box(u, 0, 0, 0.04, H, 0.04, '#2f8f47')); }
      break;
    case 'curve': // ส่งเสริมการเรียนรู้: ราวระเบียงขาวยาวทุกชั้น + ครีบตั้ง
      for (const s of long) { k.on(s); const n = k.len(s); for (let i = 1; i <= fl; i++) { k.box(0, i * FH - 0.05, 0, n, 0.17, 0.15, wall); k.box(0, i * FH + 0.12, 0.05, n, 0.012, 0.1, A); } lines(s, (u) => k.box(u, FH, 0, 0.05, H - FH, 0.11, tint(wall, 0.97))); }
      for (const s of all.filter((x) => !long.includes(x))) { k.on(s); for (let i = 1; i <= fl; i++) k.box(0, i * FH - 0.03, 0, k.len(s), 0.06, 0.05, wall); }
      break;
    case 'pillar': // วิทยาการจัดการ: เสาเขียวสูงตลอดอาคาร คานขาว แถบส้มเหนือชั้นล่าง
      for (const s of big) { k.on(s); const n = k.len(s); lines(s, (u) => k.box(u, 0, 0, 0.13, H, 0.11, L.glass ?? A)); for (let i = 2; i <= fl; i++) k.box(0, i * FH - 0.05, 0, n, 0.08, 0.08, wall); k.box(0, FH - 0.03, 0, n + 0.1, 0.05, 0.2, wall); k.box(0, FH - 0.12, 0, n + 0.06, 0.09, 0.15, A); }
      break;
    case 'arcade': // ศูนย์ฝึกฯ (โรงแรม): เสาปูนยื่นคั่นช่องโค้ง บัวหัวเสา
      for (const s of big) { k.on(s); lines(s, (u) => k.box(u, 0, 0, 0.17, H - 0.05, 0.07, wall)); k.box(0, FH - 0.03, 0, k.len(s) + 0.1, 0.05, 0.1, wall); k.box(0, H - FH - 0.02, 0, k.len(s) + 0.1, 0.04, 0.09, wall); }
      ring(H - 0.07, 0.09, 0.13, wall);
      break;
    case 'glass': // ผนังกระจก: เส้นกรอบตั้ง–นอน
      for (const s of big) {
        k.on(s); const n = k.len(s), c = o.code === 'B04' || o.code === 'B54' ? '#24282c' : tint(L.glass ?? dark, 0.55);
        if (!light) lines(s, (u) => k.box(u, 0, 0, 0.022, H, 0.03, c), 2); else lines(s, (u) => k.box(u, 0, 0, 0.03, H, 0.03, c));
        for (let i = 1; i <= fl; i++) { k.box(0, i * FH - 0.05, 0, n, 0.06, 0.04, fl > 3 ? wall : c); if (!light) k.box(0, (i - 0.45) * FH, 0, n, 0.015, 0.025, c); }
      }
      if (o.code === 'B04' && main !== undefined) { // โครงเหล็กดำหน้าร้าน
        const s = front, n = k.len(s); k.on(s); lines(s, (u) => { k.box(u, 0, 0.42, 0.035, H + 0.22, 0.035, '#26292c'); k.box(u, FH, 0, 0.03, 0.03, 0.44, '#26292c'); k.box(u, H + 0.19, 0, 0.03, 0.03, 0.44, '#26292c'); });
        for (const y of [FH, H + 0.19]) k.box(0, y, 0.42, n, 0.035, 0.035, '#26292c'); k.box(0, FH - 0.015, 0.02, n, 0.015, 0.4, '#5c6064');
      }
      break;
    case 'panel': // อาคารปฏิบัติการรุ่นใหม่: ผนังขาวตีกรอบดำ (06 07 26)
      for (const s of big) { k.on(s); const n = k.len(s); k.box(0, H * 0.48, 0, n, 0.045, 0.03, '#2b2f33'); for (const u of [-n / 2 + 0.03, n / 2 - 0.03]) k.box(u, 0, 0, 0.06, H, 0.03, '#2b2f33'); }
      break;
    case 'concrete': { // สำนักวิทยบริการ: ชั้นบนคอนกรีตทึบ ชายคาน้ำตาลหนา ชั้นล่างกระจก
      if (!main && fl < 3) { bandsAndHoods(); break; }
      for (const s of big) { k.on(s); const n = k.len(s); k.box(0, FH, 0, n + 0.12, H - FH - 0.02, 0.06, '#b7bbb4'); cells(s, (u, i, w) => { if (i) k.box(u - w / 2, FH, 0.06, 0.014, H - FH - 0.02, 0.004, '#9da29b'); if (i % 4 === 2) k.box(u, FH * 1.9, 0.06, w * 0.5, FH * 0.9, 0.006, '#4c6a70'); }); for (let y = FH * 2; y < H; y += FH) k.box(0, y, 0.06, n, 0.014, 0.004, '#9da29b'); lines(s, (u) => k.box(u, 0, 0, 0.1, FH, 0.08, '#a9ada6')); }
      break;
    }
    case 'open': { // โรงจอดรถ: เสา + หลังคา มองทะลุได้ มีรถบัสจอด
      const back = (front + 2) % 4; k.on(back); k.box(0, 0, -0.06, k.len(back), H * 0.8, 0.05, tint(wall, 0.85));
      for (const s of all) { k.on(s); lines(s, (u) => k.box(Math.max(-k.len(s) / 2 + 0.05, Math.min(k.len(s) / 2 - 0.05, u)), 0, -0.08, 0.06, H, 0.06, A)); }
      ring(H - 0.06, 0.05, 0.02, A); ring(0, 0.04, 0.05, '#a7a8a5');
      if (main) { const s = front, n = k.len(s); k.on(s); for (let i = 0; i * 0.85 + 0.6 < n - 0.4; i++) { const u = -n / 2 + 0.7 + i * 0.85, c = i % 3 === 1 ? '#e8b93a' : '#f4f6f6'; k.box(u, 0.07, -1.9, 0.4, 0.36, 1.5, c); k.box(u, 0.24, -1.91, 0.41, 0.12, 1.52, '#2a3238'); k.box(u, 0.12, -1.905, 0.405, 0.04, 1.505, '#3f9a57'); k.box(u, 0.03, -1.8, 0.38, 0.06, 1.3, '#1c1f21'); } }
      break;
    }
    case 'shop': shop(); break;
    default: bandsAndHoods();
  }

  /** แถบหน้าต่าง: คิ้วพื้น แผงกันแดดเหนือหน้าต่าง เสาเอ็น คอมเพรสเซอร์ */
  function bandsAndHoods() {
    for (const s of big) {
      k.on(s); const n = k.len(s), strip = f === 'strip';
      for (let i = 1; i < fl; i++) k.box(0, i * FH - 0.025, 0, n, 0.05, strip ? 0.05 : 0.035, tint(wall, 0.98));
      const g0 = strip && fl >= 3 ? 1 : 0;
      for (let i = g0; i < fl; i++) {
        if (strip) k.slope(0, i * FH + 0.36, 0, n, 0.025, 0.12, 0.015, wall);
        else if (!light) cells(s, (u, _i, w) => { k.box(u, i * FH + 0.36, 0, w * 0.62, 0.022, 0.09, wall); k.box(u, i * FH + 0.125, 0, w * 0.6, 0.02, 0.045, low); });
      }
      if (!light) lines(s, (u) => k.box(u, 0, 0, 0.065, H - 0.02, 0.045, wall));
      if (!light && (strip || st.ac)) cells(s, (u, j) => { for (let i = g0; i < fl; i++) if (rand(o.seed + s * 7 + j, i) > (st.ac ? 0.45 : 0.72)) k.box(u + 0.16, i * FH + 0.05, 0.03, 0.15, 0.1, 0.08, '#d9dddd'); });
    }
  }

  /** ร้านค้า: แถบป้ายสี กันสาด (ไม่ใส่ตราสินค้า) */
  function shop() {
    const s = front, n = k.len(s); k.on(s);
    if (o.code === 'B10') { // ศูนย์อาหาร: ป้ายระแนงเข้ม ช่วงส้ม แผ่นลอนแถบสี
      if (!main) return; k.box(0, FH * 0.78, 0, n + 0.1, 0.22, 0.22, '#3c4043'); for (let j = 0; j < (light ? 2 : 5); j++) k.box(0, FH * 0.8 + j * 0.04, 0.22, n + 0.1, 0.012, 0.01, '#565b5f');
      k.box(n * 0.3, FH * 0.8, 0.225, n * 0.24, 0.16, 0.02, '#ef7d31'); k.box(-n * 0.12, FH * 0.84, 0.225, n * 0.34, 0.08, 0.02, '#f4f4f0');
      cells(s, (u, i, w) => { if (i % 2) return; k.box(u, 0.04, 0.02, w * 0.8, FH * 0.7, 0.05, '#b9bfc0'); ['#4f9a4a', '#f0c030', '#ef7d31'].forEach((c, q) => k.box(u - 0.14 + q * 0.14, 0.04, 0.07, 0.09, FH * 0.7, 0.008, c)); });
      return;
    }
    for (const q of light ? [s] : [s, (s + 1) % 4, (s + 3) % 4]) { const m = k.len(q); k.on(q); k.box(0, H - 0.1, 0, m + (q === s ? 0.14 : 0), 0.2, 0.07, q === s ? A : tint(wall, 0.92)); }
    k.on(s); k.box(-n * 0.08, H - 0.05, 0.07, n * 0.36, 0.1, 0.01, '#ffffff'); k.slope(0, H - 0.13, 0.02, n + 0.06, 0.025, 0.34, 0.09, '#eef1f2');
    if (!light) for (let i = 0; i <= Math.floor(n / 0.16); i++) k.slope(-n / 2 + i * 0.16, H - 0.104, 0.02, 0.02, 0.012, 0.34, 0.09, '#cdd3d6');
    lines(s, (u) => k.box(u, 0, 0, 0.05, H - 0.1, 0.04, tint(wall, 0.92)));
  }

  roofParts();
  if (main) { if (o.code === 'B09') auditorium(); else entrance(); }

  function roofParts() {
    const pitched = o.roof !== 'flat', drop = (h: number) => (pitched ? H - h - 0.01 : H - 0.03); // หลังคาลาด: ชายคาอยู่ใต้แผ่นหลังคา ไม่ทับด้านบน
    if (st.fascia) ring(drop(f === 'glass' ? 0.16 : 0.13), f === 'glass' ? 0.16 : 0.13, f === 'panel' && !pitched ? 0.3 : 0.13, st.fascia);
    if (f === 'concrete' && (main || fl >= 3)) ring(drop(0.24), 0.24, pitched ? 0.16 : 0.2, '#5f3d35');
    if (o.roof === 'flat') {
      const top = H + (st.fascia ? (f === 'glass' ? 0.14 : 0.11) : f === 'concrete' && (main || fl >= 3) ? 0.19 : 0), w0 = W + (st.fascia || f === 'concrete' ? 0.1 : 0.06), d0 = D + (st.fascia || f === 'concrete' ? 0.1 : 0.06), pc = f === 'concrete' ? '#5f3d35' : st.fascia ?? wall;
      k.mid().box(0, top, 0, w0, 0.025, d0, o.roofC);
      for (const s of [-1, 1]) { k.box(0, top, s * (d0 / 2), w0 + 0.07, 0.13, 0.07, pc); k.box(s * (w0 / 2), top, 0, 0.07, 0.13, d0 + 0.07, pc); }
      if (W * D > 6 && fl >= 2) {
        const m = Math.min(W, D), sx = W * 0.2, sz = -D * 0.16, bw = Math.min(m * 0.42, 1.5), bh = fl >= 5 ? 0.6 : 0.42;
        k.box(sx, top, sz, bw * 1.2, bh, bw, tint(wall, 0.97)); k.box(sx, top + bh, sz, bw * 1.2 + 0.12, 0.05, bw + 0.12, tint(wall, 0.86)); k.box(sx, top + 0.02, sz + bw / 2, 0.16, 0.28, 0.02, '#5b646b');
        for (const e of light ? [0] : [0, 1]) { k.cyl(-W * 0.24 + e * 0.42, top + 0.08, D * 0.2, 0.15, 0.3, '#c3ccd1', light ? 8 : 12); k.box(-W * 0.24 + e * 0.42, top, D * 0.2, 0.3, 0.09, 0.3, '#8f9699'); }
        if (!light) for (let i = 0; i < Math.min(6, Math.floor(Math.max(W, D) / 1.3)); i++) { const v = -0.4 + i * 0.28; if (W >= D) k.box(v * 1.2 - W * 0.05, top + 0.03, -D * 0.3, 0.2, 0.14, 0.13, '#dde1e2'); else k.box(-W * 0.3, top + 0.03, v * 1.2 - D * 0.05, 0.13, 0.14, 0.2, '#dde1e2'); }
      }
      return;
    }
    const e = st.eave ?? tint(wall, 0.95); ring(H - 0.045, 0.05, 0.07, e);
  }

  /** หอประชุม: ผนังหน้าสูงบังจั่ว ช่องประตูโค้งเขียวเข้ม */
  function auditorium() {
    const s = front, n = k.len(s), h = H + 0.55; k.on(s); k.box(0, 0, 0, n + 0.1, h, 0.16, '#eceeec'); k.box(0, h, -0.02, n + 0.16, 0.05, 0.22, '#d5d8d6'); k.box(0, H * 0.78, 0.16, n * 0.5, 0.17, 0.012, '#5d6163');
    for (const u of [-0.32, 0, 0.32]) { k.box(u * n, 0, 0.16, n * 0.21, H * 0.44, 0.012, '#174c36'); k.box(u * n, H * 0.44, 0.16, n * 0.17, 0.05, 0.012, '#174c36'); k.box(u * n, 0.02, 0.17, 0.02, H * 0.4, 0.01, '#0f3526'); }
    k.box(0, 0, 0.16, n * 0.9, 0.05, 0.4, '#b9b4aa'); k.box(0, 0, 0.16, n * 0.9, 0.025, 0.6, '#c6c2b8');
  }

  /** ทางเข้าหลัก: ประตูกระจก บันได กันสาด เสา */
  function entrance() {
    const kind = st.ent ?? 'slab', s = front, n = k.len(s); if (kind === 'none' || f === 'open' || W * D < 3) return;
    const w = Math.min(1.9, n * 0.34), c = st.entC ?? (f === 'frame' || f === 'dorm' ? A : tint(wall, 0.94)), h1 = Math.min(FH, H), post = f === 'frame' ? '#2f8f47' : tint(wall, 0.9); k.on(s);
    const base = isOpenGround(f, fl) ? -0.3 : f === 'corridor' ? -RECESS + 0.01 : 0;
    k.box(0, 0.045, base, w * 0.62, h1 * 0.68, 0.05, '#2b353b'); for (const u of [-1, 0, 1]) k.box(u * w * 0.31, 0.045, base, 0.03, h1 * 0.7, 0.065, '#dfe3e4'); k.box(0, 0.045 + h1 * 0.68, base, w * 0.65, 0.03, 0.065, '#dfe3e4');
    k.box(0, 0, 0, w * 1.05, 0.05, 0.62, '#bdb9af'); k.box(0, 0, 0, w * 1.05, 0.026, 0.78, '#cbc8be');
    if (kind === 'slab') { k.box(0, h1 * 0.93, 0, w, 0.07, 0.62, c); k.box(0, h1 * 0.93 + 0.07, 0.02, w * 0.96, 0.012, 0.58, tint(c, 1.12)); for (const u of [-1, 1]) k.box(u * (w / 2 - 0.06), 0.05, 0.5, 0.06, h1 * 0.93 - 0.05, 0.06, post); }
    else if (kind === 'barrel') { k.arch(0, h1 * 0.95, 0, w * 1.25, 0.34, 1.2, c); for (const u of [-1, 1]) for (const z of [0.55, 1.1]) k.box(u * w * 0.6, 0, z, 0.05, h1 * 0.96, 0.05, '#efeee9'); k.box(0, h1 * 0.92, 1.12, w * 1.25, 0.05, 0.06, '#efeee9'); }
    else if (kind === 'portal') { k.box(0, h1 * 1.05, 0, w * 1.1, 0.34, 1.1, c); for (const u of [-1, 1]) k.box(u * w * 0.5, 0, 0.85, 0.12, h1 * 1.05, 0.24, c); k.box(0, h1 * 1.1, 1.1, w * 0.7, 0.2, 0.012, '#d2a04e'); }
    else if (kind === 'columns') { const y = Math.max(h1 * 0.95, H * 0.94); k.box(0, y - 0.03, 0, w * 1.5, 0.09, 0.85, st.eave ?? c); for (const u of [-1, -0.33, 0.33, 1]) k.box(u * w * 0.68, 0, 0.66, 0.12, y - 0.03, 0.12, c); }
    else { const y = Math.min(H + 0.12, FH * 2.3); k.slope(0, y, -0.1, w * 1.7, 0.09, 1.35, -0.14, st.fascia ?? c); for (const u of [-1, 1]) k.cyl(u * w * 0.66, 0, 0.95, 0.085, y + 0.09, c, light ? 8 : 14); k.box(0, 0.05, 0, w * 1.2, y * 0.86, 0.02, '#2c3a42'); for (let i = -3; i <= 3; i++) k.box(i * w * 0.2, 0.05, 0.02, 0.018, y * 0.86, 0.015, '#15191c'); for (const v of [0.3, 0.6]) k.box(0, y * v, 0.02, w * 1.2, 0.018, 0.015, '#15191c'); }
  }
}

/** เงานุ่มรอบฐานอาคารทั้งหมดเป็นแผ่นเดียว (มือถือไม่มีเงาแดด ใช้อันนี้แทน) */
export function groundShade(list: { x: number; z: number; w: number; d: number; ry: number }[], reach = 0.75): THREE.BufferGeometry {
  const pos: number[] = [], uv: number[] = [];
  for (const { x, z, w, d, ry } of list) {
    const c = Math.cos(ry), s = Math.sin(ry), xs = [-w / 2 - reach, -w / 2 + 0.05, w / 2 - 0.05, w / 2 + reach], zs = [-d / 2 - reach, -d / 2 + 0.05, d / 2 - 0.05, d / 2 + reach], t = [0, 0.5, 0.5, 1];
    const p = (i: number, j: number) => { pos.push(x + xs[i] * c + zs[j] * s, 0, z - xs[i] * s + zs[j] * c); uv.push(t[i], t[j]); };
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { if (i === 1 && j === 1) continue; p(i, j); p(i, j + 1); p(i + 1, j + 1); p(i, j); p(i + 1, j + 1); p(i + 1, j); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals();
  return g;
}
