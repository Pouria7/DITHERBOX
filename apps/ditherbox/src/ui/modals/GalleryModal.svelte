<script lang="ts">
  import { onMount } from 'svelte';
  import { nextId, type DitherEngine, type ProjectData } from '@anaspect/ditherbox-engine';
  import {
    BUILTIN_SAMPLES,
    GALLERY_CATEGORIES,
    type GalleryCategory,
    type SampleDefinition,
    type UserGalleryCategory,
  } from '../../samples';
  import { clonePlain, project } from '../../stores/project.svelte';
  import { ui } from '../../stores/ui.svelte';
  import { attachDialogLightDismiss } from '../../utils/dialogPolyfill';
  import {
    deleteGalleryItem,
    listGalleryItems,
    saveGalleryItem,
    type SavedGalleryItem,
  } from '../../utils/storage';

  interface Props {
    engine: DitherEngine | null;
  }

  let { engine }: Props = $props();

  type GalleryCard =
    | {
        source: 'user';
        id: string;
        name: string;
        subtitle: string;
        category: UserGalleryCategory;
        item: SavedGalleryItem;
      }
    | {
        source: 'builtin';
        id: string;
        name: string;
        subtitle: string;
        category: UserGalleryCategory;
        sample: SampleDefinition;
      };

  const USER_CATEGORY_OPTIONS = GALLERY_CATEGORIES.filter(
    (c): c is { id: UserGalleryCategory; label: string } =>
      c.id !== 'all' && c.id !== 'my-gallery'
  );

  let dialogEl: HTMLDialogElement | undefined = $state();
  let gridScrollEl: HTMLDivElement | undefined = $state();
  let modalOpen = $state(false);

  let selectedCategory = $state<GalleryCategory>('all');
  let searchQuery = $state('');
  let userItems = $state<SavedGalleryItem[]>([]);
  let thumbnails = $state<Record<string, string>>({});
  let loadingUserItems = $state(false);

  // Save / Edit inline drawer state
  let editorOpen = $state(false);
  let editorMode = $state<'save-current' | 'edit-user'>('save-current');
  let editingItemId = $state<string | null>(null);
  let draftName = $state('');
  let draftSubtitle = $state('');
  let draftCategory = $state<UserGalleryCategory>('poster');
  let savingBusy = $state(false);

  // Lazy-loading IntersectionObserver queue
  let observer: IntersectionObserver | null = null;
  const observedNodes = new Map<HTMLElement, string>();
  const pendingQueue: string[] = [];
  let drainingQueue = false;

  let allCards = $derived.by((): GalleryCard[] => {
    const userCards: GalleryCard[] = userItems.map((item) => ({
      source: 'user',
      id: item.id,
      name: item.name,
      subtitle: item.subtitle,
      category: item.category,
      item,
    }));
    const builtinCards: GalleryCard[] = BUILTIN_SAMPLES.map((sample) => ({
      source: 'builtin',
      id: sample.id,
      name: sample.name,
      subtitle: sample.subtitle,
      category: sample.category,
      sample,
    }));
    return [...userCards, ...builtinCards];
  });

  let filteredCards = $derived.by((): GalleryCard[] => {
    const q = searchQuery.trim().toLowerCase();
    return allCards.filter((card) => {
      if (selectedCategory === 'my-gallery' && card.source !== 'user') return false;
      if (
        selectedCategory !== 'all' &&
        selectedCategory !== 'my-gallery' &&
        card.category !== selectedCategory
      ) {
        return false;
      }
      if (!q) return true;
      return (
        card.name.toLowerCase().includes(q) ||
        card.subtitle.toLowerCase().includes(q) ||
        card.category.toLowerCase().includes(q)
      );
    });
  });

  function renderProjectThumbnail(proj: ProjectData): string | undefined {
    if (!engine) return undefined;
    const aspect = proj.width / Math.max(proj.height, 1);
    const h = 210;
    const w = Math.max(100, Math.round(h * aspect));
    const surface = engine.renderToSurface({
      projectOverride: proj,
      time: 0.35,
      size: { width: w, height: h },
      transparentBackground: false,
    });
    return (surface as HTMLCanvasElement).toDataURL('image/png');
  }

  function enqueueThumb(id: string): void {
    if (!modalOpen || thumbnails[id] || pendingQueue.includes(id)) return;
    pendingQueue.push(id);
    void drainThumbQueue();
  }

  async function drainThumbQueue(): Promise<void> {
    if (drainingQueue || !engine) return;
    drainingQueue = true;
    try {
      await document.fonts?.ready;
      while (modalOpen && pendingQueue.length > 0) {
        const nextIdVal = pendingQueue.shift();
        if (!nextIdVal || thumbnails[nextIdVal]) continue;
        const card = allCards.find((c) => c.id === nextIdVal);
        if (!card) continue;
        const proj = card.source === 'user' ? card.item.project : card.sample.create();
        const url = renderProjectThumbnail(proj);
        if (url) {
          thumbnails = { ...thumbnails, [nextIdVal]: url };
        }
        await new Promise((r) => setTimeout(r, 12));
      }
    } finally {
      drainingQueue = false;
    }
  }

  $effect(() => {
    if (!modalOpen || !gridScrollEl) return;
    observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const id = observedNodes.get(entry.target as HTMLElement);
          if (id) enqueueThumb(id);
        }
      },
      { root: gridScrollEl, rootMargin: '120px' }
    );
    for (const node of observedNodes.keys()) {
      observer.observe(node);
    }
    return () => {
      observer?.disconnect();
      observer = null;
      pendingQueue.length = 0;
    };
  });

  function observeCard(node: HTMLElement, id: string) {
    observedNodes.set(node, id);
    observer?.observe(node);
    return {
      update(nextCardId: string) {
        observedNodes.set(node, nextCardId);
      },
      destroy() {
        observedNodes.delete(node);
        observer?.unobserve(node);
      },
    };
  }

  async function refreshUserGallery(): Promise<void> {
    loadingUserItems = true;
    try {
      const items = await listGalleryItems();
      userItems = items;
      const preloaded: Record<string, string> = {};
      for (const item of items) {
        if (item.thumbnailDataUrl) {
          preloaded[item.id] = item.thumbnailDataUrl;
        }
      }
      if (Object.keys(preloaded).length > 0) {
        thumbnails = { ...preloaded, ...thumbnails };
      }
    } finally {
      loadingUserItems = false;
    }
  }

  export function open(): void {
    editorOpen = false;
    modalOpen = true;
    dialogEl?.showModal();
    void refreshUserGallery();
  }

  onMount(() => {
    ui.openGalleryModal = open;
    if (!dialogEl) return;
    const onClose = () => {
      modalOpen = false;
    };
    dialogEl.addEventListener('close', onClose);
    const detachLight = attachDialogLightDismiss(dialogEl);
    return () => {
      dialogEl?.removeEventListener('close', onClose);
      detachLight();
    };
  });

  function openSaveCurrentEditor(): void {
    editorMode = 'save-current';
    editingItemId = null;
    draftName = project.data.name || 'Untitled Artwork';
    draftSubtitle = `${project.data.width}×${project.data.height} · ${project.data.layers.length} layers`;
    draftCategory = 'poster';
    editorOpen = true;
  }

  function openEditUserEditor(item: SavedGalleryItem): void {
    editorMode = 'edit-user';
    editingItemId = item.id;
    draftName = item.name;
    draftSubtitle = item.subtitle;
    draftCategory = item.category;
    editorOpen = true;
  }

  async function commitEditor(e: Event): Promise<void> {
    e.preventDefault();
    const cleanName = draftName.trim() || 'Untitled Artwork';
    const cleanSub = draftSubtitle.trim() || 'Custom Preset';
    savingBusy = true;
    try {
      if (editorMode === 'save-current') {
        const snap = clonePlain(project.data);
        snap.name = cleanName;
        const thumb = renderProjectThumbnail(snap);
        const item: SavedGalleryItem = {
          id: nextId('gal'),
          name: cleanName,
          subtitle: cleanSub,
          category: draftCategory,
          thumbnailDataUrl: thumb,
          updatedAt: Date.now(),
          project: snap,
        };
        await saveGalleryItem(item);
        if (thumb) thumbnails = { ...thumbnails, [item.id]: thumb };
        ui.announce(`Saved "${cleanName}" to My Gallery`);
      } else if (editingItemId) {
        const existing = userItems.find((u) => u.id === editingItemId);
        if (existing) {
          const updatedProject = clonePlain(existing.project);
          updatedProject.name = cleanName;
          const updated: SavedGalleryItem = {
            ...existing,
            name: cleanName,
            subtitle: cleanSub,
            category: draftCategory,
            updatedAt: Date.now(),
            project: updatedProject,
          };
          await saveGalleryItem(updated);
          ui.announce(`Updated "${cleanName}"`);
        }
      }
      editorOpen = false;
      await refreshUserGallery();
    } finally {
      savingBusy = false;
    }
  }

  async function updateUserProjectFromCanvas(item: SavedGalleryItem): Promise<void> {
    const snap = clonePlain(project.data);
    snap.name = item.name;
    const thumb = renderProjectThumbnail(snap);
    const updated: SavedGalleryItem = {
      ...item,
      subtitle: `${snap.width}×${snap.height} · ${snap.layers.length} layers`,
      thumbnailDataUrl: thumb ?? item.thumbnailDataUrl,
      updatedAt: Date.now(),
      project: snap,
    };
    await saveGalleryItem(updated);
    if (thumb) thumbnails = { ...thumbnails, [item.id]: thumb };
    await refreshUserGallery();
    ui.announce(`Updated "${item.name}" with current canvas`);
  }

  async function removeUserItem(item: SavedGalleryItem): Promise<void> {
    await deleteGalleryItem(item.id);
    await refreshUserGallery();
    ui.announce(`Deleted "${item.name}" from My Gallery`);
  }

  async function saveBuiltinCopy(sample: SampleDefinition): Promise<void> {
    const snap = sample.create();
    const copyName = `${sample.name} (Copy)`;
    snap.name = copyName;
    const thumb = thumbnails[sample.id] ?? renderProjectThumbnail(snap);
    const item: SavedGalleryItem = {
      id: nextId('gal'),
      name: copyName,
      subtitle: sample.subtitle,
      category: sample.category,
      thumbnailDataUrl: thumb,
      updatedAt: Date.now(),
      project: snap,
    };
    await saveGalleryItem(item);
    if (thumb) thumbnails = { ...thumbnails, [item.id]: thumb };
    await refreshUserGallery();
    ui.announce(`Saved copy of "${sample.name}" to My Gallery`);
  }

  function loadCard(card: GalleryCard): void {
    const next =
      card.source === 'user' ? structuredClone($state.snapshot(card.item.project)) : card.sample.create();
    project.loadProject(next, true);
    ui.fitToStage(next.width, next.height);
    ui.inspectorTab = 'layer';
    dialogEl?.close();
    ui.announce(`Loaded "${card.name}"`);
  }

  function categoryLabel(id: UserGalleryCategory): string {
    return GALLERY_CATEGORIES.find((c) => c.id === id)?.label ?? id.toUpperCase();
  }
