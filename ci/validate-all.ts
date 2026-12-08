// CI gate: validates the marketplace manifest and every plugin with `claude plugin validate --strict`
// plus local structure checks (skill/agent frontmatter, <=300 char skill descriptions, async-only hooks).
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { listPluginDirs } from '../tools/generator/src/plugins.ts';
import { readClaudePlugin } from '../tools/generator/src/read/plugin.ts';

export interface StructureIssue {
  file: string;
  message: string;
}

export interface PluginValidationResult {
  pluginDir: string;
  pluginName: string;
  structureIssues: StructureIssue[];
  claudeOk: boolean;
  claudeOutput: string;
  agyChecked: boolean;
  agyOk: boolean;
  agyOutput: string;
}

export type CommandRunner = (
  cmd: string,
  args: string[],
  cwd: string,
) => { status: number | null; stdout: string; stderr: string; error?: Error };

const defaultRunner: CommandRunner = (cmd, args, cwd) => {
  const res = spawnSync(cmd, args, { cwd, encoding: 'utf8', timeout: 120_000, windowsHide: true });
  return { status: res.status, stdout: res.stdout ?? '', stderr: res.stderr ?? '', error: res.error };
};

/** Check local plugin structure rules: manifest metadata, skill/agent frontmatter, async-only hooks. */
export function validatePluginStructure(pluginDir: string): { pluginName: string; issues: StructureIssue[] } {
  const issues: StructureIssue[] = [];
  const model = readClaudePlugin(pluginDir);
  const manifestPath = path.join(pluginDir, '.claude-plugin', 'plugin.json');
  if (!fs.existsSync(manifestPath)) {
    issues.push({ file: '.claude-plugin/plugin.json', message: 'Missing manifest file.' });
  } else {
    if (!model.manifest.name) issues.push({ file: '.claude-plugin/plugin.json', message: 'Missing plugin name.' });
    if (!model.manifest.version)
      issues.push({ file: '.claude-plugin/plugin.json', message: 'Missing plugin version.' });
    if (!model.manifest.description) {
      issues.push({ file: '.claude-plugin/plugin.json', message: 'Missing plugin description.' });
    }
    if (!model.manifest.license)
      issues.push({ file: '.claude-plugin/plugin.json', message: 'Missing plugin license.' });
  }

  for (const skill of model.skills) {
    if (typeof skill.frontmatter.name !== 'string' || !skill.frontmatter.name.trim()) {
      issues.push({ file: skill.sourcePath, message: 'Skill frontmatter must declare a non-empty name.' });
    }
    if (typeof skill.frontmatter.description !== 'string' || !skill.frontmatter.description.trim()) {
      issues.push({ file: skill.sourcePath, message: 'Skill frontmatter must declare a non-empty description.' });
    } else if (skill.description.length > 300) {
      issues.push({
        file: skill.sourcePath,
        message: `Skill description is ${skill.description.length} characters (limit: 300).`,
      });
    }
  }

  for (const agent of model.agents) {
    if (typeof agent.frontmatter.name !== 'string' || !agent.frontmatter.name.trim()) {
      issues.push({ file: agent.sourcePath, message: 'Agent frontmatter must declare a non-empty name.' });
    }
    if (typeof agent.frontmatter.description !== 'string' || !agent.frontmatter.description.trim()) {
      issues.push({ file: agent.sourcePath, message: 'Agent frontmatter must declare a non-empty description.' });
    }
  }

  for (const [eventName, groups] of Object.entries(model.hooks)) {
    for (const group of groups) {
      for (const handler of group.hooks) {
        if (handler.async !== true) {
          issues.push({
            file: 'hooks/hooks.json',
            message: `Hook handler in ${eventName} (${handler.command ?? handler.type}) must set "async": true.`,
          });
        }
      }
    }
  }

  for (const w of model.warnings) {
    issues.push({ file: 'plugin', message: w });
  }

  return { pluginName: model.manifest.name, issues };
}

export interface ValidateAllOptions {
  rootDir: string;
  pluginDirs?: string[];
  skipClaudeCli?: boolean;
  skipAgyCli?: boolean;
  runner?: CommandRunner;
}

export interface ValidateAllSummary {
  marketplaceOk: boolean;
  marketplaceOutput: string;
  plugins: PluginValidationResult[];
  ok: boolean;
}

