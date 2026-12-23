/** แผงล่างบนมือถือ (≤ 760px): ย่อ = เห็นแค่หัวข้อกับปุ่มหลัก แผนที่ไม่ถูกบัง · ขยาย = ดูรายละเอียด · คอม/iPad ไม่มีผล */
const mq = matchMedia('(max-width:760px)');
export const isPhone = () => mq.matches;
export interface Sheet { set(full: boolean): void; auto(): void; isFull(): boolean; /** ความสูงตอนย่อ (px) ใช้จัดแผนที่ให้พ้นแผง */ peek(): number }

/** peekH = ความสูงที่ต้องเห็นตอนย่อ · handle = ส่วนที่ลากได้ */
export function makeSheet(el: HTMLElement, handle: HTMLElement, peekH: () => number): Sheet {
  const grab = el.querySelector<HTMLElement>('.grab')!;
  let full = false, manual = false; // manual = ความสูงคุมด้วยสคริปต์ (false = สูงตามเนื้อหา)
  const tall = () => Math.round(innerHeight * 0.84);
  const apply = () => {
    el.classList.toggle('full', full && manual); grab.setAttribute('aria-expanded', String(full && manual));
    el.style.height = mq.matches && manual ? (full ? tall() : peekH()) + 'px' : '';
  };
  const set = (f: boolean) => { full = f; manual = true; if (!f) el.querySelector('.p-body')?.scrollTo(0, 0); apply(); };
  addEventListener('resize', apply);
  // หัวแผงสูงขึ้นหลังฟอนต์โหลด/ข้อความตัดบรรทัด: วัดใหม่ ปุ่มจะได้ไม่โดนตัด
  new ResizeObserver(() => { if (manual && !full && id < 0) apply(); }).observe(handle);

  let y0 = 0, h0 = 0, id = -1, moved = false;
  const down = (e: PointerEvent) => { if (!mq.matches || !manual || id >= 0) return; id = e.pointerId; y0 = e.clientY; h0 = el.offsetHeight; moved = false; };
  const move = (e: PointerEvent) => {
    if (e.pointerId !== id) return;
    const d = y0 - e.clientY;
    if (!moved && Math.abs(d) < 8) return;
    if (!moved) { moved = true; el.style.transition = 'none'; el.classList.add('drag'); }
    el.style.height = Math.max(peekH() - 30, Math.min(tall(), h0 + d)) + 'px';
  };
  const up = (e: PointerEvent) => {
    if (e.pointerId !== id) return;
    id = -1; if (!moved) return;
    setTimeout(() => { moved = false; }, 60); // กลืนเฉพาะคลิกที่มาจากการลากครั้งนี้
    el.style.transition = ''; el.classList.remove('drag');
    const d = y0 - e.clientY; set(Math.abs(d) < 40 ? full : d > 0);
  };
  for (const t of [handle, grab]) t.addEventListener('pointerdown', down);
  addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up);
  // ลากแล้วปล่อยบนปุ่ม ไม่นับเป็นการกด
  el.addEventListener('click', (e) => { if (moved) { e.stopPropagation(); e.preventDefault(); moved = false; } }, true);
  grab.onclick = () => set(!full);
  return { set, auto: () => { manual = false; full = false; apply(); }, isFull: () => full && manual, peek: () => (manual ? peekH() : el.offsetHeight) };
}
