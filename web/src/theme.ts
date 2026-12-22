/** ธีมกลางวัน/กลางคืนทั้งเว็บ: data-theme="night" บน <html> (index.html ใส่ให้ก่อนวาดหน้า จะได้ไม่กระพริบขาว) */
const KEY = 'vru-theme', BAR = { day: '#dff2e5', night: '#101b16' };
export const isNight = () => document.documentElement.dataset.theme === 'night';
export function setTheme(night: boolean) {
  if (night) document.documentElement.dataset.theme = 'night'; else delete document.documentElement.dataset.theme;
  try { localStorage.setItem(KEY, night ? 'night' : 'day'); } catch { /* โหมดส่วนตัว: ใช้ได้แต่ไม่จำ */ }
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', night ? BAR.night : BAR.day);
  dispatchEvent(new Event('vru:theme'));
}
