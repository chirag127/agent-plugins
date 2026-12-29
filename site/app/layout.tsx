import { themeInitScript } from '@chirag127/oriz-browser';
import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { Shell } from '@/components/shell';
import { buildNav, routeTitles, SITE } from '@/lib/site';
import './globals.css';

export const metadata: Metadata = {
  metadataBase: new URL(SITE.site.url ?? 'https://agent-plugins.pages.dev'),
  title: { default: SITE.site.title, template: `%s | ${SITE.site.title}` },
  description: SITE.site.description,
  alternates: { canonical: '/' },
};

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f7f5f0' },
    { media: '(prefers-color-scheme: dark)', color: '#111820' },
  ],
  colorScheme: 'light dark',
};

export default function RootLayout({ children }: { readonly children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* biome-ignore lint/security/noDangerouslySetInnerHtml: tiny theme init script prevents a flash */}
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="min-h-svh antialiased">
        <Shell nav={buildNav()} titles={routeTitles()} siteName={SITE.site.title} repoUrl={SITE.site.repoUrl}>
          {children}
        </Shell>
      </body>
    </html>
  );
}
