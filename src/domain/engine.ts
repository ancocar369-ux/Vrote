// Motor de comandos: valida entradas, referencias, permisos, estado previo y revisión esperada, y produce un estado
// nuevo con su evento. Nada se escribe hasta que todo el comando es válido (se trabaja sobre una copia).
import {
  activeItems,
  daySummary,
  closingCounted,
  closingVersion,
  invalidateStock,
  isOrderOpen,
  orderCost,
  orderLabel,
  orderStatus,
  orderStatusLabel,
  orderTotal,
  itemsSummary,
  productAvailable,
  stockView,
  supplyStock,
} from './calc';
import { businessDate, closedReason, isHotKitchenOpen, isOpen } from './clock';
import { itemStateLabel, money, qty as fmtQty, round2, round4, unitMoney } from './format';
import type {
  Actor,
  Category,
  Command,
  CommandType,
  DomainEvent,
  ItemState,
  Order,
  OrderItem,
  PayMethod,
  RecipeLine,
  Role,
  State,
  Unit,
} from './types';

export class Rejection extends Error {
  constructor(
    public code: 'conflicto' | 'invalido' | 'permiso' | 'agotado' | 'franja' | 'faltante' | 'id_reutilizado',
    message: string,
  ) {
    super(message);
  }
}

export type ApplyResult =
  | { ok: true; state: State; result: Record<string, unknown>; duplicate: boolean }
  | { ok: false; code: Rejection['code']; message: string };

/** Transiciones válidas de un ítem. */
export const ITEM_TRANSITIONS: Record<ItemState, ItemState[]> = {
  pedido: ['preparacion', 'anulado'],
  preparacion: ['listo', 'anulado'],
  listo: ['entregado', 'anulado'],
  entregado: [],
  anulado: [],
};
const TRANSITION_ROLES: Partial<Record<ItemState, Role[]>> = {
  preparacion: ['cocina', 'encargado'],
  listo: ['cocina', 'encargado'],
  entregado: ['salon', 'cocina', 'encargado'],
  anulado: ['salon', 'cocina', 'encargado'],
};

const ROLES: Record<CommandType, Role[]> = {
  'orden.abrir': ['salon', 'encargado'],
  'orden.agregar': ['salon', 'encargado'],
  'item.estado': ['salon', 'cocina', 'encargado'],
  'orden.cobrar': ['salon', 'encargado'],
  'orden.anular': ['salon', 'encargado'],
  'compra.registrar': ['encargado'],
  'merma.insumo': ['cocina', 'encargado'],
  'plato.guardar': ['encargado'],
  'plato.archivar': ['encargado'],
  'insumo.guardar': ['encargado'],
  'insumo.archivar': ['encargado'],
  'producto.guardar': ['encargado'],
  'producto.archivar': ['encargado'],
  'cierre.confirmar': ['encargado'],
  'propuesta.crear': ['cocina', 'encargado'],
  'propuesta.decidir': ['encargado'],
};

/** Huella de los datos del comando: mismo id + misma huella = mismo comando. */
export function fingerprint(c: Pick<Command, 'type' | 'entity' | 'entityId' | 'data'>) {
  return stable({ type: c.type, entity: c.entity, entityId: c.entityId ?? null, data: c.data });
}
function stable(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stable).join(',')}]`;
  if (v && typeof v === 'object') {
    return `{${Object.keys(v)
      .filter((k) => (v as Record<string, unknown>)[k] !== undefined)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${stable((v as Record<string, unknown>)[k])}`)
      .join(',')}}`;
  }
  return JSON.stringify(v);
}

interface Ctx {
  s: State;
  cmd: Command;
  events: DomainEvent[];
  date: string;
}

const fail = (code: Rejection['code'], msg: string): never => {
  throw new Rejection(code, msg);
};
const need = (cond: unknown, msg: string) => {
  if (!cond) fail('invalido', msg);
};
const str = (v: unknown, label: string, max = 120) => {
  const t = typeof v === 'string' ? v.trim() : '';
  need(t.length > 0, `Falta ${label}.`);
  need(t.length <= max, `${label[0].toUpperCase()}${label.slice(1)}: máximo ${max} caracteres.`);
  return t;
};
const num = (v: unknown, label: string, opts: { min?: number; positive?: boolean } = {}) => {
  need(typeof v === 'number' && Number.isFinite(v), `${label}: tiene que ser un número.`);
  const n = v as number;
  if (opts.positive) need(n > 0, `${label}: tiene que ser mayor que 0.`);
  if (opts.min !== undefined) need(n >= opts.min, `${label}: no puede ser menor que ${opts.min}.`);
  return n;
};
const newId = (v: unknown, list: { id: string }[], label: string) => {
  const id = str(v, `el id de ${label}`, 80);
  need(!list.some((x) => x.id === id), `Ya existe ${label} con el id ${id}.`);
  return id;
};
function checkVersion(ctx: Ctx, current: number, label: string) {
  const exp = ctx.cmd.expectedRevision;
  if (exp !== current) {
    fail(
      'conflicto',
      `${label} cambió mientras lo mirabas (revisión vigente ${current}, la tuya ${exp ?? 'ninguna'}). Actualizá los datos y volvé a revisar antes de confirmar.`,
    );
  }
}
function emit(ctx: Ctx, e: Omit<DomainEvent, 'id' | 'commandId' | 'at' | 'businessDate'> & { businessDate?: string }) {
  ctx.events.push({
    id: `${ctx.cmd.id}:e${ctx.events.length + 1}`,
    commandId: ctx.cmd.id,
    at: ctx.cmd.at,
    businessDate: e.businessDate ?? ctx.date,
    ...e,
  });
}
const findOrder = (ctx: Ctx, id: unknown) =>
  ctx.s.orders.find((o) => o.id === id) ?? fail('invalido', 'La orden no existe.');

