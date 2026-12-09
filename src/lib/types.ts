// Tipos compartidos del núcleo (ver docs/03-tecnico/Modelo_de_Datos.md).

export type Familia = "restaurante" | "comercio" | "servicios";
export type RolClave = "cajero" | "dueno_admin";

export type ModulosActivos = Record<string, boolean>;

export interface Tenant {
  id: string;
  nombre: string;
  tipo_negocio: string;
  familia: Familia;
  modulos_activos: ModulosActivos;
}

export interface Sesion {
  id: string;
  email: string | null;
  nombre: string;
  tenant: Tenant;
  roles: RolClave[];
}

// ---- Vertical Comercio (Modelo_de_Datos §12) --------------------------------

// Nivel de precio adicional de un producto (Sprint 9A: mayoreo multi-nivel).
// El precio "normal" NO vive aquí — sigue en Producto.precio (nivel implícito
// "normal"); estos son los niveles extra que el dueño define (menudeo / medio
// mayoreo / mayoreo…). Es CATÁLOGO, no libro financiero: se edita directo por
// PostgREST con RLS por tenant (no SECURITY DEFINER), porque venta_linea
// congela el precio realmente cobrado. `cantidad_minima` nace en 9A pero solo
// la usa 9B (auto por cantidad); en 9A siempre es null.
export interface PrecioNivel {
  id: string;
  nombre: string;               // "medio mayoreo", "mayoreo"…
  precio: number;               // centavos (> 0)
  cantidad_minima: number | null; // 9B — null en 9A
  orden: number;                // orden de despliegue / ciclo del botón en /cobro
}

export interface Producto {
  id: string;
  tenant_id: string;
  codigo_barras: string | null;
  nombre: string;
  marca: string | null;
  presentacion: string | null;
  categoria: string | null;
  unidad_venta: string;
  precio: number | null;       // centavos (entero exacto) — nivel implícito "normal"
  costo: number | null;        // centavos — SOLO para el dueño (llega por costos_productos(); a la cajera siempre null, M1)
  activo: boolean;
  vendido_por: "unidad" | "peso"; // Sprint 6
  existencia: number;          // Sprint 5 — solo se toca vía crear_venta()/ajustar_inventario()
  stock_minimo: number | null; // Sprint 5 — umbral de alerta, editable directo
  niveles: PrecioNivel[];      // Sprint 9A — niveles de precio adicionales (embebido vía PostgREST); [] si no tiene
  created_at: string;
  updated_at: string;
}

// ---- Cobro de mostrador (Sprint 3 · E2) -------------------------------------

export type FormaPago = "efectivo" | "tarjeta" | "transferencia";
export type EstadoVenta = "cobrada" | "cancelada";

export interface Venta {
  id: string;
  tenant_id: string;
  sucursal_id: string | null;
  cajero_id: string | null;
  folio: string;
  estado: EstadoVenta;
  subtotal: number; // centavos
  total: number;    // centavos
  turno_id: string | null;   // Sprint 5 — null si no había turno abierto al momento del cobro
  // true si llegó (sincronización offline tardía) a un turno YA CERRADO: se
  // queda en su turno real, el corte congelado no se reescribe, y el panel del
  // dueño la muestra aparte (20261209000001_turno_del_cajon.sql).
  fuera_de_corte: boolean;
  cliente_id: string | null; // Sprint 7 — a quién se fió (null si no es a crédito)
  created_at: string;
}

export interface VentaLinea {
  id: string;
  venta_id: string;
  tenant_id: string;
  producto_id: string | null;
  nombre: string;
  precio_unitario: number; // centavos
  costo_unitario: number | null; // centavos — congelado al vender (Sprint 8); null en ventas previas a este cambio
  cantidad: number;
  importe: number;         // centavos
  nivel_precio: string;    // Sprint 9A — snapshot del nombre del nivel aplicado ('normal' si fue el precio base)
  created_at: string;
}

export interface Pago {
  id: string;
  venta_id: string;
  tenant_id: string;
  forma: FormaPago;
  monto: number;            // centavos
  recibido: number | null;  // centavos
  cambio: number | null;    // centavos
  created_at: string;
}

