'use client';

import { useState } from 'react';

import { Badge, button, Card } from '@/components/ui';
import { Gate } from '@/components/vrote/kit';
import { roleLabel } from '@/components/vrote/store';
import type { State } from '@/domain/types';

export default function RegistroPage() {
  return (
    <Gate roles={['encargado']} title="Registro">
      {(s) => <Registro s={s} />}
    </Gate>
  );
}

const PAGE = 25;
const when = (iso: string) => new Date(iso).toLocaleString('es-UY', { timeZone: 'America/Montevideo', dateStyle: 'short', timeStyle: 'medium' });

function Registro({ s }: { s: State }) {
  const [tab, setTab] = useState<'comandos' | 'eventos'>('comandos');
  const [shown, setShown] = useState(PAGE);
  const commands = [...s.commands].reverse();
  const events = [...s.events].reverse();
  const total = tab === 'comandos' ? commands.length : events.length;

  return (
    <main className="mx-auto grid max-w-6xl gap-5 px-4 py-5 sm:px-6">
      <div>
        <h1 className="font-display text-3xl font-semibold text-brand">Registro</h1>
        <p className="text-ink/75">
          Revisión actual: <strong>{s.revision}</strong>. Cada operación es un comando; los aplicados dejan eventos. Nada se borra.
        </p>
      </div>
      <div className="flex gap-2" role="tablist">
        {(['comandos', 'eventos'] as const).map((t) => (
          <button
            aria-selected={tab === t}
            className={tab === t ? button.primary : button.secondary}
            key={t}
            onClick={() => {
              setTab(t);
              setShown(PAGE);
            }}
            role="tab"
            type="button"
          >
            {t === 'comandos' ? `Comandos (${s.commands.length})` : `Eventos (${s.events.length})`}
          </button>
        ))}
      </div>
      <Card>
        <ul className="divide-y divide-dashed divide-line text-sm">
          {tab === 'comandos'
            ? commands.slice(0, shown).map((c) => (
                <li className="grid gap-1 py-2.5" key={c.id}>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={c.status === 'aplicado' ? 'green' : 'red'}>{c.status === 'aplicado' ? `Aplicado · rev. ${c.revision}` : 'Rechazado'}</Badge>
                    <strong>{c.type}</strong>
                    <span className="text-ink/70">
                      {c.entity}
                      {c.entityId ? ` ${c.entityId}` : ''}
                    </span>
                  </div>
                  <p className="text-ink/75">
                    {c.id} · {c.actor.name} ({roleLabel[c.actor.role]}) · {when(c.at)} · revisión esperada {c.expectedRevision ?? 'ninguna (alta)'}
                  </p>
                  {c.error && <p className="text-accent">{c.error}</p>}
                  <details>
                    <summary className="cursor-pointer text-ink/60">Datos</summary>
                    <pre className="mt-1 overflow-x-auto rounded-lg bg-cream/70 p-2 text-xs">{JSON.stringify(c.data, null, 2)}</pre>
                  </details>
                </li>
              ))
            : events.slice(0, shown).map((e) => (
                <li className="grid gap-1 py-2.5" key={e.id}>
                  <div className="flex flex-wrap items-center gap-2">
                    <strong>{e.type}</strong>
                    <span className="text-ink/70">
                      {e.entity} {e.entityId}
                    </span>
                    {(e.from || e.to) && (
                      <Badge tone="blue">
                        {e.from ?? '—'} → {e.to ?? '—'}
                      </Badge>
                    )}
                  </div>
                  <p>{e.effect}</p>
                  <p className="text-ink/70">
                    Comando {e.commandId} · {when(e.at)}
                    {e.reason ? ` · Motivo: ${e.reason}` : ''}
                  </p>
                </li>
              ))}
        </ul>
        {total === 0 && <p className="text-ink/70">Todavía no hay {tab}.</p>}
        {shown < total && (
          <button className={`${button.secondary} mt-3`} onClick={() => { setShown(shown + PAGE); }} type="button">
            Ver más ({total - shown} restantes)
          </button>
        )}
      </Card>
    </main>
  );
}
