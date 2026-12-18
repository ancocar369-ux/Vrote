'use client';

import { useState } from 'react';

import { Card, input, Stat } from '@/components/ui';
import { Field, Gate } from '@/components/vrote/kit';
import { useApp } from '@/components/vrote/store';
import { daySummary, metrics, quadrantLabel, quadrants, type Quadrant } from '@/domain/calc';
import { bandLabel, businessDate, type Band } from '@/domain/clock';
import { dateLabel, money, pct, ratio } from '@/domain/format';
import type { State } from '@/domain/types';

export default function MetricasPage() {
  return (
    <Gate roles={['encargado']} title="Métricas">
      {(s) => <Metricas s={s} />}
    </Gate>
  );
}

const shift = (date: string, days: number) => {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

const qTone: Record<Quadrant, string> = {
  estrella: 'border-brand bg-brand/10',
  popular: 'border-gold bg-gold/15',
  rentable: 'border-sage bg-sage/15',
  revisar: 'border-accent bg-accent/10',
};

function Metricas({ s }: { s: State }) {
  const { now } = useApp();
  const today = businessDate(now());
  const [from, setFrom] = useState(shift(today, -13));
  const [to, setTo] = useState(today);
  const m = metrics(s, from, to);
  const q = quadrants(m.dishes);
  const bandTotal = (Object.keys(m.bands) as Band[]).reduce((t, b) => t + m.bands[b].sales, 0);

  return (
    <main className="mx-auto grid max-w-6xl gap-5 px-4 py-5 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-semibold text-brand">Métricas</h1>
          <p className="text-ink/75">Órdenes cobradas entre las dos fechas, ambas incluidas.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Field label="Desde">
            <input className={input} max={to} onChange={(e) => e.target.value && setFrom(e.target.value)} type="date" value={from} />
          </Field>
          <Field label="Hasta">
            <input className={input} min={from} onChange={(e) => e.target.value && setTo(e.target.value)} type="date" value={to} />
          </Field>
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <Stat hint={`${m.orders} órdenes`} label="Ventas" value={money(m.sales)} />
        <Stat label="Margen bruto" value={money(m.margin)} />
        <Stat label="% de costo" value={pct(ratio(m.cost, m.sales))} />
        <Stat label="Ticket promedio" value={m.ticket === null ? 'Sin datos' : money(m.ticket)} />
        <Stat hint={money(m.waste)} label="Mermas / ventas" value={pct(m.wastePct)} />
      </div>

      <Card title="Por semana">
        {m.weeks.length === 0 ? (
          <p className="text-ink/70">Sin datos en este período.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-ink/70">
                <tr>
                  <th className="py-1 font-medium">Semana del</th>
                  <th className="py-1 text-right font-medium">Ventas</th>
                  <th className="py-1 text-right font-medium">Margen</th>
                  <th className="hidden py-1 text-right font-medium sm:table-cell">% costo</th>
                  <th className="hidden py-1 text-right font-medium sm:table-cell">Órdenes</th>
                </tr>
              </thead>
              <tbody className="tabular-nums">
                {m.weeks.map((w) => (
                  <tr className="border-t border-line" key={w.week}>
                    <td className="py-1.5">
                      {dateLabel(w.week)}
                      <span className="block text-xs text-ink/60 sm:hidden">
                        {pct(w.costPct)} de costo · {w.orders} órdenes
                      </span>
                    </td>
                    <td className="py-1.5 text-right">{money(w.sales)}</td>
                    <td className="py-1.5 text-right">{money(w.margin)}</td>
                    <td className="hidden py-1.5 text-right sm:table-cell">{pct(w.costPct)}</td>
                    <td className="hidden py-1.5 text-right sm:table-cell">{w.orders}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card title="Matriz de platos">
        {q.avgQty === null ? (
          <p className="text-ink/70">Sin datos: no se vendieron platos en este período.</p>
        ) : (
          <>
            <p className="mb-3 text-sm text-ink/70">
              Comparados con el promedio del período: {q.avgQty} unidades y {money(q.avgMargin)} de margen total por plato.
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              {(['estrella', 'rentable', 'popular', 'revisar'] as Quadrant[]).map((k) => (
                <section className={`rounded-2xl border-2 p-3 ${qTone[k]}`} key={k}>
                  <h3 className="font-display text-lg font-semibold">{quadrantLabel[k]}</h3>
                  {q.out[k].length === 0 ? (
                    <p className="text-sm text-ink/60">Ninguno.</p>
                  ) : (
                    <ul className="mt-1 grid gap-0.5 text-sm">
                      {q.out[k].map((d) => (
                        <li className="flex justify-between gap-2" key={d.id}>
                          <span>{d.name}</span>
                          <span className="tabular-nums text-ink/75">
                            {d.qty} u · {money(d.margin)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              ))}
            </div>
          </>
        )}
      </Card>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="Ventas por franja">
          <ul className="grid gap-3">
            {(Object.keys(m.bands) as Band[]).map((b) => {
              const share = ratio(m.bands[b].sales, bandTotal);
              return (
                <li key={b}>
                  <div className="flex justify-between gap-2 text-sm">
                    <span className="font-medium">{bandLabel[b]}</span>
                    <span className="tabular-nums">
                      {money(m.bands[b].sales)} · {m.bands[b].orders} órdenes · {pct(share)}
                    </span>
                  </div>
                  <div aria-hidden className="mt-1 h-2.5 rounded-full bg-line">
                    <div className="h-2.5 rounded-full bg-brand" style={{ width: `${share ?? 0}%` }} />
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>
        <Card title="Panel contra cierres">
          {m.days.length === 0 ? (
            <p className="text-ink/70">Sin datos en este período.</p>
          ) : (
            <table className="w-full text-sm">
              <thead className="text-left text-ink/70">
                <tr>
                  <th className="py-1 font-medium">Día</th>
                  <th className="py-1 text-right font-medium">Ventas</th>
                  <th className="py-1 text-right font-medium">Cierre</th>
                </tr>
              </thead>
              <tbody className="tabular-nums">
                {m.days.map((d) => {
                  const sum = daySummary(s, d);
                  const c = s.closings.find((x) => x.businessDate === d);
                  const ok = c && c.sales === sum.sales && c.cost === sum.cost && c.waste === sum.waste;
                  return (
                    <tr className="border-t border-line" key={d}>
                      <td className="py-1.5">{dateLabel(d)}</td>
                      <td className="py-1.5 text-right">{money(sum.sales)}</td>
                      <td className={`py-1.5 text-right ${c && !ok ? 'font-semibold text-accent' : ''}`}>
                        {!c ? 'Sin cierre' : ok ? 'Coincide' : `Difiere (${money(c.sales)})`}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </Card>
      </div>
    </main>
  );
}
