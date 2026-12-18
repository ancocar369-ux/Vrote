// Cálculos derivados: nunca se guardan, se reconstruyen desde los registros de origen.
import { band, type Band, weekStart } from './clock';
import { ratio, round2 } from './format';
import type { Closing, Dish, Order, OrderItem, RecipeLine, State } from './types';

export type OrderStatus = 'abierta' | 'en_cocina' | 'lista' | 'entregada' | 'cobrada' | 'anulada';
export const orderStatusLabel: Record<OrderStatus, string> = {
  abierta: 'Abierta',
  en_cocina: 'En cocina',
  lista: 'Lista',
  entregada: 'Entregada',
  cobrada: 'Cobrada',
  anulada: 'Anulada',
};

export const activeItems = (o: Order) => o.items.filter((i) => i.state !== 'anulado');

export function orderStatus(o: Order): OrderStatus {
  if (o.voidedAt) return 'anulada';
  if (o.payment) return 'cobrada';
  const items = activeItems(o);
  if (items.length === 0 || items.every((i) => i.state === 'pedido')) return 'abierta';
  if (items.every((i) => i.state === 'entregado')) return 'entregada';
  if (items.every((i) => i.state === 'listo' || i.state === 'entregado')) return 'lista';
  return 'en_cocina';
}
export const isOrderOpen = (o: Order) => !o.voidedAt && !o.payment;

export const orderTotal = (o: Order) => round2(activeItems(o).reduce((s, i) => s + i.unitPrice, 0));
/** Costo de lo vendido de una orden: recetas consumidas y productos entregados (valores congelados). */
export const orderCost = (o: Order) => round2(activeItems(o).reduce((s, i) => s + (i.cost ?? 0), 0));
export const orderSales = (o: Order) => o.payment?.amount ?? 0;
export const orderMargin = (o: Order) => round2(orderSales(o) - orderCost(o));

export function orderLabel(s: State, o: Order) {
  if (o.kind === 'mesa') return s.tables.find((t) => t.id === o.tableId)?.name ?? 'Mesa';
  return `Para llevar #${o.takeawayNumber} · ${o.takeawayName}`;
}

/** «2 cafés, 1 gnocchi» para títulos cortos. */
export function itemsSummary(items: OrderItem[]) {
  const counts = new Map<string, number>();
  for (const i of items) counts.set(i.name, (counts.get(i.name) ?? 0) + 1);
  return [...counts].map(([n, c]) => `${c} ${n}`).join(', ');
}

// ---------- Stock ----------

export interface StockView {
  supply: Map<string, number>;
  product: Map<string, number>;
  reservedSupply: Map<string, number>;
  reservedProduct: Map<string, number>;
}
const cache = new WeakMap<State, StockView>();
const add = (m: Map<string, number>, k: string, v: number) => m.set(k, (m.get(k) ?? 0) + v);

/**
 * Stock físico = inventario inicial + compras − recetas consumidas − mermas de insumo (productos: − entregados).
 * Reservado = lo pedido que todavía no se consumió ni entregó (no baja el stock físico).
 */
export function stockView(s: State): StockView {
  const hit = cache.get(s);
  if (hit) return hit;
  const v: StockView = { supply: new Map(), product: new Map(), reservedSupply: new Map(), reservedProduct: new Map() };
  for (const o of s.stockOpenings) add(o.target === 'supply' ? v.supply : v.product, o.targetId, o.qty);
  for (const p of s.purchases) add(p.target === 'supply' ? v.supply : v.product, p.targetId, p.qty);
  for (const w of s.wastes) if (w.kind === 'insumo' && w.supplyId) add(v.supply, w.supplyId, -(w.qty ?? 0));
  const dishes = new Map(s.dishes.map((d) => [d.id, d]));
  for (const o of s.orders) {
    for (const i of o.items) {
      if (i.consumption) for (const c of i.consumption) add(v.supply, c.supplyId, -c.qty);
      if (i.kind === 'producto' && i.state === 'entregado') add(v.product, i.refId, -1);
      if (o.voidedAt || o.payment) continue;
      if (i.kind === 'plato' && i.state === 'pedido') {
        for (const l of dishes.get(i.refId)?.recipe ?? []) add(v.reservedSupply, l.supplyId, l.qty);
      }
      if (i.kind === 'producto' && i.state === 'listo') add(v.reservedProduct, i.refId, 1);
    }
  }
  for (const [k, n] of v.supply) v.supply.set(k, Math.round(n * 1000) / 1000);
  cache.set(s, v);
  return v;
}

