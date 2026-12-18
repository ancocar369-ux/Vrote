'use client';

import { useRef, useState } from 'react';

import { Badge, button, Card, input } from '@/components/ui';
import { Field, Gate, Msg, parseNum } from '@/components/vrote/kit';
import { type DraftLine, RecipeEditor } from '@/components/vrote/recipe-editor';
import { newOpId, roleLabel, useApp, useOps } from '@/components/vrote/store';
import { closingCounted, closingVersion, dishCost, recipeCost } from '@/domain/calc';
import { dateLabel, money, pct, qty } from '@/domain/format';
import type { Proposal, State } from '@/domain/types';
import { uid } from '@/domain/uid';

export default function PropuestasPage() {
  return (
    <Gate roles={['encargado']} title="Propuestas">
      {(s) => <Propuestas s={s} />}
    </Gate>
  );
}

const statusTone = { pendiente: 'amber', aprobada: 'green', rechazada: 'red' } as const;
const statusLabel = { pendiente: 'Pendiente', aprobada: 'Aprobada', rechazada: 'Rechazada' } as const;
const when = (iso: string) => new Date(iso).toLocaleString('es-UY', { timeZone: 'America/Montevideo', dateStyle: 'short', timeStyle: 'short' });

function Propuestas({ s }: { s: State }) {
  const { profile } = useApp();
  const { exec, msg } = useOps();
  const [notes, setNotes] = useState<Record<string, string>>({});
  const list = [...s.proposals].sort((a, b) => (a.status === 'pendiente' ? 0 : 1) - (b.status === 'pendiente' ? 0 : 1) || b.createdAt.localeCompare(a.createdAt));

  const decide = (p: Proposal, decision: 'aprobada' | 'rechazada') =>
    exec(`decidir-${p.id}`, 'propuesta.decidir', 'proposal', p.id, null, { proposalId: p.id, decision, note: notes[p.id] ?? '' }, decision === 'aprobada' ? 'Propuesta aprobada y aplicada.' : 'Propuesta rechazada.');

  return (
    <main className="mx-auto grid max-w-6xl gap-5 px-4 py-5 sm:px-6">
      <div>
        <h1 className="font-display text-3xl font-semibold text-brand">Propuestas</h1>
        <p className="text-ink/75">Cambios de precio, receta o cierre que otra persona tiene que aprobar. Quien propone no decide.</p>
      </div>
      <Msg msg={msg} />
      <NewProposal s={s} />
      {list.map((p) => {
        const dish = p.entity === 'dish' ? s.dishes.find((d) => d.id === p.entityId) : undefined;
        const closing = p.entity === 'closing' ? s.closings.find((c) => c.id === p.entityId) : undefined;
        const current = dish ? dish.version : closing ? closingVersion(s, closing) : 0;
        const stale = p.status === 'pendiente' && current !== p.baseVersion;
        const own = profile?.id === p.createdBy.id;
        return (
          <Card action={<Badge tone={statusTone[p.status]}>{statusLabel[p.status]}</Badge>} key={p.id} title={dish ? dish.name : `Cierre del ${dateLabel(closing!.businessDate)}`}>
            <dl className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
              <div>
                <dt className="inline text-ink/70">Propuesta: </dt>
                <dd className="inline">{p.id}</dd>
              </div>
              <div>
                <dt className="inline text-ink/70">Creó: </dt>
                <dd className="inline">
                  {p.createdBy.name} ({roleLabel[p.createdBy.role]}) · {when(p.createdAt)}
                </dd>
              </div>
              <div>
                <dt className="inline text-ink/70">Versión de partida: </dt>
                <dd className="inline">
                  {p.baseVersion} (actual {current})
                </dd>
              </div>
              <div>
                <dt className="inline text-ink/70">Motivo: </dt>
                <dd className="inline">{p.reason}</dd>
              </div>
            </dl>
            <div className="mt-3 rounded-xl bg-cream/70 px-3 py-2 text-sm">
              <p className="font-semibold">Cambios</p>
              {p.changes.price !== undefined && dish && (
                <p>
                  Precio: {money(dish.price)} → {money(p.changes.price)} (costo actual {pct(dishCost(s, { ...dish, price: p.changes.price }).pct)})
                </p>
              )}
              {p.changes.recipe && (
                <ul className="mt-1 list-disc pl-5">
                  {p.changes.recipe.map((l) => {
                    const sup = s.supplies.find((x) => x.id === l.supplyId);
                    return <li key={l.supplyId}>{sup ? `${sup.name}: ${qty(l.qty, sup.unit)}` : l.supplyId}</li>;
                  })}
                  <li className="list-none pt-1 text-ink/75">Costo de la receta propuesta: {money(recipeCost(s, p.changes.recipe))}</li>
                </ul>
              )}
              {p.changes.cashCounted !== undefined && closing && (
                <p>
                  Efectivo contado: {money(closingCounted(s, closing))} → {money(p.changes.cashCounted)} (esperado {money(closing.cashExpected)})
                </p>
              )}
            </div>
            {p.status !== 'pendiente' ? (
              <p className="mt-3 text-sm">
                Decidió {p.decidedBy?.name} · {p.decidedAt && when(p.decidedAt)}
                {p.decisionNote ? ` · “${p.decisionNote}”` : ''}
              </p>
            ) : (
              <div className="mt-3 grid gap-2">
                {stale && (
                  <p className="rounded-xl bg-gold/25 px-3 py-2 text-sm text-[#6A4E17]">
                    El registro cambió desde que se creó la propuesta: aprobarla da conflicto. Rechazala y creá una nueva.
                  </p>
                )}
                {own ? (
                  <p className="text-sm text-ink/70">La creaste vos: la tiene que decidir otro encargado.</p>
                ) : (
                  <div className="flex flex-wrap items-end gap-2">
                    <Field className="min-w-0 flex-1" label="Nota de la decisión (obligatoria para rechazar)">
                      <input className={input} onChange={(e) => { setNotes({ ...notes, [p.id]: e.target.value }); }} value={notes[p.id] ?? ''} />
                    </Field>
                    <button className={button.primary} onClick={() => decide(p, 'aprobada')} type="button">
                      Aprobar
                    </button>
                    <button className={button.danger} onClick={() => decide(p, 'rechazada')} type="button">
                      Rechazar
                    </button>
                  </div>
                )}
              </div>
            )}
          </Card>
        );
      })}
    </main>
  );
}

