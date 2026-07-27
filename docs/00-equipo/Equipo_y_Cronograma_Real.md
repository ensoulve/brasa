# ENSOULVE Brasa — Equipo y Cronograma Real

*Cierra la brecha crítica C1. Fecha: 25 de junio de 2026.*
**Esto reemplaza los supuestos de "1–2 devs" del backlog con la realidad de recursos.**

---

## 1. El equipo real

| Quién | Rol | Disponibilidad |
|---|---|---|
| **Abraham (founder, ENSOULVE)** | Producto, decisiones, código (con IA), pruebas, cliente, soporte | **Medio tiempo** (tiene otros proyectos) |
| **Claude Code** | Asistente de desarrollo (escribe/edita código, tests, refactors) | A demanda, multiplica la salida por hora de Abraham |
| **Claude Cowork** | Planeación, documentos, investigación, diseño, coordinación | A demanda |

**No hay** (por ahora) otros desarrolladores, QA dedicado, ni equipo de soporte. **Una sola persona humana**, a medio tiempo, potenciada por IA.

---

## 2. Qué cambia esto (la verdad sin adornos)

**A favor:**
- Claude Code puede **escribir mucho código rápido** (pantallas, CRUD, integraciones repetitivas) → la velocidad **por hora de Abraham** es muy superior a un dev solo.
- La planeación a detalle ya hecha (PRD, modelo de datos, sitemap, arquitectura) **alimenta directo** a Claude Code → menos tiempo perdido decidiendo sobre la marcha.

**El cuello de botella real = las horas de Abraham**, porque solo el humano puede:
- **Decidir** producto y prioridades.
- **Revisar** el código que toca **dinero** (cobro, corte, folios) — esto **no se delega a ciegas**.
- **Probar con hardware físico** (impresoras térmicas, cajón, red del restaurante).
- **Hablar con Lalo's**, capacitar y dar **soporte** (que compite por las mismas horas que el desarrollo).
- **Desplegar** y responder cuando algo falla en producción.

**Conclusión honesta:** con medio tiempo, el **riesgo #1 es que el soporte y los otros proyectos se coman el tiempo de desarrollo.** La IA no arregla eso; solo Abraham puede protegerlo.

---

## 3. Estrategia obligada: MVP más delgado y cliente en el loop

Con un humano a medio tiempo, **no se construye todo el MVP de 14 P0 de un jalón.** Se parte en dos:

### MVP-Core ("opera la mesa") — lo primero que ve Lalo's
Lo mínimo para reemplazar la operación de mesa de Soft Restaurant:
- Acceso/turno · Mapa de mesas · Captura de orden + modificadores · **Cobro** · **Corte X/Z** · Comandero móvil · **KDS** · Catálogos + carga de menú · Reportes base · Multi-tenant + seguridad base · **Offline**.

### MVP-Plus ("opera el domicilio") — enseguida
- **Central de Pedidos / domicilio** · **Menú QR** (pedir en mesa) · Panel del dueño.

> Así Lalo's **empieza a usarlo antes** (en la mesa), nos da feedback real, y el domicilio entra poco después. Construir-probar-ajustar con el cliente **en vivo** es más seguro que entregar todo de golpe.

---

## 4. Cronograma reestimado (medio tiempo + IA)

**Supuesto:** ~10–15 horas/semana efectivas de Abraham, con Claude Code. Rango realista (no optimista):

| Hito | Estimado realista | Nota |
|---|---|---|
| **Cerrar brechas críticas** (C2 confiabilidad, C3 soporte, C4 legal, C5 competidores) + decisiones técnicas (Supabase, etc.) | **2–4 semanas** | Antes de codear producción |
| **MVP-Core** (opera la mesa) | **8–14 semanas** | El grueso; depende mucho de horas reales |
| **MVP-Plus** (domicilio + menú QR) | **+3–5 semanas** | Lalo's ya operando mesa mientras tanto |
| **Fase 2** (inventario, analítica, menú en línea, IA de voz arranque) | **+10–16 semanas** | En vivo, sin frenar |
| **Fase 3** (CFDI, IA de voz completa, reparto) | **+8–12 semanas** | |

**Lectura honesta:** a medio tiempo, **Lalo's operando la mesa en ~3–4 meses** es realista; **producto completo (Fases 2–3) puede tomar 9–14 meses** desde hoy. Si Abraham sube a tiempo completo o entra ayuda, se comprime fuerte.

> **Estas fechas son tentativas y dependen de proteger las horas de desarrollo.** Si una semana el soporte/otros proyectos consumen el tiempo, el cronograma se recorre. Es normal — hay que medir velocidad real tras 2–3 semanas y reajustar.

---

## 5. Cadencia de trabajo recomendada

1. **Bloques protegidos:** apartar horas fijas/semana **solo para construir** (no soporte, no otros proyectos).
2. **Sprints cortos (1–2 semanas)** con UNA meta clara (ver `Backlog_y_Sprints.md`, reordenado a MVP-Core primero).
3. **Claude Code construye, Abraham revisa lo crítico:** todo lo que toca dinero pasa por revisión humana + pruebas.
4. **Demo con Lalo's cada 2–3 semanas** desde que haya algo usable → feedback temprano.
5. **Estado siempre actualizado** en `ESTADO_DEL_PROYECTO.md` para retomar sin perder contexto entre sesiones de Cowork/Code.

---

## 6. Riesgos específicos de "founder solo + medio tiempo"

| Riesgo | Mitigación |
|---|---|
| **Soporte se come el desarrollo** | Bloques protegidos; automatizar onboarding; horario de soporte definido (ver Confiabilidad y Soporte) |
| **Bus factor = 1** (si Abraham se enferma, todo para) | Documentación viva (ya la tenemos); código limpio; considerar un segundo par de manos a futuro |
| **Pérdida de contexto entre sesiones** | `ESTADO_DEL_PROYECTO.md` + `CLAUDE.md` + estos docs; retomar siempre leyéndolos |
| **Revisar código de dinero a las prisas** | Nunca mergear cobro/corte sin pruebas; criterios de aceptación detallados (brecha I3) |
| **Sobre-optimismo de fechas** | Medir velocidad real a las 2–3 semanas y reajustar sin culpa |
| **Hardware solo se prueba en sitio** | Conseguir una impresora térmica de prueba temprano; no dejar la impresión para el final |

---

## 7. Recomendación final

El proyecto **sí es viable** a medio tiempo con IA — pero **solo si se protege el tiempo de desarrollo y se arranca con un MVP-Core delgado** que ponga a Lalo's a operar pronto. La trampa a evitar: intentar entregar todo perfecto de una vez con horas insuficientes. **Mejor poco, en producción, probado, y creciendo con el cliente en el loop.**

> Siguiente paso tras este doc: cerrar C2–C5, hacer la decisión técnica (Supabase vs. propio) y arrancar el **Sprint 1 (Fundación)** con Claude Code.

---

## Documentos relacionados
`Backlog_y_Sprints.md` (reordenar a MVP-Core primero), `Plan_de_Fases_y_Tiempos.md`, `Analisis_de_Brechas.md`, `Confiabilidad_y_Soporte.md`.
