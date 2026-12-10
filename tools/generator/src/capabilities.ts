// What each target can express. Source of truth for tools/generator/capability-matrix.json.
// Status tags: VERIFIED (checked in official docs, source or a real validator run), LIKELY, GUESS.
import type { ComponentKey, ComponentSupport, TargetCapabilitySpec, TargetName } from './types.ts';

function support(supported: boolean, status: ComponentSupport['status'], note: string): ComponentSupport {
  return { supported, status, note };
}

const CORE_TIER = 'Core tier (decision 2026-12-08): skills, MCP servers and an AGENTS.md fragment only.';
const SKILLS_TIER = 'Skills-only tier: only SKILL.md folders are emitted.';

function unsupportedRest(
  base: Partial<Record<ComponentKey, ComponentSupport>>,
  fallback: ComponentSupport,
): Record<ComponentKey, ComponentSupport> {
  const keys: ComponentKey[] = [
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
  ];
  const out = {} as Record<ComponentKey, ComponentSupport>;
  for (const key of keys) out[key] = base[key] ?? fallback;
  return out;
}

const NO_WORKFLOWS = support(false, 'VERIFIED', 'Claude Code workflows have no equivalent in this target.');
const NO_DEPENDENCIES = support(false, 'LIKELY', 'No plugin dependency field; install each plugin on its own.');
const NOT_MAPPED = support(false, 'GUESS', 'Not mapped by the generator.');

