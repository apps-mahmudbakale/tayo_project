// Encrypted offline queue for authorised company tablets using Web Crypto AES-GCM + IndexedDB.
// Sensitive data is never stored in plain localStorage.

export interface QueuedOfflineItem {
  id: string;
  idempotencyKey: string;
  entityType: 'daily_note_entry' | 'temperature_reading';
  payload: Record<string, unknown>;
  clientEventTime: string;
  status: 'waiting' | 'syncing' | 'conflict' | 'failed';
  errorMessage?: string;
}

const DB_NAME = 'carehub_pro_offline_v2';
const STORE_NAME = 'encrypted_queue';

async function deriveKey(sessionSeed: string): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    enc.encode(sessionSeed.padEnd(32, '0').slice(0, 32)),
    'AES-GCM',
    false,
    ['encrypt', 'decrypt'],
  );
  return keyMaterial;
}

export async function encryptPayload(data: unknown, sessionSeed: string): Promise<{ iv: number[]; cipher: number[] }> {
  const key = await deriveKey(sessionSeed);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encoded = new TextEncoder().encode(JSON.stringify(data));
  const encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoded);
  return { iv: Array.from(iv), cipher: Array.from(new Uint8Array(encrypted)) };
}

export async function decryptPayload<T>(
  record: { iv: number[]; cipher: number[] },
  sessionSeed: string,
): Promise<T> {
  const key = await deriveKey(sessionSeed);
  const decrypted = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: new Uint8Array(record.iv) },
    key,
    new Uint8Array(record.cipher),
  );
  return JSON.parse(new TextDecoder().decode(decrypted)) as T;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE_NAME)) {
        req.result.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function enqueueOfflineItem(item: QueuedOfflineItem, sessionSeed: string): Promise<void> {
  const db = await openDb();
  const encrypted = await encryptPayload(item, sessionSeed);
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put({ id: item.id, ...encrypted });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function listOfflineItems(sessionSeed: string): Promise<QueuedOfflineItem[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).getAll();
    req.onsuccess = async () => {
      const results: QueuedOfflineItem[] = [];
      for (const row of req.result || []) {
        try {
          results.push(await decryptPayload<QueuedOfflineItem>(row, sessionSeed));
        } catch {
          // Ignore items encrypted with a different session key
        }
      }
      resolve(results);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function removeOfflineItem(id: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function clearOfflineStore(): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
