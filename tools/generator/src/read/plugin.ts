// Reads a Claude Code plugin directory into the neutral PluginModel.
import fs from 'node:fs';
import path from 'node:path';
import type {
  AgentEntry,
  ExtraComponent,
  HookEventMap,
  HookHandler,
  HookMatcherGroup,
  LspServerEntry,
  McpServerEntry,
  PluginAuthor,
  PluginDependency,
  PluginManifest,
  PluginModel,
  RelativeAsset,
  SkillEntry,
  UserConfigOption,
  WorkflowEntry,
} from '../types.ts';
import { parseFrontmatter, parseToolList } from '../util/frontmatter.ts';
import { readAssetsInDir, resolveContained, toPosix, walkFilesSorted } from '../util/fs.ts';

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function readJsonFile(filePath: string): unknown {
  const raw = fs.readFileSync(filePath, 'utf8');
  return JSON.parse(raw) as unknown;
}

function normalizePathArray(value: unknown): string[] {
  if (typeof value === 'string') return [value];
  if (Array.isArray(value)) return value.filter((item): item is string => typeof item === 'string');
  return [];
}

function parseAuthor(raw: unknown): PluginAuthor | undefined {
  if (!isRecord(raw) || typeof raw.name !== 'string') return undefined;
  return {
    name: raw.name,
    email: typeof raw.email === 'string' ? raw.email : undefined,
    url: typeof raw.url === 'string' ? raw.url : undefined,
  };
}

function parseDependencies(raw: unknown): PluginDependency[] {
  if (!Array.isArray(raw)) return [];
  const deps: PluginDependency[] = [];
  for (const entry of raw) {
    if (typeof entry === 'string') {
      const [name, marketplace] = entry.split('@');
      if (name) deps.push({ name, marketplace });
    } else if (isRecord(entry) && typeof entry.name === 'string') {
      deps.push({
        name: entry.name,
        marketplace: typeof entry.marketplace === 'string' ? entry.marketplace : undefined,
        version: typeof entry.version === 'string' ? entry.version : undefined,
      });
    }
  }
  return deps;
}

function parseUserConfig(raw: unknown): Record<string, UserConfigOption> {
  if (!isRecord(raw)) return {};
  const result: Record<string, UserConfigOption> = {};
  for (const key of Object.keys(raw).sort()) {
    const val = raw[key];
    if (!isRecord(val)) continue;
    const type = val.type;
    if (type !== 'string' && type !== 'number' && type !== 'boolean' && type !== 'directory' && type !== 'file') {
      continue;
    }
    result[key] = {
      key,
      type,
      title: typeof val.title === 'string' ? val.title : key,
      description: typeof val.description === 'string' ? val.description : '',
      required: typeof val.required === 'boolean' ? val.required : undefined,
      default:
        typeof val.default === 'string' ||
        typeof val.default === 'number' ||
        typeof val.default === 'boolean' ||
        (Array.isArray(val.default) && val.default.every(item => typeof item === 'string'))
          ? (val.default as string | number | boolean | string[])
          : undefined,
      options: Array.isArray(val.options) ? val.options.map(String) : undefined,
      multiple: typeof val.multiple === 'boolean' ? val.multiple : undefined,
      sensitive: typeof val.sensitive === 'boolean' ? val.sensitive : undefined,
      min: typeof val.min === 'number' ? val.min : undefined,
      max: typeof val.max === 'number' ? val.max : undefined,
    };
  }
  return result;
}

function parseManifest(rootDir: string, warnings: string[]): PluginManifest {
  const manifestPath = path.join(rootDir, '.claude-plugin', 'plugin.json');
  const fallbackName = path.basename(rootDir);
  if (!fs.existsSync(manifestPath)) {
    warnings.push('No .claude-plugin/plugin.json found; falling back to directory name.');
    return {
      name: fallbackName,
      keywords: [],
      dependencies: [],
      userConfig: {},
      raw: {},
    };
  }
  const parsed = readJsonFile(manifestPath);
  if (!isRecord(parsed)) {
    throw new Error(`Manifest must be a JSON object: ${manifestPath}`);
  }
  const name = typeof parsed.name === 'string' && parsed.name.trim() ? parsed.name.trim() : fallbackName;
  const engines = isRecord(parsed.engines)
    ? Object.fromEntries(
        Object.entries(parsed.engines)
          .filter(([, v]) => typeof v === 'string')
          .map(([k, v]) => [k, String(v)]),
      )
    : undefined;

  return {
    name,
    displayName: typeof parsed.displayName === 'string' ? parsed.displayName : undefined,
    version: typeof parsed.version === 'string' ? parsed.version : undefined,
    description: typeof parsed.description === 'string' ? parsed.description : undefined,
    author: parseAuthor(parsed.author),
    homepage: typeof parsed.homepage === 'string' ? parsed.homepage : undefined,
    repository: typeof parsed.repository === 'string' ? parsed.repository : undefined,
    license: typeof parsed.license === 'string' ? parsed.license : undefined,
    keywords: Array.isArray(parsed.keywords) ? parsed.keywords.map(String) : [],
    engines,
    dependencies: parseDependencies(parsed.dependencies),
    userConfig: parseUserConfig(parsed.userConfig),
    raw: parsed,
  };
}

