// Privacy policy and terms of use renderer (matches project-pages/src/legal/render.ts).
// Every fact comes from project.legal; legal.lastUpdated is shown verbatim and never computed.
import { aside, esc, link, table } from './text.ts';
import { type LegalData, type ProjectConfig, type ProjectType, type Reviewable, TYPE_LABELS } from './types.ts';

const NEEDS_REVIEW = 'needs review';
const REVIEW_TITLE = 'Needs review';
const REVIEW_BODY = 'This section has not been checked against the code yet. Do not rely on it until it is reviewed.';
const REVIEW_CELL = 'Needs review (not checked yet)';
const DEFAULT_LICENSE = 'MIT';

const PRODUCT_NOUN: Record<ProjectType, string> = {
  extension: 'the extension',
  userscript: 'the userscript',
  cli: 'the tool',
  library: 'the library',
  plugin: 'the plugin',
  'omp-extension': 'the native OMP extension',
  webapp: 'the web app',
  android: 'the app',
  data: 'the list',
};

const DELETE_ACTION: Record<ProjectType, string> = {
  extension: 'remove the extension from your browser, or clear its data in the browser settings',
  userscript: 'remove the userscript from your userscript manager, or clear its stored values there',
  cli: 'delete the files listed above',
  library: 'delete the data listed above from the program that uses the library',
  plugin: 'remove the plugin and delete the files listed above',
  'omp-extension': 'stop loading the extension in new OMP sessions and manage conversation history in OMP',
  webapp: 'clear the site data for this site in your browser settings',
  android: "clear the app's storage in Android settings, or uninstall the app",
  data: 'remove the list from the tool you subscribed with',
};

function marked(value: unknown): boolean {
  return typeof value === 'string' && value.trim().toLowerCase() === NEEDS_REVIEW;
}

type ListState = 'review' | 'none' | 'some';

function listState<T>(value: Reviewable<T[]>): ListState {
  if (!Array.isArray(value)) return 'review';
  return value.length === 0 ? 'none' : 'some';
}

interface Section {
  heading: string;
  body: string;
  review: boolean;
}

function reviewNotice(body = REVIEW_BODY): string {
  return aside('caution', REVIEW_TITLE, body);
}

export function contactUrl(project: ProjectConfig): string {
  return project.legal?.contact ?? `${project.repoUrl.replace(/\/+$/, '')}/issues`;
}

function contactLink(project: ProjectConfig): string {
  const label = project.legal?.contact ? 'the project contact page' : 'the project issue tracker';
  return link(label, contactUrl(project));
}

function listSection<T>(
  heading: string,
  value: Reviewable<T[]>,
  emptyText: string,
  headers: string[],
  row: (item: T) => string[],
): Section {
  if (!Array.isArray(value)) return { heading, body: reviewNotice(), review: true };
  if (value.length === 0) return { heading, body: emptyText, review: false };
  const rows = value.map(row);
  const md = table(
    headers.map(esc),
    rows.map((cells) => cells.map((cell) => esc(marked(cell) ? REVIEW_CELL : cell))),
  );
  const review = rows.some((cells) => cells.some(marked));
  const body = review
    ? `${md}\n\n${reviewNotice('Some entries in this table have not been checked against the code yet.')}`
    : md;
  return { heading, body, review };
}

function textSection(heading: string, value: string): Section {
  return marked(value) ? { heading, body: reviewNotice(), review: true } : { heading, body: esc(value), review: false };
}

function assemble(legal: LegalData, kind: 'policy' | 'terms', sections: Section[]): string {
  const parts = [`Last updated: ${esc(legal.lastUpdated)}`];
  const pending = sections.filter((section) => section.review).map((section) => section.heading);
  if (pending.length > 0) {
    const what = kind === 'policy' ? 'this policy' : 'these terms';
    parts.push(
      aside(
        'caution',
        `Parts of ${what} need review`,
        `These sections have not been checked against the code yet: ${pending.map(esc).join('; ')}. Do not rely on them until they are reviewed.`,
      ),
    );
  }
  for (const section of sections) parts.push(`## ${section.heading}`, section.body);
  return `${parts.join('\n\n')}\n`;
}

