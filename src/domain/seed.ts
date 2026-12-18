// Semilla sintética: catálogo del encargo, 32 insumos, 10 productos, 10 mesas, dos semanas de órdenes cobradas,
// 1 cierre, 3 propuestas y 6 comandos de antecedentes (5 aplicados con revisiones 1–5 y 1 rechazado).
// Determinista: mismos datos en cada navegador. Se carga solo si no existe la clave de la app.
import { daySummary } from './calc';
import { montevideoIso } from './clock';
import { fingerprint } from './engine';
import { money, round2, round4 } from './format';
import type {
  Actor,
  Category,
  Command,
  CommandRecord,
  Dish,
  DomainEvent,
  Order,
  OrderItem,
  PayMethod,
  Product,
  Purchase,
  State,
  Supply,
  Unit,
  Waste,
} from './types';

export const ACTORS: Actor[] = [
  { id: 'act-tomas', name: 'Tomás', role: 'salon' },
  { id: 'act-lucia', name: 'Lucía', role: 'cocina' },
  { id: 'act-valeria', name: 'Valeria', role: 'encargado' },
  { id: 'act-martin', name: 'Martín', role: 'encargado' },
];
const [tomas, lucia, valeria, martin] = ACTORS;

// id, nombre, unidad, costo por unidad, stock final deseado, mínimo
const SUPPLIES: [string, string, Unit, number, number, number][] = [
  ['ins-noquis', 'Ñoquis de remolacha caseros', 'g', 0.4, 6000, 1500],
  ['ins-salsa', 'Salsa de tomate y albahaca', 'g', 0.5, 4000, 1000],
  ['ins-nueces', 'Nueces', 'g', 1.2, 1500, 300],
  ['ins-aceite', 'Aceite de oliva', 'ml', 0.4, 3000, 500],
  ['ins-seitan', 'Seitán', 'g', 0.55, 3400, 1000],
  ['ins-pan-chivito', 'Pan de chivito', 'u', 28, 18, 10],
  ['ins-tempeh', 'Tempeh', 'g', 0.7, 1800, 500],
  ['ins-tofu', 'Tofu', 'g', 0.36, 3200, 800],
  ['ins-focaccia', 'Focaccia', 'u', 35, 14, 6],
  ['ins-pan-hamb', 'Pan de hamburguesa', 'u', 22, 24, 10],
  ['ins-medallon', 'Medallón de lentejas y quinoa', 'u', 60, 7, 8],
  ['ins-pan-molde', 'Pan de molde integral (feta)', 'u', 6, 60, 20],
  ['ins-queso', 'Queso vegetal', 'g', 0.9, 1900, 500],
  ['ins-lechuga', 'Lechuga', 'g', 0.15, 1600, 500],
  ['ins-tomate', 'Tomate', 'g', 0.12, 3000, 800],
  ['ins-papas', 'Papas para fritar', 'g', 0.1, 8000, 2000],
  ['ins-masa-curry', 'Masa de curry para ravioles', 'g', 0.3, 2600, 800],
  ['ins-relleno', 'Relleno de puerros y hongos', 'g', 0.8, 1800, 600],
  ['ins-mayo', 'Mayonesa vegana', 'g', 0.45, 1400, 400],
  ['ins-leche-avena', 'Leche de avena', 'ml', 0.12, 9000, 3000],
  ['ins-cafe', 'Café en grano', 'g', 1.5, 2400, 800],
  ['ins-harina', 'Harina', 'g', 0.05, 18000, 5000],
  ['ins-cacao', 'Cacao amargo', 'g', 0.6, 1600, 500],
  ['ins-azucar', 'Azúcar mascabo', 'g', 0.08, 9000, 2000],
  ['ins-remolacha', 'Remolacha', 'g', 0.06, 3500, 1000],
  ['ins-canela', 'Canela molida', 'g', 1.1, 90, 100],
  ['ins-castanas', 'Castañas de cajú', 'g', 1.4, 2600, 800],
  ['ins-limon', 'Limón', 'u', 8, 30, 10],
  ['ins-arandanos', 'Arándanos', 'g', 0.9, 1200, 400],
  ['ins-margarina', 'Margarina vegetal', 'g', 0.25, 3600, 1000],
  ['ins-crema-coco', 'Crema de coco', 'ml', 0.3, 2800, 800],
  ['ins-hojas', 'Mix de hojas verdes', 'g', 0.25, 1700, 500],
];

