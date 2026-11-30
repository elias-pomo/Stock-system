# 06 · Pendientes y supuestos

Decisiones que todavía no tomó Elias. Claude Code no las resuelve por su cuenta: cuando una fase dependa de alguna, pregunta antes de avanzar. Al decidir, se mueve la fila a `01-producto.md` o `02-arquitectura.md` y se borra de acá.

## Decisiones abiertas

| #   | Tema                         | Opción A (recomendada)                                               | Opción B                                                                                                                      | Se necesita en                    |
| --- | ---------------------------- | -------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | --------------------------------- |
| 1   | Nombre del sistema y dominio | Lo define Elias                                                      | Lo define Elias                                                                                                               | Fase 0 (textos), Fase 7 (dominio) |
| 2   | Identidad visual             | Marca propia y sobria para el producto, con la firma "por Hawken"    | Usar la identidad de Hawken tal cual                                                                                          | Fase 0 (tema), Fase 4 (caja)      |
| 3   | Hosting                      | Vercel en plan pago: es el camino más directo para Next.js           | Cloudflare Workers, donde ya está el dominio de Hawken: más barato, pero requiere un adaptador y más configuración con Prisma | Fase 0                            |
| 4   | Librería de autenticación    | Better Auth                                                          | Auth.js                                                                                                                       | Fase 1                            |
| 5   | Cómo se calcula el costo     | Costo de la última compra                                            | Promedio ponderado de las compras                                                                                             | Fase 3                            |
| 6   | IVA                          | Precios finales con IVA incluido, sin discriminar                    | Guardar la alícuota por producto y discriminar                                                                                | Fase 2                            |
| 7   | Redondeo en efectivo         | Sin redondeo                                                         | Redondeo configurable por negocio (a $10, $50 o $100)                                                                         | Fase 4                            |
| 8   | Modelo de cobro al negocio   | Abono mensual único                                                  | Planes según cantidad de usuarios o productos                                                                                 | Fase 7                            |
| 9   | Gráficos                     | Recharts                                                             | Otra librería que proponga Claude Code con su motivo                                                                          | Fase 6                            |
| 10  | Lectura y escritura de Excel | La librería que proponga Claude Code en la fase, con una alternativa | —                                                                                                                             | Fase 2                            |

Notas:

- **Hosting.** El plan gratuito de Vercel no permite uso comercial, por eso la opción A es el plan pago. Verificar precios y límites vigentes de las dos opciones antes de elegir.
- **Autenticación.** Verificar en la documentación actual de las dos librerías el soporte para email y contraseña, roles y límite de intentos antes de elegir.

## Preguntas sin responder

1. **"Consumos" y "productividad".** Elias las nombró como métricas. Falta definir qué miden. Supuesto actual: "consumos" es la salida de stock por producto y período, y "productividad" son las ventas por vendedor y por hora. Confirmar.
2. **Plazo.** ¿Hay una fecha objetivo para la primera demo? ¿Cuántas horas por semana hay disponibles?
3. **Precio.** ¿Cuánto se piensa cobrar de abono? Sirve para decidir cuánto se puede gastar en hosting por negocio.
4. **Límites por negocio.** ¿Cantidad máxima de usuarios o de productos?
5. **Rubro del primer negocio.** Cuando aparezca, revisar si sus productos entran en "por unidad con código".

## Supuestos que tomó el plan

Si alguno no es correcto, se corrige antes de la fase indicada.

| Supuesto                                                                                                      | Fase |
| ------------------------------------------------------------------------------------------------------------- | ---- |
| Hawken puede ver y modificar datos de cualquier negocio en modo soporte, y cada entrada queda en la auditoría | 1    |
| Hawken no vende ni abre cajas                                                                                 | 1    |
| El admin también puede vender y abrir su propia caja                                                          | 4    |
| El vendedor ve cantidades exactas de stock, pero nunca costos                                                 | 2    |
| El vendedor puede crear clientes, pero no cambiar su límite de fiado                                          | 5    |
| Cada usuario abre su propia caja; no hay cajas compartidas entre vendedores                                   | 4    |
| Por defecto no se puede vender sin stock; el admin puede habilitarlo                                          | 4    |
| Si la caja de una venta ya cerró, solo el admin puede anularla                                                | 4    |
| Las promociones no se acumulan entre sí; se aplica la más conveniente para el cliente                         | 5    |
| Un usuario pertenece a un solo negocio                                                                        | 1    |
| El ticket lleva la leyenda "Comprobante no válido como factura"                                               | 4    |
| La moneda es pesos argentinos y la zona horaria por defecto es la de Tucumán                                  | 1    |
| Los medios de pago solo se registran: no hay conexión con bancos, posnet ni billeteras                        | 4    |

## Riesgos a tener presentes

- **Fiscal.** Un sistema de caja sin factura electrónica no reemplaza la obligación del negocio de facturar. Conviene decírselo a cada cliente por escrito en la propuesta.
- **Dependencia de internet.** Si se corta la conexión, el local no puede cobrar con el sistema. Hay que acordar con cada negocio qué hace en ese caso (por ejemplo, anotar y cargar después).
- **Responsabilidad por los datos.** Al estar todos los negocios en una plataforma, una falla de aislamiento o una pérdida de datos afecta a todos. Por eso las pruebas de aislamiento y la restauración de copias son criterios de cierre, no extras.
- **Sin negocio piloto.** El plan se validó solo con supuestos. Lo antes posible conviene mostrarle la caja a un comerciante real, idealmente al terminar la Fase 4.
