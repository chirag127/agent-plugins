// Core-tier targets (Codex, Kilo, Copilot CLI) and the skills-only target.
import type { PluginModel, TargetEmitResult } from '../types.ts';
import { stableJson } from '../util/fs.ts';
import type { PathRoots } from '../util/placeholders.ts';
import { buildAgentsFragment } from './agents-fragment.ts';
import {
  addDrop,
  createContext,
  dropUnsupportedComponents,
  type EmitContext,
  emitScripts,
  emitSkills,
  mapMcpServer,
  mapText,
} from './common.ts';

/** Claude-style { mcpServers } map, used by the Codex and Copilot plugin layouts. */
function claudeStyleMcp(ctx: EmitContext, roots: PathRoots): Record<string, unknown> | undefined {
  if (ctx.model.mcpServers.length === 0) return undefined;
  const servers: Record<string, unknown> = {};
  for (const s of ctx.model.mcpServers) {
    const mm = mapMcpServer(ctx, s, roots);
    if (mm.transport === 'stdio') {
      const entry: Record<string, unknown> = { command: mm.command ?? '', args: mm.args };
      if (mm.cwd) entry.cwd = mm.cwd;
      if (Object.keys(mm.env).length > 0) entry.env = mm.env;
      servers[mm.name] = entry;
    } else {
      addDrop(ctx, 'mcpServers', `${mm.name}: ${mm.transport}`, 'Remote server entry shape is unverified.', 'GUESS');
      const entry: Record<string, unknown> = { url: mm.url ?? '' };
      if (Object.keys(mm.headers).length > 0) entry.headers = mm.headers;
      servers[mm.name] = entry;
    }
  }
  return { mcpServers: servers };
}

export function emitCodex(model: PluginModel): TargetEmitResult {
  const ctx = createContext(model, 'codex', 'dollar');
  const m = model.manifest;
  const roots: PathRoots = { root: '${PLUGIN_ROOT}', data: '${PLUGIN_DATA}', project: '.' };
  dropUnsupportedComponents(ctx);
  emitSkills(ctx, 'skills/', roots);
  const mcp = claudeStyleMcp(ctx, roots);
  if (mcp) ctx.files.set('.mcp.json', stableJson(mcp));

  // Fields from RawPluginManifest in codex-rs/core-plugins/src/manifest.rs [VERIFIED].
  const manifest: Record<string, unknown> = { name: m.name };
  if (m.version) manifest.version = m.version;
  if (m.description) manifest.description = mapText(ctx, m.description, roots);
  if (m.keywords.length > 0) manifest.keywords = m.keywords;
  if (model.skills.length > 0) manifest.skills = './skills';
  if (mcp) manifest.mcpServers = './.mcp.json';
  if (m.displayName) manifest.interface = { displayName: m.displayName };
  ctx.files.set('.codex-plugin/plugin.json', stableJson(manifest));

  ctx.files.set(
    'AGENTS.fragment.md',
    buildAgentsFragment(model, 'Codex', s => mapText(ctx, s, roots)),
  );
  emitScripts(ctx, '', false);
  return { target: 'codex', files: ctx.files, drops: ctx.drops, formatStatus: 'LIKELY', notes: ctx.notes };
}

export function emitKilo(model: PluginModel): TargetEmitResult {
  const ctx = createContext(model, 'kilo', 'opencode');
  const name = model.manifest.name;
  const base = `.kilo/ak/${name}`;
  const roots: PathRoots = { root: base, data: `.kilo/ak-data/${name}`, project: '.' };
  dropUnsupportedComponents(ctx);
  emitSkills(ctx, '.kilo/skills/', roots);

  if (model.mcpServers.length > 0) {
    const servers: Record<string, unknown> = {};
    for (const s of model.mcpServers) {
      const mm = mapMcpServer(ctx, s, roots);
      if (mm.transport === 'stdio') {
        const entry: Record<string, unknown> = {
          type: 'local',
          command: [mm.command ?? '', ...mm.args],
          enabled: true,
        };
        if (Object.keys(mm.env).length > 0) entry.environment = mm.env;
        if (mm.cwd)
          addDrop(ctx, 'mcpServers', `${mm.name}: cwd`, 'Kilo local servers have no documented cwd.', 'LIKELY');
        servers[mm.name] = entry;
      } else if (mm.transport === 'ws') {
        addDrop(ctx, 'mcpServers', `${mm.name}: ws`, 'Kilo remote servers use HTTP or SSE.', 'LIKELY');
      } else {
        const entry: Record<string, unknown> = { type: 'remote', url: mm.url ?? '', enabled: true };
        if (Object.keys(mm.headers).length > 0) entry.headers = mm.headers;
        servers[mm.name] = entry;
      }
    }
    ctx.files.set('.kilo/kilo.json', stableJson({ mcp: servers }));
  }

  ctx.files.set(
    `${base}/AGENTS.fragment.md`,
    buildAgentsFragment(model, 'Kilo', s => mapText(ctx, s, roots)),
  );
  emitScripts(ctx, `${base}/`, false);
  return { target: 'kilo', files: ctx.files, drops: ctx.drops, formatStatus: 'LIKELY', notes: ctx.notes };
}

export function emitCopilot(model: PluginModel): TargetEmitResult {
  const ctx = createContext(model, 'copilot', 'dollar');
  const m = model.manifest;
  const roots: PathRoots = { root: '${PLUGIN_ROOT}', data: '${PLUGIN_DATA}', project: '.' };
  dropUnsupportedComponents(ctx);

  // Legacy CLI plugin manifest: no $schema, so skills/ and .mcp.json load from their default paths [VERIFIED].
  const manifest: Record<string, unknown> = { name: m.name };
  if (m.description) manifest.description = mapText(ctx, m.description, roots).slice(0, 1024);
  if (m.version) manifest.version = m.version;
  if (m.author) manifest.author = m.author;
  if (m.homepage) manifest.homepage = m.homepage;
  if (m.repository) manifest.repository = m.repository;
  if (m.license) manifest.license = m.license;
  if (m.keywords.length > 0) manifest.keywords = m.keywords;
  ctx.files.set('plugin.json', stableJson(manifest));

  emitSkills(ctx, 'skills/', roots);
  const mcp = claudeStyleMcp(ctx, roots);
  if (mcp) ctx.files.set('.mcp.json', stableJson(mcp));
  ctx.files.set(
    'AGENTS.fragment.md',
    buildAgentsFragment(model, 'Copilot CLI', s => mapText(ctx, s, roots)),
  );
  emitScripts(ctx, '', false);
  return { target: 'copilot', files: ctx.files, drops: ctx.drops, formatStatus: 'LIKELY', notes: ctx.notes };
}

export function emitSkillsOnly(model: PluginModel): TargetEmitResult {
  const ctx = createContext(model, 'skills', 'dollar');
  const roots: PathRoots = { root: '.', data: '.', project: '.' };
  dropUnsupportedComponents(ctx);
  emitSkills(ctx, '', roots);
  return { target: 'skills', files: ctx.files, drops: ctx.drops, formatStatus: 'VERIFIED', notes: ctx.notes };
}
