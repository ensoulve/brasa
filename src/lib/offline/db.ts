// IndexedDB vainilla (sin dependencia nueva) para el modo offline del cobro
// de mostrador (Sprint 4 · E3). Una sola base, dos object stores:
//   - ventas_pendientes: ventas cobradas sin conexión, en espera de subir.
//   - contador_folio_local: un solo renglón con el próximo folio local.
// Todo lo que toca a `crear_venta()`/reintentos vive en ./cola.ts; este
// archivo es solo el wrapper genérico de acceso a la base.

const DB_NOMBRE = "ensoulve-brasa-offline";
const DB_VERSION = 1;

export const STORE_PENDIENTES = "ventas_pendientes";
export const STORE_CONTADOR = "contador_folio_local";

function solicitud<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

let dbPromise: Promise<IDBDatabase> | null = null;

function abrirDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NOMBRE, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_PENDIENTES)) {
        db.createObjectStore(STORE_PENDIENTES, { keyPath: "idempotencia" });
      }
      if (!db.objectStoreNames.contains(STORE_CONTADOR)) {
        db.createObjectStore(STORE_CONTADOR, { keyPath: "id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

// Corre `fn` dentro de una transacción sobre `stores` y resuelve hasta que la
// transacción ENTERA completa (no solo cuando `fn` termina) — así dos
// escrituras en distintos stores (p. ej. incrementar el contador de folio
// local y guardar la venta pendiente) quedan atómicas entre sí. `fn` debe
// encadenar únicamente solicitudes de IndexedDB (vía `solicitud`), sin await
// a promesas ajenas de por medio, o la transacción se autocierra antes de
// tiempo (comportamiento estándar de IndexedDB).
export async function transaccion<T>(
  stores: string[],
  modo: IDBTransactionMode,
  fn: (tx: IDBTransaction) => Promise<T> | T,
): Promise<T> {
  const db = await abrirDb();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(stores, modo);
    let resultado: T;
    let fallo: unknown = null;

    Promise.resolve(fn(tx)).then(
      (r) => { resultado = r; },
      (e) => { fallo = e; try { tx.abort(); } catch { /* ya abortada */ } },
    );

    tx.oncomplete = () => (fallo ? reject(fallo) : resolve(resultado));
    tx.onerror = () => reject(fallo ?? tx.error);
    tx.onabort = () => reject(fallo ?? tx.error ?? new Error("Transacción de IndexedDB abortada."));
  });
}

export async function obtenerTodos<T>(store: string): Promise<T[]> {
  return transaccion([store], "readonly", (tx) =>
    solicitud(tx.objectStore(store).getAll() as IDBRequest<T[]>),
  );
}

export async function obtenerUno<T>(store: string, clave: IDBValidKey): Promise<T | undefined> {
  return transaccion([store], "readonly", (tx) =>
    solicitud(tx.objectStore(store).get(clave) as IDBRequest<T | undefined>),
  );
}

export async function guardar<T>(store: string, valor: T): Promise<void> {
  await transaccion([store], "readwrite", (tx) => solicitud(tx.objectStore(store).put(valor)));
}

export async function eliminar(store: string, clave: IDBValidKey): Promise<void> {
  await transaccion([store], "readwrite", (tx) => solicitud(tx.objectStore(store).delete(clave)));
}

export { solicitud };
