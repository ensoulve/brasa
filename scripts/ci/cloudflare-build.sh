#!/usr/bin/env bash
# ============================================================================
# Build de Cloudflare Workers Builds (sustituye a ci.yml + deploy.yml de
# GitHub Actions desde el 18-dic-2026).
#
# Configuración en el panel de Cloudflare (Workers → ensoulve-brasa →
# Settings → Build), conectado a github.com/ensoulve/brasa:
#   Build command:                      bash scripts/ci/cloudflare-build.sh
#   Deploy command (rama main):         npx opennextjs-cloudflare deploy
#   Deploy command (otras ramas / PR):  npx opennextjs-cloudflare upload
# Workers Builds corre `npm ci` antes (detecta package-lock.json) y publica el
# resultado de cada build como check en el PR de GitHub.
#
# Hace las mismas verificaciones que ci.yml, en el mismo orden; si una truena,
# no hay build y por lo tanto no hay deploy (producción se queda como estaba).
# Las variables NEXT_PUBLIC_* vienen de .env.production (son públicas por
# diseño: se inlinean en el JS que baja cualquier navegador).
# ============================================================================
set -euo pipefail

paso() { echo; echo "== $* =="; }

# Versiones del entorno de build, para diagnosticar un fallo desde el log.
echo "node $(node --version) · npm $(npm --version) · $(go version 2>/dev/null || echo 'sin go') · usuario $(id -un) (uid $(id -u))"

paso "Lint (sin advertencias)"
npm run lint -- --max-warnings 0

paso "Tipos (tsc)"
npx tsc --noEmit

paso "Pruebas unitarias"
npm run test:unit

paso "Agente de impresión (go vet + go test)"
(cd agente-go && go vet ./... && go test ./...)

paso "Base de datos (migraciones desde cero + candado del dinero)"
npm run db:test:embebida

paso "Binarios del agente (bucket de R2 + sha256)"
node scripts/agente/bajar-descargas.mjs
node scripts/agente/verificar-descargas.mjs

paso "Build (OpenNext)"
npx opennextjs-cloudflare build
