// ak-gen command line. Run with: node tools/generator/src/cli.ts <command> [options]
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { staticCapabilityMatrix } from './capabilities.ts';
import { diffGenerated, generatePlugin, writeGenerated } from './generate.ts';
import { installOpencode } from './install.ts';
import { listPluginDirs } from './plugins.ts';
import { ALL_EMIT_TARGETS, type EmitTarget } from './types.ts';
import { stableJson } from './util/fs.ts';

const HELP = `ak-gen: build other agent formats from one Claude Code plugin.

Usage:
  node tools/generator/src/cli.ts gen <pluginDir...> [--targets a,b] [--check] [--strict-async]
  node tools/generator/src/cli.ts all [--root <marketplace>] [--check] [--strict-async]
  node tools/generator/src/cli.ts matrix [--check]
  node tools/generator/src/cli.ts install --project <dir> (<pluginDir...> | --all [--root <marketplace>])
                                  [--exclude name,name] [--with-mcp]

Targets: ${ALL_EMIT_TARGETS.join(', ')}.
--check writes nothing and exits 1 when the output on disk is out of date.
install writes the OpenCode output into <dir>/.opencode (agents, commands, plugins, skills, ak/).
--with-mcp also merges the plugins' MCP servers into <dir>/.opencode/opencode.json.
`;

export const MATRIX_FILE = path.resolve(import.meta.dirname, '..', 'capability-matrix.json');

function parseTargets(raw: string | undefined): EmitTarget[] {
  if (!raw) return [...ALL_EMIT_TARGETS];
  const names = raw
    .split(',')
    .map(s => s.trim())
    .filter(Boolean);
  for (const n of names) {
    if (!(ALL_EMIT_TARGETS as readonly string[]).includes(n)) throw new Error(`Unknown target: ${n}`);
  }
  return names as EmitTarget[];
}

/** Check or write the static capability matrix. Returns true when it is current. */
export function syncMatrix(check: boolean, file: string = MATRIX_FILE): boolean {
  const expected = stableJson(staticCapabilityMatrix());
  const current = fs.existsSync(file) ? fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n') : '';
  if (current === expected) return true;
  if (!check) fs.writeFileSync(file, expected);
  return !check;
}

function runPlugins(dirs: string[], targets: EmitTarget[], check: boolean, strictAsync: boolean): number {
  let failed = 0;
  for (const dir of dirs) {
    const result = generatePlugin(dir, { targets, strictAsyncHooks: strictAsync });
    for (const w of result.warnings) console.log(`warn ${result.pluginName}: ${w}`);
    if (check) {
      const diffs = diffGenerated(result);
      if (diffs.length > 0) {
        failed++;
        console.log(`FAIL ${result.pluginName}: output is out of date`);
        for (const d of diffs) console.log(`  ${d}`);
      } else {
        console.log(`ok ${result.pluginName}: output is current (${result.files.size} files)`);
      }
    } else {
      const written = writeGenerated(result);
      console.log(`ok ${result.pluginName}: wrote ${written.length} files, ${result.drops.length} drops logged`);
    }
  }
  return failed > 0 ? 1 : 0;
}

export function main(argv: string[]): number {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      targets: { type: 'string' },
      check: { type: 'boolean', default: false },
      'strict-async': { type: 'boolean', default: false },
      root: { type: 'string' },
      project: { type: 'string' },
      all: { type: 'boolean', default: false },
      exclude: { type: 'string' },
      'with-mcp': { type: 'boolean', default: false },
      help: { type: 'boolean', short: 'h', default: false },
    },
  });
  const [command, ...rest] = positionals;
  if (values.help || !command) {
    console.log(HELP);
    return command || values.help ? 0 : 1;
  }
  const targets = parseTargets(values.targets);
  switch (command) {
    case 'gen':
      if (rest.length === 0) throw new Error('gen needs at least one plugin folder.');
      return runPlugins(rest, targets, values.check, values['strict-async']);
    case 'all': {
      const dirs = listPluginDirs(values.root ?? process.cwd());
      if (dirs.length === 0) console.log('No plugins found under plugins/.');
      return runPlugins(dirs, targets, values.check, values['strict-async']);
    }
    case 'matrix': {
      const ok = syncMatrix(values.check);
      console.log(ok ? 'ok capability-matrix.json is current' : 'FAIL capability-matrix.json is out of date');
      return ok ? 0 : 1;
    }
    case 'install': {
      if (!values.project) throw new Error('install needs --project <dir>.');
      const dirs = values.all ? listPluginDirs(values.root ?? process.cwd()) : rest;
      if (dirs.length === 0) throw new Error('install needs plugin folders or --all.');
      const result = installOpencode(dirs, {
        projectDir: values.project,
        withMcp: values['with-mcp'],
        exclude: (values.exclude ?? '')
          .split(',')
          .map(s => s.trim())
          .filter(Boolean),
      });
      for (const p of result.plugins) {
        console.log(`ok ${p.name}: installed ${p.files.length} files into ${result.projectDir}`);
      }
      for (const s of result.skipped) console.log(`skip ${s}: excluded`);
      for (const r of result.register) console.log(`register ${r}`);
      return 0;
    }
    default:
      throw new Error(`Unknown command: ${command}\n${HELP}`);
  }
}

if (import.meta.main) {
  try {
    process.exitCode = main(process.argv.slice(2));
  } catch (err) {
    console.error(err instanceof Error ? err.message : String(err));
    process.exitCode = 1;
  }
}
