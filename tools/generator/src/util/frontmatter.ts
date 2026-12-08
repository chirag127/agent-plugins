// Zero-dependency YAML frontmatter parser and serializer for Markdown skills and agents.

export interface ParsedMarkdown {
  frontmatter: Record<string, unknown>;
  body: string;
  hasFrontmatter: boolean;
}

function unquote(value: string): string {
  const trimmed = value.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"') && trimmed.length >= 2) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'") && trimmed.length >= 2)
  ) {
    const inner = trimmed.slice(1, -1);
    if (trimmed.startsWith('"')) {
      return inner.replace(/\\n/g, '\n').replace(/\\"/g, '"').replace(/\\\\/g, '\\');
    }
    return inner.replace(/''/g, "'");
  }
  return trimmed;
}

function parseScalar(raw: string): unknown {
  const trimmed = raw.trim();
  if (trimmed === '' || trimmed === 'null' || trimmed === '~') return null;
  if (trimmed === 'true') return true;
  if (trimmed === 'false') return false;
  if (/^-?\d+(\.\d+)?$/.test(trimmed)) return Number(trimmed);
  if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
    const inner = trimmed.slice(1, -1).trim();
    if (!inner) return [];
    return splitInlineList(inner).map(item => parseScalar(item));
  }
  return unquote(trimmed);
}

function splitInlineList(input: string): string[] {
  const items: string[] = [];
  let current = '';
  let quote: '"' | "'" | null = null;
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (quote) {
      current += ch;
      if (ch === quote && input[i - 1] !== '\\') quote = null;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
      current += ch;
    } else if (ch === ',') {
      items.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  if (current.trim().length > 0) items.push(current.trim());
  return items;
}

function indentOf(line: string): number {
  let count = 0;
  while (count < line.length && line[count] === ' ') count++;
  return count;
}

/** Parse YAML frontmatter block delimited by `---` lines. */
export function parseFrontmatter(content: string): ParsedMarkdown {
  const normalized = content.replace(/\r\n/g, '\n');
  if (!normalized.startsWith('---\n') && normalized !== '---') {
    return { frontmatter: {}, body: normalized, hasFrontmatter: false };
  }
  const endIdx = normalized.indexOf('\n---', 3);
  if (endIdx === -1) {
    return { frontmatter: {}, body: normalized, hasFrontmatter: false };
  }
  const yamlBlock = normalized.slice(4, endIdx);
  const afterClose = normalized.slice(endIdx + 4);
  const body = afterClose.startsWith('\n') ? afterClose.slice(1) : afterClose;
  const frontmatter = parseYamlObject(yamlBlock.split('\n'));
  return { frontmatter, body, hasFrontmatter: true };
}

function parseYamlObject(lines: string[]): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) {
      i++;
      continue;
    }

    const colonIdx = trimmed.indexOf(':');
    if (colonIdx <= 0) {
      i++;
      continue;
    }

    const key = unquote(trimmed.slice(0, colonIdx).trim());
    const rest = trimmed.slice(colonIdx + 1).trim();
    const baseIndent = indentOf(line);

    if (rest === '|' || rest === '>' || rest === '|-' || rest === '>-') {
      const folded = rest.startsWith('>');
      const blockLines: string[] = [];
      i++;
      let blockIndent = -1;
      while (i < lines.length) {
        const nextLine = lines[i];
        if (nextLine.trim() === '') {
          blockLines.push('');
          i++;
          continue;
        }
        const ind = indentOf(nextLine);
        if (ind <= baseIndent) break;
        if (blockIndent === -1) blockIndent = ind;
        blockLines.push(nextLine.slice(blockIndent));
        i++;
      }
      const joined = folded ? blockLines.join(' ').replace(/\s+/g, ' ').trim() : blockLines.join('\n').trimEnd();
      result[key] = joined;
      continue;
    }

    if (rest.length > 0) {
      result[key] = parseScalar(rest);
      i++;
      continue;
    }

    // Nested list or map.
    i++;
    const nestedLines: string[] = [];
    while (i < lines.length) {
      const nextLine = lines[i];
      if (nextLine.trim() === '' || nextLine.trim().startsWith('#')) {
        i++;
        continue;
      }
      if (indentOf(nextLine) <= baseIndent) break;
      nestedLines.push(nextLine);
      i++;
    }

    if (nestedLines.length === 0) {
      result[key] = '';
      continue;
    }

    const firstTrimmed = nestedLines[0].trim();
    if (firstTrimmed.startsWith('- ')) {
      result[key] = parseYamlList(nestedLines);
    } else {
      const minIndent = Math.min(...nestedLines.map(indentOf));
      const dedented = nestedLines.map(l => l.slice(minIndent));
      result[key] = parseYamlObject(dedented);
    }
  }

  return result;
}

