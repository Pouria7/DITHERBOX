import type { ProjectData } from '@anaspect/ditherbox-engine';
import type { UserGalleryCategory } from '../samples';

const DB_NAME = 'ditherbox-db';
const DB_VERSION = 2;
const STORE_NAME = 'projects';
const GALLERY_STORE = 'gallery';
const AUTOSAVE_KEY = 'autosave-v1';

export interface SavedGalleryItem {
  id: string;
  name: string;
  subtitle: string;
  category: UserGalleryCategory;
  thumbnailDataUrl?: string;
  updatedAt: number;
  project: ProjectData;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
      if (!db.objectStoreNames.contains(GALLERY_STORE)) {
        db.createObjectStore(GALLERY_STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB'));
  });
}

export async function saveAutosaveProject(snapshot: ProjectData): Promise<void> {
  const db = await openDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(snapshot, AUTOSAVE_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Autosave failed'));
    });
  } finally {
    db.close();
  }
}

export async function loadAutosaveProject(): Promise<ProjectData | null> {
  try {
    const db = await openDb();
    try {
      return await new Promise<ProjectData | null>((resolve) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const req = tx.objectStore(STORE_NAME).get(AUTOSAVE_KEY);
        req.onsuccess = () => resolve((req.result as ProjectData | undefined) ?? null);
        req.onerror = () => resolve(null);
      });
    } finally {
      db.close();
    }
  } catch {
    return null;
  }
}

export async function listGalleryItems(): Promise<SavedGalleryItem[]> {
  try {
    const db = await openDb();
    try {
      return await new Promise<SavedGalleryItem[]>((resolve) => {
        const tx = db.transaction(GALLERY_STORE, 'readonly');
        const req = tx.objectStore(GALLERY_STORE).getAll();
        req.onsuccess = () => {
          const items = Array.isArray(req.result) ? (req.result as SavedGalleryItem[]) : [];
          items.sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0));
          resolve(items);
        };
        req.onerror = () => resolve([]);
      });
    } finally {
      db.close();
    }
  } catch {
    return [];
  }
}

export async function saveGalleryItem(item: SavedGalleryItem): Promise<void> {
  const db = await openDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(GALLERY_STORE, 'readwrite');
      tx.objectStore(GALLERY_STORE).put(item);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Failed to save gallery item'));
    });
  } finally {
    db.close();
  }
}

export async function deleteGalleryItem(id: string): Promise<void> {
  const db = await openDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(GALLERY_STORE, 'readwrite');
      tx.objectStore(GALLERY_STORE).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Failed to delete gallery item'));
    });
  } finally {
    db.close();
  }
}
