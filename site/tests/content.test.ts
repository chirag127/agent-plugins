import { describe, expect, it } from 'vitest';
import { renderPrivacy, renderTerms } from '../scripts/lib/legal.ts';
import { esc, mdToMdx, stripStarlightImports } from '../scripts/lib/text.ts';
import type { ProjectConfig } from '../scripts/lib/types.ts';
import { buildSite, loadConfig } from '../scripts/prepare.ts';

// URLs of the old Starlight site (https://agent-plugins.pages.dev/sitemap-0.xml, 2026-12-11) that must keep working.
const OLD_URLS = [
  '/',
  '/projects/',
  '/compare/',
  '/changelog/',
  '/ak-moa/',
  '/ak-moa/usage/',
  '/ak-moa/privacy/',
  '/ak-moa/terms/',
  '/ak-moa/docs/other-agents/',
  '/ak-auto-format/configuration/',
  '/ak-memory-and-knowledge/troubleshooting/',
  '/ak-gen/commands/',
  '/ak-gen/docs/',
  '/ak-gen/source/',
  '/ak-ui-clear-paper/skills/',
];

describe('site content', () => {
  const config = loadConfig();
  const { site, projects } = buildSite(config);

  it('keeps every old URL path', () => {
    for (const url of OLD_URLS) expect(site.routes).toContain(url);
  });

  it('has eight Claude plugins, two native extensions and the generator with policy pages', () => {
    expect(site.projects.filter((project) => project.type === 'plugin')).toHaveLength(8);
    expect(site.projects.filter((project) => project.type === 'omp-extension')).toHaveLength(2);
    expect(site.projects.filter((project) => project.type === 'cli').map((project) => project.slug)).toEqual([
      'ak-gen',
    ]);
    for (const project of site.projects) {
      const slugs = project.pages.map((page) => page.slug);
      expect(slugs).toContain('privacy');
      expect(slugs).toContain('terms');
      expect(slugs[0]).toBe('');
    }
  });

  it('keeps native discovery separate from Claude installation and local source discovery', () => {
    const native = config.projects.filter((project) => project.type === 'omp-extension');
    expect(native.map((project) => [project.native?.packageId, project.repoUrl, project.native?.sourcePath])).toEqual([
      ['omp-live-text', 'https://github.com/chirag127/omp-live-text', 'omp-extensions/extensions/live-text'],
      [
        'omp-voice-coding-assistant',
        'https://github.com/chirag127/omp-live',
        'omp-extensions/extensions/voice-coding-assistant',
      ],
    ]);
    expect(site.groups.find((group) => group.type === 'omp-extension')?.slugs).toEqual([
      'omp-live-text',
      'omp-voice-coding-assistant',
    ]);
    for (const project of native) {
      expect(project.path).toBeUndefined();
      expect(project.native?.entrypoint).toBe('./index.ts');
      const built = projects.find((entry) => entry.project.slug === project.slug)?.built;
      expect(built?.ownFolder).toBe(false);
      expect(built?.pages.some((page) => page.slug === 'source')).toBe(false);
      const install = built?.pages.find((page) => page.slug === 'install')?.body;
      expect(install).toContain('not a Claude marketplace plugin or an ak-gen compatibility target');
      expect(install).toContain('omp --extension ./index.ts');
      expect(install).not.toContain('claude plugin install');
      expect(install).not.toContain('Start a new Claude Code session');
    }
    for (const excluded of ['dynamic-workflows', 'gemini-cadence', 'seo', 'dsh']) {
      expect(config.projects.map((project) => project.slug)).not.toContain(excluded);
    }
  });

  it('has no duplicate routes', () => {
    expect(new Set(site.routes).size).toBe(site.routes.length);
  });
});

describe('text helpers', () => {
  it('escapes MDX-sensitive characters in config text', () => {
    expect(esc('a <b> {c} *d*')).toBe('a &lt;b&gt; \\{c\\} \\*d\\*');
  });

  it('keeps code but escapes braces and tags in Markdown', () => {
    const out = mdToMdx('Use `<tool>` and {x} <https://a.b>\n\n```\n{ "k": 1 } <x>\n```');
    expect(out).toContain('`<tool>`');
    expect(out).toContain('\\{x\\}');
    expect(out).toContain('[https://a.b](https://a.b)');
    expect(out).toContain('{ "k": 1 } <x>');
  });

  it('drops Starlight component imports', () => {
    expect(stripStarlightImports("import { Aside } from '@astrojs/starlight/components';\n\nText")).toBe('Text');
  });
});

describe('legal pages', () => {
  const project: ProjectConfig = {
    slug: 'demo',
    name: 'demo',
    type: 'plugin',
    repoUrl: 'https://github.com/example/demo',
    summary: 'Demo.',
    legal: {
      lastUpdated: '2026-12-09',
      dataCollected: [],
      dataStored: [],
      dataSent: 'needs review',
      retention: 'Nothing is kept.',
      permissions: [],
    },
  };

  it('shows the given date and flags needs-review fields', () => {
    const privacy = renderPrivacy(project, project.legal as NonNullable<ProjectConfig['legal']>);
    expect(privacy).toContain('Last updated: 2026-12-09');
    expect(privacy).toContain('Needs review');
  });

  it('links terms to the privacy policy on this site', () => {
    expect(renderTerms(project, project.legal as NonNullable<ProjectConfig['legal']>)).toContain('(/demo/privacy/)');
  });
});
