/**
 * ชิ้นส่วนอาคารของฉาก 3D: ลายผนัง (วาดด้วย canvas ตามสีจริงใน plan.json → look) และหลังคาแต่ละแบบ
 * 1 ช่องลาย = 1 ช่วงเสา × 1 ชั้น ปูซ้ำด้วย UV (boxUV)
 */
import * as THREE from 'three';

export interface Look { wall: string; accent: string; glass?: string; facade?: string }
export type RoofType = 'flat' | 'gable' | 'hip' | 'shed' | 'barrel' | 'pool';

const cache = new Map<string, THREE.CanvasTexture>();
let aniso = 1;
export const setAnisotropy = (n: number) => { aniso = n; };
const shade = (c: string, k: number) => '#' + new THREE.Color(c).multiplyScalar(k).getHexString();

function texture(key: string, draw: (g: CanvasRenderingContext2D) => void, size = 128): THREE.CanvasTexture {
  let t = cache.get(key);
  if (!t) {
    const c = document.createElement('canvas'); c.width = c.height = size;
    draw(c.getContext('2d')!);
    t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso;
    cache.set(key, t);
  }
  return t;
}

/** ลายผนัง 1 ช่วงเสา × 1 ชั้น (บนภาพ = บนอาคาร) · ground = ชั้นล่าง */
export function facadeTexture(l: Look, ground = false): THREE.CanvasTexture {
  const { wall: W, accent: A, glass: G = '#4a5f6e', facade: F = 'plain' } = l;
  return texture([F, W, A, G, ground].join(), (g) => {
    const R = (c: string, x: number, y: number, w: number, h: number) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
    const pane = (x: number, y: number, w: number, h: number) => {
      const gr = g.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, shade(G, 1.45)); gr.addColorStop(1, shade(G, 0.7)); g.fillStyle = gr; g.fillRect(x, y, w, h);
      g.fillStyle = 'rgba(255,255,255,.16)'; g.beginPath(); g.moveTo(x, y + h * 0.55); g.lineTo(x + w * 0.5, y); g.lineTo(x + w * 0.75, y); g.lineTo(x, y + h * 0.85); g.fill();
    };
    const sh = (y: number, h = 5) => R('rgba(0,0,0,.16)', 0, y, 128, h);
    R(W, 0, 0, 128, 128);
    if (ground && F !== 'shop' && F !== 'house' && F !== 'arcade') { // ชั้นล่างโปร่ง: กระจก/ใต้ถุน + เสา
      R(shade(G, 0.55), 0, 18, 128, 104); pane(14, 40, 46, 74); pane(68, 40, 46, 74); R(F === 'pillar' ? G : W, 0, 14, 12, 114); R(F === 'pillar' ? G : W, 116, 14, 12, 114); R(A, 0, 6, 128, 12); sh(18, 9); return;
    }
    switch (F) {
      case 'curve': // ระเบียงยาวทุกชั้น + ครีบตั้ง (อาคาร 75 ปี / ส่งเสริมการเรียนรู้)
        pane(0, 26, 128, 62); for (let x = 0; x < 128; x += 32) R(shade(W, 0.92), x, 26, 5, 62); R(W, 0, 88, 128, 40); R(A, 0, 84, 128, 6); sh(26, 8); R(shade(W, 0.9), 0, 120, 128, 8); break;
      case 'strip':
        pane(6, 32, 116, 50); R(W, 61, 32, 6, 50); R(shade(W, 0.88), 30, 32, 3, 50); R(shade(W, 0.88), 94, 32, 3, 50); R(shade(W, 0.93), 0, 88, 128, 40); R(A, 0, 86, 128, 6); sh(26, 7); break;
      case 'louver': // ระแนงบังแดด + แถบสี (ครุศาสตร์ / อาคาร 50 ปี)
        R(shade(G, 0.55), 0, 22, 128, 44); R(shade(W, 0.8), 0, 22, 7, 44); R(shade(W, 0.8), 62, 22, 6, 44); R(A, 0, 66, 128, 13); for (let y = 82; y < 128; y += 9) { R(shade(W, 1.12), 0, y, 128, 5); R(shade(W, 0.7), 0, y + 5, 128, 4); } sh(18, 7); break;
      case 'dorm': // หน้าต่างกรอบสีประจำหอ
        R(A, 34, 22, 60, 76); pane(41, 30, 22, 60); pane(66, 30, 22, 60); R(W, 34, 74, 60, 4); R(shade(W, 0.86), 8, 44, 14, 6); R(shade(W, 0.9), 0, 122, 128, 6); break;
      case 'frame': // แผงสี + กรอบเขียว (หอนานาชาติ / VRU Hotel)
        R('#2e8b45', 0, 0, 128, 10); R('#2e8b45', 0, 0, 8, 128); R('#2e8b45', 120, 0, 8, 128); R(A, 12, 14, 104, 108); pane(26, 30, 76, 76); R('#20292d', 62, 30, 4, 76); R('#20292d', 26, 66, 76, 3); break;
      case 'glass':
        pane(0, 0, 128, 112); for (let x = 0; x < 128; x += 32) R(shade(A, 0.95), x, 0, 4, 112); R(shade(A, 0.95), 0, 54, 128, 3); R(W, 0, 106, 128, 22); break;
      case 'pillar': // วจก: เสาเขียว แถบส้ม
        pane(20, 18, 88, 70); g.fillStyle = 'rgba(190,232,232,.6)'; g.fillRect(20, 18, 88, 70); R(G, 0, 0, 18, 128); R(G, 110, 0, 18, 128); R(W, 18, 88, 92, 14); R(A, 18, 102, 92, 14); break;
      case 'arcade': // ศูนย์ฝึกประสบการณ์ (โรงแรม): ช่องโค้งสูง
        if (ground) { R('#3a3d3b', 26, 10, 76, 118); R(W, 26, 96, 76, 6); } else { g.fillStyle = shade(G, 0.9); g.beginPath(); g.moveTo(28, 104); g.lineTo(28, 54); g.arc(64, 54, 36, Math.PI, 0); g.lineTo(100, 104); g.fill(); R(W, 62, 18, 4, 86); R(W, 28, 60, 72, 3); }
        R(shade(W, 0.9), 0, 118, 128, 10); R(shade(W, 0.95), 0, 0, 10, 128); break;
      case 'shop':
        R(A, 0, 8, 128, 30); R('rgba(255,255,255,.85)', 26, 18, 76, 9); pane(6, 46, 54, 74); pane(68, 46, 54, 74); sh(38, 7); break;
      case 'house':
        for (const x of [18, 70]) { R('#ffffff', x - 4, 26, 48, 74); R(shade(G, 0.95), x, 30, 40, 66); R('#ffffff', x + 18, 30, 4, 66); for (let y = 36; y < 94; y += 9) R('rgba(255,255,255,.55)', x, y, 40, 3); } R(shade(W, 0.9), 0, 116, 128, 7); break;
      case 'open': // โรงจอดรถ
        R('#4b5053', 0, 26, 128, 102); R(A, 0, 0, 9, 128); R(A, 119, 0, 9, 128); break;
      default:
        R(shade(W, 1.05), 28, 30, 72, 62); pane(32, 34, 64, 54); R(shade(W, 0.94), 62, 34, 4, 54); R(A, 0, 118, 128, 10);
    }
  });
}