export function renderPrivacy(project: ProjectConfig, legal: LegalData): string {
  const name = esc(project.name);
  const noun = PRODUCT_NOUN[project.type];
  const typeLabel = TYPE_LABELS[project.type].toLowerCase();

  const collected = listState(legal.dataCollected);
  const stored = listState(legal.dataStored);
  const sent = listState(legal.dataSent);

  const useSection: Section =
    collected === 'review' || sent === 'review'
      ? { heading: 'How data is used', body: reviewNotice(), review: true }
      : collected === 'none' && sent === 'none'
        ? {
            heading: 'How data is used',
            body: `${name} does not collect or send data, so no data is sold or shared.`,
            review: false,
          }
        : {
            heading: 'How data is used',
            body: `${name} uses data only for the purposes listed in the tables on this page, and for nothing else.`,
            review: false,
          };

  const choicesSection: Section = (() => {
    const heading = 'Your choices and deleting data';
    if (stored === 'review' || sent === 'review') return { heading, body: reviewNotice(), review: true };
    if (stored === 'none' && sent === 'none') {
      return { heading, body: `There is nothing to delete. ${name} keeps no data.`, review: false };
    }
    const lines: string[] = [];
    if (stored === 'some') {
      lines.push(`Data that ${name} stores stays under your control. To delete it, ${DELETE_ACTION[project.type]}.`);
    }
    if (sent === 'some') {
      lines.push(
        `Data that was already sent is handled by the services listed above. To ask about it, use ${contactLink(project)}.`,
      );
    }
    return { heading, body: lines.join('\n\n'), review: false };
  })();

  const securitySection: Section = (() => {
    const heading = 'Security';
    if (sent === 'review') return { heading, body: reviewNotice(), review: true };
    if (sent === 'some') {
      return {
        heading,
        body: `${name} sends data only to the services listed above. Once they receive it, those services protect it under their own policies. If you find a security problem in ${name}, report it at ${contactLink(project)}.`,
        review: false,
      };
    }
    if (collected === 'none' && stored === 'none') {
      return { heading, body: `${name} handles no data, so there is no data to protect.`, review: false };
    }
    return {
      heading,
      body: `${name} itself sends no data over the network. Data it keeps stays in the places listed above, protected by your device and the software that ${name} runs in.`,
      review: false,
    };
  })();

  const childrenSection: Section =
    collected === 'none' && sent === 'none'
      ? {
          heading: "Children's privacy",
          body: `${name} collects no data from anyone, including children.`,
          review: false,
        }
      : {
          heading: "Children's privacy",
          body: `${name} is not directed at children under 13, or under 16 where local law sets that age. It does not knowingly collect personal information from children. If you think a child has shared personal information through it, contact the project and the information will be deleted.`,
          review: false,
        };

  const sections: Section[] = [
    {
      heading: 'About this policy',
      body: `This policy explains what data ${name} handles, where it goes and why. ${name} is an open source ${esc(typeLabel)}. It is maintained by the people who publish ${link('its source repository', project.repoUrl)}. This policy is written from the project's source code and manifest, and it covers ${noun} only.`,
      review: false,
    },
    listSection(
      'What data is collected',
      legal.dataCollected,
      `None. ${name} does not collect any data.`,
      ['Data', 'Why'],
      (item) => [item.data, item.purpose],
    ),
    useSection,
    listSection(
      'Where data is stored',
      legal.dataStored,
      `None. ${name} does not store any data.`,
      ['Data', 'Where'],
      (item) => [item.data, item.location],
    ),
    listSection(
      'What data is shared, and with whom',
      legal.dataSent,
      `None. ${name} does not send or share any data.`,
      ['Data', 'Sent to', 'Why'],
      (item) => [item.data, item.recipient, item.purpose],
    ),
    textSection('How long data is kept', legal.retention),
    choicesSection,
    securitySection,
    listSection(
      'Permissions and why they are needed',
      legal.permissions,
      `None. ${name} asks for no special permissions.`,
      ['Permission', 'Why it is needed'],
      (item) => [item.name, item.reason],
    ),
    childrenSection,
  ];

  if (legal.notes !== undefined && legal.notes.trim() !== '') {
    sections.push(textSection('Notes', legal.notes));
  }

  sections.push(
    {
      heading: 'Changes to this policy',
      body: 'When this policy changes, the date at the top changes too. Every change is recorded in the history of the source repository.',
      review: false,
    },
    {
      heading: 'Contact',
      body: `Questions about privacy go to ${contactLink(project)}.`,
      review: false,
    },
  );
  return assemble(legal, 'policy', sections);
}

