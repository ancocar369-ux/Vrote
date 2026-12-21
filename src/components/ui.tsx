import type { ReactNode } from 'react';

// Piezas de Vrote: comandas de papel (tarjetas crema con borde dentado) y la libreta de costos (cifras tabulares).

const focus = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-cream';

export const button = {
  primary: `inline-flex items-center justify-center gap-2 rounded-full bg-brand px-5 py-2.5 text-sm font-semibold text-cream shadow-sm transition-colors hover:bg-[#24402a] disabled:opacity-50 ${focus}`,
  secondary: `inline-flex items-center justify-center gap-2 rounded-full border-2 border-brand/25 bg-paper px-5 py-2 text-sm font-semibold text-brand transition-colors hover:border-brand/50 hover:bg-cream disabled:opacity-50 ${focus}`,
  danger: `inline-flex items-center justify-center gap-2 rounded-full bg-accent px-5 py-2.5 text-sm font-semibold text-cream shadow-sm transition-colors hover:bg-[#74253d] disabled:opacity-50 ${focus}`,
  big: `inline-flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-brand px-6 py-3 text-lg font-semibold text-cream shadow-sm transition-colors hover:bg-[#24402a] disabled:opacity-50 ${focus}`,
};
export const input =
  'mt-1.5 w-full rounded-xl border-2 border-line bg-paper px-3 py-2.5 text-ink outline-none transition-colors placeholder:text-ink/40 focus:border-brand focus:ring-2 focus:ring-brand/20';

export function AppPage(props: { title: ReactNode; description?: ReactNode; action?: ReactNode; children: ReactNode }) {
  return (
    <div className="min-h-[70dvh]">
      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-10">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b-2 border-dashed border-line pb-5">
          <div className="min-w-0">
            <h1 className="font-display text-3xl font-semibold tracking-tight text-brand sm:text-4xl">{props.title}</h1>
            {props.description && <p className="mt-1.5 text-ink/70">{props.description}</p>}
          </div>
          {props.action}
        </div>
        <div className="mt-6 grid gap-6">{props.children}</div>
      </main>
    </div>
  );
}

/** Una comanda de papel: crema claro, redondeada, borde dentado arriba. */
export function Card(props: { title?: ReactNode; action?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <section
      className={`ticket-edge mt-1.5 min-w-0 rounded-b-ticket rounded-t-md bg-paper shadow-[0_1px_0_#E4D9C3,0_8px_20px_-12px_rgb(30_30_28/0.25)] ring-1 ring-line ${props.className ?? ''}`}
    >
      {props.title && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-dashed border-line px-4 py-3 sm:px-6">
          <h2 className="font-display text-lg font-semibold text-ink">{props.title}</h2>
          {props.action}
        </div>
      )}
      <div className="p-4 sm:p-6">{props.children}</div>
    </section>
  );
}

/** Una cifra de la libreta: etiqueta chica, número grande tabular. */
export function Stat(props: { label: ReactNode; value: ReactNode; hint?: ReactNode }) {
  return (
    <div className="rounded-ticket border-l-4 border-gold bg-paper p-5 ring-1 ring-line">
      <p className="text-sm font-medium text-ink/70">{props.label}</p>
      <p className="mt-2 font-display text-3xl font-semibold tabular-nums text-brand">{props.value}</p>
      {props.hint && <p className="mt-1 text-sm text-ink/70">{props.hint}</p>}
    </div>
  );
}

const tones = {
  green: 'bg-brand/10 text-brand ring-brand/30',
  amber: 'bg-gold/25 text-[#6A4E17] ring-gold/60',
  red: 'bg-accent/10 text-accent ring-accent/30',
  blue: 'bg-[#E3EAF0] text-[#2C4A63] ring-[#2C4A63]/25',
  gray: 'bg-ink/5 text-ink/75 ring-ink/15',
};
/** Estado con texto (nunca solo color): green = listo/cobrado, amber = pendiente, red = anulado/alerta, blue = en curso, gray = borrador. */
export function Badge(props: { tone?: keyof typeof tones; children: ReactNode }) {
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${tones[props.tone ?? 'gray']}`}>
      {props.children}
    </span>
  );
}

export function EmptyState(props: { title: ReactNode; text?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-4 py-12 text-center">
      <div className="rounded-full bg-sage/15 p-3 text-brand">
        <svg aria-hidden className="size-6" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24">
          <path d="M5 19c0-8 6-14 14-14 0 8-6 14-14 14Zm0 0 8-8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </div>
      <p className="mt-4 font-display text-lg font-semibold">{props.title}</p>
      {props.text && <p className="mt-1 max-w-sm text-sm text-ink/70">{props.text}</p>}
      {props.action && <div className="mt-5">{props.action}</div>}
    </div>
  );
}
