// Shared helpers for every target emitter.
import { TARGET_SPECS } from '../capabilities.ts';
import type {
  CapabilityDrop,
  ComponentKey,
  EmitTarget,
  HookHandler,
  McpServerEntry,
  PluginModel,
  VerificationStatus,
} from '../types.ts';
import { COMPONENT_KEYS } from '../types.ts';
import { type EnvStyle, mapPlaceholders, type PathRoots, toEnvVarName } from '../util/placeholders.ts';

export interface EmitContext {
  model: PluginModel;
  target: EmitTarget;
  files: Map<string, string | Buffer>;
  drops: CapabilityDrop[];
  notes: string[];
  envStyle: EnvStyle;
}

export function createContext(model: PluginModel, target: EmitTarget, envStyle: EnvStyle): EmitContext {
  return { model, target, files: new Map(), drops: [], notes: [], envStyle };
}

export function addDrop(
  ctx: EmitContext,
  component: string,
  feature: string,
  reason: string,
  status: VerificationStatus = 'VERIFIED',
): void {
  ctx.drops.push({ target: ctx.target, component, feature, reason, status });
}

export function addNote(ctx: EmitContext, note: string): void {
  if (!ctx.notes.includes(note)) ctx.notes.push(note);
}

/** Map placeholders for this target and record which user settings the text needs. */
export function mapText(ctx: EmitContext, text: string, roots: PathRoots): string {
  const { manifest } = ctx.model;
  const mapped = mapPlaceholders(text, roots, ctx.envStyle, manifest.name, manifest.userConfig);
  for (const key of mapped.referencedConfigKeys) {
    addNote(ctx, `User setting ${key} is read from the environment variable ${toEnvVarName(manifest.name, key)}.`);
  }
  return mapped.text;
}

function isPresent(model: PluginModel, key: ComponentKey): boolean {
  switch (key) {
    case 'skills':
      return model.skills.length > 0;
    case 'agents':
      return model.agents.length > 0;
    case 'hooks':
      return Object.keys(model.hooks).length > 0;
    case 'mcpServers':
      return model.mcpServers.length > 0;
    case 'lspServers':
      return model.lspServers.length > 0;
    case 'workflows':
      return model.workflows.length > 0;
    case 'commands':
      return model.extras.some(e => e.kind === 'command');
    case 'outputStyles':
      return model.extras.some(e => e.kind === 'output-style');
    case 'monitors':
      return model.extras.some(e => e.kind === 'monitor');
    case 'themes':
      return model.extras.some(e => e.kind === 'theme');
    case 'dependencies':
      return model.manifest.dependencies.length > 0;
    case 'userConfig':
      return Object.keys(model.manifest.userConfig).length > 0;
  }
}

/** Log every component the plugin has but the target cannot express. */
export function dropUnsupportedComponents(ctx: EmitContext): void {
  const spec = TARGET_SPECS[ctx.target];
  for (const key of COMPONENT_KEYS) {
    if (!isPresent(ctx.model, key)) continue;
    const s = spec.supported[key];
    if (!s.supported) addDrop(ctx, key, 'all', s.note, s.status);
  }
}

