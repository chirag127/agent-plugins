// OpenCode V2 target and project install: permissions, skill paths, hook plugin runtime, install rules.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test, { type TestContext } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { main } from '../src/cli.ts';
import { agentPermissions } from '../src/emit/opencode.ts';
import { generatePlugin } from '../src/generate.ts';
import { componentId, installOpencode, rewriteProjectPaths } from '../src/install.ts';
import { parseFrontmatter } from '../src/util/frontmatter.ts';

const here = path.dirname(fileURLToPath(import.meta.url));
const FIXTURE = path.join(here, 'fixtures', 'sample-plugin');

function tempDir(t: TestContext): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ak-oc-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function copyFixture(t: TestContext): string {
  const dest = path.join(tempDir(t), 'p');
  fs.cpSync(FIXTURE, dest, { recursive: true });
  return dest;
}

function tempProject(t: TestContext): string {
  const dir = path.join(tempDir(t), 'project');
  fs.mkdirSync(dir);
  return dir;
}

const read = (file: string) => fs.readFileSync(file, 'utf8');

test('agent permissions follow tools and disallowedTools with V2 action names', () => {
  assert.deepEqual(agentPermissions({ tools: ['Read', 'Grep', 'Bash'], disallowedTools: [] }), [
    { action: 'edit', resource: '*', effect: 'deny' },
    { action: 'subagent', resource: '*', effect: 'deny' },
  ]);
  // A disallowedTools-only agent (no tools list) must still lose edit and shell.
  assert.deepEqual(agentPermissions({ tools: [], disallowedTools: ['Write', 'Edit', 'Bash'] }), [
    { action: 'edit', resource: '*', effect: 'deny' },
    { action: 'shell', resource: '*', effect: 'deny' },
  ]);
  assert.deepEqual(agentPermissions({ tools: [], disallowedTools: [] }), []);
  assert.deepEqual(agentPermissions({ tools: ['Read', 'PowerShell', 'Edit', 'Agent'], disallowedTools: [] }), []);
});

test('plugin-root skill paths point at the emitted .opencode/skills folder', t => {
  const dir = copyFixture(t);
  fs.appendFileSync(
    path.join(dir, 'agents', 'reviewer.md'),
    '\nRead ${CLAUDE_PLUGIN_ROOT}/skills/hello/references/guide.md first.\n',
  );
  const { files } = generatePlugin(dir, { targets: ['opencode'] });
  const body = String(files.get('dist/opencode/.opencode/agents/reviewer.md'));
  assert.ok(body.includes('Read .opencode/skills/hello/references/guide.md first.'), body);
  assert.ok(!body.includes('.opencode/ak/ak-sample/skills/'), body);
});

test('each skill gets a command that loads it', () => {
  const { files } = generatePlugin(FIXTURE, { targets: ['opencode'] });
  const cmd = parseFrontmatter(String(files.get('dist/opencode/.opencode/commands/hello.md')));
  assert.equal(cmd.frontmatter.description, 'Say hello in short sentences. Use when the user asks for a greeting.');
  assert.ok(cmd.body.includes('`hello` skill'));
  assert.ok(cmd.body.includes('$ARGUMENTS'));
});

test('local MCP servers get the plugin root and data variables', () => {
  const { files } = generatePlugin(FIXTURE, { targets: ['opencode'] });
  const env = JSON.parse(String(files.get('dist/opencode/opencode.json'))).mcp.servers.echo.environment;
  assert.equal(env.CLAUDE_PLUGIN_ROOT, '.opencode/ak/ak-sample');
  assert.equal(env.CLAUDE_PLUGIN_DATA, '.opencode/ak-data/ak-sample');
});

test('helpers: component IDs and absolute path rewrite', () => {
  assert.equal(componentId('.opencode/skills/hello/references/guide.md'), 'skill:hello');
  assert.equal(componentId('.opencode/agents/lang/ts.md'), 'agent:lang/ts');
  assert.equal(componentId('.opencode/plugins/ak-x.js'), 'plugin:ak-x');
  assert.equal(componentId('.opencode/ak/ak-x/src/a.ts'), undefined);
  const dir = path.resolve('/proj');
  const abs = dir.replace(/\\/g, '/');
  assert.equal(
    rewriteProjectPaths('see .opencode/skills/x and `.opencode/ak/y/z.ts` but not a.opencode/skills', dir),
    `see ${abs}/.opencode/skills/x and \`${abs}/.opencode/ak/y/z.ts\` but not a.opencode/skills`,
  );
});