function readSkillDir(skillDir: string, id: string, rootDir: string): SkillEntry {
  const skillFile = path.join(skillDir, 'SKILL.md');
  const rawContent = fs.readFileSync(skillFile, 'utf8').replace(/\r\n/g, '\n');
  const { frontmatter, body } = parseFrontmatter(rawContent);
  const name = typeof frontmatter.name === 'string' && frontmatter.name.trim() ? frontmatter.name.trim() : id;
  const description = typeof frontmatter.description === 'string' ? frontmatter.description.trim() : '';
  const assets = readAssetsInDir(skillDir, new Set(['SKILL.md']));
  return {
    id,
    name,
    description,
    frontmatter,
    body,
    rawContent,
    sourcePath: toPosix(path.relative(rootDir, skillFile)),
    assets,
  };
}

function readSkills(rootDir: string, manifest: PluginManifest): SkillEntry[] {
  const dirsToScan: string[] = [];
  const defaultSkills = path.join(rootDir, 'skills');
  if (fs.existsSync(defaultSkills) && fs.statSync(defaultSkills).isDirectory()) {
    dirsToScan.push(defaultSkills);
  }
  for (const extra of normalizePathArray(manifest.raw.skills)) {
    const resolved = resolveContained(rootDir, extra);
    if (fs.existsSync(resolved) && fs.statSync(resolved).isDirectory()) {
      dirsToScan.push(resolved);
    }
  }

  const byId = new Map<string, SkillEntry>();
  for (const dir of dirsToScan) {
    const directSkill = path.join(dir, 'SKILL.md');
    if (fs.existsSync(directSkill) && fs.statSync(directSkill).isFile()) {
      const id = path.basename(dir) === path.basename(rootDir) ? manifest.name : path.basename(dir);
      byId.set(id, readSkillDir(dir, id, rootDir));
      continue;
    }
    const entries = fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      if (!entry.isDirectory() || entry.name.startsWith('.')) continue;
      const candidate = path.join(dir, entry.name);
      if (fs.existsSync(path.join(candidate, 'SKILL.md'))) {
        byId.set(entry.name, readSkillDir(candidate, entry.name, rootDir));
      }
    }
  }

  // Fallback: single root SKILL.md when no skills/ dir and no skills key exist.
  if (byId.size === 0 && !manifest.raw.skills && fs.existsSync(path.join(rootDir, 'SKILL.md'))) {
    byId.set(manifest.name, readSkillDir(rootDir, manifest.name, rootDir));
  }

  return [...byId.values()].sort((a, b) => a.id.localeCompare(b.id));
}

function readAgentFile(filePath: string, id: string, rootDir: string): AgentEntry {
  const rawContent = fs.readFileSync(filePath, 'utf8').replace(/\r\n/g, '\n');
  const { frontmatter, body } = parseFrontmatter(rawContent);
  const name = typeof frontmatter.name === 'string' && frontmatter.name.trim() ? frontmatter.name.trim() : id;
  const description = typeof frontmatter.description === 'string' ? frontmatter.description.trim() : '';
  const tools = parseToolList(frontmatter.tools ?? frontmatter['allowed-tools']);
  const disallowedTools = parseToolList(frontmatter.disallowedTools ?? frontmatter['disallowed-tools']);
  const model = typeof frontmatter.model === 'string' ? frontmatter.model.trim() : undefined;
  const color = typeof frontmatter.color === 'string' ? frontmatter.color.trim() : undefined;
  return {
    id,
    name,
    description,
    tools,
    disallowedTools,
    model,
    color,
    frontmatter,
    body,
    sourcePath: toPosix(path.relative(rootDir, filePath)),
  };
}

