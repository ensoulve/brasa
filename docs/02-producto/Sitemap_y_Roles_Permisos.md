# ENSOULVE Brasa — Inventario de Pantallas (Sitemap) y Matriz de Roles/Permisos

*Documento de planeación. Fecha: 25 de junio de 2026.*
**Base:** `ENSOULVE_Especificacion_Funcional.md`, `PRD_ENSOULVE_Brasa.md`. Prioridad: **P0** = MVP (Fase 1), **P1** = Fase 2, **P2** = Fase 3.

---

## 1. Inventario completo de pantallas (por módulo)

### A. Acceso y turno
| Pantalla | Prioridad |
|---|---|
| Login (usuario/contraseña) y acceso rápido por **PIN/biometría** | P0 |
| Apertura de turno (fondo de caja) | P0 |
| Cambio de contraseña / alta de PIN | P0 |
| Selección de estación/caja | P0 |

### B. Ventas — comedor
| Pantalla | Prioridad |
|---|---|
| **Mapa de mesas** (por área, estados, tiempos) | P0 |
| **Captura de orden** (grupos → productos → cantidad) | P0 |
| **Modificadores y comentarios** | P0 |
| Opciones de cuenta: **dividir, juntar, transferir, cambiar mesero** | P0 |
| Descuentos / cancelaciones / cortesías (con autorización) | P0 |
| Propina (cargo a la cuenta) | P0 |
| **Cobro / formas de pago** (efectivo, tarjeta, transferencia, combinado) | P0 |
| Imprimir/reimprimir nota de consumo | P0 |

### C. Ventas — rápido y domicilio
| Pantalla | Prioridad |
|---|---|
| **Servicio rápido / mostrador** (sin mesa, fila numerada) | P0 |
| **Servicio a domicilio** (captura cliente, dirección, zona, repartidor) | P0 |
| **Central de Pedidos (Call Center)** + tablero de pedidos del día | P0 |

### D. Cocina y comandero
| Pantalla | Prioridad |
|---|---|
| **Comandero móvil** (capturar en cel/tablet) | P0 |
| **Monitor de cocina (KDS)** (tiempos, marcar listo, enrutar) | P0 |

### E. Caja y cortes
| Pantalla | Prioridad |
|---|---|
| Retiros / depósitos de efectivo | P0 |
| **Corte X** (parcial) | P0 |
| **Corte Z** (cierre de turno) + PDF/WhatsApp | P0 |
| Pago de propinas a meseros | P0 |
| Abrir cajón de dinero | P0 |

### F. Menú digital (cara al cliente)
| Pantalla | Prioridad |
|---|---|
| **Menú QR en mesa** (ver + pedir a la cuenta) | P0 |
| Menú en línea (domicilio/recoger) + carrito | P1 |
| Pago en línea (tarjeta/transferencia/link) | P1 |

### G. Agente de IA de voz
| Pantalla | Prioridad |
|---|---|
| Tablero de llamadas (en vivo + historial + transcripción) | P1 |
| Configuración del agente (voz, horarios, reglas, agotados) | P1 |
| Métricas del agente (conversión, perdidas, escalamientos) | P1/P2 |

### H. Back office — catálogos
| Pantalla | Prioridad |
|---|---|
| Productos, grupos, **modificadores**, presentaciones, imágenes | P0 |
| Áreas de venta / áreas de impresión / estaciones / impresoras | P0 |
| Formas de pago, folios/series, impuestos | P0 |
| Mesas y mapa (editor) | P0 |
| Usuarios, **roles y permisos** | P0 |
| Clientes (CRM), colonias, **zonas de domicilio** | P0 |
| Proveedores, comisionistas | P1 |

### I. Inventario y compras
| Pantalla | Prioridad |
|---|---|
| Insumos, unidades, **recetas**, almacenes | P1 |
| Compras, órdenes de compra, **cuentas por pagar** | P1 |
| Movimientos de almacén, traspasos, **mermas** | P1 |
| Inventario físico, **explosión de insumos**, costeo | P1 |

### J. Reportes y monitores
| Pantalla | Prioridad |
|---|---|
| **Tablero del día en vivo** (ventas, top, ticket promedio) | P0 |
| Reportes base (ventas por área/servicio/horario/forma de pago) | P0 |
| Reportes de caja (cortes, retiros, propinas) | P0 |
| Reportes de inventario/costos/CxP | P1 |
| Exportar a Excel/PDF | P0/P1 |

### K. Facturación CFDI
| Pantalla | Prioridad |
|---|---|
| Facturar folio / CFDI global / nota de crédito | P2 |
| **AutoFactura por QR** (cara al cliente) | P2 |
| Datos fiscales del cliente / CSD | P2 |

