/**
 * ผลสำรวจอาคารจากภาพถ่ายทางอากาศ + รูปอาคารในแผนที่ทางการ map.vru.ac.th (อ่าน 22 ธ.ค. 2569)
 * ใช้ภาพเป็นข้อมูลอ้างอิงเท่านั้น: วัดฐานอาคาร สีหลังคา/ผนัง และจำนวนชั้น — ไม่ได้นำรูปของมหาวิทยาลัยมาใช้ในเว็บ
 *
 * พิกัดเดียวกับ data_pdf.js (pt ของแผนผัง 2559): x → ตะวันออก, y → ใต้, 1 pt ≈ 0.77 ม.
 * วิธีวัด: fit affine ภาพ ↔ แผนผัง จาก 31 อาคารที่ตรงกัน ถนนเดิมทับถนนในภาพพอดี แล้ววัดฐานอาคารจากภาพ (คลาดราว ±2–3 ม.)
 * ค่าที่ยังเดา (ไม่เห็นในรูป) ใส่ไว้ใน note หรือ GUESS_FLOORS
 */
import { buildRoads } from './roads.ts';
import type { Look, PdfRect } from './plan.ts';

/** ฐานอาคาร: [x, y, กว้าง, ลึก, ชั้น?, องศา?, สีหลังคา?, ชนิดหลังคา?] */
interface Survey { rects: PdfRect[]; floors?: number; look?: Look; kind?: string | null; note?: string | null }

const GREY = '#8f8f8c', DARK = '#6d6b68', WHITE = '#e9edf0', STEEL = '#a9b6c1', RUST = '#8a4b42';
const _ = null;

