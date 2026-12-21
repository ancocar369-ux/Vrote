// Pruebas de dominio con reloj fijo y datos sintéticos: `npx tsx tests/domain.test.ts`.
import assert from 'node:assert/strict';

import { dayExportRows, dayFromEvents, daySummary, dishCost, metrics, orderStatus, supplyStock } from '../src/domain/calc';
import { isHotKitchenOpen, isOpen, montevideoIso } from '../src/domain/clock';
import { commit } from '../src/domain/commit';
import { applyCommand, makeCommand } from '../src/domain/engine';
import { costTone, pct, ratio } from '../src/domain/format';
import { ACTORS, buildSeed, buildSeedV1 } from '../src/domain/seed';
import { parseSnapshot, type StorageAdapter } from '../src/domain/storage';
import type { Command, State } from '../src/domain/types';

const [tomas, lucia, valeria, martin] = ACTORS;
let passed = 0;
function test(name: string, fn: () => void) {
  fn();
  passed++;
  console.log(`✓ ${name}`);
}
const WED_13 = montevideoIso('2026-12-16', '13:00');
const WED_1540 = montevideoIso('2026-12-16', '15:40');
let seq = 0;
const cmd = (actor = tomas, at = WED_13, type: Command['type'], data: Record<string, unknown>, expected: number | null = null, id = `t-${++seq}`) =>
  makeCommand(actor, at, id, type, 'x', undefined, expected, data);
function ok(s: State, c: Command) {
  const r = applyCommand(s, c);
  if (!r.ok) throw new Error(`${c.type}: ${r.message}`);
  return r.state;
}
const order = (s: State, id: string) => s.orders.find((o) => o.id === id)!;

test('Caso de aceptación: gnocchi $182, margen $358, 33,7 % amarillo', () => {
  const s = buildSeed();
  const g = dishCost(s, s.dishes.find((d) => d.id === 'pl-gnocchi')!);
  assert.equal(g.cost, 182);
  assert.equal(g.margin, 358);
  assert.equal(g.pct, 33.7);
  assert.equal(pct(g.pct), '33,7%');
  assert.equal(costTone(g.pct), 'amarillo');
  const c = dishCost(s, s.dishes.find((d) => d.id === 'pl-chivito')!);
  assert.equal(c.pct, 41.1);
  assert.equal(costTone(c.pct), 'rojo');
});

test('Umbrales de costo inclusivos y Sin datos con denominador cero', () => {
  assert.equal(costTone(32), 'verde');
  assert.equal(costTone(32.1), 'amarillo');
  assert.equal(costTone(38), 'amarillo');
  assert.equal(costTone(38.1), 'rojo');
  assert.equal(ratio(10, 0), null);
  assert.equal(pct(null), 'Sin datos');
});

test('Reloj fijo: horario y cocina caliente con límites inclusivos', () => {
  assert.equal(isHotKitchenOpen(montevideoIso('2026-12-16', '15:30')), true);
  assert.equal(isHotKitchenOpen(montevideoIso('2026-12-16', '15:31')), false);
  assert.equal(isHotKitchenOpen(montevideoIso('2026-12-19', '13:00')), false); // sábado
  assert.equal(isOpen(montevideoIso('2026-12-15', '13:00')), false); // martes
  assert.equal(isOpen(montevideoIso('2026-12-16', '09:00')), true);
  assert.equal(isOpen(montevideoIso('2026-12-16', '08:59')), false);
  assert.equal(isOpen(montevideoIso('2026-12-16', '20:00')), true);
  assert.equal(isOpen(montevideoIso('2026-12-16', '20:01')), false);
  assert.equal(isOpen(montevideoIso('2026-12-19', '11:59')), false);
});

