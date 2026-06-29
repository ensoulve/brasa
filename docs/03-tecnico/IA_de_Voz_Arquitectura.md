# ENSOULVE Brasa — Arquitectura del Agente de IA de Voz

**Una IA que contesta el teléfono del restaurante 24/7 y toma pedidos de domicilio sola.**
*Documento técnico de planeación. Fecha: 25 de junio de 2026.*
**Base:** `ENSOULVE_Especificacion_Funcional.md` §11.2, `Arquitectura_Tecnica.md`. Diseñado con la skill `twilio-ai-agent-architect`.

---

## 1. Qué queremos (resumen del caso)

- **Resultado:** servicio autónomo de **toma de pedidos de domicilio por teléfono** (conversational commerce), en **español de México**, 24/7.
- **Canales:** **voz** (la llamada) como principal + **WhatsApp** para confirmación y estados del pedido.
- **Memoria del cliente:** **sí** — al entrar la llamada, identifica al cliente **por su número** y trae nombre, dirección y pedidos frecuentes (es el **mismo CRM** del sistema).
- **Supervisión/analítica en tiempo real:** **no** en v1 (se agrega después para métricas/QA).
- **Escalamiento a humano:** **sí** — cuando se complica (reclamo, algo fuera de menú), pasa la llamada a una persona / a la Central de Pedidos.

→ En la "escalera de capacidades" de Twilio, esto es **Nivel 2 (Voz + Memoria de cliente)** con **escalamiento simple a humano**. El Nivel 3 (inteligencia en tiempo real) y métricas avanzadas se suman en **P2/Fase 3**.

---

## 2. Arquitectura recomendada

**Voz gestionada con Twilio ConversationRelay** (STT/TTS manejado por Twilio) conectada por **WebSocket** a nuestro **backend (servidor del agente)**, que orquesta un **LLM con herramientas** que consultan y escriben en el sistema ENSOULVE Brasa (menú, CRM, pedidos).

```
  Cliente llama al número de Lalo's (669…)
        │
        ▼
  Twilio Voz ──(ConversationRelay: STT/TTS español MX)── WebSocket ──► Servidor del Agente (ENSOULVE)
        │                                                                  │
        │                                                                  ├─ LLM (conversación)
        │                                                                  ├─ Herramientas → API ENSOULVE Brasa:
        │                                                                  │     • identificarCliente(telefono)  → CRM
        │                                                                  │     • consultarMenu() / disponibilidad()
        │                                                                  │     • calcularEnvio(direccion) → zona/cargo
        │                                                                  │     • crearPedido(...) → Central de Pedidos + cocina (KDS) + POS
        │                                                                  │     • escalarAHumano(motivo)
        │                                                                  └─ Memoria de conversación (resumen)
        ▼
  Confirmación y estados por WhatsApp (Twilio Messaging)
```

- **Fast path recomendado:** **Twilio Agent Connect SDK** (Python/TypeScript) — abstrae ConversationRelay + memoria + multicanal; demo en horas. *(Skill: `twilio-agent-connect`.)*
- **Path custom (más control):** WebSocket propio con `twilio-voice-conversation-relay` + `twilio-voice-twiml`.

---

## 3. Identidad y memoria del cliente

- **Identificación por número entrante** (caller ID) → busca en **nuestro CRM** (`cliente`, `direccion`, historial de `pedido_domicilio`). Si existe, saluda por su nombre y ofrece "lo de siempre"; si no, lo da de alta en el flujo.
- **Decisión clave:** la "memoria" vive en **nuestra base de datos** (ya tenemos CRM e historial), no duplicada en Twilio. La IA accede vía la herramienta `identificarCliente`. Opcional: usar **Twilio Conversation Memory** solo para **resúmenes de conversación**; no es necesario en v1.
- **Verificación de número** (línea válida/móvil) opcional con `twilio-lookup-phone-intelligence` para reducir fraude/spam.

---

## 4. Herramientas del agente (function calling)

| Herramienta | Qué hace | Escribe en |
|---|---|---|
| `identificarCliente(telefono)` | Trae nombre, direcciones, pedidos frecuentes | lee CRM |
| `consultarMenu()` / `disponibilidad(item)` | Menú vigente y agotados (mismo catálogo del POS) | lee catálogo |
| `calcularEnvio(direccion)` | Zona y cargo automático | lee zonas |
| `crearPedido(items, direccion, total)` | Crea el pedido **ya capturado** | Central de Pedidos + KDS + POS |
| `confirmarPorWhatsApp(pedido)` | Manda resumen y estados | Twilio Messaging |
| `escalarAHumano(motivo)` | Transfiere la llamada / avisa al operador | Central de Pedidos |

> El pedido que crea la IA entra **al mismo tablero** de la Central de Pedidos (estado *recibido*), idéntico al de un pedido tomado por persona. No es un sistema aparte.

---

## 5. STT/TTS (voz en español de México)

