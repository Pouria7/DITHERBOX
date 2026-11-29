import { describe, it, expect, vi } from 'vitest';
import { handleAppKeyDown, type ShortcutActions } from '../shortcuts';

function makeKeyEvent(init: {
  code?: string;
  key?: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  shiftKey?: boolean;
  isComposing?: boolean;
  target?: EventTarget | null;
}): KeyboardEvent {
  let defaultPrevented = false;
  return {
    code: init.code ?? '',
    key: init.key ?? '',
    ctrlKey: init.ctrlKey ?? false,
    metaKey: init.metaKey ?? false,
    shiftKey: init.shiftKey ?? false,
    isComposing: init.isComposing ?? false,
    target: init.target ?? null,
    preventDefault: () => {
      defaultPrevented = true;
    },
    get defaultPrevented() {
      return defaultPrevented;
    },
  } as unknown as KeyboardEvent;
}

function createMockActions(): { actions: ShortcutActions; calls: Record<keyof ShortcutActions, number> } {
  const calls: Record<keyof ShortcutActions, number> = {
    undo: 0,
    redo: 0,
    openExportModal: 0,
    setSelectTool: 0,
    setPanTool: 0,
    fitToStage: 0,
    setZoom100: 0,
    zoomIn: 0,
    zoomOut: 0,
    openShortcutsModal: 0,
    deleteSelectedLayer: 0,
    toggleLeftPanel: 0,
    toggleRightPanel: 0,
  };

  const actions: ShortcutActions = {
    undo: vi.fn(() => calls.undo++),
    redo: vi.fn(() => calls.redo++),
    openExportModal: vi.fn(() => calls.openExportModal++),
    setSelectTool: vi.fn(() => calls.setSelectTool++),
    setPanTool: vi.fn(() => calls.setPanTool++),
    fitToStage: vi.fn(() => calls.fitToStage++),
    setZoom100: vi.fn(() => calls.setZoom100++),
    zoomIn: vi.fn(() => calls.zoomIn++),
    zoomOut: vi.fn(() => calls.zoomOut++),
    openShortcutsModal: vi.fn(() => calls.openShortcutsModal++),
    deleteSelectedLayer: vi.fn(() => calls.deleteSelectedLayer++),
    toggleLeftPanel: vi.fn(() => calls.toggleLeftPanel++),
    toggleRightPanel: vi.fn(() => calls.toggleRightPanel++),
  };

  return { actions, calls };
}

