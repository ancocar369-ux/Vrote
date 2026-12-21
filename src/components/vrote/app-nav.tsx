'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';

import { Leaf } from '@/components/vrote/leaf';
import { navFor, roleLabel, useApp } from '@/components/vrote/store';

const ring = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold focus-visible:ring-offset-2 focus-visible:ring-offset-brand';

export function AppNav() {
  const { ready, profile, setProfile } = useApp();
  const pathname = usePathname();
  const router = useRouter();
  if (!ready || !profile || pathname === '/') return null;
  const links = navFor(profile.role);

  return (
    <header className="sticky top-0 z-30 bg-brand text-cream shadow-md">
      <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 pt-3 sm:px-6">
        <Link className={`flex shrink-0 items-center gap-1.5 rounded-md ${ring}`} href={links[0]?.href ?? '/'}>
          <Leaf className="size-6 text-sage" />
          <span className="font-display text-xl font-semibold">Vrote</span>
        </Link>
        <p className="min-w-0 flex-1 truncate text-sm text-cream/85">
          {profile.name} · {roleLabel[profile.role]}
        </p>
        <button
          className={`shrink-0 rounded-full border border-cream/40 px-3 py-1.5 text-sm font-medium transition-colors hover:bg-cream/10 ${ring}`}
          onClick={() => {
            setProfile(null);
            router.push('/');
          }}
          type="button"
        >
          Cambiar perfil
        </button>
      </div>
      <nav aria-label="Secciones" className="mx-auto max-w-6xl">
        <ul className="no-scrollbar flex gap-1 overflow-x-auto px-4 py-2.5 sm:px-6">
          {links.map((l) => {
            const active = pathname === l.href || pathname.startsWith(`${l.href}/`);
            return (
              <li className="shrink-0" key={l.href}>
                <Link
                  aria-current={active ? 'page' : undefined}
                  className={`block whitespace-nowrap rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors ${ring} ${
                    active ? 'bg-cream text-brand' : 'text-cream/85 hover:bg-cream/10 hover:text-cream'
                  }`}
                  href={l.href}
                >
                  {l.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </header>
  );
}
