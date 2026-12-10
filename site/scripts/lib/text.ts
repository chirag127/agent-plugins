// Helpers that turn config text and repo Markdown into safe MDX for Fumadocs.
// Config text is never trusted as markup.

/** Plain text that MDX shows as text: no markup, no JSX, no expressions. */
export function esc(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/[\\`*_[\]#|{}]/g, (char) => `\\${char}`);
}

/** A JSX attribute value holding a string, for example {"text"}. Braces and angle brackets become \u escapes. */
export function attr(value: string): string {
  const literal = JSON.stringify(value).replace(
    /[{}<>]/g,
    (char) => `\\u${char.charCodeAt(0).toString(16).padStart(4, '0')}`,
  );
  return `{${literal}}`;
}

export function link(label: string, url: string): string {
  return `[${esc(label)}](${url.replace(/[()\s]/g, encodeURIComponent)})`;
}

/** Inline code whose fence is longer than any backtick run inside. Pipes are escaped for table cells. */
export function code(text: string): string {
  const longest = Math.max(0, ...(text.match(/`+/g) ?? []).map((run) => run.length));
  const ticks = '`'.repeat(longest + 1);
  const pad = text.startsWith('`') || text.endsWith('`') ? ' ' : '';
  return `${ticks}${pad}${text.replace(/\|/g, '\\|')}${pad}${ticks}`;
}

