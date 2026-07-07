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

export interface Producto {
  id: string;
  tenant_id: string;
  codigo_barras: string | null;
  nombre: string;
  marca: string | null;
  presentacion: string | null;
  categoria: string | null;
  unidad_venta: string;
  precio: number | null;       // centavos (entero exacto)
  costo: number | null;        // centavos
  activo: boolean;
  vendido_por: "unidad" | "peso"; // Sprint 6
  existencia: number;          // Sprint 5 — solo se toca vía crear_venta()/ajustar_inventario()
  stock_minimo: number | null; // Sprint 5 — umbral de alerta, editable directo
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
  turno_id: string | null; // Sprint 5 — null si no había turno abierto al momento del cobro
  created_at: string;
}

export interface VentaLinea {
  id: string;
  venta_id: string;
  tenant_id: string;
  producto_id: string | null;
  nombre: string;
  precio_unitario: number; // centavos
  cantidad: number;
  importe: number;         // centavos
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
  totales_forma_pago: Partial<Record<FormaPago, number>> | null; // centavos; solo al cerrar
  created_at: string;
}

// ---- Inventario (Sprint 5 · E5) ---------------------------------------------

export type TipoMovimientoInventario = "venta" | "entrada" | "merma" | "ajuste";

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