// ---- Turnos y corte de caja (Sprint 5 · E4) ---------------------------------

export type EstadoTurno = "abierto" | "cerrado";

export interface Turno {
  id: string;
  tenant_id: string;
  sucursal_id: string | null;
  cajero_id: string | null;
  fondo_inicial: number;              // centavos
  apertura: string;
  cierre: string | null;
  estado: EstadoTurno;
  conteo_efectivo: number | null;     // centavos; solo al cerrar
  efectivo_esperado: number | null;   // centavos; solo al cerrar
  diferencia: number | null;          // centavos; solo al cerrar
  totales_forma_pago: Partial<Record<FormaPago, number>> | null; // centavos; ventas por forma, solo al cerrar
  total_abonos: Partial<Record<FormaPago, number>> | null;       // Sprint 7 — abonos por forma en el turno, solo al cerrar
  total_devoluciones: number | null;                             // Sprint 10A — centavos reembolsados por devoluciones en el turno, solo al cerrar
  total_entradas_caja: number | null;                            // Sprint 13 — entradas de efectivo netas de reversos, solo al cerrar
  total_salidas_caja: number | null;                             // Sprint 13 — salidas de efectivo netas de reversos, solo al cerrar
  created_at: string;
}

// ---- Inventario (Sprint 5 · E5) ---------------------------------------------

// 'devolucion' (Sprint 10A) entra al inventario con cantidad POSITIVA — la
// contraparte del 'venta' (negativo) cuando la mercancía regresa.
export type TipoMovimientoInventario = "venta" | "entrada" | "merma" | "ajuste" | "devolucion";

export interface MovimientoInventario {
  id: string;
  tenant_id: string;
  producto_id: string;
  venta_id: string | null;
  compra_id: string | null; // Sprint 9 — poblado cuando tipo='entrada' viene de una compra
  tipo: TipoMovimientoInventario;
  cantidad: number; // firmado: negativo en venta/merma
  motivo: string | null;
  usuario_id: string | null;
  created_at: string;
}

// ---- Crédito (Sprint 7) -----------------------------------------------------

export interface Cliente {
  id: string;
  tenant_id: string;
  nombre: string;
  telefono: string | null;
  limite_credito: number | null; // centavos; null = sin límite
  activo: boolean;
  created_at: string;
  updated_at: string;
}

// ---- Proveedores y Compras (Sprint 9) ---------------------------------------
// Espejo de Crédito: donde cliente/movimiento_cuenta son cuentas por COBRAR,
// proveedor/compra son cuentas por PAGAR.

export interface Proveedor {
  id: string;
  tenant_id: string;
  nombre: string;
  contacto: string | null;
  telefono: string | null;
  activo: boolean;
  created_at: string;
  updated_at: string;
}

// 'reverso_abono' deshace un abono equivocado (suma de vuelta, como un cargo).
// 'nota_credito' (Sprint 10B) = devolución de una venta a crédito: baja el saldo
// como un abono, pero no es efectivo (no toca el corte).
export type TipoMovimientoCuenta = "cargo" | "abono" | "reverso_abono" | "nota_credito";

// Libro de cuenta inmutable — el saldo se deriva de estos: cargo (+), abono (−),
// reverso_abono (+, deshace el abono), nota_credito (−, devolución a crédito).
export interface MovimientoCuenta {
  id: string;
  tenant_id: string;
  cliente_id: string;
  venta_id: string | null;   // poblado en 'cargo'
  abono_id: string | null;   // reservado; hoy siempre null
  turno_id: string | null;   // turno al que se atribuye (para el corte)
  fuera_de_corte: boolean;   // abono que llegó a un turno ya cerrado (ver Venta.fuera_de_corte)
  tipo: TipoMovimientoCuenta;
  monto: number;             // centavos, siempre > 0 (el signo lo da `tipo`)
  forma: FormaPago | null;   // solo en 'abono'/'reverso_abono'
  cajero_id: string | null;
  idempotencia: string | null;
  revierte_a: string | null; // solo en 'reverso_abono': id del abono que deshace
  created_at: string;
}

