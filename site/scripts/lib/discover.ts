// Reads a Claude Code plugin folder to list what it ships (port of project-pages/src/templates/plugin/discover.ts).
// Hook commands and MCP server commands are never copied to the page.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join, relative } from 'node:path';
import { parse } from 'yaml';
import { splitFrontmatter } from './text.ts';

export interface PluginItem {
  name: string;
  summary: string;
}

export interface DiscoveredPlugin {
  name?: string;
  version?: string;
  description?: string;
  skills: PluginItem[];
  agents: PluginItem[];
  commands: PluginItem[];
  hooks: PluginItem[];
  mcpServers: PluginItem[];
  changelog?: string;
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function oneLine(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const text = value.replace(/\s+/g, ' ').trim();
  return text === '' ? undefined : text;
}

function readJson(file: string): unknown {
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch (error) {
    throw new Error(`Invalid JSON in ${file}: ${(error as Error).message}`);
  }
}

/** Frontmatter fields. Unquoted colons make invalid YAML, so plain "key: value" lines are the fallback. */
function readFrontmatter(file: string): Record<string, unknown> {
  const { data } = splitFrontmatter(readFileSync(file, 'utf8'));
  if (data === undefined) return {};
  try {
    const parsed: unknown = parse(data);
    return isRecord(parsed) ? parsed : {};
  } catch {
    const fields: Record<string, unknown> = {};
    for (const line of data.split(/\r?\n/)) {
      const match = /^([A-Za-z][\w-]*):\s*(.*)$/.exec(line);
      if (match?.[1] && match[2] !== undefined) fields[match[1]] = match[2].replace(/^(["'])(.*)\1$/, '$2');
    }
    return fields;
  }
}

function listMarkdown(dir: string): string[] {
  if (!existsSync(dir) || !statSync(dir).isDirectory()) return [];
  const files: string[] = [];
  for (const entry of readdirSync(dir).sort()) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) files.push(...listMarkdown(full));
    else if (extname(entry).toLowerCase() === '.md') files.push(full);
  }
  return files;
}

const byName = (a: PluginItem, b: PluginItem): number => a.name.localeCompare(b.name);

function markdownItems(dir: string): PluginItem[] {
  return listMarkdown(dir)
    .map((file) => {
      const meta = readFrontmatter(file);
      const fallback = relative(dir, file).replace(/\\/g, '/').replace(/\.md$/i, '').split('/').join(':');
      return { name: oneLine(meta.name) ?? fallback, summary: oneLine(meta.description) ?? '' };
    })
    .sort(byName);
}

function skillItems(root: string): PluginItem[] {
  const dir = join(root, 'skills');
  if (existsSync(dir) && statSync(dir).isDirectory()) {
    const items: PluginItem[] = [];
    for (const entry of readdirSync(dir).sort()) {
      const file = join(dir, entry, 'SKILL.md');
      if (!existsSync(file)) continue;
      const meta = readFrontmatter(file);
      items.push({ name: oneLine(meta.name) ?? entry, summary: oneLine(meta.description) ?? '' });
    }
    return items.sort(byName);
  }
  const single = join(root, 'SKILL.md');
  if (existsSync(single)) {
    const meta = readFrontmatter(single);
    const name = oneLine(meta.name);
    if (name) return [{ name, summary: oneLine(meta.description) ?? '' }];
  }
  return [];
}

function count(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? '' : 's'}`;
}

function hookItems(root: string): PluginItem[] {
  const file = join(root, 'hooks', 'hooks.json');
  if (!existsSync(file)) return [];
  const json = readJson(file);
  const events = isRecord(json) && isRecord(json.hooks) ? json.hooks : {};
  return Object.entries(events)
    .map(([event, groups]) => {
      const list = Array.isArray(groups) ? groups : [];
      const handlers = list.flatMap((group) => (isRecord(group) && Array.isArray(group.hooks) ? group.hooks : []));
      const matchers = list
        .map((group) => (isRecord(group) ? oneLine(group.matcher) : undefined))
        .filter((matcher): matcher is string => matcher !== undefined && matcher !== '*');
      const background = handlers.filter((handler) => isRecord(handler) && handler.async === true).length;
      const parts = [`${count(handlers.length, 'hook')} on this event.`];
      if (matchers.length > 0) parts.push(`Matches: ${matchers.join(', ')}.`);
      if (handlers.length > 0) {
        parts.push(
          background === handlers.length
            ? 'All run in the background.'
            : `${background} of ${handlers.length} run in the background.`,
        );
      }
      return { name: event, summary: parts.join(' ') };
    })
    .sort(byName);
}

function serverItems(servers: Record<string, unknown>): PluginItem[] {
  return Object.entries(servers).map(([name, config]) => {
    const conf = isRecord(config) ? config : {};
    const described = oneLine(conf.description);
    let summary = described ?? 'A local server that Claude Code starts on your computer.';
    if (!described && typeof conf.url === 'string') summary = `A remote server (${oneLine(conf.type) ?? 'http'}).`;
    return { name, summary };
  });
}

function mcpItems(root: string, manifest: Record<string, unknown>): PluginItem[] {
  const items: PluginItem[] = [];
  const file = join(root, '.mcp.json');
  if (existsSync(file)) {
    const json = readJson(file);
    if (isRecord(json)) items.push(...serverItems(isRecord(json.mcpServers) ? json.mcpServers : json));
  }
  if (isRecord(manifest.mcpServers)) items.push(...serverItems(manifest.mcpServers));
  const seen = new Set<string>();
  return items.filter((item) => !seen.has(item.name) && seen.add(item.name)).sort(byName);
}

function changelogText(root: string): string | undefined {
  if (!existsSync(root)) return undefined;
  const entry = readdirSync(root).find((name) => name.toLowerCase() === 'changelog.md');
  return entry ? readFileSync(join(root, entry), 'utf8') : undefined;
}

export function discoverPlugin(root: string): DiscoveredPlugin {
  const manifestFile = join(root, '.claude-plugin', 'plugin.json');
  const json = existsSync(manifestFile) ? readJson(manifestFile) : {};
  const manifest = isRecord(json) ? json : {};
  return {
    name: oneLine(manifest.name),
    version: oneLine(manifest.version),
    description: oneLine(manifest.description),
    skills: skillItems(root),
    agents: markdownItems(join(root, 'agents')),
    commands: markdownItems(join(root, 'commands')),
    hooks: hookItems(root),
    mcpServers: mcpItems(root, manifest),
    changelog: changelogText(root),
  };
}
