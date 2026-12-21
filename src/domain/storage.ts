// Persistencia: una sola clave propia con la instantánea versionada. Migración v1 → v2 y validación completa
// antes de reemplazar nada. El adaptador puede forzarse a fallar para probar la recuperación.
import type { State, StateV1 } from './types';

export const STORAGE_KEY = 'vrote.comandas';
export const CURRENT_SCHEMA = 2;

export interface StorageAdapter {
  read(): string | null;
  write(value: string): void;
}

export class SaveError extends Error {}

/** Valida forma, ids únicos y referencias. Devuelve la lista de problemas (vacía = válida). */
export function validateState(s: unknown): string[] {
  const errs: string[] = [];
  if (!s || typeof s !== 'object') return ['La copia no es un objeto.'];
  const st = s as Record<string, unknown>;
  const lists = [
    'tables', 'supplies', 'dishes', 'products', 'orders', 'stockOpenings', 'purchases', 'wastes', 'closings',
    'adjustments', 'proposals', 'events', 'commands',
  ];
  for (const k of lists) if (!Array.isArray(st[k])) errs.push(`Falta la lista «${k}» o está incompleta.`);
  if (errs.length) return errs;
  if (!Number.isInteger(st.revision) || (st.revision as number) < 0) errs.push('La revisión no es válida.');
  const S = st as unknown as State;
  const ids = (name: string, list: { id?: unknown }[]) => {
    const set = new Set<string>();
    for (const x of list) {
      if (!x || typeof x.id !== 'string' || !x.id) errs.push(`Un registro de «${name}» no tiene id.`);
      else if (set.has(x.id)) errs.push(`Id duplicado en «${name}»: ${x.id}.`);
      else set.add(x.id);
    }
    return set;
  };
  const tables = ids('tables', S.tables);
  const supplies = ids('supplies', S.supplies);
  const dishes = ids('dishes', S.dishes);
  const products = ids('products', S.products);
  const orders = ids('orders', S.orders);
  ids('stockOpenings', S.stockOpenings);
  ids('purchases', S.purchases);
  ids('wastes', S.wastes);
  const closings = ids('closings', S.closings);
  ids('adjustments', S.adjustments);
  const proposals = ids('proposals', S.proposals);
  ids('events', S.events);
  const commands = ids('commands', S.commands);
  const items = new Set<string>();
  const ref = (ok: boolean, msg: string) => {
    if (!ok) errs.push(msg);
  };
  const finite = (n: unknown) => typeof n === 'number' && Number.isFinite(n);
  for (const x of S.supplies) ref(finite(x.unitCost) && finite(x.min) && ['g', 'ml', 'u'].includes(x.unit), `Insumo ${x.id} con datos inválidos.`);
  for (const d of S.dishes) {
    ref(finite(d.price) && Array.isArray(d.recipe), `Plato ${d.id} con datos inválidos.`);
    for (const l of d.recipe ?? []) ref(supplies.has(l.supplyId) && finite(l.qty), `La receta de ${d.id} usa un insumo inexistente (${l.supplyId}).`);
  }
  for (const o of S.orders) {
    ref(Array.isArray(o.items), `Orden ${o.id} sin ítems.`);
    if (o.kind === 'mesa') ref(!!o.tableId && tables.has(o.tableId), `La orden ${o.id} apunta a una mesa inexistente.`);
    for (const i of o.items ?? []) {
      ref(!items.has(i.id), `Ítem duplicado: ${i.id}.`);
      items.add(i.id);
      ref((i.kind === 'plato' ? dishes : products).has(i.refId), `El ítem ${i.id} apunta a algo inexistente (${i.refId}).`);
      ref(finite(i.unitPrice), `El ítem ${i.id} no tiene precio.`);
      for (const c of i.consumption ?? []) ref(supplies.has(c.supplyId), `El ítem ${i.id} consumió un insumo inexistente.`);
    }
  }
  for (const x of S.stockOpenings) ref((x.target === 'supply' ? supplies : products).has(x.targetId) && finite(x.qty), `Inventario inicial ${x.id} inválido.`);
  for (const x of S.purchases) ref((x.target === 'supply' ? supplies : products).has(x.targetId) && finite(x.qty), `Compra ${x.id} inválida.`);
  for (const w of S.wastes) {
    if (w.kind === 'insumo') ref(!!w.supplyId && supplies.has(w.supplyId), `Merma ${w.id} apunta a un insumo inexistente.`);
    else ref(!!w.orderId && orders.has(w.orderId) && !!w.itemId && items.has(w.itemId), `Merma ${w.id} apunta a una orden o ítem inexistente.`);
  }
  for (const a of S.adjustments) ref(closings.has(a.closingId) && proposals.has(a.proposalId), `Ajuste ${a.id} con referencias inexistentes.`);
  for (const p of S.proposals) {
    ref((p.entity === 'dish' ? dishes : closings).has(p.entityId), `Propuesta ${p.id} sobre un registro inexistente.`);
  }
  for (const e of S.events) ref(commands.has(e.commandId), `Evento ${e.id} sin comando de origen.`);
  return errs.slice(0, 8);
}

