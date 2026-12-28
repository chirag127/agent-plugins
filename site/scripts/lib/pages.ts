// Page sets for each project type, ported from chirag127/project-pages (plugin and cli templates
// plus the extra pages) so every URL of the old Starlight site keeps its path. Output is MDX for Fumadocs.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, dirname, extname, isAbsolute, join, relative, resolve } from 'node:path';
import { parse } from 'yaml';
import { type DiscoveredPlugin, discoverPlugin, isRecord, type PluginItem } from './discover.ts';
import { gitToplevel, headCommit, isRepoRoot, repoRelative, samePath, trackedFiles } from './git.ts';
import { contactUrl, renderPrivacy, renderTerms } from './legal.ts';
import {
  aside,
  attr,
  code,
  codeBlock,
  esc,
  link,
  mdToMdx,
  normalizeHeading,
  plural,
  rewriteRelativeLinks,
  splitFrontmatter,
  splitSections,
  stripStarlightImports,
  table,
  takeH1,
} from './text.ts';
import type { HistoryEntry, PageSpec, ProjectConfig, SiteConfig } from './types.ts';
import { TYPE_LABELS } from './types.ts';

export interface Ctx {
  site: SiteConfig['site'];
  project: ProjectConfig;
  repoRoot: string;
  projectRoot: string;
}

export function resolveInRepo(repoRoot: string, path: string): string {
  const absolute = resolve(repoRoot, path);
  const rel = relative(repoRoot, absolute);
  if (rel.startsWith('..') || isAbsolute(rel)) throw new Error(`Path leaves the repo: ${path}`);
  return absolute;
}

export function pageUrl(ctx: Ctx, slug: string): string {
  return slug === '' ? `/${ctx.project.slug}/` : `/${ctx.project.slug}/${slug}/`;
}

function repoBase(ctx: Ctx): string {
  return ctx.project.repoUrl.replace(/\/+$/, '');
}

function projectLinks(ctx: Ctx): string {
  const { project } = ctx;
  const links = [`- ${link('Source code', project.repoUrl)}`];
  if (project.homepage) links.push(`- ${link('Homepage', project.homepage)}`);
  links.push(`- ${link('Report a problem or ask a question', contactUrl(project))}`);
  return links.join('\n');
}

function linkButton(href: string, label: string, variant: 'primary' | 'secondary' | 'minimal' = 'primary'): string {
  return `<LinkButton href=${attr(href)} variant="${variant}">${esc(label)}</LinkButton>`;
}

function buttons(items: string[]): string {
  return `<ButtonRow>\n${items.join('\n')}\n</ButtonRow>`;
}

function card(title: string, body: string, href?: string): string {
  const hrefAttr = href ? ` href=${attr(href)}` : '';
  return `<Card title=${attr(title)}${hrefAttr}>\n\n${body}\n\n</Card>`;
}

function cards(items: string[]): string {
  return `<Cards>\n\n${items.join('\n\n')}\n\n</Cards>`;
}

function steps(items: { text: string; block?: string }[]): string {
  const lines = items.map((step, index) =>
    step.block
      ? `${index + 1}. ${step.text}\n\n${step.block
          .split('\n')
          .map((line) => (line === '' ? '' : `   ${line}`))
          .join('\n')}`
      : `${index + 1}. ${step.text}`,
  );
  return `<Steps>\n\n${lines.join('\n\n')}\n\n</Steps>`;
}

// ---------- shared pages ----------

function listMarkdownFiles(dir: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(dir).sort()) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) files.push(...listMarkdownFiles(full));
    else if (['.md', '.mdx'].includes(extname(entry).toLowerCase())) files.push(full);
  }
  return files;
}

