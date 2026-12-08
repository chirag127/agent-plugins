// Google Antigravity CLI (agy) target: its own plugin.json, skills, agents, rules, hooks.json and mcp_config.json.
// Shapes were checked with `agy plugin validate --strict --json` probe runs.
import type { HookHandler, PluginModel, TargetEmitResult } from '../types.ts';
import { formatMarkdownWithFrontmatter } from '../util/frontmatter.ts';
import { stableJson } from '../util/fs.ts';
import { type PathRoots, toEnvVarName } from '../util/placeholders.ts';
import { buildAgentsFragment } from './agents-fragment.ts';
import {
  addDrop,
  addNote,
  createContext,
  dropUnsupportedComponents,
  type EmitContext,
  emitScripts,
  emitSkills,
  hookCommandLine,
  mapMcpServer,
  mapText,
  parseClaudeMatcher,
} from './common.ts';

/** Claude Code tool names to Antigravity tool names [LIKELY: the validator names these as the replacements]. */
export const AGY_TOOL_NAMES: Record<string, string[]> = {
  Read: ['view_file'],
  Write: ['write_to_file'],
  Edit: ['replace_file_content', 'multi_replace_file_content'],
  MultiEdit: ['multi_replace_file_content'],
  Bash: ['run_command'],
  Grep: ['grep_search'],
  Glob: ['find_by_name'],
};

/** Events that take matcher groups, and events that take a flat handler list [VERIFIED by validator]. */
const MATCHER_EVENTS = new Set(['PreToolUse', 'PostToolUse']);
const FLAT_EVENTS = new Set(['SessionStart', 'Stop']);

function mapAgyMatcher(ctx: EmitContext, event: string, matcher: string | undefined): string | null | undefined {
  const parts = parseClaudeMatcher(matcher);
  if (parts.kind === 'all') return undefined;
  if (parts.kind === 'regex') {
    addDrop(
      ctx,
      'hooks',
      `${event}: matcher ${parts.source}`,
      'Regex matcher copied as is. Claude tool names in it may not match Antigravity tools.',
      'GUESS',
    );
    return parts.source;
  }
  const names: string[] = [];
  for (const name of parts.names) {
    const mapped = AGY_TOOL_NAMES[name];
    if (mapped) names.push(...mapped);
    else
      addDrop(ctx, 'hooks', `${event}: matcher ${name}`, 'No known Antigravity tool for this Claude tool.', 'LIKELY');
  }
  if (names.length === 0) return null;
  return [...new Set(names)].join('|');
}

function agyHandler(
  ctx: EmitContext,
  event: string,
  handler: HookHandler,
  roots: PathRoots,
): Record<string, unknown> | undefined {
  const command = hookCommandLine(ctx, handler, roots);
  if (!command) {
    addDrop(ctx, 'hooks', `${event}: ${handler.type} hook`, 'Only command hooks are mapped.');
    return undefined;
  }
  if (handler.asyncRewake) {
    addDrop(
      ctx,
      'hooks',
      `${event}: asyncRewake`,
      'Antigravity has no rewake on exit code 2. The hook still runs in the background.',
      'LIKELY',
    );
  }
  const out: Record<string, unknown> = { type: 'command', command, async: true };
  if (handler.timeout !== undefined) out.timeout = handler.timeout;
  return out;
}

