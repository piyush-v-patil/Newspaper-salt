import { useEffect } from 'react';

const IDLE_MS = 60_000;
/** How close the pointer has to come to a menu to wake it. */
const NEAR_PX = 48;

/**
 * OLED care: in dark mode, the side menus fade to half brightness after a
 * minute without the pointer near them, so their bright text is not lit
 * in the same place for hours. They come back as soon as the pointer
 * approaches or the keyboard moves into them (see [data-dim-zone] in tokens.css).
 */
export function useIdleDim(enabled: boolean): void {
  useEffect(() => {
    const root = document.documentElement;
    if (!enabled) {
      delete root.dataset.menusIdle;
      return;
    }
    let last = Date.now();
    const wake = () => {
      last = Date.now();
      delete root.dataset.menusIdle;
    };
    const near = (x: number, y: number) =>
      [...document.querySelectorAll('[data-dim-zone]')].some((zone) => {
        const r = zone.getBoundingClientRect();
        return r.width > 0 && x >= r.left - NEAR_PX && x <= r.right + NEAR_PX && y >= r.top && y <= r.bottom;
      });
    const onMove = (e: PointerEvent) => near(e.clientX, e.clientY) && wake();
    const onFocus = (e: FocusEvent) => (e.target as Element | null)?.closest?.('[data-dim-zone]') && wake();
    const tick = () => {
      if (root.dataset.theme === 'dark' && Date.now() - last >= IDLE_MS) root.dataset.menusIdle = 'true';
      else if (root.dataset.theme !== 'dark') delete root.dataset.menusIdle;
    };
    document.addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('focusin', onFocus);
    const timer = setInterval(tick, 5_000);
    return () => {
      document.removeEventListener('pointermove', onMove);
      document.removeEventListener('focusin', onFocus);
      clearInterval(timer);
      delete root.dataset.menusIdle;
    };
  }, [enabled]);
}