### L. Fidelización, reservaciones, encuestas
| Pantalla | Prioridad |
|---|---|
| Monederos / gift cards / bonificaciones | P1 |
| Reservaciones | P1 |
| Encuestas de satisfacción | P1 |

### M. Administración del sistema
| Pantalla | Prioridad |
|---|---|
| Configuración general (datos empresa, propinas, nomenclatura) | P0 |
| Respaldos (automáticos) y restauración | P0 |
| **Bitácora** (quién hizo qué) | P0 |
| Herramientas admin (recosteo, corregir turnos) | P1 |
| Soporte / info del sistema | P0 |

### N. Paneles especiales
| Pantalla | Prioridad |
|---|---|
| **Panel del dueño (móvil)**: ventas/cortes/top desde el cel | P0 |
| **Panel del operador ENSOULVE**: alta de tenant, carga de menú, multi-tenant | P0 |

**Conteo aproximado:** ~50 pantallas; **~30 son P0 (MVP)**.

---

## 2. Matriz de roles × permisos

Roles: **Caj**=Cajero · **Mes**=Mesero · **Coc**=Cocina · **Rep**=Repartidor · **Ger**=Gerente · **Adm**=Admin (del restaurante) · **Due**=Dueño · **Ops**=Operador ENSOULVE.
✅ permitido · 🔐 requiere autorización (PIN/biometría de superior) · — sin acceso.

| Permiso | Caj | Mes | Coc | Rep | Ger | Adm | Due | Ops |
|---|---|---|---|---|---|---|---|---|
| Abrir/cerrar turno | ✅ | — | — | — | ✅ | ✅ | ✅ | — |
| Capturar orden / enviar comanda | ✅ | ✅ | — | — | ✅ | ✅ | ✅ | — |
| Ver mapa de mesas | ✅ | ✅ | — | — | ✅ | ✅ | ✅ | — |
| Dividir/juntar/transferir cuenta | ✅ | ✅ | — | — | ✅ | ✅ | ✅ | — |
| **Cobrar** | ✅ | 🔐 | — | — | ✅ | ✅ | ✅ | — |
| **Descuento / cancelación / cortesía** | 🔐 | 🔐 | — | — | ✅ | ✅ | ✅ | — |
| Corte X | ✅ | — | — | — | ✅ | ✅ | ✅ | — |
| **Corte Z / cierre** | 🔐 | — | — | — | ✅ | ✅ | ✅ | — |
| Retiros/depósitos de efectivo | 🔐 | — | — | — | ✅ | ✅ | ✅ | — |
| Ver/operar KDS (cocina) | — | — | ✅ | — | ✅ | ✅ | ✅ | — |
| Central de Pedidos / domicilio | ✅ | ✅ | — | — | ✅ | ✅ | ✅ | — |
| Ver/actualizar su pedido (repartidor) | — | — | — | ✅ | ✅ | ✅ | ✅ | — |
| Editar menú / precios / fotos | — | — | — | — | ✅ | ✅ | ✅ | ✅ |
| Inventario / compras / CxP | — | — | — | — | ✅ | ✅ | ✅ | — |
| Ver reportes / tablero | — | — | — | — | ✅ | ✅ | ✅ | — |
| Gestionar usuarios / roles | — | — | — | — | 🔐 | ✅ | ✅ | ✅ |
| Configuración general | — | — | — | — | 🔐 | ✅ | ✅ | ✅ |
| Configurar agente de IA de voz | — | — | — | — | ✅ | ✅ | ✅ | ✅ |
| Facturación CFDI | ✅ | — | — | — | ✅ | ✅ | ✅ | — |
| Bitácora / respaldos | — | — | — | — | ✅ | ✅ | ✅ | ✅ |
| **Alta de restaurante (tenant) / multi-tenant** | — | — | — | — | — | — | — | ✅ |

> **Nota:** los permisos son **configurables por restaurante** (Adm/Dueño ajustan). La matriz es el **default recomendado**. "🔐" implementa el equivalente a la "huella digital" de SR para autorizar acciones sensibles, vía PIN o biometría del dispositivo (WebAuthn).

---

## 3. Notas de diseño
- El **orden de menús replica el de SR** (Ventas, Catálogos, Operaciones, Reportes, Configuración) para familiaridad (Espec. §13).
- Cada pantalla P0 ya tiene mockup o flujo en `Pantallas_Clave_Mockups.html` / `ENSOULVE_Especificacion_Funcional.md`.
- Pantallas cara al cliente (menú QR, AutoFactura) usan **branding del restaurante**, no el de ENSOULVE.

---

## Documentos relacionados
- `PRD_ENSOULVE_Brasa.md` (requisitos/MVP), `ENSOULVE_Especificacion_Funcional.md` (detalle por módulo), `Modelo_de_Datos.md` (entidades de usuarios/roles/permisos).
