// Post-build checks on out/: every route from scripts/prepare.ts has an index.html, the Pagefind bundle
// exists, a 404.html exists, and the file count stays under the Cloudflare limit (CI fails above 19,000).
import { existsSync, readdirSync, readFileSync, renameSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';

const MAX_FILES = 19_000;
const out = resolve(import.meta.dirname, '..', 'out');
const site = JSON.parse(readFileSync(resolve(import.meta.dirname, '..', 'lib', 'generated', 'site.json'), 'utf8')) as {
  routes: string[];
};

// Next.js 16 static export writes RSC segment prefetch files as nested folders
// (projects/__next.projects/__PAGE__.txt), while the client router requests flat dotted names
// (projects/__next.projects.__PAGE__.txt). Static hosts have no rewrite, so flatten them here.
function flattenSegments(dir: string): number {
  let moved = 0;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (!entry.isDirectory()) continue;
    if (entry.name.startsWith('__next.')) {
      const walk = (current: string, prefix: string): void => {
        for (const child of readdirSync(current, { withFileTypes: true })) {
          const childPath = join(current, child.name);
          const name = `${prefix}.${child.name}`;
          if (child.isDirectory()) walk(childPath, name);
          else {
            renameSync(childPath, join(dir, name));
            moved += 1;
          }
        }
      };
      walk(full, entry.name);
      rmSync(full, { recursive: true, force: true });
    } else if (entry.name !== '_next' && entry.name !== 'pagefind') {
      moved += flattenSegments(full);
    }
  }
  return moved;
}

const flattened = flattenSegments(out);

function countFiles(dir: string): number {
  return readdirSync(dir, { withFileTypes: true }).reduce(
    (sum, entry) => sum + (entry.isDirectory() ? countFiles(join(dir, entry.name)) : 1),
    0,
  );
}

const problems: string[] = [];
const missing = site.routes.filter((route) => !existsSync(join(out, route, 'index.html')));
if (missing.length > 0) problems.push(`missing pages: ${missing.join(', ')}`);
if (!existsSync(join(out, '404.html'))) problems.push('missing 404.html');
if (!existsSync(join(out, 'pagefind', 'pagefind.js'))) problems.push('missing pagefind/pagefind.js');
const files = countFiles(out);
if (files > MAX_FILES) problems.push(`${files} files is above the ${MAX_FILES} file limit`);

if (problems.length > 0) {
  console.error(`postbuild FAILED: ${problems.join('; ')}`);
  process.exit(1);
}
console.log(
  `postbuild: ${site.routes.length} routes present, 404.html and Pagefind present, ${flattened} RSC segments flattened, ${files} files (limit ${MAX_FILES}).`,
);
