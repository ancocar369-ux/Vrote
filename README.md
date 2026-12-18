# Vrote · Comandas

App de comandas para un café almacén vegano de Montevideo (alias «Vrote»). El salón carga órdenes, la cocina las
prepara y el encargado ve costo de receta, margen por plato, stock de insumos, compras, almacén, cierre del día y
métricas. Todos los datos son sintéticos y se guardan en el navegador.

## Dónde está cada cosa

- `src/app`: pantallas (`/salon`, `/cocina`, `/orden/*`, `/encargado/*`).
- `src/domain`: lógica pura (motor de comandos, cálculos, almacenamiento, semilla).
- `tests/domain.test.ts`: pruebas del dominio.

## Cómo correrla

Necesitás Node 22 y npm.

1. `npm ci`
2. `npm run dev` y abrí <http://localhost:3100>.
3. Pruebas del dominio: `npx tsx tests/domain.test.ts` (sin navegador; usan un reloj fijo y un almacenamiento en memoria).

## Acceso local, sin verificación de identidad

En el inicio se elige un perfil: **Salón**, **Cocina** o **Encargado**. No hay contraseñas: cualquiera que abra la app
en ese navegador puede elegir cualquier perfil. Es un acceso local pensado para una tablet del local, **no** verifica
identidad. Costos y márgenes solo se muestran al perfil Encargado.

## Dónde se guardan los datos

- Clave `vrote.comandas` de `localStorage`: una copia versionada (`schemaVersion: 2`, `revision`, entidades,
  `events`, `commands`).
- `vrote.comandas.perfil`: el perfil elegido. `vrote.comandas.reloj`: el desfase de la «hora de prueba».
- La semilla solo se carga si la clave `vrote.comandas` no existe. Una copia dañada o desconocida **no** se reemplaza
  sola: se muestra el error y desde *Encargado → Datos* se restaura una copia válida o la semilla (con confirmación).
- Copias `schemaVersion: 1` se migran a v2 con `revision: 1` y `events`/`commands` vacíos.

## Funciones simuladas

La app no se conecta a nada externo. No hay correos, pagos, WhatsApp, mapas ni IA reales:

- **Cobro**: «Cobrar» solo marca la orden como cobrada en el navegador. No se mueve dinero ni hay pasarela.
- **Mensajes a clientes o proveedores** (correo, WhatsApp): no existen. Las compras y los avisos quedan solo como registros en pantalla.
- **Para llevar**: se carga como una orden más; no hay mapas ni envíos.
- **Perfiles**: acceso local sin contraseña (ver arriba).
- **Hora de prueba**: el reloj puede desplazarse para probar cierres; no cambia la hora del dispositivo.

## Reiniciar los datos de ejemplo

Hay datos precargados (ver «Datos sintéticos»). Para reiniciar: *Encargado → Datos → Volver a los datos de ejemplo*, o borrar
en el navegador las claves `vrote.comandas`, `vrote.comandas.perfil` y `vrote.comandas.reloj` (herramientas de desarrollo →
Aplicación → Almacenamiento local) y recargar.

## Cómo cambiar la clave del panel

- **Clave de almacenamiento** (la que usa todo el panel): constante `STORAGE_KEY` en `src/domain/storage.ts`. Al
  cambiarla, la app arranca con la semilla en esa clave nueva y la anterior queda intacta en el navegador.
- **Perfiles**: la lista `ACTORS` en `src/domain/seed.ts` (nombre y rol). Los roles válidos son `salon`, `cocina` y
  `encargado`; los permisos por tipo de operación están en la tabla `ROLES` de `src/domain/engine.ts`.
- **Contraseña**: el panel no tiene. Si hiciera falta verificar identidad, hay que sumar un inicio de sesión real;
  cambiar un texto en el navegador no protege nada.

## Datos sintéticos

`src/domain/seed.ts` arma todo de forma determinista (generador con semilla fija, mismas cifras en cada carga):
catálogo y precios del encargo, 32 insumos con recetas, 10 productos de almacén, 10 mesas (salón 1–6, patio 7–10),
órdenes cobradas del 7 al 17 de diciembre de 2026 (sin martes), una compra, mermas, un cierre con ajuste propuesto,
propuestas pendientes y rechazadas, y 6 comandos (5 aplicados con revisiones 1–5 y 1 rechazado sin evento). Los stocks
iniciales se calculan para que el stock actual cierre con los movimientos. Para regenerar, cambiá el archivo y usá
*Encargado → Datos → Volver a los datos de ejemplo*.

Prueba de aceptación: Gnocchi de remolacha cuesta $182, deja $358 y su costo es 33,7 % (amarillo).

## Reglas principales

- **Comandos**: cada operación lleva id, tipo, entidad, actor, instante, revisión esperada y datos. El mismo id con
  los mismos datos no se aplica dos veces; con otros datos se rechaza; una revisión vieja da conflicto. Se guarda
  todo o nada: si el guardado falla, el estado y el borrador quedan como estaban y el reintento usa el mismo id.
- **Eventos**: comando de origen, estado anterior y nuevo, efecto y motivo.
- **Stock**: se calcula desde aperturas, compras, consumos y mermas (no hay contadores sueltos). Reservado (ítems
  pedidos) no es consumido.
- **Consumo al iniciar preparación**: al pasar un ítem a *En preparación* se verifica toda la receta y se descuenta
  completa una sola vez; si falta algo no se descuenta nada.
- **Costo promedio ponderado** al registrar compras. Precios de órdenes congelados al pedir.
- **Anular** un ítem ya preparado genera merma con su costo. Archivar oculta pero conserva el historial; nada se borra.
- **Franjas**: lunes y miércoles a viernes 9–20; sábado y domingo 12–20; martes cerrado. Cocina caliente de lunes a
  viernes hasta 15:30 (límites incluidos).
- **Tono de costo**: verde hasta 32 %, amarillo hasta 38 %, rojo más de 38 %. Sin ventas se muestra «Sin datos».
- **Propuestas**: cambios de precio, receta o cierre parten de una versión; los decide otra persona; aprobar sobre
  una versión vieja da conflicto. Un ajuste de cierre se suma vinculado sin modificar el cierre original.

## Diferencia conocida

Las órdenes de la semilla son anteriores al registro de comandos: la conciliación «desde eventos» del cierre solo
cubre lo hecho después, y la pantalla lo indica en vez de mostrar cero.
