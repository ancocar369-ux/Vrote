'use client';

import { useRouter } from 'next/navigation';

import { Leaf } from '@/components/vrote/leaf';
import { navFor, PROFILES, roleLabel, useApp } from '@/components/vrote/store';

const roleText = {
  salon: 'Carga órdenes, agrega o anula ítems y cobra.',
  cocina: 'Ve la cola, cambia estados y registra mermas.',
  encargado:
    'Todo lo anterior, más carta y recetas, insumos, compras, almacén, cierre y métricas. Solo el encargado ve costos y márgenes.',
} as const;

const roleColor = { salon: 'bg-brand', cocina: 'bg-accent', encargado: 'bg-gold' } as const;

const ring = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-cream';

export default function Inicio() {
  const { ready, profile, setProfile } = useApp();
  const router = useRouter();
  type P = (typeof PROFILES)[number];
  const go = (a: P) => {
    setProfile(a);
    router.push(navFor(a.role)[0]?.href ?? '/');
  };
  const roles = ['salon', 'cocina', 'encargado'] as const;

  return (
    <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-14">
      <header className="flex items-center gap-3">
        <span className="grid size-12 place-items-center rounded-2xl bg-brand text-sage shadow-sm">
          <Leaf className="size-7 text-cream" />
        </span>
        <div>
          <h1 className="font-display text-3xl font-semibold leading-tight text-brand sm:text-5xl">Vrote</h1>
          <p className="text-sm text-ink/70 sm:text-base">Comandas del café almacén</p>
        </div>
      </header>

      <p className="mt-8 font-display text-2xl text-ink sm:text-3xl">¿Quién sos hoy? Elegí tu perfil.</p>

      {!ready ? (
        <div aria-busy className="mt-6 grid gap-4 md:grid-cols-3" aria-label="Cargando perfiles">
          {roles.map((r) => (
            <div className="h-48 animate-pulse rounded-[1.25rem] bg-paper ring-1 ring-line" key={r} />
          ))}
        </div>
      ) : (
        <>
          {profile && (
            <button
              className={`mt-6 flex min-h-14 w-full items-center justify-between gap-3 rounded-2xl bg-brand px-5 py-3 text-left text-lg font-semibold text-cream shadow-sm transition-colors hover:bg-[#24402a] sm:w-auto sm:min-w-96 ${ring}`}
              onClick={() => go(profile)}
              type="button"
            >
              <span>
                Seguir como {profile.name}
                <span className="block text-sm font-normal text-cream/80">{roleLabel[profile.role]}</span>
              </span>
              <span aria-hidden>→</span>
            </button>
          )}

          <div className="mt-6 grid gap-5 md:grid-cols-3">
            {roles.map((role) => {
              const people = PROFILES.filter((p) => p.role === role);
              return (
                <section
                  className="ticket-edge mt-1.5 flex flex-col rounded-b-[1.25rem] rounded-t-md bg-paper p-5 shadow-[0_8px_20px_-12px_rgb(30_30_28/0.3)] ring-1 ring-line"
                  key={role}
                >
                  <div className="flex items-center gap-2">
                    <span aria-hidden className={`size-2.5 rounded-full ${roleColor[role]}`} />
                    <h2 className="font-display text-2xl font-semibold text-ink">{roleLabel[role]}</h2>
                  </div>
                  <p className="mt-2 text-sm leading-relaxed text-ink/75">{roleText[role]}</p>
                  <div className="mt-auto grid gap-2 border-t-2 border-dashed border-line pt-4">
                    {people.map((p) => (
                      <button
                        className={`flex min-h-14 items-center justify-between gap-2 rounded-xl border-2 border-brand/20 bg-cream px-4 text-left text-lg font-semibold text-brand transition-colors hover:border-brand hover:bg-brand hover:text-cream ${ring}`}
                        key={p.id}
                        onClick={() => go(p)}
                        type="button"
                      >
                        <span>{p.name}</span>
                        <span aria-hidden className="text-base opacity-70">→</span>
                      </button>
                    ))}
                  </div>
                </section>
              );
            })}
          </div>
        </>
      )}

      <aside className="mt-10 grid gap-3 rounded-2xl border-l-4 border-accent bg-accent/[0.06] p-5 text-sm leading-relaxed text-ink sm:text-base">
        <p>
          <strong className="font-semibold text-accent">Acceso local sin verificación de identidad:</strong> el perfil
          elegido solo identifica quién hace cada operación en este navegador. No hay contraseñas ni permisos reales entre
          dispositivos.
        </p>
        <p>Los datos son sintéticos y se guardan solo en este navegador.</p>
      </aside>
    </main>
  );
}
