// CI gate: runs `claude plugin eval --threshold` on every plugin that has an eval suite.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { listPluginDirs } from '../tools/generator/src/plugins.ts';
import { readClaudePlugin } from '../tools/generator/src/read/plugin.ts';
import { resolveContained, walkFilesSorted } from '../tools/generator/src/util/fs.ts';

export interface EvalSuiteInfo {
  pluginDir: string;
  pluginName: string;
  evalDir: string;
  cases: string[];
}

export interface EvalRunResult {
  pluginDir: string;
  pluginName: string;
  cases: string[];
  skipped: boolean;
  ok: boolean;
  output: string;
}

export type EvalRunner = (
  cmd: string,
  args: string[],
  cwd: string,
) => { status: number | null; stdout: string; stderr: string; error?: Error };

const defaultRunner: EvalRunner = (cmd, args, cwd) => {
  const res = spawnSync(cmd, args, { cwd, encoding: 'utf8', timeout: 600_000, windowsHide: true });
  return { status: res.status, stdout: res.stdout ?? '', stderr: res.stderr ?? '', error: res.error };
};

/** Inspect a plugin directory and return its eval directory and discovered case files. */
export function findEvalSuite(pluginDir: string): EvalSuiteInfo {
  const root = path.resolve(pluginDir);
  const model = readClaudePlugin(root);
  const exp = model.manifest.raw.experimental;
  let relEvalDir = 'evals';
  if (exp && typeof exp === 'object' && !Array.isArray(exp)) {
    const rawEval = (exp as Record<string, unknown>).evals;
    if (typeof rawEval === 'string' && rawEval.trim()) relEvalDir = rawEval.trim();
    else if (Array.isArray(rawEval) && typeof rawEval[0] === 'string' && rawEval[0].trim()) {
      relEvalDir = rawEval[0].trim();
    }
  }
  const evalDir = resolveContained(root, relEvalDir);
  const files = walkFilesSorted(evalDir);
  const cases = files.filter(
    f => f.endsWith('/prompt.md') || f === 'prompt.md' || f.endsWith('/case.yaml') || f === 'case.yaml',
  );
  return { pluginDir: root, pluginName: model.manifest.name, evalDir, cases };
}

export interface EvalAllOptions {
  rootDir: string;
  pluginDirs?: string[];
  threshold: number;
  dryRun?: boolean;
  requireEvals?: boolean;
  concurrency?: number;
  runner?: EvalRunner;
}

export function runEvalAll(options: EvalAllOptions): { results: EvalRunResult[]; ok: boolean } {
  if (!Number.isFinite(options.threshold) || options.threshold < 0 || options.threshold > 1) {
    throw new Error(`Threshold must be a number between 0 and 1, got: ${options.threshold}`);
  }
  const runner = options.runner ?? defaultRunner;
  const rootDir = path.resolve(options.rootDir);
  const dirs = options.pluginDirs && options.pluginDirs.length > 0 ? options.pluginDirs : listPluginDirs(rootDir);

  const results: EvalRunResult[] = [];
  for (const dir of dirs) {
    const suite = findEvalSuite(dir);
    if (!fs.existsSync(suite.evalDir) || suite.cases.length === 0) {
      results.push({
        pluginDir: suite.pluginDir,
        pluginName: suite.pluginName,
        cases: [],
        skipped: !options.requireEvals,
        ok: !options.requireEvals,
        output: options.requireEvals ? 'No eval cases found (required).' : 'No eval cases; skipped.',
      });
      continue;
    }

    if (options.dryRun) {
      results.push({
        pluginDir: suite.pluginDir,
        pluginName: suite.pluginName,
        cases: suite.cases,
        skipped: true,
        ok: true,
        output: `dry-run: ${suite.cases.length} eval case(s) found.`,
      });
      continue;
    }

    const args = [
      'plugin',
      'eval',
      '--threshold',
      String(options.threshold),
      '--trust-plugin',
      '--no-publish',
      ...(options.concurrency ? ['-j', String(options.concurrency)] : []),
      suite.pluginDir,
    ];
    const res = runner('claude', args, rootDir);
    const output = `${res.stdout}\n${res.stderr}`.trim();
    results.push({
      pluginDir: suite.pluginDir,
      pluginName: suite.pluginName,
      cases: suite.cases,
      skipped: false,
      ok: !res.error && res.status === 0,
      output,
    });
  }

  return { results, ok: results.every(r => r.ok) };
}

export function main(argv: string[]): number {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      root: { type: 'string', default: process.cwd() },
      threshold: { type: 'string', default: process.env.AK_EVAL_THRESHOLD ?? '0.8' },
      'dry-run': { type: 'boolean', default: false },
      'require-evals': { type: 'boolean', default: false },
      concurrency: { type: 'string' },
      help: { type: 'boolean', short: 'h', default: false },
    },
  });

  if (values.help) {
    console.log(
      'Usage: node ci/eval-all.ts [pluginDir...] [--root <dir>] [--threshold 0.8] [--dry-run] [--require-evals]',
    );
    return 0;
  }

  const threshold = Number(values.threshold);
  const concurrency = values.concurrency ? Number(values.concurrency) : undefined;
  const summary = runEvalAll({
    rootDir: values.root,
    pluginDirs: positionals.length > 0 ? positionals : undefined,
    threshold,
    dryRun: values['dry-run'],
    requireEvals: values['require-evals'],
    concurrency,
  });

  for (const r of summary.results) {
    const tag = r.skipped ? 'skip' : r.ok ? 'ok' : 'FAIL';
    console.log(`${tag} ${r.pluginName} (${r.cases.length} cases): ${r.output.split('\n')[0] ?? ''}`);
    if (!r.ok && r.output) console.log(r.output);
  }
  return summary.ok ? 0 : 1;
}

if (import.meta.main) {
  try {
    process.exitCode = main(process.argv.slice(2));
  } catch (err) {
    console.error(err instanceof Error ? err.message : String(err));
    process.exitCode = 1;
  }
}