function readAgents(rootDir: string, manifest: PluginManifest): AgentEntry[] {
  const byId = new Map<string, AgentEntry>();
  const declared = normalizePathArray(manifest.raw.agents);
  if (declared.length > 0) {
    for (const rel of declared) {
      const full = resolveContained(rootDir, rel);
      if (fs.existsSync(full) && fs.statSync(full).isFile() && full.endsWith('.md')) {
        const id = path.basename(full, '.md');
        byId.set(id, readAgentFile(full, id, rootDir));
      }
    }
  } else {
    const defaultDir = path.join(rootDir, 'agents');
    if (fs.existsSync(defaultDir) && fs.statSync(defaultDir).isDirectory()) {
      for (const rel of walkFilesSorted(defaultDir)) {
        if (!rel.endsWith('.md')) continue;
        const id = rel.slice(0, -3);
        byId.set(id, readAgentFile(path.join(defaultDir, rel), id, rootDir));
      }
    }
  }
  return [...byId.values()].sort((a, b) => a.id.localeCompare(b.id));
}

function parseHookHandler(raw: unknown): HookHandler | undefined {
  if (!isRecord(raw) || typeof raw.type !== 'string') return undefined;
  return {
    type: raw.type,
    command: typeof raw.command === 'string' ? raw.command : undefined,
    args: Array.isArray(raw.args) ? raw.args.map(String) : undefined,
    shell: typeof raw.shell === 'string' ? raw.shell : undefined,
    async: typeof raw.async === 'boolean' ? raw.async : undefined,
    asyncRewake: typeof raw.asyncRewake === 'boolean' ? raw.asyncRewake : undefined,
    timeout: typeof raw.timeout === 'number' ? raw.timeout : undefined,
    statusMessage: typeof raw.statusMessage === 'string' ? raw.statusMessage : undefined,
    raw,
  };
}

function mergeHookEventMap(target: HookEventMap, source: Record<string, unknown>): void {
  for (const [eventName, groups] of Object.entries(source)) {
    if (!Array.isArray(groups)) continue;
    const parsedGroups: HookMatcherGroup[] = [];
    for (const group of groups) {
      if (!isRecord(group) || !Array.isArray(group.hooks)) continue;
      const handlers = group.hooks.map(parseHookHandler).filter((h): h is HookHandler => h !== undefined);
      if (handlers.length === 0) continue;
      parsedGroups.push({
        matcher: typeof group.matcher === 'string' ? group.matcher : undefined,
        hooks: handlers,
      });
    }
    if (parsedGroups.length > 0) {
      target[eventName] = [...(target[eventName] ?? []), ...parsedGroups];
    }
  }
}

function readHooks(rootDir: string, manifest: PluginManifest, warnings: string[]): HookEventMap {
  const result: HookEventMap = {};
  const defaultHooks = path.join(rootDir, 'hooks', 'hooks.json');
  if (fs.existsSync(defaultHooks)) {
    const parsed = readJsonFile(defaultHooks);
    if (isRecord(parsed) && isRecord(parsed.hooks)) {
      mergeHookEventMap(result, parsed.hooks);
    } else {
      warnings.push('hooks/hooks.json is missing a top-level "hooks" wrapper object.');
    }
  }

  const declared = manifest.raw.hooks;
  const items = Array.isArray(declared) ? declared : declared !== undefined ? [declared] : [];
  for (const item of items) {
    if (typeof item === 'string') {
      const full = resolveContained(rootDir, item);
      if (fs.existsSync(full)) {
        const parsed = readJsonFile(full);
        if (isRecord(parsed) && isRecord(parsed.hooks)) {
          mergeHookEventMap(result, parsed.hooks);
        } else {
          warnings.push(`Hook file ${item} is missing a top-level "hooks" wrapper object.`);
        }
      }
    } else if (isRecord(item)) {
      const eventMap = isRecord(item.hooks) ? item.hooks : item;
      mergeHookEventMap(result, eventMap);
    }
  }

  return result;
}