export function emitAgy(model: PluginModel): TargetEmitResult {
  const ctx = createContext(model, 'agy', 'dollar');
  const m = model.manifest;
  const roots: PathRoots = { root: '${PLUGIN_ROOT}', data: '${PLUGIN_DATA}', project: '.' };
  // Hook commands run in the plugin folder; older agy versions do not set ${PLUGIN_ROOT} for hooks [VERIFIED].
  const hookRoots: PathRoots = { root: '.', data: '${PLUGIN_DATA}', project: '.' };
  dropUnsupportedComponents(ctx);

  const manifest: Record<string, unknown> = {
    $schema: 'https://antigravity.google/schemas/v1/plugin.json',
    name: m.name,
  };
  if (m.displayName) manifest.displayName = m.displayName;
  if (m.version) manifest.version = m.version;
  if (m.description) manifest.description = mapText(ctx, m.description, roots);
  if (m.author) manifest.author = m.author;
  if (m.homepage) manifest.homepage = m.homepage;
  if (m.repository) manifest.repository = m.repository;
  if (m.license) manifest.license = m.license;
  if (m.keywords.length > 0) manifest.keywords = m.keywords;
  ctx.files.set('plugin.json', stableJson(manifest));

  emitSkills(ctx, 'skills/', roots);

  for (const agent of model.agents) {
    const fileId = agent.id.replaceAll('/', '-');
    const fm: Record<string, unknown> = { name: fileId, description: mapText(ctx, agent.description, roots) };
    const tools: string[] = [];
    for (const tool of agent.tools) {
      const mapped = AGY_TOOL_NAMES[tool];
      if (mapped) tools.push(...mapped);
      else
        addDrop(
          ctx,
          'agents',
          `${agent.id}: tool ${tool}`,
          'No known Antigravity tool for this Claude tool.',
          'LIKELY',
        );
    }
    if (tools.length > 0) fm.tools = [...new Set(tools)];
    if (agent.model) {
      addDrop(
        ctx,
        'agents',
        `${agent.id}: model`,
        'Claude model aliases are not valid Antigravity model tiers.',
        'VERIFIED',
      );
    }
    if (agent.color) addDrop(ctx, 'agents', `${agent.id}: color`, 'Agent color is not mapped.', 'GUESS');
    ctx.files.set(`agents/${fileId}.md`, formatMarkdownWithFrontmatter(fm, mapText(ctx, agent.body, roots)));
  }

  const hookMap: Record<string, unknown[]> = {};
  for (const [event, groups] of Object.entries(model.hooks)) {
    if (MATCHER_EVENTS.has(event)) {
      for (const group of groups) {
        const matcher = mapAgyMatcher(ctx, event, group.matcher);
        if (matcher === null) continue;
        const handlers = group.hooks
          .map(h => agyHandler(ctx, event, h, hookRoots))
          .filter((h): h is Record<string, unknown> => h !== undefined);
        if (handlers.length === 0) continue;
        const entry: Record<string, unknown> = matcher === undefined ? {} : { matcher };
        entry.hooks = handlers;
        hookMap[event] = [...(hookMap[event] ?? []), entry];
      }
    } else if (FLAT_EVENTS.has(event)) {
      for (const group of groups) {
        const matcher = (group.matcher ?? '').trim();
        if (matcher !== '' && matcher !== '*') {
          addDrop(ctx, 'hooks', `${event}: matcher ${matcher}`, 'This Antigravity event takes no matcher.', 'VERIFIED');
        }
        for (const h of group.hooks) {
          const handler = agyHandler(ctx, event, h, hookRoots);
          if (handler) hookMap[event] = [...(hookMap[event] ?? []), handler];
        }
      }
    } else {
      addDrop(
        ctx,
        'hooks',
        event,
        'Antigravity hook events are SessionStart, PreInvocation, PostInvocation, Stop, PreToolUse and PostToolUse.',
        'VERIFIED',
      );
    }
  }
  if (Object.keys(hookMap).length > 0) {
    ctx.files.set('hooks.json', stableJson({ [m.name]: hookMap }));
    addNote(ctx, 'Hook commands run in the plugin folder and stay async.');
    addNote(ctx, 'Hook scripts get the Antigravity JSON payload on stdin, which may differ from Claude Code [GUESS].');
  }

  if (model.mcpServers.length > 0) {
    const servers: Record<string, unknown> = {};
    for (const s of model.mcpServers) {
      const mm = mapMcpServer(ctx, s, roots);
      let entry: Record<string, unknown>;
      if (mm.transport === 'stdio') {
        entry = { command: mm.command ?? '', args: mm.args };
        if (mm.cwd) entry.cwd = mm.cwd;
        if (Object.keys(mm.env).length > 0) entry.env = mm.env;
      } else if (mm.transport === 'ws') {
        addDrop(ctx, 'mcpServers', `${mm.name}: ws`, 'WebSocket servers are not mapped.', 'GUESS');
        continue;
      } else {
        entry = { url: mm.url ?? '' };
        if (Object.keys(mm.headers).length > 0) entry.headers = mm.headers;
      }
      if (mm.configKeys.length > 0) {
        entry.variables = mm.configKeys.map(key => {
          const opt = m.userConfig[key];
          return {
            name: toEnvVarName(m.name, key),
            title: opt?.title ?? key,
            description: opt?.description || opt?.title || key,
          };
        });
      }
      servers[mm.name] = entry;
    }
    ctx.files.set('mcp_config.json', stableJson({ mcpServers: servers }));
  }

  ctx.files.set(
    'rules/AGENTS.md',
    buildAgentsFragment(model, 'Antigravity', s => mapText(ctx, s, roots)),
  );
  emitScripts(ctx, '');
  return { target: 'agy', files: ctx.files, drops: ctx.drops, formatStatus: 'VERIFIED', notes: ctx.notes };
}
