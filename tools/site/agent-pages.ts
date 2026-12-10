// Writes site/docs/<slug>/other-agents.mdx for every plugin project in site/site.config.json.
// Each page comes from a dry run of ak-gen, so it lists only what the generator really emits.
// Run with: node tools/site/agent-pages.ts [--check]
import fs from 'node:fs';
import path from 'node:path';
import { TARGET_SPECS } from '../generator/src/capabilities.ts';
import { generatePlugin } from '../generator/src/generate.ts';
import { buildPluginModel } from '../generator/src/model/build.ts';
import { ALL_EMIT_TARGETS, type EmitTarget, type VerificationStatus } from '../generator/src/types.ts';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const CONFIG = path.join(ROOT, 'site', 'site.config.json');
const DOCS = path.join(ROOT, 'site', 'docs');
/** Plugins that stay on the site without new pages: ak-ui-clear-paper is disabled. */
const SKIP = new Set(['ak-ui-clear-paper']);

const LABELS: Record<EmitTarget, string> = {
  opencode: 'OpenCode',
  agy: 'Antigravity CLI',
  codex: 'Codex',
  kilo: 'Kilo',
  copilot: 'Copilot CLI',
  skills: 'Skills only',
};

const BADGE: Record<VerificationStatus, string> = { VERIFIED: 'success', LIKELY: 'caution', GUESS: 'danger' };

interface Project {
  slug: string;
  name: string;
  type: string;
  path?: string;
}

