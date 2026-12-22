import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { defineConfig, type Plugin } from 'vite';

/**
 * DRACOLoader ของ three.js อ้างไฟล์ decoder ใน node_modules ด้วย new URL(..., import.meta.url)
 * ทำให้ Vite คัดลอก decoder อีกชุด (~1.3 MB) ลง dist ทั้งที่แอปใช้ชุดใน public/draco/ (ตามข้อตกลงโมเดล)
 * plugin นี้ตัดค่าเริ่มต้นนั้นออก — scene3d/models.ts เรียก setDecoderPath('draco/') เสมอ
 */
const dracoFromPublic = (): Plugin => ({
  name: 'draco-from-public',
  enforce: 'pre',
  transform(code, id) {
    if (!id.replace(/\\/g, '/').endsWith('/examples/jsm/loaders/DRACOLoader.js')) return null;
    return code.replace(/new URL\(\s*'\.\.\/libs\/draco\/[^']+',\s*import\.meta\.url\s*\)\.toString\(\)/g, "''");
  },
});

/**
 * Service worker ให้เปิดเว็บซ้ำได้ตอนเน็ตไม่ดี/ไม่มีเน็ต (ในอาคารสัญญาณอ่อน)
 * สร้าง dist/sw.js หลัง build จากไฟล์จริงใน dist: หน้าเว็บ = เน็ตก่อนแล้วค่อยใช้ของที่เก็บไว้, ไฟล์อื่น = ของที่เก็บไว้ก่อน
 * ชื่อ cache เปลี่ยนตามเนื้อหาไฟล์ทุกครั้งที่ build → ของเก่าถูกลบเอง
 */
const serviceWorker = (): Plugin => {
  let outDir = 'dist';
  return {
    name: 'vru-service-worker',
    apply: 'build',
    configResolved(c) { outDir = c.build.outDir; },
    writeBundle() {
      const files: string[] = [];
      const walk = (d: string) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else files.push(p); } };
      walk(outDir);
      const list = files.map((p) => relative(outDir, p).replace(/\\/g, '/'))
        .filter((f) => f !== 'sw.js' && !f.startsWith('models/_test/') && !f.endsWith('.map'))
        // 3D (~2 MB) และรูป ไม่โหลดล่วงหน้า: เก็บเองตอนผู้ใช้เปิด 3D ครั้งแรก ประหยัดเน็ตมือถือ
        .filter((f) => !/^(assets\/(app|GLTFLoader|DRACOLoader)-|draco\/|models\/|photos\/)/.test(f));
      const h = createHash('sha1');
      for (const f of list.sort()) h.update(f).update(readFileSync(join(outDir, f)));
      // โมเดล/โค้ด 3D ไม่อยู่ในรายการโหลดล่วงหน้า แต่ถ้าเปลี่ยนต้องล้างแคชเก่าด้วย
      for (const f of files.map((p) => relative(outDir, p).replace(/\\/g, '/')).filter((f) => f.startsWith('models/') && !f.startsWith('models/_test/')).sort()) h.update(f).update(readFileSync(join(outDir, f)));
      const tpl = readFileSync(new URL('./scripts/sw-template.js', import.meta.url), 'utf8');
      writeFileSync(join(outDir, 'sw.js'), tpl.replace('__VERSION__', h.digest('hex').slice(0, 10)).replace('__FILES__', JSON.stringify(['./', ...list])));
    },
  };
};

// base './' ให้ใช้ได้ทั้ง GitHub Pages (โฟลเดอร์ย่อย) และเปิดในเครื่อง
export default defineConfig({
  base: './',
  plugins: [dracoFromPublic(), serviceWorker()],
  build: { target: 'es2020' },
});
