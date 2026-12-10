import type { Metadata } from 'next';
import Link from 'next/link';
import { DataTable } from '@/components/data-table';
import { SITE } from '@/lib/site';

export const metadata: Metadata = {
  title: 'Changelog',
  description: 'Releases across every project, newest first.',
  alternates: { canonical: '/changelog/' },
};

export default function ChangelogPage() {
  const entries = SITE.projects
    .flatMap((project) => project.history.map((entry) => ({ project, entry })))
    .sort((a, b) => (b.entry.date ?? '').localeCompare(a.entry.date ?? ''));
  return (
    <div className="fade-in mx-auto flex w-full max-w-5xl flex-col gap-6" data-pagefind-body>
      <h1 className="font-bold text-3xl tracking-tight">Changelog</h1>
      {entries.length === 0 ? (
        <p>No project has published a release, tag or changelog entry yet.</p>
      ) : (
        <>
          <p className="text-muted-foreground">Releases and changelog entries from every project, newest first.</p>
          <DataTable
            headers={['Date', 'Project', 'Version']}
            rows={entries.map(({ project, entry }) => [
              entry.date ?? '',
              <Link key="p" href={`/${project.slug}/`} className="underline underline-offset-2">
                {project.name}
              </Link>,
              <Link key="v" href={entry.url} className="underline underline-offset-2">
                {entry.name}
              </Link>,
            ])}
          />
        </>
      )}
    </div>
  );
}