test('Escenario: mesa ocupada, descuento al iniciar, sin consumo doble, franja cerrada a las 15:40', () => {
  let s = buildSeed();
  s = ok(s, cmd(tomas, WED_13, 'orden.abrir', {
    orderId: 'o1', kind: 'mesa', tableId: 'mesa-4',
    items: [
      { itemId: 'i1', kind: 'plato', refId: 'pl-gnocchi' },
      { itemId: 'i2', kind: 'plato', refId: 'pl-chivito' },
      { itemId: 'i3', kind: 'plato', refId: 'pl-cafe' },
      { itemId: 'i4', kind: 'plato', refId: 'pl-cafe' },
      { itemId: 'i5', kind: 'plato', refId: 'pl-brownie' },
    ],
  }));
  assert.equal(orderStatus(order(s, 'o1')), 'abierta');
  const busy = applyCommand(s, cmd(tomas, WED_13, 'orden.abrir', { orderId: 'o2', kind: 'mesa', tableId: 'mesa-4', items: [{ itemId: 'x', kind: 'plato', refId: 'pl-cafe' }] }));
  assert.equal(busy.ok, false);
  const before = supplyStock(s, 'ins-noquis');
  s = ok(s, cmd(lucia, WED_13, 'item.estado', { orderId: 'o1', itemId: 'i1', to: 'preparacion' }, 1));
  assert.equal(supplyStock(s, 'ins-noquis'), before - 250);
  assert.equal(orderStatus(order(s, 'o1')), 'en_cocina');
  const again = applyCommand(s, cmd(lucia, WED_13, 'item.estado', { orderId: 'o1', itemId: 'i1', to: 'preparacion' }, 2));
  assert.equal(again.ok, false);
  assert.equal(supplyStock(s, 'ins-noquis'), before - 250);
  const late = applyCommand(s, cmd(tomas, WED_1540, 'orden.abrir', { orderId: 'o3', kind: 'mesa', tableId: 'mesa-5', items: [{ itemId: 'r1', kind: 'plato', refId: 'pl-ravioles' }] }));
  assert.equal(late.ok, false);
  assert.match(!late.ok ? late.message : '', /Cocina caliente cerrada/);
  const short = applyCommand(s, cmd(tomas, WED_1540, 'orden.abrir', { orderId: 'o3', kind: 'mesa', tableId: 'mesa-5', items: [{ itemId: 'r1', kind: 'plato', refId: 'pl-ensalada' }] }));
  assert.equal(short.ok, true);
});

test('Caso específico: falta un ingrediente de dos → no descuenta nada; tras reponer descuenta una sola receta', () => {
  // Fixture aislada: plato con dos insumos, el segundo sin stock, ítem ya pedido.
  const s0: State = {
    schemaVersion: 2, revision: 0, events: [], commands: [], closings: [], adjustments: [], proposals: [], purchases: [], wastes: [], products: [],
    tables: [{ id: 'm1', name: 'Mesa 1', zone: 'salon' }],
    supplies: [
      { id: 'A', name: 'Insumo A', unit: 'g', unitCost: 1, min: 0, archived: false, version: 1 },
      { id: 'B', name: 'Insumo B', unit: 'g', unitCost: 2, min: 0, archived: false, version: 1 },
    ],
    stockOpenings: [
      { id: 'iA', target: 'supply', targetId: 'A', qty: 100, at: WED_13 },
      { id: 'iB', target: 'supply', targetId: 'B', qty: 10, at: WED_13 },
    ],
    dishes: [{ id: 'D', name: 'Plato prueba', category: 'corta', price: 300, recipe: [{ supplyId: 'A', qty: 50 }, { supplyId: 'B', qty: 30 }], archived: false, version: 1 }],
    orders: [{ id: 'o', kind: 'mesa', tableId: 'm1', businessDate: '2026-12-16', openedAt: WED_13, openedById: tomas.id, version: 1,
      items: [{ id: 'it', kind: 'plato', refId: 'D', name: 'Plato prueba', category: 'corta', unitPrice: 300, state: 'pedido', addedAt: WED_13 }] }],
  };
  const start = (s: State, exp: number, id: string) => applyCommand(s, cmd(lucia, WED_13, 'item.estado', { orderId: 'o', itemId: 'it', to: 'preparacion' }, exp, id));
  const fail = start(s0, 1, 'c-start-1');
  assert.equal(fail.ok, false);
  assert.match(!fail.ok ? fail.message : '', /Insumo B/);
  assert.equal(supplyStock(s0, 'A'), 100);
  assert.equal(s0.orders[0].items[0].state, 'pedido');
  const s1 = ok(s0, cmd(valeria, WED_13, 'compra.registrar', { purchaseId: 'p', target: 'supply', targetId: 'B', qty: 40, unitPrice: 2 }, 1));
  assert.equal(supplyStock(s1, 'B'), 50);
  const r = start(s1, 1, 'c-start-2');
  assert.ok(r.ok);
  const s2 = r.state;
  assert.equal(supplyStock(s2, 'A'), 50);
  assert.equal(supplyStock(s2, 'B'), 20);
  assert.equal(s2.orders[0].items[0].cost, 110);
  const dup = start(s2, 1, 'c-start-2'); // mismo comando reenviado
  assert.ok(dup.ok && dup.duplicate && dup.state === s2);
  const repeat = start(s2, 2, 'c-start-3'); // nueva transición repetida
  assert.equal(repeat.ok, false);
  assert.equal(supplyStock(s2, 'A'), 50);
});

