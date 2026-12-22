/** อ่าน data_pdf.js ของ v0.5 (const B=[...]; const MAP={...}) ที่ root ของ repo */
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { MERGED, SURVEY, applyMap, warpRects } from './aerial.ts';
import { gpsFit, readOfficial } from './official.ts';
import { renumber } from './renumber.ts';

export const DATA_PDF = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'data_pdf.js');

/** [x, y, กว้าง, ลึก, ชั้น?, องศา?, สีหลังคา?, ชนิดหลังคา?] หน่วย pt ของแผนผัง */
export type PdfRect = [number, number, number, number, (number | null)?, number?, string?, string?];
/** สีจริงจากรูปอาคาร + ลายผนัง (scene3d/app.ts) */
export interface Look { wall: string; accent: string; glass?: string; facade?: string }
export type PdfBuilding = [number, string, string, number, PdfRect[], (string | null)?, (Look | null)?];

/** แผนผัง 2559 (data_pdf.js) → เลขตามแผนผังใหม่ (renumber.ts) → ฐานอาคาร/สี/ถนน/น้ำ ตามภาพถ่ายทางอากาศ (aerial.ts) + พิกัด GPS ทางการ (official.ts) */
export function loadPlan() {
  const ctx: { B?: PdfBuilding[]; MAP?: Record<string, unknown> } = {};
  vm.runInNewContext(readFileSync(DATA_PDF, 'utf8') + '\n;this.B = B; this.MAP = MAP;', ctx);
  if (!ctx.B || !ctx.MAP) throw new Error(`อ่าน B / MAP จาก ${DATA_PDF} ไม่ได้`);
  const base = renumber(ctx.B, ctx.MAP);
  const NOTE = { ...base.NOTE };
  const B = base.B.filter((b) => !(b[0] in MERGED)).map((b): PdfBuilding => {
    const [n, name, cat, floors, rects, kind] = b, s = SURVEY[n];
    if (!s) return kind === 'houses' ? [n, name, cat, floors, warpRects(rects), kind] : b;
    if (s.note === null) delete NOTE[n]; else if (s.note) NOTE[n] = s.note;
    return [n, name, cat, s.floors ?? floors, s.rects, s.kind === undefined ? kind ?? null : s.kind, s.look ?? null];
  });
  // หมายเหตุ "โดยประมาณ/แบ่งตามหมุด" เดิมไม่จริงแล้ว เมื่อวัดฐานจากภาพ
  for (const n of Object.keys(SURVEY)) if (SURVEY[+n].note === undefined) delete NOTE[+n];
  const official = readOfficial();
  const GEO = gpsFit(B, official);
  return { B, MAP: applyMap(base.MAP, B.flatMap((b) => b[4].map((r) => ({ num: b[0], r })))), NOTE, GEO, MERGED };
}
