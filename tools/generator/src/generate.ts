// One-source generation: inline workflows, build the neutral model, emit every target, refuse leaks.
import fs from 'node:fs';
import path from 'node:path';
import { TARGET_SPECS } from './capabilities.ts';
import { asText } from './emit/common.ts';
import { EMITTERS } from './emit/index.ts';
import { inlinePluginWorkflows } from './inline/workflows.ts';
import { buildPluginModel } from './model/build.ts';
import { ALL_EMIT_TARGETS, type CapabilityDrop, type EmitTarget, type PluginCapabilityMatrix } from './types.ts';
import { resolveContained, stableJson, walkFilesSorted } from './util/fs.ts';
import { scanEmittedForSensitiveLeaks } from './util/placeholders.ts';

export interface GenerateOptions {
  targets?: readonly EmitTarget[];
  strictAsyncHooks?: boolean;
}

export interface GenerateResult {
  pluginDir: string;
  pluginName: string;
  /** Paths relative to the plugin root: dist/** and inlined workflows/*.js. */
  files: Map<string, string | Buffer>;
  matrix: PluginCapabilityMatrix;
  drops: CapabilityDrop[];
  warnings: string[];
}

export function generatePlugin(pluginDir: string, options: GenerateOptions = {}): GenerateResult {
  const root = path.resolve(pluginDir);
  const targets = options.targets ?? ALL_EMIT_TARGETS;
  const files = new Map<string, string | Buffer>();
  const warnings: string[] = [];

  const inlined = inlinePluginWorkflows(root);
  for (const wf of inlined) {
    warnings.push(...wf.warnings);
    if (wf.source === 'src' || wf.inlinedFragments.length > 0) files.set(wf.relPath, wf.content);
  }

  const model = buildPluginModel(root, { strictAsyncHooks: options.strictAsyncHooks });
  for (const wf of inlined) {
    if (!model.workflows.some(w => w.relPath === wf.relPath)) {
      model.workflows.push({ name: path.posix.basename(wf.relPath, '.js'), relPath: wf.relPath, content: wf.content });
    }
  }
  warnings.push(...model.warnings);

  const matrix: PluginCapabilityMatrix = {
    schemaVersion: 1,
    plugin: model.manifest.name,
    version: model.manifest.version ?? '0.0.0',
    sourceFormat: 'claude-code',
    warnings,
    targets: {
      claude: {
        tier: 'source',
        formatStatus: 'VERIFIED',
        install: TARGET_SPECS.claude.install,
        emittedFiles: 0,
        notes: ['Source format. Validate it in place with claude plugin validate.'],
        drops: [],
      },
    },
  };

  const drops: CapabilityDrop[] = [];
  for (const target of targets) {
    const result = EMITTERS[target](model);
    for (const [rel, content] of result.files) files.set(`dist/${target}/${rel}`, content);
    drops.push(...result.drops);
    matrix.targets[target] = {
      tier: TARGET_SPECS[target].tier,
      formatStatus: result.formatStatus,
      install: TARGET_SPECS[target].install,
      emittedFiles: result.files.size,
      notes: [...result.notes].sort(),
      drops: result.drops.map(({ component, feature, reason, status }) => ({ component, feature, reason, status })),
    };
  }
  files.set('dist/capability-matrix.json', stableJson(matrix));

  const violations: string[] = [];
  for (const [rel, content] of files) {
    const text = typeof content === 'string' ? content : asText(content);
    if (text !== undefined) violations.push(...scanEmittedForSensitiveLeaks(rel, text));
  }
  if (violations.length > 0) {
    throw new Error(`Refusing to emit ${model.manifest.name}: sensitive content found.\n${violations.join('\n')}`);
  }

  return { pluginDir: root, pluginName: model.manifest.name, files, matrix, drops, warnings };
}

function normalized(content: string | Buffer): Buffer {
  const buf = typeof content === 'string' ? Buffer.from(content, 'utf8') : content;
  const text = asText(buf);
  return text === undefined ? buf : Buffer.from(text.replace(/\r\n/g, '\n'), 'utf8');
}

/** Write dist/ from scratch and update inlined workflows that changed. Returns written paths. */
export function writeGenerated(result: GenerateResult): string[] {
  const written: string[] = [];
  fs.rmSync(path.join(result.pluginDir, 'dist'), { recursive: true, force: true });
  for (const rel of [...result.files.keys()].sort()) {
    const content = result.files.get(rel);
    if (content === undefined) continue;
    const dest = resolveContained(result.pluginDir, rel);
    const data = normalized(content);
    if (!rel.startsWith('dist/') && fs.existsSync(dest) && normalized(fs.readFileSync(dest)).equals(data)) continue;
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, data);
    written.push(rel);
  }
  return written;
}

/** Compare generated output with disk. Returns sorted diff lines; empty means up to date. */
export function diffGenerated(result: GenerateResult): string[] {
  const diffs: string[] = [];
  const actual = new Set(walkFilesSorted(path.join(result.pluginDir, 'dist')).map(p => `dist/${p}`));
  for (const [rel, content] of result.files) {
    actual.delete(rel);
    const full = path.join(result.pluginDir, rel);
    if (!fs.existsSync(full)) diffs.push(`missing: ${rel}`);
    else if (!normalized(fs.readFileSync(full)).equals(normalized(content))) diffs.push(`changed: ${rel}`);
  }
  for (const rel of actual) diffs.push(`extra: ${rel}`);
  return diffs.sort();
}