// ---------- Ítems ----------

interface NewItem {
  itemId: string;
  kind: 'plato' | 'producto';
  refId: string;
  note?: string;
}

function addItems(ctx: Ctx, order: Order, raw: unknown) {
  need(Array.isArray(raw) && raw.length > 0, 'La comanda no tiene ítems.');
  const list = raw as NewItem[];
  need(list.length <= 60, 'Máximo 60 ítems por comanda.');
  const allIds = new Set(ctx.s.orders.flatMap((o) => o.items.map((i) => i.id)));
  const added: OrderItem[] = [];
  for (const n of list) {
    const itemId = str(n?.itemId, 'el id del ítem', 80);
    need(!allIds.has(itemId), `El ítem ${itemId} ya existe.`);
    allIds.add(itemId);
    const note = typeof n.note === 'string' && n.note.trim() ? n.note.trim().slice(0, 120) : undefined;
    if (n.kind === 'plato') {
      const d = ctx.s.dishes.find((x) => x.id === n.refId && !x.archived);
      if (!d) return fail('invalido', 'Un plato de la comanda ya no está en la carta.');
      if (d.category === 'caliente' && !isHotKitchenOpen(ctx.cmd.at)) {
        fail('franja', `Cocina caliente cerrada: ${d.name} no se puede pedir ahora. Ofrecé la carta corta.`);
      }
      added.push({
        id: itemId,
        kind: 'plato',
        refId: d.id,
        name: d.name,
        category: d.category,
        unitPrice: d.price,
        state: 'pedido',
        note,
        addedAt: ctx.cmd.at,
      });
    } else if (n.kind === 'producto') {
      const p = ctx.s.products.find((x) => x.id === n.refId && !x.archived);
      if (!p) return fail('invalido', 'Un producto de la comanda ya no está en el almacén.');
      added.push({
        id: itemId,
        kind: 'producto',
        refId: p.id,
        name: p.name,
        category: 'almacen',
        unitPrice: p.price,
        state: 'listo',
        note,
        addedAt: ctx.cmd.at,
      });
    } else fail('invalido', 'Tipo de ítem desconocido.');
  }
  order.items.push(...added);
  // Disponibilidad: con lo nuevo reservado, ningún insumo ni producto puede quedar en negativo.
  invalidateStock(ctx.s);
  const v = stockView(ctx.s);
  for (const i of added) {
    if (i.kind === 'plato') {
      const d = ctx.s.dishes.find((x) => x.id === i.refId)!;
      for (const l of d.recipe) {
        if ((v.supply.get(l.supplyId) ?? 0) - (v.reservedSupply.get(l.supplyId) ?? 0) < 0) {
          const sup = ctx.s.supplies.find((x) => x.id === l.supplyId);
          fail('agotado', `${d.name} está agotado: no alcanza ${sup?.name ?? 'un insumo'} para todas las porciones.`);
        }
      }
    } else if (productAvailable(ctx.s, i.refId) < 0) {
      fail('agotado', `${i.name} está agotado en el almacén.`);
    }
  }
  return added;
}

function voidItem(ctx: Ctx, order: Order, item: OrderItem, reason: string | undefined) {
  const from = item.state;
  const waste = from === 'preparacion' || (from === 'listo' && item.kind === 'plato');
  if (waste) need(reason, `Indicá el motivo: ${item.name} ya se preparó y queda como merma.`);
  item.state = 'anulado';
  item.voidedAt = ctx.cmd.at;
  item.voidReason = reason || undefined;
  if (waste) {
    const cost = item.cost ?? 0;
    ctx.s.wastes.push({
      id: `mer-${ctx.cmd.id}-${item.id}`,
      kind: 'item',
      orderId: order.id,
      itemId: item.id,
      cost,
      reason: reason!,
      at: ctx.cmd.at,
      businessDate: ctx.date,
      byId: ctx.cmd.actor.id,
    });
    emit(ctx, {
      type: 'item.anulado',
      entity: 'item',
      entityId: item.id,
      from: itemStateLabel[from],
      to: 'Anulado',
      effect: `${item.name} de ${orderLabel(ctx.s, order)}: merma de ${money(cost)} (la receta ya se había descontado).`,
      reason,
      amounts: { waste: cost },
    });
  } else {
    emit(ctx, {
      type: 'item.anulado',
      entity: 'item',
      entityId: item.id,
      from: itemStateLabel[from],
      to: 'Anulado',
      effect: `${item.name} de ${orderLabel(ctx.s, order)} anulado antes de cocina: no descuenta insumos.`,
      reason: reason || undefined,
    });
  }
}

