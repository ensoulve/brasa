"use client";
// Lista de clientes de crédito (Sprint 7): búsqueda, alta/edición y acceso al
// estado de cuenta. Pantalla operativa (ancho casi completo). El saldo viene
// de la vista saldo_cliente; se muestra pero no se edita (lo mueven las ventas
// a crédito y los abonos, vía RPC).

import { useMemo, useState } from "react";
import Link from "next/link";
import { Users, Plus, Search, Pencil, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { formatPeso } from "@/lib/catalogo/formato";
import { ClienteForm, type ClienteEditable } from "./cliente-form";
import type { Cliente, SaldoCliente } from "@/lib/types";

interface Props {
  clientesIniciales: SaldoCliente[];
}

// La lista completa vive en el cliente (la búsqueda filtra sobre todos), pero
// la tabla solo pinta una tajada — mismo patrón que /catalogo (AGENTS.md:
// "No renderices listas largas completas").
const PAGINA = 50;

export function ClientesClient({ clientesIniciales }: Props) {
  const [clientes, setClientes] = useState(clientesIniciales);
  const [visibles, setVisibles] = useState(PAGINA);
  const [query, setQuery]       = useState("");
  const [mostrarForm, setMostrarForm] = useState(false);
  const [editando, setEditando] = useState<ClienteEditable | null>(null);

  const filtrados = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return clientes;
    return clientes.filter(
      (c) => c.nombre.toLowerCase().includes(q) || (c.telefono ?? "").includes(q),
    );
  }, [clientes, query]);

  // crear/actualizar devuelven Cliente (sin saldo); mezclamos preservando el
  // saldo que ya teníamos (una alta nace en 0).
  function trasGuardar(c: Cliente) {
    setClientes((prev) => {
      const existe = prev.find((x) => x.cliente_id === c.id);
      const fila: SaldoCliente = {
        cliente_id: c.id,
        tenant_id: c.tenant_id,
        nombre: c.nombre,
        telefono: c.telefono,
        limite_credito: c.limite_credito,
        activo: c.activo,
        saldo: existe?.saldo ?? 0,
      };
      return existe
        ? prev.map((x) => (x.cliente_id === c.id ? fila : x))
        : [...prev, fila].sort((a, b) => a.nombre.localeCompare(b.nombre));
    });
  }

  function abrirEdicion(c: SaldoCliente) {
    setMostrarForm(false);
    setEditando({
      cliente_id: c.cliente_id,
      nombre: c.nombre,
      telefono: c.telefono,
      limite_credito: c.limite_credito,
    });
  }

  return (
    <>
      <style>{`
        @media (max-width: 639px) {
          .cli-col-tel { display: none !important; }
          .cli-col-limite { display: none !important; }
        }
      `}</style>

      {(mostrarForm || editando) && (
        <div className="mb-4">
          <ClienteForm
            cliente={editando}
            onClose={() => { setMostrarForm(false); setEditando(null); }}
            onGuardado={trasGuardar}
          />
        </div>
      )}

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1" style={{ minWidth: "200px" }}>
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            placeholder="Buscar por nombre o teléfono…"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setVisibles(PAGINA);
            }}
            className="h-11 pl-9"
            autoFocus
          />
        </div>
        {!mostrarForm && !editando && (
          <Button onClick={() => setMostrarForm(true)} className="h-11 gap-2">
            <Plus className="size-4" />
            Agregar cliente
          </Button>
        )}
      </div>

      <div className="superficie rounded-xl bg-card" style={{ overflowX: "auto" }}>
        {filtrados.length === 0 ? (
          <div className="py-16">
            <EstadoVacio
              icono={Users}
              mensaje={query ? "Sin resultados para esa búsqueda." : "Aún no hay clientes de crédito."}
              accion={
                !mostrarForm && !query && (
                  <Button variant="outline" onClick={() => setMostrarForm(true)} className="h-11 gap-2">
                    <Plus className="size-4" />
                    Agregar primer cliente
                  </Button>
                )
              }
            />
          </div>
        ) : (
          <table className="w-full text-sm" style={{ borderCollapse: "collapse" }}>
            <thead>
              <tr className="border-b border-border">
                <th className="px-3 py-2.5 text-left font-medium text-muted-foreground" style={{ whiteSpace: "nowrap" }}>Nombre</th>
                <th className="cli-col-tel px-3 py-2.5 text-left font-medium text-muted-foreground" style={{ whiteSpace: "nowrap" }}>Teléfono</th>
                <th className="px-3 py-2.5 text-right font-medium text-muted-foreground" style={{ whiteSpace: "nowrap" }}>Saldo</th>
                <th className="cli-col-limite px-3 py-2.5 text-right font-medium text-muted-foreground" style={{ whiteSpace: "nowrap" }}>Límite</th>
                <th className="px-3 py-2.5 text-right font-medium text-muted-foreground" style={{ whiteSpace: "nowrap" }}>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {filtrados.slice(0, visibles).map((c, i) => {
                const sobreLimite = c.limite_credito != null && c.saldo > c.limite_credito;
                return (
                  <tr
                    key={c.cliente_id}
                    className={cn(
                      "border-b border-border last:border-0",
                      !c.activo && "opacity-50",
                      i % 2 === 1 && "bg-muted/30",
                    )}
                  >
                    <td className="px-3 py-2.5 font-medium" style={{ minWidth: "160px" }}>
                      <div className="flex max-w-[280px] items-center gap-2">
                        <span className="min-w-0 truncate">{c.nombre}</span>
                        {!c.activo && <span className="etiqueta shrink-0 text-xs text-muted-foreground font-medium">Inactivo</span>}
                      </div>
                    </td>
                    <td className="cli-col-tel px-3 py-2.5 text-muted-foreground" style={{ whiteSpace: "nowrap" }}>
                      {c.telefono ?? "—"}
                    </td>
                    <td className="px-3 py-2.5 text-right" style={{ whiteSpace: "nowrap" }}>
                      <span className={cn("etiqueta tabular-nums font-medium", c.saldo > 0 && "text-amber-text")}>
                        {formatPeso(c.saldo)}
                      </span>
                    </td>
                    <td className="cli-col-limite px-3 py-2.5 text-right" style={{ whiteSpace: "nowrap" }}>
                      <span className={cn("etiqueta tabular-nums text-muted-foreground", sobreLimite && "text-destructive")}>
                        {c.limite_credito != null ? formatPeso(c.limite_credito) : "—"}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-right" style={{ whiteSpace: "nowrap" }}>
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => abrirEdicion(c)}
                          aria-label={`Editar ${c.nombre}`}
                          title="Editar"
                          className="flex size-11 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent"
                        >
                          <Pencil className="size-4" />
                        </button>
                        <Link
                          href={`/clientes/${c.cliente_id}`}
                          aria-label={`Estado de cuenta de ${c.nombre}`}
                          title="Estado de cuenta"
                          className="flex h-11 items-center gap-1.5 rounded-md border border-border px-3 text-xs text-muted-foreground transition-colors hover:bg-accent"
                        >
                          Estado de cuenta
                          <ArrowRight className="size-3.5" />
                        </Link>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
        {filtrados.length > visibles && (
          <div className="flex justify-center border-t border-border p-3">
            <Button variant="outline" onClick={() => setVisibles((v) => v + PAGINA)} className="h-11">
              Mostrar más ({filtrados.length - visibles} restantes)
            </Button>
          </div>
        )}
      </div>
    </>
  );
}