function slugifySegment(segment: string): string {
  return segment
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function docsPages(ctx: Ctx, order = 50): PageSpec[] {
  const dir = ctx.project.docsDir;
  if (!dir) return [];
  const root = resolveInRepo(ctx.repoRoot, dir);
  if (!existsSync(root)) throw new Error(`${ctx.project.slug}: docsDir not found: ${dir}`);
  return listMarkdownFiles(root).map((file, index) => {
    const ext = extname(file).toLowerCase();
    const rel = relative(root, file).replace(/\\/g, '/').slice(0, -ext.length);
    const segments = rel.split('/').map(slugifySegment);
    if (segments[segments.length - 1] === 'index') segments.pop();
    const { data, body } = splitFrontmatter(readFileSync(file, 'utf8'));
    const meta = (data ? parse(data) : {}) as Record<string, unknown> | null;
    const h1 = takeH1(body);
    let title = typeof meta?.title === 'string' ? meta.title : undefined;
    let pageBody = body;
    if (!title && h1.title) {
      title = h1.title;
      pageBody = h1.body;
    }
    return {
      slug: ['docs', ...segments].join('/'),
      title: title ?? basename(file, ext).replace(/[-_]+/g, ' '),
      description: typeof meta?.description === 'string' ? meta.description : undefined,
      order: order + index,
      body: ext === '.mdx' ? stripStarlightImports(pageBody) : mdToMdx(pageBody),
      sourceFile: file,
    } satisfies PageSpec;
  });
}

function privacyPage(ctx: Ctx, order = 90): PageSpec | undefined {
  const legal = ctx.project.legal;
  if (!legal) return undefined;
  return {
    slug: 'privacy',
    title: 'Privacy policy',
    description: `What data ${ctx.project.name} collects, stores and sends.`,
    order,
    body: renderPrivacy(ctx.project, legal),
  };
}

function termsPage(ctx: Ctx, order = 91): PageSpec | undefined {
  const legal = ctx.project.legal;
  if (!legal) return undefined;
  return {
    slug: 'terms',
    title: 'Terms of use',
    description: `Terms for using ${ctx.project.name}.`,
    order,
    body: renderTerms(ctx.project, legal),
  };
}

function supportPage(ctx: Ctx, order = 95): PageSpec {
  return {
    slug: 'support',
    title: 'Support',
    description: `How to get help with ${ctx.project.name}.`,
    order,
    body: [
      `To ask a question or report a problem, open an issue on ${link('the project issue tracker', contactUrl(ctx.project))}.`,
      'Please include the version you use and the steps that show the problem.',
      '',
    ].join('\n\n'),
  };
}

function changelogFromText(ctx: Ctx, text: string, sourceFile?: string): PageSpec {
  const { body } = takeH1(splitFrontmatter(text).body);
  return {
    slug: 'changelog',
    title: 'Changelog',
    description: `Changes in each release of ${ctx.project.name}.`,
    order: 80,
    body: body.trim() === '' ? 'No releases yet.\n' : mdToMdx(body),
    sourceFile,
  };
}

// ---------- plugin template ----------

const ITEM_KINDS = ['skills', 'agents', 'commands', 'hooks', 'mcpServers'] as const;
type ItemKind = (typeof ITEM_KINDS)[number];

const KIND_INFO: Record<ItemKind, { heading: string; one: string; many: string; anchor: string }> = {
  skills: { heading: 'Skills', one: 'skill', many: 'skills', anchor: 'skills' },
  agents: { heading: 'Agents', one: 'agent', many: 'agents', anchor: 'agents' },
  commands: { heading: 'Commands', one: 'command', many: 'commands', anchor: 'commands' },
  hooks: { heading: 'Hooks', one: 'hook event', many: 'hook events', anchor: 'hooks' },
  mcpServers: { heading: 'MCP servers', one: 'MCP server', many: 'MCP servers', anchor: 'mcp-servers' },
};

interface PluginModel {
  found: DiscoveredPlugin;
  items: Record<ItemKind, PluginItem[]>;
  features: string[];
  worksWith: string[];
  marketplace?: string;
  pluginName?: string;
  marketplaceName?: string;
}

function strings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
}

function items(value: unknown): PluginItem[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter(isRecord)
    .filter((item) => typeof item.name === 'string')
    .map((item) => ({ name: String(item.name), summary: typeof item.summary === 'string' ? item.summary : '' }));
}

function mergeItems(configured: PluginItem[], discovered: PluginItem[]): PluginItem[] {
  const byName = new Map<string, PluginItem>();
  for (const item of discovered) byName.set(item.name, item);
  for (const item of configured) {
    const found = byName.get(item.name);
    byName.set(item.name, { name: item.name, summary: item.summary || found?.summary || '' });
  }
  return [...byName.values()].sort((a, b) => a.name.localeCompare(b.name));
}

