# 04 · Pantallas y frontend

## Principios

- **La caja es la pantalla más importante.** Un vendedor la usa cientos de veces por día: tiene que poder vender sin tocar el mouse.
- **Cada perfil ve solo lo suyo.** El menú se arma según el perfil; el vendedor no ve secciones de admin ni costos.
- **Estados siempre resueltos.** Cada pantalla define cómo se ve vacía, cargando, con error y sin permiso.
- **Accesible.** Navegable con teclado, foco visible, contraste AA, etiquetas en todos los campos y mensajes de error junto al campo.
- **Responsive.** La caja se diseña primero para PC (1280 px o más). El resto funciona desde 360 px.
- **Idioma y formato.** Español rioplatense, pesos con punto de miles ($12.000), fechas `dd/mm/aaaa`.

La identidad visual es propia y provisoria (ver `01-producto.md`): colores y tipografías centralizados en `src/styles/theme.css` para poder cambiarlos de una vez.

## Mapa de pantallas

### Acceso

| Pantalla           | Ruta          | Perfil           |
| ------------------ | ------------- | ---------------- |
| Ingreso            | `/login`      | Todos            |
| Negocio suspendido | `/suspendido` | Admin y vendedor |

### Caja (vendedor y admin)

| Pantalla                | Ruta                | Contenido                                            |
| ----------------------- | ------------------- | ---------------------------------------------------- |
| Abrir caja              | `/caja/abrir`       | Monto inicial                                        |
| Venta                   | `/caja`             | Carrito, búsqueda, cobro                             |
| Mis ventas del día      | `/caja/ventas`      | Lista con total del día                              |
| Detalle de una venta    | `/ventas/[id]`      | Ticket, reimprimir, anular con motivo                |
| Movimientos de efectivo | `/caja/movimientos` | Ingresos y retiros con motivo                        |
| Cerrar caja             | `/caja/cerrar`      | Arqueo ciego: se informa lo contado y una nota       |
| Resultado del cierre    | `/caja/cierre/[id]` | Esperado, contado, diferencia y detalle del efectivo |
| Consulta de stock       | `/stock/consulta`   | Buscar producto, ver precio y cantidad               |
| Clientes                | `/clientes`         | Saldo, cobrar una deuda, crear cliente               |

### Administración (admin)

| Pantalla      | Ruta                        | Contenido                                               |
| ------------- | --------------------------- | ------------------------------------------------------- |
| Inicio        | `/admin`                    | Ventas de hoy, cajas abiertas, alertas de stock, deudas |
| Productos     | `/admin/productos`          | Lista con filtros, alta, edición, historial de precio   |
| Importar      | `/admin/productos/importar` | Subir Excel, vista previa, errores por fila             |
| Categorías    | `/admin/categorias`         | Alta y edición                                          |
| Stock         | `/admin/stock`              | Cantidades, bajo mínimo, ajuste con motivo              |
| Movimientos   | `/admin/stock/movimientos`  | Historial filtrable por producto, tipo y fecha          |
| Compras       | `/admin/compras`            | Nueva compra, lista, detalle                            |
| Proveedores   | `/admin/proveedores`        | Alta y edición                                          |
| Ventas        | `/admin/ventas`             | Todas las ventas, filtros, anular                       |
| Cajas         | `/admin/cajas`              | Cierres, diferencias, detalle por turno                 |
| Clientes      | `/admin/clientes`           | Límite de fiado, cuenta corriente, pagos                |
| Promociones   | `/admin/promos`             | Alta, vigencia, activar y pausar                        |
| Métricas      | `/admin/metricas`           | Cuatro tableros (ver abajo)                             |
| Usuarios      | `/admin/usuarios`           | Vendedores: alta, baja, cambio de clave                 |
| Configuración | `/admin/configuracion`      | Datos del negocio, ticket, reglas                       |
| Auditoría     | `/admin/auditoria`          | Registro de acciones sensibles                          |

Formulario de producto (alta y edición), en tres bloques: Identificación, Precio y Stock.

- El código interno viene sugerido con el siguiente libre y se puede cambiar.
- El Enter (lo manda el lector al final del código) pasa al campo siguiente; no guarda.
- Categoría con búsqueda: si no existe, se crea ahí mismo con "Crear «nombre»".
- Al salir del campo, avisa si el código de barras ya es de otro producto (no deja guardar) o si el nombre se repite (solo avisa).
- Con costo y precio muestra la ganancia en pesos y en %; escribiendo un % sobre el costo, calcula el precio.
- "Crear y cargar otro" guarda, limpia el formulario, mantiene la categoría y vuelve al nombre.

