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
  precio: number | null; // centavos (entero exacto)
  costo: number | null;  // centavos
  activo: boolean;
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
