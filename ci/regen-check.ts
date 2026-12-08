// CI gate: fails when committed dist/ targets or tools/generator/capability-matrix.json differ from regeneration.
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { MATRIX_FILE, syncMatrix } from '../tools/generator/src/cli.ts';
import { diffGenerated, generatePlugin } from '../tools/generator/src/generate.ts';
import { listPluginDirs } from '../tools/generator/src/plugins.ts';

export interface RegenPluginStatus {
  pluginDir: string;
  pluginName: string;
  skipped: boolean;
  diffs: string[];
  ok: boolean;
}

export interface RegenCheckSummary {
  matrixOk: boolean;
  plugins: RegenPluginStatus[];
  ok: boolean;
}

export interface RegenCheckOptions {
  rootDir: string;
  pluginDirs?: string[];
  matrixFile?: string;
  /** When true, plugins without a dist/ folder fail instead of being skipped. */
  requireDist?: boolean;
  strictAsyncHooks?: boolean;
}

export function runRegenCheck(options: RegenCheckOptions): RegenCheckSummary {
  const rootDir = path.resolve(options.rootDir);
  const matrixOk = syncMatrix(true, options.matrixFile ?? MATRIX_FILE);
  const explicit = Boolean(options.pluginDirs && options.pluginDirs.length > 0);
  const dirs = explicit ? (options.pluginDirs ?? []) : listPluginDirs(rootDir);

  const plugins: RegenPluginStatus[] = [];
  for (const rawDir of dirs) {
    const pluginDir = path.resolve(rawDir);
    const hasDist = fs.existsSync(path.join(pluginDir, 'dist'));
    const hasSrcWorkflows = fs.existsSync(path.join(pluginDir, 'src', 'workflows'));
    if (!explicit && !options.requireDist && !hasDist && !hasSrcWorkflows) {
      plugins.push({
        pluginDir,
        pluginName: path.basename(pluginDir),
        skipped: true,
        diffs: [],
        ok: true,
      });
      continue;
    }

    const result = generatePlugin(pluginDir, { strictAsyncHooks: options.strictAsyncHooks });
    const diffs = diffGenerated(result);
    plugins.push({
      pluginDir,
      pluginName: result.pluginName,
      skipped: false,
      diffs,
      ok: diffs.length === 0,
    });
  }

  return {
    matrixOk,
    plugins,
    ok: matrixOk && plugins.every(p => p.ok),
  };
}

export function main(argv: string[]): number {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      root: { type: 'string', default: process.cwd() },
      'require-dist': { type: 'boolean', default: false },
      'strict-async': { type: 'boolean', default: false },
      help: { type: 'boolean', short: 'h', default: false },
    },
  });

  if (values.help) {
    console.log('Usage: node ci/regen-check.ts [pluginDir...] [--root <dir>] [--require-dist] [--strict-async]');
    return 0;
  }

  const summary = runRegenCheck({
    rootDir: values.root,
    pluginDirs: positionals.length > 0 ? positionals : undefined,
    requireDist: values['require-dist'],
    strictAsyncHooks: values['strict-async'],
  });

  console.log(
    summary.matrixOk
      ? 'ok capability-matrix.json is current'
      : 'FAIL tools/generator/capability-matrix.json is out of date; run: node tools/generator/src/cli.ts matrix',
  );

  for (const p of summary.plugins) {
    if (p.skipped) {
      console.log(`skip ${p.pluginName}: no dist/ folder yet (pass --require-dist to require it)`);
    } else if (p.ok) {
      console.log(`ok ${p.pluginName}: dist/ matches generator output`);
    } else {
      console.log(`FAIL ${p.pluginName}: ${p.diffs.length} difference(s) found`);
      for (const d of p.diffs) console.log(`  ${d}`);
    }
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
