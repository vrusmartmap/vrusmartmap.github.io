/** จุดเสาไฟริมถนน: ทุก ~45 pt บนถนนกว้าง ≥ 9 pt สลับซ้าย–ขวา (ภาพประกอบ ไม่ใช่ตำแหน่งเสาจริง) */
export function lampPoints(roads: [number, [number, number][], number?][], step = 45): [number, number][] {
  const out: [number, number][] = [];
  for (const [w, p, guess] of roads) {
    if (w < 9 || guess) continue;
    let d = step / 2, side = 1;
    for (let i = 1; i < p.length; i++) {
      const [a, b] = [p[i - 1], p[i]], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (!L) continue;
      const ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L;
      for (; d < L; d += step) { const o = (w / 2 + 2.5) * side; side = -side; const q: [number, number] = [a[0] + ux * d - uy * o, a[1] + uy * d + ux * o]; if (!out.some((r) => Math.hypot(r[0] - q[0], r[1] - q[1]) < step * 0.55)) out.push(q); }
      d -= L;
    }
  }
  return out;
}