export function runValidateAll(options: ValidateAllOptions): ValidateAllSummary {
  const runner = options.runner ?? defaultRunner;
  const rootDir = path.resolve(options.rootDir);
  const dirs = options.pluginDirs && options.pluginDirs.length > 0 ? options.pluginDirs : listPluginDirs(rootDir);

  let marketplaceOk = true;
  let marketplaceOutput = 'skipped';
  const marketplaceFile = path.join(rootDir, '.claude-plugin', 'marketplace.json');
  if (!options.skipClaudeCli && fs.existsSync(marketplaceFile)) {
    const res = runner('claude', ['plugin', 'validate', '--strict', rootDir], rootDir);
    marketplaceOutput = `${res.stdout}\n${res.stderr}`.trim();
    marketplaceOk = !res.error && res.status === 0;
  }

  const plugins: PluginValidationResult[] = [];
  for (const rawDir of dirs) {
    const pluginDir = path.resolve(rawDir);
    const { pluginName, issues } = validatePluginStructure(pluginDir);

    let claudeOk = true;
    let claudeOutput = 'skipped';
    if (!options.skipClaudeCli) {
      const res = runner('claude', ['plugin', 'validate', '--strict', pluginDir], rootDir);
      claudeOutput = `${res.stdout}\n${res.stderr}`.trim();
      claudeOk = !res.error && res.status === 0;
    }

    let agyChecked = false;
    let agyOk = true;
    let agyOutput = 'skipped';
    const agyDir = path.join(pluginDir, 'dist', 'agy');
    if (!options.skipAgyCli && fs.existsSync(agyDir)) {
      const res = runner('agy', ['plugin', 'validate', '--strict', '--json', agyDir], rootDir);
      if (res.error && (res.error as NodeJS.ErrnoException).code === 'ENOENT') {
        agyOutput = 'agy CLI not found on PATH; skipped';
      } else {
        agyChecked = true;
        agyOutput = `${res.stdout}\n${res.stderr}`.trim();
        agyOk = !res.error && res.status === 0;
      }
    }

    plugins.push({
      pluginDir,
      pluginName,
      structureIssues: issues,
      claudeOk,
      claudeOutput,
      agyChecked,
      agyOk,
      agyOutput,
    });
  }

  const ok =
    marketplaceOk && plugins.every(p => p.structureIssues.length === 0 && p.claudeOk && (!p.agyChecked || p.agyOk));

  return { marketplaceOk, marketplaceOutput, plugins, ok };
}

export function main(argv: string[]): number {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      root: { type: 'string', default: process.cwd() },
      'skip-claude': { type: 'boolean', default: false },
      'skip-agy': { type: 'boolean', default: false },
      help: { type: 'boolean', short: 'h', default: false },
    },
  });

  if (values.help) {
    console.log('Usage: node ci/validate-all.ts [pluginDir...] [--root <dir>] [--skip-claude] [--skip-agy]');
    return 0;
  }

  const summary = runValidateAll({
    rootDir: values.root,
    pluginDirs: positionals.length > 0 ? positionals : undefined,
    skipClaudeCli: values['skip-claude'],
    skipAgyCli: values['skip-agy'],
  });

  console.log(`${summary.marketplaceOk ? 'ok' : 'FAIL'} marketplace manifest`);
  if (!summary.marketplaceOk && summary.marketplaceOutput) console.log(summary.marketplaceOutput);

  for (const p of summary.plugins) {
    const passed = p.structureIssues.length === 0 && p.claudeOk && (!p.agyChecked || p.agyOk);
    console.log(
      `${passed ? 'ok' : 'FAIL'} ${p.pluginName} (structure: ${p.structureIssues.length} issues, claude: ${p.claudeOk ? 'ok' : 'FAIL'}, agy: ${p.agyChecked ? (p.agyOk ? 'ok' : 'FAIL') : 'skipped'})`,
    );
    for (const issue of p.structureIssues) console.log(`  [structure] ${issue.file}: ${issue.message}`);
    if (!p.claudeOk && p.claudeOutput) console.log(`  [claude] ${p.claudeOutput}`);
    if (p.agyChecked && !p.agyOk && p.agyOutput) console.log(`  [agy] ${p.agyOutput}`);
  }

  return summary.ok ? 0 : 1;
}

if (import.meta.main) {
  process.exitCode = main(process.argv.slice(2));
}
