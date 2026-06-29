# ENSOULVE Brasa — Plan de Migración desde Soft Restaurant

*Cierra la brecha I7. Fecha: 25 de junio de 2026.*
**Para qué:** mover a un restaurante de Soft Restaurant a ENSOULVE Brasa **sin dolor** (parte del gancho de venta: "te movemos sin que batalles").

> Regla: **capturar de cero es la base segura**; **importar de SR es un acelerador si se puede**, pero no se depende de él (Soft Restaurant es local y su base no siempre es accesible).

---

## 1. Qué migramos
| Dato | Fuente | Cómo |
|---|---|---|
| **Menú** (grupos, productos, precios) | SR o carta física/foto | Captura o importación; foto del producto la añadimos |
| **Modificadores** (con/sin, extras) | SR o el dueño | Captura |
| **Áreas e impresoras** | Configuración del local | Captura en instalación |
| **Clientes/CRM y direcciones** | SR (si exporta) o se construye con el uso | Importación si hay; si no, se va llenando |
| **Usuarios y roles** | El dueño | Captura |

**No migramos** historial de ventas fiscales de SR (queda en SR como respaldo del periodo anterior); empezamos limpio con folios nuevos.

## 2. Rutas de migración (en orden de preferencia)
1. **Exportación de SR:** SR permite exportar catálogos (Excel/CSV en algunas versiones). Si el cliente da acceso, **mapeamos** sus columnas a nuestro modelo de datos e importamos.
2. **Captura asistida:** si no hay export, capturamos el menú a partir de su carta/fotos (rápido con el menú de una birria, que no es enorme).
3. **Híbrido:** importamos lo que se pueda y completamos a mano.

## 3. Mapeo de campos (SR → ENSOULVE Brasa)
| Soft Restaurant | ENSOULVE Brasa (ver [../03-tecnico/Modelo_de_Datos.md](../03-tecnico/Modelo_de_Datos.md)) |
|---|---|
| Grupo de productos | `grupo_producto` |
| Producto / precio / clave | `producto` (nombre, precio, clave) |
| Modificadores | `grupo_modificador` + `modificador` |
| Áreas de venta / impresión | `area_venta` / `area_impresion` |
| Clientes / direcciones | `cliente` / `direccion` / `zona` |
| Meseros / usuarios | `usuario` + `rol` |

## 4. Validación post-migración (antes del go-live)
- [ ] Conteo de productos coincide con su menú real.
- [ ] Precios correctos (revisión con el dueño).
- [ ] Modificadores y áreas bien asignados.
- [ ] Prueba de venta completa con su menú real.

## 5. Encaja en la Etapa 0/6
Esto se ejecuta en el **onboarding** (ver [Operacion_GTM_QA_Riesgos.md](Operacion_GTM_QA_Riesgos.md) §1) y en la **Hoja de Ruta** Etapa 6. Para el **Demo Ganador** (Etapa 3) ya cargamos su menú real para impresionar.

---

## Documentos relacionados
[Operacion_GTM_QA_Riesgos.md](Operacion_GTM_QA_Riesgos.md) · [../03-tecnico/Modelo_de_Datos.md](../03-tecnico/Modelo_de_Datos.md) · [../04-investigacion/Investigacion_Soft_Restaurant.md](../04-investigacion/Investigacion_Soft_Restaurant.md) · [../00-equipo/Hoja_de_Ruta.md](../00-equipo/Hoja_de_Ruta.md)
