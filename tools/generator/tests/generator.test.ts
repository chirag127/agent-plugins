// Generator tests: golden output, determinism, target shapes, async hooks, privacy and regen checks.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test, { type TestContext } from 'node:test';
import { fileURLToPath } from 'node:url';
import { main, syncMatrix } from '../src/cli.ts';
import { diffGenerated, generatePlugin, writeGenerated } from '../src/generate.ts';
import { inlinePluginWorkflows } from '../src/inline/workflows.ts';
import { buildPluginModel } from '../src/model/build.ts';
import { parseFrontmatter } from '../src/util/frontmatter.ts';
import { mapPlaceholders, scanEmittedForSensitiveLeaks } from '../src/util/placeholders.ts';

const here = path.dirname(fileURLToPath(import.meta.url));
const FIXTURE = path.join(here, 'fixtures', 'sample-plugin');

function copyFixture(t: TestContext): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ak-gen-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const dest = path.join(dir, 'p');
  fs.cpSync(FIXTURE, dest, { recursive: true });
  return dest;
}

function text(files: Map<string, string | Buffer>, rel: string): string {
  const v = files.get(rel);
  assert.ok(v !== undefined, `missing ${rel}`);
  return typeof v === 'string' ? v : v.toString('utf8');
}

test('committed golden output of the fixture is current', () => {
  assert.deepEqual(diffGenerated(generatePlugin(FIXTURE)), []);
});

test('generation is deterministic', () => {
  const a = generatePlugin(FIXTURE);
  const b = generatePlugin(FIXTURE);
  assert.deepEqual([...a.files.keys()].sort(), [...b.files.keys()].sort());
  for (const [k, v] of a.files) assert.equal(String(v), String(b.files.get(k)), k);
});

test('every target gets its own layout', () => {
  const { files } = generatePlugin(FIXTURE);
  for (const rel of [
    'dist/opencode/.opencode/skills/hello/SKILL.md',
    'dist/opencode/.opencode/agents/reviewer.md',
    'dist/opencode/.opencode/plugins/ak-sample.js',
    'dist/opencode/opencode.json',
    'dist/agy/plugin.json',
    'dist/agy/hooks.json',
    'dist/agy/mcp_config.json',
    'dist/agy/rules/AGENTS.md',
    'dist/agy/agents/reviewer.md',
    'dist/codex/.codex-plugin/plugin.json',
    'dist/codex/.mcp.json',
    'dist/codex/AGENTS.fragment.md',
    'dist/kilo/.kilo/kilo.json',
    'dist/kilo/.kilo/skills/hello/SKILL.md',
    'dist/copilot/plugin.json',
    'dist/copilot/.mcp.json',
    'dist/skills/hello/SKILL.md',
    'dist/skills/hello/references/guide.md',
    'dist/capability-matrix.json',
    'workflows/fan.js',
  ]) {
    assert.ok(files.has(rel), `missing ${rel}`);
  }
  const opencode = JSON.parse(text(files, 'dist/opencode/opencode.json'));
  assert.deepEqual(opencode.mcp.servers.echo.command, ['node', '.opencode/ak/ak-sample/src/server.mjs']);
  assert.equal(opencode.mcp.servers.echo.environment.SAMPLE_API_KEY, '{env:AK_SAMPLE_API_KEY}');
  const kilo = JSON.parse(text(files, 'dist/kilo/.kilo/kilo.json'));
  assert.equal(kilo.mcp.echo.type, 'local');
  const codex = JSON.parse(text(files, 'dist/codex/.mcp.json'));
  assert.deepEqual(codex.mcpServers.echo.args, ['${PLUGIN_ROOT}/src/server.mjs']);
  const codexManifest = JSON.parse(text(files, 'dist/codex/.codex-plugin/plugin.json'));
  assert.equal(codexManifest.skills, './skills');
  const agyAgent = parseFrontmatter(text(files, 'dist/agy/agents/reviewer.md'));
  assert.deepEqual(agyAgent.frontmatter.tools, ['view_file', 'grep_search', 'find_by_name']);
  assert.equal(agyAgent.frontmatter.model, undefined);
  const ocAgent = parseFrontmatter(text(files, 'dist/opencode/.opencode/agents/reviewer.md'));
  assert.equal(ocAgent.frontmatter.mode, 'subagent');
  assert.ok(Array.isArray(ocAgent.frontmatter.permissions));
});