/** A fenced code block. Each line gets `indent`. */
export function codeBlock(source: string, lang = 'sh', indent = ''): string {
  const longest = Math.max(0, ...(source.match(/`+/g) ?? []).map((run) => run.length));
  const fence = '`'.repeat(Math.max(3, longest + 1));
  return [`${fence}${lang}`, ...source.split(/\r?\n/), fence]
    .map((line) => (line === '' ? '' : `${indent}${line}`))
    .join('\n');
}

/** A Markdown table. Cells must already be MDX (escape them first). */
export function table(headers: string[], rows: string[][]): string {
  const line = (cells: string[]) => `| ${cells.map((cell) => cell.replace(/\r?\n/g, ' ')).join(' | ')} |`;
  return [line(headers), `| ${headers.map(() => '---').join(' | ')} |`, ...rows.map(line)].join('\n');
}

export function plural(count: number, one: string, many = `${one}s`): string {
  return `${count} ${count === 1 ? one : many}`;
}

/** An Aside box. The body is MDX. */
export function aside(type: 'note' | 'tip' | 'caution' | 'danger', title: string, body: string): string {
  return `<Aside type="${type}" title=${attr(title)}>\n\n${body}\n\n</Aside>`;
}

/** Split leading YAML frontmatter from a Markdown file. */
export function splitFrontmatter(text: string): { data: string | undefined; body: string } {
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(text);
  if (!match) return { data: undefined, body: text };
  return { data: match[1], body: text.slice(match[0].length) };
}

/** Remove a leading "# Title" line. Returns the title and the rest. */
export function takeH1(body: string): { title: string | undefined; body: string } {
  const match = /^\s*#\s+(.+?)\s*#*\s*(\r?\n|$)/.exec(body);
  if (!match) return { title: undefined, body };
  return { title: match[1], body: body.slice(match[0].length).replace(/^\s*\n/, '') };
}

/** Escape one line of Markdown text (outside code) for MDX. */
function escapeTextSegment(text: string): string {
  return text
    .replace(/<((?:https?|mailto):[^>\s]+)>/g, (_all, url: string) => `[${url}](${url})`)
    .replace(/</g, '&lt;')
    .replace(/[{}]/g, (char) => `\\${char}`);
}

/** Escape a line, keeping inline code spans as they are. */
function escapeLine(line: string): string {
  let out = '';
  let index = 0;
  while (index < line.length) {
    const tick = line.indexOf('`', index);
    if (tick === -1) {
      out += escapeTextSegment(line.slice(index));
      break;
    }
    out += escapeTextSegment(line.slice(index, tick));
    let run = tick;
    while (line[run] === '`') run += 1;
    const ticks = line.slice(tick, run);
    const close = findClosingRun(line, run, ticks.length);
    if (close === -1) {
      out += ticks;
      index = run;
    } else {
      out += line.slice(tick, close + ticks.length);
      index = close + ticks.length;
    }
  }
  return out;
}

function findClosingRun(line: string, from: number, size: number): number {
  let index = from;
  while (index < line.length) {
    const tick = line.indexOf('`', index);
    if (tick === -1) return -1;
    let run = tick;
    while (line[run] === '`') run += 1;
    if (run - tick === size) return tick;
    index = run;
  }
  return -1;
}

/**
 * Plain Markdown (README sections, changelogs, .md docs) as MDX: angle brackets and braces outside
 * code become text, autolinks become links and HTML comments are dropped. Code is kept as written.
 */
export function mdToMdx(markdown: string): string {
  const lines = markdown
    .replace(/\r\n?/g, '\n')
    .replace(/<!--[\s\S]*?-->/g, '')
    .split('\n');
  let fence: { char: string; size: number } | undefined;
  return lines
    .map((line) => {
      const marker = /^\s*(`{3,}|~{3,})/.exec(line)?.[1];
      if (marker) {
        if (!fence) fence = { char: marker.charAt(0), size: marker.length };
        else if (marker.charAt(0) === fence.char && marker.length >= fence.size && line.trim() === marker)
          fence = undefined;
        return line;
      }
      return fence ? line : escapeLine(line);
    })
    .join('\n');
}

/** Drop Starlight component imports from a Starlight .mdx file: the site provides the same components. */
export function stripStarlightImports(mdx: string): string {
  return mdx.replace(/^import\s+[^;\n]+from\s+['"]@astrojs\/starlight\/components['"];?\s*\n/gm, '');
}

export interface ReadmeSection {
  heading: string;
  body: string;
}

/** Split a README into its "## " sections. Headings inside fenced code are not section breaks. */
export function splitSections(markdown: string): { intro: string; sections: ReadmeSection[] } {
  const lines = markdown.replace(/\r\n?/g, '\n').split('\n');
  const intro: string[] = [];
  const sections: { heading: string; lines: string[] }[] = [];
  let fence: { char: string; size: number } | undefined;
  for (const line of lines) {
    const marker = /^ {0,3}(`{3,}|~{3,})/.exec(line)?.[1];
    if (marker) {
      if (!fence) fence = { char: marker.charAt(0), size: marker.length };
      else if (marker.charAt(0) === fence.char && marker.length >= fence.size && line.trim() === marker)
        fence = undefined;
    }
    const heading = fence || marker ? undefined : /^##[ \t]+(.+?)[ \t]*#*[ \t]*$/.exec(line)?.[1];
    if (heading !== undefined) sections.push({ heading, lines: [] });
    else (sections.at(-1)?.lines ?? intro).push(line);
  }
  return {
    intro: intro.join('\n').trim(),
    sections: sections.map((section) => ({ heading: section.heading, body: section.lines.join('\n').trim() })),
  };
}

/** Heading text reduced to lowercase letters, digits and single spaces, for matching. */
export function normalizeHeading(heading: string): string {
  return heading
    .toLowerCase()
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Point relative Markdown links and images at the file on GitHub. */
export function rewriteRelativeLinks(markdown: string, blobBase: string, rawBase: string): string {
  return markdown.replace(
    /(!?)\[([^\]]*)\]\(\s*([^)\s]+)([^)]*)\)/g,
    (all, bang: string, text: string, url: string, rest: string) => {
      if (/^(?:[a-z][a-z0-9+.-]*:|#|\/\/)/i.test(url)) return all;
      const clean = url.replace(/^\.\//, '').replace(/^\//, '');
      return `${bang}[${text}](${bang ? rawBase : blobBase}${clean}${rest})`;
    },
  );
}
