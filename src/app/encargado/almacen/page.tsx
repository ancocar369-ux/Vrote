'use client';

import { useRef, useState } from 'react';

import { Badge, button, Card, input } from '@/components/ui';
import { CostBadge, Field, Gate, Msg, parseNum } from '@/components/vrote/kit';
import { newOpId, useOps } from '@/components/vrote/store';
import { stockView } from '@/domain/calc';
import { money, ratio } from '@/domain/format';
import type { Product, State } from '@/domain/types';

export default function AlmacenPage() {
  return (
    <Gate roles={['encargado']} title="Almacén">
      {(s) => <Almacen s={s} />}
    </Gate>
  );
}

interface Form {
  id: string;
  isNew: boolean;
  base: number | null;
  name: string;
  price: string;
  min: string;
  unitCost: string;
  stock: string;
}

function Almacen({ s }: { s: State }) {
  const { exec, msg } = useOps();
  const [archived, setArchived] = useState(false);
  const [f, setF] = useState<Form | null>(null);
  const newId = useRef(`alm-${newOpId().slice(3, 13)}`);
  const v = stockView(s);
  const list = s.products.filter((p) => p.archived === archived);
  const edit = (p?: Product) => { setF(
      p
        ? { id: p.id, isNew: false, base: p.version, name: p.name, price: String(p.price), min: String(p.min), unitCost: String(p.unitCost), stock: '' }
        : { id: newId.current, isNew: true, base: null, name: '', price: '', min: '', unitCost: '', stock: '' },
    ); };

  return (
    <main className="mx-auto grid max-w-6xl gap-5 px-4 py-5 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-semibold text-brand">Almacén</h1>
          <p className="text-ink/75">Productos envasados: se venden en cualquier orden y horario. El stock baja al entregarlos.</p>
        </div>
        <button className={button.primary} onClick={() => { edit(); }} type="button">
          + Nuevo producto
        </button>
      </div>
      <Msg msg={msg} />
      {f && (
        <Card title={f.isNew ? 'Nuevo producto' : `Editar ${f.name}`}>
          <form
            className="grid gap-3 sm:grid-cols-3 sm:items-end"
            onSubmit={(e) => {
              e.preventDefault();
              const data = f.isNew
                ? { productId: f.id, name: f.name, price: parseNum(f.price), min: parseNum(f.min), unitCost: parseNum(f.unitCost), stock: parseNum(f.stock) }
                : { productId: f.id, name: f.name, price: parseNum(f.price), min: parseNum(f.min) };
              const r = exec('producto', 'producto.guardar', 'product', f.id, f.base, data, `${f.name} guardado.`);
              if (r.ok) {
                if (f.isNew) newId.current = `alm-${newOpId().slice(3, 13)}`;
                setF(null);
              }
            }}
          >
            <Field className="sm:col-span-3" label="Nombre">
              <input className={input} onChange={(e) => { setF({ ...f, name: e.target.value }); }} required value={f.name} />
            </Field>
            <Field label="Precio de venta ($)" hint="Las órdenes ya confirmadas conservan su precio.">
              <input className={input} inputMode="decimal" onChange={(e) => { setF({ ...f, price: e.target.value }); }} required value={f.price} />
            </Field>
            <Field label="Mínimo (unidades)">
              <input className={input} inputMode="numeric" onChange={(e) => { setF({ ...f, min: e.target.value }); }} required value={f.min} />
            </Field>
            {f.isNew ? (
              <>
                <Field label="Costo por unidad ($)">
                  <input className={input} inputMode="decimal" onChange={(e) => { setF({ ...f, unitCost: e.target.value }); }} required value={f.unitCost} />
                </Field>
                <Field label="Stock inicial (unidades)">
                  <input className={input} inputMode="numeric" onChange={(e) => { setF({ ...f, stock: e.target.value }); }} required value={f.stock} />
                </Field>
              </>
            ) : (
              <p className="text-sm text-ink/70">El costo cambia solo con las compras (promedio ponderado).</p>
            )}
            <span className="flex gap-2">
              <button className={button.primary} type="submit">
                Guardar
              </button>
              <button className={button.secondary} onClick={() => { setF(null); }} type="button">
                Cancelar
              </button>
            </span>
          </form>
        </Card>
      )}
      <Card
        action={
          <button className="text-sm font-semibold text-brand underline" onClick={() => { setArchived((a) => !a); }} type="button">
            {archived ? 'Ver activos' : 'Ver archivados'}
          </button>
        }
        title={archived ? 'Productos archivados' : 'Productos'}
      >
        <ul className="divide-y divide-dashed divide-line">
          {list.map((p) => {
            const st = v.product.get(p.id) ?? 0;
            const res = v.reservedProduct.get(p.id) ?? 0;
            return (
              <li className="grid gap-1 py-3" key={p.id}>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="min-w-0 flex-1 font-semibold">{p.name}</span>
                  {st - res <= 0 ? <Badge tone="red">Agotado</Badge> : st <= p.min ? <Badge tone="amber">En el mínimo</Badge> : <Badge tone="green">OK</Badge>}
                </div>
                <p className="text-sm text-ink/75 tabular-nums">
                  Stock {st} u. · reservado {res} · mínimo {p.min} · costo {money(p.unitCost)} · precio {money(p.price)} · margen {money(p.price - p.unitCost)}
                </p>
                <div className="flex flex-wrap items-center gap-3 text-sm">
                  <CostBadge value={ratio(p.unitCost, p.price)} />
                  {!archived && (
                    <button className="font-semibold text-brand underline" onClick={() => { edit(p); }} type="button">
                      Editar
                    </button>
                  )}
                  <button
                    className="font-semibold text-accent underline"
                    onClick={() => exec(`arch-${p.id}`, 'producto.archivar', 'product', p.id, p.version, { productId: p.id, archived: !archived }, archived ? `${p.name} restaurado.` : `${p.name} archivado.`)}
                    type="button"
                  >
                    {archived ? 'Restaurar' : 'Archivar'}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
        {list.length === 0 && <p className="py-4 text-ink/70">{archived ? 'No hay productos archivados.' : 'No hay productos activos.'}</p>}
      </Card>
    </main>
  );
}