/** El motor modifica una copia: borra la caché de esa copia tras cada cambio. */
export const invalidateStock = (s: State) => cache.delete(s);

export const supplyStock = (s: State, id: string) => stockView(s).supply.get(id) ?? 0;
export const productStock = (s: State, id: string) => stockView(s).product.get(id) ?? 0;

// ---------- Costos ----------

export function recipeCost(s: State, recipe: RecipeLine[]) {
  const sup = new Map(s.supplies.map((x) => [x.id, x]));
  return round2(recipe.reduce((t, l) => t + l.qty * (sup.get(l.supplyId)?.unitCost ?? 0), 0));
}
export function dishCost(s: State, d: Dish) {
  const cost = recipeCost(s, d.recipe);
  return { cost, margin: round2(d.price - cost), pct: ratio(cost, d.price) };
}

/** Insumos que no alcanzan para una porción más (descontando lo ya reservado). Vacío = disponible. */
export function dishShortages(s: State, d: Dish) {
  const v = stockView(s);
  const sup = new Map(s.supplies.map((x) => [x.id, x]));
  return d.recipe
    .filter((l) => (v.supply.get(l.supplyId) ?? 0) - (v.reservedSupply.get(l.supplyId) ?? 0) < l.qty)
    .map((l) => sup.get(l.supplyId)?.name ?? l.supplyId);
}
export function productAvailable(s: State, id: string) {
  const v = stockView(s);
  return (v.product.get(id) ?? 0) - (v.reservedProduct.get(id) ?? 0);
}

// ---------- Cierre y métricas ----------

export interface DaySummary {
  date: string;
  orderIds: string[];
  ordersCount: number;
  sales: number;
  cost: number;
  margin: number;
  waste: number;
  cashExpected: number;
}

export const paidOn = (s: State, date: string) =>
  s.orders.filter((o) => o.payment && o.payment.businessDate === date);

/** Resumen del día desde órdenes cobradas (por fecha de cobro) y mermas registradas ese día. */
export function daySummary(s: State, date: string): DaySummary {
  const paid = paidOn(s, date);
  const sales = round2(paid.reduce((t, o) => t + orderSales(o), 0));
  const cost = round2(paid.reduce((t, o) => t + orderCost(o), 0));
  return {
    date,
    orderIds: paid.map((o) => o.id),
    ordersCount: paid.length,
    sales,
    cost,
    margin: round2(sales - cost),
    waste: round2(s.wastes.filter((w) => w.businessDate === date).reduce((t, w) => t + w.cost, 0)),
    cashExpected: round2(
      paid.filter((o) => o.payment?.method === 'efectivo').reduce((t, o) => t + orderSales(o), 0),
    ),
  };
}

/** Totales reconstruidos solo desde los eventos de cobro y merma del día. null = no hay eventos de ese día. */
export function dayFromEvents(s: State, date: string) {
  const ev = s.events.filter((e) => e.businessDate === date && e.amounts);
  if (ev.length === 0) return null;
  const sales = round2(ev.reduce((t, e) => t + (e.amounts?.sales ?? 0), 0));
  const cost = round2(ev.reduce((t, e) => t + (e.amounts?.cost ?? 0), 0));
  return { sales, cost, margin: round2(sales - cost), waste: round2(ev.reduce((t, e) => t + (e.amounts?.waste ?? 0), 0)) };
}

/** Efectivo contado vigente: el del cierre o el del último ajuste aprobado. */
export function closingCounted(s: State, c: Closing) {
  const adj = s.adjustments.filter((a) => a.closingId === c.id);
  return adj.length ? adj[adj.length - 1].to : c.cashCounted;
}
export const closingVersion = (s: State, c: Closing) => 1 + s.adjustments.filter((a) => a.closingId === c.id).length;

export interface Metrics {
  weeks: { week: string; sales: number; margin: number; costPct: number | null; orders: number }[];
  ticket: number | null;
  sales: number;
  cost: number;
  margin: number;
  waste: number;
  wastePct: number | null;
  orders: number;
  dishes: { id: string; name: string; qty: number; margin: number; sales: number }[];
  bands: Record<Band, { sales: number; orders: number }>;
  days: string[];
}

