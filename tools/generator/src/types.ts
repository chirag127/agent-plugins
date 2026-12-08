// Neutral plugin model and multi-target emitter types.

export type VerificationStatus = 'VERIFIED' | 'LIKELY' | 'GUESS';

export type TargetName = 'claude' | 'opencode' | 'agy' | 'codex' | 'kilo' | 'copilot' | 'skills';

export type EmitTarget = Exclude<TargetName, 'claude'>;

export const ALL_EMIT_TARGETS: readonly EmitTarget[] = ['opencode', 'agy', 'codex', 'kilo', 'copilot', 'skills'];

export type Tier = 'full' | 'core' | 'skills-only';

export const COMPONENT_KEYS = [
  'skills',
  'agents',
  'hooks',
  'mcpServers',
  'lspServers',
  'workflows',
  'commands',
  'outputStyles',
  'monitors',
  'themes',
  'dependencies',
  'userConfig',
] as const;

export type ComponentKey = (typeof COMPONENT_KEYS)[number];

export interface PluginAuthor {
  name: string;
  email?: string;
  url?: string;
}

export interface UserConfigOption {
  key: string;
  type: 'string' | 'number' | 'boolean' | 'directory' | 'file';
  title: string;
  description: string;
  required?: boolean;
  default?: string | number | boolean | string[];
  options?: string[];
  multiple?: boolean;
  sensitive?: boolean;
  min?: number;
  max?: number;
}

export interface PluginDependency {
  name: string;
  marketplace?: string;
  version?: string;
}

export interface PluginManifest {
  name: string;
  displayName?: string;
  version?: string;
  description?: string;
  author?: PluginAuthor;
  homepage?: string;
  repository?: string;
  license?: string;
  keywords: string[];
  engines?: Record<string, string>;
  dependencies: PluginDependency[];
  userConfig: Record<string, UserConfigOption>;
  raw: Record<string, unknown>;
}

export interface RelativeAsset {
  /** Posix path relative to the component root (for example references/guide.md). */
  relPath: string;
  content: Buffer;
}

export interface SkillEntry {
  id: string;
  name: string;
  description: string;
  frontmatter: Record<string, unknown>;
  body: string;
  rawContent: string;
  sourcePath: string;
  assets: RelativeAsset[];
}

export interface AgentEntry {
  /** Posix path without .md relative to agents/ (for example reviewer or lang/ts). */
  id: string;
  name: string;
  description: string;
  tools: string[];
  disallowedTools: string[];
  model?: string;
  color?: string;
  frontmatter: Record<string, unknown>;
  body: string;
  sourcePath: string;
}

export interface HookHandler {
  type: string;
  command?: string;
  args?: string[];
  shell?: string;
  async?: boolean;
  asyncRewake?: boolean;
  timeout?: number;
  statusMessage?: string;
  raw: Record<string, unknown>;
}

export interface HookMatcherGroup {
  matcher?: string;
  hooks: HookHandler[];
}

export type HookEventMap = Record<string, HookMatcherGroup[]>;

export interface McpServerEntry {
  name: string;
  transport: 'stdio' | 'http' | 'sse' | 'ws';
  command?: string;
  args?: string[];
  cwd?: string;
  env?: Record<string, string>;
  url?: string;
  headers?: Record<string, string>;
  headersHelper?: string;
  raw: Record<string, unknown>;
}

export interface LspServerEntry {
  name: string;
  command: string;
  args?: string[];
  extensionToLanguage: Record<string, string>;
  env?: Record<string, string>;
  raw: Record<string, unknown>;
}

export interface WorkflowEntry {
  name: string;
  relPath: string;
  content: string;
}

export interface ExtraComponent {
  kind: 'command' | 'output-style' | 'monitor' | 'theme';
  name: string;
  relPath: string;
}

export interface PluginModel {
  rootDir: string;
  manifest: PluginManifest;
  skills: SkillEntry[];
  agents: AgentEntry[];
  hooks: HookEventMap;
  mcpServers: McpServerEntry[];
  lspServers: LspServerEntry[];
  workflows: WorkflowEntry[];
  extras: ExtraComponent[];
  /** Runtime files (scripts/, hooks/scripts/, src/ minus inline sources, package.json) used by hooks and MCP servers. */
  scripts: RelativeAsset[];
  warnings: string[];
}

export interface EnvDoc {
  name: string;
  optionKey: string;
  description: string;
  sensitive: boolean;
  required: boolean;
}

export interface CapabilityDrop {
  target: TargetName;
  component: string;
  feature: string;
  reason: string;
  status: VerificationStatus;
}

export interface TargetEmitResult {
  target: EmitTarget;
  files: Map<string, string | Buffer>;
  drops: CapabilityDrop[];
  formatStatus: VerificationStatus;
  notes: string[];
}

export interface ComponentSupport {
  supported: boolean;
  status: VerificationStatus;
  note: string;
}

export interface TargetCapabilitySpec {
  tier: Tier | 'source';
  formatStatus: VerificationStatus;
  install: string;
  sources: string[];
  supported: Record<ComponentKey, ComponentSupport>;
}

export interface PluginCapabilityMatrix {
  schemaVersion: 1;
  plugin: string;
  version: string;
  sourceFormat: 'claude-code';
  warnings: string[];
  targets: Record<
    string,
    {
      tier: Tier | 'source';
      formatStatus: VerificationStatus;
      install: string;
      emittedFiles: number;
      notes: string[];
      drops: Omit<CapabilityDrop, 'target'>[];
    }
  >;
}
