import type { Metadata } from 'next';
import Link from 'next/link';
import { DataTable } from '@/components/data-table';
import { projectBySlug, SITE } from '@/lib/site';

export const metadata: Metadata = {
  title: 'All projects',
  description: `Every project on ${SITE.site.title}.`,
  alternates: { canonical: '/projects/' },
};

export default function ProjectsPage() {
  return (
    <div className="fade-in mx-auto flex w-full max-w-5xl flex-col gap-6" data-pagefind-body>
      <h1 className="font-bold text-3xl tracking-tight">All projects</h1>
      <p className="text-muted-foreground">
        Every project on this site, grouped by type. {SITE.projects.length} projects in all. Press Ctrl+K to search
        every page.
      </p>
      {SITE.groups.map((group) => (
        <section key={group.type} aria-labelledby={`group-${group.type}`} className="flex flex-col gap-3">
          <h2 id={`group-${group.type}`} className="font-semibold text-2xl tracking-tight">
            {group.label}
          </h2>
          <DataTable
            headers={['Project', 'What it does', 'Latest version', 'Last change']}
            rows={group.slugs.flatMap((slug) => {
              const project = projectBySlug(slug);
              if (!project) return [];
              return [
                [
                  <Link key="n" href={`/${project.slug}/`} className="font-medium underline underline-offset-2">
                    {project.name}
                  </Link>,
                  project.summary,
                  project.history[0]?.name ?? '',
                  project.updated ?? project.history[0]?.date ?? '',
                ],
              ];
            })}
          />
        </section>
      ))}
    </div>
  );
}