/** Métricas de órdenes cobradas entre dos fechas locales (inclusive). */
export function metrics(s: State, from: string, to: string): Metrics {
  const paid = s.orders.filter((o) => o.payment && o.payment.businessDate >= from && o.payment.businessDate <= to);
  const weeks = new Map<string, { sales: number; cost: number; orders: number }>();
  const dishes = new Map<string, { id: string; name: string; qty: number; margin: number; sales: number }>();
  const bands: Metrics['bands'] = {
    manana: { sales: 0, orders: 0 },
    mediodia: { sales: 0, orders: 0 },
    tarde: { sales: 0, orders: 0 },
  };
  const days = new Set<string>();
  for (const o of paid) {
    const date = o.payment!.businessDate;
    days.add(date);
    const w = weekStart(date);
    const cur = weeks.get(w) ?? { sales: 0, cost: 0, orders: 0 };
    cur.sales += orderSales(o);
    cur.cost += orderCost(o);
    cur.orders += 1;
    weeks.set(w, cur);
    const b = bands[band(o.openedAt)];
    b.sales += orderSales(o);
    b.orders += 1;
    for (const i of activeItems(o)) {
      if (i.kind !== 'plato') continue;
      const d = dishes.get(i.refId) ?? { id: i.refId, name: i.name, qty: 0, margin: 0, sales: 0 };
      d.qty += 1;
      d.sales += i.unitPrice;
      d.margin += i.unitPrice - (i.cost ?? 0);
      dishes.set(i.refId, d);
    }
  }
  for (const w of s.wastes) if (w.businessDate >= from && w.businessDate <= to) days.add(w.businessDate);
  const sales = round2(paid.reduce((t, o) => t + orderSales(o), 0));
  const cost = round2(paid.reduce((t, o) => t + orderCost(o), 0));
  const waste = round2(
    s.wastes.filter((w) => w.businessDate >= from && w.businessDate <= to).reduce((t, w) => t + w.cost, 0),
  );
  return {
    weeks: [...weeks]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([week, v]) => ({
        week,
        sales: round2(v.sales),
        margin: round2(v.sales - v.cost),
        costPct: ratio(v.cost, v.sales),
        orders: v.orders,
      })),
    ticket: paid.length ? round2(sales / paid.length) : null,
    sales,
    cost,
    margin: round2(sales - cost),
    waste,
    wastePct: ratio(waste, sales),
    orders: paid.length,
    dishes: [...dishes.values()]
      .map((d) => ({ ...d, margin: round2(d.margin), sales: round2(d.sales) }))
      .sort((a, b) => b.margin - a.margin),
    bands: Object.fromEntries(
      Object.entries(bands).map(([k, v]) => [k, { sales: round2(v.sales), orders: v.orders }]),
    ) as Metrics['bands'],
    days: [...days].sort(),
  };
}

export type Quadrant = 'estrella' | 'popular' | 'rentable' | 'revisar';
export const quadrantLabel: Record<Quadrant, string> = {
  estrella: 'Estrellas: se venden mucho y dejan mucho',
  popular: 'Populares: se venden mucho, dejan poco',
  rentable: 'Rentables: dejan mucho, se venden poco',
  revisar: 'A revisar: se venden poco y dejan poco',
};
/** Matriz: cantidad y margen total contra el promedio de los platos vendidos en el período. */
export function quadrants(list: Metrics['dishes']) {
  const out: Record<Quadrant, Metrics['dishes']> = { estrella: [], popular: [], rentable: [], revisar: [] };
  if (!list.length) return { out, avgQty: null, avgMargin: null };
  const avgQty = list.reduce((t, d) => t + d.qty, 0) / list.length;
  const avgMargin = list.reduce((t, d) => t + d.margin, 0) / list.length;
  for (const d of list) {
    const hiQ = d.qty >= avgQty;
    const hiM = d.margin >= avgMargin;
    out[hiQ && hiM ? 'estrella' : hiQ ? 'popular' : hiM ? 'rentable' : 'revisar'].push(d);
  }
  return { out, avgQty: round2(avgQty), avgMargin: round2(avgMargin) };
}

/** Filas de exportación de un día (una por ítem cobrado y una por merma); sus totales concilian con daySummary. */
export function dayExportRows(s: State, date: string) {
  const rows: string[][] = [['tipo', 'orden', 'item', 'detalle', 'venta', 'costo', 'merma']];
  for (const o of paidOn(s, date)) {
    for (const i of activeItems(o)) {
      rows.push(['venta', o.id, i.id, i.name, String(i.unitPrice), String(i.cost ?? 0), '0']);
    }
  }
  for (const w of s.wastes.filter((x) => x.businessDate === date)) {
    rows.push(['merma', w.orderId ?? '', w.itemId ?? w.supplyId ?? '', w.reason, '0', '0', String(w.cost)]);
  }
  return rows;
}
