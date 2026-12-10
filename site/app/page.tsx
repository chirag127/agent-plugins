import Link from 'next/link';
import { Card, Cards, LinkButton } from '@/components/mdx';
import { ProjectIndex } from '@/components/project-index';
import { SITE } from '@/lib/site';

function plural(count: number, one: string, many = `${one}s`): string {
  return `${count} ${count === 1 ? one : many}`;
}

export default function HomePage() {
  const { site, projects, groups } = SITE;
  const pageCount = projects.reduce((sum, project) => sum + project.pages.length, 0);
  const releases = projects.reduce((sum, project) => sum + project.history.length, 0);
  return (
    <div className="fade-in mx-auto flex w-full max-w-5xl flex-col gap-10" data-pagefind-body>
      <section className="flex flex-col gap-4 py-6">
        <h1 className="font-bold text-4xl tracking-tight">{site.title}</h1>
        <p className="max-w-2xl text-lg text-muted-foreground">{site.description}</p>
        <div className="flex flex-wrap gap-2">
          <LinkButton href="/projects/">Browse all projects</LinkButton>
          <LinkButton href="/changelog/" variant="secondary">
            What changed
          </LinkButton>
          {site.repoUrl ? (
            <LinkButton href={site.repoUrl} variant="minimal">
              Source code
            </LinkButton>
          ) : null}
        </div>
      </section>

      <section aria-labelledby="glance" className="flex flex-col gap-3">
        <h2 id="glance" className="font-semibold text-2xl tracking-tight">
          At a glance
        </h2>
        <p className="text-muted-foreground">
          {plural(projects.length, 'project')} with {plural(pageCount, 'page')} of guides, install steps and policies.
        </p>
        <Cards>
          {groups.map((group) => (
            <Card key={group.type} title={group.label}>
              <p>{plural(group.slugs.length, 'project')}.</p>
            </Card>
          ))}
        </Cards>
      </section>

      <section aria-labelledby="browse" className="flex flex-col gap-3">
        <h2 id="browse" className="font-semibold text-2xl tracking-tight">
          Browse
        </h2>
        <Cards>
          <Card title="All projects" href="/projects/">
            <p>A table of all {plural(projects.length, 'project')}, grouped by type.</p>
          </Card>
          <Card title="Compare projects" href="/compare/">
            <p>Version, license, install link and policies side by side.</p>
          </Card>
          <Card title="Changelog" href="/changelog/">
            <p>{plural(releases, 'release')} across every project, newest first.</p>
          </Card>
        </Cards>
      </section>

      <ProjectIndex
        projects={projects.map(({ slug, name, type, typeLabel, summary, version, updated }) => ({
          slug,
          name,
          type,
          typeLabel,
          summary,
          version,
          updated,
        }))}
      />

      <p className="text-muted-foreground text-sm">
        Press Ctrl+K to search every page, or open <Link href="/projects/">the project list</Link>.
      </p>
    </div>
  );
}