export const SURVEY: Record<number, Survey> = {
  // ---------- หน้ามอ ----------
  1: { rects: [[330, 312, 128, 158, 3, 0, '#e6e7e4', 'hip']], note: 'อยู่ระหว่างก่อสร้าง (ตามรูปในแผนที่ทางการ) · รูปทรงอ้างอิงภาพออกแบบอาคาร' },
  2: { rects: [[372, 511, 66, 97, _, 0, WHITE, 'flat']], look: { wall: '#f4f5f4', accent: '#cfd9df', glass: '#5d7c8c', facade: 'strip' } },
  3: { rects: [[192, 250, 36, 88, 4, 0, '#dfe2e3', 'flat'], [200, 262, 24, 62, 5, 0, '#c9cdcf', 'flat']], floors: 5, look: { wall: '#f6f3ea', accent: '#e8e2d2', glass: '#4d8a97', facade: 'arcade' } },
  4: {
    rects: [[83, 230, 50, 27, 2, 0, STEEL, 'shed'], [135, 221, 21, 29, 2, 0, STEEL, 'shed'], [135, 256, 25, 29, 2, 0, STEEL, 'shed'], [136, 292, 25, 37, 2, 0, STEEL, 'shed'], [137, 336, 24, 35, 2, 0, STEEL, 'shed'],
      [47, 225, 32, 28, 2, 0, STEEL, 'shed'], [47, 260, 31, 27, 2, 0, WHITE, 'shed'], [47, 293, 31, 37, 2, 0, WHITE, 'shed']],
    floors: 2, look: { wall: '#f1f1ef', accent: '#2f3236', glass: '#4f6b78', facade: 'glass' }, note: 'รูปในแผนที่ทางการยังอยู่ระหว่างก่อสร้าง — ตรวจหน้างานว่าเปิดแล้วหรือยัง',
  },
  5: { rects: [[186, 369, 59, 66, 1, 0, '#8fa3b4', 'pool']], floors: 1, kind: 'pool', look: { wall: '#3b4146', accent: '#39424a', glass: '#7fb6c8', facade: 'glass' } },
  26: { rects: [[192, 439, 45, 28, 2, 0, WHITE, 'shed']], floors: 2, look: { wall: '#f2f3f3', accent: '#2f3338', glass: '#34414b', facade: 'glass' }, note: 'ตำแหน่งตามหมุดและรูปในแผนที่ทางการ (หน้ามอ ติดอาคารปฏิบัติการขยะ) แต่พิกัด GPS ในแหล่งเดียวกันชี้ที่กลางมอ — ต้องตรวจหน้างาน' },
  6: { rects: [[192, 468, 38, 25, 2, 0, STEEL, 'shed']], floors: 2, look: { wall: '#f2f3f3', accent: '#2f3338', glass: '#34414b', facade: 'glass' }, note: _ },
  7: { rects: [[192, 494, 47, 17, 2, 0, STEEL, 'shed'], [195, 511, 16, 48, 2, 0, WHITE, 'shed']], floors: 2, look: { wall: '#f4f4f3', accent: '#3a3e43', glass: '#34414b', facade: 'glass' } },
  8: { rects: [[213, 513, 33, 108, _, 0, '#7d9a80', 'flat']], floors: 10, look: { wall: '#f3f4f2', accent: '#dfe6e6', glass: '#3f8f95', facade: 'curve' } },
  27: { rects: [[195, 572, 18, 62, 3, 0, WHITE, 'flat']], floors: 3, look: { wall: '#f7f7f5', accent: '#ef9a3c', glass: '#3f8f95', facade: 'strip' }, note: 'อยู่ติดอาคารส่งเสริมการเรียนรู้ (ตามหมุดในแผนที่ทางการ) — ต้องตรวจหน้างาน' },
  12: { rects: [[556, 362, 50, 117, _, 0, '#cfd6cc', 'flat']], floors: 10, look: { wall: '#f1e7c8', accent: '#e9c65a', glass: '#2f4a6b', facade: 'curve' } },
  13: { rects: [[551, 493, 22, 118, 4, 0, '#8d8c88', 'flat'], [571, 500, 24, 48, 5, 0, WHITE, 'flat'], [571, 562, 24, 48, 5, 0, WHITE, 'flat']], floors: 5, look: { wall: '#f3f4f5', accent: '#c6d4e6', glass: '#3f6f68', facade: 'strip' } },
  58: { rects: [[81, 635, 62, 37, 2, 0, '#f3f5f6', 'flat']], floors: 2, look: { wall: '#d8b98a', accent: '#c99d5e', glass: '#5e6b70', facade: 'louver' }, note: 'อาคารคร่อมสระน้ำ (ตำแหน่งตามภาพถ่ายทางอากาศ)' },
  101: { rects: [[380, 263, 22, 27]], kind: 'monument' },
  102: { rects: [[261, 255, 13, 17, _, -40]], kind: 'shrine' },

  // ---------- กลางมอ ฝั่งตะวันตก ----------
  23: { rects: [[197, 625, 34, 22, 1, 0, '#c9744f', 'hip']], floors: 1, look: { wall: '#f3dfc0', accent: '#e9a13b', glass: '#2e4a44', facade: 'plain' } },
  24: { rects: [[202, 668, 35, 33, 3, 0, '#54565a', 'gable']], floors: 3, look: { wall: '#f8f8f6', accent: '#e8e8e4', glass: '#aab4b8', facade: 'house' } },
  25: { rects: [[211, 709, 25, 29, 2, 0, '#6b3f42', 'gable'], [210, 739, 26, 30, 2, 0, GREY, 'gable']], floors: 2, look: { wall: '#ecd58f', accent: '#d97b34', glass: '#4b5457', facade: 'strip' } },
  28: { rects: [[215, 770, 25, 258, 4, 0, '#8a8986', 'gable'], [202, 814, 14, 186, 1, 0, WHITE, 'shed'], [240, 890, 13, 21, 3, 0, '#b9bcbc', 'flat']], floors: 4, look: { wall: '#f1f1ec', accent: '#ee7a2c', glass: '#2f9c8c', facade: 'pillar' } },
  29: { rects: [[135, 923, 47, 51, 6, 0, STEEL, 'shed'], [127, 974, 31, 27, 6, 0, '#a9cde6', 'flat'], [129, 1001, 46, 40, 6, 0, '#cfc6b8', 'flat'], [158, 974, 18, 27, 6, 0, '#cfc6b8', 'flat']], floors: 6, look: { wall: '#bfe0e4', accent: '#f4f8f8', glass: '#5c8fa0', facade: 'strip' } },

  // ---------- กลางมอ ตรงกลาง ----------
  9: { rects: [[339, 644, 41, 66, 2, 0, '#7b7875', 'gable'], [329, 658, 11, 34, 1, 0, '#f0f0ee', 'flat']], floors: 2, look: { wall: '#eef0ef', accent: '#c08a3e', glass: '#1f5a45', facade: 'plain' } },
  10: { rects: [[394, 648, 48, 62, 1, 0, WHITE, 'gable'], [406, 714, 29, 19, 1, 0, '#eef1f2', 'barrel']], floors: 1, look: { wall: '#efefec', accent: '#ef7d31', glass: '#2d3236', facade: 'shop' } },
  11: { rects: [[467, 652, 67, 36, 2, 0, WHITE, 'barrel']], floors: 2, look: { wall: '#f4f5f3', accent: '#5d646a', glass: '#6d757b', facade: 'louver' } },
  21: { rects: [[301, 747, 22, 16, 1, 0, '#d9dcdc', 'flat']], floors: 1, look: { wall: '#f4f4f2', accent: '#d8262f', glass: '#3a4146', facade: 'shop' } },
  22: { rects: [[266, 735, 35, 13, 1, 0, '#a9adae', 'shed'], [266, 749, 28, 14, 1, 0, '#cdbfae', 'gable']], floors: 1, look: { wall: '#eef3f5', accent: '#19a3df', glass: '#3a5a68', facade: 'shop' } },
  20: { rects: [[314, 774, 25, 36, 2, 0, '#9b948b', 'flat']], floors: 2, look: { wall: '#f5f7f7', accent: '#63b9b4', glass: '#4b8fa8', facade: 'strip' } },
  19: { rects: [[349, 725, 54, 21, 4, 0, '#96928c', 'gable'], [405, 739, 22, 68, 4, 0, '#8d8b87', 'gable'], [406, 807, 20, 15, 2, 0, '#a88a72', 'flat']], floors: 4, look: { wall: '#f1f0eb', accent: '#d9d4c6', glass: '#3f463f', facade: 'strip' } },
  18: { rects: [[450, 743, 35, 21, 2, 0, '#6f9a86', 'flat'], [444, 764, 35, 20, 1, 0, '#2f6fd0', 'barrel']], floors: 2, look: { wall: '#9a86c8', accent: '#6e4fa8', glass: '#5b6a72', facade: 'plain' } },
  16: { rects: [[498, 698, 30, 78, 4, 0, '#b9b2aa', 'gable']], floors: 4, look: { wall: '#8f908e', accent: '#d8232f', glass: '#494b4c', facade: 'louver' } },
  17: { rects: [[477, 791, 22, 101, 4, 0, '#7a6b62', 'gable'], [444, 835, 35, 46, 1, 0, '#4fae9f', 'shed'], [499, 820, 11, 52, 1, 0, '#e7d8bd', 'flat']], floors: 4, look: { wall: '#8f908e', accent: '#d8232f', glass: '#494b4c', facade: 'louver' }, note: _ },
  14: { rects: [[578, 621, 34, 42, 4, 0, '#8d8783', 'gable'], [580, 666, 23, 40, 2, 0, DARK, 'gable']], floors: 4, look: { wall: '#f3f5f7', accent: '#2857b8', glass: '#4a5964', facade: 'strip' }, note: _ },
  15: { rects: [[588, 775, 13, 36, 1, 0, '#2f6fd0', 'gable'], [580, 793, 8, 25, 1, 0, '#a7a9aa', 'flat'], [581, 811, 20, 22, 1, 0, '#77716d', 'gable'], [563, 738, 18, 34, 1, 0, '#d9d3ca', 'flat'], [580, 853, 28, 12, 1, 0, WHITE, 'shed']], floors: 1, look: { wall: '#eef1ef', accent: '#3c7a4b', glass: '#5a6a6a', facade: 'plain' }, note: 'กลุ่มอาคารชั้นเดียวหลังแนวต้นไม้ (รูปในแผนที่ทางการเห็นแค่ป้ายคณะ)' },
  30: { rects: [[310, 815, 21, 76, 3, 0, WHITE, 'shed'], [277, 910, 50, 60, 2, 0, STEEL, 'shed'], [295, 971, 22, 29, 3, 0, '#9b9da0', 'flat'], [277, 1008, 48, 17, 2, 0, '#7f8180', 'gable']], floors: 3, look: { wall: '#f0efe8', accent: '#2f6f9e', glass: '#56646b', facade: 'strip' } },
  109: { rects: [[281, 789, 20, 17, 1, 0, '#b7bf92', 'gable'], [278, 807, 24, 25, 1, 0, '#9fb0c4', 'shed']], floors: 1 },
  31: { rects: [[413, 873, 30, 71, 4, 0, '#c3ccd6', 'shed'], [373, 844, 33, 22, 2, 0, '#b9c2d2', 'shed'], [379, 867, 24, 18, 1, 0, '#2f6fd0', 'shed'], [451, 919, 74, 26, 3, 0, '#7b7068', 'flat'], [500, 909, 15, 18, 4, 0, '#cfc6bd', 'flat']], floors: 4, look: { wall: '#c9cbc7', accent: '#6b4a45', glass: '#4a6b74', facade: 'plain' } },
  32: { rects: [[399, 957, 117, 18, 6, 0, '#4f6353', 'flat'], [399, 980, 24, 40, 2, 0, '#a7abae', 'shed'], [471, 975, 40, 24, 3, 0, '#56695a', 'flat']], floors: 6, look: { wall: '#7f97b0', accent: '#d08a5a', glass: '#3d4a56', facade: 'strip' } },
  34: { rects: [[589, 886, 26, 30, 6, 0, WHITE, 'flat']], floors: 6, look: { wall: '#f6f7f7', accent: '#d9dfe1', glass: '#1f8f98', facade: 'glass' }, note: 'แผนที่ทางการให้พิกัดเดียวกับอาคารเรียนรวมสังคมศาสตร์ (อยู่ในอาคารเดียวกันหรือติดกัน) — ต้องตรวจหน้างาน' },
  33: { rects: [[589, 916, 26, 52, 6, 0, WHITE, 'flat']], floors: 6, look: { wall: '#f6f7f7', accent: '#cfd8db', glass: '#1f8f98', facade: 'glass' }, note: _ },
  104: { rects: [[592, 1006, 21, 27, 2, 0, '#6f9366', 'gable'], [528, 988, 19, 32, 1, 0, '#bfd8c8', 'gable'], [551, 980, 12, 42, 1, 0, '#a5c9b4', 'shed']], floors: 2 },

  // ---------- เรือนไทย / สาธิต / อุตสาหกรรม ----------
  36: { rects: [[313, 1111, 37, 30]], kind: 'thai', look: { wall: '#8b4a2b', accent: '#c96a3a' } },
  35: { rects: [[512, 1110, 59, 54, 4, 0, '#d99a86', 'shed'], [494, 1109, 18, 44, 4, 0, '#d99a86', 'shed'], [514, 1164, 31, 38, 4, 0, '#c98d79', 'shed'], [459, 1101, 33, 30, 3, 0, '#b8b3ab', 'flat'], [465, 1133, 24, 20, 2, 0, '#a79c90', 'flat'], [492, 1089, 62, 16, 1, 0, '#1fa583', 'shed']], floors: 4, look: { wall: '#f1ead9', accent: '#e08b4a', glass: '#7a8a8f', facade: 'strip' } },
  105: { rects: [[463, 1179, 44, 47, 2, 0, WHITE, 'barrel']], floors: 2, look: { wall: '#eef0f2', accent: '#aeb6bd', glass: '#6d757b', facade: 'louver' }, note: 'อาคารกีฬาในร่มข้างโรงเรียนสาธิต — อาจเป็น "โรงยิมเนเซียม 3" ในระบบจองห้อง ต้องตรวจ' },
  37: { rects: [[226, 1218, 55, 40, 1, 0, '#e4e8ec', 'shed']], floors: 1, look: { wall: '#c9ced1', accent: '#8b949a', glass: '#4c555b', facade: 'open' }, note: _ },
  106: { rects: [[241, 1262, 32, 19, 2, 0, '#3b3b3d', 'flat']], floors: 2 },
  38: { rects: [[281, 1209, 20, 45, 4, 0, '#9c3b45', 'gable'], [304, 1211, 26, 40, 2, 0, '#74686a', 'gable'], [337, 1212, 18, 56, 3, 0, '#6b5f5d', 'gable'], [357, 1213, 18, 28, 1, 0, '#6e6863', 'gable']], floors: 4, look: { wall: '#ece9e1', accent: '#a8453f', glass: '#4a5458', facade: 'strip' }, note: 'โรงปฏิบัติการ 4 หลัง (ป1–ป4) — ยังไม่รู้ว่าหลังไหนเลขอะไร' },
  39: { rects: [[300, 1287, 22, 33, 5, 0, RUST, 'hip'], [289, 1287, 11, 20, 4, 0, '#9a9c98', 'flat'], [288, 1320, 39, 18, 6, 0, RUST, 'hip'], [301, 1339, 21, 32, 5, 0, RUST, 'hip'], [290, 1350, 11, 20, 4, 0, '#9a9c98', 'flat']], floors: 5, look: { wall: '#f6f6f3', accent: '#dcdcd6', glass: '#4f7d93', facade: 'strip' } },
  40: { rects: [[373, 1257, 20, 53, 5, 0, '#a7a39c', 'gable']], look: { wall: '#eef3f8', accent: '#c8452e', glass: '#56707e', facade: 'dorm' } },
  41: { rects: [[408, 1212, 20, 56, 5, 0, '#a7a39c', 'gable']], look: { wall: '#f0f3f6', accent: '#b8324a', glass: '#56707e', facade: 'dorm' } },
  42: { rects: [[516, 1284, 42, 59, 2, 0, WHITE, 'barrel']], floors: 2, look: { wall: '#f3f3ef', accent: '#c9cdc6', glass: '#2c5f8a', facade: 'strip' } },

  // ---------- หลังมอ ----------
  43: { rects: [[437, 1447, 20, 53, 4, 0, '#a7a39c', 'gable'], [435, 1501, 19, 21, 1, 0, '#6f6b68', 'flat']], floors: 4, look: { wall: '#f3f3f4', accent: '#d42a78', glass: '#5a6a74', facade: 'dorm' } },
  44: { rects: [[434, 1523, 20, 54, 4, 0, '#a7a39c', 'gable']], floors: 4, look: { wall: '#f3f3f4', accent: '#2f9e5f', glass: '#5a6a74', facade: 'dorm' } },
  45: { rects: [[380, 1480, 20, 54, 4, 0, '#a7a39c', 'gable']], floors: 4, look: { wall: '#f3f3f4', accent: '#e2b52f', glass: '#5a6a74', facade: 'dorm' } },
  46: { rects: [[378, 1563, 20, 54, 4, 0, '#a7a39c', 'gable'], [380, 1534, 17, 29, 1, 0, '#bcbbb8', 'flat']], floors: 4, look: { wall: '#f3f3f4', accent: '#6d8294', glass: '#5a6a74', facade: 'dorm' } },
  47: { rects: [[347, 1493, 26, 125, 6, 0, '#d5dade', 'barrel']], floors: 6, look: { wall: '#f5f5f5', accent: '#f0824a', glass: '#5a6a74', facade: 'dorm' } },
  48: { rects: [[323, 1519, 20, 53, 4, 0, '#a7a39c', 'gable']], floors: 4, look: { wall: '#f3f3f4', accent: '#7c8290', glass: '#5a6a74', facade: 'dorm' } },
  52: { rects: [[335, 1638, 22, 54, 8, 0, '#cfe0f2', 'flat']], look: { wall: '#f7f7f5', accent: '#d873d0', glass: '#2d3a40', facade: 'frame' } },
  51: { rects: [[367, 1639, 22, 54, 8, 0, '#cfe0f2', 'flat']], look: { wall: '#f7f7f5', accent: '#ef6a45', glass: '#2d3a40', facade: 'frame' } },
  50: { rects: [[400, 1640, 22, 54, 8, 0, '#dfe8f1', 'flat']], look: { wall: '#f7f7f5', accent: '#7cc8dc', glass: '#2d3a40', facade: 'frame' } },
  49: { rects: [[431, 1641, 22, 54, 8, 0, '#dfe8f1', 'flat']], look: { wall: '#f7f7f5', accent: '#f2c21a', glass: '#2d3a40', facade: 'frame' } },
  53: { rects: [[250.8, 1509.5, 24.2, 17.8, 2, 135, '#d7d9d8', 'shed'], [262, 1517, 43.5, 15.4, 2, -45, '#e6e6e2', 'shed'], [270, 1494, 34, 15.4, 2, -45, '#cfd5d0', 'shed']], floors: 2, look: { wall: '#dfeccb', accent: '#2f8f72', glass: '#5e7a78', facade: 'plain' } },
  54: { rects: [[153, 1472, 27, 30, 1, 0, '#c9553b', 'hip'], [162, 1504, 13, 9, 1, 0, '#b9684a', 'hip'], [163, 1513, 18, 14, 1, 0, '#8a5d4b', 'gable']], floors: 1, look: { wall: '#c8c4ba', accent: '#d8623c', glass: '#36434a', facade: 'glass' } },
  107: { rects: [[111, 1475, 10, 33], [133, 1475, 10, 33], [114, 1516, 10, 34], [135, 1516, 10, 33]], floors: 1, kind: 'greenhouse', note: 'โรงเรือนเพาะปลูกข้างอาคารปฏิบัติการโครงการอนุรักษ์พันธุกรรมพืช (ตำแหน่งตามภาพถ่ายทางอากาศ)' },
  55: { rects: [[187, 1573, 27, 27]], floors: 1, kind: 'octagon', look: { wall: '#5d5f60', accent: '#3b3d3f', glass: '#6d9a90' }, note: _ },
  56: { rects: [[166.5, 1603.5, 25, 8, 1, -48.5, '#8a5c47', 'gable'], [129, 1633, 46, 8, 1, -48.5, '#8a5c47', 'gable'], [96.5, 1672, 47, 8, 1, -48.5, '#8a5c47', 'gable'], [71, 1660.5, 150, 8, 1, -48.5, '#94634b', 'gable']], floors: 1, look: { wall: '#7a4a36', accent: '#5e3626', glass: '#3a2c26', facade: 'plain' }, note: _ },
  57: { rects: [[379.5, 1838, 63, 22]], floors: 1, kind: 'stand', note: _ },
};

