/**
 * @fileOverview Audio Asset Vault V2.5 — "Zero Crash Protocol".
 * #ЗАЧЕМ: Предотвращение падения инициализации при отсутствии сети и кэша.
 */

import { openDB, type IDBPDatabase } from 'idb';

const DB_NAME = 'AuraGroove_AssetCache';
const STORE_NAME = 'audio_files';
const DB_VERSION = 1;

class AudioVault {
  private db: IDBPDatabase | null = null;
  private initPromise: Promise<void> | null = null;
  private inFlight: Map<string, Promise<ArrayBuffer | null>> = new Map();
  private isBlocked = false;

  public async init() {
    if (this.db || this.isBlocked) return;
    if (this.initPromise) return this.initPromise;
    this.initPromise = (async () => {
      try {
        this.db = await openDB(DB_NAME, DB_VERSION, {
          upgrade(db) {
            if (!db.objectStoreNames.contains(STORE_NAME)) {
              db.createObjectStore(STORE_NAME);
            }
          },
        });
      } catch (e) {
        this.isBlocked = true;
        console.warn('[Vault] Storage restricted. Caching disabled.');
      } finally {
        this.initPromise = null;
      }
    })();
    return this.initPromise;
  }

  /**
   * Умный прокси. НИКОГДА не выбрасывает исключение.
   * Если файла нет в кэше и нет сети — возвращает null.
   */
  public async fetch(url: string): Promise<ArrayBuffer | null> {
    const pending = this.inFlight.get(url);
    if (pending) return pending;

    const task = (async () => {
      await this.init();

      // 1. Поиск в Vault (IndexedDB)
      if (this.db && !this.isBlocked) {
        try {
          const cached = await this.db.get(STORE_NAME, url);
          if (cached) return cached;
        } catch (e) {}
      }

      // 2. Попытка сетевого запроса
      try {
        const response = await fetch(url);
        if (!response.ok) return null;

        const buffer = await response.arrayBuffer();

        // 3. Фоновое сохранение без блокировки аудио-потока
        if (this.db && !this.isBlocked) {
          const copy = buffer.slice(0);
          this.db.put(STORE_NAME, copy, url).catch(() => {});
        }
        return buffer;
      } catch (networkError) {
        // Ошибка сети — возвращаем null, чтобы позволить системе работать без этого файла
        console.warn(`[Vault] Resource unavailable (Offline?): ${url}`);
        return null;
      } finally {
        this.inFlight.delete(url);
      }
    })();

    this.inFlight.set(url, task);
    return task;
  }

  public async getCachedCount(): Promise<number> {
    await this.init();
    if (!this.db || this.isBlocked) return 0;
    try { return await this.db.count(STORE_NAME); } catch (e) { return 0; }
  }

  public async get(url: string): Promise<ArrayBuffer | null> {
    await this.init();
    if (!this.db || this.isBlocked) return null;
    try { return await this.db.get(STORE_NAME, url) || null; } catch (e) { return null; }
  }

  public async has(url: string): Promise<boolean> {
    await this.init();
    if (!this.db || this.isBlocked) return false;
    try { return (await this.db.getKey(STORE_NAME, url)) !== undefined; } catch (e) { return false; }
  }

  public async clear(): Promise<void> {
    await this.init();
    if (this.db && !this.isBlocked) {
        try {
            const tx = this.db.transaction(STORE_NAME, 'readwrite');
            await tx.objectStore(STORE_NAME).clear();
            await tx.done;
        } catch (e) {}
    }
  }
}

export const vault = new AudioVault();
