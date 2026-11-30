export type ColorSchemePreference = 'light dark' | 'light' | 'dark';
export type StageTool = 'select' | 'pan';

const THEME_STORAGE_KEY = 'ditherbox:color-scheme';

function readInitialScheme(): ColorSchemePreference {
  try {
    const v = localStorage.getItem(THEME_STORAGE_KEY);
    if (v === 'light' || v === 'dark') return v;
  } catch {
    // ignore storage errors
  }
  return 'light dark';
}

function getSystemDark(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

class UiStore {
  zoom = $state(0.55);
  panX = $state(0);
  panY = $state(0);
  stageWidth = $state(800);
  stageHeight = $state(600);
  pointerDocX = $state<number | null>(null);
  pointerDocY = $state<number | null>(null);

  activeTool = $state<StageTool>('select');
  leftCollapsed = $state(false);
  rightCollapsed = $state(false);
  samplesOpen = $state(true);
  inspectorTab = $state<'layer' | 'global'>('layer');

  playing = $state(true);
  timeSec = $state(0);
  renderMs = $state(0);
  fps = $state(0);
  gpuName = $state('WebGL2');
  contextLost = $state(false);

  schemePref = $state<ColorSchemePreference>(readInitialScheme());
  systemDark = $state<boolean>(getSystemDark());
  liveAnnouncement = $state('');

  // Modal references / callbacks
  openExportModal = $state<(() => void) | null>(null);
  openShortcutsModal = $state<(() => void) | null>(null);
  openCustomSizeModal = $state<(() => void) | null>(null);
  openNewProjectModal = $state<(() => void) | null>(null);
  openGalleryModal = $state<(() => void) | null>(null);
  openAboutModal = $state<((tab?: 'overview' | 'donate') => void) | null>(null);
  openMcpModal = $state<(() => void) | null>(null);

  // Local MCP WebSocket bridge state
  mcpStatus = $state<'disconnected' | 'active' | 'standby'>('disconnected');
  mcpBusy = $state(false);
  mcpOperation = $state('');
  mcpTabCount = $state(0);
  claimMcpControl = $state<(() => void) | null>(null);

  get resolvedScheme(): 'light' | 'dark' {
    if (this.schemePref === 'light' || this.schemePref === 'dark') {
      return this.schemePref;
    }
    return this.systemDark ? 'dark' : 'light';
  }

  initThemeListener(): () => void {
    if (typeof window === 'undefined' || !window.matchMedia) return () => {};
    const mql = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e: MediaQueryListEvent) => {
      this.systemDark = e.matches;
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === THEME_STORAGE_KEY) {
        const v = e.newValue;
        this.schemePref = v === 'light' || v === 'dark' ? v : 'light dark';
        this.applyMetaScheme();
      }
    };
    mql.addEventListener('change', onChange);
    window.addEventListener('storage', onStorage);
    this.applyMetaScheme();
    return () => {
      mql.removeEventListener('change', onChange);
      window.removeEventListener('storage', onStorage);
    };
  }

  toggleTheme(): void {
    // Two-state toggle per dark-mode-toggle guidance: toggle opposite of currently rendered scheme;
    // remove stored override if target matches OS default.
    const current = this.resolvedScheme;
    const target: 'light' | 'dark' = current === 'dark' ? 'light' : 'dark';
    const sys: 'light' | 'dark' = this.systemDark ? 'dark' : 'light';
    if (target === sys) {
      this.schemePref = 'light dark';
      try {
        localStorage.removeItem(THEME_STORAGE_KEY);
      } catch {}
    } else {
      this.schemePref = target;
      try {
        localStorage.setItem(THEME_STORAGE_KEY, target);
      } catch {}
    }
    this.applyMetaScheme();
    this.announce(`Switched UI theme to ${target} mode`);
  }

  setSchemePreference(pref: ColorSchemePreference): void {
    this.schemePref = pref;
    try {
      if (pref === 'light dark') {
        localStorage.removeItem(THEME_STORAGE_KEY);
      } else {
        localStorage.setItem(THEME_STORAGE_KEY, pref);
      }
    } catch {}
    this.applyMetaScheme();
  }

  private applyMetaScheme(): void {
    if (typeof document === 'undefined') return;
    const meta = document.querySelector('meta[name="color-scheme"]');
    if (meta) {
      meta.setAttribute('content', this.schemePref);
    }
  }

  fitToStage(docWidth: number, docHeight: number): void {
    const pad = 72;
    const availW = Math.max(120, this.stageWidth - pad);
    const availH = Math.max(120, this.stageHeight - pad);
    const nextZoom = Math.min(availW / Math.max(docWidth, 1), availH / Math.max(docHeight, 1), 1.5);
    this.zoom = Math.max(0.08, Math.round(nextZoom * 1000) / 1000);
    this.panX = 0;
    this.panY = 0;
  }

  setZoom100(): void {
    this.zoom = 1;
    this.panX = 0;
    this.panY = 0;
  }

  announce(msg: string): void {
    this.liveAnnouncement = '';
    setTimeout(() => {
      this.liveAnnouncement = msg;
    }, 30);
  }
}

export const ui = new UiStore();
