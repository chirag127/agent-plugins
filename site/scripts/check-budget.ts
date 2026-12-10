// Speed budget: every HTML page in out/ may load at most 300 KB of gzipped JavaScript before user action
// (docs sites budget, grill round 19 f2). Same method as oriz-documents/scripts/check-budget.ts:
// - first-load JS = <script src> plus <link rel=preload|modulepreload> .js files, plus static ES imports, per page;
// - inline scripts count, except JSON and the Next.js RSC payload (self.__next_f.push), printed as info;
// - dynamic import() chunks (search palette, Pagefind) load on demand and are not counted.
// Usage: node scripts/check-budget.ts [outDir]
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';

const BUDGET_BYTES = 300 * 1024;
const out = resolve(process.cwd(), process.argv[2] ?? 'out');
if (!existsSync(out)) {
  console.error(`Missing ${out}. Run pnpm build first.`);
  process.exit(1);
}

function htmlFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === 'pagefind' ? [] : htmlFiles(full);
    return entry.name.endsWith('.html') ? [full] : [];
  });
}

function attr(tag: string, name: string): string | null {
  const match = new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i').exec(tag);
  return match ? (match[1] ?? match[2] ?? match[3] ?? '') : null;
}

function toOutPath(url: string): string | null {
  const path = url.split(/[?#]/)[0] ?? '';
  if (!path.endsWith('.js') || !path.startsWith('/_next/')) return null;
  return join(out, decodeURIComponent(path.slice(1)));
}

const STATIC_IMPORT = /(?:\bfrom|\bimport)\s*["'](\.{1,2}\/[^"']+\.js)["']/g;
const sizes = new Map<string, number>();
const gz = (file: string) => {
  let size = sizes.get(file);
  if (size === undefined) {
    size = gzipSync(readFileSync(file), { level: 9 }).byteLength;
    sizes.set(file, size);
  }
  return size;
};

function collect(file: string, seen: Set<string>): void {
  if (seen.has(file) || !existsSync(file)) return;
  seen.add(file);
  for (const match of readFileSync(file, 'utf8').matchAll(STATIC_IMPORT)) {
    if (match[1]) collect(resolve(dirname(file), match[1]), seen);
  }
}

let failed = false;
let max = 0;
const rows: string[] = [];
const missing = new Set<string>();
for (const page of htmlFiles(out).sort()) {
  const html = readFileSync(page, 'utf8');
  const seen = new Set<string>();
  const add = (url: string | null) => {
    const path = url ? toOutPath(url) : null;
    if (!path) return;
    if (!existsSync(path)) missing.add(relative(out, path).replaceAll('\\', '/'));
    collect(path, seen);
  };
  for (const [tag] of html.matchAll(/<script\b[^>]*>/gi)) if (!/\snomodule\b/i.test(tag)) add(attr(tag, 'src'));
  for (const [tag] of html.matchAll(/<link\b[^>]*>/gi)) {
    const rel = attr(tag, 'rel')?.toLowerCase().split(/\s+/) ?? [];
    if (rel.includes('preload') || rel.includes('modulepreload')) add(attr(tag, 'href'));
  }
  const inline: string[] = [];
  let rscBytes = 0;
  for (const match of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    const attrs = match[1] ?? '';
    const body = match[2] ?? '';
    if (/\ssrc\s*=/i.test(` ${attrs}`) || body.trim() === '') continue;
    if ((attr(`<script ${attrs}>`, 'type') ?? '').includes('json') || /^\s*[[{]/.test(body)) continue;
    if (/^\s*\(?\s*self\.__next_f/.test(body)) rscBytes += body.length;
    else inline.push(body);
  }
  const inlineBytes = inline.length > 0 ? gzipSync(inline.join('\n'), { level: 9 }).byteLength : 0;
  const total = [...seen].reduce((sum, file) => sum + gz(file), inlineBytes);
  max = Math.max(max, total);
  const ok = total <= BUDGET_BYTES;
  if (!ok) failed = true;
  if (!ok || process.env.BUDGET_VERBOSE)
    rows.push(
      `${ok ? 'PASS' : 'FAIL'} ${(total / 1024).toFixed(1).padStart(6)} KB ${relative(out, page)} (RSC ${(rscBytes / 1024).toFixed(1)} KB raw, not counted)`,
    );
}
if (rows.length > 0) console.log(rows.join('\n'));
if (missing.size > 0) {
  console.error(`Referenced JS files missing from out/: ${[...missing].join(', ')}`);
  failed = true;
}
const pages = htmlFiles(out).length;
console.log(
  `${failed ? 'Budget FAILED' : 'Budget OK'} (limit ${BUDGET_BYTES / 1024} KB gzip per page, ${pages} pages, max ${(max / 1024).toFixed(1)} KB)`,
);
process.exit(failed ? 1 : 0);
