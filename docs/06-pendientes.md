# 06 · Pendientes y supuestos

Decisiones que todavía no tomó Elias. Claude Code no las resuelve por su cuenta: cuando una fase dependa de alguna, pregunta antes de avanzar. Al decidir, se mueve la fila a `01-producto.md` o `02-arquitectura.md` y se borra de acá.

## Decisiones abiertas

| #   | Tema                         | Opción A (recomendada) | Opción B                                             | Se necesita en                    |
| --- | ---------------------------- | ---------------------- | ---------------------------------------------------- | --------------------------------- |
| 1   | Nombre del sistema y dominio | Lo define Elias        | Lo define Elias                                      | Fase 0 (textos), Fase 7 (dominio) |
| 8   | Modelo de cobro al negocio   | Abono mensual único    | Planes según cantidad de usuarios o productos        | Fase 7                            |
| 9   | Gráficos                     | Recharts               | Otra librería que proponga Claude Code con su motivo | Fase 6                            |

Notas:

## Preguntas sin responder

1. **"Consumos" y "productividad".** Elias las nombró como métricas. Falta definir qué miden. Supuesto actual: "consumos" es la salida de stock por producto y período, y "productividad" son las ventas por vendedor y por hora. Confirmar.
2. **Plazo.** ¿Hay una fecha objetivo para la primera demo? ¿Cuántas horas por semana hay disponibles?
3. **Precio.** ¿Cuánto se piensa cobrar de abono? Sirve para decidir cuánto se puede gastar en hosting por negocio.
4. **Límites por negocio.** ¿Cantidad máxima de usuarios o de productos?
5. **Rubro del primer negocio.** Cuando aparezca, revisar si sus productos entran en "por unidad con código".

## Supuestos que tomó el plan

Si alguno no es correcto, se corrige antes de la fase indicada.

| Supuesto                                                                                                      | Fase                              |
| ------------------------------------------------------------------------------------------------------------- | --------------------------------- |
| Hawken puede ver y modificar datos de cualquier negocio en modo soporte, y cada entrada queda en la auditoría | Posterior (no entra en la Fase 1) |
| El vendedor ve cantidades exactas de stock, pero nunca costos                                                 | 2                                 |
| El vendedor puede crear clientes, pero no cambiar su límite de fiado                                          | 5                                 |
| Las promociones no se acumulan entre sí; se aplica la más conveniente para el cliente                         | 5                                 |

## Riesgos a tener presentes

- **Fiscal.** Un sistema de caja sin factura electrónica no reemplaza la obligación del negocio de facturar. Conviene decírselo a cada cliente por escrito en la propuesta.
- **Dependencia de internet.** Si se corta la conexión, el local no puede cobrar con el sistema. Hay que acordar con cada negocio qué hace en ese caso (por ejemplo, anotar y cargar después).
- **Responsabilidad por los datos.** Al estar todos los negocios en una plataforma, una falla de aislamiento o una pérdida de datos afecta a todos. Por eso las pruebas de aislamiento y la restauración de copias son criterios de cierre, no extras.
- **Sin negocio piloto.** El plan se validó solo con supuestos. Lo antes posible conviene mostrarle la caja a un comerciante real, idealmente al terminar la Fase 4.
