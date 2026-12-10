'use client';

import { type Crumb, type SiteNav, SiteShell } from '@chirag127/layout';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';

interface ShellProps {
  readonly nav: SiteNav;
  readonly titles: Record<string, string>;
  readonly siteName: string;
  readonly repoUrl?: string;
  readonly children: ReactNode;
}

function crumbsFor(pathname: string, titles: Record<string, string>): Crumb[] {
  if (pathname === '/') return [];
  const parts = pathname.split('/').filter(Boolean);
  const crumbs: Crumb[] = [{ title: 'Home', href: '/' }];
  parts.forEach((_part, index) => {
    const href = `/${parts.slice(0, index + 1).join('/')}/`;
    const title = titles[href];
    if (!title) return;
    crumbs.push(index === parts.length - 1 ? { title } : { title, href });
  });
  return crumbs;
}

const BRAND_ICON = (
  <span
    className="grid size-7 place-items-center rounded-md bg-primary font-bold text-[10px] text-primary-foreground"
    aria-hidden="true"
  >
    AK
  </span>
);

/** Client wrapper around the oriz-kit shell: reads the current path and passes next/link. */
export function Shell({ nav, titles, siteName, repoUrl, children }: ShellProps) {
  const pathname = usePathname() ?? '/';
  const year = new Date().getFullYear();
  return (
    <SiteShell
      brand={{ name: siteName, href: '/', icon: BRAND_ICON }}
      nav={nav}
      currentPath={pathname}
      breadcrumbs={crumbsFor(pathname, titles)}
      linkComponent={Link}
      contentWidth="full"
      search={{ placeholder: 'Search the docs...' }}
      footer={{
        brandName: siteName,
        tagline: 'Plugins for Claude Code and other coding agents. Free and open source (MIT).',
        columns: [
          {
            title: 'Site',
            items: [
              { title: 'All projects', href: '/projects/' },
              { title: 'Compare projects', href: '/compare/' },
              { title: 'Changelog', href: '/changelog/' },
            ],
          },
          {
            title: 'More',
            items: [
              ...(repoUrl ? [{ title: 'Source code', href: repoUrl }] : []),
              { title: 'llms.txt', href: '/llms.txt' },
              { title: 'Oriz home', href: 'https://oriz.in/' },
            ],
          },
        ],
        bottom: `© ${year} Chirag Singhal. Built with Next.js and Fumadocs.`,
      }}
    >
      {children}
    </SiteShell>
  );
}
