// leerTodas (auditoría 9-dic-2026, A5). Lógica pura con un PostgREST de
// mentira que corta en `maxRows`; corre con `npm run test:unit`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { leerTodas, TAM_PAGINA } from "./leer-todas.ts";

type Fila = { id: string };

function tabla(n: number): Fila[] {
  return Array.from({ length: n }, (_, i) => ({ id: `f${i}` }));
}

// Simula .range(desde, hasta) con el tope de filas del servidor.
function servidor(filas: () => Fila[], maxRows: number) {
  let llamadas = 0;
  const pagina = async (desde: number, hasta: number) => {
    llamadas += 1;
    const todas = filas();
    const fin = Math.min(hasta + 1, desde + maxRows);
    return { data: todas.slice(desde, fin), error: null, count: todas.length };
  };
  return { pagina, llamadas: () => llamadas };
}

test("lee más de una página completa (2500 filas, tope 1000)", async () => {
  const datos = tabla(2500);
  const s = servidor(() => datos, 1000);
  const filas = await leerTodas(s.pagina, (f) => f.id);
  assert.equal(filas.length, 2500);
  assert.equal(s.llamadas(), 3);
});

test("no se corta si el servidor tiene un max_rows menor que la página", async () => {
  const datos = tabla(1200);
  const s = servidor(() => datos, 500);
  const filas = await leerTodas(s.pagina, (f) => f.id);
  assert.equal(filas.length, 1200);
  assert.deepEqual(filas.map((f) => f.id), datos.map((f) => f.id));
});

test("tabla vacía: una sola llamada", async () => {
  const s = servidor(() => [], 1000);
  assert.deepEqual(await leerTodas(s.pagina, (f) => f.id), []);
  assert.equal(s.llamadas(), 1);
});

test("exactamente una página: no pide otra", async () => {
  const datos = tabla(TAM_PAGINA);
  const s = servidor(() => datos, 1000);
  assert.equal((await leerTodas(s.pagina, (f) => f.id)).length, TAM_PAGINA);
  assert.equal(s.llamadas(), 1);
});

test("una fila que entra a mitad de la lectura no sale repetida", async () => {
  const datos = tabla(1500);
  let primera = true;
  const pagina = async (desde: number, hasta: number) => {
    if (!primera) datos.splice(10, 0, { id: "nueva-vieja" }); // venta offline con fecha vieja
    primera = false;
    return { data: datos.slice(desde, hasta + 1), error: null, count: datos.length };
  };
  const filas = await leerTodas(pagina, (f) => f.id);
  const ids = filas.map((f) => f.id);
  assert.equal(new Set(ids).size, ids.length, "hay repetidos");
  assert.equal(filas.length, 1500); // las 1500 originales, sin perder ninguna
});

test("exige count exact", async () => {
  const pagina = async () => ({ data: [{ id: "a" }], error: null, count: null });
  await assert.rejects(leerTodas(pagina, (f) => f.id), /count/);
});

test("propaga el error de la consulta", async () => {
  const pagina = async () => ({ data: null, error: { message: "boom" }, count: null });
  await assert.rejects(leerTodas<Fila>(pagina, (f) => f.id), /boom/);
});
