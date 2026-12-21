'use client';

// Comanda: borrador de ítems (no se guarda hasta confirmar), ítems confirmados con sus estados, cobro y anulación.
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useRef, useState } from 'react';

import { ClockBar, Field, ItemBadge, Msg, OrderBadge } from './kit';
import { newOpId, useApp, useOps } from './store';

import { Badge, button, Card, input } from '@/components/ui';
import {
  activeItems,
  dishShortages,
  isOrderOpen,
  itemsSummary,
  orderCost,
  orderLabel,
  orderStatus,
  orderTotal,
  productAvailable,
} from '@/domain/calc';
import { isHotKitchenOpen, isOpen, closedReason } from '@/domain/clock';
import { categoryLabel, money } from '@/domain/format';
import type { Category, Order, OrderItem, PayMethod, State } from '@/domain/types';


type Tab = Category | 'almacen';
const TABS: Tab[] = ['caliente', 'corta', 'pasteleria', 'bebidas', 'almacen'];
interface DraftLine {
  itemId: string;
  kind: 'plato' | 'producto';
  refId: string;
  name: string;
  price: number;
}

export function OrderScreen(props: { s: State; order?: Order; tableId?: string; takeaway?: boolean }) {
  const { s, order } = props;
  const { now, profile } = useApp();
  const router = useRouter();
  const { exec, msg, setMsg } = useOps();
  const boss = profile?.role === 'encargado';
  const at = now();
  const hot = isHotKitchenOpen(at);
  const [tab, setTab] = useState<Tab>(hot ? 'caliente' : 'corta');
  const [draft, setDraft] = useState<DraftLine[]>([]);
  const [name, setName] = useState('');
  const orderIdRef = useRef(`ord-${newOpId().slice(3, 15)}`);
  const [voiding, setVoiding] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [method, setMethod] = useState<PayMethod | null>(null);
  const table = s.tables.find((t) => t.id === (order?.tableId ?? props.tableId));
  const busy = !order && table ? s.orders.find((o) => o.tableId === table.id && isOrderOpen(o)) : undefined;
  const status = order ? orderStatus(order) : 'abierta';
  const editable = !order || isOrderOpen(order);
  const title = order ? orderLabel(s, order) : table ? table.name : 'Para llevar';

  const menu = useMemo(() => {
    if (tab === 'almacen') {
      return s.products
        .filter((p) => !p.archived)
        .map((p) => {
          const inDraft = draft.filter((d) => d.refId === p.id).length;
          const left = productAvailable(s, p.id) - inDraft;
          return { id: p.id, kind: 'producto' as const, name: p.name, price: p.price, out: left < 1 ? 'Agotado' : null };
        });
    }
    return s.dishes
      .filter((d) => !d.archived && d.category === tab)
      .map((d) => {
        const short = dishShortages(s, d);
        return {
          id: d.id,
          kind: 'plato' as const,
          name: d.name,
          price: d.price,
          out: short.length ? 'Agotado' : d.category === 'caliente' && !hot ? 'Cocina cerrada' : null,
          hint: short.length ? `Falta ${short.join(', ')}` : undefined,
        };
      });
  }, [s, tab, draft, hot]);

  const add = (m: (typeof menu)[number]) => {
    if (m.out === 'Cocina cerrada') {
      setMsg({ ok: false, text: 'Cocina caliente cerrada, ofrecé la carta corta.' });
      setTab('corta');
      return;
    }
    if (m.out) {
      setMsg({ ok: false, text: `${m.name}: agotado hasta la próxima compra.` });
      return;
    }
    setMsg(null);
    setDraft((d) => [...d, { itemId: `it-${newOpId().slice(3, 15)}`, kind: m.kind, refId: m.id, name: m.name, price: m.price }]);
  };

  const send = () => {
    const items = draft.map((d) => ({ itemId: d.itemId, kind: d.kind, refId: d.refId }));
    const summary = `${title}: ${itemsSummary(draft.map((d) => ({ name: d.name }) as OrderItem))}`;
    if (order) {
      const r = exec('agregar', 'orden.agregar', 'order', order.id, order.version, { orderId: order.id, items }, `${summary}. Enviado a cocina.`);
      if (r.ok) setDraft([]);
      return;
    }
    const data = props.takeaway
      ? { orderId: orderIdRef.current, kind: 'llevar', takeawayName: name, items }
      : { orderId: orderIdRef.current, kind: 'mesa', tableId: props.tableId, items };
    const r = exec('abrir', 'orden.abrir', 'order', orderIdRef.current, null, data, `${summary}. Enviado a cocina.`);
    if (r.ok) {
      setDraft([]);
      router.replace(`/orden/${String(r.result.orderId)}`);
    }
  };

  const itemAction = (it: OrderItem, to: 'entregado' | 'anulado', why?: string) => {
    if (!order) return;
    const r = exec(`${it.id}:${to}`, 'item.estado', 'order', order.id, order.version, { orderId: order.id, itemId: it.id, to, reason: why }, to === 'entregado' ? `${it.name} entregado.` : `${it.name} anulado.`);
    if (r.ok) {
      setVoiding(null);
      setReason('');
    }
  };

  if (busy) {
    return (
      <Card>
        <p>{table?.name} ya tiene una orden abierta.</p>
        <Link className={`${button.primary} mt-3`} href={`/orden/${busy.id}`}>
          Ver la orden
        </Link>
      </Card>
    );
  }

  const items = order?.items ?? [];
  const total = order ? orderTotal(order) : 0;
  const draftTotal = draft.reduce((t, d) => t + d.price, 0);

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-center gap-3">
        <Link className="text-sm font-semibold text-brand underline" href="/salon">
          ← Salón
        </Link>
        <h1 className="font-display text-3xl font-semibold text-brand">{title}</h1>
        {order && <OrderBadge status={status} />}
      </div>
      {editable && <ClockBar />}
      <Msg msg={msg} />
      {order && (
        <Card title={`Comanda · ${money(total)}`}>
          {items.length === 0 ? (
            <p className="text-ink/70">Sin ítems.</p>
          ) : (
            <ul className="divide-y divide-dashed divide-line">
              {items.map((it) => {
                const prepared = it.state === 'preparacion' || (it.state === 'listo' && it.kind === 'plato');
                return (
                  <li className="grid gap-2 py-3" key={it.id}>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`min-w-0 flex-1 font-medium ${it.state === 'anulado' ? 'text-ink/50 line-through' : ''}`}>{it.name}</span>
                      <ItemBadge state={it.state} />
                      <span className="tabular-nums">{money(it.unitPrice)}</span>
                    </div>
                    {boss && it.cost !== undefined && <p className="text-xs text-ink/70">Costo {money(it.cost)}</p>}
                    {it.voidReason && <p className="text-xs text-accent">Motivo: {it.voidReason}</p>}
                    {editable && it.state !== 'anulado' && it.state !== 'entregado' && (
                      <div className="flex flex-wrap gap-2">
                        {it.state === 'listo' && (
                          <button className={button.primary} onClick={() => { itemAction(it, 'entregado'); }} type="button">
                            Entregar
                          </button>
                        )}
                        {voiding === it.id ? (
                          <form
                            className="flex w-full flex-wrap items-end gap-2"
                            onSubmit={(e) => {
                              e.preventDefault();
                              itemAction(it, 'anulado', reason);
                            }}
                          >
                            <Field className="min-w-0 flex-1" label={prepared ? 'Motivo (queda como merma)' : 'Motivo (opcional)'}>
                              <input className={input} onChange={(e) => { setReason(e.target.value); }} required={prepared} value={reason} />
                            </Field>
                            <button className={button.danger} type="submit">
                              Confirmar anulación
                            </button>
                            <button className={button.secondary} onClick={() => { setVoiding(null); }} type="button">
                              Volver
                            </button>
                          </form>
                        ) : (
                          <button className={button.secondary} onClick={() => { setVoiding(it.id); setReason(''); }} type="button">
                            Anular
                          </button>
                        )}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          {boss && order.payment && (
            <p className="mt-3 text-sm">
              Costo {money(orderCost(order))} · Margen <strong>{money(order.payment.amount - orderCost(order))}</strong>
            </p>
          )}
          {order.payment && (
            <p className="mt-2 text-sm text-ink/75">
              Cobrada: {money(order.payment.amount)} en {order.payment.method}.
            </p>
          )}
        </Card>
      )}

      {order && status === 'entregada' && <PayBox exec={exec} order={order} method={method} setMethod={setMethod} total={total} />}

      {editable && (
        <Card title={order ? 'Agregar ítems' : 'Nueva comanda'}>
          {!isOpen(at) && <p className="mb-3 rounded-xl bg-accent/10 px-3 py-2 text-sm text-accent">{closedReason(at)} Cambiá la hora de prueba para cargar órdenes.</p>}
          {props.takeaway && !order && (
            <Field className="mb-4" label="Nombre para llevar">
              <input autoComplete="off" className={input} maxLength={40} onChange={(e) => { setName(e.target.value); }} placeholder="Ej.: Sofía" value={name} />
            </Field>
          )}
          <div aria-label="Secciones de la carta" className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 pb-1" role="tablist">
            {TABS.map((t) => (
              <button
                aria-selected={tab === t}
                className={`shrink-0 rounded-full px-4 py-2 text-sm font-semibold ${tab === t ? 'bg-brand text-cream' : 'bg-cream text-brand ring-1 ring-line'}`}
                key={t}
                onClick={() => { setTab(t); }}
                role="tab"
                type="button"
              >
                {categoryLabel[t]}
              </button>
            ))}
          </div>
          {tab === 'caliente' && !hot && (
            <p className="mt-3 rounded-xl bg-gold/25 px-3 py-2 font-semibold text-[#6A4E17]">Cocina caliente cerrada, ofrecé la carta corta.</p>
          )}
          <ul className="mt-3 grid gap-2 sm:grid-cols-2">
            {menu.map((m) => (
              <li key={m.id}>
                <button
                  aria-disabled={!!m.out}
                  className={`flex min-h-14 w-full items-center justify-between gap-3 rounded-2xl px-4 py-2 text-left ring-2 ${
                    m.out ? 'bg-ink/5 text-ink/60 ring-line' : 'bg-paper ring-brand/20 hover:ring-brand'
                  }`}
                  onClick={() => { add(m); }}
                  type="button"
                >
                  <span className="min-w-0">
                    <span className="block font-semibold">{m.name}</span>
                    {m.out && <span className="block text-xs font-semibold text-accent">{m.out}{'hint' in m && m.hint ? ` · ${m.hint}` : ''}</span>}
                  </span>
                  <span className="shrink-0 tabular-nums">{money(m.price)}</span>
                </button>
              </li>
            ))}
            {menu.length === 0 && <li className="text-sm text-ink/70">No hay nada activo en esta sección.</li>}
          </ul>
          <div className="mt-5 rounded-2xl bg-cream p-4 ring-1 ring-line">
            <h3 className="font-display text-lg font-semibold">Borrador</h3>
            {draft.length === 0 ? (
              <p className="mt-1 text-sm text-ink/70">Tocá platos para sumarlos. Nada se envía hasta confirmar.</p>
            ) : (
              <>
                <p className="mt-1 font-semibold">
                  {title}: {itemsSummary(draft.map((d) => ({ name: d.name }) as OrderItem))}
                </p>
                <ul className="mt-2 grid gap-1">
                  {draft.map((d) => (
                    <li className="flex items-center justify-between gap-2 text-sm" key={d.itemId}>
                      <span className="min-w-0 truncate">{d.name}</span>
                      <span className="flex items-center gap-2">
                        {money(d.price)}
                        <button
                          aria-label={`Quitar ${d.name}`}
                          className="rounded-full px-2 py-1 font-semibold text-accent ring-1 ring-accent/30"
                          onClick={() => { setDraft((x) => x.filter((y) => y.itemId !== d.itemId)); }}
                          type="button"
                        >
                          Quitar
                        </button>
                      </span>
                    </li>
                  ))}
                </ul>
                <button className={`${button.big} mt-4 w-full`} disabled={props.takeaway && !order && !name.trim()} onClick={send} type="button">
                  Enviar comanda · {money(draftTotal)}
                </button>
                {props.takeaway && !order && !name.trim() && <p className="mt-2 text-sm text-accent">Falta el nombre para llevar.</p>}
              </>
            )}
          </div>
        </Card>
      )}

      {order && editable && <VoidOrder exec={exec} order={order} />}
    </div>
  );
}

type Exec = ReturnType<typeof useOps>['exec'];

function PayBox(props: { exec: Exec; order: Order; total: number; method: PayMethod | null; setMethod: (m: PayMethod) => void }) {
  const { exec, order, total, method, setMethod } = props;
  return (
    <Card title={`Cobrar ${money(total)}`}>
      <p className="text-sm text-ink/75">Registro manual: no se hace ningún cobro real.</p>
      <div className="mt-3 grid grid-cols-3 gap-2">
        {(['efectivo', 'tarjeta', 'transferencia'] as PayMethod[]).map((m) => (
          <button
            aria-pressed={method === m}
            className={`min-h-12 rounded-2xl px-2 text-sm font-semibold capitalize ring-2 ${method === m ? 'bg-brand text-cream ring-brand' : 'bg-paper ring-line'}`}
            key={m}
            onClick={() => { setMethod(m); }}
            type="button"
          >
            {m}
          </button>
        ))}
      </div>
      <button
        className={`${button.big} mt-4 w-full`}
        disabled={!method}
        onClick={() => exec('cobrar', 'orden.cobrar', 'order', order.id, order.version, { orderId: order.id, method, amount: total }, `Cobro de ${money(total)} registrado.`)}
        type="button"
      >
        Registrar cobro de {money(total)}
      </button>
    </Card>
  );
}

function VoidOrder({ exec, order }: { exec: Exec; order: Order }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const hasDelivered = activeItems(order).some((i) => i.state === 'entregado');
  if (hasDelivered) return null;
  return (
    <div>
      {!open ? (
        <button className="text-sm font-semibold text-accent underline" onClick={() => { setOpen(true); }} type="button">
          Anular toda la orden
        </button>
      ) : (
        <form
          className="flex flex-wrap items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            exec('anular-orden', 'orden.anular', 'order', order.id, order.version, { orderId: order.id, reason }, 'Orden anulada.');
          }}
        >
          <Field className="min-w-0 flex-1" label="Motivo de la anulación">
            <input className={input} onChange={(e) => { setReason(e.target.value); }} required value={reason} />
          </Field>
          <button className={button.danger} type="submit">
            Anular orden
          </button>
          <Badge tone="amber">Lo ya preparado queda como merma</Badge>
        </form>
      )}
    </div>
  );
}