function pluginModel(ctx: Ctx): PluginModel {
  const details = ctx.project.details ?? {};
  const found =
    details.discover === false ? discoverPlugin(join(ctx.projectRoot, '__none__')) : discoverPlugin(ctx.projectRoot);
  const merged = Object.fromEntries(
    ITEM_KINDS.map((kind) => [kind, mergeItems(items(details[kind]), found[kind])]),
  ) as Record<ItemKind, PluginItem[]>;
  let target: { name: string; marketplace?: string } | undefined;
  for (const item of ctx.project.install?.commands ?? []) {
    const match = /\bplugin\s+install\s+([\w.-]+)(?:@([\w.-]+))?/.exec(item.command);
    if (match?.[1]) {
      target = { name: match[1], marketplace: match[2] };
      break;
    }
  }
  const marketplace = typeof details.marketplace === 'string' ? details.marketplace : undefined;
  const marketplaceRepo = marketplace
    ?.replace(/\.git$/, '')
    .split(/[/\\]/)
    .filter(Boolean)
    .pop();
  return {
    found,
    items: merged,
    features: strings(details.features),
    worksWith: strings(details.worksWith),
    marketplace,
    pluginName: (typeof details.pluginName === 'string' ? details.pluginName : undefined) ?? found.name ?? target?.name,
    marketplaceName:
      (typeof details.marketplaceName === 'string' ? details.marketplaceName : undefined) ??
      target?.marketplace ??
      marketplaceRepo,
  };
}

function invocation(model: PluginModel, kind: ItemKind, name: string): string {
  if ((kind === 'skills' || kind === 'commands') && model.pluginName && !name.includes(':')) {
    return `/${model.pluginName}:${name}`;
  }
  return kind === 'skills' || kind === 'commands' ? `/${name}` : name;
}

function pluginHome(ctx: Ctx, model: PluginModel): PageSpec {
  const { project } = ctx;
  const facts = [`Type: ${TYPE_LABELS[project.type]}.`];
  if (model.found.version) facts.push(`Version: ${esc(model.found.version)}.`);
  if (model.pluginName) facts.push(`Plugin name: ${code(model.pluginName)}.`);
  const parts = [
    esc(project.summary),
    facts.join(' '),
    buttons([
      linkButton(pageUrl(ctx, 'install'), 'Install'),
      linkButton(pageUrl(ctx, 'skills'), 'Skills and agents', 'secondary'),
      linkButton(project.repoUrl, 'Source code', 'secondary'),
    ]),
  ];
  const kinds = ITEM_KINDS.filter((kind) => model.items[kind].length > 0);
  if (kinds.length > 0) {
    parts.push('## What it includes');
    parts.push(
      cards(
        kinds.map((kind) => {
          const info = KIND_INFO[kind];
          const list = model.items[kind];
          const names = list
            .slice(0, 3)
            .map((item) => code(item.name))
            .join(', ');
          const more = list.length > 3 ? `, and ${list.length - 3} more` : '';
          return card(
            info.heading,
            `${plural(list.length, info.one, info.many)}: ${names}${more}.\n\n${link(`See all ${info.many}`, `${pageUrl(ctx, 'skills')}#${info.anchor}`)}`,
          );
        }),
      ),
    );
  }
  if (model.features.length > 0) parts.push('## Features', model.features.map((f) => `- ${esc(f)}`).join('\n'));
  if (model.worksWith.length > 0) {
    parts.push(
      '## Works with',
      `Besides Claude Code, this plugin can be used with: ${model.worksWith.map(esc).join(', ')}.`,
    );
  }
  parts.push('## Links', projectLinks(ctx));
  return {
    slug: '',
    title: project.name,
    description: project.summary,
    label: 'Overview',
    order: 0,
    body: `${parts.join('\n\n')}\n`,
  };
}