### Plataforma (Hawken)

| Pantalla      | Ruta                        | Contenido                                              |
| ------------- | --------------------------- | ------------------------------------------------------ |
| Negocios      | `/plataforma`               | Lista, estado, último uso, ventas del mes              |
| Nuevo negocio | `/plataforma/nuevo`         | Datos del negocio y primer admin                       |
| Detalle       | `/plataforma/negocios/[id]` | Usuarios, actividad, suspender, entrar en modo soporte |

## La pantalla de venta

### Distribución en PC

- **Izquierda (60%):** campo de búsqueda siempre con foco y lista de ítems del carrito.
- **Derecha (40%):** total en tamaño grande, cliente (opcional), descuento y botón Cobrar.
- **Arriba:** nombre del vendedor, estado de la caja y acceso a ventas del día.

### Flujo

1. El lector de códigos escribe en el campo de búsqueda y manda Enter: el producto se agrega con cantidad 1. Si ya estaba, suma 1.
2. Si se escribe texto, aparece una lista de coincidencias por nombre o código; flechas y Enter para elegir.
3. En el carrito se cambia la cantidad, se quita un ítem o se aplica un descuento por ítem.
4. Las promos se muestran aplicadas en el momento, con su nombre.
5. Cobrar abre el panel de pago: se elige uno o más medios. En efectivo se escribe con cuánto paga y se muestra el vuelto.
6. Al confirmar: ticket en pantalla, opción de imprimir, y la caja queda lista para la venta siguiente con el foco en el buscador.

### Atajos de teclado

| Tecla | Acción                                 |
| ----- | -------------------------------------- |
| F2    | Foco en el buscador                    |
| F4    | Elegir cliente                         |
| F8    | Descuento a la venta                   |
| F9    | Cobrar                                 |
| Esc   | Cerrar panel o cancelar                |
| + y − | Cambiar cantidad del ítem seleccionado |
| Supr  | Quitar el ítem seleccionado            |

Los atajos solo funcionan dentro de la pantalla de venta y se muestran en una ayuda visible.

### Casos que la caja tiene que resolver

- Código que no existe: aviso claro y el foco vuelve al buscador.
- Sin stock suficiente: aviso con la cantidad disponible; no agrega más de lo que hay, salvo que el negocio permita vender sin stock.
- Otro vendedor vendió la última unidad: el error aparece al confirmar, con el ítem marcado.
- Sin caja abierta: lleva a Abrir caja.
- Se cortó internet: aviso fijo de "Sin conexión", el carrito no se pierde (se guarda en el navegador, también si se recarga la página) y Cobrar queda deshabilitado hasta que vuelva.
- El precio y el stock de lo que está en el carrito se actualizan cada 30 segundos; si cambió un precio, se avisa.
- Si el cobro no tuvo respuesta, se puede volver a cobrar sin riesgo: el mismo intento no crea dos ventas.
- Doble clic en Confirmar: no genera dos ventas (el botón se bloquea y el servidor rechaza el duplicado).
- Fiado por encima del límite: bloquea y dice cuánto margen le queda al cliente.

### Ticket

Encabezado del negocio, número, fecha y hora, vendedor, ítems con cantidad y precio, descuentos, total, medios de pago, vuelto y pie configurable. Lleva la leyenda "Comprobante no válido como factura". Hoja de estilos de impresión para A4 y para ancho angosto.

## Métricas

Cada tablero tiene selector de período (hoy, 7 días, 30 días, mes, rango) y exportación a Excel.

| Tablero               | Contenido                                                                                                       |
| --------------------- | --------------------------------------------------------------------------------------------------------------- |
| Ventas                | Total, tickets, ticket promedio, comparación con el período anterior, ventas por día, reparto por medio de pago |
| Productos             | Más vendidos por cantidad y por monto, menos vendidos, sin movimiento en N días, días de stock restantes        |
| Ganancia              | Ingreso, costo y margen por período, por categoría y por producto                                               |
| Vendedores y horarios | Ventas y ticket promedio por vendedor, anulaciones por vendedor, mapa de ventas por día de la semana y hora     |

Cada número muestra qué mide y de qué período es. Los gráficos tienen una tabla equivalente debajo.

## Componentes compartidos

Tabla con orden, filtros y paginación; buscador de productos; campo de dinero; campo de cantidad; selector de período; diálogo de confirmación con motivo obligatorio; avisos (toasts); estado vacío; indicador de conexión; insignia de stock (normal, bajo, sin stock).
