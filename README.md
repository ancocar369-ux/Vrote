# Vrote 路 Comandas

App de comandas para un caf茅 almac茅n vegano de Montevideo (alias 芦Vrote禄). El sal贸n carga 贸rdenes, la cocina las
prepara y el encargado ve costo de receta, margen por plato, stock de insumos, compras, almac茅n, cierre del d铆a y
m茅tricas. Todos los datos son sint茅ticos y se guardan en el navegador.

## Contenido

- [D贸nde est谩 cada cosa](#d贸nde-est谩-cada-cosa)
- [C贸mo correrla](#c贸mo-correrla)
- [Acceso local](#acceso-local-sin-verificaci贸n-de-identidad)
- [Datos guardados](#d贸nde-se-guardan-los-datos)
- [Funciones simuladas](#funciones-simuladas)
- [Recorrido de demostraci贸n](#recorrido-de-demostraci贸n)
- [Probar un guardado fallido](#probar-un-guardado-fallido)
- [Conciliaci贸n manual](#conciliaci贸n-manual-del-caso-de-ejemplo)
- [Reiniciar los datos](#reiniciar-los-datos-de-ejemplo)
- [Cambiar la clave del panel](#c贸mo-cambiar-la-clave-del-panel)
- [Datos sint茅ticos](#datos-sint茅ticos)
- [Reglas principales](#reglas-principales)
- [Diferencia conocida](#diferencia-conocida)

## D贸nde est谩 cada cosa

- `src/app`: pantallas (`/salon`, `/cocina`, `/orden/*`, `/encargado/*`).
- `src/domain`: l贸gica pura (motor de comandos, c谩lculos, almacenamiento, semilla).
- `tests/domain.test.ts`: pruebas del dominio.

## C贸mo correrla

Necesit谩s Node 22 y npm.

1. `npm ci`
2. `npm run dev` y abr铆 <http://localhost:3100>.
3. Pruebas del dominio: `npx tsx tests/domain.test.ts` (sin navegador; usan un reloj fijo y un almacenamiento en memoria).

## Acceso local, sin verificaci贸n de identidad

En el inicio se elige un perfil: **Sal贸n**, **Cocina** o **Encargado**. No hay contrase帽as: cualquiera que abra la app
en ese navegador puede elegir cualquier perfil. Es un acceso local pensado para una tablet del local, **no** verifica
identidad. Costos y m谩rgenes solo se muestran al perfil Encargado.

## D贸nde se guardan los datos

- Clave `vrote.comandas` de `localStorage`: una copia versionada (`schemaVersion: 2`, `revision`, entidades,
  `events`, `commands`).
- `vrote.comandas.perfil`: el perfil elegido. `vrote.comandas.reloj`: el desfase de la 芦hora de prueba禄.
- La semilla solo se carga si la clave `vrote.comandas` no existe. Una copia da帽ada o desconocida **no** se reemplaza
  sola: se muestra el error y desde *Encargado 鈫� Datos* se restaura una copia v谩lida o la semilla (con confirmaci贸n).
- Las copias `schemaVersion: 1` se migran a v2 con `revision: 1` y `events`/`commands` vac铆os.

## Funciones simuladas

La app no se conecta a nada externo. No hay correos, pagos, WhatsApp, mapas ni IA reales:

- **Cobro**: 芦Cobrar禄 solo marca la orden como cobrada en el navegador. No se mueve dinero ni hay pasarela.
- **Mensajes a clientes o proveedores** (correo, WhatsApp): no existen. Las compras y los avisos quedan solo como registros en pantalla.
- **Para llevar**: se carga como una orden m谩s; no hay mapas ni env铆os.
- **Perfiles**: acceso local sin contrase帽a (ver arriba).
- **Hora de prueba**: el reloj puede desplazarse para probar cierres; no cambia la hora del dispositivo.

## Recorrido de demostraci贸n

### Etapa 0: preparaci贸n

1. Entr谩 con un perfil **Encargado**, and谩 a *Datos 鈫� Volver a los datos de ejemplo* y confirm谩 con **S铆, reemplazar**.
2. En *Sal贸n*, toc谩 **Cambiar hora de prueba**, pon茅 18/12/2026 12:00 (hora de Montevideo) y **Usar esta hora**.

### Etapa 1: sal贸n toma el pedido

1. Cambi谩 a un perfil **Sal贸n**.
2. Abr铆 una mesa libre, agreg谩 un Gnocchi de remolacha y toc谩 **Enviar comanda**.
3. No se muestran costos ni m谩rgenes. Todav铆a no se descuenta stock.

### Etapa 2: cocina prepara

1. Cambi谩 a un perfil **Cocina**.
2. Toc谩 **Empezar**: se descuenta la receta completa, una sola vez. Si falta un insumo, no se descuenta nada.
3. Toc谩 **Marcar listo** y despu茅s **Entregado**.

### Etapa 3: cobro

1. Volv茅 a **Sal贸n** y abr铆 la orden.
2. Eleg铆 el medio de pago y toc谩 **Registrar cobro de $540**. No se mueve dinero.

### Etapa 4: control del encargado

1. Entr谩 como **Encargado**.
2. Revis谩 *Insumos* (ver [Conciliaci贸n manual](#conciliaci贸n-manual-del-caso-de-ejemplo)), *Cierre*, *M茅tricas* y *Registro*.

## Probar un guardado fallido

1. Como **Encargado**, restaur谩 los datos de ejemplo y pon茅 la hora de prueba (etapa 0).
2. En *Datos*, marc谩 **Forzar fallo de guardado (solo esta pesta帽a, hasta recargar)**.
3. Sin recargar, us谩 el men煤 superior para ir a *Sal贸n*, abr铆 una mesa libre, arm谩 el borrador y toc谩 **Enviar comanda**.
4. Comprob谩 que aparece 芦No se pudo guardar en este navegador禄, que el borrador sigue en pantalla y que en
   `vrote.comandas` no cambiaron `revision`, `events` ni `commands`.

**Limitaci贸n actual:** el fallo solo se desactiva en *Datos*, y al salir de la orden el borrador se pierde. Por eso
desde la interfaz no se puede reintentar ese mismo borrador con 茅xito. El reintento sin duplicados est谩 cubierto por
la prueba de dominio 芦Fallo del adaptador antes del commit禄.

## Conciliaci贸n manual del caso de ejemplo

Gnocchi de remolacha, con los datos de ejemplo reci茅n restaurados:

| Insumo | Receta | Costo | Stock antes | Stock despu茅s |
|---|---|---|---|---|
| 脩oquis de remolacha caseros | 250 g | $100 | 6000 g | 5750 g |
| Salsa de tomate y albahaca | 120 g | $60 | 4000 g | 3880 g |
| Nueces | 15 g | $18 | 1500 g | 1485 g |
| Aceite de oliva | 10 ml | $4 | 3000 ml | 2990 ml |

- Costo: 100 + 60 + 18 + 4 = **$182**.
- Margen: 540 鈭� 182 = **$358**.
- Costo sobre precio: 182 梅 540 = **33,7 %** (amarillo).

El stock baja al tocar **Empezar**, no al pedir ni al cobrar. La conciliaci贸n 芦desde eventos禄 del cierre solo cubre
operaciones posteriores a la semilla (ver [Diferencia conocida](#diferencia-conocida)).

## Reiniciar los datos de ejemplo

Hay datos precargados (ver [Datos sint茅ticos](#datos-sint茅ticos)). Para reiniciar: *Encargado 鈫� Datos 鈫� Volver a los
datos de ejemplo*, o borrar en el navegador las claves `vrote.comandas`, `vrote.comandas.perfil` y
`vrote.comandas.reloj` (herramientas de desarrollo 鈫� Aplicaci贸n 鈫� Almacenamiento local) y recargar.

## C贸mo cambiar la clave del panel

- **Clave de almacenamiento** (la que usa todo el panel): constante `STORAGE_KEY` en `src/domain/storage.ts`. Al
  cambiarla, la app arranca con la semilla en esa clave nueva y la anterior queda intacta en el navegador.
- **Perfiles**: la lista `ACTORS` en `src/domain/seed.ts` (nombre y rol). Los roles v谩lidos son `salon`, `cocina` y
  `encargado`; los permisos por tipo de operaci贸n est谩n en la tabla `ROLES` de `src/domain/engine.ts`.
- **Contrase帽a**: el panel no tiene. Si hiciera falta verificar identidad, hay que sumar un inicio de sesi贸n real;
  cambiar un texto en el navegador no protege nada.

## Datos sint茅ticos

`src/domain/seed.ts` arma todo de forma determinista (generador con semilla fija, mismas cifras en cada carga):
cat谩logo y precios del encargo, 32 insumos con recetas, 10 productos de almac茅n, 10 mesas (sal贸n 1鈥�6, patio 7鈥�10),
贸rdenes cobradas del 7 al 17 de diciembre de 2026 (sin martes), una compra, mermas, un cierre con ajuste propuesto,
propuestas pendientes y rechazadas, y 6 comandos (5 aplicados con revisiones 1鈥�5 y 1 rechazado sin evento). Los stocks
iniciales se calculan para que el stock actual cierre con los movimientos. Para regenerar, cambi谩 el archivo y us谩
*Encargado 鈫� Datos 鈫� Volver a los datos de ejemplo*.

Prueba de aceptaci贸n: Gnocchi de remolacha cuesta $182, deja $358 y su costo es 33,7 % (amarillo).

## Reglas principales

- **Comandos**: cada operaci贸n lleva id, tipo, entidad, actor, instante, revisi贸n esperada y datos. El mismo id con
  los mismos datos no se aplica dos veces; con otros datos se rechaza; una revisi贸n vieja da conflicto. Se guarda
  todo o nada: si el guardado falla, el estado y el borrador quedan como estaban y el reintento usa el mismo id.
- **Eventos**: comando de origen, estado anterior y nuevo, efecto y motivo.
- **Stock**: se calcula desde aperturas, compras, consumos y mermas (no hay contadores sueltos). Reservado (铆tems
  pedidos) no es consumido.
- **Consumo al iniciar preparaci贸n**: al pasar un 铆tem a *En preparaci贸n* se verifica toda la receta y se descuenta
  completa una sola vez; si falta algo no se descuenta nada.
- **Costo promedio ponderado** al registrar compras. Precios de 贸rdenes congelados al pedir.
- **Anular** un 铆tem ya preparado genera merma con su costo. Archivar oculta pero conserva el historial; nada se borra.
- **Franjas**: lunes y mi茅rcoles a viernes 9鈥�20; s谩bado y domingo 12鈥�20; martes cerrado. Cocina caliente de lunes a
  viernes hasta 15:30 (l铆mites incluidos).
- **Tono de costo**: verde hasta 32 %, amarillo hasta 38 %, rojo m谩s de 38 %. Sin ventas se muestra 芦Sin datos禄.
- **Propuestas**: cambios de precio, receta o cierre parten de una versi贸n; los decide otra persona; aprobar sobre
  una versi贸n vieja da conflicto. Un ajuste de cierre se suma vinculado sin modificar el cierre original.

## Diferencia conocida

Las 贸rdenes de la semilla son anteriores al registro de comandos: la conciliaci贸n 芦desde eventos禄 del cierre solo
cubre lo hecho despu茅s, y la pantalla lo indica en vez de mostrar cero.