test('no setting value, Claude placeholder or private path reaches config output', () => {
  const { files } = generatePlugin(FIXTURE);
  for (const [rel, v] of files) {
    if (rel.includes('/hooks/scripts/') || rel.includes('/src/') || rel === 'dist/capability-matrix.json') continue;
    const s = String(v);
    assert.ok(!s.includes('${user_config.'), `${rel} keeps a user_config placeholder`);
    assert.ok(!s.includes('${CLAUDE_PLUGIN_ROOT}'), `${rel} keeps CLAUDE_PLUGIN_ROOT`);
    assert.deepEqual(scanEmittedForSensitiveLeaks(rel, s), []);
  }
  const agyMcp = JSON.parse(text(files, 'dist/agy/mcp_config.json'));
  assert.deepEqual(
    agyMcp.mcpServers.echo.variables.map((v: { name: string }) => v.name),
    ['AK_SAMPLE_API_KEY', 'AK_SAMPLE_BASE_URL'],
  );
});

test('hooks stay async and unsupported events are logged as drops', () => {
  const { files, matrix } = generatePlugin(FIXTURE);
  const agyHooks = JSON.parse(text(files, 'dist/agy/hooks.json'))['ak-sample'];
  const handlers = [...agyHooks.PostToolUse.flatMap((g: { hooks: unknown[] }) => g.hooks), ...agyHooks.SessionStart];
  assert.ok(handlers.length >= 2);
  for (const h of handlers) assert.equal((h as { async: boolean }).async, true);
  assert.equal(agyHooks.PostToolUse[0].matcher, 'replace_file_content|multi_replace_file_content|write_to_file');
  assert.equal(agyHooks.PostToolUse[0].hooks[0].command, 'node ./hooks/scripts/log.mjs');
  const plugin = text(files, 'dist/opencode/.opencode/plugins/ak-sample.js');
  assert.ok(!plugin.includes('await run('), 'OpenCode hooks must not be awaited');
  for (const target of ['agy', 'opencode']) {
    const drops = matrix.targets[target]?.drops ?? [];
    assert.ok(
      drops.some(d => d.component === 'hooks' && d.feature === 'SessionEnd'),
      `${target} must log the SessionEnd drop`,
    );
    assert.ok(
      drops.some(d => d.feature.includes('asyncRewake')),
      `${target} must log asyncRewake`,
    );
  }
});

test('capability matrix logs what each tier cannot express', () => {
  const { matrix } = generatePlugin(FIXTURE);
  assert.equal(matrix.targets.claude?.tier, 'source');
  const feats = (t: string) => (matrix.targets[t]?.drops ?? []).map(d => `${d.component}:${d.feature}`);
  for (const t of ['codex', 'kilo', 'copilot']) {
    assert.ok(feats(t).includes('agents:all'), `${t} drops agents`);
    assert.ok(feats(t).includes('hooks:all'), `${t} drops hooks`);
    assert.ok(feats(t).includes('workflows:all'), `${t} drops workflows`);
  }
  for (const c of ['agents:all', 'hooks:all', 'mcpServers:all', 'workflows:all']) {
    assert.ok(feats('skills').includes(c), `skills drops ${c}`);
  }
  for (const t of Object.values(matrix.targets)) {
    for (const d of t.drops) assert.ok(['VERIFIED', 'LIKELY', 'GUESS'].includes(d.status));
  }
});

test('a sync hook is coerced with a warning and rejected in strict mode', t => {
  const dir = copyFixture(t);
  const file = path.join(dir, 'hooks', 'hooks.json');
  const hooks = JSON.parse(fs.readFileSync(file, 'utf8'));
  delete hooks.hooks.PostToolUse[0].hooks[0].async;
  fs.writeFileSync(file, JSON.stringify(hooks));
  assert.throws(() => buildPluginModel(dir, { strictAsyncHooks: true }), /not marked async/);
  const model = buildPluginModel(dir);
  assert.ok(model.warnings.some(w => w.includes('Coerced to async')));
  assert.equal(model.hooks.PostToolUse?.[0]?.hooks[0]?.async, true);
});

