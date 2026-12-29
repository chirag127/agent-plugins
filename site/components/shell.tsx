'use client';

import type { NavItem, SidebarProps } from '@chirag127/oriz-core';
import { OrizBreadcrumbs, OrizPageFrame } from '@chirag127/oriz-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';

interface ShellProps {
  readonly nav: SidebarProps;
  readonly titles: Record<string, string>;
  readonly siteName: string;
  readonly repoUrl?: string;
  readonly children: ReactNode;
}

function crumbsFor(pathname: string, titles: Record<string, string>): NavItem[] {
  if (pathname === '/') return [];
  const parts = pathname.split('/').filter(Boolean);
  const crumbs: NavItem[] = [{ label: 'Home', href: '/' }];
  parts.forEach((_part, index) => {
    const href = `/${parts.slice(0, index + 1).join('/')}/`;
    const title = titles[href];
    if (!title) return;
    crumbs.push({ label: title, href });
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
    <OrizPageFrame
      header={{
        name: siteName,
        homeHref: '/',
        brandIcon: BRAND_ICON,
        search: { bundlePath: '/pagefind/', placeholder: 'Search the docs...' },
      }}
      sidebar={nav}
      currentPath={pathname}
      beforeContent={<OrizBreadcrumbs items={crumbsFor(pathname, titles)} linkComponent={Link} />}
      linkComponent={Link}
      footer={{
        name: siteName,
        blurb: 'Plugins for Claude Code and other coding agents. Free and open source (MIT).',
        columns: [
          {
            title: 'Site',
            items: [
              { label: 'All projects', href: '/projects/' },
              { label: 'Compare projects', href: '/compare/' },
              { label: 'Changelog', href: '/changelog/' },
            ],
          },
          {
            title: 'More',
            items: [
              ...(repoUrl ? [{ label: 'Source code', href: repoUrl }] : []),
              { label: 'llms.txt', href: '/llms.txt' },
              { label: 'Oriz home', href: 'https://oriz.in/' },
            ],
          },
        ],
        bottom: `© ${year} Chirag Singhal. Built with Next.js and Fumadocs.`,
      }}
    >
      {children}
    </OrizPageFrame>
  );
}
