import {
  inferCategoryFromPath,
  normalizeRelativeAssetPath,
  type SpriteSheetAssetMetadata,
  type StoredAssetRecord,
} from './types';

const DB_NAME = 'sprite_suite_asset_store_v1';
const STORE_NAME = 'assets';
const INDEX_KEY = 'sprite_suite_asset_index_v1';

interface StoredDbPayload {
  record: StoredAssetRecord;
  blob: Blob;
}

export type StorageChangeListener = () => void;

export class AssetStorage {
  private index = new Map<string, StoredAssetRecord>();
  private memoryBlobs = new Map<string, Blob>();
  private listeners = new Set<StorageChangeListener>();
  private dbPromise: Promise<IDBDatabase | null> | null = null;
  private initialized = false;
  private initPromise: Promise<void> | null = null;

  constructor() {
    this.loadIndexSync();
  }

  subscribe(listener: StorageChangeListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emitChange(): void {
    for (const listener of this.listeners) {
      try {
        listener();
      } catch {
        // Ignore subscriber error
      }
    }
  }

  private loadIndexSync(): void {
    if (typeof window === 'undefined' || !window.localStorage) return;
    try {
      const raw = window.localStorage.getItem(INDEX_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as StoredAssetRecord[];
      if (Array.isArray(parsed)) {
        this.index.clear();
        for (const item of parsed) {
          if (item?.relativePath) {
            const rel = normalizeRelativeAssetPath(item.relativePath);
            this.index.set(rel, { ...item, id: rel, relativePath: rel });
          }
        }
      }
    } catch {
      // Ignore corrupt index
    }
  }

  private persistIndexSync(): void {
    if (typeof window === 'undefined' || !window.localStorage) return;
    try {
      const list = Array.from(this.index.values());
      window.localStorage.setItem(INDEX_KEY, JSON.stringify(list));
    } catch {
      // Ignore storage quota errors
    }
  }

  private openDb(): Promise<IDBDatabase | null> {
    if (typeof indexedDB === 'undefined') {
      return Promise.resolve(null);
    }
    if (this.dbPromise) return this.dbPromise;
    this.dbPromise = new Promise((resolve) => {
      try {
        const req = indexedDB.open(DB_NAME, 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(STORE_NAME)) {
            db.createObjectStore(STORE_NAME, { keyPath: 'id' });
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
    return this.dbPromise;
  }

  async init(): Promise<void> {
    if (this.initialized) return;
    if (this.initPromise) return this.initPromise;
    this.initPromise = (async () => {
      const db = await this.openDb();
      if (db) {
        await new Promise<void>((resolve) => {
          try {
            const tx = db.transaction(STORE_NAME, 'readonly');
            const store = tx.objectStore(STORE_NAME);
            const req = store.getAll();
            req.onsuccess = () => {
              const items = (req.result ?? []) as Array<{ id: string } & StoredDbPayload>;
              for (const row of items) {
                if (row?.record?.relativePath && row.blob) {
                  const rel = normalizeRelativeAssetPath(row.record.relativePath);
                  this.index.set(rel, { ...row.record, id: rel, relativePath: rel });
                  this.memoryBlobs.set(rel, row.blob);
                }
              }
              this.persistIndexSync();
              resolve();
            };
            req.onerror = () => resolve();
          } catch {
            resolve();
          }
        });
      }
      this.initialized = true;
      if (this.index.size > 0) {
        this.emitChange();
      }
    })();
    return this.initPromise;
  }

  getRecord(relativePath: string): StoredAssetRecord | undefined {
    const rel = normalizeRelativeAssetPath(relativePath);
    return this.index.get(rel);
  }

  listRecords(): StoredAssetRecord[] {
    return Array.from(this.index.values());
  }

  hasAsset(relativePath: string): boolean {
    const rel = normalizeRelativeAssetPath(relativePath);
    return this.index.has(rel);
  }

  async getBlob(relativePath: string): Promise<Blob | null> {
    const rel = normalizeRelativeAssetPath(relativePath);
    const cached = this.memoryBlobs.get(rel);
    if (cached) return cached;

    const db = await this.openDb();
    if (!db) return null;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.get(rel);
        req.onsuccess = () => {
          const row = req.result as ({ id: string } & StoredDbPayload) | undefined;
          if (row?.blob) {
            this.memoryBlobs.set(rel, row.blob);
            resolve(row.blob);
          } else {
            resolve(null);
          }
        };
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }

  getCachedBlobSync(relativePath: string): Blob | null {
    const rel = normalizeRelativeAssetPath(relativePath);
    return this.memoryBlobs.get(rel) ?? null;
  }

  async saveAsset(params: {
    relativePath: string;
    blob: Blob;
    width: number;
    height: number;
    metadata?: Partial<SpriteSheetAssetMetadata>;
    approved?: boolean;
  }): Promise<StoredAssetRecord> {
    const rel = normalizeRelativeAssetPath(params.relativePath);
    const record: StoredAssetRecord = {
      id: rel,
      relativePath: rel,
      category: inferCategoryFromPath(rel),
      mimeType: params.blob.type || 'image/png',
      width: params.width,
      height: params.height,
      updatedAt: Date.now(),
      metadata: params.metadata,
      approved: params.approved ?? true,
    };
    this.index.set(rel, record);
    this.memoryBlobs.set(rel, params.blob);
    this.persistIndexSync();

    const db = await this.openDb();
    if (db) {
      await new Promise<void>((resolve) => {
        try {
          const tx = db.transaction(STORE_NAME, 'readwrite');
          const store = tx.objectStore(STORE_NAME);
          store.put({ id: rel, record, blob: params.blob });
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
        } catch {
          resolve();
        }
      });
    }
    this.emitChange();
    return record;
  }

}