function pluginSkills(ctx: Ctx, model: PluginModel): PageSpec {
  const kinds = ITEM_KINDS.filter((kind) => model.items[kind].length > 0);
  const base = {
    slug: 'skills',
    title: 'Skills and agents',
    description: `The skills, agents and other parts that ${ctx.project.name} adds.`,
    order: 10,
  };
  if (kinds.length === 0) {
    return {
      ...base,
      body: `${aside('note', 'Not listed yet', `The skills and agents of ${esc(ctx.project.name)} are not listed here yet. See ${link('the source code', ctx.project.repoUrl)}.`)}\n`,
    };
  }
  const counts = kinds.map((kind) => plural(model.items[kind].length, KIND_INFO[kind].one, KIND_INFO[kind].many));
  const parts = [`${esc(ctx.project.name)} adds ${counts.join(', ')}.`];
  for (const kind of kinds) {
    parts.push(`## ${KIND_INFO[kind].heading}`);
    if (kind === 'skills')
      parts.push('Claude uses a skill on its own when your request fits. You can also type its name to run it.');
    else if (kind === 'agents')
      parts.push('Claude can hand work to an agent. Each agent has its own instructions and tools.');
    else if (kind === 'commands') parts.push('Type a command in Claude Code to run it.');
    else if (kind === 'hooks') {
      parts.push(
        aside(
          'caution',
          'Hooks run commands on your computer',
          'Hooks run automatically when the listed events happen. Read them in the source code before you install.',
        ),
      );
    } else parts.push('Claude Code starts these servers and uses their tools when they are needed.');
    parts.push(
      model.items[kind]
        .map((item) => {
          const label = code(invocation(model, kind, item.name));
          return item.summary ? `- ${label}: ${esc(item.summary)}` : `- ${label}`;
        })
        .join('\n'),
    );
  }
  return { ...base, body: `${parts.join('\n\n')}\n` };
}

const CHECK_STEP = {
  text: 'Start a new Claude Code session. Run `/plugin` to check that the plugin is installed and turned on.',
};

function pluginInstall(ctx: Ctx, model: PluginModel): PageSpec {
  const { project } = ctx;
  const parts = [`${esc(project.name)} is a plugin for Claude Code. Install it once, then use it in every session.`];
  if (model.marketplace && model.pluginName && model.marketplaceName) {
    const targetName = `${model.pluginName}@${model.marketplaceName}`;
    const terminal = steps([
      {
        text: 'Add the marketplace. You do this only once.',
        block: codeBlock(`claude plugin marketplace add ${model.marketplace}`),
      },
      { text: 'Install the plugin.', block: codeBlock(`claude plugin install ${targetName}`) },
      CHECK_STEP,
    ]);
    const session = steps([
      {
        text: 'In a Claude Code session, add the marketplace.',
        block: codeBlock(`/plugin marketplace add ${model.marketplace}`, 'text'),
      },
      { text: 'Install the plugin.', block: codeBlock(`/plugin install ${targetName}`, 'text') },
      CHECK_STEP,
    ]);
    parts.push(
      '## Install',
      [
        '<Tabs syncKey="plugin-install">',
        '<TabItem label="In a terminal">',
        terminal,
        '</TabItem>',
        '<TabItem label="Inside Claude Code">',
        session,
        '</TabItem>',
        '</Tabs>',
      ].join('\n\n'),
    );
  } else if (project.install?.commands && project.install.commands.length > 0) {
    parts.push(
      '## Install',
      steps([
        ...project.install.commands.map((item) => ({
          text: item.label ? `${esc(item.label)}:` : 'Run this command in a terminal.',
          block: codeBlock(item.command),
        })),
        CHECK_STEP,
      ]),
    );
  } else {
    parts.push(
      '## Install',
      aside(
        'caution',
        'Install steps needed',
        `Install steps are not written yet. See ${link('the source code', project.repoUrl)} for now.`,
      ),
    );
  }
  if (project.install?.url) parts.push(linkButton(project.install.url, 'Download'));
  if (project.install?.notes) parts.push(esc(project.install.notes));
  if (project.storeLinks && project.storeLinks.length > 0) {
    parts.push('## Other places to get it', project.storeLinks.map((l) => `- ${link(l.label, l.url)}`).join('\n'));
  }
  if (model.worksWith.length > 0) {
    parts.push(
      '## Other agent tools',
      `This plugin also works with ${model.worksWith.map(esc).join(', ')}. See each tool's own guide for how to add a plugin.`,
    );
  }
  parts.push(
    '## Update or remove',
    'Run `/plugin` in Claude Code to see your plugins. From there you can update, turn off or remove this plugin.',
  );
  if (model.items.hooks.length > 0 || model.items.mcpServers.length > 0) {
    const anchor = model.items.hooks.length > 0 ? 'hooks' : 'mcp-servers';
    parts.push(
      aside(
        'caution',
        'This plugin runs programs',
        `It adds hooks or MCP servers that run on your computer. ${link('See what they are', `${pageUrl(ctx, 'skills')}#${anchor}`)} before you install.`,
      ),
    );
  }
  return {
    slug: 'install',
    title: 'Install',
    description: `How to install ${project.name} in Claude Code.`,
    order: 20,
    body: `${parts.join('\n\n')}\n`,
  };
}

