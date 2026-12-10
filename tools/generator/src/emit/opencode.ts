// OpenCode V2 target: project files under .opencode/ plus opencode.json.
import type { AgentEntry, PluginModel, TargetEmitResult } from '../types.ts';
import { formatMarkdownWithFrontmatter } from '../util/frontmatter.ts';
import { stableJson } from '../util/fs.ts';
import type { PathRoots } from '../util/placeholders.ts';
import { buildAgentsFragment } from './agents-fragment.ts';
import {
  addDrop,
  addNote,
  createContext,
  dropUnsupportedComponents,
  emitScripts,
  emitSkills,
  hookCommandLine,
  mapMcpServer,
  mapText,
  parseClaudeMatcher,
} from './common.ts';

const EDIT_TOOLS = ['Edit', 'Write', 'MultiEdit', 'NotebookEdit'];
const SHELL_TOOLS = ['Bash', 'PowerShell'];
const SUBAGENT_TOOLS = ['Agent', 'Task'];
const HOOK_EVENTS = new Set(['PreToolUse', 'PostToolUse', 'SessionStart', 'UserPromptSubmit', 'PreCompact']);

/** Tokens the generated hook plugin replaces with absolute paths at run time. */
export const HOOK_ROOTS: PathRoots = { root: '{ak-root}', data: '{ak-data}', project: '{ak-project}' };

export interface OpencodePermission {
  action: string;
  resource: string;
  effect: 'allow' | 'ask' | 'deny';
}

/** V2 permission rules for a Claude agent's tools and disallowedTools (edit, shell and subagent actions). */
export function agentPermissions(agent: Pick<AgentEntry, 'tools' | 'disallowedTools'>): OpencodePermission[] {
  const allowList = agent.tools.length > 0;
  const lacks = (names: string[]) => allowList && !agent.tools.some(t => names.includes(t));
  const denies = (names: string[]) => agent.disallowedTools.some(t => names.includes(t));
  const rules: OpencodePermission[] = [];
  if (lacks(EDIT_TOOLS) || denies(['Edit', 'Write', 'MultiEdit'])) {
    rules.push({ action: 'edit', resource: '*', effect: 'deny' });
  }
  if (lacks(SHELL_TOOLS) || denies(['Bash'])) rules.push({ action: 'shell', resource: '*', effect: 'deny' });
  if (lacks(SUBAGENT_TOOLS) || denies(SUBAGENT_TOOLS))
    rules.push({ action: 'subagent', resource: '*', effect: 'deny' });
  return rules;
}