</script>

<dialog
  bind:this={dialogEl}
  class="brutal-dialog gallery-dialog"
  {...({ closedby: 'any' } as Record<string, string>)}
  aria-labelledby="gallery-title"
>
  <header class="dlg-head">
    <div class="head-left">
      <h2 id="gallery-title" class="dlg-title">GALLERY</h2>
      <span class="head-count">{allCards.length} ITEMS</span>
    </div>
    <div class="head-actions">
      <button
        type="button"
        class="studio-btn is-cta"
        onclick={() => (editorOpen && editorMode === 'save-current' ? (editorOpen = false) : openSaveCurrentEditor())}
      >
        + SAVE CURRENT
      </button>
      <button type="button" class="studio-btn" onclick={() => dialogEl?.close()}>CLOSE ×</button>
    </div>
  </header>

  {#if editorOpen}
    <form class="editor-drawer" onsubmit={commitEditor}>
      <div class="drawer-title">
        {editorMode === 'save-current' ? 'SAVE CURRENT CANVAS TO MY GALLERY' : 'EDIT GALLERY ITEM'}
      </div>
      <div class="drawer-fields">
        <label class="drawer-field">
          <span>NAME</span>
          <input type="text" class="studio-input" bind:value={draftName} required />
        </label>
        <label class="drawer-field">
          <span>SUBTITLE / NOTES</span>
          <input type="text" class="studio-input" bind:value={draftSubtitle} />
        </label>
        <label class="drawer-field cat-field">
          <span>CATEGORY</span>
          <select class="studio-select" bind:value={draftCategory}>
            {#each USER_CATEGORY_OPTIONS as cat (cat.id)}
              <option value={cat.id}>{cat.label}</option>
            {/each}
          </select>
        </label>
      </div>
      <div class="drawer-actions">
        <button type="button" class="studio-btn" onclick={() => (editorOpen = false)}>CANCEL</button>
        <button type="submit" class="studio-btn is-cta" disabled={savingBusy}>
          {savingBusy ? 'SAVING...' : editorMode === 'save-current' ? 'SAVE ITEM' : 'APPLY CHANGES'}
        </button>
      </div>
    </form>
  {/if}

  <div class="filter-bar">
    <div class="cat-tabs" role="tablist" aria-label="Gallery Categories">
      {#each GALLERY_CATEGORIES as cat (cat.id)}
        {@const count =
          cat.id === 'all'
            ? allCards.length
            : cat.id === 'my-gallery'
              ? userItems.length
              : allCards.filter((c) => c.category === cat.id).length}
        <button
          type="button"
          role="tab"
          class="cat-tab"
          aria-selected={selectedCategory === cat.id}
          onclick={() => (selectedCategory = cat.id)}
        >
          {cat.label} ({count})
        </button>
      {/each}
    </div>
    <input
      type="search"
      class="studio-input search-input"
      placeholder="Search presets..."
      bind:value={searchQuery}
      aria-label="Search gallery items"
    />
  </div>

  <div bind:this={gridScrollEl} class="gallery-body panel-scroll">
    {#if loadingUserItems && userItems.length === 0 && selectedCategory === 'my-gallery'}
      <p class="empty-note">Loading saved projects from browser storage...</p>
    {:else if filteredCards.length === 0}
      <div class="empty-note">
        {#if selectedCategory === 'my-gallery'}
          <p>No saved artworks in My Gallery yet.</p>
          <button type="button" class="studio-btn is-cta" onclick={openSaveCurrentEditor}>
            + SAVE CURRENT CANVAS
          </button>
        {:else}
          <p>No gallery items match the current filter.</p>
        {/if}
      </div>
    {:else}
      <div class="gal-grid">
        {#each filteredCards as card (card.id)}
          <article
            class="gal-card"
            class:is-current={project.data.name === card.name}
            use:observeCard={card.id}
          >
            <button type="button" class="gal-preview-btn" onclick={() => loadCard(card)}>
              <div class="gal-thumb">
                {#if thumbnails[card.id]}
                  <img src={thumbnails[card.id]} alt="{card.name} preview" loading="lazy" />
                {:else}
                  <span class="thumb-placeholder">RENDERING...</span>
                {/if}
                <span class="cat-pill" class:is-user={card.source === 'user'}>
                  {card.source === 'user' ? 'USER' : categoryLabel(card.category)}
                </span>
              </div>
              <div class="gal-info">
                <span class="gal-name">{card.name}</span>
                <span class="gal-sub">{card.subtitle}</span>
              </div>
            </button>

            <div class="gal-card-actions">
              {#if card.source === 'user'}
                <button
                  type="button"
                  class="mini-action"
                  title="Overwrite with current canvas"
                  onclick={() => void updateUserProjectFromCanvas(card.item)}
                >
                  UPDATE
                </button>
                <button
                  type="button"
                  class="mini-action"
                  title="Edit name, subtitle, or category"
                  onclick={() => openEditUserEditor(card.item)}
                >
                  EDIT
                </button>
                <button
                  type="button"
                  class="mini-action danger"
                  title="Delete from My Gallery"
                  onclick={() => void removeUserItem(card.item)}
                >
                  DEL
                </button>
              {:else}
                <button
                  type="button"
                  class="mini-action"
                  title="Save editable copy to My Gallery"
                  onclick={() => void saveBuiltinCopy(card.sample)}
                >
                  SAVE COPY
                </button>
              {/if}
            </div>
          </article>
        {/each}
      </div>
    {/if}
  </div>
</dialog>

<style>
  .gallery-dialog {
    inline-size: min(94vw, 940px);
    block-size: min(88vh, 720px);
  }

  .gallery-dialog[open] {
    display: flex;
    flex-direction: column;
  }

  .dlg-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 10px 14px;
    border-block-end: var(--border);
    background: var(--bg-elevated);
    gap: 8px;
  }

  .head-left {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .dlg-title {
    font-family: var(--font-display);
    font-size: 20px;
    letter-spacing: 0.06em;
  }

  .head-count {
    font-size: 10px;
    font-weight: 700;
    padding: 2px 6px;
    border: 1.5px solid var(--ink);
    background: var(--bg-recessed);
  }

  .head-actions {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .editor-drawer {
    padding: 10px 14px;
    border-block-end: var(--border);
    background: var(--bg-recessed);
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .drawer-title {
    font-size: 10px;
    font-weight: 700;
    letter-spacing: 0.06em;
  }

  .drawer-fields {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  .drawer-field {
    flex: 1 1 180px;
    display: flex;
    flex-direction: column;
    gap: 3px;
    font-size: 9px;
    font-weight: 700;
  }

  .cat-field {
    flex: 0 1 170px;
  }

  .drawer-actions {
    display: flex;
    justify-content: flex-end;
    gap: 6px;
  }

  .filter-bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 8px 14px;
    border-block-end: var(--border);
    background: var(--bg-paper);
  }

  .cat-tabs {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
  }

  .cat-tab {
    border: 1.5px solid var(--ink);
    background: var(--bg-elevated);
    padding: 3px 8px;
    font-size: 10px;
    font-weight: 700;
    cursor: pointer;

    &[aria-selected="true"] {
      background: var(--accent-pink);
      color: var(--accent-ink);
      box-shadow: 2px 2px 0 var(--ink);
    }
  }

  .search-input {
    inline-size: min(100%, 210px);
    font-size: 11px;
  }

  .gallery-body {
    flex: 1 1 auto;
    min-block-size: 0;
    padding: 14px;
    background: var(--bg-paper);
  }

  .empty-note {
    border: 1.5px dashed var(--ink);
    padding: 28px 16px;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 10px;
    font-size: 12px;
    color: var(--ink-muted);
    text-align: center;
  }

  .gal-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(195px, 1fr));
    gap: 12px;
  }

  .gal-card {
    border: var(--border);
    background: var(--bg-elevated);
    box-shadow: var(--shadow-sm);
    display: flex;
    flex-direction: column;

    &.is-current {
      box-shadow: 4px 4px 0 var(--ink);
      outline: 2px solid var(--accent-pink);
    }
  }

  .gal-preview-btn {
    flex: 1 1 auto;
    border: 0;
    background: transparent;
    padding: 0;
    display: flex;
    flex-direction: column;
    text-align: start;
    cursor: pointer;

    &:hover .gal-info {
      background: var(--accent-pink);
      color: var(--accent-ink);
    }
  }

  .gal-thumb {
    position: relative;
    inline-size: 100%;
    aspect-ratio: 4 / 5;
    background: #1a1a1a;
    border-block-end: 1.5px solid var(--ink);
    display: grid;
    place-items: center;
    overflow: hidden;
  }

  .gal-thumb img {
    inline-size: 100%;
    block-size: 100%;
    object-fit: cover;
  }

  .thumb-placeholder {
    font-size: 9px;
    font-weight: 700;
    letter-spacing: 0.06em;
    color: #ece6d8;
  }

  .cat-pill {
    position: absolute;
    inset-block-start: 6px;
    inset-inline-start: 6px;
    font-size: 8px;
    font-weight: 700;
    padding: 2px 5px;
    border: 1px solid var(--ink);
    background: var(--bg-paper);
    color: var(--ink);

    &.is-user {
      background: var(--accent-orange);
      color: var(--accent-ink);
    }
  }

  .gal-info {
    padding: 8px;
    display: flex;
    flex-direction: column;
    gap: 2px;
    inline-size: 100%;
  }

  .gal-name {
    font-family: var(--font-display);
    font-size: 14px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.03em;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .gal-sub {
    font-size: 9px;
    opacity: 0.8;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .gal-card-actions {
    display: flex;
    border-block-start: 1px solid var(--ink);
    background: var(--bg-recessed);
  }

  .mini-action {
    flex: 1 1 0;
    border: 0;
    border-inline-end: 1px solid var(--ink);
    background: transparent;
    padding: 5px 4px;
    font-size: 9px;
    font-weight: 700;
    cursor: pointer;

    &:last-child {
      border-inline-end: 0;
    }

    &:hover {
      background: var(--accent-pink);
      color: var(--accent-ink);
    }

    &.danger:hover {
      background: var(--accent-orange);
      color: var(--accent-ink);
    }
  }
</style>