function pluginChangelog(ctx: Ctx, model: PluginModel): PageSpec {
  if (model.found.changelog !== undefined) {
    const entry = readdirSync(ctx.projectRoot).find((name) => name.toLowerCase() === 'changelog.md');
    return changelogFromText(ctx, model.found.changelog, entry ? join(ctx.projectRoot, entry) : undefined);
  }
  return {
    slug: 'changelog',
    title: 'Changelog',
    description: `Changes in each release of ${ctx.project.name}.`,
    order: 80,
    body: `No changelog has been written yet. See ${link('the releases page', `${repoBase(ctx)}/releases`)} for past versions.\n`,
  };
}

function pluginPages(ctx: Ctx): PageSpec[] {
  const model = pluginModel(ctx);
  return [
    pluginHome(ctx, model),
    pluginSkills(ctx, model),
    pluginInstall(ctx, model),
    ...docsPages(ctx),
    pluginChangelog(ctx, model),
    privacyPage(ctx),
    termsPage(ctx),
    supportPage(ctx),
  ].filter((page): page is PageSpec => page !== undefined);
}

// ---------- cli template ----------

interface CliCommand {
  name: string;
  summary: string;
  usage?: string;
  options: { flag: string; description: string }[];
  examples: { command: string; description?: string }[];
}

function cliCommands(ctx: Ctx): CliCommand[] {
  const raw = ctx.project.details?.commands;
  if (!Array.isArray(raw)) return [];
  return raw.filter(isRecord).map((entry) => ({
    name: String(entry.name),
    summary: String(entry.summary ?? ''),
    usage: typeof entry.usage === 'string' ? entry.usage : undefined,
    options: (Array.isArray(entry.options) ? entry.options : [])
      .filter(isRecord)
      .map((o) => ({ flag: String(o.flag), description: String(o.description) })),
    examples: (Array.isArray(entry.examples) ? entry.examples : []).filter(isRecord).map((e) => ({
      command: String(e.command),
      description: typeof e.description === 'string' ? e.description : undefined,
    })),
  }));
}

