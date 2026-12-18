'use client';

import { useRef, useState } from 'react';

import { button, Card, EmptyState, input } from '@/components/ui';
import { Field, Gate, Msg, parseNum } from '@/components/vrote/kit';
import { newOpId, useOps } from '@/components/vrote/store';
import { stockView } from '@/domain/calc';
import { dateLabel, money, qty, round4, unitMoney } from '@/domain/format';
import type { State } from '@/domain/types';

export default function ComprasPage() {
  return (
    <Gate roles={['encargado']} title="Compras">
      {(s) => <Compras s={s} />}
    </Gate>
  );
}

function Compras({ s }: { s: State }) {
  const { exec, msg } = useOps();
  const idRef = useRef(`com-${newOpId().slice(3, 13)}`);
  const [target, setTarget] = useState('');
  const [base, setBase] = useState<number | null>(null);
  const [amount, setAmount] = useState('');
  const [price, setPrice] = useState('');
  const [supplier, setSupplier] = useState('');
  const [limit, setLimit] = useState(30);
  const [kind, id] = target.split(':') as ['supply' | 'product', string];
  const ent = kind === 'supply' ? s.supplies.find((x) => x.id === id) : s.products.find((x) => x.id === id);
  const unit = kind === 'supply' ? s.supplies.find((x) => x.id === id)?.unit ?? 'u' : 'u';
  const v = stockView(s);
  const stock = ent ? ((kind === 'supply' ? v.supply : v.product).get(ent.id) ?? 0) : 0;
  const q = parseNum(amount);
  const p = parseNum(price);
  const preview = ent && q > 0 && p >= 0 ? (stock > 0 ? round4((stock * ent.unitCost + q * p) / (stock + q)) : round4(p)) : null;
  const affected = kind === 'supply' && ent ? s.dishes.filter((d) => !d.archived && d.recipe.some((l) => l.supplyId === ent.id)) : [];
  const name = (t: 'supply' | 'product', i: string) => (t === 'supply' ? s.supplies : s.products).find((x) => x.id === i)?.name ?? i;
  const history = [...s.purchases].sort((a, b) => b.at.localeCompare(a.at));

  return (
    <main className="mx-auto grid max-w-6xl gap-5 px-4 py-5 sm:px-6">
      <div>
        <h1 className="font-display text-3xl font-semibold text-brand">Compras</h1>
        <p className="text-ink/75">Cada ingreso suma stock y recalcula el costo promedio ponderado entre el stock actual y lo comprado.</p>
      </div>
      <Card title="Registrar ingreso">
        <form
          className="grid gap-3 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            const r = exec('compra', 'compra.registrar', kind, id, base, { purchaseId: idRef.current, target: kind, targetId: id, qty: q, unitPrice: p, supplier }, `Compra de ${ent?.name} registrada. Costo promedio nuevo: ${preview !== null ? unitMoney(preview) : ''}.`);
            if (r.ok) {
              idRef.current = `com-${newOpId().slice(3, 13)}`;
              setAmount('');
              setPrice('');
              setTarget('');
            }
          }}
        >
          <Field className="sm:col-span-2" label="Insumo o producto">
            <select
              className={input}
              onChange={(e) => {
                setTarget(e.target.value);
                const [k, i] = e.target.value.split(':');
                setBase((k === 'supply' ? s.supplies : s.products).find((x) => x.id === i)?.version ?? null);
              }}
              required
              value={target}
            >
              <option value="">Elegí qué entró</option>
              <optgroup label="Insumos">
                {s.supplies.filter((x) => !x.archived).map((x) => (
                  <option key={x.id} value={`supply:${x.id}`}>
                    {x.name} ({x.unit})
                  </option>
                ))}
              </optgroup>
              <optgroup label="Almacén">
                {s.products.filter((x) => !x.archived).map((x) => (
                  <option key={x.id} value={`product:${x.id}`}>
                    {x.name}
                  </option>
                ))}
              </optgroup>
            </select>
          </Field>
          <Field label={`Cantidad${ent ? ` (${unit === 'u' ? 'unidades' : unit})` : ''}`}>
            <input className={input} inputMode="decimal" onChange={(e) => { setAmount(e.target.value); }} required value={amount} />
          </Field>
          <Field label={`Precio por ${unit === 'u' ? 'unidad' : unit} ($)`}>
            <input className={input} inputMode="decimal" onChange={(e) => { setPrice(e.target.value); }} required value={price} />
          </Field>
          <Field className="sm:col-span-2" label="Proveedor (opcional)">
            <input className={input} onChange={(e) => { setSupplier(e.target.value); }} value={supplier} />
          </Field>
          {ent && (
            <div className="rounded-xl bg-cream p-3 text-sm ring-1 ring-line sm:col-span-2">
              <p>
                Stock actual {qty(stock, unit)} a {unitMoney(ent.unitCost)}.{' '}
                {preview !== null && (
                  <strong>
                    Costo promedio nuevo: {unitMoney(preview)} por {unit === 'u' ? 'unidad' : unit}.
                  </strong>
                )}
              </p>
              {affected.length > 0 && <p className="mt-1 text-ink/75">Cambia el costo de: {affected.map((d) => d.name).join(', ')}.</p>}
            </div>
          )}
          <button className={`${button.primary} sm:col-span-2 sm:justify-self-start`} disabled={!ent} type="submit">
            Registrar compra
          </button>
          <div className="sm:col-span-2">
            <Msg msg={msg} />
          </div>
        </form>
      </Card>
      <Card title="Historial de compras">
        {history.length === 0 ? (
          <EmptyState title="Todavía no hay compras" />
        ) : (
          <>
            <ul className="divide-y divide-dashed divide-line text-sm">
              {history.slice(0, limit).map((c) => {
                const u = c.target === 'supply' ? s.supplies.find((x) => x.id === c.targetId)?.unit ?? 'u' : 'u';
                return (
                  <li className="grid gap-0.5 py-2.5" key={c.id}>
                    <p className="flex flex-wrap justify-between gap-2">
                      <span className="font-semibold">{name(c.target, c.targetId)}</span>
                      <span className="tabular-nums">{money(c.qty * c.unitPrice)}</span>
                    </p>
                    <p className="text-ink/75">
                      {dateLabel(c.businessDate)} · {qty(c.qty, u)} a {unitMoney(c.unitPrice)}
                      {c.supplier ? ` · ${c.supplier}` : ''} · costo {unitMoney(c.prevCost)} → {unitMoney(c.newCost)}
                    </p>
                  </li>
                );
              })}
            </ul>
            {history.length > limit && (
              <button className={`${button.secondary} mt-3`} onClick={() => { setLimit((n) => n + 30); }} type="button">
                Ver más
              </button>
            )}
          </>
        )}
      </Card>
    </main>
  );
}
