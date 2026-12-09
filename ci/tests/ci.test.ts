// CI script tests with temp fixtures and fake command runners. No real claude or agy calls.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test, { type TestContext } from 'node:test';
import { fileURLToPath } from 'node:url';
import { generatePlugin, writeGenerated } from '../../tools/generator/src/generate.ts';
import { runEvalAll } from '../eval-all.ts';
import { runRegenCheck } from '../regen-check.ts';
import { loadDenyTerms, runSanitizeGate } from '../sanitize-gate.ts';
import { runValidateAll, validatePluginStructure } from '../validate-all.ts';

const here = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(here, '..', '..');
const FIXTURE = path.join(REPO, 'tools', 'generator', 'tests', 'fixtures', 'sample-plugin');

function tempDir(t: TestContext): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ak-ci-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

/** A marketplace-shaped temp root with the fixture copied to plugins/sample. */
function marketplace(t: TestContext): { root: string; plugin: string } {
  const root = tempDir(t);
  const plugin = path.join(root, 'plugins', 'sample');
  fs.cpSync(FIXTURE, plugin, { recursive: true });
  return { root, plugin };
}

type Call = { cmd: string; args: string[] };
function fakeRunner(calls: Call[], status = 0) {
  return (cmd: string, args: string[]) => {
    calls.push({ cmd, args });
    return { status, stdout: 'Validation passed', stderr: '' };
  };
}

test('sanitize gate passes a clean folder', t => {
  const dir = tempDir(t);
  fs.writeFileSync(
    path.join(dir, 'README.md'),
    '# Clean\n\nNothing secret here. Paths like C:/Users/you are placeholders.\n',
  );
  fs.writeFileSync(path.join(dir, '.env.example'), 'API_TOKEN=\n');
  assert.equal(runSanitizeGate({ rootDir: dir, useGit: false }).verdict, 'PASS');
});

test('sanitize gate fails on secrets, private paths and dangerous files, and truncates samples', t => {
  const dir = tempDir(t);
  const token = `gh${'p_'}${'b'.repeat(36)}`;
  fs.writeFileSync(path.join(dir, 'a.md'), `token ${token}\n`);
  fs.writeFileSync(path.join(dir, 'b.md'), `see C:${'/Users/'}alice/x and D:${'/ws/'}repos\n`);
  fs.writeFileSync(path.join(dir, 'c.md'), `mail ${'someone'}@${'gmail'}.com\n`);
  fs.writeFileSync(path.join(dir, '.env'), 'X=1\n');
  const report = runSanitizeGate({ rootDir: dir, useGit: false });
  assert.equal(report.verdict, 'FAIL');
  const labels = report.findings.map(f => f.label);
  for (const l of [
    'GitHub classic token',
    'Windows user directory path',
    'local workspace drive path',
    'personal email address',
    'environment secrets file',
  ]) {
    assert.ok(labels.includes(l), `missing finding: ${l}`);
  }
  for (const f of report.findings) assert.ok(!f.sample.includes(token), 'a full secret was printed');
});

test('sanitize gate applies deny terms from a file and warns on loopback ports', t => {
  const dir = tempDir(t);
  const denyFile = path.join(tempDir(t), 'deny.txt');
  fs.writeFileSync(denyFile, '# private terms\nacme-internal-host\n');
  fs.writeFileSync(path.join(dir, 'a.md'), 'Talk to ACME-internal-host now.\n');
  fs.writeFileSync(path.join(dir, 'b.md'), `Local server at http://${'localhost'}:${'3000'}.\n`);
  const report = runSanitizeGate({ rootDir: dir, useGit: false, extraRules: loadDenyTerms(denyFile) });
  assert.equal(report.verdict, 'FAIL');
  const deny = report.findings.find(f => f.label === 'deny-list term');
  assert.ok(deny);
  assert.ok(!deny.sample.toLowerCase().includes('internal-host'), 'deny term printed in full');
  assert.ok(report.findings.some(f => f.severity === 'WARNING' && f.file === 'b.md'));
  fs.rmSync(path.join(dir, 'a.md'));
  assert.equal(runSanitizeGate({ rootDir: dir, useGit: false }).verdict, 'PASS WITH WARNINGS');
});

test('deny terms match whole words, not letters inside other words', t => {
  const dir = tempDir(t);
  const denyFile = path.join(tempDir(t), 'deny.txt');
  fs.writeFileSync(denyFile, 'zq\n');
  fs.writeFileSync(path.join(dir, 'a.md'), 'Run azqb and zqueue here.\n');
  assert.equal(runSanitizeGate({ rootDir: dir, useGit: false, extraRules: loadDenyTerms(denyFile) }).verdict, 'PASS');
  fs.writeFileSync(path.join(dir, 'b.md'), 'Talk to ZQ today.\n');
  assert.equal(runSanitizeGate({ rootDir: dir, useGit: false, extraRules: loadDenyTerms(denyFile) }).verdict, 'FAIL');
});

