'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';

export interface IndexProject {
  slug: string;
  name: string;
  type: string;
  typeLabel: string;
  summary: string;
  version?: string;
  updated?: string;
}

/** Filterable project list for the home page. Everything is in the static HTML; JS only filters it. */
export function ProjectIndex({ projects }: { readonly projects: IndexProject[] }) {
  const [query, setQuery] = useState('');
  const [type, setType] = useState('all');
  const types = useMemo(() => {
    const seen = new Map<string, { label: string; count: number }>();
    for (const project of projects) {
      const entry = seen.get(project.type) ?? { label: project.typeLabel, count: 0 };
      entry.count += 1;
      seen.set(project.type, entry);
    }
    return [...seen.entries()];
  }, [projects]);
  const needle = query.trim().toLowerCase();
  const shown = projects.filter(
    (project) =>
      (type === 'all' || project.type === type) &&
      (needle === '' || `${project.name} ${project.summary}`.toLowerCase().includes(needle)),
  );

  return (
    <section aria-labelledby="projects-heading" className="flex flex-col gap-4">
      <h2 id="projects-heading" className="font-semibold text-2xl tracking-tight">
        Projects
      </h2>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <label className="flex flex-1 flex-col gap-1 text-sm">
          <span className="font-medium">Filter projects</span>
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Name or summary"
            className="h-9 rounded-md border bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </label>
        <fieldset className="flex flex-wrap gap-1">
          <legend className="sr-only">Project type</legend>
          {[['all', { label: 'All', count: projects.length }] as const, ...types].map(([value, info]) => (
            <button
              key={value}
              type="button"
              aria-pressed={type === value}
              onClick={() => setType(value)}
              className={`h-9 rounded-md border px-3 text-sm transition-colors hover:bg-accent ${
                type === value ? 'bg-accent font-medium' : 'text-muted-foreground'
              }`}
            >
              {info.label} ({info.count})
            </button>
          ))}
        </fieldset>
      </div>
      <p className="text-muted-foreground text-sm" aria-live="polite">
        {shown.length === projects.length
          ? `Showing all ${projects.length} projects.`
          : `Showing ${shown.length} of ${projects.length} projects.`}
      </p>
      <ul className="grid gap-3 sm:grid-cols-2">
        {shown.map((project) => (
          <li key={project.slug}>
            <Link
              href={`/${project.slug}/`}
              className="flex h-full flex-col gap-2 rounded-lg border bg-card p-4 transition-colors hover:border-foreground/30 hover:bg-accent/50"
            >
              <span className="flex flex-wrap items-center gap-2">
                <span className="font-semibold">{project.name}</span>
                <span className="rounded border px-1.5 py-0.5 text-muted-foreground text-xs">{project.typeLabel}</span>
                {project.version ? (
                  <span className="rounded bg-muted px-1.5 py-0.5 text-xs">{project.version}</span>
                ) : null}
              </span>
              <span className="text-muted-foreground text-sm">{project.summary}</span>
              {project.updated ? (
                <span className="mt-auto text-muted-foreground text-xs">Last change: {project.updated}</span>
              ) : null}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
