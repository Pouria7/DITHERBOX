/**
 * IME-safe single-line Enter handler per modern-web-guidance (ime-safe-enter-submit).
 * Prevents premature confirm during CJK/IME character composition, including Safari's
 * out-of-order compositionend delivery.
 */
export function attachImeSafeEnter(
  el: HTMLInputElement,
  onCommit: () => void,
  onCancel?: () => void
): () => void {
  let lastCompositionEndAt: number | null = null;

  const handleCompEnd = (event: CompositionEvent) => {
    lastCompositionEndAt = event.timeStamp;
  };

  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape' || event.code === 'Escape') {
      event.preventDefault();
      onCancel?.();
      return;
    }
    if (event.key === 'Enter' || event.code === 'Enter' || event.code === 'NumpadEnter') {
      event.preventDefault();
      if (event.isComposing || event.keyCode === 229) {
        return;
      }
      if (
        lastCompositionEndAt !== null &&
        Math.abs(event.timeStamp - lastCompositionEndAt) < 50
      ) {
        return;
      }
      onCommit();
    }
  };

  el.addEventListener('compositionend', handleCompEnd);
  el.addEventListener('keydown', handleKeyDown);

  return () => {
    el.removeEventListener('compositionend', handleCompEnd);
    el.removeEventListener('keydown', handleKeyDown);
  };
}
