// Build-time content generation for the agent-plugins site.
// Reads site/site.config.json and the plugin submodules, then writes:
//   content/docs/<project>/<page>.mdx   Fumadocs MDX pages (one per old Starlight URL)
//   lib/generated/site.json             project index, sidebar, dates, edit links, history
//   public/robots.txt, sitemap*.xml, llms*.txt
// Everything it writes is generated and gitignored. Run: node scripts/prepare.ts
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { stringify } from 'yaml';
import { lastCommitDate, samePath } from './lib/git.ts';
import { buildProject, type Ctx, editUrlFor, pageUrl, resolveInRepo } from './lib/pages.ts';
import { PROJECT_TYPES, type SiteConfig, TYPE_GROUP_LABELS, TYPE_LABELS } from './lib/types.ts';

export const SITE_DIR = resolve(import.meta.dirname, '..');
export const REPO_ROOT = resolve(SITE_DIR, '..');
const CONFIG_FILE = join(SITE_DIR, 'site.config.json');
const CONTENT_DIR = join(SITE_DIR, 'content', 'docs');
const GENERATED_DIR = join(SITE_DIR, 'lib', 'generated');
const PUBLIC_DIR = join(SITE_DIR, 'public');

export interface GeneratedPage {
  slug: string;
  title: string;
  label: string;
  href: string;
  description?: string;
  editUrl?: string;
  lastUpdated?: string;
}

export interface GeneratedProject {
  slug: string;
  name: string;
  type: string;
  typeLabel: string;
  summary: string;
  license?: string;
  version?: string;
  updated?: string;
  repoUrl: string;
  pages: GeneratedPage[];
  history: { name: string; date?: string; url: string }[];
}

export interface GeneratedSite {
  site: SiteConfig['site'];
  siteEditUrl?: string;
  siteUpdated?: string;
  projects: GeneratedProject[];
  groups: { type: string; label: string; slugs: string[] }[];
  /** Raw MDX of every page, keyed by href, for llms-full.txt. Not shipped to the browser. */
  routes: string[];
}

export function loadConfig(file = CONFIG_FILE): SiteConfig {
  const config = JSON.parse(readFileSync(file, 'utf8')) as SiteConfig;
  if (!config.site?.title || !Array.isArray(config.projects) || config.projects.length === 0) {
    throw new Error(`${file}: site.title and at least one project are required`);
  }
  const seen = new Set<string>();
  for (const project of config.projects) {
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(project.slug)) throw new Error(`Invalid project slug: ${project.slug}`);
    if (seen.has(project.slug)) throw new Error(`Project slug used twice: ${project.slug}`);
    seen.add(project.slug);
    if (project.type === 'omp-extension') {
      if (!project.native?.packageId || !project.native.entrypoint || !project.native.sourcePath) {
        throw new Error(`${project.slug}: native package metadata is required`);
      }
      if (project.path) throw new Error(`${project.slug}: native catalog entries must not load local source paths`);
    }
  }
  return config;
}