- **STT:** **Deepgram** (baja latencia, soporta español) como predeterminado; **Google** si se necesita cobertura multilingüe.
- **TTS:** **ElevenLabs** para voz natural y cálida (experiencia cara al cliente) o **Google/Amazon Polly** por costo. Para una marca local conviene una **voz natural** (ElevenLabs).
- **Idioma:** español MX en STT y TTS; el set soportado es la **intersección** de ambos proveedores — validar antes de cerrar.
- **Nombre/voz del agente** configurables por restaurante (p. ej. "Lupita").

---

## 6. Escalamiento a humano (v1 simple)

- **Disparadores:** el cliente lo pide, reclamo, algo fuera de menú, o baja confianza del modelo.
- **v1:** **transferir la llamada** a la línea del restaurante / operador de la Central de Pedidos (`<Dial>`), o tomar recado y marcarlo en el tablero.
- **Más adelante (P2):** ruteo fino con **TaskRouter** (`twilio-taskrouter-routing`) y handoff con contexto.
- **Fallback técnico:** si el LLM se cae o tarda, respuesta guion/`action` URL → DTMF o transferencia; nunca dejar al cliente "colgado".

---

## 7. Números, telefonía y disponibilidad

- **Número:** un número local de Mazatlán (**669**) vía Twilio, o **desviar** el número actual del restaurante al de la IA. *(Skill: `twilio-numbers-senders`.)*
- **Horarios:** configurable — la IA contesta **siempre**, o **solo cuando nadie toma** la llamada (desborde de hora pico / fuera de horario).
- **Multi-llamada:** atiende varias llamadas a la vez (ventaja sobre un humano).
- **Producción:** desplegar el WebSocket en infraestructura real (no ngrok), co-ubicado con la región de Twilio para baja latencia; balanceador para redundancia.

---

## 8. Seguridad, privacidad y cumplimiento

- **Pago:** en v1 el domicilio es **contra entrega** → la IA **no captura tarjetas** por voz → **se evita el alcance PCI**. Regla: el LLM **nunca** procesa ni registra números de tarjeta.
- **Privacidad (LFPDPPP):** datos del cliente (nombre, dirección, teléfono) viven en nuestro sistema; **aviso de privacidad** y, si se graba la llamada, **aviso de grabación** al inicio ("esta llamada puede ser atendida por un asistente y grabada para mejorar el servicio").
- **Consentimiento:** las llamadas son **entrantes** (el cliente marca), lo que simplifica el cumplimiento vs. llamadas salientes (TCPA aplica a salientes).
- **Datos mínimos:** guardar transcripción/grabación solo lo necesario; retención y borrado configurables.
- **Guardrails Twilio:** `twilio-security-hardening`, `twilio-debugging-observability`, `twilio-reliability-patterns` para producción.

---

## 9. Métricas (tablero del agente)

- Llamadas atendidas, **pedidos creados sin humano (% de autonomía)**, llamadas perdidas (objetivo **0**), escalamientos y su motivo, ticket promedio de pedidos por IA, conversión.
- En **P2**: **Conversation Intelligence** para sentimiento/QA y operadores de cumplimiento.

---

## 10. Plan de entrega (encaja con las fases)

- **Fase 2 — arranque IA de voz:** ConversationRelay + WebSocket + LLM con herramientas (`identificarCliente`, `consultarMenu`, `crearPedido`), STT/TTS español, escalamiento simple, WhatsApp de confirmación. Voz "contesta y toma pedido".
- **Fase 3 — IA de voz completa:** conversación más rica (sugerir extras, manejar modificadores complejos), métricas/Conversation Intelligence, ruteo TaskRouter, afinación de voz y reglas.

**Costo:** los **minutos de telefonía y de voz** (Twilio/STT/TTS/LLM) corren como **consumo del cliente** (igual que los timbres del SAT); el módulo va incluido en la suscripción.

---

## 11. Skills de Twilio a usar (referencia de implementación)

- **Construcción:** `twilio-agent-connect` (fast path) o `twilio-voice-conversation-relay` + `twilio-voice-twiml` (custom).
- **Mensajería:** `twilio-send-message` / `twilio-whatsapp-send-message` (confirmaciones y estados).
- **Número:** `twilio-numbers-senders`, `twilio-account-setup`.
- **Escalamiento (P2):** `twilio-taskrouter-routing`.
- **Calidad/seguridad:** `twilio-security-hardening`, `twilio-debugging-observability`, `twilio-reliability-patterns`.
- **Cumplimiento:** `twilio-compliance-traffic` (consentimiento/grabación), `twilio-call-recordings` (si se graba, con pausa PCI no aplica aquí).

---

## Documentos relacionados
- `ENSOULVE_Especificacion_Funcional.md` §11.2 (módulo IA de voz), `Arquitectura_Tecnica.md`, `Modelo_de_Datos.md` (entidades `llamada_ia`, `config_agente`, `metrica_ia`), `Plan_de_Fases_y_Tiempos.md`.