/** หลังคาเมทัลชีท: ลอนตามแนวลาด */
export const ribTexture = (color: string) => texture('rib' + color, (g) => {
  g.fillStyle = color; g.fillRect(0, 0, 64, 64);
  for (let x = 0; x < 64; x += 8) { g.fillStyle = 'rgba(255,255,255,.22)'; g.fillRect(x, 0, 3, 64); g.fillStyle = 'rgba(0,0,0,.13)'; g.fillRect(x + 5, 0, 2, 64); }
}, 64);
export const grassTexture = () => texture('grass', (g) => {
  g.fillStyle = '#fff'; g.fillRect(0, 0, 256, 256);
  let s = 5; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 1500; i++) { const v = 205 + r() * 50; g.fillStyle = `rgba(${v},${v + 6},${v - 18},.5)`; g.beginPath(); g.arc(r() * 256, r() * 256, 2 + r() * 9, 0, 7); g.fill(); }
}, 256);
/** ผิวน้ำ: normal map จากคลื่นไซน์ที่ต่อขอบกันได้ */
export function waterNormal(): THREE.CanvasTexture {
  const n = 128, c = document.createElement('canvas'); c.width = c.height = n;
  const g = c.getContext('2d')!, im = g.createImageData(n, n), k = (Math.PI * 2) / n;
  const h = (x: number, y: number) => Math.sin(k * (3 * x + 2 * y)) + Math.sin(k * (5 * x - 4 * y) + 1.7) * 0.6 + Math.sin(k * (-2 * x + 7 * y) + 0.6) * 0.5 + Math.sin(k * (9 * x + 8 * y)) * 0.25;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const dx = h(x + 1, y) - h(x - 1, y), dy = h(x, y + 1) - h(x, y - 1), i = (y * n + x) * 4; im.data[i] = 128 - dx * 70; im.data[i + 1] = 128 - dy * 70; im.data[i + 2] = 255; im.data[i + 3] = 255; }
  g.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}

export function boxUV(g: THREE.BufferGeometry, w: number, d: number, fl: number, bay = 0.95) {
  const uv = g.attributes.uv, faces = [d, d, 0, 0, w, w];
  for (let f = 0; f < 6; f++) { if (!faces[f]) continue; const ru = Math.max(1, Math.round(faces[f] / bay)); for (let v = 0; v < 4; v++) { const i = f * 4 + v; uv.setXY(i, uv.getX(i) * ru, uv.getY(i) * fl); } }
  uv.needsUpdate = true;
}

