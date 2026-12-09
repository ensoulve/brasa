// Leer TODAS las filas de una consulta de PostgREST, por páginas (auditoría
// 9-dic-2026, A5).
//
// Supabase corta cada respuesta en `max_rows` filas (1000 por defecto) y no
// avisa: la consulta "funciona" y regresa las primeras 1000. Toda lista que
// pueda pasar de ahí (catálogo, clientes, ventas de un turno, movimientos…)
// se lee con esta función.
//
// Cómo pagina, y por qué así:
//   * Pide `count: "exact"` y sigue hasta juntar ese total: no depende de
//     adivinar el max_rows configurado (si alguien lo baja a 500, una regla de
//     "paré porque llegaron menos de 1000" cortaría en silencio).
//   * El orden DEBE ser total y sobre columnas que no cambian (p. ej.
//     created_at + id, ascendente): con offsets, ordenar por algo editable
//     (nombre) puede mover una fila de página a mitad de la lectura y
//     perderla. Las filas nuevas caen al final y no recorren las anteriores.
//   * Quita repetidos por `clave` (una venta offline sincronizada con fecha
//     vieja entra a media lista y recorre una fila a la página siguiente).
//   * Si la tabla cambia tanto que el total nunca se alcanza, se detiene en la
//     primera página vacía en vez de ciclarse.

type Pagina<T> = {
  data: T[] | null;
  error: { message: string } | null;
  count?: number | null;
};

export const TAM_PAGINA = 1000;

export async function leerTodas<T>(
  pagina: (desde: number, hasta: number) => PromiseLike<Pagina<T>>,
  clave: (fila: T) => string,
): Promise<T[]> {
  const filas: T[] = [];
  const vistas = new Set<string>();
  let desde = 0;

  for (;;) {
    const { data, error, count } = await pagina(desde, desde + TAM_PAGINA - 1);
    if (error) throw new Error(error.message);
    if (count == null) {
      throw new Error('leerTodas: la consulta debe pedir { count: "exact" } en el select.');
    }
    const lote = data ?? [];
    if (lote.length === 0) break;
    desde += lote.length;
    for (const fila of lote) {
      const k = clave(fila);
      if (vistas.has(k)) continue;
      vistas.add(k);
      filas.push(fila);
    }
    if (desde >= count) break;
  }
  return filas;
}
