import type { Metadata } from 'next';
import { Fraunces, Work_Sans } from 'next/font/google';
import type { ReactNode } from 'react';

import { DevBanner } from '@/components/dev-banner';
import { AppNav } from '@/components/vrote/app-nav';
import { AppProvider } from '@/components/vrote/store';
import { siteUrl } from '@/lib/seo';
import { site } from '@/lib/site';

import './globals.css';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  return {
    metadataBase: new URL(await siteUrl()),
    title: { default: site.name, template: `%s · ${site.name}` },
    description: site.description,
    icons: { icon: site.logo || '/site-icon.svg' },
  };
}

const heading = Fraunces({ subsets: ['latin'], variable: '--font-heading', axes: ['SOFT', 'WONK', 'opsz'] });
const body = Work_Sans({ subsets: ['latin'], variable: '--font-body' });

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html className={`${heading.variable} ${body.variable}`} lang="es">
      <body className="paper flex min-h-dvh flex-col bg-cream font-sans text-ink antialiased">
        <AppProvider>
          <AppNav />
          <div className="flex-1">{children}</div>
        </AppProvider>
        <DevBanner />
      </body>
    </html>
  );
}
