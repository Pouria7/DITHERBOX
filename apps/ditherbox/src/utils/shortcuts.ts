export interface ShortcutActions {
  undo: () => void;
  redo: () => void;
  openExportModal: () => void;
  setSelectTool: () => void;
  setPanTool: () => void;
  fitToStage: () => void;
  setZoom100: () => void;
  zoomIn: () => void;
  zoomOut: () => void;
  openShortcutsModal: () => void;
  deleteSelectedLayer: () => void;
  toggleLeftPanel: () => void;
  toggleRightPanel: () => void;
}

export function isEditableElement(target: EventTarget | null): boolean {
  if (!target) return false;
  const el = target as { tagName?: string; isContentEditable?: boolean };
  const tag = el.tagName?.toUpperCase();
  return (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    Boolean(el.isContentEditable)
  );
}

/**
 * Handles global application keyboard shortcuts using physical `e.code`
 * with fallback to `e.key`. This ensures shortcuts continue working reliably
 * across non-Latin keyboard layouts (e.g. Persian, Arabic, Cyrillic) while
 * also preserving standard functionality on alternative Latin layouts (AZERTY, Dvorak).
 */
export function handleAppKeyDown(e: KeyboardEvent, actions: ShortcutActions): boolean {
  const mod = e.ctrlKey || e.metaKey;
  const code = e.code;
  const key = e.key;
  const keyLower = key ? key.toLowerCase() : '';

  // 1. Modifier-based shortcuts (Undo, Redo, Export)
  // Undo: Ctrl/Cmd + Z (without Shift)
  if (mod && !e.shiftKey && (code === 'KeyZ' || keyLower === 'z')) {
    e.preventDefault();
    actions.undo();
    return true;
  }

  // Redo: Ctrl/Cmd + Y or Ctrl/Cmd + Shift + Z
  const isZ = code === 'KeyZ' || keyLower === 'z';
  const isY = code === 'KeyY' || keyLower === 'y';
  if (mod && (isY || (e.shiftKey && isZ))) {
    e.preventDefault();
    actions.redo();
    return true;
  }

  // Export: Ctrl/Cmd + E
  if (mod && (code === 'KeyE' || keyLower === 'e')) {
    e.preventDefault();
    actions.openExportModal();
    return true;
  }

  // If focused on an editable field or composing IME, ignore single-key shortcuts
  if (isEditableElement(e.target) || e.isComposing) {
    return false;
  }

  // 2. Single-key studio tool & viewport shortcuts
  // V: Select tool
  if (code === 'KeyV' || keyLower === 'v') {
    actions.setSelectTool();
    return true;
  }

  // H: Pan tool
  if (code === 'KeyH' || keyLower === 'h') {
    actions.setPanTool();
    return true;
  }

  // 0: Fit to stage
  if (code === 'Digit0' || code === 'Numpad0' || key === '0') {
    actions.fitToStage();
    return true;
  }

  // 1: 100% pixel zoom
  if (code === 'Digit1' || code === 'Numpad1' || key === '1') {
    actions.setZoom100();
    return true;
  }

  // = / + : Zoom in
  if (code === 'Equal' || code === 'NumpadAdd' || key === '=' || key === '+') {
    actions.zoomIn();
    return true;
  }

  // - : Zoom out
  if (code === 'Minus' || code === 'NumpadSubtract' || key === '-') {
    actions.zoomOut();
    return true;
  }

  // ? : Toggle shortcuts modal (Slash key with shift, '?', or Persian question mark '؟')
  if (
    (code === 'Slash' && (e.shiftKey || key === '?' || key === '؟')) ||
    key === '?' ||
    key === '؟'
  ) {
    e.preventDefault();
    actions.openShortcutsModal();
    return true;
  }

  // Delete / Backspace: Delete selected layer
  if (code === 'Delete' || code === 'Backspace' || key === 'Delete' || key === 'Backspace') {
    actions.deleteSelectedLayer();
    return true;
  }

  // [ : Toggle left panel (Layers)
  if (code === 'BracketLeft' || key === '[') {
    actions.toggleLeftPanel();
    return true;
  }

  // ] : Toggle right panel (Inspector)
  if (code === 'BracketRight' || key === ']') {
    actions.toggleRightPanel();
    return true;
  }

  return false;
}
