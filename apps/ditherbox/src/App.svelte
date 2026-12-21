<script lang="ts">
  import { onMount } from 'svelte';
  import {
    serializeProject,
    type DitherEngine,
  } from '@anaspect/ditherbox-engine';
  import { project } from './stores/project.svelte';
  import { ui } from './stores/ui.svelte';
  import {
    loadProjectFromBytes,
    materializeProjectDataUrls,
    packProjectBundle,
  } from './utils/projectBundle';
  import CanvasStage from './ui/CanvasStage.svelte';
  import InspectorPanel from './ui/InspectorPanel.svelte';
  import LayersPanel from './ui/LayersPanel.svelte';
  import SamplesTray from './ui/SamplesTray.svelte';
  import StatusBar from './ui/StatusBar.svelte';
  import TopBar from './ui/TopBar.svelte';
  import CustomSizeModal from './ui/modals/CustomSizeModal.svelte';
  import ExportModal from './ui/modals/ExportModal.svelte';
  import GalleryModal from './ui/modals/GalleryModal.svelte';
  import NewProjectModal from './ui/modals/NewProjectModal.svelte';
  import ShortcutsModal from './ui/modals/ShortcutsModal.svelte';
  import AboutModal from './ui/modals/AboutModal.svelte';
  import McpModal from './ui/modals/McpModal.svelte';
  import McpOverlay from './ui/McpOverlay.svelte';
  import { createStudioMcpBridge } from './utils/mcpBridge';
  import { handleAppKeyDown } from './utils/shortcuts';
  import { loadAutosaveProject, saveAutosaveProject } from './utils/storage';

  let engine: DitherEngine | null = $state(null);
  let inspectorRef: { focusTextEditor: () => void } | undefined = $state();
  let autosaveReady = $state(false);
  let autosaveTimer: ReturnType<typeof setTimeout> | null = null;

  onMount(() => {
    const unlistenTheme = ui.initThemeListener();

    // Restore autosave from IndexedDB unless ?fresh=1 is set
    const params = new URLSearchParams(window.location.search);
    if (!params.has('fresh')) {
      void loadAutosaveProject().then((saved) => {
        if (saved) {
          project.loadProject(saved, false);
          ui.fitToStage(saved.width, saved.height);
        }
        autosaveReady = true;
      });
    } else {
      autosaveReady = true;
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (ui.mcpBusy) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      handleAppKeyDown(e, {
        undo: () => project.undo(),
        redo: () => project.redo(),
        openExportModal: () => ui.openExportModal?.(),
        setSelectTool: () => {
          ui.activeTool = 'select';
        },
        setPanTool: () => {
          ui.activeTool = 'pan';
        },
        fitToStage: () => ui.fitToStage(project.data.width, project.data.height),
        setZoom100: () => ui.setZoom100(),
        zoomIn: () => {
          ui.zoom = Math.min(8, Math.round(ui.zoom * 1.2 * 1000) / 1000);
        },
        zoomOut: () => {
          ui.zoom = Math.max(0.06, Math.round((ui.zoom / 1.2) * 1000) / 1000);
        },
        openShortcutsModal: () => ui.openShortcutsModal?.(),
        deleteSelectedLayer: () => {
          if (project.selectedLayerId) {
            project.deleteLayer(project.selectedLayerId);
          }
        },
        toggleLeftPanel: () => {
          ui.leftCollapsed = !ui.leftCollapsed;
        },
        toggleRightPanel: () => {
          ui.rightCollapsed = !ui.rightCollapsed;
        },
      });
    };

    const disposeMcp = createStudioMcpBridge(() => engine);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      unlistenTheme();
      disposeMcp();
      window.removeEventListener('keydown', onKeyDown);
      if (autosaveTimer) clearTimeout(autosaveTimer);
    };
  });

  // Debounced IndexedDB autosave (strictly using $state.snapshot)
  $effect(() => {
    void project.renderVersion;
    if (!autosaveReady) return;
    if (autosaveTimer) clearTimeout(autosaveTimer);
    autosaveTimer = setTimeout(() => {
      const snap = $state.snapshot(project.data);
      void materializeProjectDataUrls(snap)
        .then((materialized) => saveAutosaveProject(materialized))
        .catch(() => saveAutosaveProject(snap));
    }, 700);
  });

  function runShaderTest() {
    if (!engine) return { ok: false, total: 0, errors: ['WebGL2 engine not ready'] };
    return engine.validateAllShaders();
  }

  async function capturePreviewPng(snap: typeof project.data): Promise<Uint8Array | null> {
    if (!engine) return null;
    try {
      const maxDim = 512;
      const scale = Math.min(1, maxDim / Math.max(snap.width, snap.height, 1));
      const w = Math.max(64, Math.round(snap.width * scale));
      const h = Math.max(64, Math.round(snap.height * scale));
      const blob = await engine.toBlob({
        projectOverride: snap,
        time: ui.timeSec,
        size: { width: w, height: h },
        format: 'image/png',
        transparentBackground: snap.transparentBackground,
      });
      return new Uint8Array(await blob.arrayBuffer());
    } catch {
      return null;
    }
  }

  function handleSaveJson(legacyV1 = false): void {
    const snap = $state.snapshot(project.data);
    const slug = project.data.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'ditherbox';

    if (legacyV1) {
      void materializeProjectDataUrls(snap)
        .then((materialized) => {
          const v1 = { ...materialized, version: 1 };
          const json = serializeProject(v1);
          const blob = new Blob([json], { type: 'application/json' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `${slug}.ditherbox.json`;
          document.body.appendChild(a);
          a.click();
          a.remove();
          setTimeout(() => URL.revokeObjectURL(url), 4000);
          ui.announce('Downloaded legacy project JSON (v1)');
        })
        .catch((err) => {
          ui.announce(err instanceof Error ? err.message : 'Failed to save legacy JSON');
        });
      return;
    }

    void (async () => {
      try {
        const previewPng = await capturePreviewPng(snap);
        const packed = await packProjectBundle(snap, { previewPng });
        const copy = new Uint8Array(packed.bytes.byteLength);
        copy.set(packed.bytes);
        const blob = new Blob([copy], { type: 'application/zip' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${slug}.ditherbox`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
        ui.announce(`Saved project bundle (${packed.assetCount} asset${packed.assetCount === 1 ? '' : 's'})`);
      } catch (err) {
        ui.announce(err instanceof Error ? err.message : 'Failed to save project bundle');
      }
    })();
  }

  function handleLoadJsonFile(file: File): void {
    void file
      .arrayBuffer()
      .then((buf) => {
        const loaded = loadProjectFromBytes(new Uint8Array(buf));
        project.loadProject(loaded.project, true);
        ui.fitToStage(loaded.project.width, loaded.project.height);
        ui.announce(`Loaded project ${loaded.project.name} (${loaded.format})`);
      })
      .catch((err) => {
        ui.announce(err instanceof Error ? err.message : 'Failed to parse project file');
      });
  }
</script>

<TopBar onSaveJson={handleSaveJson} onLoadJsonFile={handleLoadJsonFile} />

<main class="studio-workspace">
  <LayersPanel
    collapsed={ui.leftCollapsed}
    onToggleCollapse={() => (ui.leftCollapsed = !ui.leftCollapsed)}
  />

  <div class="center-column">
    <CanvasStage
      onEngineReady={(e) => (engine = e)}
      onFocusTextEditor={() => inspectorRef?.focusTextEditor()}
    />
    <SamplesTray {engine} />
  </div>

  <InspectorPanel
    bind:this={inspectorRef}
    collapsed={ui.rightCollapsed}
    onToggleCollapse={() => (ui.rightCollapsed = !ui.rightCollapsed)}
  />
</main>

<StatusBar onRunShaderTest={runShaderTest} />

<ExportModal {engine} />
<ShortcutsModal />
<CustomSizeModal />
<NewProjectModal />
<GalleryModal {engine} />
<AboutModal />
<McpModal />
<McpOverlay />

<p class="visually-hidden" role="status" aria-live="polite">{ui.liveAnnouncement}</p>

<style>
  .studio-workspace {
    flex: 1 1 auto;
    min-block-size: 0;
    display: flex;
    overflow: hidden;
  }

  .center-column {
    flex: 1 1 auto;
    min-inline-size: 0;
    min-block-size: 0;
    display: flex;
    flex-direction: column;
  }
</style>