function NewProposal({ s }: { s: State }) {
  const { exec, msg } = useOps();
  const id = useRef(`prop-${newOpId().slice(3, 13)}`);
  const dishes = s.dishes.filter((d) => !d.archived);
  const [dishId, setDishId] = useState('');
  const [base, setBase] = useState<number | null>(null);
  const [price, setPrice] = useState('');
  const [lines, setLines] = useState<DraftLine[] | null>(null);
  const [reason, setReason] = useState('');
  const dish = s.dishes.find((d) => d.id === dishId);

  const pick = (v: string) => {
    setDishId(v);
    const d = s.dishes.find((x) => x.id === v);
    setBase(d?.version ?? null);
    setPrice('');
    setLines(null);
  };

  return (
    <Card title="Nueva propuesta de plato">
      <form
        className="grid gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          const changes: Record<string, unknown> = {};
          if (price.trim()) changes.price = parseNum(price);
          if (lines) changes.recipe = lines.filter((l) => l.supplyId).map((l) => ({ supplyId: l.supplyId, qty: parseNum(l.qty) }));
          const r = exec('nueva', 'propuesta.crear', 'dish', dishId, base, { proposalId: id.current, entity: 'dish', entityId: dishId, changes, reason }, 'Propuesta creada: queda pendiente de otro encargado.');
          if (r.ok) {
            id.current = `prop-${newOpId().slice(3, 13)}`;
            pick('');
            setReason('');
          }
        }}
      >
        <Msg msg={msg} />
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Plato">
            <select className={input} onChange={(e) => { pick(e.target.value); }} required value={dishId}>
              <option value="">Elegí un plato</option>
              {dishes.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} ({money(d.price)})
                </option>
              ))}
            </select>
          </Field>
          <Field hint="Dejalo vacío si no cambia" label="Precio nuevo ($)">
            <input className={input} disabled={!dish} inputMode="decimal" onChange={(e) => { setPrice(e.target.value); }} value={price} />
          </Field>
          <Field label="Motivo">
            <input className={input} onChange={(e) => { setReason(e.target.value); }} required value={reason} />
          </Field>
        </div>
        {dish && dish.version !== base && (
          <p className="rounded-xl bg-gold/25 px-3 py-2 text-sm text-[#6A4E17]">
            {dish.name} cambió mientras armabas la propuesta (revisión {base} → {dish.version}). Al guardar vas a ver el conflicto.
          </p>
        )}
        {dish &&
          (lines ? (
            <RecipeEditor lines={lines} onChange={setLines} s={s} />
          ) : (
            <button
              className={`${button.secondary} justify-self-start`}
              onClick={() => { setLines(dish.recipe.map((l) => ({ key: uid(), supplyId: l.supplyId, qty: String(l.qty).replace('.', ',') }))); }}
              type="button"
            >
              Proponer también cambio de receta
            </button>
          ))}
        <button className={`${button.primary} justify-self-start`} disabled={!dish} type="submit">
          Crear propuesta
        </button>
      </form>
    </Card>
  );
}
