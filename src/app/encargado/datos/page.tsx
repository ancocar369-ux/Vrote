'use client';

import Link from 'next/link';
import { useState } from 'react';

import { AppPage, button, Card } from '@/components/ui';
import { downloadText } from '@/components/vrote/kit';
import { useApp } from '@/components/vrote/store';
import { buildSeed, buildSeedV1 } from '@/domain/seed';
import { isForcedSaveFailure, parseSnapshot, setForcedSaveFailure, STORAGE_KEY } from '@/domain/storage';
import type { State } from '@/domain/types';

export default function DatosPage() {
  const { ready, state, loadErrors, profile, replaceAll } = useApp();
  const [pending, setPending] = useState<{ label: string; state: State } | null>(null);
  const [errors, setErrors] = useState<string[] | null>(null);
  const [note, setNote] = useState('');
  const [failing, setFailing] = useState(isForcedSaveFailure());

  if (!ready) return <AppPage title="Datos">Cargando…</AppPage>;
  if (profile?.role !== 'encargado') {
    return (
      <AppPage title="Datos">
        <Card>
          <p>Esta pantalla es para Encargado.</p>
          <Link className={`${button.primary} mt-4`} href="/">
            Elegir perfil
          </Link>
        </Card>
      </AppPage>
    );
  }

  const onFile = async (file: File | undefined) => {
    setNote('');
    setPending(null);
    setErrors(null);
    if (!file) return;
    const r = parseSnapshot(await file.text());
    if (!r.ok) {
      setErrors(r.errors);
      return;
    }
    setPending({
      label: `${file.name}${r.migratedFrom ? ' (formato v1: se migra a v2 con revisión 1, sin eventos ni comandos)' : ''}: ${r.state.orders.length} órdenes, ${r.state.supplies.length} insumos, revisión ${r.state.revision}`,
      state: r.state,
    });
  };

  const confirm = () => {
    if (!pending) return;
    const r = replaceAll(pending.state);
    setNote(r.ok ? 'Copia restaurada.' : r.message);
    if (r.ok) setPending(null);
  };

  return (
    <AppPage title="Datos" description={`Todo se guarda en este navegador, en la clave «${STORAGE_KEY}». Restaurar solo toca esa clave.`}>
      <div className="grid gap-5">
        {loadErrors && (
          <Card title="La copia guardada no es válida">
            <ul className="list-disc pl-5 text-sm text-accent">
              {loadErrors.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
            <p className="mt-2 text-sm">No se reemplazó nada. Restaurá una copia válida o la semilla.</p>
          </Card>
        )}
        <Card title="Exportar">
          <div className="flex flex-wrap gap-2">
            <button
              className={button.primary}
              disabled={!state}
              onClick={() => state && downloadText(`vrote-copia-rev${state.revision}.json`, JSON.stringify(state, null, 2), 'application/json')}
              type="button"
            >
              Descargar copia actual (v2)
            </button>
            <button className={button.secondary} onClick={() => { downloadText('vrote-copia-v1-prueba.json', JSON.stringify(buildSeedV1(), null, 2), 'application/json'); }} type="button">
              Descargar copia v1 de prueba
            </button>
          </div>
          {state && (
            <p className="mt-2 text-sm text-ink/70">
              Versión de formato {state.schemaVersion} · revisión {state.revision} · {state.commands.length} comandos · {state.events.length} eventos
            </p>
          )}
        </Card>

        <Card title="Restaurar">
          <div className="grid gap-3">
            <label className="grid gap-1 text-sm font-medium">
              Archivo de copia (.json)
              <input accept="application/json,.json" className="text-sm" onChange={(e) => onFile(e.target.files?.[0])} type="file" />
            </label>
            <button className={`${button.secondary} justify-self-start`} onClick={() => { setPending({ label: 'Datos de ejemplo iniciales (semilla)', state: buildSeed() }); }} type="button">
              Volver a los datos de ejemplo
            </button>
            {errors && (
              <div className="rounded-xl bg-accent/10 px-3 py-2 text-sm text-accent" role="alert">
                <p className="font-semibold">La copia se rechazó. No se cambió nada.</p>
                <ul className="list-disc pl-5">
                  {errors.slice(0, 8).map((e) => (
                    <li key={e}>{e}</li>
                  ))}
                </ul>
              </div>
            )}
            {pending && (
              <div className="rounded-xl bg-gold/25 px-3 py-3 text-sm" role="alert">
                <p>
                  Vas a reemplazar todos los datos de este navegador por: <strong>{pending.label}</strong>. Lo actual se pierde si no lo exportaste.
                </p>
                <div className="mt-2 flex gap-2">
                  <button className={button.danger} onClick={confirm} type="button">
                    Sí, reemplazar
                  </button>
                  <button className={button.secondary} onClick={() => { setPending(null); }} type="button">
                    Cancelar
                  </button>
                </div>
              </div>
            )}
            {note && (
              <p className="text-sm font-medium" role="status">
                {note}
              </p>
            )}
          </div>
        </Card>

        <Card title="Prueba de fallo de guardado">
          <p className="text-sm">Simula que el navegador no puede guardar. Las operaciones se rechazan, la pantalla mantiene lo que cargaste y al reintentar se usa la misma operación.</p>
          <label className="mt-3 flex items-center gap-2 text-sm font-medium">
            <input
              checked={failing}
              className="h-5 w-5 accent-[var(--color-accent)]"
              onChange={(e) => {
                setForcedSaveFailure(e.target.checked);
                setFailing(e.target.checked);
              }}
              type="checkbox"
            />
            Forzar fallo de guardado (solo esta pestaña, hasta recargar)
          </label>
        </Card>
      </div>
    </AppPage>
  );
}