/** กล่องที่แผนผัง 2559 วาดเป็นอาคารแยก แต่ในภาพจริงเป็นส่วนหนึ่งของอาคารอื่น หรือไม่ใช่อาคาร → รหัสเดิมชี้ไปที่ไหน (0 = ตัดออก) */
export const MERGED: Record<number, number> = {
  103: 30, // "สาธิต (มัธยม) อีกหลัง" = อาคารในโรงเรียนสาธิต (มัธยม)
  110: 15, // กล่องเหนืออาคารเรียนรวมสังคมศาสตร์ = พื้นที่คณะเทคโนโลยีการเกษตร
  111: 0, // ข้างสระใต้สนามกีฬา = สนามทราย 2 สนาม ไม่ใช่อาคาร
};

/** จำนวนชั้นที่ยังนับจากรูปไม่ได้ (ใช้ค่าจากแผนผังเดิม) ให้ data:check เตือน */
export const GUESS_FLOORS = [40, 41, 47, 49, 50, 51, 52];

// ---------- พื้นที่: ถนน น้ำ สวน สนาม ----------
/** ท้ายแผนผังเดิมยืดกว่าของจริง: ใต้ y=1650 หดเหลือ 90% (ตรวจกับสนามกีฬา ถนน และสระ) */
const warp = (y: number) => (y <= 1650 ? y : 1650 + (y - 1650) * 0.9);
type P = [number, number];
interface PMap { roads: [number, P[]][]; water: P[][]; forest: P[][]; parking: P[][]; field: P[][]; garden: P[][]; courts: [number, number, number, number][]; trees: [number, number, number][]; stadium: { cx: number; cy: number; L: number; W: number; stand: unknown }; pier: number[]; plaza: unknown }