// Fila de la vista saldo_cliente (cliente + su saldo actual).
export interface SaldoCliente {
  cliente_id: string;
  tenant_id: string;
  nombre: string;
  telefono: string | null;
  limite_credito: number | null;
  activo: boolean;
  saldo: number; // centavos (cargos − abonos)
}

export type EstadoCompra = "pendiente" | "pagada";

export interface Compra {
  id: string;
  tenant_id: string;
  proveedor_id: string;
  usuario_id: string | null; // quien recibió la mercancía
  estado: EstadoCompra;
  total: number; // centavos
  idempotencia: string;
  created_at: string;
}

export interface CompraLinea {
  id: string;
  compra_id: string;
  tenant_id: string;
  producto_id: string;
  nombre: string;           // snapshot del nombre al momento de comprar
  costo_unitario: number;   // centavos — costo de ESTA compra
  cantidad: number;
  importe: number;          // centavos
  created_at: string;
}

// Fila de la vista saldo_proveedor (proveedor + total pendiente de pago).
export interface SaldoProveedor {
  proveedor_id: string;
  tenant_id: string;
  nombre: string;
  contacto: string | null;
  telefono: string | null;
  activo: boolean;
  saldo: number; // centavos — total en compras con estado 'pendiente'
}

// ---- Devoluciones / cancelación (Sprint 10A) --------------------------------
// Evento compensatorio inmutable: la venta/líneas/pagos NUNCA se editan; una
// devolución es un hecho nuevo que compensa (mismo patrón que reverso_abono).
// Escritura SOLO por registrar_devolucion() (SECURITY DEFINER) — libro de
// dinero/inventario.

export interface Devolucion {
  id: string;
  tenant_id: string;
  venta_id: string;
  turno_id: string | null;   // turno abierto al devolver (el reembolso pega aquí)
  total: number;             // centavos reembolsados (recalculado en el servidor)
  motivo: string | null;
  usuario_id: string | null;
  idempotencia: string | null;
  a_cuenta: boolean;         // Sprint 10B — true = nota de crédito (baja el saldo, no efectivo); false = reembolso en efectivo
  created_at: string;
}

export interface DevolucionLinea {
  id: string;
  devolucion_id: string;
  tenant_id: string;
  venta_linea_id: string;
  producto_id: string | null;
  nombre: string;
  precio_unitario: number;   // centavos — copiado de venta_linea (el realmente cobrado)
  cantidad: number;          // lo devuelto (positivo)
  importe: number;           // centavos = round(precio_unitario * cantidad)
  created_at: string;
}

// ---- Movimientos de caja: entradas / salidas de efectivo (Sprint 13) --------
// Dinero que entra/sale del cajón FUERA de una venta (inyectar cambio, pagar al
// repartidor desde caja, retiro parcial). Evento INMUTABLE: "cancelar" es un
// reverso compensatorio (reverso_entrada/reverso_salida con reverso_de), nunca
// un delete. Escritura SOLO por registrar_movimiento_caja()/
// cancelar_movimiento_caja() (SECURITY DEFINER) — libro de dinero.
export type TipoMovimientoCaja = "entrada" | "salida" | "reverso_entrada" | "reverso_salida";

export interface MovimientoCaja {
  id: string;
  tenant_id: string;
  turno_id: string;           // SIEMPRE dentro de un turno (NOT NULL)
  tipo: TipoMovimientoCaja;
  monto: number;              // centavos, siempre > 0 (el signo lo da `tipo`)
  motivo: string | null;      // libre; obligatorio en 'salida'
  usuario_id: string | null;
  reverso_de: string | null;  // en un reverso: id del movimiento anulado
  idempotencia: string | null;
  created_at: string;
}

// Pantalla principal según la familia del tenant (Plataforma_y_Verticales).
export function pantallaPrincipal(familia: Familia): string {
  switch (familia) {
    case "comercio":
      return "/cobro"; // cobro de mostrador
    case "restaurante":
      return "/cobro"; // (futuro: mapa de mesas)
    default:
      return "/cobro";
  }
}
