// Typed access to lib/generated/site.json (written by scripts/prepare.ts) and the sidebar built from it.
import type { NavGroup, SiteNav } from '@chirag127/layout';
import type { GeneratedPage, GeneratedProject, GeneratedSite } from '../scripts/prepare.ts';
import data from './generated/site.json';

export const SITE = data as unknown as GeneratedSite;

export function projectBySlug(slug: string): GeneratedProject | undefined {
  return SITE.projects.find((project) => project.slug === slug);
}

export function pageByHref(
  href: string,
): { project: GeneratedProject; page: GeneratedPage; index: number } | undefined {
  for (const project of SITE.projects) {
    const index = project.pages.findIndex((page) => page.href === href);
    const page = project.pages[index];
    if (page) return { project, page, index };
  }
  return undefined;
}

export function buildNav(): SiteNav {
  const ordered = SITE.groups.flatMap((group) =>
    group.slugs.map((slug) => projectBySlug(slug)).filter((p): p is GeneratedProject => p !== undefined),
  );
  const groups: NavGroup[] = ordered.map((project) => ({
    title: project.name,
    items: project.pages.map((page) => ({ title: page.label, href: page.href })),
  }));
  return {
    label: 'Site',
    items: [
      { title: 'Home', href: '/' },
      { title: 'All projects', href: '/projects/', badge: String(SITE.projects.length) },
      { title: 'Compare projects', href: '/compare/' },
      { title: 'Changelog', href: '/changelog/' },
    ],
    groups,
  };
}

/** Route titles for breadcrumbs, keyed by href. */
export function routeTitles(): Record<string, string> {
  const titles: Record<string, string> = {
    '/projects/': 'All projects',
    '/compare/': 'Compare projects',
    '/changelog/': 'Changelog',
  };
  for (const project of SITE.projects) {
    for (const page of project.pages) titles[page.href] = page.slug === '' ? project.name : page.label;
  }
  return titles;
}