const rect = (x0: number, y0: number, x1: number, y1: number): P[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

export function applyMap(map: Record<string, unknown>, blds: { num: number; r: PdfRect }[]): Record<string, unknown> {
  const m = map as unknown as PMap, rects = blds.map((b) => b.r);
  const w = (p: P[]): P[] => p.map(([x, y]) => [x, warp(y)]);
  const cx = (p: P[]) => p.reduce((a, q) => a + q[0], 0) / p.length, cy = (p: P[]) => p.reduce((a, q) => a + q[1], 0) / p.length;
  // น้ำเดิมที่วัดใหม่จากภาพ: สระอาคาร 80 ปี, สระเรือนไทย, สระข้างสาธิต, สระข้างหอพัก
  const water = [
    ...m.water.filter((p) => { const x = cx(p), y = cy(p); return !((x > 330 && x < 470 && y > 260 && y < 450) || (y > 1020 && y < 1140 && x > 200 && x < 420) || (x > 350 && x < 400 && y > 910 && y < 1026) || (x > 480 && x < 530 && y > 1480 && y < 1645) || (x < 170 && y > 1845)); }).map(w),
    [[60, 1858], [80, 1895], [105, 1925], [122, 1945], [133, 1990], [138, 2030], [133, 2066], [168, 2066], [170, 2030], [158, 1990], [142, 1955], [125, 1930], [103, 1890], [85, 1862], [60, 1848]] as P[], // คลองมุมตะวันตกเฉียงใต้
    rect(268, 256, 522, 494), // สระรอบหอประชุม 80 ปี (ในภาพกำลังก่อสร้าง ยังไม่มีน้ำ)
    [[228, 1043], [434, 1043], [434, 1172], [410, 1172], [385, 1146], [228, 1122]] as P[],
    rect(350, 922, 396, 1019), rect(490, 1481, 534, 1645),
    rect(64, 462, 141, 596), rect(79, 636, 156, 803), rect(94, 822, 187, 905), rect(168, 480, 184, 812), // สระและคลองฝั่งตะวันตกของหน้ามอ
    rect(87, 1212, 177, 1283),
  ];
  const field = m.field.filter((p) => !(cy(p) < 900) && !(cy(p) > 1190 && cy(p) < 1285 && cx(p) < 200)).map(w);
  // ลานจอดรถที่เห็นในภาพทั้งหมด
  const parking = [rect(290, 565, 362, 599), rect(437, 562, 508, 599), rect(182, 218, 246, 246), rect(84, 920, 120, 1042), rect(553, 872, 589, 966), rect(452, 1050, 548, 1088), rect(374, 1202, 399, 1236), rect(392, 1264, 441, 1306),
    [[455, 1233], [499, 1233], [499, 1252], [463, 1289], [455, 1277]] as P[], rect(488, 1292, 510, 1344), rect(222, 1376, 268, 1432), rect(430, 1576, 456, 1622), rect(253, 1822, 300, 1846), rect(515, 1832, 562, 1849), rect(191, 1548, 238, 1602)];
  const garden = [...m.garden.map(w), rect(108, 725, 126, 747)];
  const courts: PMap['courts'] = [[277, 648, 40, 31], [277, 681, 40, 31], [494, 1361, 42, 24], [492, 1390, 43, 24], [488, 1423, 51, 44], [262, 1872, 21, 28], [262, 1903, 21, 29]];
  // ต้นไม้: ตัดต้นที่ทับอาคาร ถนน น้ำ สนาม แล้วเติมแนวต้นไม้ที่เห็นในภาพ
  const inPoly = (x: number, y: number, p: P[]) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i][1] > y !== p[j][1] > y && x < ((p[j][0] - p[i][0]) * (y - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; };
  const segD = (x: number, y: number, a: P, b: P) => { const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy || 1; const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / l)); return Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy); };
  const allRoads = buildRoads(blds);
  const inRect = (x: number, y: number, [rx, ry, rw, rh, , rot]: PdfRect, pad: number) => { const a = (-(rot ?? 0) * Math.PI) / 180, dx = x - rx - rw / 2, dy = y - ry - rh / 2; return Math.abs(dx * Math.cos(a) - dy * Math.sin(a)) < rw / 2 + pad && Math.abs(dx * Math.sin(a) + dy * Math.cos(a)) < rh / 2 + pad; };
  const stadium = { ...m.stadium, cx: 415.5, cy: 1772, L: 244, W: 118 };
  const free = ([x, y]: [number, number, number]) =>
    !rects.some((r) => inRect(x, y, r, 3.5)) && !water.some((p) => inPoly(x, y, p)) && !parking.some((p) => inPoly(x, y, p)) &&
    !courts.some(([a, b, c, d]) => x > a - 3 && x < a + c + 3 && y > b - 3 && y < b + d + 3) &&
    !allRoads.some(([wd, p]) => p.some((q, i) => i > 0 && segD(x, y, p[i - 1], q) < wd / 2 + 2.5)) &&
    !(((x - stadium.cx) / (stadium.L / 2 + 4)) ** 2 + ((y - stadium.cy) / (stadium.W / 2 + 4)) ** 2 < 1.25 && Math.abs(y - stadium.cy) < stadium.W / 2 + 4);
  let seed = 11; const rnd = (a: number, b: number) => { seed = (seed * 16807) % 2147483647; return a + (seed / 2147483647) * (b - a); };
  const row = (x0: number, y0: number, x1: number, y1: number, n: number, j = 3): [number, number, number][] => Array.from({ length: n }, (_v, i) => [x0 + ((x1 - x0) * i) / Math.max(1, n - 1) + rnd(-j, j), y0 + ((y1 - y0) * i) / Math.max(1, n - 1) + rnd(-j, j), rnd(0.9, 1.5)]);
  const patch = (x0: number, y0: number, x1: number, y1: number, n: number): [number, number, number][] => Array.from({ length: n }, () => [rnd(x0, x1), rnd(y0, y1), rnd(0.95, 1.65)]);
  const added = [
    ...row(240, 445, 246, 632, 18), ...row(243, 250, 243, 365, 9), ...row(262, 300, 263, 625, 26, 4), ...patch(268, 512, 300, 622, 22), ...patch(300, 610, 545, 624, 30), ...row(530, 262, 532, 600, 28, 5),
    ...patch(145, 470, 164, 600, 34), ...row(161, 640, 161, 800, 18, 2), ...row(190, 480, 190, 1030, 34, 2), ...patch(300, 520, 365, 540, 14), ...patch(445, 520, 505, 540, 14), ...patch(270, 640, 276, 710, 7), ...patch(318, 640, 326, 710, 7),
    ...patch(440, 660, 466, 695, 7), ...patch(435, 712, 495, 740, 14), ...patch(350, 750, 400, 815, 16), ...patch(430, 790, 474, 830, 16), ...patch(270, 765, 312, 788, 9), ...patch(500, 780, 545, 815, 14), ...patch(440, 885, 495, 915, 16), ...patch(330, 890, 410, 918, 18),
    ...patch(250, 915, 274, 985, 14), ...patch(395, 925, 412, 950, 4), ...patch(220, 1126, 440, 1196, 95), ...row(218, 1045, 224, 1120, 8, 2), ...row(440, 1050, 440, 1190, 12, 2), ...row(236, 1037, 430, 1040, 16, 1.5), ...patch(470, 1005, 520, 1030, 16),
    ...patch(228, 1284, 286, 1296, 8), ...patch(300, 1255, 336, 1285, 12), ...patch(330, 1290, 372, 1350, 18), ...patch(222, 1350, 290, 1430, 26), ...patch(375, 1420, 432, 1475, 22), ...patch(402, 1480, 432, 1620, 26), ...patch(460, 1470, 474, 1640, 14),
    ...patch(140, 1545, 190, 1590, 26), ...patch(80, 1640, 130, 1700, 22), ...patch(300, 1575, 345, 1632, 12), ...patch(330, 1622, 455, 1634, 16), ...patch(330, 1950, 560, 1962, 26), ...patch(204, 1700, 222, 1950, 26), ...patch(256, 1850, 292, 1868, 6),
  ].filter(free);
  const trees = [...m.trees.map(([x, y, s]): [number, number, number] => [x, warp(y), s]).filter(free), ...added].map(([x, y, s]) => [Math.round(x * 10) / 10, Math.round(y * 10) / 10, Math.round(s * 100) / 100]);
  return {
    ...map, roads: allRoads, water, field, forest: m.forest.map(w), parking, garden, courts, trees, stadium: { ...stadium, stand: null }, pier: [390.5, 250, 390.5, 264], plaza: { path: [398, 486, 14, 22], ring: null },
    // ของตกแต่งที่เห็นในภาพ (ไม่ใช่อาคาร ค้นหาไม่ได้)
    deco: {
      fountains: [[117.5, 775], [289, 1098], [383, 1098], [281, 1612]], island: [[116.6, 736, 21, 11]], waterTower: [427, 1012], pavilions: [[239, 1180, 12], [369, 1164, 12], [247, 1130, 8]],
      sheds: [[521, 821, 18, 15, '#5e8f6a'], [521, 842, 18, 16, '#5e8f6a'], [521, 863, 18, 16, '#5e8f6a'], [105, 802, 30, 12, '#a53a44'], [269, 1314, 22, 22, '#eef1f3'], [543, 226, 33, 37, '#8a7d74'], [462, 1440, 7, 19, '#1fa583']],
    },
  };
}

/** บ้านพัก (U8) อยู่ใต้ y=1650 เป็นส่วนใหญ่: เลื่อนตาม warp */
export const warpRects = (rs: PdfRect[]): PdfRect[] => rs.map((r) => { const c = [...r] as PdfRect; const cy = r[1] + r[3] / 2; c[1] = Math.round((warp(cy) - r[3] / 2) * 10) / 10; return c; });