test('Idempotencia: mismo id y datos → un efecto y mismo resultado; mismo id con otros datos → rechazo', () => {
  const s = buildSeed();
  const c = cmd(tomas, WED_13, 'orden.abrir', { orderId: 'idem', kind: 'llevar', takeawayName: 'Ana', items: [{ itemId: 'idem-1', kind: 'plato', refId: 'pl-cafe' }] });
  const r1 = applyCommand(s, c);
  assert.ok(r1.ok);
  const r2 = applyCommand(r1.state, { ...c, at: montevideoIso('2026-12-16', '13:01') });
  assert.ok(r2.ok && r2.duplicate);
  assert.equal(r2.state, r1.state);
  assert.deepEqual(r2.result, r1.result);
  assert.equal(r1.state.orders.filter((o) => o.id === 'idem').length, 1);
  const r3 = applyCommand(r1.state, { ...c, data: { ...c.data, takeawayName: 'Otra' } });
  assert.equal(r3.ok, false);
  assert.equal(!r3.ok && r3.code, 'id_reutilizado');
});

test('Revisión desactualizada: conflicto explícito sin escritura', () => {
  let s = buildSeed();
  s = ok(s, cmd(tomas, WED_13, 'orden.abrir', { orderId: 'rv', kind: 'mesa', tableId: 'mesa-2', items: [{ itemId: 'rv1', kind: 'plato', refId: 'pl-cafe' }, { itemId: 'rv2', kind: 'plato', refId: 'pl-cafe' }] }));
  s = ok(s, cmd(lucia, WED_13, 'item.estado', { orderId: 'rv', itemId: 'rv1', to: 'preparacion' }, 1));
  const stale = applyCommand(s, cmd(lucia, WED_13, 'item.estado', { orderId: 'rv', itemId: 'rv2', to: 'preparacion' }, 1));
  assert.equal(stale.ok, false);
  assert.equal(!stale.ok && stale.code, 'conflicto');
  assert.equal(order(s, 'rv').items[1].state, 'pedido');
  const fresh = applyCommand(s, cmd(lucia, WED_13, 'item.estado', { orderId: 'rv', itemId: 'rv2', to: 'preparacion' }, 2));
  assert.ok(fresh.ok);
});

test('Fallo del adaptador antes del commit: estado intacto; reintento guarda una sola operación', () => {
  const seed = buildSeed();
  let stored = JSON.stringify(seed);
  let broken = true;
  const adapter: StorageAdapter = { read: () => stored, write: (v) => { if (broken) throw new Error('QuotaExceededError'); stored = v; } };
  const c = cmd(tomas, WED_13, 'orden.abrir', { orderId: 'fx', kind: 'mesa', tableId: 'mesa-3', items: [{ itemId: 'fx1', kind: 'plato', refId: 'pl-cafe' }] });
  const before = stored;
  const r1 = commit(adapter, seed, c);
  assert.equal(r1.ok, false);
  assert.equal(stored, before);
  broken = false;
  const r2 = commit(adapter, seed, c);
  assert.ok(r2.ok && !r2.duplicate);
  const r3 = commit(adapter, r2.state, c);
  assert.ok(r3.ok && r3.duplicate);
  const saved = JSON.parse(stored) as State;
  assert.equal(saved.orders.filter((o) => o.id === 'fx').length, 1);
  assert.equal(saved.commands.filter((x) => x.id === c.id).length, 1);
  assert.equal(saved.revision, seed.revision + 1);
});

test('Migración v1 → v2 conserva ids y cantidades; copias inválidas se rechazan enteras', () => {
  const v1 = buildSeedV1();
  const r = parseSnapshot(JSON.stringify(v1));
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.equal(r.migratedFrom, 1);
  assert.equal(r.state.revision, 1);
  assert.deepEqual(r.state.events, []);
  assert.deepEqual(r.state.commands, []);
  assert.deepEqual(r.state.supplies.map((x) => x.id), v1.supplies.map((x) => x.id));
  assert.deepEqual(r.state.stockOpenings.map((x) => x.qty), v1.stockOpenings.map((x) => x.qty));
  assert.equal(supplyStock(r.state, 'ins-noquis'), supplyStock(buildSeed(), 'ins-noquis'));
  const broken = structuredClone(v1);
  broken.dishes[0].recipe[0].supplyId = 'no-existe';
  assert.equal(parseSnapshot(JSON.stringify(broken)).ok, false);
  const dup = structuredClone(v1);
  dup.tables.push(dup.tables[0]);
  assert.equal(parseSnapshot(JSON.stringify(dup)).ok, false);
  assert.equal(parseSnapshot(JSON.stringify(v1).slice(0, 500)).ok, false);
  assert.equal(parseSnapshot(JSON.stringify({ ...v1, schemaVersion: 9 })).ok, false);
});