describe('Keyboard Shortcuts with layout independence (code & key)', () => {
  it('triggers Undo with Ctrl+Z in English layout and non-Latin (Persian) layout', () => {
    const { actions, calls } = createMockActions();

    // English layout: code='KeyZ', key='z'
    const evEn = makeKeyEvent({ ctrlKey: true, code: 'KeyZ', key: 'z' });
    expect(handleAppKeyDown(evEn, actions)).toBe(true);
    expect(calls.undo).toBe(1);

    // Persian layout: code='KeyZ', key='ظ'
    const evFa = makeKeyEvent({ ctrlKey: true, code: 'KeyZ', key: 'ظ' });
    expect(handleAppKeyDown(evFa, actions)).toBe(true);
    expect(calls.undo).toBe(2);
  });

  it('triggers Redo with Ctrl+Y and Ctrl+Shift+Z across layouts', () => {
    const { actions, calls } = createMockActions();

    // Ctrl+Y in Persian layout: code='KeyY', key='غ'
    const evFaY = makeKeyEvent({ ctrlKey: true, code: 'KeyY', key: 'غ' });
    expect(handleAppKeyDown(evFaY, actions)).toBe(true);
    expect(calls.redo).toBe(1);

    // Ctrl+Shift+Z in Persian layout: code='KeyZ', key='ظ', shiftKey=true
    const evFaShiftZ = makeKeyEvent({ ctrlKey: true, shiftKey: true, code: 'KeyZ', key: 'ظ' });
    expect(handleAppKeyDown(evFaShiftZ, actions)).toBe(true);
    expect(calls.redo).toBe(2);
  });

  it('triggers Export modal with Ctrl+E in non-Latin layouts', () => {
    const { actions, calls } = createMockActions();

    // Persian layout: code='KeyE', key='ث'
    const evFaE = makeKeyEvent({ ctrlKey: true, code: 'KeyE', key: 'ث' });
    expect(handleAppKeyDown(evFaE, actions)).toBe(true);
    expect(calls.openExportModal).toBe(1);
  });

  it('triggers tool switches (V and H) in non-Latin layouts', () => {
    const { actions, calls } = createMockActions();

    // V tool (Select) in Persian layout: code='KeyV', key='ر'
    const evV = makeKeyEvent({ code: 'KeyV', key: 'ر' });
    expect(handleAppKeyDown(evV, actions)).toBe(true);
    expect(calls.setSelectTool).toBe(1);

    // H tool (Pan) in Persian layout: code='KeyH', key='ا'
    const evH = makeKeyEvent({ code: 'KeyH', key: 'ا' });
    expect(handleAppKeyDown(evH, actions)).toBe(true);
    expect(calls.setPanTool).toBe(1);
  });

  it('triggers zoom in/out with Equal/Minus and numpad across layouts', () => {
    const { actions, calls } = createMockActions();

    // Zoom in using physical Equal key on Persian layout
    const evZoomIn = makeKeyEvent({ code: 'Equal', key: '=' });
    expect(handleAppKeyDown(evZoomIn, actions)).toBe(true);
    expect(calls.zoomIn).toBe(1);

    // Zoom in using NumpadAdd
    const evNumpadAdd = makeKeyEvent({ code: 'NumpadAdd', key: '+' });
    expect(handleAppKeyDown(evNumpadAdd, actions)).toBe(true);
    expect(calls.zoomIn).toBe(2);

    // Zoom out using physical Minus key
    const evZoomOut = makeKeyEvent({ code: 'Minus', key: '-' });
    expect(handleAppKeyDown(evZoomOut, actions)).toBe(true);
    expect(calls.zoomOut).toBe(1);

    // Zoom out using NumpadSubtract
    const evNumpadSub = makeKeyEvent({ code: 'NumpadSubtract', key: '-' });
    expect(handleAppKeyDown(evNumpadSub, actions)).toBe(true);
    expect(calls.zoomOut).toBe(2);
  });

  it('triggers view presets (0 fit, 1 100%) with Digit and Numpad codes', () => {
    const { actions, calls } = createMockActions();

    // 0 via Digit0
    expect(handleAppKeyDown(makeKeyEvent({ code: 'Digit0', key: '0' }), actions)).toBe(true);
    expect(calls.fitToStage).toBe(1);

    // 0 via Numpad0
    expect(handleAppKeyDown(makeKeyEvent({ code: 'Numpad0', key: '0' }), actions)).toBe(true);
    expect(calls.fitToStage).toBe(2);

    // 1 via Digit1
    expect(handleAppKeyDown(makeKeyEvent({ code: 'Digit1', key: '1' }), actions)).toBe(true);
    expect(calls.setZoom100).toBe(1);

    // 1 via Numpad1
    expect(handleAppKeyDown(makeKeyEvent({ code: 'Numpad1', key: '1' }), actions)).toBe(true);
    expect(calls.setZoom100).toBe(2);
  });

  it('triggers panel collapses with BracketLeft / BracketRight across layouts', () => {
    const { actions, calls } = createMockActions();

    // Left bracket on Persian layout: code='BracketLeft', key='ج'
    expect(handleAppKeyDown(makeKeyEvent({ code: 'BracketLeft', key: 'ج' }), actions)).toBe(true);
    expect(calls.toggleLeftPanel).toBe(1);

    // Right bracket on Persian layout: code='BracketRight', key='چ'
    expect(handleAppKeyDown(makeKeyEvent({ code: 'BracketRight', key: 'چ' }), actions)).toBe(true);
    expect(calls.toggleRightPanel).toBe(1);
  });

  it('triggers delete layer with Delete and Backspace codes', () => {
    const { actions, calls } = createMockActions();

    expect(handleAppKeyDown(makeKeyEvent({ code: 'Delete', key: 'Delete' }), actions)).toBe(true);
    expect(calls.deleteSelectedLayer).toBe(1);

    expect(handleAppKeyDown(makeKeyEvent({ code: 'Backspace', key: 'Backspace' }), actions)).toBe(true);
    expect(calls.deleteSelectedLayer).toBe(2);
  });

  it('triggers shortcuts sheet with Slash+Shift or Persian question mark', () => {
    const { actions, calls } = createMockActions();

    // Slash + shift in any layout
    expect(
      handleAppKeyDown(makeKeyEvent({ code: 'Slash', shiftKey: true, key: '؟' }), actions)
    ).toBe(true);
    expect(calls.openShortcutsModal).toBe(1);

    // Persian question mark character '؟' directly
    expect(
      handleAppKeyDown(makeKeyEvent({ code: 'Slash', key: '؟' }), actions)
    ).toBe(true);
    expect(calls.openShortcutsModal).toBe(2);
  });

  it('ignores single-key shortcuts when typing in input or during IME composition', () => {
    const { actions, calls } = createMockActions();

    // Target is an input element
    const inputEl = { tagName: 'INPUT' } as unknown as EventTarget;
    const evInInput = makeKeyEvent({ code: 'KeyV', key: 'v', target: inputEl });
    expect(handleAppKeyDown(evInInput, actions)).toBe(false);
    expect(calls.setSelectTool).toBe(0);

    // Target is contenteditable
    const ceEl = { tagName: 'DIV', isContentEditable: true } as unknown as EventTarget;
    const evInCe = makeKeyEvent({ code: 'KeyH', key: 'h', target: ceEl });
    expect(handleAppKeyDown(evInCe, actions)).toBe(false);
    expect(calls.setPanTool).toBe(0);

    // Composing IME
    const evComposing = makeKeyEvent({ code: 'KeyV', key: 'v', isComposing: true });
    expect(handleAppKeyDown(evComposing, actions)).toBe(false);
    expect(calls.setSelectTool).toBe(0);
  });
});
