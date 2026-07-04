# ENSOULVE Brasa — Hardware, Periféricos, Impresión y Telefonía

*Cierra las brechas I1 (hardware), I2 (formatos de impresión), M7 (telefonía) y parte de M2 (specs de dispositivos). Fecha: 25 de junio de 2026.*
**Para qué:** qué necesita el restaurante para operar, y cómo imprimimos. "Corre en lo que ya tienes" necesita una lista real.

---

## 1. Dispositivos (lo que pone el cliente)

| Equipo | Mínimo recomendado | Nota |
|---|---|---|
| **Caja** | Tablet (iPad/Android 10+) o PC con navegador moderno | Pantalla ≥ 10"; táctil ideal |
| **Comandero (mesero)** | Su **celular** (iPhone/Android) o tablet | Corre en navegador, sin instalar app |
| **KDS (cocina)** | Cualquier **pantalla** con navegador (tablet/monitor/TV con mini-PC) | Legible de lejos; resistente a calor/grasa |
| **Panel dueño** | Su celular | Desde cualquier lado |
| **Red** | **WiFi estable**, idealmente dedicada al negocio | Clave para tiempo real e impresión |

> Ventaja vs. Soft Restaurant: **no se necesita un servidor Windows** ni equipos específicos; corre en lo que ya tienen, incluido **iPhone/iPad** (donde el comandero de SR no funciona).

---

## 2. Impresoras y periféricos compatibles

**Impresoras térmicas (ESC-POS), 80mm (tickets y comandas):**
- **Epson** serie TM (TM-T20III, **TM-m30** —compacta, USB/Ethernet/WiFi—, TM-T88).
- **Star Micronics** (TSP100, TSP650).
- Genéricas ESC-POS de 80mm con **Ethernet/WiFi** (preferible a solo USB para la nube).
- **58mm** sirve para tickets simples; **80mm** recomendado para comandas de cocina.

**Cajón de dinero:** estándar, se conecta a la impresora de tickets por **RJ11/RJ12** (la impresora lo abre con un pulso al cobrar).

**Otros (opcionales):** lector de código de barras USB/Bluetooth; báscula (si venden por peso, como birria por kilo) — a evaluar.

**Recomendación de compra:** una **Epson TM-m30** (Ethernet/WiFi, 80mm) + cajón compatible es un combo confiable y común en México. Confirmar modelos al momento de la instalación.

---

## 3. Cómo imprimimos desde la nube (puente de impresión)

La nube **no imprime directo** a una térmica. **Arquitectura completa y decidida: [Arquitectura_de_Impresion.md](Arquitectura_de_Impresion.md)** (agente local propio + fallback por navegador). Resumen:
- **Agente de impresión local (decidido, app de escritorio propia en Node):** corre en la PC del mostrador, escucha en **loopback `127.0.0.1`** (esquiva el Local Network Access de Chrome) y manda **ESC-POS** por **USB** (spooler RAW de Windows) o **red** (TCP:9100), con **cajón** e impresión **silenciosa**.
- **Fallback por navegador** (`window.print`, ticket 58/80 mm) para quien no quiera instalar nada — funciona con cualquier impresora con driver.
- **Impresoras de red (Ethernet/WiFi)** simplifican: el agente les habla por IP en la red local.
- **Ruteo por área:** cada comanda va a su **área de impresión** (cocina, barra, parrilla) — igual que SR.

---

## 4. Formatos de impresión (plantillas)

### 4.1 Ticket de venta (cliente)
```
        [LOGO / NOMBRE RESTAURANTE]
        [Dirección · RFC · Tel]
   ------------------------------------
   Folio: A-1042      Mesa 4   14:38
   Cajero: Beto
   ------------------------------------
   2  Birria de res            240.00
   1  Quesabirria              130.00
   3  Consomé                   90.00
   ------------------------------------
   Subtotal                    460.00
   (IVA incluido si aplica)
   TOTAL                       460.00
   Efectivo                    500.00
   Cambio                       40.00
   ------------------------------------
   ¡Gracias por su compra!
   [QR de AutoFactura]   (Fase 3)
   [QR/®link de menú digital]
```

### 4.2 Comanda de cocina (producción)
```
   *** COCINA ***        14:38
   Mesa 4 · Mesero: Laura
   ------------------------------------
   2  Birria de res
        + extra consomé
   1  Quesabirria
        sin cebolla
   ------------------------------------
   #Folio A-1042
```
- **Grande y claro** (cocina lee de lejos). Solo lo que esa área prepara.
- Marca **modificadores y comentarios** visibles.

### 4.3 Corte de caja (X/Z)
- Encabezado (turno, cajero, fecha/hora), **totales por forma de pago**, ventas, retiros/depósitos, **faltante/sobrante**, y total. También disponible en **PDF por WhatsApp/correo**.

> Todas las plantillas usan el **branding del restaurante** (ver [../02-producto/Sistema_de_Diseno.md](../02-producto/Sistema_de_Diseno.md) §7).

---

## 5. Telefonía y números (para la IA de voz) — cierra M7
- **Número:** se contrata un **número local de Mazatlán (669)** con el proveedor de voz (Twilio), **o** se **desvía** el número actual del restaurante hacia la IA.
- **Trámite con anticipación:** la provisión/portabilidad y los registros de telefonía **tardan**; iniciarlos antes de la fase de IA de voz.
- **Detalle:** [IA_de_Voz_Arquitectura.md](IA_de_Voz_Arquitectura.md) §7 y [Plan_de_Integraciones.md](Plan_de_Integraciones.md).

---

## 6. Checklist de hardware para el onboarding de un restaurante
- [ ] Tablet/PC para caja con navegador actualizado.
- [ ] Celulares de meseros con navegador.
- [ ] Pantalla para KDS.
- [ ] Impresora(s) térmica(s) ESC-POS 80mm (Ethernet/WiFi) por área.
- [ ] Cajón de dinero compatible.
- [ ] WiFi estable (probar cobertura en cocina y caja).
- [ ] Equipo para el **puente de impresión** (si las impresoras no son de red).
- [ ] (IA de voz) número telefónico definido.

---

## Documentos relacionados
[Arquitectura_Tecnica.md](Arquitectura_Tecnica.md) · [Plan_de_Integraciones.md](Plan_de_Integraciones.md) · [IA_de_Voz_Arquitectura.md](IA_de_Voz_Arquitectura.md) · [../02-producto/Sistema_de_Diseno.md](../02-producto/Sistema_de_Diseno.md) · [../06-entrega/Operacion_GTM_QA_Riesgos.md](../06-entrega/Operacion_GTM_QA_Riesgos.md)