test('Compra recalcula costo promedio ponderado y el plato muestra el costo nuevo', () => {
  let s = buildSeed();
  const stock = supplyStock(s, 'ins-noquis');
  assert.equal(stock, 6000);
  s = ok(s, cmd(valeria, WED_13, 'compra.registrar', { purchaseId: 'pc', target: 'supply', targetId: 'ins-noquis', qty: 2000, unitPrice: 0.52 }, 1));
  assert.equal(s.supplies.find((x) => x.id === 'ins-noquis')!.unitCost, 0.43);
  assert.equal(dishCost(s, s.dishes.find((d) => d.id === 'pl-gnocchi')!).cost, 189.5);
  assert.equal(supplyStock(s, 'ins-noquis'), 8000);
});

test('Anular antes de cocina no descuenta; anular preparado registra merma con su costo', () => {
  let s = buildSeed();
  s = ok(s, cmd(tomas, WED_13, 'orden.abrir', { orderId: 'an', kind: 'mesa', tableId: 'mesa-6', items: [{ itemId: 'an1', kind: 'plato', refId: 'pl-gnocchi' }, { itemId: 'an2', kind: 'plato', refId: 'pl-gnocchi' }] }));
  const st = supplyStock(s, 'ins-noquis');
  s = ok(s, cmd(tomas, WED_13, 'item.estado', { orderId: 'an', itemId: 'an1', to: 'anulado' }, 1));
  assert.equal(supplyStock(s, 'ins-noquis'), st);
  s = ok(s, cmd(lucia, WED_13, 'item.estado', { orderId: 'an', itemId: 'an2', to: 'preparacion' }, 2));
  const noReason = applyCommand(s, cmd(lucia, WED_13, 'item.estado', { orderId: 'an', itemId: 'an2', to: 'anulado' }, 3));
  assert.equal(noReason.ok, false);
  s = ok(s, cmd(lucia, WED_13, 'item.estado', { orderId: 'an', itemId: 'an2', to: 'anulado', reason: 'Se cayó' }, 3));
  const w = s.wastes.find((x) => x.itemId === 'an2')!;
  assert.equal(w.cost, 182);
  assert.equal(supplyStock(s, 'ins-noquis'), st - 250);
});

test('Flujo completo hasta el cierre: margen de orden, precio congelado, conciliación con eventos y exportación', () => {
  let s = buildSeed();
  const at = (t: string) => montevideoIso('2026-12-16', t);
  s = ok(s, cmd(tomas, at('13:00'), 'orden.abrir', { orderId: 'f', kind: 'mesa', tableId: 'mesa-1', items: [{ itemId: 'f1', kind: 'plato', refId: 'pl-gnocchi' }, { itemId: 'f2', kind: 'producto', refId: 'alm-granola' }] }));
  s = ok(s, cmd(lucia, at('13:02'), 'item.estado', { orderId: 'f', itemId: 'f1', to: 'preparacion' }, 1));
  s = ok(s, cmd(lucia, at('13:10'), 'item.estado', { orderId: 'f', itemId: 'f1', to: 'listo' }, 2));
  assert.equal(orderStatus(order(s, 'f')), 'lista');
  s = ok(s, cmd(tomas, at('13:12'), 'item.estado', { orderId: 'f', itemId: 'f1', to: 'entregado' }, 3));
  const early = applyCommand(s, cmd(tomas, at('13:13'), 'orden.cobrar', { orderId: 'f', method: 'efectivo', amount: 830 }, 4));
  assert.equal(early.ok, false); // falta entregar la granola
  s = ok(s, cmd(tomas, at('13:13'), 'item.estado', { orderId: 'f', itemId: 'f2', to: 'entregado' }, 4));
  s = ok(s, cmd(tomas, at('13:40'), 'orden.cobrar', { orderId: 'f', method: 'efectivo', amount: 830 }, 5));
  const o = order(s, 'f');
  assert.equal(o.payment!.amount, 830);
  s = ok(s, cmd(valeria, at('14:00'), 'plato.guardar', { dishId: 'pl-gnocchi', name: 'Gnocchi de remolacha', category: 'caliente', price: 600, recipe: s.dishes[0].recipe }, 1));
  assert.equal(order(s, 'f').items[0].unitPrice, 540);
  const sum = daySummary(s, '2026-12-16');
  const ev = dayFromEvents(s, '2026-12-16')!;
  // El 16 también tiene órdenes de semilla sin eventos: los eventos solo cubren lo hecho desde el registro.
  assert.equal(ev.sales, 830);
  assert.equal(ev.cost, 182 + 180);
  const rows = dayExportRows(s, '2026-12-16').slice(1);
  assert.equal(rows.filter((r) => r[0] === 'venta').reduce((t, r) => t + Number(r[4]), 0), sum.sales);
  assert.equal(Math.round(rows.reduce((t, r) => t + Number(r[5]), 0) * 100) / 100, sum.cost);
});

