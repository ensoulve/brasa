# ENSOULVE Brasa — Detalles de Operación (fiscal, runbooks, capacitación)

*Cierra las brechas menores M1 (IVA/fiscal), M3 (runbooks) y M4 (capacitación). Fecha: 25 de junio de 2026.*

---

## 1. Configuración fiscal / IVA (M1)
- **Alimentos preparados para consumo** (como la birria, en lugar o para llevar) están **gravados a la tasa general de IVA del 16%** en México. El sistema debe permitir configurar la(s) **tasa(s) de impuesto** por producto.
- **Configurable por restaurante:** tasa de IVA, si los precios se manejan **con IVA incluido** o **más IVA**, y manejo de **IEPS** si algún producto lo requiere (ej. ciertas bebidas).
- En el **ticket** se muestra el desglose o la leyenda "IVA incluido" según se configure.
- La **facturación CFDI** (Fase 3, vía Facturapi) toma estas tasas. Confirmar el tratamiento exacto con el contador del cliente al facturar.
- *(Esto es configuración del sistema, no asesoría fiscal; el cliente valida con su contador.)*

## 2. Runbooks — qué hacer cuando algo falla (M3)
Guías rápidas de acción para soporte (complementan el plan de incidentes de [../03-tecnico/Confiabilidad_y_Soporte.md](../03-tecnico/Confiabilidad_y_Soporte.md) §9):

| Falla | Acción inmediata |
|---|---|
| **No imprime la comanda** | Verificar impresora encendida/papel/red → reiniciar puente de impresión → mientras, usar **KDS en pantalla**. |
| **No hay internet** | Confirmar que opera en **modo offline** (banda visible); seguir vendiendo; sincroniza al volver. |
| **No cobra / error al cerrar cuenta** | Revisar conexión; reintentar; si persiste, cobrar y registrar manualmente y reportar (crítica). |
| **IA de voz caída** | Las llamadas se **transfieren a una persona** automáticamente; avisar a Abraham. |
| **Pasarela de pago caída** | Cambiar a **contra entrega / efectivo**. |
| **Pérdida de datos** | Restaurar por **PITR** (RTO ≤ 1 h); avisar al cliente con honestidad. |
| **Sospecha de fraude** | Revisar bitácora (quién canceló/descontó); cambiar permisos/PIN. |

> Cada runbook se afina con la experiencia real; se documentan nuevos casos conforme aparezcan.

## 3. Materiales de capacitación (M4)
Para que el equipo del restaurante **no batalle** y el soporte baje:
- **Guía rápida ilustrada** (1–2 páginas) por rol: cajero (cobrar, corte), mesero (mesas, comanda), cocina (KDS).
- **Video corto** de los flujos más usados (opcional, alto valor).
- **Sesión de capacitación** presencial de ~1 hora en el onboarding (ver [Operacion_GTM_QA_Riesgos.md](Operacion_GTM_QA_Riesgos.md) §1).
- **FAQ** de dudas comunes (autoservicio).
- Pensados para personal de cualquier edad; lenguaje sencillo, con capturas reales del sistema.

*(Se producen cerca del go-live, en la Etapa 6 de la [../00-equipo/Hoja_de_Ruta.md](../00-equipo/Hoja_de_Ruta.md).)*

---

## Documentos relacionados
[Operacion_GTM_QA_Riesgos.md](Operacion_GTM_QA_Riesgos.md) · [../03-tecnico/Confiabilidad_y_Soporte.md](../03-tecnico/Confiabilidad_y_Soporte.md) · [../00-equipo/Hoja_de_Ruta.md](../00-equipo/Hoja_de_Ruta.md) · [../01-negocio/Lista_de_Precios.md](../01-negocio/Lista_de_Precios.md)