test('install writes the project .opencode folder with absolute paths and reports what needs registration', t => {
  const project = tempProject(t);
  const result = installOpencode([FIXTURE], { projectDir: project, skillRoots: [] });
  const oc = path.join(project, '.opencode');
  for (const rel of [
    'agents/reviewer.md',
    'commands/hello.md',
    'plugins/ak-sample.js',
    'skills/hello/SKILL.md',
    'skills/hello/references/guide.md',
    'ak/ak-sample/hooks/scripts/log.mjs',
    'ak/ak-sample/.ak-installed.json',
  ]) {
    assert.ok(fs.existsSync(path.join(oc, rel)), `missing ${rel}`);
  }
  assert.equal(fs.existsSync(path.join(oc, 'opencode.json')), false, 'MCP is merged only with withMcp');
  assert.ok(read(path.join(oc, '.gitignore')).includes('ak-data/'));
  assert.ok(result.register.some(r => r.startsWith('mcp server echo (ak-sample)')));
  assert.ok(result.register.some(r => r.startsWith('env AK_SAMPLE_API_KEY (ak-sample)')));

  installOpencode([FIXTURE], { projectDir: project, skillRoots: [], withMcp: true });
  const servers = JSON.parse(read(path.join(oc, 'opencode.json'))).mcp.servers;
  const abs = path.resolve(project).replace(/\\/g, '/');
  assert.deepEqual(servers.echo.command, ['node', `${abs}/.opencode/ak/ak-sample/src/server.mjs`]);
  assert.equal(servers.echo.environment.SAMPLE_API_KEY, '{env:AK_SAMPLE_API_KEY}');
});

test('reinstall removes files the plugin no longer ships and keeps other files', t => {
  const dir = copyFixture(t);
  const project = tempProject(t);
  installOpencode([dir], { projectDir: project, skillRoots: [] });
  const own = path.join(project, '.opencode', 'agents', 'mine.md');
  fs.writeFileSync(own, 'keep');
  fs.rmSync(path.join(dir, 'agents', 'reviewer.md'));
  installOpencode([dir], { projectDir: project, skillRoots: [] });
  assert.equal(fs.existsSync(path.join(project, '.opencode', 'agents', 'reviewer.md')), false);
  assert.equal(read(own), 'keep');
});

test('install refuses duplicate skills, foreign files and excludes named plugins', t => {
  const project = tempProject(t);
  const other = path.join(tempDir(t), 'skills');
  fs.mkdirSync(path.join(other, 'hello'), { recursive: true });
  fs.writeFileSync(path.join(other, 'hello', 'SKILL.md'), '---\nname: hello\ndescription: x\n---\n');
  assert.throws(() => installOpencode([FIXTURE], { projectDir: project, skillRoots: [other] }), /skill:hello/);

  fs.mkdirSync(path.join(project, '.opencode', 'agents'), { recursive: true });
  fs.writeFileSync(path.join(project, '.opencode', 'agents', 'reviewer.md'), 'hand written');
  assert.throws(() => installOpencode([FIXTURE], { projectDir: project, skillRoots: [] }), /was not installed by/);
  assert.equal(read(path.join(project, '.opencode', 'agents', 'reviewer.md')), 'hand written');

  const skipped = installOpencode([FIXTURE], { projectDir: project, skillRoots: [], exclude: ['ak-sample'] });
  assert.deepEqual(skipped.skipped, ['ak-sample']);
  assert.deepEqual(skipped.plugins, []);
});

test('cli install needs --project and plugin folders', t => {
  t.mock.method(console, 'log', () => {});
  assert.throws(() => main(['install', FIXTURE]), /--project/);
  const project = tempProject(t);
  assert.throws(() => main(['install', '--project', project]), /plugin folders or --all/);
});

test('installed hook plugin runs a Claude hook in the background with V2 tool names and plugin paths', async t => {
  const project = tempProject(t);
  fs.writeFileSync(path.join(project, 'package.json'), '{"type":"module"}\n');
  installOpencode([FIXTURE], { projectDir: project, skillRoots: [] });
  const sub = path.join(project, 'sub');
  fs.mkdirSync(sub);

  const plugin = (await import(pathToFileURL(path.join(project, '.opencode', 'plugins', 'ak-sample.js')).href)).default;
  assert.equal(plugin.id, 'ak-sample');
  // TUI-like context without tool hooks: setup must be a no-op.
  assert.equal(typeof (await plugin.setup({})), 'function');

  const hooks = new Map<string, (event: unknown) => unknown>();
  let disposed = 0;
  const register = async (name: string, cb: (event: unknown) => unknown) => {
    hooks.set(name, cb);
    return { dispose: async () => void disposed++ };
  };
  const cleanup = await plugin.setup({ location: { directory: sub }, tool: { hook: register } });
  assert.ok(hooks.has('execute.after'), 'PostToolUse maps to execute.after');
  // The fixture matcher is Edit|Write: a read must not run it, an edit must.
  assert.equal(hooks.get('execute.after')?.({ tool: 'read', input: { path: 'a.txt' } }), undefined);
  assert.equal(hooks.get('execute.after')?.({ tool: 'edit', input: { path: 'a.txt' } }), undefined);

  const log = path.join(project, '.opencode', 'ak-data', 'ak-sample', 'events.log');
  const deadline = Date.now() + 15_000;
  const want = 'SessionStart\nPostToolUse\n';
  while (Date.now() < deadline) {
    if (fs.existsSync(log) && [...read(log).matchAll(/\n/g)].length >= 2) break;
    await new Promise(r => setTimeout(r, 100));
  }
  assert.ok(fs.existsSync(log), 'hook wrote into CLAUDE_PLUGIN_DATA under the project .opencode folder');
  assert.deepEqual(read(log).split('\n').filter(Boolean).sort(), want.split('\n').filter(Boolean).sort());
  await cleanup();
  assert.equal(disposed, 1);
});