/** Copy every skill folder under prefix, mapping placeholders in SKILL.md and text assets. */
export function emitSkills(
  ctx: EmitContext,
  prefix: string,
  roots: PathRoots,
  rewrite: (text: string) => string = s => s,
): void {
  const map = (text: string) => rewrite(mapText(ctx, text, roots));
  for (const skill of ctx.model.skills) {
    if (/\$\{?CLAUDE_PLUGIN_ROOT/.test(skill.rawContent) && ctx.target === 'skills') {
      addDrop(
        ctx,
        'skills',
        `${skill.id}: plugin files`,
        'The skill points at plugin files, which are not copied in the skills-only target.',
      );
    }
    ctx.files.set(`${prefix}${skill.id}/SKILL.md`, map(skill.rawContent));
    for (const asset of skill.assets) {
      const text = asText(asset.content);
      ctx.files.set(`${prefix}${skill.id}/${asset.relPath}`, text === undefined ? asset.content : map(text));
    }
  }
}

/** Copy runtime files (scripts, hook scripts, server sources) unchanged under prefix. */
export function emitScripts(ctx: EmitContext, prefix: string, includeHookScripts: boolean = true): void {
  const scripts = includeHookScripts
    ? ctx.model.scripts
    : ctx.model.scripts.filter(a => !a.relPath.startsWith('hooks/'));
  for (const asset of scripts) {
    ctx.files.set(`${prefix}${asset.relPath}`, asset.content);
  }
  if (scripts.some(a => /CLAUDE_PLUGIN_(ROOT|DATA|OPTION_)/.test(asText(a.content) ?? ''))) {
    addDrop(
      ctx,
      'scripts',
      'CLAUDE_PLUGIN_* environment',
      'A runtime script reads CLAUDE_PLUGIN_* variables, which this target does not set. The script must fall back on its own.',
      'LIKELY',
    );
  }
}

/** Return UTF-8 text for a buffer that has no NUL byte, else undefined (binary). */
export function asText(content: Buffer): string | undefined {
  if (content.includes(0)) return undefined;
  return content.toString('utf8');
}

export interface MappedMcpServer {
  name: string;
  transport: McpServerEntry['transport'];
  command?: string;
  args: string[];
  cwd?: string;
  env: Record<string, string>;
  url?: string;
  headers: Record<string, string>;
  configKeys: string[];
}

/** Map one MCP server for a target. headersHelper is dropped: other targets have no equivalent. */
export function mapMcpServer(ctx: EmitContext, server: McpServerEntry, roots: PathRoots): MappedMcpServer {
  const { manifest } = ctx.model;
  const keys = new Set<string>();
  const map = (s: string) => {
    const m = mapPlaceholders(s, roots, ctx.envStyle, manifest.name, manifest.userConfig);
    for (const k of m.referencedConfigKeys) keys.add(k);
    return m.text;
  };
  if (server.headersHelper) {
    addDrop(ctx, 'mcpServers', `${server.name}: headersHelper`, 'No dynamic header helper in this target.', 'LIKELY');
  }
  const env = Object.fromEntries(Object.entries(server.env ?? {}).map(([k, v]) => [k, map(v)]));
  const headers = Object.fromEntries(Object.entries(server.headers ?? {}).map(([k, v]) => [k, map(v)]));
  const mapped: MappedMcpServer = {
    name: server.name,
    transport: server.transport,
    command: server.command === undefined ? undefined : map(server.command),
    args: (server.args ?? []).map(map),
    cwd: server.cwd === undefined ? undefined : map(server.cwd),
    env,
    url: server.url === undefined ? undefined : map(server.url),
    headers,
    configKeys: [...keys].sort(),
  };
  for (const key of mapped.configKeys) {
    addNote(ctx, `User setting ${key} is read from the environment variable ${toEnvVarName(manifest.name, key)}.`);
  }
  return mapped;
}

/** Quote one argument for a POSIX-style shell command line. */
export function shellQuote(arg: string): string {
  return /^[A-Za-z0-9_./:=@%+,-]+$/.test(arg) ? arg : `"${arg.replace(/(["\\$`])/g, '\\$1')}"`;
}

/** One shell command line for a hook handler (exec form is joined; shell form is kept). */
export function hookCommandLine(ctx: EmitContext, handler: HookHandler, roots: PathRoots): string | undefined {
  if (handler.type !== 'command' || !handler.command) return undefined;
  const command = mapText(ctx, handler.command, roots);
  if (!handler.args) return command;
  return [command, ...handler.args.map(a => mapText(ctx, a, roots))].map(shellQuote).join(' ');
}

export type MatcherParts = { kind: 'all' } | { kind: 'list'; names: string[] } | { kind: 'regex'; source: string };

/** Parse a Claude Code matcher using its documented rules (exact list, or an unanchored regex). */
export function parseClaudeMatcher(matcher: string | undefined): MatcherParts {
  const m = (matcher ?? '').trim();
  if (m === '' || m === '*') return { kind: 'all' };
  if (/^[A-Za-z0-9_\- ,|]+$/.test(m)) {
    return {
      kind: 'list',
      names: m
        .split(/[|,]/)
        .map(s => s.trim())
        .filter(Boolean),
    };
  }
  return { kind: 'regex', source: m };
}
