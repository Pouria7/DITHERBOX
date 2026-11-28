/**
 * Fallback light-dismiss handler for <dialog closedby="any"> when closedBy is unsupported.
 * Requires both pointerdown and pointerup outside the dialog bounding rect so text-selection
 * drags ending on the backdrop do not dismiss accidentally.
 */
export function attachDialogLightDismiss(dialog: HTMLDialogElement): () => void {
  if ('closedBy' in HTMLDialogElement.prototype) {
    return () => {};
  }

  let pressedOutside = false;

  const isOutside = (e: PointerEvent): boolean => {
    const r = dialog.getBoundingClientRect();
    return (
      e.clientX < r.left ||
      e.clientX > r.right ||
      e.clientY < r.top ||
      e.clientY > r.bottom
    );
  };

  const onDown = (e: PointerEvent) => {
    pressedOutside = isOutside(e);
  };

  const onUp = (e: PointerEvent) => {
    if (pressedOutside && isOutside(e) && dialog.open) {
      dialog.close();
    }
    pressedOutside = false;
  };

  dialog.addEventListener('pointerdown', onDown);
  dialog.addEventListener('pointerup', onUp);

  return () => {
    dialog.removeEventListener('pointerdown', onDown);
    dialog.removeEventListener('pointerup', onUp);
  };
}
