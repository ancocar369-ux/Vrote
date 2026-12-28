# Vrote · Comandas

App de comandas para un café almacén vegano de Montevideo (alias «Vrote»). El salón carga órdenes, la cocina las
prepara y el encargado ve costo de receta, margen por plato, stock de insumos, compras, almacén, cierre del día y
métricas. Todos los datos son sintéticos y se guardan en el navegador.

## Contenido

- [Dónde está cada cosa](#dónde-está-cada-cosa)
- [Cómo correrla](#cómo-correrla)
- [Acceso local](#acceso-local-sin-verificación-de-identidad)
- [Datos guardados](#dónde-se-guardan-los-datos)
- [Funciones simuladas](#funciones-simuladas)
- [Recorrido de demostración](#recorrido-de-demostración)
- [Probar un guardado fallido](#probar-un-guardado-fallido)
- [Conciliación manual](#conciliación-manual-del-caso-de-ejemplo)
- [Reiniciar los datos](#reiniciar-los-datos-de-ejemplo)
- [Cambiar la clave del panel](#cómo-cambiar-la-clave-del-panel)
- [Datos sintéticos](#datos-sintéticos)
- [Reglas principales](#reglas-principales)
- [Diferencia conocida](#diferencia-conocida)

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
- Las copias `schemaVersion: 1` se migran a v2 con `revision: 1` y `events`/`commands` vacíos.

## Funciones simuladas

La app no se conecta a nada externo. No hay correos, pagos, WhatsApp, mapas ni IA reales:

- **Cobro**: «Cobrar» solo marca la orden como cobrada en el navegador. No se mueve dinero ni hay pasarela.
- **Mensajes a clientes o proveedores** (correo, WhatsApp): no existen. Las compras y los avisos quedan solo como registros en pantalla.
- **Para llevar**: se carga como una orden más; no hay mapas ni envíos.
- **Perfiles**: acceso local sin contraseña (ver arriba).
- **Hora de prueba**: el reloj puede desplazarse para probar cierres; no cambia la hora del dispositivo.

## Recorrido de demostración

### Etapa 0: preparación

1. Entrá con un perfil **Encargado**, andá a *Datos → Volver a los datos de ejemplo* y confirmá con **Sí, reemplazar**.
2. En *Salón*, tocá **Cambiar hora de prueba**, poné 18/12/2026 12:00 (hora de Montevideo) y **Usar esta hora**.

### Etapa 1: salón toma el pedido

1. Cambiá a un perfil **Salón**.
2. Abrí una mesa libre, agregá un Gnocchi de remolacha y tocá **Enviar comanda**.
3. No se muestran costos ni márgenes. Todavía no se descuenta stock.

### Etapa 2: cocina prepara

1. Cambiá a un perfil **Cocina**.
2. Tocá **Empezar**: se descuenta la receta completa, una sola vez. Si falta un insumo, no se descuenta nada.
3. Tocá **Marcar listo** y después **Entregado**.

### Etapa 3: cobro

1. Volvé a **Salón** y abrí la orden.
2. Elegí el medio de pago y tocá **Registrar cobro de $540**. No se mueve dinero.

### Etapa 4: control del encargado

1. Entrá como **Encargado**.
2. Revisá *Insumos* (ver [Conciliación manual](#conciliación-manual-del-caso-de-ejemplo)), *Cierre*, *Métricas* y *Registro*.

## Probar un guardado fallido

1. Como **Encargado**, restaurá los datos de ejemplo y poné la hora de prueba (etapa 0).
2. En *Datos*, marcá **Forzar fallo de guardado (solo esta pestaña, hasta recargar)**.
3. Sin recargar, usá el menú superior para ir a *Salón*, abrí una mesa libre, armá el borrador y tocá **Enviar comanda**.
4. Comprobá que aparece «No se pudo guardar en este navegador», que el borrador sigue en pantalla y que en
   `vrote.comandas` no cambiaron `revision`, `events` ni `commands`.

**Limitación actual:** el fallo solo se desactiva en *Datos*, y al salir de la orden el borrador se pierde. Por eso
desde la interfaz no se puede reintentar ese mismo borrador con éxito. El reintento sin duplicados está cubierto por
la prueba de dominio «Fallo del adaptador antes del commit».

## Conciliación manual del caso de ejemplo

Gnocchi de remolacha, con los datos de ejemplo recién restaurados:

| Insumo | Receta | Costo | Stock antes | Stock después |
|---|---|---|---|---|
| Ñoquis de remolacha caseros | 250 g | $100 | 6000 g | 5750 g |
| Salsa de tomate y albahaca | 120 g | $60 | 4000 g | 3880 g |
| Nueces | 15 g | $18 | 1500 g | 1485 g |
| Aceite de oliva | 10 ml | $4 | 3000 ml | 2990 ml |

- Costo: 100 + 60 + 18 + 4 = **$182**.
- Margen: 540 − 182 = **$358**.
- Costo sobre precio: 182 ÷ 540 = **33,7 %** (amarillo).

El stock baja al tocar **Empezar**, no al pedir ni al cobrar. La conciliación «desde eventos» del cierre solo cubre
operaciones posteriores a la semilla (ver [Diferencia conocida](#diferencia-conocida)).

## Reiniciar los datos de ejemplo

Hay datos precargados (ver [Datos sintéticos](#datos-sintéticos)). Para reiniciar: *Encargado → Datos → Volver a los
datos de ejemplo*, o borrar en el navegador las claves `vrote.comandas`, `vrote.comandas.perfil` y
`vrote.comandas.reloj` (herramientas de desarrollo → Aplicación → Almacenamiento local) y recargar.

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
