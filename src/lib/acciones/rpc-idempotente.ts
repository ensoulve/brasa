// Sin directivas: lógica pura, probada en rpc-idempotente.test.ts.

// B10: si dos envíos de la MISMA operación (misma clave de idempotencia)
// llegan juntos, el segundo choca con el índice único (23505) en vez de
// recibir lo ya creado. Para entonces el primero ya se guardó, así que un
// segundo intento lo encuentra por su clave y lo regresa. Solo para RPC con
// clave de idempotencia (el intento fallido no dejó nada: fue una transacción).
export async function rpcIdempotente<R>(
  llamar: () => PromiseLike<{ data: R | null; error: { code?: string; message: string } | null }>,
): Promise<{ data: R | null; error: { code?: string; message: string } | null }> {
  const primero = await llamar();
  if (primero.error?.code !== "23505") return primero;
  return llamar();
}
