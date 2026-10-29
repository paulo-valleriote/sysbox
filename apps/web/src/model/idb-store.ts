import { migrateRemovedKinds, type Design } from "@sysbox/schema";
import type { DesignStore, SavedDesign } from "./autosave";

const DB_NAME = "sysbox";
const STORE = "designs";
const KEY = "working";

let connection: Promise<IDBDatabase> | undefined;

/** One connection for the page's lifetime, reopened if the browser closes it. */
function open(): Promise<IDBDatabase> {
  connection ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = db.onclose = () => {
        db.close();
        connection = undefined;
      };
      resolve(db);
    };
    request.onerror = () => {
      connection = undefined;
      reject(request.error);
    };
  });
  return connection;
}

/** Settles when the transaction completes, so a write that later aborts is reported as failed. */
async function run<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const tx = (await open()).transaction(STORE, mode);
  const request = work(tx.objectStore(STORE));
  return new Promise<T>((resolve, reject) => {
    tx.oncomplete = () => resolve(request.result);
    tx.onerror = tx.onabort = () => reject(tx.error ?? request.error);
  });
}

/** Keeps the working Design in this browser's IndexedDB; nothing leaves the device. */
export const indexedDbStore: DesignStore = {
  load: async () => {
    const saved = (await run("readonly", (s) => s.get(KEY))) as SavedDesign | undefined;
    return saved === undefined ? null : { ...saved, design: migrateRemovedKinds(saved.design) as Design };
  },
  save: async (saved) => void (await run("readwrite", (s) => s.put(saved, KEY))),
  clear: async () => void (await run("readwrite", (s) => s.delete(KEY))),
};
