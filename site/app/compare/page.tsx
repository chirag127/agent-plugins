import type { Metadata } from 'next';
import Link from 'next/link';
import { DataTable } from '@/components/data-table';
import { SITE } from '@/lib/site';

export const metadata: Metadata = {
  title: 'Compare projects',
  description: 'All projects side by side.',
  alternates: { canonical: '/compare/' },
};

const INSTALL_SLUGS = ['install', 'download', 'launch', 'subscribe'];

export default function ComparePage() {
  const rows = SITE.projects.map((project) => {
    const slugs = new Set(project.pages.map((page) => page.slug));
    const pageLink = (slug: string, label: string) =>
      slugs.has(slug) ? (
        <Link href={`/${project.slug}/${slug}/`} className="underline underline-offset-2">
          {label}
        </Link>
      ) : (
        ''
      );
    const install = INSTALL_SLUGS.find((slug) => slugs.has(slug));
    return [
      <Link key="n" href={`/${project.slug}/`} className="font-medium underline underline-offset-2">
        {project.name}
      </Link>,
      project.typeLabel,
      project.history[0]?.name ?? '',
      project.license ?? '',
      project.updated ?? '',
      install ? pageLink(install, 'Install') : '',
      pageLink('privacy', 'Privacy'),
      pageLink('changelog', 'Changes'),
      String(project.pages.length),
    ];
  });
  return (
    <div className="fade-in mx-auto flex w-full max-w-6xl flex-col gap-6" data-pagefind-body>
      <h1 className="font-bold text-3xl tracking-tight">Compare projects</h1>
      <p className="text-muted-foreground">
        All projects side by side. An empty cell means the project has no data for it yet.
      </p>
      <DataTable
        headers={[
          'Project',
          'Type',
          'Latest version',
          'License',
          'Last change',
          'Install',
          'Privacy',
          'Changelog',
          'Pages',
        ]}
        rows={rows}
      />
    </div>
  );
}