// ---------- Validación de recetas ----------

function readRecipe(ctx: Ctx, raw: unknown): RecipeLine[] {
  need(Array.isArray(raw) && raw.length > 0, 'La receta necesita al menos un insumo.');
  const seen = new Set<string>();
  return (raw as RecipeLine[]).map((l) => {
    const sup = ctx.s.supplies.find((x) => x.id === l?.supplyId);
    need(sup && !sup.archived, 'La receta usa un insumo que no existe o está archivado.');
    need(!seen.has(sup!.id), `${sup!.name} aparece dos veces en la receta.`);
    seen.add(sup!.id);
    return { supplyId: sup!.id, qty: num(l.qty, `Cantidad de ${sup!.name}`, { positive: true }) };
  });
}

// ---------- Handlers ----------

type Handler = (ctx: Ctx, d: Record<string, unknown>) => Record<string, unknown>;

const handlers: Record<CommandType, Handler> = {
  'orden.abrir'(ctx, d) {
    if (!isOpen(ctx.cmd.at)) fail('franja', `${closedReason(ctx.cmd.at)} No se pueden abrir órdenes ahora.`);
    const id = newId(d.orderId, ctx.s.orders, 'una orden');
    const order: Order = {
      id,
      kind: d.kind === 'llevar' ? 'llevar' : 'mesa',
      businessDate: ctx.date,
      openedAt: ctx.cmd.at,
      openedById: ctx.cmd.actor.id,
      items: [],
      version: 1,
    };
    if (order.kind === 'mesa') {
      const t = ctx.s.tables.find((x) => x.id === d.tableId) ?? fail('invalido', 'La mesa no existe.');
      const busy = ctx.s.orders.find((o) => o.tableId === t.id && isOrderOpen(o));
      if (busy) fail('conflicto', `${t.name} ya tiene una orden abierta. Cobrala o anulala antes de abrir otra.`);
      order.tableId = t.id;
    } else {
      order.takeawayName = str(d.takeawayName, 'el nombre para llevar', 40);
      const nums = ctx.s.orders.filter((o) => o.kind === 'llevar' && o.businessDate === ctx.date);
      order.takeawayNumber = nums.reduce((m, o) => Math.max(m, o.takeawayNumber ?? 0), 0) + 1;
    }
    ctx.s.orders.push(order);
    const added = addItems(ctx, order, d.items);
    emit(ctx, {
      type: 'orden.abierta',
      entity: 'order',
      entityId: id,
      to: orderStatusLabel[orderStatus(order)],
      effect: `${orderLabel(ctx.s, order)}: ${itemsSummary(added)}.`,
    });
    return { orderId: id, label: orderLabel(ctx.s, order) };
  },

  'orden.agregar'(ctx, d) {
    const order = findOrder(ctx, d.orderId);
    checkVersion(ctx, order.version, 'La orden');
    if (!isOrderOpen(order)) fail('invalido', 'La orden ya está cobrada o anulada.');
    const before = orderStatus(order);
    const added = addItems(ctx, order, d.items);
    order.version += 1;
    emit(ctx, {
      type: 'orden.items_agregados',
      entity: 'order',
      entityId: order.id,
      from: orderStatusLabel[before],
      to: orderStatusLabel[orderStatus(order)],
      effect: `${orderLabel(ctx.s, order)}: se suman ${itemsSummary(added)}.`,
    });
    return { orderId: order.id, added: added.length };
  },

  'item.estado'(ctx, d) {
    const order = findOrder(ctx, d.orderId);
    checkVersion(ctx, order.version, 'La orden');
    if (!isOrderOpen(order)) fail('invalido', 'La orden ya está cobrada o anulada.');
    const item = order.items.find((i) => i.id === d.itemId) ?? fail('invalido', 'El ítem no existe.');
    const to = d.to as ItemState;
    const from = item.state;
    if (!ITEM_TRANSITIONS[from]?.includes(to)) {
      fail(
        'invalido',
        from === to
          ? `${item.name} ya está ${itemStateLabel[to]}. No se repite nada.`
          : `${item.name} no puede pasar de ${itemStateLabel[from]} a ${itemStateLabel[to] ?? to}.`,
      );
    }
    if (!TRANSITION_ROLES[to]?.includes(ctx.cmd.actor.role)) fail('permiso', 'Tu perfil no puede hacer este cambio.');
    if (item.kind === 'producto' && (to === 'preparacion' || to === 'listo')) fail('invalido', 'Los productos de almacén no pasan por cocina.');
    const before = orderStatus(order);

    if (to === 'preparacion') {
      const dish = ctx.s.dishes.find((x) => x.id === item.refId) ?? fail('invalido', 'El plato no existe.');
      // Verificación completa antes de descontar: si falta uno, no se descuenta ninguno.
      const missing = dish.recipe
        .map((l) => ({ l, sup: ctx.s.supplies.find((x) => x.id === l.supplyId)!, have: supplyStock(ctx.s, l.supplyId) }))
        .filter((m) => m.have < m.l.qty);
      if (missing.length) {
        fail(
          'faltante',
          `No se puede iniciar ${item.name}. Falta: ${missing
            .map((m) => `${m.sup.name} (necesita ${fmtQty(m.l.qty, m.sup.unit)}, hay ${fmtQty(Math.max(0, m.have), m.sup.unit)})`)
            .join('; ')}. No se descontó ningún insumo.`,
        );
      }
      item.consumption = dish.recipe.map((l) => ({
        supplyId: l.supplyId,
        qty: l.qty,
        unitCost: ctx.s.supplies.find((x) => x.id === l.supplyId)!.unitCost,
      }));
      item.cost = round2(item.consumption.reduce((t, c) => t + c.qty * c.unitCost, 0));
      item.state = 'preparacion';
      item.preparedAt = ctx.cmd.at;
      emit(ctx, {
        type: 'item.en_preparacion',
        entity: 'item',
        entityId: item.id,
        from: itemStateLabel[from],
        to: itemStateLabel[to],
        effect: `${item.name} (${orderLabel(ctx.s, order)}): descuenta ${item.consumption
          .map((c) => {
            const sup = ctx.s.supplies.find((x) => x.id === c.supplyId)!;
            return `${fmtQty(c.qty, sup.unit)} de ${sup.name}`;
          })
          .join(', ')}. Costo ${money(item.cost)}.`,
      });
    } else if (to === 'anulado') {
      voidItem(ctx, order, item, typeof d.reason === 'string' ? d.reason.trim().slice(0, 200) : undefined);
    } else {
      item.state = to;
      if (to === 'listo') item.readyAt = ctx.cmd.at;
      if (to === 'entregado') {
        item.deliveredAt = ctx.cmd.at;
        if (item.kind === 'producto') {
          const p = ctx.s.products.find((x) => x.id === item.refId)!;
          item.cost = p.unitCost;
        }
      }
      emit(ctx, {
        type: `item.${to}`,
        entity: 'item',
        entityId: item.id,
        from: itemStateLabel[from],
        to: itemStateLabel[to],
        effect: `${item.name} (${orderLabel(ctx.s, order)}) ${itemStateLabel[to].toLowerCase()}.`,
      });
    }
    order.version += 1;
    const after = orderStatus(order);
    if (after !== before) {
      emit(ctx, {
        type: 'orden.estado',
        entity: 'order',
        entityId: order.id,
        from: orderStatusLabel[before],
        to: orderStatusLabel[after],
        effect: `${orderLabel(ctx.s, order)} pasa a ${orderStatusLabel[after]}.`,
      });
    }
    return { orderId: order.id, itemId: item.id, state: item.state };
  },

  'orden.cobrar'(ctx, d) {
    const order = findOrder(ctx, d.orderId);
    checkVersion(ctx, order.version, 'La orden');
    const st = orderStatus(order);
    if (st !== 'entregada') fail('invalido', `Solo se cobra una orden Entregada (esta está ${orderStatusLabel[st]}).`);
    const method = d.method as PayMethod;
    need(['efectivo', 'tarjeta', 'transferencia'].includes(method), 'Elegí cómo se pagó.');
    const total = orderTotal(order);
    const amount = num(d.amount, 'El monto');
    need(round2(amount) === total, `El monto registrado (${money(amount)}) no coincide con el total ${money(total)}.`);
    order.payment = { method, amount: total, at: ctx.cmd.at, businessDate: ctx.date, byId: ctx.cmd.actor.id };
    order.version += 1;
    const cost = orderCost(order);
    emit(ctx, {
      type: 'orden.cobrada',
      entity: 'order',
      entityId: order.id,
      from: orderStatusLabel[st],
      to: 'Cobrada',
      effect: `${orderLabel(ctx.s, order)} cobrada: ${money(total)} en ${method}. Costo ${money(cost)}, margen ${money(total - cost)}.`,
      amounts: { sales: total, cost },
    });
    return { orderId: order.id, total };
  },

  'orden.anular'(ctx, d) {
    const order = findOrder(ctx, d.orderId);
    checkVersion(ctx, order.version, 'La orden');
    if (!isOrderOpen(order)) fail('invalido', 'La orden ya está cobrada o anulada.');
    const reason = str(d.reason, 'el motivo de la anulación', 200);
    if (activeItems(order).some((i) => i.state === 'entregado')) {
      fail('invalido', 'La orden tiene ítems entregados: no se puede anular entera. Anulá los ítems pendientes y cobrá lo entregado.');
    }
    const before = orderStatus(order);
    for (const i of activeItems(order)) voidItem(ctx, order, i, reason);
    order.voidedAt = ctx.cmd.at;
    order.voidReason = reason;
    order.version += 1;
    emit(ctx, {
      type: 'orden.anulada',
      entity: 'order',
      entityId: order.id,
      from: orderStatusLabel[before],
      to: 'Anulada',
      effect: `${orderLabel(ctx.s, order)} anulada.`,
      reason,
    });
    return { orderId: order.id };
  },

  'compra.registrar'(ctx, d) {
    const target = d.target === 'product' ? 'product' : 'supply';
    const list = target === 'supply' ? ctx.s.supplies : ctx.s.products;
    const ent = list.find((x) => x.id === d.targetId && !x.archived) ?? fail('invalido', 'El insumo o producto no existe.');
    checkVersion(ctx, ent.version, ent.name);
    const id = newId(d.purchaseId, ctx.s.purchases, 'una compra');
    const q = num(d.qty, 'Cantidad comprada', { positive: true });
    const price = num(d.unitPrice, 'Precio por unidad', { min: 0 });
    const v = stockView(ctx.s);
    const stock = (target === 'supply' ? v.supply : v.product).get(ent.id) ?? 0;
    const prevCost = ent.unitCost;
    const newCost = stock > 0 ? round4((stock * prevCost + q * price) / (stock + q)) : round4(price);
    ctx.s.purchases.push({
      id,
      target,
      targetId: ent.id,
      qty: q,
      unitPrice: price,
      supplier: typeof d.supplier === 'string' && d.supplier.trim() ? d.supplier.trim().slice(0, 60) : undefined,
      prevStock: stock,
      prevCost,
      newCost,
      at: ctx.cmd.at,
      businessDate: ctx.date,
      byId: ctx.cmd.actor.id,
    });
    ent.unitCost = newCost;
    ent.version += 1;
    const unit: Unit = target === 'supply' ? (ent as { unit: Unit }).unit : 'u';
    emit(ctx, {
      type: 'compra.registrada',
      entity: target,
      entityId: ent.id,
      effect: `Entran ${fmtQty(q, unit)} de ${ent.name} a ${unitMoney(price)}. Costo promedio ${unitMoney(prevCost)} → ${unitMoney(newCost)}.`,
    });
    return { purchaseId: id, newCost };
  },

  'merma.insumo'(ctx, d) {
    const sup = ctx.s.supplies.find((x) => x.id === d.supplyId) ?? fail('invalido', 'El insumo no existe.');
    const id = newId(d.wasteId, ctx.s.wastes, 'una merma');
    const q = num(d.qty, 'Cantidad', { positive: true });
    const have = supplyStock(ctx.s, sup.id);
    need(q <= have, `No hay tanto ${sup.name}: el stock es ${fmtQty(have, sup.unit)}.`);
    const reason = str(d.reason, 'el motivo de la merma', 200);
    const cost = round2(q * sup.unitCost);
    ctx.s.wastes.push({
      id,
      kind: 'insumo',
      supplyId: sup.id,
      qty: q,
      cost,
      reason,
      at: ctx.cmd.at,
      businessDate: ctx.date,
      byId: ctx.cmd.actor.id,
    });
    emit(ctx, {
      type: 'merma.registrada',
      entity: 'supply',
      entityId: sup.id,
      effect: `Merma de ${fmtQty(q, sup.unit)} de ${sup.name}: ${money(cost)}.`,
      reason,
      amounts: { waste: cost },
    });
    return { wasteId: id, cost };
  },

  'plato.guardar'(ctx, d) {
    const name = str(d.name, 'el nombre del plato', 80);
    const category = d.category as Category;
    need(['caliente', 'corta', 'pasteleria', 'bebidas'].includes(category), 'Elegí la sección de la carta.');
    const price = num(d.price, 'Precio', { positive: true });
    const recipe = readRecipe(ctx, d.recipe);
    const existing = ctx.s.dishes.find((x) => x.id === d.dishId);
    if (existing) {
      checkVersion(ctx, existing.version, existing.name);
      const changes: string[] = [];
      if (existing.price !== price) changes.push(`precio ${money(existing.price)} → ${money(price)}`);
      if (JSON.stringify(existing.recipe) !== JSON.stringify(recipe)) changes.push('receta');
      if (existing.name !== name) changes.push(`nombre «${name}»`);
      if (existing.category !== category) changes.push('sección');
      Object.assign(existing, { name, category, price, recipe, version: existing.version + 1 });
      emit(ctx, {
        type: 'plato.editado',
        entity: 'dish',
        entityId: existing.id,
        effect: `${name}: ${changes.join(', ') || 'sin cambios'}. Las órdenes ya confirmadas conservan su precio.`,
      });
      return { dishId: existing.id };
    }
    need(ctx.cmd.expectedRevision === null, 'El plato no existe.');
    const id = newId(d.dishId, ctx.s.dishes, 'un plato');
    ctx.s.dishes.push({ id, name, category, price, recipe, archived: false, version: 1 });
    emit(ctx, { type: 'plato.creado', entity: 'dish', entityId: id, effect: `Nuevo plato ${name} a ${money(price)}.` });
    return { dishId: id };
  },

  'plato.archivar'(ctx, d) {
    const dish = ctx.s.dishes.find((x) => x.id === d.dishId) ?? fail('invalido', 'El plato no existe.');
    checkVersion(ctx, dish.version, dish.name);
    dish.archived = d.archived === true;
    dish.version += 1;
    emit(ctx, {
      type: dish.archived ? 'plato.archivado' : 'plato.restaurado',
      entity: 'dish',
      entityId: dish.id,
      effect: `${dish.name} ${dish.archived ? 'sale de la carta (se conserva su historial)' : 'vuelve a la carta'}.`,
    });
    return { dishId: dish.id };
  },

  'insumo.guardar'(ctx, d) {
    const name = str(d.name, 'el nombre del insumo', 80);
    const min = num(d.min, 'Mínimo', { min: 0 });
    const existing = ctx.s.supplies.find((x) => x.id === d.supplyId);
    if (existing) {
      checkVersion(ctx, existing.version, existing.name);
      Object.assign(existing, { name, min, version: existing.version + 1 });
      emit(ctx, { type: 'insumo.editado', entity: 'supply', entityId: existing.id, effect: `${name}: mínimo ${min}.` });
      return { supplyId: existing.id };
    }
    need(ctx.cmd.expectedRevision === null, 'El insumo no existe.');
    const id = newId(d.supplyId, ctx.s.supplies, 'un insumo');
    const unit = d.unit as Unit;
    need(['g', 'ml', 'u'].includes(unit), 'Elegí la unidad.');
    const unitCost = num(d.unitCost, 'Costo por unidad', { min: 0 });
    const stock = num(d.stock, 'Stock inicial', { min: 0 });
    ctx.s.supplies.push({ id, name, unit, unitCost, min, archived: false, version: 1 });
    ctx.s.stockOpenings.push({ id: `ini-${id}`, target: 'supply', targetId: id, qty: stock, at: ctx.cmd.at });
    emit(ctx, {
      type: 'insumo.creado',
      entity: 'supply',
      entityId: id,
      effect: `Nuevo insumo ${name}: ${fmtQty(stock, unit)} a ${unitMoney(unitCost)}.`,
    });
    return { supplyId: id };
  },

  'insumo.archivar'(ctx, d) {
    const sup = ctx.s.supplies.find((x) => x.id === d.supplyId) ?? fail('invalido', 'El insumo no existe.');
    checkVersion(ctx, sup.version, sup.name);
    if (d.archived === true) {
      const used = ctx.s.dishes.filter((x) => !x.archived && x.recipe.some((l) => l.supplyId === sup.id));
      if (used.length) fail('invalido', `${sup.name} se usa en ${used.map((x) => x.name).join(', ')}. Sacalo de esas recetas primero.`);
    }
    sup.archived = d.archived === true;
    sup.version += 1;
    emit(ctx, {
      type: sup.archived ? 'insumo.archivado' : 'insumo.restaurado',
      entity: 'supply',
      entityId: sup.id,
      effect: `${sup.name} ${sup.archived ? 'archivado (se conserva su historial)' : 'restaurado'}.`,
    });
    return { supplyId: sup.id };
  },

  'producto.guardar'(ctx, d) {
    const name = str(d.name, 'el nombre del producto', 80);
    const price = num(d.price, 'Precio', { positive: true });
    const min = num(d.min, 'Mínimo', { min: 0 });
    const existing = ctx.s.products.find((x) => x.id === d.productId);
    if (existing) {
      checkVersion(ctx, existing.version, existing.name);
      const old = existing.price;
      Object.assign(existing, { name, price, min, version: existing.version + 1 });
      emit(ctx, {
        type: 'producto.editado',
        entity: 'product',
        entityId: existing.id,
        effect: `${name}: precio ${money(old)} → ${money(price)}, mínimo ${min}.`,
      });
      return { productId: existing.id };
    }
    need(ctx.cmd.expectedRevision === null, 'El producto no existe.');
    const id = newId(d.productId, ctx.s.products, 'un producto');
    const unitCost = num(d.unitCost, 'Costo', { min: 0 });
    const stock = num(d.stock, 'Stock inicial', { min: 0 });
    need(Number.isInteger(stock), 'El stock de un producto va en unidades enteras.');
    ctx.s.products.push({ id, name, unitCost, price, min, archived: false, version: 1 });
    ctx.s.stockOpenings.push({ id: `ini-${id}`, target: 'product', targetId: id, qty: stock, at: ctx.cmd.at });
    emit(ctx, { type: 'producto.creado', entity: 'product', entityId: id, effect: `Nuevo producto ${name} a ${money(price)}.` });
    return { productId: id };
  },

  'producto.archivar'(ctx, d) {
    const p = ctx.s.products.find((x) => x.id === d.productId) ?? fail('invalido', 'El producto no existe.');
    checkVersion(ctx, p.version, p.name);
    p.archived = d.archived === true;
    p.version += 1;
    emit(ctx, {
      type: p.archived ? 'producto.archivado' : 'producto.restaurado',
      entity: 'product',
      entityId: p.id,
      effect: `${p.name} ${p.archived ? 'archivado (se conserva su historial)' : 'restaurado'}.`,
    });
    return { productId: p.id };
  },

  'cierre.confirmar'(ctx, d) {
    const date = str(d.businessDate, 'la fecha', 10);
    need(/^\d{4}-\d{2}-\d{2}$/.test(date), 'Fecha inválida.');
    need(date <= ctx.date, 'No se puede cerrar un día futuro.');
    if (ctx.s.closings.some((c) => c.businessDate === date)) fail('conflicto', 'Ese día ya tiene cierre. Para corregirlo, proponé un ajuste.');
    const open = ctx.s.orders.filter((o) => o.businessDate <= date && isOrderOpen(o));
    if (open.length) {
      fail('invalido', `Quedan ${open.length} órdenes sin cobrar ni anular (${open.map((o) => orderLabel(ctx.s, o)).join(', ')}).`);
    }
    const counted = num(d.cashCounted, 'Efectivo contado', { min: 0 });
    const id = newId(d.closingId, ctx.s.closings, 'un cierre');
    const sum = daySummary(ctx.s, date);
    ctx.s.closings.push({
      id,
      businessDate: date,
      closedAt: ctx.cmd.at,
      closedById: ctx.cmd.actor.id,
      ...sum,
      cashCounted: counted,
      cashDiff: round2(counted - sum.cashExpected),
    });
    delete (ctx.s.closings[ctx.s.closings.length - 1] as { date?: string }).date;
    emit(ctx, {
      type: 'cierre.confirmado',
      entity: 'closing',
      entityId: id,
      effect: `Cierre del ${date}: ventas ${money(sum.sales)}, costo ${money(sum.cost)}, margen ${money(sum.margin)}, mermas ${money(sum.waste)}, diferencia de caja ${money(counted - sum.cashExpected)}.`,
      businessDate: date,
    });
    return { closingId: id };
  },

  'propuesta.crear'(ctx, d) {
    const id = newId(d.proposalId, ctx.s.proposals, 'una propuesta');
    const reason = str(d.reason, 'el motivo', 300);
    const changes = (d.changes ?? {}) as { price?: unknown; recipe?: unknown; cashCounted?: unknown };
    let base = 0;
    let entityId = '';
    let clean: { price?: number; recipe?: RecipeLine[]; cashCounted?: number } = {};
    if (d.entity === 'dish') {
      const dish = ctx.s.dishes.find((x) => x.id === d.entityId) ?? fail('invalido', 'El plato no existe.');
      base = dish.version;
      entityId = dish.id;
      if (changes.price !== undefined) clean.price = num(changes.price, 'Precio propuesto', { positive: true });
      if (changes.recipe !== undefined) clean.recipe = readRecipe(ctx, changes.recipe);
      need(clean.price !== undefined || clean.recipe, 'La propuesta no cambia nada.');
    } else if (d.entity === 'closing') {
      if (ctx.cmd.actor.role !== 'encargado') fail('permiso', 'Solo el encargado propone ajustes de cierre.');
      const c = ctx.s.closings.find((x) => x.id === d.entityId) ?? fail('invalido', 'El cierre no existe.');
      base = closingVersion(ctx.s, c);
      entityId = c.id;
      clean = { cashCounted: num(changes.cashCounted, 'Efectivo contado corregido', { min: 0 }) };
      need(clean.cashCounted !== closingCounted(ctx.s, c), 'El efectivo propuesto es igual al vigente.');
    } else fail('invalido', 'Tipo de propuesta desconocido.');
    if (ctx.cmd.expectedRevision !== base) checkVersion(ctx, base, 'El registro');
    ctx.s.proposals.push({
      id,
      entity: d.entity as 'dish' | 'closing',
      entityId,
      baseVersion: base,
      changes: clean,
      reason,
      createdBy: ctx.cmd.actor,
      createdAt: ctx.cmd.at,
      status: 'pendiente',
    });
    emit(ctx, {
      type: 'propuesta.creada',
      entity: 'proposal',
      entityId: id,
      to: 'Pendiente',
      effect: `Propuesta sobre ${entityId} (revisión ${base}).`,
      reason,
    });
    return { proposalId: id };
  },

  'propuesta.decidir'(ctx, d) {
    const p = ctx.s.proposals.find((x) => x.id === d.proposalId) ?? fail('invalido', 'La propuesta no existe.');
    if (p.status !== 'pendiente') fail('conflicto', 'La propuesta ya fue decidida.');
    if (p.createdBy.id === ctx.cmd.actor.id) fail('permiso', 'Quien crea una propuesta no puede decidirla: tiene que revisarla otra persona.');
    const decision = d.decision === 'aprobada' ? 'aprobada' : d.decision === 'rechazada' ? 'rechazada' : fail('invalido', 'Elegí aprobar o rechazar.');
    const note = typeof d.note === 'string' ? d.note.trim().slice(0, 300) : '';
    if (decision === 'rechazada') need(note, 'Indicá por qué se rechaza.');
    let effect = 'Rechazada: no cambia ningún registro.';
    if (decision === 'aprobada') {
      if (p.entity === 'dish') {
        const dish = ctx.s.dishes.find((x) => x.id === p.entityId)!;
        if (dish.version !== p.baseVersion) {
          fail('conflicto', `${dish.name} cambió desde la propuesta (revisión ${p.baseVersion} → ${dish.version}). Rechazala y creá una nueva sobre los datos actuales.`);
        }
        if (p.changes.recipe) readRecipe(ctx, p.changes.recipe);
        const old = dish.price;
        if (p.changes.price !== undefined) dish.price = p.changes.price;
        if (p.changes.recipe) dish.recipe = p.changes.recipe;
        dish.version += 1;
        effect = `${dish.name}: ${p.changes.price !== undefined ? `precio ${money(old)} → ${money(dish.price)}` : ''}${p.changes.recipe ? ' receta actualizada' : ''}.`;
      } else {
        const c = ctx.s.closings.find((x) => x.id === p.entityId)!;
        if (closingVersion(ctx.s, c) !== p.baseVersion) fail('conflicto', 'El cierre ya tuvo otro ajuste desde la propuesta. Rechazala y creá una nueva.');
        const from = closingCounted(ctx.s, c);
        ctx.s.adjustments.push({
          id: `aj-${p.id}`,
          closingId: c.id,
          proposalId: p.id,
          field: 'cashCounted',
          from,
          to: p.changes.cashCounted!,
          reason: p.reason,
          at: ctx.cmd.at,
          byId: ctx.cmd.actor.id,
        });
        effect = `Ajuste vinculado al cierre del ${c.businessDate}: efectivo contado ${money(from)} → ${money(p.changes.cashCounted!)}. El cierre original no se modifica.`;
      }
    }
    p.status = decision;
    p.decidedBy = ctx.cmd.actor;
    p.decidedAt = ctx.cmd.at;
    p.decisionNote = note || undefined;
    emit(ctx, {
      type: `propuesta.${decision}`,
      entity: 'proposal',
      entityId: p.id,
      from: 'Pendiente',
      to: decision === 'aprobada' ? 'Aprobada' : 'Rechazada',
      effect,
      reason: note || p.reason,
    });
    return { proposalId: p.id, status: decision };
  },
};

