const DB_NAME = "mutualite-sqlite";
const STORE_NAME = "databases";
const DATABASE_KEY = "principale";

function openDatabaseStore(): Promise<IDBObjectStore> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);

    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(STORE_NAME)) {
        database.createObjectStore(STORE_NAME);
      }
    };

    request.onsuccess = () => {
      resolve(request.result.transaction(STORE_NAME, "readwrite").objectStore(STORE_NAME));
    };

    request.onerror = () => reject(request.error ?? new Error("Ouverture du stockage impossible"));
  });
}

export async function loadDatabaseBytes(): Promise<Uint8Array | null> {
  const store = await openDatabaseStore();
  return new Promise((resolve, reject) => {
    const request = store.get(DATABASE_KEY);
    request.onsuccess = () => {
      const value = request.result;
      if (value instanceof Uint8Array) {
        resolve(value);
      } else if (value instanceof ArrayBuffer) {
        resolve(new Uint8Array(value));
      } else {
        resolve(null);
      }
    };
    request.onerror = () => reject(request.error ?? new Error("Lecture du stockage impossible"));
  });
}

export async function saveDatabaseBytes(bytes: Uint8Array): Promise<void> {
  const store = await openDatabaseStore();
  return new Promise((resolve, reject) => {
    const request = store.put(bytes, DATABASE_KEY);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error ?? new Error("Sauvegarde impossible"));
  });
}

export async function clearDatabaseBytes(): Promise<void> {
  const store = await openDatabaseStore();
  return new Promise((resolve, reject) => {
    const request = store.delete(DATABASE_KEY);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error ?? new Error("Suppression impossible"));
  });
}