test('sanitize gate passes this repository', () => {
  const report = runSanitizeGate({ rootDir: REPO, useGit: true });
  assert.notEqual(report.verdict, 'FAIL', JSON.stringify(report.findings, null, 2));
});

test('validate-all calls claude validate --strict and agy validate per plugin', t => {
  const { root, plugin } = marketplace(t);
  const calls: Call[] = [];
  const summary = runValidateAll({ rootDir: root, runner: fakeRunner(calls) });
  assert.equal(summary.ok, true, JSON.stringify(summary.plugins[0]?.structureIssues));
  assert.deepEqual(calls[0], { cmd: 'claude', args: ['plugin', 'validate', '--strict', plugin] });
  assert.deepEqual(calls[1], {
    cmd: 'agy',
    args: ['plugin', 'validate', '--strict', '--json', path.join(plugin, 'dist', 'agy')],
  });
  const failing = runValidateAll({ rootDir: root, runner: fakeRunner([], 1) });
  assert.equal(failing.ok, false);
});

test('structure check flags sync hooks, long skill descriptions and missing names', t => {
  const { plugin } = marketplace(t);
  const hooksFile = path.join(plugin, 'hooks', 'hooks.json');
  const hooks = JSON.parse(fs.readFileSync(hooksFile, 'utf8'));
  hooks.hooks.PostToolUse[0].hooks[0].async = false;
  fs.writeFileSync(hooksFile, JSON.stringify(hooks));
  fs.writeFileSync(
    path.join(plugin, 'skills', 'hello', 'SKILL.md'),
    `---\nname: hello\ndescription: ${'x'.repeat(301)}\n---\n\nBody.\n`,
  );
  fs.writeFileSync(path.join(plugin, 'agents', 'nameless.md'), '---\ndescription: d\n---\n\nBody.\n');
  const messages = validatePluginStructure(plugin).issues.map(i => i.message);
  assert.ok(messages.some(m => m.includes('must set "async": true')));
  assert.ok(messages.some(m => m.includes('301 characters')));
  assert.ok(messages.some(m => m.includes('Agent frontmatter must declare a non-empty name')));
});

test('eval-all runs claude plugin eval with the threshold, skips plugins without evals', t => {
  const { root, plugin } = marketplace(t);
  const calls: Call[] = [];
  const none = runEvalAll({ rootDir: root, threshold: 0.8, runner: fakeRunner(calls) });
  assert.equal(none.ok, true);
  assert.equal(none.results[0]?.skipped, true);
  assert.equal(calls.length, 0);
  assert.equal(runEvalAll({ rootDir: root, threshold: 0.8, requireEvals: true }).ok, false);

  fs.mkdirSync(path.join(plugin, 'evals', 'greets'), { recursive: true });
  fs.writeFileSync(path.join(plugin, 'evals', 'greets', 'prompt.md'), 'Say hello.\n');
  const run = runEvalAll({ rootDir: root, threshold: 0.8, runner: fakeRunner(calls) });
  assert.equal(run.ok, true);
  assert.deepEqual(calls[0]?.args, ['plugin', 'eval', '--threshold', '0.8', '--trust-plugin', '--no-publish', plugin]);
  assert.equal(runEvalAll({ rootDir: root, threshold: 0.8, runner: fakeRunner([], 1) }).ok, false);
  assert.throws(() => runEvalAll({ rootDir: root, threshold: 2 }), /between 0 and 1/);
});

test('regen-check passes current output and fails on drift', t => {
  const { root, plugin } = marketplace(t);
  writeGenerated(generatePlugin(plugin));
  assert.equal(runRegenCheck({ rootDir: root }).ok, true);
  fs.appendFileSync(path.join(plugin, 'skills', 'hello', 'SKILL.md'), '\nNew line.\n');
  const drift = runRegenCheck({ rootDir: root });
  assert.equal(drift.ok, false);
  assert.ok(drift.plugins[0]?.diffs.includes('changed: dist/agy/skills/hello/SKILL.md'));
});

test('regen-check skips plugins with no dist unless required', t => {
  const { root, plugin } = marketplace(t);
  fs.rmSync(path.join(plugin, 'dist'), { recursive: true });
  fs.rmSync(path.join(plugin, 'src', 'workflows'), { recursive: true });
  assert.equal(runRegenCheck({ rootDir: root }).plugins[0]?.skipped, true);
  assert.equal(runRegenCheck({ rootDir: root, requireDist: true }).ok, false);
});