/**
 * Aplica un comando. Mismo id + mismos datos: devuelve el resultado guardado sin otro efecto.
 * Mismo id con otros datos, revisión vieja o regla rota: rechazo sin tocar el estado.
 */
export function applyCommand(state: State, cmd: Command): ApplyResult {
  const fp = fingerprint(cmd);
  const prev = state.commands.find((c) => c.id === cmd.id);
  if (prev) {
    if (prev.fingerprint !== fp) {
      return { ok: false, code: 'id_reutilizado', message: 'Ese id de operación ya se usó con otros datos. No se aplicó nada.' };
    }
    if (prev.status === 'aplicado') return { ok: true, state, result: prev.result ?? {}, duplicate: true };
    return { ok: false, code: 'invalido', message: prev.error ?? 'Comando rechazado.' };
  }
  const handler = handlers[cmd.type];
  if (!handler) return { ok: false, code: 'invalido', message: 'Operación desconocida.' };
  if (!ROLES[cmd.type].includes(cmd.actor.role)) {
    return { ok: false, code: 'permiso', message: 'Tu perfil no puede hacer esta operación.' };
  }
  const draft = structuredClone(state);
  const ctx: Ctx = { s: draft, cmd, events: [], date: businessDate(cmd.at) };
  try {
    const result = handler(ctx, cmd.data ?? {});
    invalidateStock(draft);
    draft.revision = state.revision + 1;
    draft.commands.push({ ...cmd, status: 'aplicado', fingerprint: fp, revision: draft.revision, result });
    draft.events.push(...ctx.events);
    return { ok: true, state: draft, result, duplicate: false };
  } catch (e) {
    if (e instanceof Rejection) return { ok: false, code: e.code, message: e.message };
    throw e;
  }
}

export function makeCommand(
  actor: Actor,
  at: string,
  id: string,
  type: CommandType,
  entity: string,
  entityId: string | undefined,
  expectedRevision: number | null,
  data: Record<string, unknown>,
): Command {
  return { id, type, entity, entityId, actor, at, expectedRevision, data };
}