/** Build every project's pages in memory. Pure apart from reading the repo. */
export function buildSite(config: SiteConfig, repoRoot = REPO_ROOT) {
  const roots = config.projects.map((p) => (p.path ? resolveInRepo(repoRoot, p.path) : repoRoot));
  const dates = new Map<string, string | undefined>();
  const dateOf = (file: string | undefined) => {
    if (!file) return undefined;
    if (!dates.has(file)) dates.set(file, lastCommitDate(file));
    return dates.get(file);
  };
  const siteCtx = (projectRoot: string): Ctx => ({
    site: config.site,
    project: { ...(config.projects[0] as SiteConfig['projects'][number]), repoUrl: config.site.repoUrl ?? '' },
    repoRoot,
    projectRoot,
  });
  const projects = config.projects.map((project, index) => {
    const projectRoot = roots[index] ?? repoRoot;
    const ctx: Ctx = { site: config.site, project, repoRoot, projectRoot };
    const shared = roots.filter((root) => samePath(root, projectRoot)).length > 1;
    const built = buildProject(ctx, shared);
    const seen = new Set<string>();
    for (const page of built.pages) {
      if (page.slug !== '' && !/^[a-z0-9]+(-[a-z0-9]+)*(\/[a-z0-9]+(-[a-z0-9]+)*)*$/.test(page.slug)) {
        throw new Error(`${project.slug}: invalid page slug "${page.slug}"`);
      }
      if (seen.has(page.slug)) throw new Error(`${project.slug}: page slug "${page.slug}" is used twice`);
      seen.add(page.slug);
    }
    return { ctx, project, built, projectRoot };
  });
  const generated: GeneratedProject[] = projects.map(({ ctx, project, built, projectRoot }) => ({
    slug: project.slug,
    name: project.name,
    type: project.type,
    typeLabel: TYPE_LABELS[project.type],
    summary: project.summary,
    license: project.license,
    version: built.version ?? built.history[0]?.name,
    updated: built.ownFolder ? dateOf(projectRoot) : undefined,
    repoUrl: project.repoUrl,
    history: built.history,
    pages: built.pages.map((page) => {
      const source = page.sourceFile ?? CONFIG_FILE;
      return {
        slug: page.slug,
        title: page.title,
        label: page.label ?? page.title,
        href: pageUrl(ctx, page.slug),
        description: page.description,
        editUrl: editUrlFor(page.sourceFile ? ctx : siteCtx(repoRoot), resolve(source)),
        lastUpdated: dateOf(source),
      };
    }),
  }));
  const groups = PROJECT_TYPES.filter((type) => config.projects.some((p) => p.type === type)).map((type) => ({
    type,
    label: TYPE_GROUP_LABELS[type],
    slugs: config.projects.filter((p) => p.type === type).map((p) => p.slug),
  }));
  const routes = [
    '/',
    '/projects/',
    '/compare/',
    '/changelog/',
    ...generated.flatMap((p) => p.pages.map((pg) => pg.href)),
  ];
  const site: GeneratedSite = {
    site: config.site,
    siteEditUrl: editUrlFor(siteCtx(repoRoot), CONFIG_FILE),
    siteUpdated: dateOf(CONFIG_FILE),
    projects: generated,
    groups,
    routes,
  };
  return { site, projects };
}

function write(file: string, text: string): void {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
}

function xmlEscape(text: string): string {
  return text.replace(/[<>&"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

function main(): void {
  const config = loadConfig();
  const { site, projects } = buildSite(config);
  rmSync(join(SITE_DIR, 'content'), { recursive: true, force: true });
  rmSync(GENERATED_DIR, { recursive: true, force: true });

  const full: string[] = [];
  for (const { project, built } of projects) {
    for (const page of built.pages) {
      const file = join(CONTENT_DIR, project.slug, page.slug === '' ? 'index.mdx' : `${page.slug}.mdx`);
      const front = stringify({ title: page.title, ...(page.description ? { description: page.description } : {}) });
      write(file, `---\n${front}---\n\n${page.body}`);
      full.push(
        `# ${project.name}: ${page.title}\n\nURL: /${project.slug}/${page.slug === '' ? '' : `${page.slug}/`}\n\n${page.body}`,
      );
    }
  }
  write(join(GENERATED_DIR, 'site.json'), `${JSON.stringify(site, null, 2)}\n`);

  const url = (config.site.url ?? '').replace(/\/+$/, '');
  if (url) {
    const entries = site.routes.map((route) => `<url><loc>${xmlEscape(`${url}${route}`)}</loc></url>`).join('');
    write(
      join(PUBLIC_DIR, 'sitemap-0.xml'),
      `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${entries}</urlset>\n`,
    );
    write(join(PUBLIC_DIR, 'sitemap.xml'), readFileSync(join(PUBLIC_DIR, 'sitemap-0.xml'), 'utf8'));
    write(
      join(PUBLIC_DIR, 'sitemap-index.xml'),
      `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><sitemap><loc>${xmlEscape(`${url}/sitemap-0.xml`)}</loc></sitemap></sitemapindex>\n`,
    );
    write(join(PUBLIC_DIR, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${url}/sitemap-index.xml\n`);
  }
  const llms = [
    `# ${config.site.title}`,
    '',
    `> ${config.site.description}`,
    '',
    ...site.groups.flatMap((group) => [
      `## ${group.label}`,
      '',
      ...group.slugs.map((slug) => {
        const p = site.projects.find((x) => x.slug === slug);
        return p ? `- [${p.name}](${url}/${p.slug}/): ${p.summary}` : '';
      }),
      '',
    ]),
  ].join('\n');
  write(join(PUBLIC_DIR, 'llms.txt'), `${llms}\n`);
  write(join(PUBLIC_DIR, 'llms-small.txt'), `${llms}\n`);
  write(join(PUBLIC_DIR, 'llms-full.txt'), `${llms}\n\n${full.join('\n\n---\n\n')}\n`);

  const pageCount = site.projects.reduce((sum, p) => sum + p.pages.length, 0);
  console.log(`prepare: ${site.projects.length} projects, ${pageCount} project pages, ${site.routes.length} routes.`);
}

if (import.meta.main) main();