const DISHES: [string, string, Category, number, [string, number][]][] = [
  ['pl-gnocchi', 'Gnocchi de remolacha', 'caliente', 540, [['ins-noquis', 250], ['ins-salsa', 120], ['ins-nueces', 15], ['ins-aceite', 10]]],
  ['pl-ravioles', 'Ravioles de masa de curry rellenos de puerros y hongos', 'caliente', 560, [['ins-masa-curry', 180], ['ins-relleno', 150], ['ins-aceite', 15], ['ins-crema-coco', 40]]],
  ['pl-chivito', 'Chivito de seitán', 'caliente', 520, [['ins-seitan', 170], ['ins-pan-chivito', 1], ['ins-queso', 40], ['ins-lechuga', 30], ['ins-tomate', 50], ['ins-mayo', 30], ['ins-papas', 200], ['ins-aceite', 30]]],
  ['pl-hamburguesa', 'Hamburguesa de la casa', 'caliente', 490, [['ins-pan-hamb', 1], ['ins-medallon', 1], ['ins-lechuga', 20], ['ins-tomate', 40], ['ins-mayo', 20], ['ins-papas', 200], ['ins-aceite', 25]]],
  ['pl-tostado', 'Tostado con tempeh', 'caliente', 390, [['ins-pan-molde', 2], ['ins-tempeh', 80], ['ins-queso', 30], ['ins-tomate', 30], ['ins-margarina', 10]]],
  ['pl-ensalada', 'Ensalada de tofu', 'corta', 450, [['ins-tofu', 150], ['ins-hojas', 100], ['ins-tomate', 80], ['ins-castanas', 20], ['ins-aceite', 15]]],
  ['pl-focaccia', 'Sándwich de focaccia', 'corta', 380, [['ins-focaccia', 1], ['ins-tofu', 60], ['ins-queso', 30], ['ins-tomate', 40], ['ins-hojas', 30], ['ins-aceite', 10]]],
  ['pl-brownie', 'Brownie de remolacha', 'pasteleria', 220, [['ins-harina', 40], ['ins-cacao', 25], ['ins-azucar', 50], ['ins-remolacha', 60], ['ins-margarina', 40], ['ins-nueces', 15]]],
  ['pl-cinnamon', 'Cinnamon roll', 'pasteleria', 190, [['ins-harina', 80], ['ins-azucar', 30], ['ins-canela', 4], ['ins-margarina', 30], ['ins-leche-avena', 40]]],
  ['pl-cheesecake', 'Cheesecake', 'pasteleria', 260, [['ins-castanas', 50], ['ins-crema-coco', 40], ['ins-azucar', 25], ['ins-limon', 0.25], ['ins-harina', 20], ['ins-margarina', 20]]],
  ['pl-tiramisu', 'Tiramisú', 'pasteleria', 270, [['ins-cafe', 10], ['ins-castanas', 40], ['ins-crema-coco', 50], ['ins-cacao', 5], ['ins-harina', 25], ['ins-azucar', 25]]],
  ['pl-redvelvet', 'Torta red velvet', 'pasteleria', 260, [['ins-harina', 60], ['ins-remolacha', 40], ['ins-cacao', 10], ['ins-azucar', 45], ['ins-margarina', 35], ['ins-castanas', 25], ['ins-leche-avena', 30]]],
  ['pl-cuadrado', 'Cuadrado de limón y arándanos', 'pasteleria', 210, [['ins-harina', 40], ['ins-margarina', 30], ['ins-azucar', 35], ['ins-limon', 0.5], ['ins-arandanos', 30]]],
  ['pl-cafe', 'Café', 'bebidas', 140, [['ins-cafe', 18], ['ins-leche-avena', 120]]],
];