function parseYamlList(lines: string[]): unknown[] {
  const items: unknown[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();
    if (!trimmed.startsWith('- ')) {
      i++;
      continue;
    }
    const itemIndent = indentOf(line);
    const afterDash = trimmed.slice(2).trim();
    // Check if list item is an inline key: value object.
    const colonIdx = afterDash.indexOf(':');
    const looksLikeObj = colonIdx > 0 && !afterDash.startsWith('"') && !afterDash.startsWith("'");
    if (looksLikeObj) {
      const objLines = [`${' '.repeat(itemIndent + 2)}${afterDash}`];
      i++;
      while (i < lines.length) {
        const nextLine = lines[i];
        const nextTrim = nextLine.trim();
        if (nextTrim.startsWith('- ') && indentOf(nextLine) <= itemIndent) break;
        objLines.push(nextLine);
        i++;
      }
      const minInd = Math.min(...objLines.map(indentOf));
      items.push(parseYamlObject(objLines.map(l => l.slice(minInd))));
    } else {
      items.push(parseScalar(afterDash));
      i++;
    }
  }
  return items;
}

function formatYamlScalar(value: unknown): string {
  if (value === null || value === undefined) return '""';
  if (typeof value === 'boolean' || typeof value === 'number') return String(value);
  const str = String(value);
  if (
    str === '' ||
    str === 'true' ||
    str === 'false' ||
    str === 'null' ||
    /^-?\d+(\.\d+)?$/.test(str) ||
    /[:#[\]{}&*!|>'"%@`\n]/.test(str) ||
    str.startsWith(' ') ||
    str.endsWith(' ')
  ) {
    return JSON.stringify(str);
  }
  return str;
}

function serializeYamlValue(key: string, value: unknown, indent: number): string[] {
  const pad = ' '.repeat(indent);
  if (value === undefined || value === null) return [];
  if (Array.isArray(value)) {
    if (value.length === 0) return [];
    const lines = [`${pad}${key}:`];
    for (const item of value) {
      if (item !== null && typeof item === 'object' && !Array.isArray(item)) {
        const entries = Object.entries(item as Record<string, unknown>);
        entries.forEach(([k, v], idx) => {
          const prefix = idx === 0 ? `${pad}  - ` : `${pad}    `;
          lines.push(`${prefix}${k}: ${formatYamlScalar(v)}`);
        });
      } else {
        lines.push(`${pad}  - ${formatYamlScalar(item)}`);
      }
    }
    return lines;
  }
  if (typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>).filter(([, v]) => v !== undefined);
    if (entries.length === 0) return [];
    const lines = [`${pad}${key}:`];
    for (const [k, v] of entries) {
      lines.push(...serializeYamlValue(k, v, indent + 2));
    }
    return lines;
  }
  return [`${pad}${key}: ${formatYamlScalar(value)}`];
}

/** Serialize frontmatter and Markdown body deterministically with LF endings. */
export function formatMarkdownWithFrontmatter(frontmatter: Record<string, unknown>, body: string): string {
  const lines: string[] = ['---'];
  for (const [key, value] of Object.entries(frontmatter)) {
    lines.push(...serializeYamlValue(key, value, 0));
  }
  lines.push('---');
  const cleanBody = body.replace(/\r\n/g, '\n').replace(/^\n+/, '').trimEnd();
  if (!cleanBody) return `${lines.join('\n')}\n`;
  return `${lines.join('\n')}\n\n${cleanBody}\n`;
}

/** Parse a tool list field that may be a comma-separated string or string array. */
export function parseToolList(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw.map(item => String(item).trim()).filter(Boolean);
  }
  if (typeof raw === 'string') {
    return raw
      .split(',')
      .map(s => s.trim())
      .filter(Boolean);
  }
  return [];
}