test('Propuestas: quien crea no decide; aprobar aplica; propuesta vieja da conflicto', () => {
  let s = buildSeed();
  const self = applyCommand(s, cmd(martin, WED_13, 'propuesta.decidir', { proposalId: 'prop-0002', decision: 'aprobada' }));
  assert.equal(self.ok, false);
  const p3 = applyCommand(s, cmd(martin, WED_13, 'propuesta.decidir', { proposalId: 'prop-0003', decision: 'aprobada' }));
  assert.ok(p3.ok);
  const c = p3.state.closings[0];
  assert.equal(c.cashCounted, s.closings[0].cashCounted); // el cierre no se reescribe
  assert.equal(p3.state.adjustments.length, 1);
  s = ok(s, cmd(valeria, WED_13, 'plato.guardar', { dishId: 'pl-chivito', name: 'Chivito de seitán', category: 'caliente', price: 530, recipe: s.dishes[2].recipe }, 1));
  const stale = applyCommand(s, cmd(valeria, WED_13, 'propuesta.decidir', { proposalId: 'prop-0002', decision: 'aprobada' }));
  assert.equal(!stale.ok && stale.code, 'conflicto');
});

test('Semilla: catálogo, 6 comandos (5 aplicados consecutivos, 1 rechazado sin evento) y cierre conciliado', () => {
  const s = buildSeed();
  assert.equal(s.supplies.length, 32);
  assert.equal(s.products.length, 10);
  assert.equal(s.tables.length, 10);
  assert.equal(s.dishes.length, 14);
  assert.equal(s.commands.length, 6);
  const applied = s.commands.filter((c) => c.status === 'aplicado');
  assert.deepEqual(applied.map((c) => c.revision), [1, 2, 3, 4, 5]);
  assert.equal(s.revision, 5);
  const rejected = s.commands.find((c) => c.status === 'rechazado')!;
  assert.equal(s.events.filter((e) => e.commandId === rejected.id).length, 0);
  assert.equal(new Set(s.commands.map((c) => c.id)).size, 6);
  assert.deepEqual(s.proposals.map((p) => p.status).sort(), ['pendiente', 'pendiente', 'rechazada']);
  const parsed = parseSnapshot(JSON.stringify(s));
  assert.ok(parsed.ok, !parsed.ok ? parsed.errors.join(' ') : '');
  const cl = s.closings[0];
  const sum = daySummary(s, cl.businessDate);
  assert.deepEqual([cl.sales, cl.cost, cl.waste, cl.ordersCount], [sum.sales, sum.cost, sum.waste, sum.ordersCount]);
  for (const sup of s.supplies) assert.ok(supplyStock(s, sup.id) >= 0, sup.name);
});

test('Métricas sin datos: ticket y porcentajes muestran Sin datos, no 0', () => {
  const m = metrics(buildSeed(), '2030-01-01', '2030-01-31');
  assert.equal(m.ticket, null);
  assert.equal(m.wastePct, null);
  assert.equal(pct(m.wastePct), 'Sin datos');
  const all = metrics(buildSeed(), '2026-12-01', '2026-12-31');
  const days = all.days.map((d) => daySummary(buildSeed(), d));
  assert.equal(Math.round(days.reduce((t, d) => t + d.sales, 0) * 100) / 100, all.sales);
  assert.equal(Math.round(days.reduce((t, d) => t + d.waste, 0) * 100) / 100, all.waste);
});

console.log(`\n${passed} pruebas OK`);
