// Maps Claude Code path and user_config placeholders per target. Never inlines setting values.
import type { UserConfigOption } from '../types.ts';

export interface PathRoots {
  root: string;
  data: string;
  project: string;
}

export type EnvStyle = 'dollar' | 'opencode';

export interface PlaceholderMapping {
  text: string;
  referencedConfigKeys: string[];
  referencedSensitiveKeys: string[];
  usedRoot: boolean;
  usedData: boolean;
}

const USER_CONFIG_RE = /\$\{user_config\.([A-Za-z_][A-Za-z0-9_]*)\}/g;

const PATH_VARS: Array<{ name: string; key: keyof PathRoots }> = [
  { name: 'CLAUDE_PLUGIN_ROOT', key: 'root' },
  { name: 'CLAUDE_PLUGIN_DATA', key: 'data' },
  { name: 'CLAUDE_PROJECT_DIR', key: 'project' },
];

/** Uppercase environment variable name for a plugin userConfig option, for example AK_MOA_BASE_URL. */
export function toEnvVarName(pluginName: string, optionKey: string): string {
  const clean = (s: string) =>
    s
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '');
  return `${clean(pluginName)}_${clean(optionKey)}`;
}

/** Environment reference in the syntax of a target config file. */
export function envRef(name: string, style: EnvStyle): string {
  return style === 'opencode' ? `{env:${name}}` : `\${${name}}`;
}

/** All ${user_config.KEY} keys referenced in a string. */
export function extractUserConfigKeys(text: string): string[] {
  const keys = new Set<string>();
  for (const match of text.matchAll(USER_CONFIG_RE)) {
    if (match[1]) keys.add(match[1]);
  }
  return [...keys].sort();
}

/**
 * Rewrite Claude Code placeholders for one target:
 * ${CLAUDE_PLUGIN_ROOT}, ${CLAUDE_PLUGIN_DATA} and ${CLAUDE_PROJECT_DIR} (also the bare $NAME form)
 * become the target roots. ${user_config.KEY} becomes an environment reference, never a value.
 */
export function mapPlaceholders(
  input: string,
  roots: PathRoots,
  envStyle: EnvStyle,
  pluginName: string,
  userConfig: Record<string, UserConfigOption>,
): PlaceholderMapping {
  let text = input;
  let usedRoot = false;
  let usedData = false;
  for (const { name, key } of PATH_VARS) {
    const braced = `\${${name}}`;
    const bare = new RegExp(`\\$${name}\\b`, 'g');
    const found = text.includes(braced) || bare.test(text);
    if (!found) continue;
    if (key === 'root') usedRoot = true;
    if (key === 'data') usedData = true;
    text = text.replaceAll(braced, roots[key]).replace(new RegExp(`\\$${name}\\b`, 'g'), roots[key]);
  }

  const referencedConfigKeys = new Set<string>();
  const referencedSensitiveKeys = new Set<string>();
  text = text.replace(USER_CONFIG_RE, (_full, key: string) => {
    referencedConfigKeys.add(key);
    if (userConfig[key]?.sensitive) referencedSensitiveKeys.add(key);
    return envRef(toEnvVarName(pluginName, key), envStyle);
  });

  return {
    text,
    referencedConfigKeys: [...referencedConfigKeys].sort(),
    referencedSensitiveKeys: [...referencedSensitiveKeys].sort(),
    usedRoot,
    usedData,
  };
}

const PLACEHOLDER_USERS = '(?:you|user|username|name|example|me|public|default|runner)\\b';

const LEAK_CHECKS: Array<{ label: string; regex: RegExp }> = [
  { label: 'private key header', regex: /-----BEGIN\s+(?:RSA\s+|EC\s+|DSA\s+|OPENSSH\s+)?PRIVATE KEY-----/ },
  { label: 'AWS access key', regex: /\bAKIA[0-9A-Z]{16}\b/ },
  { label: 'GitHub token', regex: /\b(?:gh[pousr]_[A-Za-z0-9_]{36,}|github_pat_[A-Za-z0-9_]{22,})\b/ },
  { label: 'API secret key', regex: /\bsk-[A-Za-z0-9_-]{20,}\b/ },
  { label: 'Google OAuth secret', regex: /\bGOCSPX-[A-Za-z0-9_-]{10,}/ },
  { label: 'JWT', regex: /eyJ[A-Za-z0-9_-]{20,}\.eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]+/ },
  {
    label: 'Windows user path',
    regex: new RegExp(`[A-Za-z]:[/\\\\]+Users[/\\\\]+(?!${PLACEHOLDER_USERS})[A-Za-z0-9._-]+`, 'i'),
  },
  { label: 'macOS user path', regex: new RegExp(`/Users/(?!${PLACEHOLDER_USERS})[A-Za-z][A-Za-z0-9._-]+/`) },
  { label: 'Linux user path', regex: new RegExp(`/home/(?!${PLACEHOLDER_USERS})[a-z][a-z0-9_-]*/`) },
];

/**
 * Scan emitted text for secrets and private paths before anything is written.
 * Returns violations with the matched value truncated.
 */
export function scanEmittedForSensitiveLeaks(relPath: string, text: string): string[] {
  const violations: string[] = [];
  for (const { label, regex } of LEAK_CHECKS) {
    const match = regex.exec(text);
    if (match) {
      const sample = match[0].length > 6 ? `${match[0].slice(0, 4)}...` : match[0];
      violations.push(`${relPath}: emitted content matched ${label} (${sample})`);
    }
  }
  return violations;
}
