# ENSOULVE Brasa — Telemetría, Calidad y DevOps

*Cierra I9 (telemetría/analítica de producto) y M5 (pruebas automatizadas, CI, versionado de API). Fecha: 25 de junio de 2026.*

---

## 1. Telemetría de producto (I9)
**Para qué:** saber si el producto **se usa bien** en la realidad, detectar fricción y mejorar — algo que solo se ve con datos reales, no suponiendo.

**Qué medir:**
- **Adopción:** % de meseros/cajeros que operan sin asistencia; uso del menú QR.
- **Velocidad:** tiempo de cobro, tiempo de toma de orden.
- **Errores en producción:** fallos por pantalla, reintentos, errores de sync.
- **Offline:** frecuencia y duración de cortes; ventas salvadas por offline.
- **IA de voz:** llamadas, % de pedidos sin humano, escalamientos.
- **Negocio:** ventas, ticket promedio, crecimiento de domicilio (para el caso de éxito de Lalo's).

**Cómo:**
- **Errores:** Sentry (o similar) para captura de excepciones con contexto.
- **Uso/producto:** eventos a una herramienta de analítica (**Amplitude** está disponible vía plugin) o tabla propia de eventos.
- **Privacidad:** telemetría **anonimizada/agregada**; no mezclar con datos personales de clientes finales.

---

## 2. Calidad / pruebas automatizadas (M5)
- **Unitarias:** lógica de **cobro, cambios, cortes, división de cuenta** (lo que toca dinero) — cobertura alta aquí.
- **Integración:** adaptadores (PAC, voz, pagos, WhatsApp) contra entornos de prueba/sandbox.
- **End-to-end:** flujos completos (abrir mesa → comanda → cobrar → corte) en navegador.
- **Offline:** pruebas específicas de corte de red y sincronización (los casos de [../02-producto/Criterios_de_Aceptacion.md](../02-producto/Criterios_de_Aceptacion.md) §3).
- **Multi-tenant:** prueba de no-fuga entre tenants (RLS).
- **Para releases grandes:** subagente/verificación adicional de los casos críticos.

## 3. CI/CD
- **Integración continua:** correr pruebas en cada cambio antes de mergear.
- **Despliegue continuo** desde Git a staging → producción, con **migraciones de base versionadas**.
- **Ambientes:** dev → staging (datos de prueba) → prod. Nada se prueba primero en prod.

## 4. Versionado de API
- API **versionada** (ej. `/v1/`) para no romper clientes/integraciones al evolucionar.
- Cambios incompatibles → nueva versión; cambios compatibles → dentro de la misma.
- Contratos de los **adaptadores** (PAC, voz, pagos) estables para poder cambiar de proveedor sin romper el resto.

---

## Documentos relacionados
[Arquitectura_Tecnica.md](Arquitectura_Tecnica.md) · [../02-producto/Criterios_de_Aceptacion.md](../02-producto/Criterios_de_Aceptacion.md) · [Confiabilidad_y_Soporte.md](Confiabilidad_y_Soporte.md) · [../06-entrega/Backlog_y_Sprints.md](../06-entrega/Backlog_y_Sprints.md)