export function emitOpencode(model: PluginModel): TargetEmitResult {
  const ctx = createContext(model, 'opencode', 'opencode');
  const name = model.manifest.name;
  const base = `.opencode/ak/${name}`;
  const roots: PathRoots = { root: base, data: `.opencode/ak-data/${name}`, project: '.' };
  // Skills are emitted to .opencode/skills/<id>, not under the plugin copy, so point skill paths there.
  const fixSkillPaths = (s: string) => s.replaceAll(`${base}/skills/`, '.opencode/skills/');
  const map = (s: string) => fixSkillPaths(mapText(ctx, s, roots));
  dropUnsupportedComponents(ctx);
  emitSkills(ctx, '.opencode/skills/', roots, fixSkillPaths);

  for (const skill of model.skills) {
    ctx.files.set(
      `.opencode/commands/${skill.id}.md`,
      formatMarkdownWithFrontmatter(
        { description: map(skill.description) },
        `Load the \`${skill.id}\` skill with the skill tool, then follow it for this request:\n\n$ARGUMENTS`,
      ),
    );
  }
  if (model.skills.length > 0) {
    addNote(ctx, 'Each skill also gets a /<skill-id> command that loads the skill, like a Claude Code skill command.');
  }

  for (const agent of model.agents) {
    const fm: Record<string, unknown> = { description: map(agent.description), mode: 'subagent' };
    const permissions = agentPermissions(agent);
    if (permissions.length > 0) fm.permissions = permissions;
    if (agent.model) {
      addDrop(
        ctx,
        'agents',
        `${agent.id}: model`,
        'OpenCode needs provider/model, not a Claude alias; the agent uses the session model.',
        'VERIFIED',
      );
    }
    ctx.files.set(`.opencode/agents/${agent.id}.md`, formatMarkdownWithFrontmatter(fm, map(agent.body)));
  }

  if (model.mcpServers.length > 0) {
    const servers: Record<string, unknown> = {};
    for (const s of model.mcpServers) {
      const m = mapMcpServer(ctx, s, roots);
      if (m.transport === 'stdio') {
        const entry: Record<string, unknown> = { type: 'local', command: [m.command ?? '', ...m.args] };
        if (m.cwd) entry.cwd = m.cwd;
        entry.environment = { CLAUDE_PLUGIN_ROOT: roots.root, CLAUDE_PLUGIN_DATA: roots.data, ...m.env };
        servers[m.name] = entry;
      } else if (m.transport === 'ws') {
        addDrop(
          ctx,
          'mcpServers',
          `${m.name}: ws`,
          'OpenCode remote servers use HTTP or SSE, not WebSocket.',
          'LIKELY',
        );
      } else {
        const entry: Record<string, unknown> = { type: 'remote', url: m.url ?? '' };
        if (Object.keys(m.headers).length > 0) entry.headers = m.headers;
        servers[m.name] = entry;
      }
    }
    ctx.files.set('opencode.json', stableJson({ $schema: 'https://opencode.ai/config.json', mcp: { servers } }));
  }

  const hookTable: Record<string, Array<{ matcher: unknown; commands: string[] }>> = {};
  for (const [event, groups] of Object.entries(model.hooks)) {
    if (!HOOK_EVENTS.has(event)) {
      addDrop(ctx, 'hooks', event, 'No matching OpenCode plugin hook is mapped.', 'GUESS');
      continue;
    }
    for (const group of groups) {
      const commands: string[] = [];
      for (const handler of group.hooks) {
        const line = hookCommandLine(ctx, handler, HOOK_ROOTS);
        if (line) commands.push(line);
        else addDrop(ctx, 'hooks', `${event}: ${handler.type} hook`, 'Only command hooks are mapped.', 'VERIFIED');
        if (handler.asyncRewake) {
          addDrop(ctx, 'hooks', `${event}: asyncRewake`, 'OpenCode has no rewake on exit code 2.', 'GUESS');
        }
      }
      if (commands.length === 0) continue;
      const list = hookTable[event] ?? [];
      list.push({ matcher: parseClaudeMatcher(group.matcher), commands });
      hookTable[event] = list;
    }
  }
  if (Object.keys(hookTable).length > 0) {
    ctx.files.set(`.opencode/plugins/${name}.js`, opencodeHookPlugin(name, hookTable));
    addNote(ctx, 'Hooks run in the background through a generated OpenCode plugin; they never block a tool call.');
  }

  emitScripts(ctx, `${base}/`);
  // The hook plugin and the MCP entries set CLAUDE_PLUGIN_ROOT and CLAUDE_PLUGIN_DATA, so this drop does not apply.
  ctx.drops = ctx.drops.filter(d => d.component !== 'scripts');
  if (model.scripts.length > 0) {
    addNote(
      ctx,
      'Hooks and local MCP servers get CLAUDE_PLUGIN_ROOT and CLAUDE_PLUGIN_DATA set to the .opencode copy.',
    );
  }
  ctx.files.set(
    `${base}/AGENTS.fragment.md`,
    buildAgentsFragment(model, 'OpenCode', s => map(s)),
  );
  return { target: 'opencode', files: ctx.files, drops: ctx.drops, formatStatus: 'LIKELY', notes: ctx.notes };
}