/** จั่ว/เมทัลชีท: สันตามด้านยาว · คืนค่า geometry ฐานที่ y=0 พร้อม UV แนวลอน */
export function gableRoof(w: number, d: number, h: number): THREE.BufferGeometry {
  const swap = d > w, L = (swap ? d : w) / 2, D = (swap ? w : d) / 2;
  const P = (x: number, y: number, z: number): number[] => (swap ? [z, y, -x] : [x, y, z]);
  const a = P(-L, 0, -D), b = P(L, 0, -D), c = P(L, 0, D), e = P(-L, 0, D), r0 = P(-L, h, 0), r1 = P(L, h, 0);
  const pos: number[] = [], uv: number[] = [], n = (L * 2) / 0.8;
  const quad = (p: number[], q: number[], r: number[], s: number[]) => { pos.push(...p, ...q, ...r, ...p, ...r, ...s); uv.push(0, 0, n, 0, n, 1, 0, 0, n, 1, 0, 1); };
  quad(e, c, r1, r0); quad(b, a, r0, r1);
  pos.push(...c, ...b, ...r1, ...a, ...e, ...r0); uv.push(0, 0, 1, 0, 0.5, 1, 0, 0, 1, 0, 0.5, 1);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals();
  return g;
}

/** ถนนทั้งโครงข่ายเป็น geometry เดียว (แถบแบน มุมต่อเนียน ปลายมน) · line = [ความกว้าง, จุด] หน่วยของฉาก · dash = เส้นประกลางถนน */
export function ribbons(lines: [number, [number, number][]][], y: number, dash?: [number, number]): THREE.BufferGeometry {
  const pos: number[] = [], tri = (a: number[], b: number[], c: number[]) => pos.push(a[0], y, a[1], c[0], y, c[1], b[0], y, b[1]);
  for (const [w, raw] of lines) {
    let parts: [number, number][][] = [raw];
    if (dash) { // ตัดเป็นท่อนตามระยะสะสม
      parts = []; let d = 0;
      for (let i = 1; i < raw.length; i++) {
        const [a, b] = [raw[i - 1], raw[i]], L = Math.hypot(b[0] - a[0], b[1] - a[1]), at = (t: number): [number, number] => [a[0] + ((b[0] - a[0]) * t) / L, a[1] + ((b[1] - a[1]) * t) / L];
        for (let s = -(d % (dash[0] + dash[1])); s < L; s += dash[0] + dash[1]) { const p = Math.max(0, s), q = Math.min(L, s + dash[0]); if (q > p) parts.push([at(p), at(q)]); }
        d += L;
      }
    }
    const r = w / 2;
    for (const p of parts) {
      const n = p.map((c, i) => {
        const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)], u = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1, v = Math.hypot(b[0] - c[0], b[1] - c[1]) || 1;
        const t: number[] = [(c[0] - a[0]) / u + (b[0] - c[0]) / v, (c[1] - a[1]) / u + (b[1] - c[1]) / v], l = Math.hypot(t[0], t[1]) || 1;
        return [-t[1] / l * r, t[0] / l * r];
      });
      for (let i = 1; i < p.length; i++) {
        const A = [p[i - 1][0] + n[i - 1][0], p[i - 1][1] + n[i - 1][1]], B = [p[i - 1][0] - n[i - 1][0], p[i - 1][1] - n[i - 1][1]], C = [p[i][0] + n[i][0], p[i][1] + n[i][1]], D = [p[i][0] - n[i][0], p[i][1] - n[i][1]];
        tri(A, B, C); tri(B, D, C);
      }
      if (!dash) for (const e of [p[0], p[p.length - 1]]) for (let k = 0; k < 14; k++) { const a = (k / 14) * Math.PI * 2, b = ((k + 1) / 14) * Math.PI * 2; tri([e[0], e[1]], [e[0] + Math.cos(b) * r, e[1] + Math.sin(b) * r], [e[0] + Math.cos(a) * r, e[1] + Math.sin(a) * r]); }
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_v, i) => (i % 3 === 1 ? 1 : 0)), 3));
  return g;
}

/** พุ่มไม้: ก้อนมนซ้อนกัน 4 ก้อน (มือถือ 1 ก้อน) ไล่สีเข้มล่าง–สว่างบน */
export function crownGeometry(light: boolean): THREE.BufferGeometry {
  const blobs = light ? [[0, 0, 0, 0.78]] : [[0, 0.12, 0, 0.62], [0.36, -0.1, 0.12, 0.46], [-0.3, -0.06, 0.26, 0.48], [-0.04, -0.12, -0.36, 0.46]];
  const pos: number[] = [], nor: number[] = [], col: number[] = [];
  for (const [x, y, z, r] of blobs) {
    const p = new THREE.IcosahedronGeometry(1, 1).attributes.position;
    for (let i = 0; i < p.count; i++) {
      const [a, b, c] = [p.getX(i), p.getY(i), p.getZ(i)];
      pos.push(x + a * r, y + b * r, z + c * r); nor.push(a, b * 0.8 + 0.2, c);
      const v = 0.62 + 0.38 * Math.min(1, Math.max(0, (y + b * r + 0.55) / 1.15)); col.push(v * 0.96, v, v * 0.9);
    }
  }
  const g = new THREE.BufferGeometry();
  for (const [k, v] of [['position', pos], ['normal', nor], ['color', col]] as [string, number[]][]) g.setAttribute(k, new THREE.Float32BufferAttribute(v, 3));
  return g;
}