function cliPages(ctx: Ctx): PageSpec[] {
  const { project } = ctx;
  const details = project.details ?? {};
  const commands = cliCommands(ctx);
  const features = strings(details.features);
  const requirements = strings(details.requirements);
  const docs = docsPages(ctx, 50);

  const home: string[] = [
    esc(project.summary),
    [`Type: ${TYPE_LABELS[project.type]}.`, project.license ? `License: ${esc(project.license)}.` : '']
      .filter(Boolean)
      .join(' '),
    buttons([
      linkButton(pageUrl(ctx, 'install'), 'Install'),
      linkButton(pageUrl(ctx, 'commands'), 'Commands reference', 'secondary'),
      linkButton(project.repoUrl, 'Source code', 'minimal'),
    ]),
  ];
  if (features.length > 0) home.push('## Features', cards(features.map((feature) => card(feature, ''))));
  const quick: { text: string; block?: string }[] = [];
  const first = project.install?.commands?.[0];
  if (first) quick.push({ text: `Install ${esc(project.name)}:`, block: codeBlock(first.command) });
  const firstRun = commands.find((entry) => entry.examples.length > 0)?.examples[0];
  if (firstRun)
    quick.push({ text: esc(firstRun.description ?? 'Run your first command:'), block: codeBlock(firstRun.command) });
  quick.push({
    text: `Read ${link('the commands reference', pageUrl(ctx, 'commands'))} for every command and option.`,
  });
  home.push('## Quick start', steps(quick));
  home.push('## Links', projectLinks(ctx));

  const install: string[] = [];
  if (requirements.length > 0)
    install.push(aside('note', 'Before you start', requirements.map((r) => `- ${esc(r)}`).join('\n')));
  const installCommands = project.install?.commands ?? [];
  if (installCommands.length > 0) {
    install.push(
      '## Install',
      steps(
        installCommands.map((item) => ({
          text: item.label ? `${esc(item.label)}:` : 'Run:',
          block: codeBlock(item.command),
        })),
      ),
    );
  }
  if (project.install?.notes) install.push(esc(project.install.notes));
  install.push(
    '## Next steps',
    [
      `- ${link('Commands reference', pageUrl(ctx, 'commands'))}`,
      `- ${link('Report an install problem', `${repoBase(ctx)}/issues`)}`,
    ].join('\n'),
  );

  const ref: string[] = [];
  if (commands.length > 0) {
    ref.push(
      '## Summary',
      table(
        ['Command', 'What it does'],
        commands.map((entry) => [code(entry.usage ?? entry.name), esc(entry.summary)]),
      ),
    );
  }
  for (const entry of commands) {
    ref.push(`## ${esc(entry.name)}`, esc(entry.summary));
    if (entry.usage) ref.push('Usage:', codeBlock(entry.usage));
    if (entry.options.length > 0) {
      ref.push(
        `### Options for ${esc(entry.name)}`,
        table(
          ['Option', 'What it does'],
          entry.options.map((o) => [code(o.flag), esc(o.description)]),
        ),
      );
    }
    if (entry.examples.length > 0) {
      ref.push(`### Examples for ${esc(entry.name)}`);
      for (const example of entry.examples) {
        if (example.description) ref.push(esc(example.description));
        ref.push(codeBlock(example.command));
      }
    }
  }

  const pages: PageSpec[] = [
    {
      slug: '',
      title: project.name,
      description: project.summary,
      label: 'Overview',
      order: 0,
      body: `${home.join('\n\n')}\n`,
    },
    {
      slug: 'install',
      title: 'Install',
      description: `How to install ${project.name}.`,
      order: 10,
      body: `${install.join('\n\n')}\n`,
    },
    {
      slug: 'commands',
      title: 'Commands reference',
      label: 'Commands',
      description: `Every command and option of ${project.name}.`,
      order: 20,
      body: `${ref.join('\n\n')}\n`,
    },
  ];
  if (!docs.some((page) => page.slug === 'docs')) {
    pages.push({
      slug: 'docs',
      title: 'Documentation',
      label: 'Docs',
      description: `Guides for ${project.name}.`,
      order: 49,
      body:
        docs.length === 0
          ? `The full guide for ${esc(project.name)} is in ${link('the README', `${repoBase(ctx)}#readme`)}.\n\nFor every command and option, see ${link('the commands reference', pageUrl(ctx, 'commands'))}.\n`
          : `${cards(docs.map((page) => card(page.title, esc(page.description ?? ''), pageUrl(ctx, page.slug))))}\n`,
    });
  }
  pages.push(...docs);
  const changelogFile = project.changelogFile ? resolveInRepo(ctx.repoRoot, project.changelogFile) : undefined;
  pages.push(
    changelogFile && existsSync(changelogFile)
      ? changelogFromText(ctx, readFileSync(changelogFile, 'utf8'), changelogFile)
      : {
          slug: 'changelog',
          title: 'Changelog',
          description: `Changes in each release of ${project.name}.`,
          order: 80,
          body: `Release notes for ${esc(project.name)} are on ${link('GitHub Releases', `${repoBase(ctx)}/releases`)}.\n`,
        },
  );
  const privacy = privacyPage(ctx);
  const terms = termsPage(ctx);
  if (privacy) pages.push(privacy);
  if (terms) pages.push(terms);
  return pages;
}

// Native entries are remote catalog records, not Claude plugins or generator inputs.
function nativePages(ctx: Ctx): PageSpec[] {
  const native = ctx.project.native;
  if (!native) throw new Error(`${ctx.project.slug}: native package metadata is required`);
  const boundary = [
    'Native OMP extension only. This is not a Claude marketplace plugin or an ak-gen compatibility target.',
    `Package ID: ${code(native.packageId)}. Runtime entry: ${code(native.entrypoint)} (declared in main and omp.extensions).`,
    `Source remains at ${code(native.sourcePath)} in the sibling omp-extensions checkout. This catalog does not move, register or install it.`,
    'Load once per session: use an explicit extension path or package registration, never both. No npm publication is assumed.',
  ].join('\n\n');
  return cliPages(ctx).map((page) =>
    page.slug === '' || page.slug === 'install' ? { ...page, body: `${boundary}\n\n${page.body}` } : page,
  );
}

// ---------- extra pages (README sections, source, support) ----------