function parseMcpServerMap(mapObj: Record<string, unknown>, into: Map<string, McpServerEntry>): void {
  for (const [name, value] of Object.entries(mapObj)) {
    if (!isRecord(value)) continue;
    let transport: McpServerEntry['transport'] = 'stdio';
    if (value.type === 'http' || value.type === 'streamable-http') transport = 'http';
    else if (value.type === 'sse') transport = 'sse';
    else if (value.type === 'ws') transport = 'ws';
    else if (typeof value.url === 'string' && !value.command) transport = 'http';

    const env = isRecord(value.env)
      ? Object.fromEntries(Object.entries(value.env).map(([k, v]) => [k, String(v)]))
      : undefined;
    const headers = isRecord(value.headers)
      ? Object.fromEntries(Object.entries(value.headers).map(([k, v]) => [k, String(v)]))
      : undefined;

    into.set(name, {
      name,
      transport,
      command: typeof value.command === 'string' ? value.command : undefined,
      args: Array.isArray(value.args) ? value.args.map(String) : undefined,
      cwd: typeof value.cwd === 'string' ? value.cwd : undefined,
      env,
      url: typeof value.url === 'string' ? value.url : undefined,
      headers,
      headersHelper: typeof value.headersHelper === 'string' ? value.headersHelper : undefined,
      raw: value,
    });
  }
}

function readMcpServers(rootDir: string, manifest: PluginManifest): McpServerEntry[] {
  const byName = new Map<string, McpServerEntry>();
  const defaultMcp = path.join(rootDir, '.mcp.json');
  if (fs.existsSync(defaultMcp)) {
    const parsed = readJsonFile(defaultMcp);
    if (isRecord(parsed)) {
      const mapObj = isRecord(parsed.mcpServers) ? parsed.mcpServers : parsed;
      parseMcpServerMap(mapObj, byName);
    }
  }

  const declared = manifest.raw.mcpServers;
  const items = Array.isArray(declared) ? declared : declared !== undefined ? [declared] : [];
  for (const item of items) {
    if (typeof item === 'string') {
      if (item.startsWith('https://') || item.endsWith('.mcpb') || item.endsWith('.dxt')) {
        continue;
      }
      const full = resolveContained(rootDir, item);
      if (fs.existsSync(full)) {
        const parsed = readJsonFile(full);
        if (isRecord(parsed)) {
          const mapObj = isRecord(parsed.mcpServers) ? parsed.mcpServers : parsed;
          parseMcpServerMap(mapObj, byName);
        }
      }
    } else if (isRecord(item)) {
      const mapObj = isRecord(item.mcpServers) ? item.mcpServers : item;
      parseMcpServerMap(mapObj, byName);
    }
  }

  return [...byName.values()].sort((a, b) => a.name.localeCompare(b.name));
}

function parseLspServerMap(mapObj: Record<string, unknown>, into: Map<string, LspServerEntry>): void {
  for (const [name, value] of Object.entries(mapObj)) {
    if (!isRecord(value) || typeof value.command !== 'string' || !isRecord(value.extensionToLanguage)) {
      continue;
    }
    const extensionToLanguage = Object.fromEntries(
      Object.entries(value.extensionToLanguage).map(([k, v]) => [k, String(v)]),
    );
    const env = isRecord(value.env)
      ? Object.fromEntries(Object.entries(value.env).map(([k, v]) => [k, String(v)]))
      : undefined;
    into.set(name, {
      name,
      command: value.command,
      args: Array.isArray(value.args) ? value.args.map(String) : undefined,
      extensionToLanguage,
      env,
      raw: value,
    });
  }
}

function readLspServers(rootDir: string, manifest: PluginManifest): LspServerEntry[] {
  const byName = new Map<string, LspServerEntry>();
  const defaultLsp = path.join(rootDir, '.lsp.json');
  if (fs.existsSync(defaultLsp)) {
    const parsed = readJsonFile(defaultLsp);
    if (isRecord(parsed)) {
      parseLspServerMap(parsed, byName);
    }
  }

  const declared = manifest.raw.lspServers;
  const items = Array.isArray(declared) ? declared : declared !== undefined ? [declared] : [];
  for (const item of items) {
    if (typeof item === 'string') {
      const full = resolveContained(rootDir, item);
      if (fs.existsSync(full)) {
        const parsed = readJsonFile(full);
        if (isRecord(parsed)) parseLspServerMap(parsed, byName);
      }
    } else if (isRecord(item)) {
      parseLspServerMap(item, byName);
    }
  }
  return [...byName.values()].sort((a, b) => a.name.localeCompare(b.name));
}

