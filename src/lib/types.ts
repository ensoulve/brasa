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
