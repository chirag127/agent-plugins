// Inlines shared JS fragments into Claude Code workflows (workflows cannot use import()).
import fs from 'node:fs';
import path from 'node:path';
import { resolveContained, toPosix, walkFilesSorted } from '../util/fs.ts';

const INLINE_DIRECTIVE_RE = /^([ \t]*)\/\/\s*@inline\s+(\S+)\s*$/;
const INLINE_BEGIN_RE = /^([ \t]*)\/\/\s*@inline-begin\s+(\S+)\s*$/;
const INLINE_END_RE = /^([ \t]*)\/\/\s*@inline-end\s+(\S+)\s*$/;
const RELATIVE_IMPORT_RE = /^import\s+(?:\{[^}]*\}|\*\s+as\s+\w+|\w+)\s+from\s+['"](\.[^'"]+)['"]\s*;?\s*$/;

export interface InlineWorkflowResult {
  relPath: string;
  /** src: built from src/workflows; inplace: a workflows/*.js file with inline markers. */
  source: 'src' | 'inplace';
  content: string;
  inlinedFragments: string[];
  warnings: string[];
}

function stripExportKeywords(source: string): string {
  return source
    .replace(/^export\s+default\s+/gm, '')
    .replace(/^export\s+(?=(?:async\s+)?(?:function|const|let|var|class)\b)/gm, '');
}

function loadFragment(
  pluginRoot: string,
  fromFileDir: string,
  specifier: string,
  stack: Set<string>,
  collected: Set<string>,
): { body: string; rel: string } {
  const candidate = path.resolve(fromFileDir, specifier);
  const relFromRoot = toPosix(path.relative(pluginRoot, candidate));
  const safePath = resolveContained(pluginRoot, relFromRoot);

  if (stack.has(safePath)) {
    throw new Error(`Circular workflow fragment inline detected: ${relFromRoot}`);
  }
  if (!fs.existsSync(safePath) || !fs.statSync(safePath).isFile()) {
    throw new Error(`Workflow fragment not found: ${specifier} (resolved to ${relFromRoot})`);
  }

  stack.add(safePath);
  collected.add(relFromRoot);
  const raw = fs.readFileSync(safePath, 'utf8').replace(/\r\n/g, '\n');
  const expanded = expandWorkflowText(pluginRoot, path.dirname(safePath), raw, stack, collected);
  stack.delete(safePath);

  return { body: stripExportKeywords(expanded).trimEnd(), rel: relFromRoot };
}

/** Write one inlined block. Markers name the fragment relative to the plugin root, so re-inlining works anywhere. */
function pushBlock(out: string[], indent: string, frag: { body: string; rel: string }): void {
  out.push(`${indent}// @inline-begin ${frag.rel}`);
  for (const fLine of frag.body.split('\n')) out.push(fLine ? `${indent}${fLine}` : '');
  out.push(`${indent}// @inline-end ${frag.rel}`);
}

function expandWorkflowText(
  pluginRoot: string,
  currentDir: string,
  source: string,
  stack: Set<string>,
  collected: Set<string>,
): string {
  const lines = source.replace(/\r\n/g, '\n').split('\n');
  const out: string[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    // Idempotent update of an existing @inline-begin ... @inline-end block.
    const beginMatch = INLINE_BEGIN_RE.exec(line);
    if (beginMatch) {
      const indent = beginMatch[1];
      const specifier = beginMatch[2];
      let endIdx = -1;
      for (let j = i + 1; j < lines.length; j++) {
        const endMatch = INLINE_END_RE.exec(lines[j]);
        if (endMatch && endMatch[2] === specifier) {
          endIdx = j;
          break;
        }
      }
      if (endIdx === -1) {
        throw new Error(`Unclosed // @inline-begin ${specifier}`);
      }
      pushBlock(out, indent, loadFragment(pluginRoot, pluginRoot, specifier, stack, collected));
      i = endIdx;
      continue;
    }

    // Fresh // @inline <path> directive.
    const dirMatch = INLINE_DIRECTIVE_RE.exec(line);
    if (dirMatch) {
      const indent = dirMatch[1];
      const specifier = dirMatch[2];
      pushBlock(out, indent, loadFragment(pluginRoot, currentDir, specifier, stack, collected));
      continue;
    }

    // Relative ES import in src/workflows/*.js -> inline the module body.
    const importMatch = RELATIVE_IMPORT_RE.exec(line.trim());
    if (importMatch) {
      const specifier = importMatch[1];
      pushBlock(out, '', loadFragment(pluginRoot, currentDir, specifier, stack, collected));
      continue;
    }

    out.push(line);
  }

  return `${out.join('\n').trimEnd()}\n`;
}

