/**
 * Progressive-enhancement roving-tabindex fallback for native focusgroup="toolbar wrap"
 * when 'focusGroup' is not natively supported on HTMLElement.prototype.
 */
export function attachToolbarFocusFallback(bar: HTMLElement): () => void {
  if ('focusGroup' in HTMLElement.prototype) {
    return () => {};
  }

  const getItems = (): HTMLElement[] =>
    Array.from(
      bar.querySelectorAll<HTMLElement>(
        'button:not([disabled]), a[href], select:not([disabled]), input:not([disabled])'
      )
    );

  const syncTabStops = (active?: HTMLElement) => {
    const items = getItems();
    const target = active && items.includes(active) ? active : items[0];
    items.forEach((el) => {
      el.tabIndex = el === target ? 0 : -1;
    });
  };

  syncTabStops();

  const onFocusIn = (e: FocusEvent) => {
    const target = e.target as HTMLElement | null;
    if (!target) return;
    const items = getItems();
    if (items.includes(target)) {
      syncTabStops(target);
    }
  };

  const onKeyDown = (e: KeyboardEvent) => {
    const items = getItems();
    if (items.length === 0) return;
    const activeEl = document.activeElement as HTMLElement | null;
    const idx = activeEl ? items.indexOf(activeEl) : -1;
    if (idx === -1) return;

    const vertical = bar.getAttribute('aria-orientation') === 'vertical';
    const rtl = getComputedStyle(bar).direction === 'rtl';

    let step = 0;
    if (vertical) {
      if (e.key === 'ArrowDown' || e.code === 'ArrowDown') step = 1;
      else if (e.key === 'ArrowUp' || e.code === 'ArrowUp') step = -1;
    } else {
      if (e.key === 'ArrowRight' || e.code === 'ArrowRight') step = rtl ? -1 : 1;
      else if (e.key === 'ArrowLeft' || e.code === 'ArrowLeft') step = rtl ? 1 : -1;
    }

    let nextIdx = -1;
    if (step !== 0) {
      nextIdx = (idx + step + items.length) % items.length;
    } else if (e.key === 'Home' || e.code === 'Home') {
      nextIdx = 0;
    } else if (e.key === 'End' || e.code === 'End') {
      nextIdx = items.length - 1;
    }

    if (nextIdx !== -1) {
      e.preventDefault();
      const target = items[nextIdx];
      if (target) {
        syncTabStops(target);
        target.focus();
      }
    }
  };

  bar.addEventListener('focusin', onFocusIn);
  bar.addEventListener('keydown', onKeyDown);

  return () => {
    bar.removeEventListener('focusin', onFocusIn);
    bar.removeEventListener('keydown', onKeyDown);
  };
}
