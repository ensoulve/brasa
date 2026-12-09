// Validación del registro con código (9-dic-2026, alta con código). Lógica
// pura, sin imports en tiempo de ejecución, para probarla con `node --test`.
// La base vuelve a validar todo (trigger brasa_alta.alta_con_codigo): esto
// solo da el error en español antes de ir a Supabase.

const ALFABETO = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Igual que brasa_alta.normalizar(): mayúsculas, sin guiones ni espacios.
export function normalizarCodigo(codigo: string): string {
  return codigo.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

// "T" = tienda nueva (dueño), "E" = empleado de una tienda que ya existe.
export function tipoDeCodigo(codigo: string): "tienda" | "empleado" | null {
  const c = normalizarCodigo(codigo);
  if (c.length !== 16 || ![...c.slice(1)].every((l) => ALFABETO.includes(l))) return null;
  if (c[0] === "T") return "tienda";
  if (c[0] === "E") return "empleado";
  return null;
}

export interface DatosRegistro {
  codigo: string;
  tienda: string;
  nombre: string;
  correo: string;
}

// null = se puede intentar; si no, el mensaje para la persona.
export function problemaConRegistro(d: DatosRegistro): string | null {
  const tipo = tipoDeCodigo(d.codigo);
  if (!tipo) return "Revisa el código: son 16 letras y números, empieza con T o con E.";
  if (tipo === "tienda") {
    const tienda = d.tienda.trim();
    if (!tienda || tienda.length > 60) return "Escribe el nombre de la tienda (máximo 60 caracteres).";
  }
  const nombre = d.nombre.trim();
  if (!nombre || nombre.length > 80) return "Escribe tu nombre (máximo 80 caracteres).";
  if (!CORREO.test(d.correo.trim())) return "Escribe un correo válido.";
  return null;
}