export const TARGET_SPECS: Record<TargetName, TargetCapabilitySpec> = {
  claude: {
    tier: 'source',
    formatStatus: 'VERIFIED',
    install: '/plugin marketplace add chirag127/agent-plugins, then /plugin install <name>@agent-plugins',
    sources: ['https://code.claude.com/docs/en/plugins-reference'],
    supported: unsupportedRest(
      {},
      support(true, 'VERIFIED', 'Source format. It is validated in place with claude plugin validate.'),
    ),
  },
  opencode: {
    tier: 'full',
    formatStatus: 'LIKELY',
    install:
      'Run node tools/generator/src/cli.ts install --project <dir> <pluginDir>. It writes <dir>/.opencode (agents, commands, plugins, skills, ak/) with absolute paths; --with-mcp also merges MCP servers into <dir>/.opencode/opencode.json.',
    sources: [
      'https://github.com/anomalyco/opencode/blob/dev/services/site/src/docs/content/skills.mdx',
      'https://github.com/anomalyco/opencode/blob/dev/services/site/src/docs/content/agents.mdx',
      'https://github.com/anomalyco/opencode/blob/dev/services/site/src/docs/content/commands.mdx',
      'https://github.com/anomalyco/opencode/blob/dev/services/site/src/docs/content/permissions.mdx',
      'https://github.com/anomalyco/opencode/blob/dev/services/site/src/docs/content/tools.mdx',
      'https://github.com/anomalyco/opencode/blob/dev/services/site/src/docs/content/mcp-servers.mdx',
      'https://github.com/anomalyco/opencode/blob/dev/services/site/src/docs/content/build/plugins/server.mdx',
    ],
    supported: unsupportedRest(
      {
        skills: support(
          true,
          'VERIFIED',
          '.opencode/skills/<id>/SKILL.md with name and description. Each skill also gets a .opencode/commands/<id>.md command that loads it.',
        ),
        agents: support(
          true,
          'VERIFIED',
          '.opencode/agents/<id>.md with description, mode: subagent and V2 permissions (edit, shell, subagent) from tools and disallowedTools.',
        ),
        hooks: support(
          true,
          'LIKELY',
          'A generated .opencode/plugins/<plugin>.js runs hooks in the background: PreToolUse and PostToolUse through ctx.tool.hook execute.before and execute.after, UserPromptSubmit through ctx.session.hook prompt, PreCompact through compaction. V2 tool names and input fields are mapped to Claude names. SessionStart runs once at plugin setup [GUESS]. Other events are dropped.',
        ),
        mcpServers: support(
          true,
          'VERIFIED',
          'opencode.json mcp.servers with type local (command array, environment) or remote. Local servers get CLAUDE_PLUGIN_ROOT and CLAUDE_PLUGIN_DATA.',
        ),
        workflows: NO_WORKFLOWS,
        dependencies: NO_DEPENDENCIES,
        userConfig: support(true, 'LIKELY', 'Becomes {env:NAME} references. Set the variables before you start.'),
      },
      NOT_MAPPED,
    ),
  },
  agy: {
    tier: 'full',
    formatStatus: 'VERIFIED',
    install:
      'Run agy plugin validate dist/agy --strict, then install the folder with agy plugin install [GUESS for local paths].',
    sources: ['agy plugin validate --strict --json (Antigravity CLI 1.5), probe runs on 2026-12-09'],
    supported: unsupportedRest(
      {
        skills: support(true, 'VERIFIED', 'skills/<id>/SKILL.md at the plugin root.'),
        agents: support(
          true,
          'VERIFIED',
          'agents/<id>.md. tools must be a YAML list. Claude model aliases are not valid tiers, so model is dropped.',
        ),
        hooks: support(
          true,
          'VERIFIED',
          'hooks.json keyed by hook name. PreToolUse and PostToolUse take matcher groups; SessionStart and Stop take flat handler lists. Commands run in the plugin folder. Tool names are mapped to Antigravity names [LIKELY].',
        ),
        mcpServers: support(true, 'VERIFIED', 'mcp_config.json mcpServers, with variables for user settings.'),
        workflows: NO_WORKFLOWS,
        dependencies: NO_DEPENDENCIES,
        userConfig: support(true, 'VERIFIED', 'Declared as mcp_config.json variables; the user fills them in.'),
      },
      NOT_MAPPED,
    ),
  },
  codex: {
    tier: 'core',
    formatStatus: 'LIKELY',
    install: 'Add dist/codex as a Codex plugin from a marketplace (codex plugin marketplace add) [GUESS].',
    sources: [
      'https://github.com/openai/codex/blob/main/codex-rs/core-plugins/src/manifest.rs',
      'https://github.com/openai/codex/blob/main/codex-rs/codex-mcp/src/agent_plugin_config.rs',
      'https://github.com/openai/codex/blob/main/codex-rs/ext/skills/src/host_roots.rs',
    ],
    supported: unsupportedRest(
      {
        skills: support(true, 'VERIFIED', 'skills/<id>/SKILL.md named by .codex-plugin/plugin.json.'),
        agents: support(false, 'VERIFIED', CORE_TIER),
        hooks: support(
          false,
          'VERIFIED',
          `${CORE_TIER} Codex reads plugin hooks.json with async handlers, so hooks can be added later.`,
        ),
        mcpServers: support(
          true,
          'LIKELY',
          '.mcp.json named by .codex-plugin/plugin.json. ${PLUGIN_ROOT} and ${PLUGIN_DATA} expand in args, env and cwd [VERIFIED in source].',
        ),
        workflows: NO_WORKFLOWS,
        dependencies: NO_DEPENDENCIES,
        userConfig: support(
          true,
          'GUESS',
          'Becomes ${NAME} references in .mcp.json env; expansion of other variables is unverified.',
        ),
      },
      NOT_MAPPED,
    ),
  },
  kilo: {
    tier: 'core',
    formatStatus: 'LIKELY',
    install: 'Copy dist/kilo into the project root. Merge .kilo/kilo.json with your own config.',
    sources: [
      'https://github.com/kilo-org/kilocode/blob/main/packages/kilo-docs/pages/customize/skills.md',
      'https://github.com/kilo-org/kilocode/blob/main/packages/kilo-docs/pages/automate/mcp/using-in-kilo-code.md',
    ],
    supported: unsupportedRest(
      {
        skills: support(true, 'VERIFIED', '.kilo/skills/<id>/SKILL.md.'),
        agents: support(false, 'VERIFIED', `${CORE_TIER} Kilo reads .kilo/agents/*.md, so agents can be added later.`),
        hooks: support(false, 'GUESS', CORE_TIER),
        mcpServers: support(
          true,
          'LIKELY',
          'mcp key with type local (command array, environment, enabled) [VERIFIED]; project file .kilo/kilo.json [LIKELY].',
        ),
        workflows: NO_WORKFLOWS,
        dependencies: NO_DEPENDENCIES,
        userConfig: support(true, 'LIKELY', 'Becomes {env:NAME} references.'),
      },
      NOT_MAPPED,
    ),
  },
  copilot: {
    tier: 'core',
    formatStatus: 'LIKELY',
    install: 'Load dist/copilot with copilot --plugin-dir, or install it from the repository subfolder [LIKELY].',
    sources: [
      'https://docs.github.com/en/copilot/concepts/agents/copilot-cli/about-cli-plugins',
      'https://docs.github.com/en/copilot/reference/copilot-cli-reference/cli-plugin-reference',
      'https://github.com/github/copilot-cli/blob/main/changelog.md',
    ],
    supported: unsupportedRest(
      {
        skills: support(true, 'VERIFIED', 'Legacy plugin layout: plugin.json at the root and skills/<id>/SKILL.md.'),
        agents: support(
          false,
          'VERIFIED',
          `${CORE_TIER} Copilot reads agents/*.agent.md, so agents can be added later.`,
        ),
        hooks: support(false, 'GUESS', CORE_TIER),
        lspServers: support(false, 'VERIFIED', `${CORE_TIER} Copilot reads lsp.json.`),
        mcpServers: support(
          true,
          'LIKELY',
          '.mcp.json at the plugin root [VERIFIED]; entry shape follows the Claude-style mcpServers map [LIKELY]. ${PLUGIN_ROOT} expands for stdio servers [VERIFIED].',
        ),
        workflows: NO_WORKFLOWS,
        dependencies: NO_DEPENDENCIES,
        userConfig: support(
          true,
          'LIKELY',
          'Becomes ${NAME} host environment references in env [VERIFIED in changelog].',
        ),
      },
      NOT_MAPPED,
    ),
  },
  skills: {
    tier: 'skills-only',
    formatStatus: 'VERIFIED',
    install:
      'Copy each folder in dist/skills into ~/.agents/skills/ (Cursor, Hermes, Kiro, Qoder and other Agent Skills tools).',
    sources: [
      'https://github.com/openai/codex/blob/main/codex-rs/ext/skills/src/host_roots.rs',
      'https://github.com/anomalyco/opencode/blob/dev/services/site/src/docs/content/skills.mdx',
    ],
    supported: unsupportedRest(
      {
        skills: support(true, 'VERIFIED', '<id>/SKILL.md folders for ~/.agents/skills.'),
        userConfig: support(
          false,
          'VERIFIED',
          `${SKILLS_TIER} user_config references become \${NAME} text placeholders.`,
        ),
      },
      support(false, 'VERIFIED', SKILLS_TIER),
    ),
  },
};

/** JSON form written to tools/generator/capability-matrix.json. */
export function staticCapabilityMatrix(): Record<string, unknown> {
  return {
    schemaVersion: 1,
    description:
      'What each target can express. Generated from tools/generator/src/capabilities.ts; per-plugin drops go to dist/capability-matrix.json.',
    targets: TARGET_SPECS,
  };
}
