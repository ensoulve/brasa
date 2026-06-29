import type { NextConfig } from "next";
import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";

const nextConfig: NextConfig = {
  // Este repo es la raíz del proyecto; fija el root para que Turbopack no se
  // confunda con el lockfile del repo del sitio web (que está más arriba).
  turbopack: { root: import.meta.dirname },
};

export default nextConfig;

// Habilita getCloudflareContext() durante `next dev` (OpenNext/Cloudflare).
initOpenNextCloudflareForDev();
