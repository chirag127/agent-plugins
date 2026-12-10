// Installs the OpenCode output of one or more plugins into a project folder.
// Agents, commands, plugins and skills go to <project>/.opencode/, runtime files to .opencode/ak/<plugin>/.
// Plugin MCP servers are merged into <project>/.opencode/opencode.json only when asked.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { asText } from './emit/common.ts';
import { generatePlugin } from './generate.ts';
import { stableJson, toPosix } from './util/fs.ts';

const DIST = 'dist/opencode/';
const MANIFEST_NAME = '.ak-installed.json';
// A relative .opencode/<dir> path in generated text. Install makes it absolute, so it works from any subfolder.
const PATH_TOKEN = /(?<![\w./-])\.opencode\/(ak-data|ak|skills|agents|commands|plugins)(?=[/"'`\s)\],:;]|$)/gm;

export interface InstallOptions {
  projectDir: string;
  /** Merge plugin MCP servers into <project>/.opencode/opencode.json. */
  withMcp?: boolean;
  /** Plugin names to skip, for example a disabled plugin. */
  exclude?: string[];
  /** Other skill folders OpenCode also reads. A skill ID found there is a duplicate. */
  skillRoots?: string[];
}

export interface InstalledPlugin {
  name: string;
  files: string[];
  mcpServers: string[];
}

export interface InstallResult {
  projectDir: string;
  plugins: InstalledPlugin[];
  skipped: string[];
  /** Things the user still has to set up: MCP servers not written and environment variables. */
  register: string[];
}

interface Planned {
  name: string;
  files: Map<string, string | Buffer>;
  mcp: Record<string, unknown>;
  notes: string[];
}

/** Skill folders OpenCode reads besides .opencode/skills (skills.mdx, Discovery). */
export function defaultSkillRoots(projectDir: string, home: string = os.homedir()): string[] {
  return [
    path.join(projectDir, '.claude', 'skills'),
    path.join(projectDir, '.agents', 'skills'),
    path.join(home, '.claude', 'skills'),
    path.join(home, '.agents', 'skills'),
    path.join(process.env.XDG_CONFIG_HOME ?? path.join(home, '.config'), 'opencode', 'skills'),
  ];
}

/** Replace relative .opencode/<dir> paths with absolute ones under projectDir. */
export function rewriteProjectPaths(text: string, projectDir: string): string {
  const abs = toPosix(path.resolve(projectDir));
  return text.replace(PATH_TOKEN, (_m, dir: string) => `${abs}/.opencode/${dir}`);
}

/** The OpenCode ID a file defines (agent:x, command:x, plugin:x, skill:x), or undefined for runtime files. */
export function componentId(rel: string): string | undefined {
  const m = /^\.opencode\/(agents|commands|plugins|skills)\/(.+)$/.exec(rel);
  if (!m?.[1] || !m[2]) return undefined;
  const rest = m[2];
  if (m[1] === 'skills') return `skill:${rest.split('/')[0]}`;
  const kind = m[1].slice(0, -1);
  return `${kind}:${rest.replace(/\.(md|js|ts)$/, '')}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/** Files that earlier installs wrote, keyed by project-relative path, with the owning plugin. */
function readOwnedFiles(projectDir: string): Map<string, string> {
  const owned = new Map<string, string>();
  const akDir = path.join(projectDir, '.opencode', 'ak');
  if (!fs.existsSync(akDir)) return owned;
  for (const entry of fs.readdirSync(akDir, { withFileTypes: true })) {
    const file = path.join(akDir, entry.name, MANIFEST_NAME);
    if (!entry.isDirectory() || !fs.existsSync(file)) continue;
    const parsed: unknown = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (!isRecord(parsed) || typeof parsed.plugin !== 'string' || !Array.isArray(parsed.files)) {
      throw new Error(`Install manifest is not valid: ${file}`);
    }
    for (const f of parsed.files) if (typeof f === 'string') owned.set(f, parsed.plugin);
  }
  return owned;
}

function removeEmptyParents(file: string, stopDir: string): void {
  let dir = path.dirname(file);
  while (dir.startsWith(stopDir) && dir !== stopDir && fs.existsSync(dir) && fs.readdirSync(dir).length === 0) {
    fs.rmdirSync(dir);
    dir = path.dirname(dir);
  }
}

function ensureGitignore(projectDir: string): void {
  const file = path.join(projectDir, '.opencode', '.gitignore');
  const current = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
  const lines = current.split(/\r?\n/).map(l => l.trim());
  if (lines.includes('ak-data/')) return;
  const prefix = current && !current.endsWith('\n') ? '\n' : '';
  fs.writeFileSync(
    file,
    `${current}${prefix}# Hook and MCP data of installed ak-* plugins (ak-gen install)\nak-data/\n`,
  );
}

function plan(pluginDirs: string[], exclude: Set<string>, skipped: string[]): Planned[] {
  const planned: Planned[] = [];
  for (const dir of pluginDirs) {
    const result = generatePlugin(dir, { targets: ['opencode'] });
    if (exclude.has(result.pluginName)) {
      skipped.push(result.pluginName);
      continue;
    }
    const files = new Map<string, string | Buffer>();
    let mcp: Record<string, unknown> = {};
    for (const [rel, content] of result.files) {
      if (!rel.startsWith(DIST)) continue;
      const out = rel.slice(DIST.length);
      if (out === 'opencode.json') {
        const parsed: unknown = JSON.parse(String(content));
        const servers = isRecord(parsed) && isRecord(parsed.mcp) ? parsed.mcp.servers : undefined;
        mcp = isRecord(servers) ? servers : {};
        continue;
      }
      files.set(out, content);
    }
    planned.push({ name: result.pluginName, files, mcp, notes: result.matrix.targets.opencode?.notes ?? [] });
  }
  return planned;
}

function findProblems(planned: Planned[], projectDir: string, owned: Map<string, string>, roots: string[]): string[] {
  const problems: string[] = [];
  const ids = new Map<string, string>();
  for (const p of planned) {
    for (const rel of p.files.keys()) {
      const id = componentId(rel);
      if (!id) continue;
      const prev = ids.get(id);
      if (prev && prev !== p.name) problems.push(`${id} comes from both ${prev} and ${p.name}`);
      else ids.set(id, p.name);
    }
  }
  for (const [id, name] of ids) {
    if (!id.startsWith('skill:')) continue;
    for (const root of roots) {
      if (fs.existsSync(path.join(root, id.slice('skill:'.length), 'SKILL.md'))) {
        problems.push(`${id} from ${name} is also in ${toPosix(root)}`);
      }
    }
  }
  for (const p of planned) {
    for (const rel of p.files.keys()) {
      const owner = owned.get(rel);
      if (fs.existsSync(path.join(projectDir, rel)) && owner !== p.name) {
        problems.push(`${rel} exists and was not installed by ${p.name}${owner ? ` (owner: ${owner})` : ''}`);
      }
    }
  }
  return problems;
}

function writePlugin(p: Planned, projectDir: string, owned: Map<string, string>): string[] {
  const opencodeDir = path.join(projectDir, '.opencode');
  for (const [rel, owner] of owned) {
    if (owner !== p.name || p.files.has(rel)) continue;
    const stale = path.join(projectDir, rel);
    fs.rmSync(stale, { force: true });
    removeEmptyParents(stale, opencodeDir);
  }
  const written: string[] = [];
  for (const rel of [...p.files.keys()].sort()) {
    const content = p.files.get(rel);
    if (content === undefined) continue;
    const text = typeof content === 'string' ? content : asText(content);
    let data: string | Buffer = content;
    if (text !== undefined) {
      const lf = text.replace(/\r\n/g, '\n');
      data = /\.(md|json)$/.test(rel) ? rewriteProjectPaths(lf, projectDir) : lf;
    }
    const dest = path.join(projectDir, rel);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, data);
    written.push(rel);
  }
  const manifest = path.join(opencodeDir, 'ak', p.name, MANIFEST_NAME);
  fs.mkdirSync(path.dirname(manifest), { recursive: true });
  fs.writeFileSync(manifest, stableJson({ plugin: p.name, files: written }));
  return written;
}

