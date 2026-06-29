# ENSOULVE Brasa — Revisión de Calidad de la Planeación

*Fecha: 25 de junio de 2026.* Hecha con la skill `legal:compliance-check` (cumplimiento) + auditoría de consistencia manual.
**Para qué:** cerrar la planeación con confianza — buscar contradicciones y revisar el cumplimiento legal, no "leer bonito".

> **Veredicto: ✅ Planeación sólida y coherente.** Se encontraron y **corrigieron** inconsistencias menores. No hay contradicciones abiertas ni huecos críticos. Lo que falta ya **no es planeación**, son decisiones del mundo real.

---

## PARTE 1 — Auditoría de consistencia (qué se revisó y se arregló)

Se revisaron los 40 documentos cruzando números y decisiones clave. Hallazgos:

| # | Inconsistencia encontrada | Estado |
|---|---|---|
| 1 | **Precio estándar con dos rangos** ($1,300–1,600 en Estrategia vs $1,390–1,590 en Lista de Precios) | ✅ Corregido — `Lista_de_Precios.md` es la fuente única; Estrategia ahora la referencia |
| 2 | **Esquema viejo de dos planes ($790/$1,090)** en la investigación de SR, contradice "un solo plan" | ✅ Corregido — marcado como histórico superado |
| 3 | **Cronograma:** plan de fases viejo ("6.5–7 meses, semana 12") vs. nueva estrategia "velocidad IA" | ✅ Reconciliado — el plan de fases es **alcance/orden**; el **cronograma vigente** vive en Estrategia/Equipo (demo primero, velocidad IA) |
| 4 | **Economía unitaria** calculada solo con $1,090 (precio de Lalo's), sin aclarar margen del estándar | ✅ Corregido — nota: estándar paga más → mejor margen |

**Conclusión de consistencia:** los cuatro hallazgos eran **de coherencia, no de fondo** (ninguna decisión estaba mal; solo desalineada entre docs). Ya quedaron alineados con fuente única de verdad y enlaces.

---

## PARTE 2 — Compliance Check (cumplimiento legal, México)

### Resumen
**Proceder con condiciones.** El modelo es viable legalmente en México; hay condiciones a cumplir **antes del go-live** y antes de escalar a más clientes. Nada es bloqueante para planear o construir el demo.

### Regulaciones aplicables
| Regulación | Relevancia | Requisito clave | Estado |
|---|---|---|---|
| **LFPDPPP (2025)** | Datos de clientes del restaurante (CRM, voz) | Aviso de privacidad, encargado de datos, ARCO, aviso de grabación | **Borradores listos** (`05-legal/`); activar en go-live |
| **Código Fiscal (CFF)** | Facturar la suscripción y CFDI de clientes | CFDI vía PAC (Facturapi) | Planeado (Fase 3) |
| **LFPC / PROFECO** | Menú y pedidos en línea al consumidor | Precios claros, condiciones de compra, cancelación | **Pendiente:** agregar términos del menú en línea (Fase 2) |
| **PCI DSS** | Pagos con tarjeta | v1 **no capta tarjetas** (contra entrega) → fuera de alcance | ✅ Cubierto |
| **Telecom / IFT** | Número y grabación de la IA de voz | Provisión de número + **aviso de grabación** | Planeado (con anticipación) |

### Riesgos y mitigación
| Riesgo | Severidad | Mitigación |
|---|---|---|
| Operar sin contratos revisados por abogado | Media | Borradores sólidos (base LFPDPPP 2025); Lalo's es de confianza; **revisión legal antes del cliente #2** (cuando haya presupuesto) |
| Brecha de datos | Media | Plan de incidentes + notificación al responsable (ver `03-tecnico/Seguridad_y_Cumplimiento.md`) |
| Falta de consentimiento de grabación (IA voz) | Media | **Aviso de grabación al inicio** de cada llamada (documentado en diseño conversacional) |
| Pedidos en línea sin términos al consumidor | Baja | Agregar términos/condiciones antes de activar el menú en línea (Fase 2) |

### Acciones recomendadas (en orden)
1. **Activar el aviso de privacidad** del restaurante en el go-live (plantilla lista).
2. **Configurar el aviso de grabación** en el agente de IA de voz antes de encenderlo.
3. **Agregar términos del menú en línea** (consumidor) antes de la Fase 2.
4. **Revisión legal profesional** antes de vender al segundo cliente (cuando haya presupuesto) — los borradores ya dejan el 80% hecho.

> *La skill de compliance viene orientada a GDPR/EE.UU.; aquí se aplicó su **método** con la **ley mexicana vigente** (LFPDPPP 2025, CFF, LFPC). No sustituye asesoría legal profesional.*

---

## PARTE 3 — Sobre "que sea perfecto"

Honestidad de equipo: **la planeación ya está en un punto muy sólido** — más completa que la de muchos productos que sí salen al mercado. Las inconsistencias que había eran de coherencia entre documentos (normal al escribir por partes) y **ya se corrigieron**.

El siguiente nivel de "perfecto" **no se alcanza con otra ronda de revisión de documentos** — se alcanza **construyendo el demo y poniéndolo frente a Lalo's.** Ahí es donde la realidad nos dirá qué ajustar. Seguir revisando papeles indefinidamente retrasa justo lo que da la certeza: ver el producto funcionando.

**Recomendación:** dar por **cerrada la Etapa 1 (Planeación)** y pasar a la Etapa 2 (decisión técnica) y Etapa 3 (Demo Ganador).

---

## Documentos relacionados
[Analisis_de_Brechas.md](Analisis_de_Brechas.md) · [ESTADO_DEL_PROYECTO.md](ESTADO_DEL_PROYECTO.md) · [../00-equipo/Hoja_de_Ruta.md](../00-equipo/Hoja_de_Ruta.md) · [../05-legal/](../05-legal/Marco_Legal.md)
