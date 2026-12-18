'use client';

import Link from 'next/link';
import { useRef, useState } from 'react';

import { Badge, button, Card, input, Stat } from '@/components/ui';
import { downloadText, Field, Gate, Msg, parseNum } from '@/components/vrote/kit';
import { newOpId, useApp, useOps } from '@/components/vrote/store';
import {
  closingCounted,
  closingVersion,
  dayExportRows,
  dayFromEvents,
  daySummary,
  isOrderOpen,
  orderCost,
  orderLabel,
  orderMargin,
  paidOn,
} from '@/domain/calc';
import { businessDate } from '@/domain/clock';
import { dateLabel, money, round2 } from '@/domain/format';
import type { State } from '@/domain/types';

export default function CierrePage() {
  return (
    <Gate roles={['encargado']} title="Cierre del día">
      {(s) => <Cierre s={s} />}
    </Gate>
  );
}

function Cierre({ s }: { s: State }) {
  const { now } = useApp();
  const today = businessDate(now());
  const [date, setDate] = useState(today);
  const { exec, msg } = useOps();
  const closeId = useRef(`cie-${newOpId().slice(3, 13)}`);
  const propId = useRef(`prop-${newOpId().slice(3, 13)}`);
  const [counted, setCounted] = useState('');
  const [fix, setFix] = useState({ value: '', reason: '' });
  const closing = s.closings.find((c) => c.businessDate === date);
  const sum = daySummary(s, date);
  const fromEvents = dayFromEvents(s, date);
  const rows = dayExportRows(s, date);
  const exp = rows.slice(1).reduce(
    (t, r) => ({ sales: t.sales + Number(r[4]), cost: t.cost + Number(r[5]), waste: t.waste + Number(r[6]) }),
    { sales: 0, cost: 0, waste: 0 },
  );
  const openOrders = s.orders.filter((o) => o.businessDate <= date && isOrderOpen(o));
  const paid = paidOn(s, date);
  const dayWastes = s.wastes.filter((w) => w.businessDate === date);
  const adjustments = closing ? s.adjustments.filter((a) => a.closingId === closing.id) : [];
  const pending = closing ? s.proposals.filter((p) => p.entity === 'closing' && p.entityId === closing.id && p.status === 'pendiente') : [];
  const effCounted = closing ? closingCounted(s, closing) : null;

  const lines: { label: string; closing?: number; calc: number; events: number | null; exp: number | null }[] = [
    { label: 'Ventas cobradas', closing: closing?.sales, calc: sum.sales, events: fromEvents?.sales ?? null, exp: round2(exp.sales) },
    { label: 'Costo de lo vendido', closing: closing?.cost, calc: sum.cost, events: fromEvents?.cost ?? null, exp: round2(exp.cost) },
    { label: 'Margen bruto', closing: closing?.margin, calc: sum.margin, events: fromEvents?.margin ?? null, exp: round2(exp.sales - exp.cost) },
    { label: 'Mermas', closing: closing?.waste, calc: sum.waste, events: fromEvents?.waste ?? null, exp: round2(exp.waste) },
  ];
  const mismatch = lines.some((l) => (l.closing !== undefined && l.closing !== l.calc) || l.exp !== l.calc);
  const eventsPartial = fromEvents && lines.some((l) => l.events !== null && l.events !== l.calc);

  return (
    <main className="mx-auto grid max-w-6xl gap-5 px-4 py-5 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-semibold text-brand">Cierre del día</h1>
          <p className="text-ink/75">Ventas cobradas, costo de lo vendido, margen bruto, mermas y caja.</p>
        </div>
        <Field label="Día">
          <input className={input} max={today} onChange={(e) => e.target.value && setDate(e.target.value)} type="date" value={date} />
        </Field>
      </div>
      <Msg msg={msg} />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat hint={`${sum.ordersCount} órdenes cobradas`} label="Ventas cobradas" value={money(closing?.sales ?? sum.sales)} />
        <Stat label="Costo de lo vendido" value={money(closing?.cost ?? sum.cost)} />
        <Stat label="Margen bruto" value={money(closing?.margin ?? sum.margin)} />
        <Stat label="Mermas" value={money(closing?.waste ?? sum.waste)} />
      </div>

      {closing ? (
        <Card action={<Badge tone="green">Cerrado</Badge>} title={`Cierre del ${dateLabel(date)}`}>
          <dl className="grid gap-2 text-sm sm:grid-cols-3">
            <div>
              <dt className="text-ink/70">Efectivo esperado</dt>
              <dd className="text-lg font-semibold tabular-nums">{money(closing.cashExpected)}</dd>
            </div>
            <div>
              <dt className="text-ink/70">Efectivo contado {adjustments.length ? '(con ajustes)' : ''}</dt>
              <dd className="text-lg font-semibold tabular-nums">{money(effCounted!)}</dd>
            </div>
            <div>
              <dt className="text-ink/70">Diferencia</dt>
              <dd className={`text-lg font-semibold tabular-nums ${effCounted! - closing.cashExpected < 0 ? 'text-accent' : ''}`}>
                {money(effCounted! - closing.cashExpected)}
                {effCounted! - closing.cashExpected < 0 ? ' (falta)' : effCounted! - closing.cashExpected > 0 ? ' (sobra)' : ' (cuadra)'}
              </dd>
            </div>
          </dl>
          <p className="mt-3 text-sm text-ink/70">
            Registro original: contado {money(closing.cashCounted)}, diferencia {money(closing.cashDiff)}. Los ajustes se suman vinculados, sin reescribirlo.
          </p>
          {adjustments.length > 0 && (
            <ul className="mt-2 grid gap-1 text-sm">
              {adjustments.map((a) => (
                <li key={a.id}>
                  Ajuste {a.id}: {money(a.from)} → {money(a.to)} · {a.reason} (propuesta {a.proposalId})
                </li>
              ))}
            </ul>
          )}
          {pending.length > 0 ? (
            <p className="mt-3 text-sm">
              Hay {pending.length} propuesta de ajuste pendiente.{' '}
              <Link className="font-semibold text-brand underline" href="/encargado/propuestas">
                Revisarla
              </Link>
            </p>
          ) : (
            <form
              className="mt-4 grid gap-2 border-t border-dashed border-line pt-4 sm:grid-cols-[10rem_1fr_auto] sm:items-end"
              onSubmit={(e) => {
                e.preventDefault();
                const r = exec('ajuste', 'propuesta.crear', 'closing', closing.id, closingVersion(s, closing), {
                  proposalId: propId.current, entity: 'closing', entityId: closing.id, changes: { cashCounted: parseNum(fix.value) }, reason: fix.reason,
                }, 'Propuesta de ajuste creada: la tiene que aprobar otro encargado.');
                if (r.ok) {
                  propId.current = `prop-${newOpId().slice(3, 13)}`;
                  setFix({ value: '', reason: '' });
                }
              }}
            >
              <Field label="Contado corregido ($)">
                <input className={input} inputMode="decimal" onChange={(e) => { setFix({ ...fix, value: e.target.value }); }} required value={fix.value} />
              </Field>
              <Field label="Motivo">
                <input className={input} onChange={(e) => { setFix({ ...fix, reason: e.target.value }); }} required value={fix.reason} />
              </Field>
              <button className={button.secondary} type="submit">
                Proponer ajuste
              </button>
            </form>
          )}
        </Card>
      ) : (
        <Card title={`Cerrar el ${dateLabel(date)}`}>
          {openOrders.length > 0 && (
            <p className="mb-3 rounded-xl bg-gold/25 px-3 py-2 text-sm text-[#6A4E17]">
              Quedan {openOrders.length} órdenes sin cobrar ni anular: {openOrders.map((o) => orderLabel(s, o)).join(', ')}. Cobralas o anulalas antes de cerrar.
            </p>
          )}
          <p className="text-sm">
            Efectivo esperado: <strong className="tabular-nums">{money(sum.cashExpected)}</strong> (cobros en efectivo del día).
          </p>
          <form
            className="mt-3 flex flex-wrap items-end gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              const r = exec('cierre', 'cierre.confirmar', 'closing', closeId.current, null, { closingId: closeId.current, businessDate: date, cashCounted: parseNum(counted) }, `Día ${dateLabel(date)} cerrado.`);
              if (r.ok) {
                closeId.current = `cie-${newOpId().slice(3, 13)}`;
                setCounted('');
              }
            }}
          >
            <Field className="min-w-0 flex-1" label="Efectivo contado ($)">
              <input className={input} inputMode="decimal" onChange={(e) => { setCounted(e.target.value); }} required value={counted} />
            </Field>
            <button className={button.primary} type="submit">
              Confirmar cierre
            </button>
          </form>
        </Card>
      )}

      <Card
        action={
          <button className={button.secondary} onClick={() => { downloadText(`vrote-cierre-${date}.csv`, rows.map((r) => r.map((c) => `"${c.replaceAll('"', '""')}"`).join(',')).join('\n'), 'text/csv'); }} type="button">
            Exportar CSV
          </button>
        }
        title="Conciliación"
      >
        <div className="overflow-x-auto">
          <table className="w-full min-w-[30rem] text-sm">
            <thead className="text-left text-ink/70">
              <tr>
                <th className="py-1 font-medium">Concepto</th>
                <th className="py-1 text-right font-medium">Cierre guardado</th>
                <th className="py-1 text-right font-medium">Desde órdenes y mermas</th>
                <th className="py-1 text-right font-medium">Desde eventos</th>
                <th className="py-1 text-right font-medium">Exportación</th>
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {lines.map((l) => (
                <tr className="border-t border-line" key={l.label}>
                  <td className="py-1.5">{l.label}</td>
                  <td className="py-1.5 text-right">{l.closing === undefined ? 'Sin cierre' : money(l.closing)}</td>
                  <td className="py-1.5 text-right">{money(l.calc)}</td>
                  <td className="py-1.5 text-right">{l.events === null ? 'Sin eventos' : money(l.events)}</td>
                  <td className="py-1.5 text-right">{l.exp === null ? '—' : money(l.exp)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className={`mt-3 text-sm ${mismatch ? 'font-semibold text-accent' : 'text-ink/75'}`}>
          {mismatch ? 'Hay diferencias entre el cierre, las órdenes y la exportación: revisalas (no se ocultan).' : 'Cierre, órdenes y exportación coinciden.'}
        </p>
        <p className="mt-1 text-sm text-ink/70">
          {fromEvents === null
            ? 'Este día no tiene eventos de cobro ni merma: sus datos son de la semilla, anteriores al registro de comandos.'
            : eventsPartial
              ? `Los eventos explican ${money(fromEvents.sales)} de ${money(sum.sales)} en ventas: la diferencia (${money(sum.sales - fromEvents.sales)}) son órdenes de la semilla, anteriores al registro de comandos.`
              : 'Los eventos de cobro y merma reconstruyen los mismos totales.'}
        </p>
      </Card>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card title={`Órdenes cobradas (${paid.length})`}>
          {paid.length === 0 ? (
            <p className="text-ink/70">No hay órdenes cobradas este día.</p>
          ) : (
            <ul className="divide-y divide-dashed divide-line text-sm">
              {paid.map((o) => (
                <li className="flex flex-wrap justify-between gap-2 py-2" key={o.id}>
                  <span className="font-medium">
                    {orderLabel(s, o)} <span className="text-ink/60">· {o.payment!.method}</span>
                  </span>
                  <span className="tabular-nums">
                    {money(o.payment!.amount)} − {money(orderCost(o))} = <strong>{money(orderMargin(o))}</strong>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title={`Mermas (${dayWastes.length})`}>
          {dayWastes.length === 0 ? (
            <p className="text-ink/70">Sin mermas este día.</p>
          ) : (
            <ul className="divide-y divide-dashed divide-line text-sm">
              {dayWastes.map((w) => {
                const it = w.orderId ? s.orders.find((o) => o.id === w.orderId)?.items.find((i) => i.id === w.itemId) : undefined;
                const sup = w.supplyId ? s.supplies.find((x) => x.id === w.supplyId) : undefined;
                return (
                  <li className="flex flex-wrap justify-between gap-2 py-2" key={w.id}>
                    <span>
                      {it?.name ?? sup?.name} <span className="text-ink/60">· {w.reason}</span>
                    </span>
                    <span className="tabular-nums">{money(w.cost)}</span>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>
    </main>
  );
}
