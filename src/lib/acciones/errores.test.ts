// Mensajes de error visibles en producción (9-dic-2026). Lógica pura; corre
// con `npm run test:unit`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ErrorDeNegocio, MENSAJE_GENERICO, errorDeBase, mensajeDeBase, mensajeVisible } from "./errores.ts";
import { ErrorDeAccion, desenvolver, mensajeDeError } from "./resultado.ts";

const silenciar = () => {
  const original = console.error;
  console.error = () => {};
  return () => { console.error = original; };
};

test("raise exception de nuestras funciones: el mensaje pasa tal cual", () => {
  assert.deepEqual(
    mensajeDeBase({ code: "P0001", message: "El pago (100) más el crédito (0) no coincide con el total de la venta (200)." }),
    { mensaje: "El pago (100) más el crédito (0) no coincide con el total de la venta (200).", visible: true },
  );
  assert.equal(mensajeDeBase({ code: "22023", message: "Periodo inválido." }).mensaje, "Periodo inválido.");
  assert.equal(
    mensajeDeBase({ code: "42501", message: "Solo el dueño puede cambiar precios y costos." }).mensaje,
    "Solo el dueño puede cambiar precios y costos.",
  );
});

test("errores que arma Postgres solo: se traducen sin nombres internos", () => {
  assert.equal(mensajeDeBase({ code: "42501", message: "permission denied for table venta" }).mensaje, "No tienes permiso para hacer esto.");
  assert.equal(
    mensajeDeBase({ code: "42501", message: 'new row violates row-level security policy for table "cliente"' }).mensaje,
    "No tienes permiso para hacer esto.",
  );
  assert.equal(
    mensajeDeBase({ code: "23514", message: 'new row for relation "producto" violates check constraint "producto_precio_positivo"' }).mensaje,
    "El precio debe ser mayor a $0.",
  );
  assert.equal(
    mensajeDeBase({ code: "23514", message: 'new row for relation "x" violates check constraint "otra"' }).mensaje,
    "Uno de los datos no es válido.",
  );
  assert.equal(mensajeDeBase({ code: "23505", message: "duplicate key value violates unique constraint" }).mensaje, "Ya existe un registro con esos datos.");
});

test("un error de base desconocido no se muestra: genérico, y queda en el log del servidor", () => {
  const restaurar = silenciar();
  try {
    assert.deepEqual(mensajeDeBase({ code: "XX000", message: "internal error at foo.c:12" }), { mensaje: MENSAJE_GENERICO, visible: false });
    const e = errorDeBase({ code: "08006", message: "connection failure" });
    assert.ok(e instanceof ErrorDeNegocio);
    assert.equal(e.message, MENSAJE_GENERICO);
  } finally {
    restaurar();
  }
});

test("mensajeVisible: solo los ErrorDeNegocio muestran su texto", () => {
  const restaurar = silenciar();
  try {
    assert.equal(mensajeVisible(new ErrorDeNegocio("El carrito está vacío.")), "El carrito está vacío.");
    assert.equal(mensajeVisible(new TypeError("Cannot read properties of undefined")), MENSAJE_GENERICO);
    assert.equal(mensajeVisible("cadena"), MENSAJE_GENERICO);
  } finally {
    restaurar();
  }
});

test("desenvolver regresa el valor o lanza un ErrorDeAccion con el mensaje", () => {
  assert.equal(desenvolver({ ok: true, valor: 7 }), 7);
  assert.throws(() => desenvolver({ ok: false, error: "Sin turno abierto." }), (e: unknown) => e instanceof ErrorDeAccion && e.message === "Sin turno abierto.");
});

test("mensajeDeError: cambia el texto oculto por Next por el respaldo en español", () => {
  assert.equal(mensajeDeError(new ErrorDeAccion("Producto inactivo."), "respaldo"), "Producto inactivo.");
  assert.equal(mensajeDeError(new Error("Minified React error #441; visit https://react.dev/errors/441"), "Error al cobrar la venta."), "Error al cobrar la venta.");
  assert.equal(
    mensajeDeError(new Error("An error occurred in the Server Components render. The specific message is omitted in production builds"), "Error al cargar."),
    "Error al cargar.",
  );
  // errores locales (IndexedDB, agente) conservan su texto
  assert.equal(mensajeDeError(new Error("No se pudo conectar con el agente."), "respaldo"), "No se pudo conectar con el agente.");
  assert.equal(mensajeDeError("x", "respaldo"), "respaldo");
});
