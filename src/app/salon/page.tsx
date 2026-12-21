'use client';

import Link from 'next/link';

import { button, Card, EmptyState } from '@/components/ui';
import { ClockBar, Gate, OrderBadge } from '@/components/vrote/kit';
import { useApp } from '@/components/vrote/store';
import { activeItems, isOrderOpen, itemsSummary, orderLabel, orderStatus, orderTotal } from '@/domain/calc';
import { businessDate } from '@/domain/clock';
import { money } from '@/domain/format';

export default function SalonPage() {
  const { now } = useApp();
  return (
    <Gate roles={['salon', 'encargado']} title="Salón">
      {(s) => {
        const open = s.orders.filter(isOrderOpen);
        const byTable = new Map(open.filter((o) => o.tableId).map((o) => [o.tableId!, o]));
        const takeaway = open.filter((o) => o.kind === 'llevar');
        const ready = open.filter((o) => ['lista', 'entregada'].includes(orderStatus(o)));
        const today = businessDate(now());
        const paidToday = s.orders.filter((o) => o.payment?.businessDate === today).length;
        return (
          <main className="mx-auto grid max-w-6xl gap-5 px-4 py-5 sm:px-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h1 className="font-display text-3xl font-semibold text-brand">Salón</h1>
              <Link className={button.big} href="/orden/nueva?llevar=1">
                + Para llevar
              </Link>
            </div>
            <ClockBar />
            {ready.length > 0 && (
              <div className="rounded-2xl bg-brand px-4 py-3 text-cream">
                <p className="font-semibold">Para entregar o cobrar</p>
                <ul className="mt-1 flex flex-wrap gap-2">
                  {ready.map((o) => (
                    <li key={o.id}>
                      <Link className="inline-block rounded-full bg-cream px-3 py-1.5 text-sm font-semibold text-brand" href={`/orden/${o.id}`}>
                        {orderLabel(s, o)} · {orderStatus(o) === 'lista' ? 'Lista' : 'Cobrar'}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {(['salon', 'patio'] as const).map((zone) => (
              <section aria-labelledby={`z-${zone}`} key={zone}>
                <h2 className="font-display text-xl font-semibold" id={`z-${zone}`}>
                  {zone === 'salon' ? 'Salón' : 'Patio'}
                </h2>
                <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                  {s.tables
                    .filter((t) => t.zone === zone)
                    .map((t) => {
                      const o = byTable.get(t.id);
                      return (
                        <li key={t.id}>
                          <Link
                            className={`flex min-h-28 flex-col justify-between rounded-ticket p-3 ring-2 transition-colors focus-visible:outline-none focus-visible:ring-accent ${
                              o ? 'bg-paper ring-gold' : 'bg-brand/5 ring-line hover:ring-brand/40'
                            }`}
                            href={o ? `/orden/${o.id}` : `/orden/nueva?mesa=${t.id}`}
                          >
                            <span className="flex items-center justify-between gap-2">
                              <span className="font-display text-lg font-semibold">{t.name}</span>
                              {o ? <OrderBadge status={orderStatus(o)} /> : <span className="text-sm text-ink/70">Libre</span>}
                            </span>
                            {o ? (
                              <span className="mt-2 line-clamp-2 text-sm text-ink/80">
                                {itemsSummary(activeItems(o)) || 'Sin ítems'} · {money(orderTotal(o))}
                              </span>
                            ) : (
                              <span className="mt-2 text-sm font-semibold text-brand">Abrir orden</span>
                            )}
                          </Link>
                        </li>
                      );
                    })}
                </ul>
              </section>
            ))}
            <Card title="Para llevar abiertas">
              {takeaway.length === 0 ? (
                <EmptyState text="Las órdenes para llevar se numeran del 1 cada día." title="No hay órdenes para llevar abiertas" />
              ) : (
                <ul className="grid gap-2">
                  {takeaway.map((o) => (
                    <li key={o.id}>
                      <Link className="flex flex-wrap items-center justify-between gap-2 rounded-xl px-2 py-2 hover:bg-cream" href={`/orden/${o.id}`}>
                        <span className="font-semibold">{orderLabel(s, o)}</span>
                        <span className="text-sm text-ink/75">{itemsSummary(activeItems(o))}</span>
                        <OrderBadge status={orderStatus(o)} />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
            <p className="text-sm text-ink/70">Cobradas hoy: {paidToday}</p>
          </main>
        );
      }}
    </Gate>
  );
}