function readWorkflows(rootDir: string, manifest: PluginManifest): WorkflowEntry[] {
  const workflows: WorkflowEntry[] = [];
  const declared = normalizePathArray(manifest.raw.workflows);
  const dirs =
    declared.length > 0 ? declared.map(p => resolveContained(rootDir, p)) : [path.join(rootDir, 'workflows')];

  for (const entryPath of dirs) {
    if (!fs.existsSync(entryPath)) continue;
    const stat = fs.statSync(entryPath);
    if (stat.isFile() && entryPath.endsWith('.js')) {
      workflows.push({
        name: path.basename(entryPath, '.js'),
        relPath: toPosix(path.relative(rootDir, entryPath)),
        content: fs.readFileSync(entryPath, 'utf8').replace(/\r\n/g, '\n'),
      });
    } else if (stat.isDirectory()) {
      for (const rel of walkFilesSorted(entryPath)) {
        if (!rel.endsWith('.js')) continue;
        const full = path.join(entryPath, rel);
        workflows.push({
          name: path.basename(rel, '.js'),
          relPath: toPosix(path.relative(rootDir, full)),
          content: fs.readFileSync(full, 'utf8').replace(/\r\n/g, '\n'),
        });
      }
    }
  }
  return workflows.sort((a, b) => a.name.localeCompare(b.name));
}

function readExtras(rootDir: string): ExtraComponent[] {
  const extras: ExtraComponent[] = [];
  const folders: Array<{ dir: string; kind: ExtraComponent['kind']; ext?: string }> = [
    { dir: 'commands', kind: 'command', ext: '.md' },
    { dir: 'output-styles', kind: 'output-style', ext: '.md' },
    { dir: 'themes', kind: 'theme', ext: '.json' },
  ];
  for (const { dir, kind, ext } of folders) {
    const fullDir = path.join(rootDir, dir);
    if (!fs.existsSync(fullDir) || !fs.statSync(fullDir).isDirectory()) continue;
    for (const rel of walkFilesSorted(fullDir)) {
      if (ext && !rel.endsWith(ext)) continue;
      extras.push({
        kind,
        name: path.basename(rel, ext),
        relPath: toPosix(path.join(dir, rel)),
      });
    }
  }
  const monitorsFile = path.join(rootDir, 'monitors', 'monitors.json');
  if (fs.existsSync(monitorsFile)) {
    extras.push({ kind: 'monitor', name: 'monitors', relPath: 'monitors/monitors.json' });
  }
  return extras;
}

/** Folders under src/ that hold inline-only sources; they are not runtime files. */
const INLINE_ONLY_SRC = new Set(['workflows', 'fragments']);

function readSharedScripts(rootDir: string): RelativeAsset[] {
  const assets: RelativeAsset[] = [];
  const scriptDirs = ['scripts', 'hooks/scripts', 'src'];
  for (const relDir of scriptDirs) {
    const fullDir = path.join(rootDir, relDir);
    if (!fs.existsSync(fullDir) || !fs.statSync(fullDir).isDirectory()) continue;
    for (const asset of readAssetsInDir(fullDir)) {
      if (relDir === 'src' && INLINE_ONLY_SRC.has(asset.relPath.split('/')[0] ?? '')) continue;
      assets.push({ relPath: `${relDir}/${asset.relPath}`, content: asset.content });
    }
  }
  const pkg = path.join(rootDir, 'package.json');
  if (fs.existsSync(pkg)) {
    assets.push({ relPath: 'package.json', content: fs.readFileSync(pkg) });
  }
  return assets.sort((a, b) => a.relPath.localeCompare(b.relPath));
}

/** Read a Claude Code plugin folder into a normalized PluginModel. */
export function readClaudePlugin(pluginRootDir: string): PluginModel {
  const rootDir = path.resolve(pluginRootDir);
  if (!fs.existsSync(rootDir) || !fs.statSync(rootDir).isDirectory()) {
    throw new Error(`Plugin directory does not exist: ${rootDir}`);
  }

  const warnings: string[] = [];
  const manifest = parseManifest(rootDir, warnings);
  const skills = readSkills(rootDir, manifest);
  const agents = readAgents(rootDir, manifest);
  const hooks = readHooks(rootDir, manifest, warnings);
  const mcpServers = readMcpServers(rootDir, manifest);
  const lspServers = readLspServers(rootDir, manifest);
  const workflows = readWorkflows(rootDir, manifest);
  const extras = readExtras(rootDir);
  const scripts = readSharedScripts(rootDir);

  return {
    rootDir,
    manifest,
    skills,
    agents,
    hooks,
    mcpServers,
    lspServers,
    workflows,
    extras,
    scripts,
    warnings,
  };
}
