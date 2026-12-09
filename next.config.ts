import type { NextConfig } from "next";
import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";

// Encabezados de seguridad para toda respuesta de la app (auditoría 9-dic-2026,
// hallazgo B6). Lo que NO lleva, a propósito:
// - `script-src`/`connect-src`: Next y next-themes meten <script> en línea y la
//   app habla con Supabase y con el agente de impresión (http://127.0.0.1:puerto);
//   una CSP de scripts necesita nonces por petición (render dinámico en todas las
//   rutas) y una lista exacta de orígenes. Se decide aparte, con su prueba en el
//   build de Cloudflare, no a ciegas aquí.
// - `includeSubDomains` en HSTS: no sabemos qué otros subdominios de ensoulve.com
//   existen; con él, cualquiera servido por http dejaría de abrir.
// Si algún día la app se muestra a sí misma en un <iframe> (p. ej. imprimir por
// navegador), cambia `frame-ancestors 'none'`/`DENY` a `'self'`/`SAMEORIGIN`.
// Si se agrega lectura de código de barras con la cámara, abre `camera=(self)`.
const ENCABEZADOS_SEGURIDAD = [
  {
    key: "Content-Security-Policy",
    value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'",
  },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  },
  { key: "Strict-Transport-Security", value: "max-age=31536000" },
];

const nextConfig: NextConfig = {
  // Este repo es la raíz del proyecto; fija el root para que Turbopack no se
  // confunda con el lockfile del repo del sitio web (que está más arriba).
  turbopack: { root: import.meta.dirname },
  // No anunciar el framework en cada respuesta.
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: ENCABEZADOS_SEGURIDAD }];
  },
};

export default nextConfig;

// Habilita getCloudflareContext() durante `next dev` (OpenNext/Cloudflare).
initOpenNextCloudflareForDev();