function mergeMcp(planned: Planned[], projectDir: string): void {
  const dir = path.join(projectDir, '.opencode');
  if (fs.existsSync(path.join(dir, 'opencode.jsonc'))) {
    throw new Error('.opencode/opencode.jsonc exists; merge the MCP servers by hand or rename it to opencode.json.');
  }
  const file = path.join(dir, 'opencode.json');
  const parsed: unknown = fs.existsSync(file)
    ? JSON.parse(fs.readFileSync(file, 'utf8'))
    : { $schema: 'https://opencode.ai/config.json' };
  if (!isRecord(parsed)) throw new Error(`${toPosix(file)} must hold a JSON object.`);
  const mcp = isRecord(parsed.mcp) ? parsed.mcp : {};
  const servers = isRecord(mcp.servers) ? mcp.servers : {};
  for (const p of planned) {
    for (const [name, entry] of Object.entries(p.mcp)) {
      servers[name] = JSON.parse(rewriteProjectPaths(JSON.stringify(entry), projectDir));
    }
  }
  mcp.servers = servers;
  parsed.mcp = mcp;
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(file, stableJson(parsed));
}

/** Generate the OpenCode target of each plugin and install it into projectDir/.opencode. */
export function installOpencode(pluginDirs: string[], options: InstallOptions): InstallResult {
  const projectDir = path.resolve(options.projectDir);
  if (!fs.existsSync(projectDir) || !fs.statSync(projectDir).isDirectory()) {
    throw new Error(`Project folder does not exist: ${projectDir}`);
  }
  const skipped: string[] = [];
  const planned = plan(pluginDirs, new Set(options.exclude ?? []), skipped);
  const owned = readOwnedFiles(projectDir);
  const problems = findProblems(planned, projectDir, owned, options.skillRoots ?? defaultSkillRoots(projectDir));
  if (problems.length > 0) {
    throw new Error(`Refusing to install into ${toPosix(projectDir)}:\n  ${problems.join('\n  ')}`);
  }

  const plugins: InstalledPlugin[] = [];
  const register: string[] = [];
  for (const p of planned) {
    const files = writePlugin(p, projectDir, owned);
    const mcpServers = Object.keys(p.mcp).sort();
    plugins.push({ name: p.name, files, mcpServers });
    if (!options.withMcp) {
      for (const s of mcpServers) register.push(`mcp server ${s} (${p.name}): rerun with --with-mcp or add it by hand`);
    }
    for (const note of p.notes) {
      const m = /environment variable ([A-Z0-9_]+)/.exec(note);
      if (m?.[1]) register.push(`env ${m[1]} (${p.name}): ${note}`);
    }
  }
  if (options.withMcp && planned.some(p => Object.keys(p.mcp).length > 0)) mergeMcp(planned, projectDir);
  if (plugins.length > 0) ensureGitignore(projectDir);
  return { projectDir, plugins, skipped, register };
}