export function migrateV1(v1: StateV1): State {
  return { ...v1, schemaVersion: 2, revision: 1, events: [], commands: [] };
}

export type ParseResult = { ok: true; state: State; migratedFrom?: number } | { ok: false; errors: string[] };

/** Lee una copia (texto). Nunca restaura a medias: o devuelve un estado válido completo o los errores. */
export function parseSnapshot(raw: string): ParseResult {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return { ok: false, errors: ['La copia está truncada o no es JSON válido.'] };
  }
  if (!data || typeof data !== 'object') return { ok: false, errors: ['La copia no tiene el formato de la app.'] };
  const v = (data as { schemaVersion?: unknown }).schemaVersion;
  let state: State;
  let migratedFrom: number | undefined;
  if (v === 1) {
    state = migrateV1(data as StateV1);
    migratedFrom = 1;
  } else if (v === 2) state = data as State;
  else return { ok: false, errors: [`Formato desconocido (schemaVersion ${JSON.stringify(v ?? null)}).`] };
  const errors = validateState(state);
  return errors.length ? { ok: false, errors } : { ok: true, state, migratedFrom };
}

let forceFailure = false;
/** Solo para probar la recuperación: el próximo guardado falla como si el navegador no tuviera espacio. */
export function setForcedSaveFailure(v: boolean) {
  forceFailure = v;
}
export const isForcedSaveFailure = () => forceFailure;

export const localAdapter: StorageAdapter = {
  read: () => window.localStorage.getItem(STORAGE_KEY),
  write: (value) => {
    if (forceFailure) throw new SaveError('Fallo de guardado simulado.');
    window.localStorage.setItem(STORAGE_KEY, value);
  },
};

export function save(adapter: StorageAdapter, state: State) {
  try {
    adapter.write(JSON.stringify(state));
  } catch (e) {
    throw new SaveError(e instanceof Error ? e.message : 'No se pudo guardar.');
  }
}

export type LoadResult =
  | { kind: 'ok'; state: State; seeded: boolean }
  | { kind: 'error'; errors: string[] };

/** Carga la semilla solo si no existe la clave. Una copia dañada no se reemplaza sola. */
export function load(adapter: StorageAdapter, seed: () => State): LoadResult {
  const raw = adapter.read();
  if (raw === null) {
    const s = seed();
    save(adapter, s);
    return { kind: 'ok', state: s, seeded: true };
  }
  const r = parseSnapshot(raw);
  if (!r.ok) return { kind: 'error', errors: r.errors };
  if (r.migratedFrom) save(adapter, r.state);
  return { kind: 'ok', state: r.state, seeded: false };
}
