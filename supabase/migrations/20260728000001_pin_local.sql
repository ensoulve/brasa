-- ============================================================================
-- ENSOULVE Brasa — PIN local (Sprint 20 · Parte A1)
--
-- El PIN en sí (y su hash) NUNCA vive en el servidor — se establece y se
-- guarda ÚNICAMENTE en el dispositivo (IndexedDB, ver src/lib/offline/pin.ts),
-- vía PBKDF2/WebCrypto. Lo único que el servidor necesita es un lugar donde
-- marcar la REVOCACIÓN (§5.1 de Arquitectura_Offline_Local_First.md: "Revocable
-- desde el servidor... el servidor necesita dónde marcar la revocación").
--
-- pin_revocado_en: NULL = el PIN de este usuario (si tiene uno guardado en
-- algún dispositivo) sigue vigente. Con timestamp = todo hash de PIN local
-- creado ANTES de ese instante debe borrarse en el próximo sync (ver
-- src/lib/offline/pin.ts:: sincronizarRevocacion). Un PIN establecido DESPUÉS
-- de la revocación (el cajero vuelve a configurar uno con sesión real) es
-- válido de nuevo — por eso el establecimiento limpia esta columna en vez de
-- compararse contra un simple booleano.
--
-- CANDADO: esta columna es un interruptor de seguridad, no dinero — pero el
-- mismo principio de "tabla que mezcla columnas RPC-only con columnas
-- cliente-editables -> candado por columna" de AGENTS.md aplica igual: sin
-- esto, la policy perfil_update_own (RLS por fila, sin restricción de
-- columna) dejaría que el propio cajero se auto-revierta su revocación por
-- PostgREST directo. Mismo patrón que producto.existencia.
-- ============================================================================

alter table public.perfil
  add column if not exists pin_revocado_en timestamptz;

revoke update on public.perfil from authenticated;
grant update (nombre, activo) on public.perfil to authenticated;

-- --------------------------------------------------------------------------
-- revocar_pin_local() — SOLO dueño-admin. Revoca el PIN de cualquier usuario
-- de SU tenant (incluido el propio, si quiere apagarlo). Offline no hay
-- revocación posible (limitación honesta ya anotada en §5.1) — esta función
-- exige sesión real, que ya implica red.
-- --------------------------------------------------------------------------
create or replace function public.revocar_pin_local(_usuario_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_tenant_id uuid := public.current_tenant_id();
begin
  if v_tenant_id is null then
    raise exception 'Sin tenant en la sesión.';
  end if;
  if not public.has_rol('dueno_admin') then
    raise exception 'Solo el dueño-admin puede revocar un PIN local.'
      using errcode = 'insufficient_privilege';
  end if;

  update public.perfil
     set pin_revocado_en = now()
   where id = _usuario_id and tenant_id = v_tenant_id;

  if not found then
    raise exception 'Usuario no encontrado en este tenant.';
  end if;
end;
$$;

grant execute on function public.revocar_pin_local(uuid) to authenticated;

-- --------------------------------------------------------------------------
-- limpiar_revocacion_pin_propio() — cualquier usuario autenticado, SOLO sobre
-- su propia fila. La llama el cliente justo después de terminar de establecer
-- un PIN nuevo (con sesión real, ver A1 punto 1) para que una revocación
-- vieja no siga colgada sobre un PIN recién creado.
-- --------------------------------------------------------------------------
create or replace function public.limpiar_revocacion_pin_propio()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Sin sesión.';
  end if;

  update public.perfil
     set pin_revocado_en = null
   where id = auth.uid();
end;
$$;

grant execute on function public.limpiar_revocacion_pin_propio() to authenticated;