/** Text that MDX shows as plain text. */
function text(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/[{}*_[\]`|\\]/g, char => `\\${char}`);
}

function plural(count: number, one: string, many = `${one}s`): string {
  return `${count} ${count === 1 ? one : many}`;
}

function block(lines: string[], indent = ''): string {
  return ['```sh', ...lines, '```'].map(line => `${indent}${line}`).join('\n');
}

const COMPONENTS = ['skills', 'agents', 'hooks', 'mcpServers', 'monitors', 'workflows'] as const;
type Component = (typeof COMPONENTS)[number];
const NAMES: Record<Component, [string, string]> = {
  skills: ['skill', 'skills'],
  agents: ['agent', 'agents'],
  hooks: ['hook event', 'hook events'],
  mcpServers: ['MCP server', 'MCP servers'],
  monitors: ['monitor', 'monitors'],
  workflows: ['workflow script', 'workflow scripts'],
};

export function pageFor(project: Project): { body: string; targets: string[] } {
  if (!project.path) throw new Error(`${project.slug}: no path`);
  const dir = path.join(ROOT, project.path);
  const repo = path.basename(dir);
  const model = buildPluginModel(dir);
  const result = generatePlugin(dir);
  const counts: Record<Component, number> = {
    skills: model.skills.length,
    agents: model.agents.length,
    hooks: Object.keys(model.hooks).length,
    mcpServers: model.mcpServers.length,
    monitors: model.extras.filter(extra => extra.kind === 'monitor').length,
    workflows: model.workflows.length,
  };
  const present = COMPONENTS.filter(kind => counts[kind] > 0);
  const version = result.matrix.version;
  const useful: string[] = [];

  const tabs = ALL_EMIT_TARGETS.map(target => {
    const entry = result.matrix.targets[target];
    if (!entry) throw new Error(`${project.slug}: no matrix entry for ${target}`);
    const droppedAll = new Set(entry.drops.filter(drop => drop.feature === 'all').map(drop => drop.component));
    const kept = present.filter(kind => !droppedAll.has(kind));
    const lost = present.filter(kind => droppedAll.has(kind));
    if (kept.length > 0 && entry.emittedFiles > 0) useful.push(target);
    const parts = [
      `Tier: ${entry.tier}. Output format: <Badge text="${entry.formatStatus}" variant="${BADGE[entry.formatStatus]}" />`,
    ];
    if (kept.length === 0 || entry.emittedFiles === 0) {
      parts.push(
        `<Aside type="caution" title="Nothing useful to install">\n\n${text(project.name)} has no part that ${LABELS[target]} can take.\n\n</Aside>`,
      );
    } else {
      parts.push(
        `It gets ${kept.map(kind => plural(counts[kind], NAMES[kind][0], NAMES[kind][1])).join(', ')}, in ${plural(entry.emittedFiles, 'file')} under ${'`'}plugins/${repo}/dist/${target}/${'`'}.`,
      );
      if (target === 'opencode') {
        parts.push(
          'Install the OpenCode output into a project folder:',
          block([`npm run gen -- install --project <dir> plugins/${repo}`]),
          'Add `--with-mcp` to also merge the MCP servers into `<dir>/.opencode/opencode.json`.',
        );
      } else {
        parts.push(`How to install: ${text(TARGET_SPECS[target].install)}`);
      }
    }
    const left = [
      ...lost.map(kind => `- All ${NAMES[kind][1]}.`),
      ...entry.drops
        .filter(drop => drop.feature !== 'all')
        .map(drop => `- ${text(drop.component)}, ${text(drop.feature)}: ${text(drop.reason)} (${drop.status})`),
    ];
    if (left.length > 0) parts.push('Left out for this agent:', left.join('\n'));
    return `<TabItem label="${LABELS[target]}">\n\n${parts.join('\n\n')}\n\n</TabItem>`;
  });

  const names = useful.map(target => LABELS[target as EmitTarget]).join(', ');
  const body = [
    '---',
    `title: "Other coding agents"`,
    `description: ${JSON.stringify(`How to use ${project.name} outside Claude Code, built by ak-gen.`)}`,
    '---',
    '',
    "import { Aside, Badge, Steps, TabItem, Tabs } from '@astrojs/starlight/components';",
    '',
    `${text(project.name)} is written once, in Claude Code layout. The ak-gen generator in the agent-plugins repo builds a folder for each other agent. This page comes from a run of ak-gen on version ${text(version)}.`,
    '',
    names === ''
      ? 'No other agent can take a useful part of this plugin yet.'
      : `Agents that get a useful part of it: ${names}.`,
    '',
    '## Build the folders',
    '',
    '<Steps>',
    '',
    `1. Get the marketplace repo with its plugins:\n\n${block(['git clone --recurse-submodules https://github.com/chirag127/agent-plugins.git', 'cd agent-plugins'], '   ')}`,
    '',
    `2. Install the dependencies. You need Node.js 24.2 or later.\n\n${block(['npm install'], '   ')}`,
    '',
    `3. Build every target for this plugin. It writes ${'`'}plugins/${repo}/dist/${'`'}.\n\n${block([`npm run gen -- gen plugins/${repo}`], '   ')}`,
    '',
    '</Steps>',
    '',
    '## Install it in your agent',
    '',
    '<Tabs syncKey="agent-target">',
    '',
    tabs.join('\n\n'),
    '',
    '</Tabs>',
    '',
    '## What the status tags mean',
    '',
    '- VERIFIED: checked in official docs, source code or a real validator run.',
    '- LIKELY: matches the docs, but not yet tested in that agent.',
    '- GUESS: not confirmed. Check it in your agent before you rely on it.',
    '',
    `Every hook stays async. A target with no async hook model drops the hook. The full list of what each target can take is in ${'['}capability-matrix.json${']'}(https://github.com/chirag127/agent-plugins/blob/main/tools/generator/capability-matrix.json).`,
    '',
  ].join('\n');
  return { body, targets: useful.map(target => LABELS[target as EmitTarget]) };
}

function main(): number {
  const check = process.argv.includes('--check');
  const config = JSON.parse(fs.readFileSync(CONFIG, 'utf8')) as { projects: Project[] };
  let stale = 0;
  for (const project of config.projects) {
    if (project.type !== 'plugin' || SKIP.has(project.slug)) continue;
    const { body, targets } = pageFor(project);
    const file = path.join(DOCS, project.slug, 'other-agents.mdx');
    const current = fs.existsSync(file) ? fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n') : '';
    if (current === body) {
      console.log(`ok ${project.slug}: current (${targets.join(', ') || 'no targets'})`);
      continue;
    }
    if (check) {
      stale++;
      console.log(`FAIL ${project.slug}: other-agents.mdx is out of date`);
      continue;
    }
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, body);
    console.log(`wrote ${path.relative(ROOT, file)} (${targets.join(', ') || 'no targets'})`);
  }
  return stale > 0 ? 1 : 0;
}

if (import.meta.main) process.exitCode = main();
