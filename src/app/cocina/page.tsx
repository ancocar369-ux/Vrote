'use client';

import { useRef, useState } from 'react';

import { Badge, button, Card, EmptyState, input } from '@/components/ui';
import { Field, Gate, ItemBadge, Msg, parseNum } from '@/components/vrote/kit';
import { newOpId, useApp, useOps } from '@/components/vrote/store';
import { dishShortages, isOrderOpen, orderLabel, stockView } from '@/domain/calc';
import { localParts } from '@/domain/clock';
import { qty, unitLabel } from '@/domain/format';
import type { Order, OrderItem, State } from '@/domain/types';

export default function KitchenPage() {
  return (
    <Gate roles={['cocina', 'encargado']} title="Cocina">
      {(s) => <Kitchen s={s} />}
    </Gate>
  );
}

function Kitchen({ s }: { s: State }) {
  const { now } = useApp();
  const { exec, msg } = useOps();
  const [voiding, setVoiding] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const queue = s.orders
    .filter((o) => isOrderOpen(o) && o.items.some((i) => i.kind === 'plato' && ['pedido', 'preparacion', 'listo'].includes(i.state)))
    .sort((a, b) => a.openedAt.localeCompare(b.openedAt));
  const nowMin = new Date(now()).getTime();

  const move = (o: Order, it: OrderItem, to: 'preparacion' | 'listo' | 'entregado' | 'anulado', why?: string) => {
    const label = { preparacion: 'en preparación: insumos descontados', listo: 'listo', entregado: 'entregado', anulado: 'anulado' }[to];
    const r = exec(`${it.id}:${to}`, 'item.estado', 'order', o.id, o.version, { orderId: o.id, itemId: it.id, to, reason: why }, `${it.name} ${label}.`);
    if (r.ok && to === 'anulado') {
      setVoiding(null);
      setReason('');
    }
  };

  const v = stockView(s);
  const low = s.supplies.filter((x) => !x.archived && (v.supply.get(x.id) ?? 0) <= x.min);
  const out = s.dishes.filter((d) => !d.archived && dishShortages(s, d).length);

  return (
    <main className="mx-auto grid max-w-6xl gap-5 px-4 py-5 sm:px-6">
      <h1 className="font-display text-3xl font-semibold text-brand">Cocina</h1>
      <Msg msg={msg} />
      {queue.length === 0 ? (
        <Card>
          <EmptyState text="Cuando el salón envíe una comanda, aparece acá." title="No hay comandas en la cola" />
        </Card>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {queue.map((o) => {
            const mins = Math.max(0, Math.round((nowMin - new Date(o.openedAt).getTime()) / 60000));
            return (
              <li className="ticket-edge mt-2 rounded-ticket bg-paper p-4 shadow-sm ring-1 ring-line" key={o.id}>
                <div className="flex items-center justify-between gap-2 border-b border-dashed border-line pb-2">
                  <h2 className="font-display text-xl font-semibold">{orderLabel(s, o)}</h2>
                  <span className="text-sm text-ink/70">
                    {localParts(o.openedAt).time} · hace {mins} min
                  </span>
                </div>
                <ul className="mt-2 divide-y divide-dashed divide-line">
                  {o.items
                    .filter((i) => i.kind === 'plato' && i.state !== 'entregado')
                    .map((it) => {
                      const prepared = it.state === 'preparacion' || it.state === 'listo';
                      return (
                        <li className="grid gap-2 py-2.5" key={it.id}>
                          <div className="flex items-center gap-2">
                            <span className={`min-w-0 flex-1 font-semibold ${it.state === 'anulado' ? 'text-ink/50 line-through' : ''}`}>{it.name}</span>
                            <ItemBadge state={it.state} />
                          </div>
                          {it.state !== 'anulado' && (
                            <div className="flex flex-wrap gap-2">
                              {it.state === 'pedido' && (
                                <button className={button.primary} onClick={() => { move(o, it, 'preparacion'); }} type="button">
                                  Empezar
                                </button>
                              )}
                              {it.state === 'preparacion' && (
                                <button className={button.primary} onClick={() => { move(o, it, 'listo'); }} type="button">
                                  Marcar listo
                                </button>
                              )}
                              {it.state === 'listo' && (
                                <button className={button.secondary} onClick={() => { move(o, it, 'entregado'); }} type="button">
                                  Entregado
                                </button>
                              )}
                              {voiding === it.id ? (
                                <form
                                  className="flex w-full flex-wrap items-end gap-2"
                                  onSubmit={(e) => {
                                    e.preventDefault();
                                    move(o, it, 'anulado', reason);
                                  }}
                                >
                                  <Field className="min-w-0 flex-1" label={prepared ? 'Motivo de la merma' : 'Motivo (opcional)'}>
                                    <input className={input} onChange={(e) => { setReason(e.target.value); }} required={prepared} value={reason} />
                                  </Field>
                                  <button className={button.danger} type="submit">
                                    {prepared ? 'Registrar merma' : 'Anular'}
                                  </button>
                                  <button className={button.secondary} onClick={() => { setVoiding(null); }} type="button">
                                    Volver
                                  </button>
                                </form>
                              ) : (
                                <button className="text-sm font-semibold text-accent underline" onClick={() => { setVoiding(it.id); setReason(''); }} type="button">
                                  {prepared ? 'Anular (merma)' : 'Anular'}
                                </button>
                              )}
                            </div>
                          )}
                        </li>
                      );
                    })}
                </ul>
              </li>
            );
          })}
        </ul>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="Avisos de stock">
          {low.length === 0 && out.length === 0 ? (
            <p className="text-ink/70">Todos los insumos están por encima del mínimo.</p>
          ) : (
            <ul className="grid gap-2 text-sm">
              {out.map((d) => (
                <li className="flex flex-wrap items-center gap-2" key={d.id}>
                  <Badge tone="red">Agotado</Badge>
                  <span className="font-semibold">{d.name}</span>
                  <span className="text-ink/70">falta {dishShortages(s, d).join(', ')}</span>
                </li>
              ))}
              {low.map((x) => (
                <li className="flex flex-wrap items-center gap-2" key={x.id}>
                  <Badge tone="amber">En el mínimo</Badge>
                  <span>{x.name}</span>
                  <span className="text-ink/70">
                    quedan {qty(v.supply.get(x.id) ?? 0, x.unit)} (mínimo {qty(x.min, x.unit)})
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <WasteForm s={s} />
      </div>
    </main>
  );
}

function WasteForm({ s }: { s: State }) {
  const { exec, msg } = useOps();
  const [supplyId, setSupplyId] = useState('');
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const idRef = useRef(`mer-${newOpId().slice(3, 15)}`);
  const sup = s.supplies.find((x) => x.id === supplyId);
  return (
    <Card title="Registrar merma de insumo">
      <form
        className="grid gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          const r = exec('merma', 'merma.insumo', 'supply', supplyId, null, { wasteId: idRef.current, supplyId, qty: parseNum(amount), reason }, `Merma de ${sup?.name ?? 'insumo'} registrada.`);
          if (r.ok) {
            idRef.current = `mer-${newOpId().slice(3, 15)}`;
            setAmount('');
            setReason('');
          }
        }}
      >
        <Field label="Insumo">
          <select className={input} onChange={(e) => { setSupplyId(e.target.value); }} required value={supplyId}>
            <option value="">Elegí un insumo</option>
            {s.supplies
              .filter((x) => !x.archived)
              .map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
          </select>
        </Field>
        <Field label={`Cantidad${sup ? ` (${unitLabel[sup.unit]})` : ''}`}>
          <input className={input} inputMode="decimal" onChange={(e) => { setAmount(e.target.value); }} required value={amount} />
        </Field>
        <Field label="Motivo">
          <input className={input} onChange={(e) => { setReason(e.target.value); }} placeholder="Ej.: se cortó la leche" required value={reason} />
        </Field>
        <button className={button.primary} type="submit">
          Registrar merma
        </button>
        <Msg msg={msg} />
      </form>
    </Card>
  );
}
