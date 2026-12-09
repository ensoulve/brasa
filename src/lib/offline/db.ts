// IndexedDB vainilla (sin dependencia nueva) para el modo offline del cobro
// de mostrador (Sprint 4 · E3). Una sola base, dos object stores:
//   - ventas_pendientes: ventas cobradas sin conexión, en espera de subir.
//   - contador_folio_local: un solo renglón con el próximo folio local.
// Todo lo que toca a `crear_venta()`/reintentos vive en ./cola.ts; este
// archivo es solo el wrapper genérico de acceso a la base.

const DB_NOMBRE = "ensoulve-brasa-offline";
// v2 (Sprint 7): agrega la cola de abonos y normaliza las ventas pendientes
// viejas (que traían `pago` singular) a `pagos` (arreglo), para soportar pago
// mixto y crédito sin perder ventas encoladas antes de la actualización.
// v3 (Sprint 12): agrega ventas_en_espera (tickets aparcados) — store nuevo,
// sin migración de datos.
// v4 (Sprint 20 · Parte A): agrega pin_local (hash del PIN, nunca el PIN en
// claro — ver src/lib/offline/pin.ts), turno_local_estado (última verdad
// conocida de "hay turno abierto", para que /cobro decida sin depender de la
// foto congelada del servidor — ver turno-local.ts) y turno_pendiente (cola
// de abrir/cerrar turno + movimientos de caja sin sincronizar — ver
// cola-turno.ts). Sin migración de datos de los stores viejos.
const DB_VERSION = 4;

export const STORE_PENDIENTES = "ventas_pendientes";
export const STORE_CONTADOR = "contador_folio_local";
export const STORE_ABONOS = "abonos_pendientes";
// Tickets en espera (Sprint 12): puro estado de cliente, NUNCA ventas ya
// cobradas — no confundir con STORE_PENDIENTES (esas sí ya se cobraron
// offline y esperan subir). Aparcar un ticket aquí no llama ninguna RPC ni
// toca ningún store de dinero/inventario.
export const STORE_EN_ESPERA = "ventas_en_espera";
// PIN local (Sprint 20 · Parte A1) — un registro por cajero que configuró un
// PIN en ESTE dispositivo (keyPath usuarioId). Solo hash+sal+metadata; el PIN
// en claro nunca se guarda (ver pin.ts).
export const STORE_PIN = "pin_local";
// Estado de turno conocido por este dispositivo (Sprint 20 · Parte A3) — un
// solo registro fijo (keyPath id="actual"). Es la fuente que /cobro consulta
// para decidir "hay turno abierto" sin depender de la foto congelada del
// último render del servidor (ver turno-local.ts).
export const STORE_TURNO_LOCAL = "turno_local_estado";
// Cola de eventos de turno sin sincronizar (Sprint 20 · Parte A3): abrir,
// cerrar, entrada/salida de caja, cancelar movimiento — ver cola-turno.ts.
export const STORE_TURNO_PENDIENTE = "turno_pendiente";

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
    req.onupgradeneeded = (ev) => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_PENDIENTES)) {
        db.createObjectStore(STORE_PENDIENTES, { keyPath: "idempotencia" });
      }
      if (!db.objectStoreNames.contains(STORE_CONTADOR)) {
        db.createObjectStore(STORE_CONTADOR, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(STORE_ABONOS)) {
        db.createObjectStore(STORE_ABONOS, { keyPath: "idempotencia" });
      }
      if (!db.objectStoreNames.contains(STORE_EN_ESPERA)) {
        db.createObjectStore(STORE_EN_ESPERA, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(STORE_PIN)) {
        db.createObjectStore(STORE_PIN, { keyPath: "usuarioId" });
      }
      if (!db.objectStoreNames.contains(STORE_TURNO_LOCAL)) {
        db.createObjectStore(STORE_TURNO_LOCAL, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(STORE_TURNO_PENDIENTE)) {
        db.createObjectStore(STORE_TURNO_PENDIENTE, { keyPath: "idempotencia" });
      }

      // Migración v1 -> v2: las ventas encoladas con el esquema viejo traían
      // `pago` (singular). Se normalizan a `pagos: [pago]` DENTRO de la
      // transacción de versión, de modo que toda fila quede v2 antes de que
      // cualquier lectura/reintento la toque — así una venta cobrada offline
      // justo antes de actualizar no se pierde ni truena la sincronización (sincronizar.ts).
      if (ev.oldVersion < 2 && db.objectStoreNames.contains(STORE_PENDIENTES)) {
        const store = req.transaction!.objectStore(STORE_PENDIENTES);
        store.openCursor().onsuccess = (e) => {
          const cursor = (e.target as IDBRequest<IDBCursorWithValue>).result;
          if (!cursor) return;
          const v = cursor.value as Record<string, unknown>;
          if (v.pago !== undefined && v.pagos === undefined) {
            v.pagos = [v.pago];
            delete v.pago;
            cursor.update(v);
          }
          cursor.continue();
        };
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
