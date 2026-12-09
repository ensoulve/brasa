// Lee la salida de `govulncheck -format json` (stdin) y truena solo si el agente
// LLAMA código vulnerable de un módulo de terceros (auditoría 9-dic-2026, B7).
//
// Por qué no basta el exit code de govulncheck: el agente se compila con Go 1.20
// (último toolchain con Windows 7, ver agente-go/go.mod), que ya no recibe
// parches; sus avisos de la biblioteca estándar son un riesgo conocido y
// aceptado, documentado ahí. Esos se listan como aviso, sin tronar. Lo que sí
// se puede y se debe arreglar es una dependencia (x/crypto, minisign,
// selfupdate…): se sube a una versión que siga compilando con 1.20.
//
// Uso: govulncheck -format json ./... | node scripts/govulncheck-terceros.mjs
import { readFileSync } from "node:fs";

/** govulncheck escribe objetos JSON uno tras otro (no un arreglo). */
export function separarObjetos(texto) {
  const objetos = [];
  let profundidad = 0;
  let inicio = -1;
  let enCadena = false;
  let escape = false;
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (enCadena) {
      if (escape) escape = false;
      else if (c === "\\") escape = true;
      else if (c === '"') enCadena = false;
      continue;
    }
    if (c === '"') enCadena = true;
    else if (c === "{") {
      if (profundidad === 0) inicio = i;
      profundidad++;
    } else if (c === "}") {
      profundidad--;
      if (profundidad === 0) objetos.push(JSON.parse(texto.slice(inicio, i + 1)));
    }
  }
  return objetos;
}

/** Clasifica los hallazgos: llamados de terceros (truena), stdlib y solo importados (aviso). */
export function clasificar(objetos) {
  const terceros = new Map();
  const avisos = new Map();
  for (const o of objetos) {
    const f = o.finding;
    if (!f || !Array.isArray(f.trace) || f.trace.length === 0) continue;
    const origen = f.trace[0];
    const llamado = Boolean(origen.function);
    const clave = `${f.osv} ${origen.module}@${origen.version ?? "?"}`;
    const linea = `${clave} (arreglado en ${f.fixed_version || "sin versión"})`;
    if (origen.module !== "stdlib" && llamado) terceros.set(clave, linea);
    else avisos.set(clave, `${linea}${llamado ? "" : " — importado, no llamado"}`);
  }
  return { terceros: [...terceros.values()], avisos: [...avisos.values()] };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const objetos = separarObjetos(readFileSync(0, "utf8"));
  if (!objetos.some((o) => o.config)) {
    console.error("No llegó salida de govulncheck (¿falló antes de analizar?).");
    process.exit(1);
  }
  const { terceros, avisos } = clasificar(objetos);
  for (const a of avisos) console.log(`aviso: ${a}`);
  if (terceros.length > 0) {
    for (const t of terceros) console.error(`VULNERABLE: ${t}`);
    console.error("El agente llama código vulnerable de una dependencia: súbela (que siga compilando con Go 1.20).");
    process.exit(1);
  }
  console.log(`Sin vulnerabilidades llamadas en dependencias de terceros (${avisos.length} aviso(s)).`);
}