function checkWorkflowRuntimeRules(relPath: string, content: string): string[] {
  const warnings: string[] = [];
  if (/\bimport\s*\(/.test(content)) {
    warnings.push(`${relPath}: dynamic import() is forbidden in Claude Code workflows.`);
  }
  if (/^\s*import\s+/m.test(content)) {
    warnings.push(`${relPath}: static import remains after inlining; Claude Code workflows cannot import modules.`);
  }
  if (/\bDate\.now\s*\(/.test(content)) {
    warnings.push(`${relPath}: Date.now() is non-deterministic in Claude Code workflows.`);
  }
  if (/\bMath\.random\s*\(/.test(content)) {
    warnings.push(`${relPath}: Math.random() is non-deterministic in Claude Code workflows.`);
  }
  return warnings;
}

/**
 * Inline fragments for all workflow sources in a plugin:
 * - `src/workflows/*.js` -> emits into `workflows/<name>.js`
 * - `workflows/*.js` with `// @inline` directives -> updates in place
 */
export function inlinePluginWorkflows(pluginRootDir: string): InlineWorkflowResult[] {
  const rootDir = path.resolve(pluginRootDir);
  const results: InlineWorkflowResult[] = [];
  const seenTargets = new Set<string>();

  const srcWorkflowsDir = path.join(rootDir, 'src', 'workflows');
  if (fs.existsSync(srcWorkflowsDir) && fs.statSync(srcWorkflowsDir).isDirectory()) {
    for (const rel of walkFilesSorted(srcWorkflowsDir)) {
      if (!rel.endsWith('.js')) continue;
      const full = path.join(srcWorkflowsDir, rel);
      const raw = fs.readFileSync(full, 'utf8');
      const collected = new Set<string>();
      const expanded = expandWorkflowText(rootDir, path.dirname(full), raw, new Set([full]), collected);
      const targetRel = toPosix(path.join('workflows', rel));
      seenTargets.add(targetRel);
      results.push({
        relPath: targetRel,
        source: 'src',
        content: expanded,
        inlinedFragments: [...collected].sort(),
        warnings: checkWorkflowRuntimeRules(targetRel, expanded),
      });
    }
  }

  const workflowsDir = path.join(rootDir, 'workflows');
  if (fs.existsSync(workflowsDir) && fs.statSync(workflowsDir).isDirectory()) {
    for (const rel of walkFilesSorted(workflowsDir)) {
      if (!rel.endsWith('.js')) continue;
      const targetRel = toPosix(path.join('workflows', rel));
      if (seenTargets.has(targetRel)) continue;
      const full = path.join(workflowsDir, rel);
      const raw = fs.readFileSync(full, 'utf8');
      const collected = new Set<string>();
      const expanded = expandWorkflowText(rootDir, path.dirname(full), raw, new Set([full]), collected);
      results.push({
        relPath: targetRel,
        source: 'inplace',
        content: expanded,
        inlinedFragments: [...collected].sort(),
        warnings: checkWorkflowRuntimeRules(targetRel, expanded),
      });
    }
  }

  return results.sort((a, b) => a.relPath.localeCompare(b.relPath));
}
