// MDX components for the generated pages. Names match the Starlight components the old site used
// (Aside, Badge, Steps, Tabs, TabItem, Card, LinkButton, FileTree), so docs pages keep their markup.
import { AlertTriangle, Info, Lightbulb, OctagonAlert } from 'lucide-react';
import type { MDXComponents } from 'mdx/types';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { TabItem, Tabs } from './tabs';

function isExternal(href: string): boolean {
  return /^[a-z][a-z0-9+.-]*:/i.test(href) || href.startsWith('//');
}

function SmartLink({ href = '', children, ...rest }: { href?: string; children?: ReactNode; className?: string }) {
  if (isExternal(href) || href.startsWith('#') || /\.(txt|xml)$/.test(href)) {
    return (
      <a href={href} {...rest}>
        {children}
      </a>
    );
  }
  return (
    <Link href={href} {...rest}>
      {children}
    </Link>
  );
}

const ASIDE = {
  note: { icon: Info, className: 'border-sky-500/40 bg-sky-500/5', label: 'Note' },
  tip: { icon: Lightbulb, className: 'border-emerald-500/40 bg-emerald-500/5', label: 'Tip' },
  caution: { icon: AlertTriangle, className: 'border-amber-500/50 bg-amber-500/5', label: 'Caution' },
  danger: { icon: OctagonAlert, className: 'border-red-500/50 bg-red-500/5', label: 'Danger' },
} as const;

export function Aside({
  type = 'note',
  title,
  children,
}: {
  type?: keyof typeof ASIDE;
  title?: string;
  children?: ReactNode;
}) {
  const style = ASIDE[type] ?? ASIDE.note;
  const Icon = style.icon;
  return (
    <aside className={`not-prose my-6 rounded-lg border-l-4 p-4 ${style.className}`} aria-label={title ?? style.label}>
      <p className="flex items-center gap-2 font-semibold text-sm">
        <Icon className="size-4 shrink-0" aria-hidden="true" />
        {title ?? style.label}
      </p>
      <div className="prose prose-neutral prose-sm mt-2 max-w-none dark:prose-invert [&>:first-child]:mt-0 [&>:last-child]:mb-0">
        {children}
      </div>
    </aside>
  );
}

const BADGE: Record<string, string> = {
  success: 'border-emerald-600/40 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300',
  caution: 'border-amber-600/40 bg-amber-500/10 text-amber-900 dark:text-amber-300',
  danger: 'border-red-600/40 bg-red-500/10 text-red-800 dark:text-red-300',
  note: 'border-sky-600/40 bg-sky-500/10 text-sky-800 dark:text-sky-300',
  default: 'border-border bg-muted text-foreground',
};

export function Badge({ text, variant = 'default' }: { text: string; variant?: string }) {
  return (
    <span
      className={`inline-flex items-center rounded-md border px-1.5 py-0.5 font-medium text-xs ${BADGE[variant] ?? BADGE.default}`}
    >
      {text}
    </span>
  );
}

export function Steps({ children }: { children?: ReactNode }) {
  return <div className="steps">{children}</div>;
}

export function Cards({ children }: { children?: ReactNode }) {
  return <div className="not-prose my-6 grid gap-3 sm:grid-cols-2">{children}</div>;
}

export function Card({ title, href, children }: { title: string; href?: string; children?: ReactNode }) {
  const body = (
    <>
      <p className="font-semibold">{title}</p>
      {children ? (
        <div className="prose prose-neutral prose-sm mt-1 max-w-none text-muted-foreground dark:prose-invert [&>:first-child]:mt-0 [&>:last-child]:mb-0">
          {children}
        </div>
      ) : null}
    </>
  );
  const className =
    'block rounded-lg border bg-card p-4 text-card-foreground transition-colors hover:border-foreground/30 hover:bg-accent/50';
  return href ? (
    <SmartLink href={href} className={className}>
      {body}
    </SmartLink>
  ) : (
    <div className={className}>{body}</div>
  );
}

const BUTTON: Record<string, string> = {
  primary: 'bg-primary text-primary-foreground hover:bg-primary/90',
  secondary: 'border bg-background hover:bg-accent hover:text-accent-foreground',
  minimal: 'text-foreground underline-offset-4 hover:underline',
};

export function LinkButton({
  href,
  variant = 'primary',
  children,
}: {
  href: string;
  variant?: string;
  children?: ReactNode;
}) {
  return (
    <SmartLink
      href={href}
      className={`not-prose inline-flex h-9 items-center rounded-md px-4 font-medium text-sm no-underline transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${BUTTON[variant] ?? BUTTON.primary}`}
    >
      {children}
    </SmartLink>
  );
}

export function ButtonRow({ children }: { children?: ReactNode }) {
  return <div className="not-prose my-6 flex flex-wrap gap-2">{children}</div>;
}

export function FileTree({ children }: { children?: ReactNode }) {
  return <div className="file-tree not-prose my-6 rounded-lg border bg-muted/30 p-4 font-mono text-sm">{children}</div>;
}

export const mdxComponents: MDXComponents = {
  a: SmartLink as MDXComponents['a'],
  table: ({ children }) => (
    <div className="not-prose my-6 overflow-x-auto rounded-lg border">
      <table className="w-full border-collapse text-sm [&_td]:border-t [&_td]:p-2 [&_td]:align-top [&_th]:bg-muted/50 [&_th]:p-2 [&_th]:text-left [&_th]:font-semibold">
        {children}
      </table>
    </div>
  ),
  Aside,
  Badge,
  Steps,
  Tabs,
  TabItem,
  Cards,
  Card,
  CardGrid: Cards,
  LinkButton,
  ButtonRow,
  FileTree,
};