const README_PAGES = [
  {
    slug: 'features',
    title: 'Features',
    order: 12,
    headings: ['features', 'what it does', 'highlights', 'key features'],
  },
  {
    slug: 'usage',
    title: 'Usage',
    order: 25,
    headings: ['usage', 'use', 'how to use', 'how it works', 'behavior', 'behaviour', 'getting started', 'quick start'],
  },
  {
    slug: 'configuration',
    title: 'Configuration',
    order: 35,
    headings: ['configuration', 'config', 'settings', 'options', 'environment variables'],
  },
  {
    slug: 'faq',
    title: 'Frequently asked questions',
    label: 'FAQ',
    order: 70,
    headings: ['faq', 'frequently asked questions', 'questions'],
  },
  {
    slug: 'troubleshooting',
    title: 'Troubleshooting',
    order: 75,
    headings: [
      'troubleshooting',
      'known limitations',
      'limitations',
      'limits',
      'known issues',
      'compatibility',
      'risk',
      'risk note',
    ],
  },
];

const DESCRIPTIONS: Record<string, (name: string) => string> = {
  features: (name) => `What ${name} can do.`,
  usage: (name) => `How to use ${name}.`,
  configuration: (name) => `Settings and options of ${name}.`,
  faq: (name) => `Common questions about ${name}.`,
  troubleshooting: (name) => `Known limits of ${name} and what to do when something goes wrong.`,
};

export function sourceLink(ctx: Ctx, file: string): { repo: string; path: string } | undefined {
  const rel = repoRelative(file);
  if (!rel) return undefined;
  const clean = (url: string) => url.replace(/\/+$/, '');
  if (isRepoRoot(ctx.projectRoot) && samePath(rel.top, ctx.projectRoot))
    return { repo: clean(ctx.project.repoUrl), path: rel.path };
  if (ctx.site.repoUrl && samePath(rel.top, gitToplevel(ctx.repoRoot)))
    return { repo: clean(ctx.site.repoUrl), path: rel.path };
  return undefined;
}

