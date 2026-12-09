"use client";
// Lista de proveedores (Sprint 9): búsqueda, alta/edición (solo dueño-admin) y
// acceso al detalle (historial de compras + recibir mercancía). El saldo
// viene de la vista saldo_proveedor; se muestra pero no se edita (lo mueven
// registrar_compra/marcar_compra_pagada, vía RPC). Mismo patrón visual que
// ClientesClient.

import { useMemo, useState } from "react";
import Link from "next/link";
import { Truck, Plus, Search, Pencil, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { formatPeso } from "@/lib/catalogo/formato";
import { ProveedorForm, type ProveedorEditable } from "./proveedor-form";
import type { Proveedor, SaldoProveedor } from "@/lib/types";

interface Props {
  proveedoresIniciales: SaldoProveedor[];
  esDueno: boolean;
}

// La lista completa vive en el cliente (la búsqueda filtra sobre todos), pero
// la tabla solo pinta una tajada — mismo patrón que /catalogo (AGENTS.md:
// "No renderices listas largas completas").
const PAGINA = 50;

export function ProveedoresClient({ proveedoresIniciales, esDueno }: Props) {
  const [proveedores, setProveedores] = useState(proveedoresIniciales);
  const [visibles, setVisibles] = useState(PAGINA);
  const [query, setQuery]             = useState("");
  const [mostrarForm, setMostrarForm] = useState(false);
  const [editando, setEditando]       = useState<ProveedorEditable | null>(null);

  const filtrados = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return proveedores;
    return proveedores.filter(
      (p) => p.nombre.toLowerCase().includes(q) || (p.telefono ?? "").includes(q),
    );
  }, [proveedores, query]);

  // crear/actualizar devuelven Proveedor (sin saldo); mezclamos preservando el
  // saldo que ya teníamos (una alta nace en 0).
  function trasGuardar(p: Proveedor) {
    setProveedores((prev) => {
      const existe = prev.find((x) => x.proveedor_id === p.id);
      const fila: SaldoProveedor = {
        proveedor_id: p.id,
        tenant_id: p.tenant_id,
        nombre: p.nombre,
        contacto: p.contacto,
        telefono: p.telefono,
        activo: p.activo,
        saldo: existe?.saldo ?? 0,
      };
      return existe
        ? prev.map((x) => (x.proveedor_id === p.id ? fila : x))
        : [...prev, fila].sort((a, b) => a.nombre.localeCompare(b.nombre));
    });
  }

  function abrirEdicion(p: SaldoProveedor) {
    setMostrarForm(false);
    setEditando({ proveedor_id: p.proveedor_id, nombre: p.nombre, contacto: p.contacto, telefono: p.telefono });
  }

  return (
    <>
      <style>{`
        @media (max-width: 639px) {
          .prov-col-tel { display: none !important; }
        }
      `}</style>

      {(mostrarForm || editando) && (
        <div className="mb-4">
          <ProveedorForm
            proveedor={editando}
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
            autoFocus
            className="h-11 pl-9"
          />
        </div>
        {esDueno && !mostrarForm && !editando && (
          <Button onClick={() => setMostrarForm(true)} className="clay-cta h-11 gap-2">
            <Plus className="size-4" />
            Agregar proveedor
          </Button>
        )}
      </div>

      <div className="clay-panel rounded-xl bg-card" style={{ overflowX: "auto" }}>
        {filtrados.length === 0 ? (
          <div className="py-16">
            <EstadoVacio
              icono={Truck}
              mensaje={query ? "Sin resultados para esa búsqueda." : "Aún no hay proveedores registrados."}
              accion={
                esDueno && !mostrarForm && !query && (
                  <Button variant="outline" onClick={() => setMostrarForm(true)} className="h-11 gap-2">
                    <Plus className="size-4" />
                    Agregar primer proveedor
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
                <th className="prov-col-tel px-3 py-2.5 text-left font-medium text-muted-foreground" style={{ whiteSpace: "nowrap" }}>Teléfono</th>
                <th className="px-3 py-2.5 text-right font-medium text-muted-foreground" style={{ whiteSpace: "nowrap" }}>Debemos</th>
                <th className="px-3 py-2.5 text-right font-medium text-muted-foreground" style={{ whiteSpace: "nowrap" }}>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {filtrados.slice(0, visibles).map((p, i) => (
                <tr
                  key={p.proveedor_id}
                  className={cn(
                    "border-b border-border last:border-0",
                    !p.activo && "opacity-50",
                    i % 2 === 1 && "bg-muted/30",
                  )}
                >
                  <td className="px-3 py-2.5 font-medium" style={{ minWidth: "160px" }}>
                    <div className="flex max-w-[280px] items-center gap-2">
                      <span className="min-w-0 truncate">{p.nombre}</span>
                      {!p.activo && <span className="mono shrink-0 text-[11px] text-muted-foreground uppercase">Inactivo</span>}
                    </div>
                  </td>
                  <td className="prov-col-tel px-3 py-2.5 text-muted-foreground" style={{ whiteSpace: "nowrap" }}>
                    {p.telefono ?? "—"}
                  </td>
                  <td className="px-3 py-2.5 text-right" style={{ whiteSpace: "nowrap" }}>
                    <span className={cn("mono tabular-nums font-medium", p.saldo > 0 && "text-amber-text")}>
                      {formatPeso(p.saldo)}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 text-right" style={{ whiteSpace: "nowrap" }}>
                    <div className="flex items-center justify-end gap-1">
                      {esDueno && (
                        <button
                          type="button"
                          onClick={() => abrirEdicion(p)}
                          aria-label={`Editar ${p.nombre}`}
                          title="Editar"
                          className="flex size-11 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent"
                        >
                          <Pencil className="size-4" />
                        </button>
                      )}
                      <Link
                        href={`/proveedores/${p.proveedor_id}`}
                        aria-label={`Ver detalle de ${p.nombre}`}
                        title="Detalle y recibir mercancía"
                        className="flex h-11 items-center gap-1.5 rounded-md border border-border px-3 text-xs text-muted-foreground transition-colors hover:bg-accent"
                      >
                        Detalle
                        <ArrowRight className="size-3.5" />
                      </Link>
                    </div>
                  </td>
                </tr>
              ))}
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