function opencodeHookPlugin(pluginName: string, table: Record<string, unknown>): string {
  return `// Generated by ak-gen for ${pluginName}. Do not edit by hand.
// Runs the plugin's Claude-style command hooks in the background. It never blocks or changes a tool call.
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const NAME = ${JSON.stringify(pluginName)};
const HOOKS = ${JSON.stringify(table, null, 2)};

// The folder that holds .opencode/, found from this file so hooks work from any subfolder.
const PROJECT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const slash = p => p.replace(/\\\\/g, '/');
const ROOT = slash(path.join(PROJECT_ROOT, '.opencode', 'ak', NAME));
const DATA = slash(path.join(PROJECT_ROOT, '.opencode', 'ak-data', NAME));

// OpenCode V2 tool names to Claude Code tool names, so Claude matchers keep working.
const CLAUDE_NAMES = {
  shell: 'Bash',
  bash: 'Bash',
  edit: 'Edit',
  write: 'Write',
  patch: 'Edit',
  read: 'Read',
  grep: 'Grep',
  glob: 'Glob',
  webfetch: 'WebFetch',
  websearch: 'WebSearch',
  subagent: 'Agent',
  skill: 'Skill',
};

/** Add the Claude Code input field names (file_path, old_string, ...) next to the OpenCode ones. */
function claudeInput(input, cwd) {
  if (!input || typeof input !== 'object') return input;
  const out = { ...input };
  if (typeof input.path === 'string') out.file_path = path.resolve(cwd, input.path);
  if (typeof input.oldString === 'string') out.old_string = input.oldString;
  if (typeof input.newString === 'string') out.new_string = input.newString;
  if (typeof input.replaceAll === 'boolean') out.replace_all = input.replaceAll;
  return out;
}

function matches(matcher, tool) {
  if (matcher.kind === 'all') return true;
  if (matcher.kind === 'list') return matcher.names.includes(tool);
  return new RegExp(matcher.source).test(tool);
}

function run(event, tool, fields, cwd) {
  for (const group of HOOKS[event] ?? []) {
    if (tool !== undefined && !matches(group.matcher, tool)) continue;
    for (const template of group.commands) {
      const command = template
        .replaceAll('{ak-root}', ROOT)
        .replaceAll('{ak-data}', DATA)
        .replaceAll('{ak-project}', slash(cwd));
      try {
        const child = spawn(command, {
          cwd,
          env: { ...process.env, CLAUDE_PLUGIN_ROOT: ROOT, CLAUDE_PLUGIN_DATA: DATA, CLAUDE_PROJECT_DIR: cwd },
          shell: true,
          stdio: ['pipe', 'ignore', 'pipe'],
          windowsHide: true,
        });
        child.on('error', err => console.error(\`[\${NAME}] hook failed to start: \${err.message}\`));
        child.stderr.on('data', d => console.error(\`[\${NAME}] \${String(d).trim()}\`));
        child.stdin.on('error', () => {});
        child.stdin.end(JSON.stringify({ hook_event_name: event, cwd, ...fields }));
      } catch (err) {
        console.error(\`[\${NAME}] hook failed: \${err instanceof Error ? err.message : String(err)}\`);
      }
    }
  }
}

function toolEvent(name, event, cwd) {
  const tool = CLAUDE_NAMES[event.tool] ?? event.tool;
  run(name, tool, { session_id: event.sessionID, tool_name: tool, tool_input: claudeInput(event.input, cwd) }, cwd);
}

export default {
  id: NAME,
  setup: async ctx => {
    // OpenCode also calls setup in contexts without tool hooks (for example the TUI); do nothing there.
    if (typeof ctx?.tool?.hook !== 'function') return async () => {};
    const cwd = ctx.location?.directory ?? process.cwd();
    const registrations = [];
    run('SessionStart', undefined, { source: 'startup' }, cwd);
    if (HOOKS.PreToolUse) {
      registrations.push(await ctx.tool.hook('execute.before', event => toolEvent('PreToolUse', event, cwd)));
    }
    if (HOOKS.PostToolUse) {
      registrations.push(await ctx.tool.hook('execute.after', event => toolEvent('PostToolUse', event, cwd)));
    }
    if (HOOKS.UserPromptSubmit && typeof ctx.session?.hook === 'function') {
      registrations.push(
        await ctx.session.hook('prompt', event =>
          run('UserPromptSubmit', undefined, { session_id: event.sessionID, prompt: event.prompt?.text ?? '' }, cwd),
        ),
      );
    }
    if (HOOKS.PreCompact && typeof ctx.session?.hook === 'function') {
      registrations.push(
        await ctx.session.hook('compaction', event =>
          run('PreCompact', undefined, { session_id: event?.sessionID, trigger: 'auto' }, cwd),
        ),
      );
    }
    return async () => {
      for (const registration of registrations) await registration?.dispose?.();
    };
  },
};
`;
}
