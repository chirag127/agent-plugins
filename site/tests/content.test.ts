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
  const { site } = buildSite(loadConfig());

  it('keeps every old URL path', () => {
    for (const url of OLD_URLS) expect(site.routes).toContain(url);
  });

  it('has the 9 projects with privacy and terms pages each', () => {
    expect(site.projects).toHaveLength(9);
    for (const project of site.projects) {
      const slugs = project.pages.map((page) => page.slug);
      expect(slugs).toContain('privacy');
      expect(slugs).toContain('terms');
      expect(slugs[0]).toBe('');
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