export function renderTerms(project: ProjectConfig, legal: LegalData): string {
  const name = esc(project.name);
  const repo = link('the source repository', project.repoUrl);
  const license = (project.license ?? DEFAULT_LICENSE).trim();

  const licenseSection: Section =
    license !== '' && !marked(license)
      ? {
          heading: 'License',
          body: `${name} is free and open source software under the ${esc(license)} license. You may use, copy, change and share it under that license. The full license text is in ${repo}. Where these terms and the license differ, the license wins.`,
          review: false,
        }
      : {
          heading: 'License',
          body: `${reviewNotice('The license for this project has not been recorded on this page yet.')}\n\n${name} is open source software. Its license is in ${repo}, and that license sets what you may do with the code.`,
          review: true,
        };

  const sections: Section[] = [
    {
      heading: 'Agreement',
      body: `These terms apply when you use ${name}. By using it, you agree to them. If you do not agree, do not use it.`,
      review: false,
    },
    licenseSection,
    {
      heading: 'Acceptable use',
      body: [
        `- Do not use ${name} to break the law or to break other people's rights.`,
        '- Do not use it to harm, harass, track or spy on other people.',
        '- Do not use it to send spam or malware, or to attack or overload any system.',
        '- Follow the terms of the websites, stores and services you use it with.',
      ].join('\n'),
      review: false,
    },
    {
      heading: 'No warranty',
      body: `${name} is provided "as is" and "as available", without warranty of any kind, express or implied. This includes any warranty of merchantability, fitness for a particular purpose and non-infringement. The authors do not promise that it is free of errors or that it will always work.`,
      review: false,
    },
    {
      heading: 'Limit of liability',
      body: `To the fullest extent the law allows, the authors and contributors are not liable for any claim, damages or other liability that comes from using ${name}, or from not being able to use it. This covers direct, indirect, incidental and consequential damages, including lost data and lost profits. Some places do not allow these limits, so some of them may not apply to you.`,
      review: false,
    },
  ];

  const thirdPartyLines: string[] = [];
  if (project.storeLinks && project.storeLinks.length > 0) {
    thirdPartyLines.push(
      "When you get the software from a store, that store's own terms also apply to the download:",
      project.storeLinks.map((store) => `- ${link(store.label, store.url)}`).join('\n'),
    );
  }
  if (Array.isArray(legal.dataSent) && legal.dataSent.length > 0) {
    const recipients = [...new Set(legal.dataSent.map((item) => item.recipient).filter((r) => !marked(r)))];
    if (recipients.length > 0) {
      thirdPartyLines.push(
        'Some features send data to other services. Their own terms and privacy policies apply to that data:',
        recipients.map((recipient) => `- ${esc(recipient)}`).join('\n'),
      );
    }
  }
  if (thirdPartyLines.length > 0) {
    sections.push({ heading: 'Stores and other services', body: thirdPartyLines.join('\n\n'), review: false });
  }

  sections.push(
    {
      heading: 'Privacy',
      body: `How ${name} handles data is described in ${link('the privacy policy', `/${project.slug}/privacy/`)}.`,
      review: false,
    },
    {
      heading: 'Changes to these terms',
      body: `When these terms change, the date at the top changes too. Every change is recorded in the history of the source repository. If you keep using ${name} after a change, the new terms apply.`,
      review: false,
    },
    {
      heading: 'Contact',
      body: `Questions about these terms go to ${contactLink(project)}.`,
      review: false,
    },
  );
  return assemble(legal, 'terms', sections);
}