export function editUrlFor(ctx: Ctx, file: string): string | undefined {
  const found = sourceLink(ctx, file);
  if (!found || !/^https:\/\/github\.com\//i.test(found.repo)) return undefined;
  return `${found.repo}/edit/HEAD/${found.path.split('/').map(encodeURIComponent).join('/')}`;
}

function readmePages(ctx: Ctx, have: Set<string>): PageSpec[] {
  const file = ['README.md', 'readme.md', 'Readme.md']
    .map((name) => join(ctx.projectRoot, name))
    .find((f) => existsSync(f));
  if (!file) return [];
  const found = sourceLink(ctx, file);
  const folder = found ? found.path.split('/').slice(0, -1).join('/') : '';
  const prefix = folder === '' ? '' : `${folder}/`;
  const repo = found?.repo ?? repoBase(ctx);
  const ref = headCommit(dirname(file)) ?? 'HEAD';
  const blobBase = `${repo}/blob/${ref}/${prefix}`;
  const rawBase = `${repo}/raw/${ref}/${prefix}`;
  const { sections } = splitSections(readFileSync(file, 'utf8'));
  const readmeLink = link('README', `${blobBase}${basename(file)}`);
  const pages: PageSpec[] = [];
  for (const spec of README_PAGES) {
    if (have.has(spec.slug)) continue;
    const matched = sections.filter((s) => spec.headings.includes(normalizeHeading(s.heading)) && s.body !== '');
    if (matched.length === 0) continue;
    const parts = [`This page comes from the project ${readmeLink}.`];
    for (const section of matched) {
      if (matched.length > 1) parts.push(`## ${esc(section.heading.trim())}`);
      parts.push(mdToMdx(rewriteRelativeLinks(section.body, blobBase, rawBase)));
    }
    pages.push({
      slug: spec.slug,
      title: spec.title,
      label: spec.label,
      description: DESCRIPTIONS[spec.slug]?.(ctx.project.name),
      order: spec.order,
      body: `${parts.join('\n\n')}\n`,
      sourceFile: file,
    });
  }
  return pages;
}

interface TreeNode {
  children: Map<string, TreeNode>;
}

function treeLines(node: TreeNode, depth: number): string[] {
  const entries = [...node.children.entries()].sort(([a, na], [b, nb]) => {
    const dirA = na.children.size > 0 ? 0 : 1;
    const dirB = nb.children.size > 0 ? 0 : 1;
    return dirA - dirB || a.localeCompare(b);
  });
  const lines: string[] = [];
  const pad = '  '.repeat(depth);
  for (const [name, child] of entries.slice(0, 15)) {
    const isDir = child.children.size > 0;
    lines.push(`${pad}- ${code(`${name}${isDir ? '/' : ''}`)}`);
    if (isDir && depth + 1 < 2) lines.push(...treeLines(child, depth + 1));
    else if (isDir) lines.push(`${pad}  - …`);
  }
  if (entries.length > 15) lines.push(`${pad}- …`);
  return lines;
}

function sourcePage(ctx: Ctx): PageSpec | undefined {
  const files = trackedFiles(ctx.projectRoot);
  if (files.length === 0) return undefined;
  const root: TreeNode = { children: new Map() };
  for (const file of files) {
    let node = root;
    for (const part of file.split('/')) {
      let next = node.children.get(part);
      if (!next) {
        next = { children: new Map() };
        node.children.set(part, next);
      }
      node = next;
    }
  }
  const repo = repoBase(ctx);
  return {
    slug: 'source',
    title: 'Source code',
    description: `Files in the ${ctx.project.name} repository and how to get them.`,
    order: 87,
    body: [
      `${esc(ctx.project.name)} is open source. These are the main files in ${link('the repository', repo)} (${files.length} tracked files).`,
      `<FileTree>\n\n${treeLines(root, 0).join('\n')}\n\n</FileTree>`,
      '## Get the code',
      codeBlock(`git clone ${repo}.git`),
      linkButton(repo, 'Open on GitHub'),
      '',
    ].join('\n\n'),
  };
}

export function historyFromChangelog(body: string, url: string): HistoryEntry[] {
  const entries: HistoryEntry[] = [];
  for (const match of body.matchAll(/^##[ \t]+(.+?)[ \t]*#*[ \t]*$/gm)) {
    const text = (match[1] ?? '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').trim();
    if (text === '') continue;
    const date = /(\d{4}-\d{2}-\d{2})/.exec(text)?.[1];
    const name =
      text
        .replace(/\(?\s*\d{4}-\d{2}-\d{2}\s*\)?/, '')
        .replace(/[\s:–-]+$/, '')
        .trim() || text;
    entries.push({ name: name.replace(/\\/g, ''), date, url });
  }
  return entries;
}

export interface ProjectBuild {
  pages: PageSpec[];
  history: HistoryEntry[];
  ownFolder: boolean;
  version?: string;
}

export function buildProject(ctx: Ctx, shared: boolean): ProjectBuild {
  const base =
    ctx.project.type === 'plugin'
      ? pluginPages(ctx)
      : ctx.project.type === 'omp-extension'
        ? nativePages(ctx)
        : ctx.project.type === 'cli'
          ? cliPages(ctx)
          : [];
  if (base.length === 0)
    throw new Error(`${ctx.project.slug}: type ${ctx.project.type} has no page template on this site`);
  const pages = [...base];
  const have = new Set(pages.map((page) => page.slug));
  const ownFolder =
    ctx.project.type !== 'omp-extension' &&
    !shared &&
    (!samePath(ctx.projectRoot, ctx.repoRoot) || isRepoRoot(ctx.projectRoot));
  if (ownFolder) pages.push(...readmePages(ctx, have));
  if (!have.has('source') && ownFolder) {
    const page = sourcePage(ctx);
    if (page) pages.push(page);
  }
  if (!pages.some((page) => page.slug === 'support')) pages.push(supportPage(ctx));
  const [home, ...rest] = pages;
  const sorted = rest
    .map((page, index) => ({ page, index }))
    .sort((a, b) => a.page.order - b.page.order || a.index - b.index);
  const ordered = home ? [home, ...sorted.map((entry) => entry.page)] : [];
  const changelog = ordered.find((page) => page.slug === 'changelog');
  const history =
    changelog && /^##\s/m.test(changelog.body) ? historyFromChangelog(changelog.body, pageUrl(ctx, 'changelog')) : [];
  const version = ctx.project.type === 'plugin' ? discoverPlugin(ctx.projectRoot).version : undefined;
  return { pages: ordered, history, ownFolder, version };
}
