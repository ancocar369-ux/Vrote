'use client';

import { useRef, useState } from 'react';

import { Badge, button, Card, input } from '@/components/ui';
import { CostBadge, Field, Gate, Msg, parseNum } from '@/components/vrote/kit';
import { type DraftLine, RecipeEditor } from '@/components/vrote/recipe-editor';
import { newOpId, useOps } from '@/components/vrote/store';
import { dishCost, dishShortages } from '@/domain/calc';
import { categoryLabel, money, qty, unitMoney } from '@/domain/format';
import type { Category, Dish, State } from '@/domain/types';
import { uid } from '@/domain/uid';

const CATS: Category[] = ['caliente', 'corta', 'pasteleria', 'bebidas'];

export default function CartaPage() {
  return (
    <Gate roles={['encargado']} title="Carta y recetas">
      {(s) => <Carta s={s} />}
    </Gate>
  );
}

interface Editing {
  dishId: string;
  isNew: boolean;
  baseVersion: number | null;
  name: string;
  category: Category;
  price: string;
  lines: DraftLine[];
}

function Carta({ s }: { s: State }) {
  const { exec, msg } = useOps();
  const [editing, setEditing] = useState<Editing | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const formRef = useRef<HTMLDivElement>(null);
  const open = (d?: Dish) => {
    setEditing(
      d
        ? { dishId: d.id, isNew: false, baseVersion: d.version, name: d.name, category: d.category, price: String(d.price), lines: d.recipe.map((l) => ({ key: uid(), supplyId: l.supplyId, qty: String(l.qty).replace('.', ',') })) }
        : { dishId: `pl-${newOpId().slice(3, 13)}`, isNew: true, baseVersion: null, name: '', category: 'corta', price: '', lines: [{ key: uid(), supplyId: '', qty: '' }] },
    );
    setTimeout(() => formRef.current?.scrollIntoView({ behavior: 'smooth' }), 0);
  };
  const save = () => {
    if (!editing) return;
    const r = exec('plato', 'plato.guardar', 'dish', editing.dishId, editing.baseVersion, {
      dishId: editing.dishId,
      name: editing.name,
      category: editing.category,
      price: parseNum(editing.price),
      recipe: editing.lines.map((l) => ({ supplyId: l.supplyId, qty: parseNum(l.qty) })),
    }, `${editing.name} guardado.`);
    if (r.ok) setEditing(null);
  };
  const current = editing && !editing.isNew ? s.dishes.find((d) => d.id === editing.dishId) : undefined;
  const stale = current && editing && current.version !== editing.baseVersion;
  const sup = new Map(s.supplies.map((x) => [x.id, x]));

  return (
    <main className="mx-auto grid max-w-6xl gap-5 px-4 py-5 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-semibold text-brand">Carta y recetas</h1>
          <p className="text-ink/75">Costo = cantidad × costo promedio de cada insumo. Verde hasta 32 %, amarillo hasta 38 %, rojo arriba.</p>
        </div>
        <button className={button.primary} onClick={() => { open(); }} type="button">
          + Nuevo plato
        </button>
      </div>
      <Msg msg={msg} />
      {CATS.map((c) => {
        const list = s.dishes.filter((d) => d.category === c && !d.archived);
        return (
          <Card key={c} title={categoryLabel[c]}>
            {list.length === 0 ? (
              <p className="text-ink/70">No hay platos activos en esta sección.</p>
            ) : (
              <ul className="divide-y divide-dashed divide-line">
                {list.map((d) => {
                  const k = dishCost(s, d);
                  const out = dishShortages(s, d);
                  return (
                    <li className="py-3" key={d.id}>
                      <details>
                        <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1">
                          <span className="min-w-0 flex-1 font-semibold">{d.name}</span>
                          {out.length > 0 && <Badge tone="red">Agotado</Badge>}
                          <span className="tabular-nums">{money(d.price)}</span>
                          <span className="text-sm tabular-nums text-ink/75">
                            costo {money(k.cost)} · margen {money(k.margin)}
                          </span>
                          <CostBadge value={k.pct} />
                        </summary>
                        <table className="mt-3 w-full text-sm">
                          <thead className="text-left text-ink/70">
                            <tr>
                              <th className="py-1 font-medium">Insumo</th>
                              <th className="py-1 text-right font-medium">Cantidad</th>
                              <th className="hidden py-1 text-right font-medium sm:table-cell">Costo unitario</th>
                              <th className="py-1 text-right font-medium">Subtotal</th>
                            </tr>
                          </thead>
                          <tbody>
                            {d.recipe.map((l) => {
                              const x = sup.get(l.supplyId)!;
                              return (
                                <tr className="border-t border-line" key={l.supplyId}>
                                  <td className="py-1">{x.name}</td>
                                  <td className="py-1 text-right tabular-nums">{qty(l.qty, x.unit)}</td>
                                  <td className="hidden py-1 text-right tabular-nums sm:table-cell">{unitMoney(x.unitCost)}</td>
                                  <td className="py-1 text-right tabular-nums">{money(l.qty * x.unitCost)}</td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                        <div className="mt-3 flex flex-wrap gap-2">
                          <button className={button.secondary} onClick={() => { open(d); }} type="button">
                            Editar precio o receta
                          </button>
                          <button
                            className="text-sm font-semibold text-accent underline"
                            onClick={() => exec(`arch-${d.id}`, 'plato.archivar', 'dish', d.id, d.version, { dishId: d.id, archived: true }, `${d.name} archivado.`)}
                            type="button"
                          >
                            Archivar
                          </button>
                        </div>
                      </details>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        );
      })}

      <div>
        <button className="text-sm font-semibold text-brand underline" onClick={() => { setShowArchived((v) => !v); }} type="button">
          {showArchived ? 'Ocultar archivados' : `Ver archivados (${s.dishes.filter((d) => d.archived).length})`}
        </button>
        {showArchived && (
          <ul className="mt-2 grid gap-2">
            {s.dishes
              .filter((d) => d.archived)
              .map((d) => (
                <li className="flex flex-wrap items-center gap-2" key={d.id}>
                  <span>{d.name}</span>
                  <button className={button.secondary} onClick={() => exec(`arch-${d.id}`, 'plato.archivar', 'dish', d.id, d.version, { dishId: d.id, archived: false }, `${d.name} vuelve a la carta.`)} type="button">
                    Restaurar
                  </button>
                </li>
              ))}
          </ul>
        )}
      </div>

      {editing && (
        <div ref={formRef}>
          <Card title={editing.isNew ? 'Nuevo plato' : `Editar ${current?.name ?? ''}`}>
            <form
              className="grid gap-4"
              onSubmit={(e) => {
                e.preventDefault();
                save();
              }}
            >
              {stale && (
                <p className="rounded-xl bg-accent/10 px-3 py-2 text-sm text-accent">
                  Este plato cambió mientras lo editabas (revisión {editing.baseVersion} → {current.version}). Si guardás, se rechazará.{' '}
                  <button className="font-semibold underline" onClick={() => { open(current); }} type="button">
                    Cargar los datos actuales
                  </button>
                </p>
              )}
              <div className="grid gap-3 sm:grid-cols-3">
                <Field className="sm:col-span-2" label="Nombre">
                  <input className={input} onChange={(e) => { setEditing({ ...editing, name: e.target.value }); }} required value={editing.name} />
                </Field>
                <Field label="Precio ($)" hint="Las órdenes ya confirmadas conservan su precio.">
                  <input className={input} inputMode="decimal" onChange={(e) => { setEditing({ ...editing, price: e.target.value }); }} required value={editing.price} />
                </Field>
                <Field label="Sección">
                  <select className={input} onChange={(e) => { setEditing({ ...editing, category: e.target.value as Category }); }} value={editing.category}>
                    {CATS.map((c) => (
                      <option key={c} value={c}>
                        {categoryLabel[c]}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>
              <RecipeEditor lines={editing.lines} onChange={(lines) => { setEditing({ ...editing, lines }); }} s={s} />
              <div className="flex flex-wrap gap-2">
                <button className={button.primary} type="submit">
                  Guardar
                </button>
                <button className={button.secondary} onClick={() => { setEditing(null); }} type="button">
                  Cancelar
                </button>
              </div>
              <Msg msg={msg} />
            </form>
          </Card>
        </div>
      )}
    </main>
  );
}
