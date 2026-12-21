'use client';

// Piezas compartidas de las pantallas: guardia de perfil, mensajes de operación, estados y porcentajes con texto,
// y la barra del reloj del local.
import Link from 'next/link';
import { type ReactNode, useEffect, useState } from 'react';

import { type OpMessage, roleLabel, useApp } from './store';

import { AppPage, Badge, button, Card, input } from '@/components/ui';
import { type OrderStatus, orderStatusLabel } from '@/domain/calc';
import { isHotKitchenOpen, isOpen, nowLabel } from '@/domain/clock';
import { type CostTone, costTone, itemStateLabel, pct, toneLabel } from '@/domain/format';
import type { ItemState, Role, State } from '@/domain/types';


/** Muestra la pantalla solo con el estado cargado y un perfil permitido. */
export function Gate(props: { roles: Role[]; title: string; children: (s: State) => ReactNode }) {
  const { ready, state, loadErrors, profile } = useApp();
  if (!ready || (!state && !loadErrors)) {
    return (
      <AppPage title={props.title}>
        <p className="text-ink/70" role="status">
          Cargando…
        </p>
      </AppPage>
    );
  }
  if (loadErrors) {
    return (
      <AppPage title="No se pudo abrir la copia guardada">
        <Card>
          <p>La copia de este navegador no es válida. No se reemplazó ni se volvió a sembrar nada.</p>
          <ul className="mt-3 list-disc pl-5 text-sm text-accent">
            {loadErrors.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
          <p className="mt-4 text-sm text-ink/70">
            Desde el perfil de encargado, en <strong>Datos</strong>, podés restaurar una copia válida o la semilla (pide
            confirmación).
          </p>
          {profile?.role === 'encargado' && (
            <Link className={`${button.primary} mt-4`} href="/encargado/datos">
              Ir a Datos
            </Link>
          )}
        </Card>
      </AppPage>
    );
  }
  if (!profile || !props.roles.includes(profile.role)) {
    return (
      <AppPage title={props.title}>
        <Card>
          <p>
            {profile
              ? `Esta pantalla es para ${props.roles.map((r) => roleLabel[r]).join(' o ')}. Tu perfil es ${roleLabel[profile.role]}.`
              : 'Elegí un perfil para entrar.'}
          </p>
          <Link className={`${button.primary} mt-4`} href="/">
            Elegir perfil
          </Link>
        </Card>
      </AppPage>
    );
  }
  return <>{props.children(state!)}</>;
}

export function Msg({ msg }: { msg: OpMessage }) {
  return (
    <div aria-live="polite" role="status">
      {msg && (
        <p
          className={`rounded-xl px-3 py-2 text-sm font-medium ${msg.ok ? 'bg-brand/10 text-brand' : 'bg-accent/10 text-accent'}`}
        >
          {msg.ok ? '✓ ' : '✕ '}
          {msg.text}
        </p>
      )}
    </div>
  );
}

const orderTone: Record<OrderStatus, 'green' | 'amber' | 'red' | 'blue' | 'gray'> = {
  abierta: 'gray',
  en_cocina: 'amber',
  lista: 'blue',
  entregada: 'green',
  cobrada: 'green',
  anulada: 'red',
};
export const OrderBadge = ({ status }: { status: OrderStatus }) => (
  <Badge tone={orderTone[status]}>{orderStatusLabel[status]}</Badge>
);

const itemTone: Record<ItemState, 'green' | 'amber' | 'red' | 'blue' | 'gray'> = {
  pedido: 'gray',
  preparacion: 'amber',
  listo: 'blue',
  entregado: 'green',
  anulado: 'red',
};
export const ItemBadge = ({ state }: { state: ItemState }) => <Badge tone={itemTone[state]}>{itemStateLabel[state]}</Badge>;

const costToneBadge: Record<CostTone, 'green' | 'amber' | 'red'> = { verde: 'green', amarillo: 'amber', rojo: 'red' };
/** Porcentaje de costo con color y texto (verde hasta 32 %, amarillo hasta 38 %, rojo arriba). */
export function CostBadge({ value }: { value: number | null }) {
  const t = costTone(value);
  if (!t) return <Badge>Sin datos</Badge>;
  return (
    <Badge tone={costToneBadge[t]}>
      {pct(value)} · {toneLabel[t]}
    </Badge>
  );
}

/** Hora del local y estado de la cocina caliente, con el reloj de prueba. */
export function ClockBar() {
  const { now, clockOffset, setClockOffset } = useApp();
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState('');
  const [, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => { tick((n) => n + 1); }, 30000);
    return () => { clearInterval(t); };
  }, []);
  const at = now();
  const open = isOpen(at);
  const hot = isHotKitchenOpen(at);
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-paper px-3 py-2 text-sm ring-1 ring-line">
      <span className="font-medium capitalize">{nowLabel(at)}</span>
      {clockOffset !== 0 && <Badge tone="blue">Hora de prueba</Badge>}
      {!open ? (
        <Badge tone="red">Local cerrado</Badge>
      ) : hot ? (
        <Badge tone="green">Cocina caliente abierta hasta 15:30</Badge>
      ) : (
        <Badge tone="amber">Cocina caliente cerrada: ofrecé la carta corta</Badge>
      )}
      <button className="ml-auto text-sm font-semibold text-brand underline" onClick={() => { setEditing((v) => !v); }} type="button">
        {editing ? 'Cerrar' : 'Cambiar hora de prueba'}
      </button>
      {editing && (
        <form
          className="flex w-full flex-wrap items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!value) return;
            const target = new Date(`${value}:00-03:00`).getTime();
            setClockOffset(target - Date.now());
            setEditing(false);
          }}
        >
          <label className="min-w-0 flex-1 text-xs">
            Fecha y hora en Montevideo
            <input className={input} onChange={(e) => { setValue(e.target.value); }} required type="datetime-local" value={value} />
          </label>
          <button className={button.primary} type="submit">
            Usar esta hora
          </button>
          {clockOffset !== 0 && (
            <button className={button.secondary} onClick={() => { setClockOffset(0); setEditing(false); }} type="button">
              Volver a la hora real
            </button>
          )}
          <p className="w-full text-xs text-ink/70">Solo para probar franjas: el reloj sigue corriendo desde la hora elegida.</p>
        </form>
      )}
    </div>
  );
}

export function Field(props: { label: string; children: ReactNode; hint?: string; className?: string }) {
  return (
    <label className={`block text-sm font-medium ${props.className ?? ''}`}>
      {props.label}
      {props.children}
      {props.hint && <span className="mt-1 block text-xs font-normal text-ink/65">{props.hint}</span>}
    </label>
  );
}

/** Número desde un input de texto con coma o punto decimal. */
export const parseNum = (v: string) => {
  const n = Number(v.replace(/\./g, (m, i, s: string) => (s.includes(',') ? '' : m)).replace(',', '.'));
  return v.trim() === '' ? NaN : n;
};

export function downloadText(name: string, text: string, type = 'text/plain') {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => { URL.revokeObjectURL(url); }, 1000);
}
