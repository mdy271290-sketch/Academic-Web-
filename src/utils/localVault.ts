const DB_NAME = 'eth_persistent_vault_db';
const DB_VERSION = 1;
const STORE_NAME = 'snapshots';

function openVaultDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !window.indexedDB) return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function putVaultItem(key: string, value: any): Promise<void> {
  const db = await openVaultDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(value, key);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

async function getVaultItem<T = any>(key: string): Promise<T | null> {
  const db = await openVaultDb();
  if (!db) return null;
  return new Promise<T | null>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(key);
      req.onsuccess = () => {
        const res = (req.result as T) || null;
        db.close();
        resolve(res);
      };
      req.onerror = () => {
        db.close();
        resolve(null);
      };
    } catch {
      db.close();
      resolve(null);
    }
  });
}

export async function saveAdminVault(overview: any): Promise<void> {
  if (!overview || typeof overview !== 'object') return;
  await putVaultItem('admin_overview_v1', {
    savedAt: Date.now(),
    data: overview,
  });
}

export async function loadAdminVault(): Promise<any | null> {
  const entry = await getVaultItem<{ savedAt: number; data: any }>('admin_overview_v1');
  return entry?.data || null;
}

export async function savePublicVault(publicState: any): Promise<void> {
  if (!publicState || typeof publicState !== 'object') return;
  await putVaultItem('public_state_v1', {
    savedAt: Date.now(),
    data: publicState,
  });
}

export async function loadPublicVault(): Promise<any | null> {
  const entry = await getVaultItem<{ savedAt: number; data: any }>('public_state_v1');
  return entry?.data || null;
}

export async function purgeDeletedItemFromVaults(collectionKey: string, id: string): Promise<void> {
  if (!collectionKey || !id) return;
  try {
    const adminEntry = await getVaultItem<{ savedAt: number; data: any }>('admin_overview_v1');
    if (adminEntry?.data && Array.isArray(adminEntry.data[collectionKey])) {
      adminEntry.data[collectionKey] = adminEntry.data[collectionKey].filter((item: any) => item?.id !== id);
      if (collectionKey === 'entertainmentSeries' && Array.isArray(adminEntry.data.entertainmentEpisodes)) {
        adminEntry.data.entertainmentEpisodes = adminEntry.data.entertainmentEpisodes.filter(
          (ep: any) => ep?.seriesId !== id
        );
      }
      await putVaultItem('admin_overview_v1', { savedAt: Date.now(), data: adminEntry.data });
    }
  } catch {
    // ignore vault error
  }

  try {
    const pubEntry = await getVaultItem<{ savedAt: number; data: any }>('public_state_v1');
    if (pubEntry?.data && Array.isArray(pubEntry.data[collectionKey])) {
      pubEntry.data[collectionKey] = pubEntry.data[collectionKey].filter((item: any) => item?.id !== id);
      if (collectionKey === 'entertainmentSeries' && Array.isArray(pubEntry.data.entertainmentEpisodes)) {
        pubEntry.data.entertainmentEpisodes = pubEntry.data.entertainmentEpisodes.filter(
          (ep: any) => ep?.seriesId !== id
        );
      }
      await putVaultItem('public_state_v1', { savedAt: Date.now(), data: pubEntry.data });
    }
  } catch {
    // ignore vault error
  }
}

export interface PendingCloudDeleteRef {
  collection: string;
  id: string;
}

export async function recordPendingCloudDelete(collection: string, id: string): Promise<void> {
  if (!collection || !id) return;
  try {
    const list = (await getVaultItem<PendingCloudDeleteRef[]>('pending_cloud_deletes_v1')) || [];
    const exists = list.some((x) => x.collection === collection && x.id === id);
    if (!exists) {
      list.push({ collection, id });
      await putVaultItem('pending_cloud_deletes_v1', list.slice(-300));
    }
  } catch {
    // ignore
  }
}

export async function getPendingCloudDeletes(): Promise<PendingCloudDeleteRef[]> {
  try {
    const list = await getVaultItem<PendingCloudDeleteRef[]>('pending_cloud_deletes_v1');
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export async function removePendingCloudDeletes(items: PendingCloudDeleteRef[]): Promise<void> {
  if (!items.length) return;
  try {
    const list = (await getVaultItem<PendingCloudDeleteRef[]>('pending_cloud_deletes_v1')) || [];
    const next = list.filter(
      (entry) => !items.some((rem) => rem.collection === entry.collection && rem.id === entry.id)
    );
    await putVaultItem('pending_cloud_deletes_v1', next);
  } catch {
    // ignore
  }
}
