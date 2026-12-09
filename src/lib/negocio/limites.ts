// Límite del nombre de la tienda: el mismo que el CHECK tenant_nombre_valido
// (migración 20261209000008). Vive aparte porque un archivo "use server" solo
// puede exportar funciones async.
export const NOMBRE_NEGOCIO_MAX = 60;
