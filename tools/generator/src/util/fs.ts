// Safe filesystem helpers with path containment and deterministic ordering.
import fs from 'node:fs';
import path from 'node:path';
import type { RelativeAsset } from '../types.ts';

export function toPosix(filePath: string): string {
  return filePath.replace(/\\/g, '/');
}

/** Resolve a relative path under rootDir and throw if it escapes rootDir. */
export function resolveContained(rootDir: string, relPath: string): string {
  const absRoot = path.resolve(rootDir);
  const resolved = path.resolve(absRoot, relPath);
  const rel = path.relative(absRoot, resolved);
  if (rel.startsWith('..') || path.isAbsolute(rel)) {
    throw new Error(`Path escapes root "${absRoot}": "${relPath}"`);
  }
  return resolved;
}

/** Walk a directory in sorted order and return posix paths relative to baseDir. */
export function walkFilesSorted(dir: string, baseDir: string = dir, skipNames: Set<string> = new Set()): string[] {
  if (!fs.existsSync(dir)) return [];
  const results: string[] = [];
  const entries = fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
  for (const entry of entries) {
    if (skipNames.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFilesSorted(full, baseDir, skipNames));
    } else if (entry.isFile()) {
      results.push(toPosix(path.relative(baseDir, full)));
    }
  }
  return results;
}

/** Read all files under a directory into sorted RelativeAsset records. */
export function readAssetsInDir(
  dir: string,
  excludeRelPaths: Set<string> = new Set(),
  skipDirNames: Set<string> = new Set(['node_modules', '.git']),
): RelativeAsset[] {
  const relPaths = walkFilesSorted(dir, dir, skipDirNames);
  const assets: RelativeAsset[] = [];
  for (const relPath of relPaths) {
    if (excludeRelPaths.has(relPath)) continue;
    assets.push({
      relPath,
      content: fs.readFileSync(path.join(dir, relPath)),
    });
  }
  return assets;
}

/** Write a deterministic file map to outDir, replacing prior contents cleanly. */
export function writeFileMapClean(outDir: string, files: Map<string, string | Buffer>): void {
  fs.rmSync(outDir, { recursive: true, force: true });
  fs.mkdirSync(outDir, { recursive: true });
  const sortedKeys = [...files.keys()].sort((a, b) => a.localeCompare(b));
  for (const relPath of sortedKeys) {
    const dest = resolveContained(outDir, relPath);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    const content = files.get(relPath);
    if (content === undefined) continue;
    if (typeof content === 'string') {
      fs.writeFileSync(dest, content.replace(/\r\n/g, '\n'), 'utf8');
    } else {
      fs.writeFileSync(dest, content);
    }
  }
}

export function stableJson(value: unknown): string {
  return `${JSON.stringify(value, null, 2)}\n`;
}
