// CI gate: public-release sanitizer (secrets, PII, internal paths/hosts, dangerous files, optional git history).
// Never prints full secrets; matched text is truncated to 4 characters plus "...".
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { asText } from '../tools/generator/src/emit/common.ts';
import { toPosix, walkFilesSorted } from '../tools/generator/src/util/fs.ts';

export type Severity = 'CRITICAL' | 'WARNING';

export interface SanitizeFinding {
  category: 'secrets' | 'pii' | 'internal-ref' | 'dangerous-file' | 'history';
  severity: Severity;
  file: string;
  line: number;
  label: string;
  sample: string;
}

export interface SanitizeReport {
  rootDir: string;
  verdict: 'PASS' | 'PASS WITH WARNINGS' | 'FAIL';
  filesScanned: number;
  binaryOrEmptyCount: number;
  findings: SanitizeFinding[];
}

export interface PatternRule {
  category: SanitizeFinding['category'];
  severity: Severity;
  label: string;
  regex: RegExp;
}

const PLACEHOLDER_USERS = '(?:you|user|username|name|example|me|public|default|runner)\\b';

// Patterns are assembled so this source file does not trigger its own checks.
const PATTERN_RULES: PatternRule[] = [
  // Secrets
  {
    category: 'secrets',
    severity: 'CRITICAL',
    label: 'hardcoded API key/secret assignment',
    regex: /[A-Za-z0-9_]*(?:api[_-]?key|apikey|api[_-]?secret)[A-Za-z0-9_]*\s*[=:]\s*['"]?[A-Za-z0-9+/=_-]{16,}/i,
  },
  { category: 'secrets', severity: 'CRITICAL', label: 'AWS access key', regex: /\bAKIA[0-9A-Z]{16}\b/ },
  {
    category: 'secrets',
    severity: 'CRITICAL',
    label: 'AWS secret key',
    regex: /(?:aws_secret_access_key|aws_secret)\s*[=:]\s*['"]?[A-Za-z0-9+/=]{20,}/i,
  },
  {
    category: 'secrets',
    severity: 'CRITICAL',
    label: 'database URL with credentials',
    regex: /(?:postgres|mysql|mongodb|redis):\/\/[^:\s'"]+:[^@\s'"]+@[^\s'"]+/,
  },
  {
    category: 'secrets',
    severity: 'CRITICAL',
    label: 'JWT token',
    regex: /eyJ[A-Za-z0-9_-]{20,}\.eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]+/,
  },
  {
    category: 'secrets',
    severity: 'CRITICAL',
    label: 'private key block',
    regex: /-----BEGIN\s+(?:RSA\s+|EC\s+|DSA\s+|OPENSSH\s+)?PRIVATE KEY-----/,
  },
  {
    category: 'secrets',
    severity: 'CRITICAL',
    label: 'GitHub classic token',
    regex: /\bgh[pousr]_[A-Za-z0-9_]{36,}\b/,
  },
  { category: 'secrets', severity: 'CRITICAL', label: 'GitHub PAT', regex: /\bgithub_pat_[A-Za-z0-9_]{22,}\b/ },
  { category: 'secrets', severity: 'CRITICAL', label: 'Google OAuth secret', regex: /\bGOCSPX-[A-Za-z0-9_-]{10,}/ },
  {
    category: 'secrets',
    severity: 'CRITICAL',
    label: 'OpenAI/Anthropic style key',
    regex: /\bsk-[A-Za-z0-9_-]{20,}\b/,
  },
  {
    category: 'secrets',
    severity: 'CRITICAL',
    label: 'Slack webhook URL',
    regex: /https:\/\/hooks\.slack\.com\/services\/T[A-Z0-9]+\/B[A-Z0-9]+\/[A-Za-z0-9]+/,
  },
  {
    category: 'secrets',
    severity: 'CRITICAL',
    label: 'SendGrid API key',
    regex: /\bSG\.[A-Za-z0-9_-]{22}\.[A-Za-z0-9_-]{43}\b/,
  },
  // PII
  {
    category: 'pii',
    severity: 'CRITICAL',
    label: 'personal email address',
    regex: /[a-zA-Z0-9._%+-]+@(?:gmail|yahoo|hotmail|outlook|protonmail|icloud)\.(?:com|net|org)\b/i,
  },
  {
    category: 'pii',
    severity: 'CRITICAL',
    label: 'SSH user@host string',
    regex: /\bssh\s+[a-z][a-z0-9_-]*@\d{1,3}(?:\.\d{1,3}){3}\b/,
  },
  // Internal references
  {
    category: 'internal-ref',
    severity: 'CRITICAL',
    label: 'Windows user directory path',
    regex: new RegExp(`[A-Za-z]:[/\\\\]+Users[/\\\\]+(?!${PLACEHOLDER_USERS})[A-Za-z0-9._-]+`, 'i'),
  },
  {
    category: 'internal-ref',
    severity: 'CRITICAL',
    label: 'macOS user directory path',
    regex: new RegExp(`/Users/(?!${PLACEHOLDER_USERS})[A-Za-z][A-Za-z0-9._-]+/`),
  },
  {
    category: 'internal-ref',
    severity: 'CRITICAL',
    label: 'Linux user directory path',
    regex: new RegExp(`/home/(?!${PLACEHOLDER_USERS})[a-z][a-z0-9_-]*/`),
  },
  {
    category: 'internal-ref',
    severity: 'CRITICAL',
    label: 'local workspace drive path',
    regex: new RegExp('[A-Za-z]:[/\\\\]+' + 'ws(?:[/\\\\]|\\b)', 'i'),
  },
  {
    category: 'internal-ref',
    severity: 'CRITICAL',
    label: 'private repos path',
    regex: new RegExp('repos[/\\\\]+' + 'own[/\\\\]+' + 'private'),
  },
  {
    category: 'internal-ref',
    severity: 'CRITICAL',
    label: 'internal domain name',
    regex: /\b[a-z0-9-]+\.(?:internal|corp|intranet|lan)\b/i,
  },
  {
    category: 'internal-ref',
    severity: 'WARNING',
    label: 'loopback URL with a port (review: real config or a documented placeholder?)',
    regex: /\b(?:127\.0\.0\.1|localhost):\d{2,5}\b/i,
  },
  {
    category: 'internal-ref',
    severity: 'CRITICAL',
    label: 'secret file reference',
    regex: /\.secrets\/|source\s+~\/\.secrets\//,
  },
];

const DANGEROUS_FILE_CHECKS: Array<{ label: string; severity: Severity; test: (relPath: string) => boolean }> = [
  {
    label: 'environment secrets file',
    severity: 'CRITICAL',
    test: p => /(^|\/)\.env($|\.)/.test(p) && !/(^|\/)\.env\.example$/.test(p),
  },
  {
    label: 'key or certificate file',
    severity: 'CRITICAL',
    test: p => /\.(?:pem|key|p12|pfx|jks)$/i.test(p),
  },
  {
    label: 'credentials JSON file',
    severity: 'CRITICAL',
    test: p => /(^|\/)(?:credentials\.json|service-account[^/]*\.json)$/i.test(p),
  },
  {
    label: 'secrets or local settings path',
    severity: 'CRITICAL',
    test: p => /(^|\/)(?:\.secrets|secrets|sessions)\/|(^|\/)\.claude\/settings\.local\.json$/.test(p),
  },
  {
    label: 'build or dependency artifact',
    severity: 'CRITICAL',
    test: p => /(^|\/)(?:node_modules|__pycache__|\.venv|venv)\/|\.map$/.test(p),
  },
];

function truncateMatch(text: string): string {
  return text.length > 6 ? `${text.slice(0, 4)}...` : text;
}

function listFilesToScan(rootDir: string, useGit: boolean): string[] {
  if (useGit) {
    const res = spawnSync('git', ['-C', rootDir, 'ls-files', '-z', '-co', '--exclude-standard'], {
      encoding: 'buffer',
      timeout: 60_000,
      windowsHide: true,
    });
    if (!res.error && res.status === 0) {
      return res.stdout.toString('utf8').split('\0').filter(Boolean).map(toPosix).sort();
    }
  }
  return walkFilesSorted(rootDir, rootDir, new Set(['.git', 'node_modules']));
}

/**
 * Extra deny terms, one per line, from a file kept outside the repo (for example private host or user names).
 * Lines are literal text; blank lines and lines starting with # are ignored. Terms never appear in output.
 */
export function loadDenyTerms(file: string): PatternRule[] {
  const raw = fs.readFileSync(file, 'utf8');
  return raw
    .split(/\r?\n/)
    .map(l => l.trim())
    .filter(l => l && !l.startsWith('#'))
    .map(term => ({
      category: 'internal-ref' as const,
      severity: 'CRITICAL' as const,
      label: 'deny-list term',
      // Whole-word match where the term starts or ends with a word character, so a short term
      // such as an acronym does not fire inside ordinary words.
      regex: new RegExp(
        `${/^\w/.test(term) ? '\\b' : ''}${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}${/\w$/.test(term) ? '\\b' : ''}`,
        'i',
      ),
    }));
}

function scanTextLines(
  relPath: string,
  text: string,
  findings: SanitizeFinding[],
  rules: PatternRule[],
  categoryOverride?: 'history',
): void {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  for (let idx = 0; idx < lines.length; idx++) {
    const line = lines[idx];
    for (const rule of rules) {
      const match = rule.regex.exec(line);
      if (match) {
        findings.push({
          category: categoryOverride ?? rule.category,
          severity: rule.severity,
          file: relPath,
          line: idx + 1,
          label: rule.label,
          sample: truncateMatch(match[0]),
        });
      }
    }
  }
}

export interface SanitizeOptions {
  rootDir: string;
  useGit?: boolean;
  includeHistory?: boolean;
  /** Extra rules, for example from loadDenyTerms(). */
  extraRules?: PatternRule[];
}

/** Run the public-release sanitizer over a repository or directory. */
export function runSanitizeGate(options: SanitizeOptions): SanitizeReport {
  const rootDir = path.resolve(options.rootDir);
  const useGit = options.useGit ?? true;
  const rules = [...PATTERN_RULES, ...(options.extraRules ?? [])];
  const files = listFilesToScan(rootDir, useGit);
  const findings: SanitizeFinding[] = [];
  let binaryOrEmptyCount = 0;
  let filesScanned = 0;

  for (const relPath of files) {
    for (const check of DANGEROUS_FILE_CHECKS) {
      if (check.test(relPath)) {
        findings.push({
          category: 'dangerous-file',
          severity: check.severity,
          file: relPath,
          line: 0,
          label: check.label,
          sample: relPath,
        });
      }
    }

    const fullPath = path.join(rootDir, relPath);
    if (!fs.existsSync(fullPath)) continue;
    const stat = fs.lstatSync(fullPath);
    if (!stat.isFile()) continue;

    filesScanned++;
    const buf = fs.readFileSync(fullPath);
    if (buf.length === 0) {
      binaryOrEmptyCount++;
      continue;
    }
    const text = asText(buf);
    if (text === undefined) {
      binaryOrEmptyCount++;
      continue;
    }
    scanTextLines(relPath, text, findings, rules);
  }

  if (options.includeHistory) {
    const res = spawnSync('git', ['-C', rootDir, 'log', '-p', '--all', '--no-color'], {
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
      timeout: 120_000,
      windowsHide: true,
    });
    if (!res.error && res.status === 0 && res.stdout) {
      scanTextLines('<git-history>', res.stdout, findings, rules, 'history');
    }
  }

  const hasCritical = findings.some(f => f.severity === 'CRITICAL');
  const hasWarning = findings.some(f => f.severity === 'WARNING') || binaryOrEmptyCount > 0;
  const verdict = hasCritical ? 'FAIL' : hasWarning ? 'PASS WITH WARNINGS' : 'PASS';

  return { rootDir, verdict, filesScanned, binaryOrEmptyCount, findings };
}

export function main(argv: string[]): number {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      history: { type: 'boolean', default: false },
      'no-git': { type: 'boolean', default: false },
      deny: { type: 'string', default: process.env.AK_SANITIZE_DENY_FILE },
      help: { type: 'boolean', short: 'h', default: false },
    },
  });

  if (values.help) {
    console.log(
      'Usage: node ci/sanitize-gate.ts [dir...] [--history] [--no-git] [--deny <file outside the repo>]\n' +
        'The deny file (or AK_SANITIZE_DENY_FILE) lists extra literal terms, one per line.',
    );
    return 0;
  }

  const extraRules = values.deny ? loadDenyTerms(values.deny) : [];
  const targets = positionals.length > 0 ? positionals : [process.cwd()];
  let failed = false;
  for (const target of targets) {
    const report = runSanitizeGate({
      rootDir: target,
      useGit: !values['no-git'],
      includeHistory: values.history,
      extraRules,
    });
    console.log(
      `VERDICT: ${report.verdict} (${report.rootDir}; scanned ${report.filesScanned} files, ${report.binaryOrEmptyCount} binary/empty, ${report.findings.length} finding(s))`,
    );
    for (const f of report.findings) {
      const loc = f.line > 0 ? `${f.file}:${f.line}` : f.file;
      console.log(`  [${f.severity}] [${f.category}] ${loc} - ${f.label} (${f.sample})`);
    }
    if (report.verdict === 'FAIL') failed = true;
  }

  return failed ? 1 : 0;
}

if (import.meta.main) {
  process.exitCode = main(process.argv.slice(2));
}
