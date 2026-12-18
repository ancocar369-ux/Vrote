'use client';

import Link from 'next/link';
import { useRef, useState } from 'react';

import { Badge, button, Card, input } from '@/components/ui';
import { Field, Gate, Msg, parseNum } from '@/components/vrote/kit';
import { newOpId, useOps } from '@/components/vrote/store';
import { stockView } from '@/domain/calc';
import { qty, unitLabel, unitMoney } from '@/domain/format';
import type { State, Supply, Unit } from '@/domain/types';

export default function InsumosPage() {
  return (
    <Gate roles={['encargado']} title="Insumos">
      {(s) => <Insumos s={s} />}
    </Gate>
  );
}

function Insumos({ s }: { s: State }) {
  const { exec, msg } = useOps();
  const [edit, setEdit] = useState<{ id: string; base: number; name: string; min: string } | null>(null);
  const [archived, setArchived] = useState(false);
  const v = stockView(s);
  const list = s.supplies.filter((x) => x.archived === archived);
  const usedIn = (x: Supply) => s.dishes.filter((d) => !d.archived && d.recipe.some((l) => l.supplyId === x.id)).map((d) => d.name);
  const lowCount = s.supplies.filter((x) => !x.archived && (v.supply.get(x.id) ?? 0) <= x.min).length;

  return (
    <main className="mx-auto grid max-w-6xl gap-5 px-4 py-5 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-semibold text-brand">Insumos</h1>
          <p className="text-ink/75">
            Stock físico = inicial + compras − recetas iniciadas − mermas. Reservado = lo pedido que la cocina todavía no empezó.
          </p>
        </div>
        <Link className={button.primary} href="/encargado/compras">
          Registrar compra
        </Link>
      </div>
      <Msg msg={msg} />
      <Card
        action={
          <button className="text-sm font-semibold text-brand underline" onClick={() => { setArchived((a) => !a); }} type="button">
            {archived ? 'Ver activos' : 'Ver archivados'}
          </button>
        }
        title={archived ? 'Insumos archivados' : `Insumos activos · ${lowCount} en el mínimo o por debajo`}
      >
        <table className="w-full text-sm">
          <thead className="text-left text-ink/70">
            <tr>
              <th className="py-2 font-medium">Insumo</th>
              <th className="hidden py-2 text-right font-medium sm:table-cell">Stock</th>
              <th className="hidden py-2 text-right font-medium md:table-cell">Reservado</th>
              <th className="hidden py-2 text-right font-medium md:table-cell">Mínimo</th>
              <th className="hidden py-2 text-right font-medium sm:table-cell">Costo prom.</th>
              <th className="py-2 text-right font-medium">Estado</th>
            </tr>
          </thead>
          <tbody>
            {list.map((x) => {
              const st = v.supply.get(x.id) ?? 0;
              const res = v.reservedSupply.get(x.id) ?? 0;
              const isEdit = edit?.id === x.id;
              return (
                <tr className="border-t border-line align-top" key={x.id}>
                  <td className="py-2.5">
                    <p className="font-semibold">{x.name}</p>
                    <p className="text-xs text-ink/70 sm:hidden">
                      Stock {qty(st, x.unit)} · mín. {qty(x.min, x.unit)} · {unitMoney(x.unitCost)}/{x.unit}
                    </p>
                    <p className="text-xs text-ink/70 md:hidden">Reservado {qty(res, x.unit)}</p>
                    {isEdit ? (
                      <form
                        className="mt-2 grid gap-2 sm:grid-cols-[1fr_8rem_auto]"
                        onSubmit={(e) => {
                          e.preventDefault();
                          const r = exec(`ins-${x.id}`, 'insumo.guardar', 'supply', x.id, edit.base, { supplyId: x.id, name: edit.name, min: parseNum(edit.min) }, `${edit.name} guardado.`);
                          if (r.ok) setEdit(null);
                        }}
                      >
                        <input aria-label="Nombre" className={`${input} mt-0`} onChange={(e) => { setEdit({ ...edit, name: e.target.value }); }} required value={edit.name} />
                        <input aria-label={`Mínimo en ${unitLabel[x.unit]}`} className={`${input} mt-0`} inputMode="decimal" onChange={(e) => { setEdit({ ...edit, min: e.target.value }); }} required value={edit.min} />
                        <span className="flex gap-2">
                          <button className={button.primary} type="submit">
                            Guardar
                          </button>
                          <button className={button.secondary} onClick={() => { setEdit(null); }} type="button">
                            Cancelar
                          </button>
                        </span>
                      </form>
                    ) : (
                      <p className="mt-1 flex flex-wrap gap-3 text-xs">
                        {!archived && (
                          <button className="font-semibold text-brand underline" onClick={() => { setEdit({ id: x.id, base: x.version, name: x.name, min: String(x.min) }); }} type="button">
                            Editar
                          </button>
                        )}
                        <button
                          className="font-semibold text-accent underline"
                          onClick={() => exec(`arch-${x.id}`, 'insumo.archivar', 'supply', x.id, x.version, { supplyId: x.id, archived: !archived }, archived ? `${x.name} restaurado.` : `${x.name} archivado.`)}
                          type="button"
                        >
                          {archived ? 'Restaurar' : 'Archivar'}
                        </button>
                        {!archived && usedIn(x).length > 0 && <span className="text-ink/60">En: {usedIn(x).join(', ')}</span>}
                      </p>
                    )}
                  </td>
                  <td className="hidden py-2.5 text-right tabular-nums sm:table-cell">{qty(st, x.unit)}</td>
                  <td className="hidden py-2.5 text-right tabular-nums md:table-cell">{qty(res, x.unit)}</td>
                  <td className="hidden py-2.5 text-right tabular-nums md:table-cell">{qty(x.min, x.unit)}</td>
                  <td className="hidden py-2.5 text-right tabular-nums sm:table-cell">{unitMoney(x.unitCost)}</td>
                  <td className="py-2.5 text-right">
                    {st <= 0 ? <Badge tone="red">Sin stock</Badge> : st <= x.min ? <Badge tone="amber">En el mínimo</Badge> : <Badge tone="green">OK</Badge>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {list.length === 0 && <p className="py-4 text-ink/70">{archived ? 'No hay insumos archivados.' : 'No hay insumos activos.'}</p>}
      </Card>
      <NewSupply />
    </main>
  );
}

function NewSupply() {
  const { exec, msg } = useOps();
  const idRef = useRef(`ins-${newOpId().slice(3, 13)}`);
  const empty = { name: '', unit: 'g' as Unit, unitCost: '', stock: '', min: '' };
  const [f, setF] = useState(empty);
  return (
    <Card title="Nuevo insumo">
      <form
        className="grid gap-3 sm:grid-cols-5 sm:items-end"
        onSubmit={(e) => {
          e.preventDefault();
          const r = exec('nuevo', 'insumo.guardar', 'supply', idRef.current, null, {
            supplyId: idRef.current, name: f.name, unit: f.unit, unitCost: parseNum(f.unitCost), stock: parseNum(f.stock), min: parseNum(f.min),
          }, `${f.name} agregado.`);
          if (r.ok) {
            idRef.current = `ins-${newOpId().slice(3, 13)}`;
            setF(empty);
          }
        }}
      >
        <Field className="sm:col-span-2" label="Nombre">
          <input className={input} onChange={(e) => { setF({ ...f, name: e.target.value }); }} required value={f.name} />
        </Field>
        <Field label="Unidad">
          <select className={input} onChange={(e) => { setF({ ...f, unit: e.target.value as Unit }); }} value={f.unit}>
            <option value="g">gramo</option>
            <option value="ml">mililitro</option>
            <option value="u">unidad</option>
          </select>
        </Field>
        <Field label="Costo por unidad ($)">
          <input className={input} inputMode="decimal" onChange={(e) => { setF({ ...f, unitCost: e.target.value }); }} required value={f.unitCost} />
        </Field>
        <Field label="Stock inicial">
          <input className={input} inputMode="decimal" onChange={(e) => { setF({ ...f, stock: e.target.value }); }} required value={f.stock} />
        </Field>
        <Field label="Mínimo">
          <input className={input} inputMode="decimal" onChange={(e) => { setF({ ...f, min: e.target.value }); }} required value={f.min} />
        </Field>
        <button className={`${button.primary} sm:col-span-2`} type="submit">
          Agregar insumo
        </button>
        <div className="sm:col-span-5">
          <Msg msg={msg} />
        </div>
      </form>
    </Card>
  );
}