test('a sensitive setting with a default is rejected', t => {
  const dir = copyFixture(t);
  const file = path.join(dir, '.claude-plugin', 'plugin.json');
  const manifest = JSON.parse(fs.readFileSync(file, 'utf8'));
  manifest.userConfig.api_key.default = 'not-allowed';
  fs.writeFileSync(file, JSON.stringify(manifest));
  assert.throws(() => buildPluginModel(dir), /must not declare a non-empty default/);
});

test('generation refuses output that holds a secret or a user path', t => {
  const token = `gh${'p_'}${'a'.repeat(36)}`;
  const userPath = `C:${'/Users/'}alice/notes`;
  for (const leak of [token, userPath]) {
    const dir = copyFixture(t);
    fs.appendFileSync(path.join(dir, 'skills', 'hello', 'SKILL.md'), `\nSee ${leak}\n`);
    assert.throws(() => generatePlugin(dir), /sensitive content found/);
  }
});

test('placeholders map per target and never inline values', () => {
  const m = mapPlaceholders(
    'node ${CLAUDE_PLUGIN_ROOT}/s.js $CLAUDE_PLUGIN_DATA ${user_config.api_key}',
    { root: 'R', data: 'D', project: '.' },
    'opencode',
    'ak-x',
    { api_key: { key: 'api_key', type: 'string', title: 'k', description: 'd', sensitive: true } },
  );
  assert.equal(m.text, 'node R/s.js D {env:AK_X_API_KEY}');
  assert.deepEqual(m.referencedSensitiveKeys, ['api_key']);
  assert.ok(m.usedRoot && m.usedData);
});

test('workflow inlining is idempotent and catches cycles and missing fragments', t => {
  const dir = copyFixture(t);
  const [first] = inlinePluginWorkflows(dir);
  assert.ok(first);
  assert.ok(first.content.includes('function batchByChars'));
  assert.ok(!/^\s*import\s/m.test(first.content));
  assert.deepEqual(first.warnings, []);
  fs.rmSync(path.join(dir, 'src', 'workflows'), { recursive: true });
  const [again] = inlinePluginWorkflows(dir);
  assert.equal(again?.content, first.content);

  fs.writeFileSync(path.join(dir, 'workflows', 'loop.js'), '// @inline ./loop.js\n');
  assert.throws(() => inlinePluginWorkflows(dir), /Circular/);
  fs.writeFileSync(path.join(dir, 'workflows', 'loop.js'), '// @inline ./missing.js\n');
  assert.throws(() => inlinePluginWorkflows(dir), /not found/);
});

test('regen diff finds changed, missing and extra files', t => {
  const dir = copyFixture(t);
  const result = generatePlugin(dir);
  writeGenerated(result);
  assert.deepEqual(diffGenerated(result), []);
  fs.appendFileSync(path.join(dir, 'dist', 'agy', 'plugin.json'), ' ');
  fs.writeFileSync(path.join(dir, 'dist', 'stray.txt'), 'x');
  fs.rmSync(path.join(dir, 'dist', 'skills', 'hello', 'SKILL.md'));
  assert.deepEqual(diffGenerated(generatePlugin(dir)), [
    'changed: dist/agy/plugin.json',
    'extra: dist/stray.txt',
    'missing: dist/skills/hello/SKILL.md',
  ]);
});

test('cli gen --check fails until gen runs', t => {
  const dir = copyFixture(t);
  fs.rmSync(path.join(dir, 'dist'), { recursive: true });
  t.mock.method(console, 'log', () => {});
  assert.equal(main(['gen', dir, '--check']), 1);
  assert.equal(main(['gen', dir]), 0);
  assert.equal(main(['gen', dir, '--check']), 0);
  assert.throws(() => main(['gen', dir, '--targets', 'nope']), /Unknown target/);
});

test('static capability matrix file is current', () => {
  assert.equal(syncMatrix(true), true);
});

test('agy validate --strict accepts the agy output', t => {
  const probe = spawnSync('agy', ['plugin', '--help'], { encoding: 'utf8', timeout: 30_000, windowsHide: true });
  if (probe.error) {
    t.skip('agy CLI not installed');
    return;
  }
  const res = spawnSync('agy', ['plugin', 'validate', path.join(FIXTURE, 'dist', 'agy'), '--strict', '--json'], {
    encoding: 'utf8',
    timeout: 60_000,
    windowsHide: true,
  });
  assert.equal(res.status, 0, `${res.stdout}\n${res.stderr}`);
});