// id, nombre, costo, precio, stock final, mínimo
const PRODUCTS: [string, string, number, number, number, number][] = [
  ['alm-bebida', 'Bebida vegetal de almendras 1 L', 120, 190, 14, 6],
  ['alm-granola', 'Granola artesanal 500 g', 180, 290, 9, 4],
  ['alm-mani', 'Mantequilla de maní 350 g', 150, 250, 3, 4],
  ['alm-yerba', 'Yerba orgánica 1 kg', 160, 260, 12, 5],
  ['alm-tahini', 'Pasta de sésamo 200 g', 130, 220, 6, 3],
  ['alm-galletas', 'Galletitas de avena 200 g', 70, 130, 20, 8],
  ['alm-mermelada', 'Mermelada de frutos rojos 300 g', 90, 160, 10, 4],
  ['alm-garbanzo', 'Harina de garbanzo 1 kg', 85, 150, 8, 4],
  ['alm-levadura', 'Levadura nutricional 100 g', 110, 190, 5, 3],
  ['alm-chocolate', 'Chocolate amargo 70 % 100 g', 95, 170, 0, 5],
];

function mulberry32(a: number) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const HISTORY_DAYS = ['2026-12-07', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13', '2026-12-14', '2026-12-16', '2026-12-17'];
const WEEKEND = new Set(['2026-12-12', '2026-12-13']);
// Popularidad relativa para elegir platos en la historia.
const WEIGHT: Record<string, number> = {
  'pl-gnocchi': 9, 'pl-ravioles': 3, 'pl-chivito': 7, 'pl-hamburguesa': 4, 'pl-tostado': 3,
  'pl-ensalada': 4, 'pl-focaccia': 4, 'pl-brownie': 7, 'pl-cinnamon': 4, 'pl-cheesecake': 2,
  'pl-tiramisu': 2, 'pl-redvelvet': 2, 'pl-cuadrado': 2, 'pl-cafe': 14,
};
const addMin = (iso: string, m: number) => new Date(new Date(iso).getTime() + m * 60000).toISOString();
const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

export function buildSeed(): State {
  const rnd = mulberry32(20261218);
  const pick = <T,>(xs: T[]) => xs[Math.floor(rnd() * xs.length)];
  const cost = new Map(SUPPLIES.map((s) => [s[0], s[3]]));
  const used = new Map<string, number>();
  const sold = new Map<string, number>();
  const bought = new Map<string, number>();
  const add = (m: Map<string, number>, k: string, v: number) => m.set(k, (m.get(k) ?? 0) + v);

  const dishes: Dish[] = DISHES.map(([id, name, category, price, r]) => ({
    id, name, category, price, archived: false, version: 1,
    recipe: r.map(([supplyId, qty]) => ({ supplyId, qty })),
  }));
  const products: Product[] = PRODUCTS.map(([id, name, unitCost, price, , min]) => ({ id, name, unitCost, price, min, archived: false, version: 1 }));
  const tables = Array.from({ length: 10 }, (_, i) => ({ id: `mesa-${i + 1}`, name: `Mesa ${i + 1}`, zone: (i < 6 ? 'salon' : 'patio') as 'salon' | 'patio' }));

  const orders: Order[] = [];
  const wastes: Waste[] = [];
  const purchases: Purchase[] = [];
  let itemSeq = 0;

  const prepare = (d: Dish, at: string): Pick<OrderItem, 'consumption' | 'cost'> => {
    const consumption = d.recipe.map((l) => ({ supplyId: l.supplyId, qty: l.qty, unitCost: cost.get(l.supplyId)! }));
    for (const c of consumption) add(used, c.supplyId, c.qty);
    at;
    return { consumption, cost: round2(consumption.reduce((t, c) => t + c.qty * c.unitCost, 0)) };
  };

  for (const date of HISTORY_DAYS) {
    // Compra de tofu la tarde del 16: recalcula el costo promedio para lo que viene después.
    if (date === '2026-12-17') {
      const prevStock = 1400;
      const prevCost = cost.get('ins-tofu')!;
      const newCost = round4((prevStock * prevCost + 2000 * 0.33) / (prevStock + 2000));
      purchases.push({
        id: 'com-0001', target: 'supply', targetId: 'ins-tofu', qty: 2000, unitPrice: 0.33, supplier: 'Proveedor de soja',
        prevStock, prevCost, newCost, at: montevideoIso('2026-12-16', '18:30'), businessDate: '2026-12-16', byId: valeria.id,
      });
      add(bought, 'ins-tofu', 2000);
      cost.set('ins-tofu', newCost);
    }
    const weekend = WEEKEND.has(date);
    const n = weekend ? 7 : 9;
    let takeaway = 0;
    for (let k = 0; k < n; k++) {
      const start = weekend ? 12 * 60 + 5 : 9 * 60 + 10;
      const minute = start + Math.floor(((k + rnd() * 0.8) / n) * (19 * 60 + 5 - start));
      const at = montevideoIso(date, hhmm(minute));
      const hot = !weekend && minute <= 15 * 60 + 30;
      const pool = dishes.filter((d) => hot || d.category !== 'caliente');
      const total = pool.reduce((t, d) => t + WEIGHT[d.id], 0);
      const choose = () => {
        let r = rnd() * total;
        for (const d of pool) if ((r -= WEIGHT[d.id]) <= 0) return d;
        return pool[0];
      };
      const items: OrderItem[] = [];
      const count = 1 + Math.floor(rnd() * 4);
      for (let j = 0; j < count; j++) {
        const d = choose();
        items.push({
          id: `it-h${++itemSeq}`, kind: 'plato', refId: d.id, name: d.name, category: d.category, unitPrice: d.price,
          state: 'entregado', addedAt: at, ...prepare(d, at),
          preparedAt: addMin(at, 4), readyAt: addMin(at, 15), deliveredAt: addMin(at, 18),
        });
      }
      if (rnd() < 0.25) {
        const p = pick(products.filter((x) => x.id !== 'alm-chocolate'));
        add(sold, p.id, 1);
        items.push({
          id: `it-h${++itemSeq}`, kind: 'producto', refId: p.id, name: p.name, category: 'almacen', unitPrice: p.price,
          state: 'entregado', addedAt: at, cost: p.unitCost, deliveredAt: addMin(at, 2),
        });
      }
      const isTakeaway = rnd() < 0.2;
      const method: PayMethod = pick(['efectivo', 'efectivo', 'tarjeta', 'tarjeta', 'tarjeta', 'transferencia']);
      const amount = round2(items.reduce((t, i) => t + i.unitPrice, 0));
      orders.push({
        id: `ord-${date.replaceAll('-', '')}-${k + 1}`,
        kind: isTakeaway ? 'llevar' : 'mesa',
        ...(isTakeaway
          ? { takeawayName: pick(['Sofía', 'Joaquín', 'Ana', 'Bruno', 'Carla', 'Diego']), takeawayNumber: ++takeaway }
          : { tableId: `mesa-${1 + Math.floor(rnd() * 10)}` }),
        businessDate: date, openedAt: at, openedById: tomas.id, items,
        payment: { method, amount, at: addMin(at, 40), businessDate: date, byId: tomas.id },
        version: items.length * 3 + 2,
      });
    }
  }

  // Un chivito anulado ya en preparación el 17: queda como merma con el costo de su receta.
  const o17 = orders.find((o) => o.id === 'ord-20261217-3')!;
  const chivito = dishes.find((d) => d.id === 'pl-chivito')!;
  const vAt = addMin(o17.openedAt, 6);
  const voided: OrderItem = {
    id: `it-h${++itemSeq}`, kind: 'plato', refId: chivito.id, name: chivito.name, category: 'caliente', unitPrice: chivito.price,
    state: 'anulado', addedAt: o17.openedAt, ...prepare(chivito, vAt), preparedAt: addMin(o17.openedAt, 3),
    voidedAt: vAt, voidReason: 'Se quemó el pan en la plancha',
  };
  o17.items.push(voided);
  wastes.push({
    id: `mer-h-${voided.id}`, kind: 'item', orderId: o17.id, itemId: voided.id, cost: voided.cost!, reason: voided.voidReason!,
    at: vAt, businessDate: '2026-12-17', byId: lucia.id,
  });
  // Merma directa de insumo.
  wastes.push({
    id: 'mer-0001', kind: 'insumo', supplyId: 'ins-leche-avena', qty: 1000, cost: round2(1000 * 0.12),
    reason: 'Cartón vencido', at: montevideoIso('2026-12-10', '09:15'), businessDate: '2026-12-10', byId: lucia.id,
  });
  add(used, 'ins-leche-avena', 1000);

  const supplies: Supply[] = SUPPLIES.map(([id, name, unit, , , min]) => ({
    id, name, unit, unitCost: cost.get(id)!, min, archived: false, version: id === 'ins-tofu' ? 2 : 1,
  }));
  const openAt = montevideoIso('2026-12-06', '20:00');
  const stockOpenings = [
    ...SUPPLIES.map(([id, , , , final]) => ({
      id: `ini-${id}`, target: 'supply' as const, targetId: id,
      qty: Math.round((final + (used.get(id) ?? 0) - (bought.get(id) ?? 0)) * 1000) / 1000, at: openAt,
    })),
    ...PRODUCTS.map(([id, , , , final]) => ({
      id: `ini-${id}`, target: 'product' as const, targetId: id, qty: final + (sold.get(id) ?? 0), at: openAt,
    })),
  ];

  const state: State = {
    schemaVersion: 2, revision: 0, tables, supplies, dishes, products, orders, stockOpenings, purchases, wastes,
    closings: [], adjustments: [], proposals: [], events: [], commands: [],
  };

  // ---------- Antecedentes: 5 comandos aplicados (revisiones 1–5) y 1 rechazado ----------
  const applied = (
    id: string, rev: number, type: Command['type'], entity: string, entityId: string, actor: Actor, at: string,
    expected: number | null, data: Record<string, unknown>, result: Record<string, unknown>, ev: Omit<DomainEvent, 'id' | 'commandId' | 'at'>,
  ) => {
    const cmd: Command = { id, type, entity, entityId, actor, at, expectedRevision: expected, data };
    const rec: CommandRecord = { ...cmd, status: 'aplicado', fingerprint: fingerprint(cmd), revision: rev, result };
    state.commands.push(rec);
    state.events.push({ id: `${id}:e1`, commandId: id, at, ...ev });
    state.revision = rev;
  };

  const cheesecake = dishes.find((d) => d.id === 'pl-cheesecake')!;
  const lighter = cheesecake.recipe.map((l) => (l.supplyId === 'ins-castanas' ? { ...l, qty: 35 } : l));
  const at1 = montevideoIso('2026-12-16', '10:00');
  state.proposals.push({
    id: 'prop-0001', entity: 'dish', entityId: 'pl-cheesecake', baseVersion: 1, changes: { recipe: lighter },
    reason: 'Bajar castañas de 50 g a 35 g para bajar el costo', createdBy: lucia, createdAt: at1, status: 'pendiente',
  });
  applied('cmd-0001', 1, 'propuesta.crear', 'proposal', 'prop-0001', lucia, at1, 1,
    { proposalId: 'prop-0001', entity: 'dish', entityId: 'pl-cheesecake', changes: { recipe: lighter }, reason: 'Bajar castañas de 50 g a 35 g para bajar el costo' },
    { proposalId: 'prop-0001' },
    { type: 'propuesta.creada', entity: 'proposal', entityId: 'prop-0001', to: 'Pendiente', effect: 'Propuesta sobre pl-cheesecake (revisión 1).', reason: 'Bajar castañas de 50 g a 35 g para bajar el costo', businessDate: '2026-12-16' });

  const at2 = montevideoIso('2026-12-16', '17:00');
  Object.assign(state.proposals[0], { status: 'rechazada', decidedBy: valeria, decidedAt: at2, decisionNote: 'Con menos castañas pierde cremosidad; mejor revisar el precio.' });
  applied('cmd-0002', 2, 'propuesta.decidir', 'proposal', 'prop-0001', valeria, at2, null,
    { proposalId: 'prop-0001', decision: 'rechazada', note: 'Con menos castañas pierde cremosidad; mejor revisar el precio.' },
    { proposalId: 'prop-0001', status: 'rechazada' },
    { type: 'propuesta.rechazada', entity: 'proposal', entityId: 'prop-0001', from: 'Pendiente', to: 'Rechazada', effect: 'Rechazada: no cambia ningún registro.', reason: 'Con menos castañas pierde cremosidad; mejor revisar el precio.', businessDate: '2026-12-16' });

  const at3 = montevideoIso('2026-12-17', '18:00');
  const reason3 = 'El chivito tiene un costo del 41 %: llevarlo a $580 lo deja en 36,8 %';
  state.proposals.push({
    id: 'prop-0002', entity: 'dish', entityId: 'pl-chivito', baseVersion: 1, changes: { price: 580 },
    reason: reason3, createdBy: martin, createdAt: at3, status: 'pendiente',
  });
  applied('cmd-0003', 3, 'propuesta.crear', 'proposal', 'prop-0002', martin, at3, 1,
    { proposalId: 'prop-0002', entity: 'dish', entityId: 'pl-chivito', changes: { price: 580 }, reason: reason3 },
    { proposalId: 'prop-0002' },
    { type: 'propuesta.creada', entity: 'proposal', entityId: 'prop-0002', to: 'Pendiente', effect: 'Propuesta sobre pl-chivito (revisión 1).', reason: reason3, businessDate: '2026-12-17' });

  const sum = daySummary(state, '2026-12-17');
  const counted = round2(sum.cashExpected - 50);
  const at4 = montevideoIso('2026-12-17', '20:15');
  const { date: _date, ...snap } = sum;
  _date;
  state.closings.push({ id: 'cie-20261217', businessDate: '2026-12-17', closedAt: at4, closedById: valeria.id, ...snap, cashCounted: counted, cashDiff: round2(counted - sum.cashExpected) });
  applied('cmd-0004', 4, 'cierre.confirmar', 'closing', 'cie-20261217', valeria, at4, null,
    { closingId: 'cie-20261217', businessDate: '2026-12-17', cashCounted: counted },
    { closingId: 'cie-20261217' },
    { type: 'cierre.confirmado', entity: 'closing', entityId: 'cie-20261217', effect: `Cierre del 2026-12-17: ventas ${money(sum.sales)}, costo ${money(sum.cost)}, margen ${money(sum.margin)}, mermas ${money(sum.waste)}, diferencia de caja −$50.`, businessDate: '2026-12-17' });

  const at5 = montevideoIso('2026-12-17', '20:40');
  const reason5 = 'Al recontar apareció un billete de $50 en el sobre de propinas';
  state.proposals.push({
    id: 'prop-0003', entity: 'closing', entityId: 'cie-20261217', baseVersion: 1, changes: { cashCounted: sum.cashExpected },
    reason: reason5, createdBy: valeria, createdAt: at5, status: 'pendiente',
  });
  applied('cmd-0005', 5, 'propuesta.crear', 'proposal', 'prop-0003', valeria, at5, 1,
    { proposalId: 'prop-0003', entity: 'closing', entityId: 'cie-20261217', changes: { cashCounted: sum.cashExpected }, reason: reason5 },
    { proposalId: 'prop-0003' },
    { type: 'propuesta.creada', entity: 'proposal', entityId: 'prop-0003', to: 'Pendiente', effect: 'Propuesta de ajuste sobre el cierre del 17/12 (revisión 1).', reason: reason5, businessDate: '2026-12-17' });

  const rej: Command = {
    id: 'cmd-0006', type: 'propuesta.decidir', entity: 'proposal', entityId: 'prop-0002', actor: martin,
    at: montevideoIso('2026-12-17', '18:05'), expectedRevision: null, data: { proposalId: 'prop-0002', decision: 'aprobada', note: '' },
  };
  state.commands.push({ ...rej, status: 'rechazado', fingerprint: fingerprint(rej), error: 'Quien crea una propuesta no puede decidirla: tiene que revisarla otra persona.' });
  return state;
}

/** Copia v1 de prueba: mismas entidades que la semilla, sin revisión, eventos ni comandos. */
export function buildSeedV1() {
  const { schemaVersion: _v, revision: _r, events: _e, commands: _c, ...entities } = buildSeed();
  _v; _r; _e; _c;
  return { schemaVersion: 1 as const, ...entities };
}
