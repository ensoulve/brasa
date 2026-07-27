# ENSOULVE Brasa — Glosario

*Cierra la brecha M6. Fecha: 25 de junio de 2026.*
**Para qué:** que todos (Cowork, Code, Abraham, quien entre) usemos los mismos términos. Mezclamos el **vocabulario de Soft Restaurant** (familiaridad) con los términos técnicos del proyecto.

---

## Términos del negocio / restaurante (vocabulario SR)
- **Turno:** periodo de trabajo de un cajero, con apertura (fondo) y cierre.
- **Comanda:** la orden que se manda a cocina/área de impresión.
- **Cuenta:** consumo de una mesa o pedido (productos + total).
- **Folio:** número consecutivo de una venta/cuenta.
- **Corte X:** corte parcial de caja (no cierra el turno).
- **Corte Z:** corte de cierre del turno.
- **Área de venta:** comedor, terraza, barra, para llevar.
- **Área de impresión:** cocina, barra, parrilla (a dónde va la comanda).
- **Modificador:** opción de un producto (con/sin, extra, media orden).
- **Mapa de mesas:** vista de las mesas con su estado.
- **Central de Pedidos:** nuestro call center para domicilio.
- **AutoFactura:** que el cliente genere su propia factura (CFDI) por QR.

## Términos de plataforma / verticales
- **Plataforma:** ENSOULVE Brasa como un todo — sirve a cualquier negocio.
- **Vertical / Familia:** los 3 grandes tipos de POS — **Restaurante**, **Comercio/Mostrador** (retail), **Servicios/Citas**. Cada negocio cae en una.
- **Tipo de negocio / Giro:** lo que el dueño elige al suscribirse (abarrotes, forrajes, restaurante, ferretería, salón…). Se mapea a una familia.
- **Núcleo común:** lo que sirve a todos los giros (cobro, corte, inventario, clientes, reportes, offline, CFDI). El ~70% reutilizable.
- **Módulo:** funcionalidad activable por tenant (mesas, KDS, fiado, peso, citas). Se prende/apaga según el giro.
- **Fiado / Crédito (la "libreta"):** venta a crédito al cliente con saldo y abonos. Clave en abarrotes y forrajes (vertical Comercio).
- **Venta por peso/bulto:** cobrar por kg, gramo, metro, caja o saco (báscula). Abarrotes, forrajes, carnicería, ferretería.

## Términos de producto / proyecto
- **ENSOULVE Brasa:** el producto — **plataforma de punto de venta multi-giro** (primer vertical: restaurante).
- **MVP / MVP-Core:** versión mínima usable (la que pone a Lalo's a operar).
- **Demo Ganador:** demo impresionante para cerrar el trato con Lalo's.
- **P0/P1/P2:** prioridad de requisitos (must / should / future).

## Términos técnicos
- **Multi-tenant:** un solo sistema para muchos restaurantes, aislados.
- **RLS (Row-Level Security):** mecanismo que aísla los datos por tenant.
- **PWA:** app web que corre en cualquier dispositivo y funciona offline.
- **Offline / sync:** operar sin internet y sincronizar al volver.
- **RPO / RTO:** pérdida máxima de datos / tiempo máximo de recuperación.
- **Puente de impresión:** componente local que manda trabajos a impresoras ESC-POS.
- **ESC-POS:** lenguaje estándar de impresoras térmicas.
- **PAC:** Proveedor Autorizado de Certificación (timbra los CFDI). El nuestro: Facturapi.
- **CFDI:** factura electrónica válida ante el SAT.
- **ConversationRelay:** servicio de Twilio para la voz de la IA (STT/TTS).
- **STT / TTS:** voz→texto / texto→voz.
- **Adaptador:** capa que aísla un proveedor externo (PAC, voz, pagos) para poder cambiarlo.

## Términos legales
- **LFPDPPP:** Ley Federal de Protección de Datos Personales en Posesión de los Particulares (vigente: 2025).
- **Responsable / Encargado:** dueño de los datos (el restaurante) / quien los procesa por su cuenta (ENSOULVE).
- **Derechos ARCO:** Acceso, Rectificación, Cancelación, Oposición.
- **SLA:** Acuerdo de Nivel de Servicio.

## El equipo
- **Cowork:** Claude Cowork — cerebro/arquitecto (planea, documenta).
- **Code:** Claude Code — desarrollador.
- **PM:** Abraham — project manager y conexión con el mundo real.

---

## Documentos relacionados
[README](../README.md) · [ESTADO_DEL_PROYECTO.md](ESTADO_DEL_PROYECTO.md)
