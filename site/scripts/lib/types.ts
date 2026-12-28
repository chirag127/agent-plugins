// Types for site.config.json and generated content metadata.

export type ProjectType =
  | 'plugin'
  | 'omp-extension'
  | 'cli'
  | 'extension'
  | 'userscript'
  | 'library'
  | 'webapp'
  | 'android'
  | 'data';

export const PROJECT_TYPES: readonly ProjectType[] = [
  'extension',
  'userscript',
  'cli',
  'library',
  'plugin',
  'omp-extension',
  'webapp',
  'android',
  'data',
];

export const TYPE_LABELS: Record<ProjectType, string> = {
  extension: 'Browser extension',
  userscript: 'Userscript',
  cli: 'CLI tool',
  library: 'Library',
  plugin: 'Agent plugin',
  'omp-extension': 'Native OMP extension',
  webapp: 'Web app',
  android: 'Android app',
  data: 'Filter list or data',
};

export const TYPE_GROUP_LABELS: Record<ProjectType, string> = {
  extension: 'Browser extensions',
  userscript: 'Userscripts',
  cli: 'CLI tools',
  library: 'Libraries',
  plugin: 'Agent plugins',
  'omp-extension': 'Native OMP extensions',
  webapp: 'Web apps',
  android: 'Android apps',
  data: 'Filter lists and data',
};

export type Reviewable<T> = T | string;

export interface LegalData {
  lastUpdated: string;
  contact?: string;
  dataCollected: Reviewable<{ data: string; purpose: string }[]>;
  dataStored: Reviewable<{ data: string; location: string }[]>;
  dataSent: Reviewable<{ data: string; recipient: string; purpose: string }[]>;
  retention: string;
  permissions: Reviewable<{ name: string; reason: string }[]>;
  notes?: string;
}

export interface InstallCommand {
  label?: string;
  command: string;
}

export interface ProjectConfig {
  slug: string;
  name: string;
  type: ProjectType;
  repoUrl: string;
  summary: string;
  path?: string;
  homepage?: string;
  license?: string;
  native?: {
    packageId: string;
    entrypoint: string;
    sourcePath: string;
  };
  install?: {
    commands?: InstallCommand[];
    url?: string;
    notes?: string;
  };
  storeLinks?: { label: string; url: string }[];
  details?: Record<string, unknown>;
  docsDir?: string;
  changelogFile?: string;
  legal?: LegalData;
}

export interface SiteConfig {
  site: {
    title: string;
    description: string;
    url?: string;
    repoUrl?: string;
    base?: string;
  };
  projects: ProjectConfig[];
}

export interface PageSpec {
  /** Relative slug under /<project.slug>/, or "" for the project home page. */
  slug: string;
  title: string;
  description?: string;
  /** Short sidebar label. Defaults to title. */
  label?: string;
  order: number;
  body: string;
  sourceFile?: string;
}

export interface HistoryEntry {
  name: string;
  date?: string;
  url: string;
}
