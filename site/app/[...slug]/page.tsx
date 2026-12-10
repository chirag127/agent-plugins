import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { mdxComponents } from '@/components/mdx';
import { pageByHref } from '@/lib/site';
import { source } from '@/lib/source';

export const dynamicParams = false;

interface Props {
  readonly params: Promise<{ slug: string[] }>;
}

export function generateStaticParams() {
  return source.generateParams();
}

function hrefOf(slug: string[]): string {
  return `/${slug.join('/')}/`;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const page = source.getPage(slug);
  if (!page) return {};
  const found = pageByHref(hrefOf(slug));
  const title = found && found.page.slug !== '' ? `${page.data.title} - ${found.project.name}` : page.data.title;
  return {
    title,
    description: page.data.description,
    alternates: { canonical: hrefOf(slug) },
  };
}

export default async function DocPage({ params }: Props) {
  const { slug } = await params;
  const page = source.getPage(slug);
  if (!page) notFound();
  const found = pageByHref(hrefOf(slug));
  const Body = page.data.body;
  const toc = page.data.toc.filter((item) => item.depth <= 3);
  const siblings = found?.project.pages ?? [];
  const prev = found ? siblings[found.index - 1] : undefined;
  const next = found ? siblings[found.index + 1] : undefined;

  return (
    <div className="fade-in mx-auto flex w-full max-w-6xl gap-10">
      <article className="min-w-0 flex-1" data-pagefind-body>
        <header className="mb-6">
          {found && found.page.slug !== '' ? (
            <p className="mb-1 text-muted-foreground text-sm" data-pagefind-ignore>
              <Link href={`/${found.project.slug}/`} className="hover:underline">
                {found.project.name}
              </Link>
            </p>
          ) : null}
          <h1 className="font-bold text-3xl tracking-tight">{page.data.title}</h1>
          {page.data.description ? <p className="mt-2 text-lg text-muted-foreground">{page.data.description}</p> : null}
        </header>
        <div className="prose prose-neutral max-w-none dark:prose-invert prose-a:underline-offset-2">
          <Body components={mdxComponents} />
        </div>
        <footer className="mt-12 flex flex-col gap-4 border-t pt-6 text-sm" data-pagefind-ignore>
          <div className="flex flex-wrap items-center justify-between gap-2 text-muted-foreground">
            {found?.page.lastUpdated ? <span>Last updated: {found.page.lastUpdated}</span> : <span />}
            {found?.page.editUrl ? (
              <a href={found.page.editUrl} className="hover:text-foreground hover:underline">
                Edit page on GitHub
              </a>
            ) : null}
          </div>
          <nav aria-label="Previous and next page" className="grid gap-3 sm:grid-cols-2">
            {prev ? (
              <Link href={prev.href} className="rounded-lg border p-3 transition-colors hover:bg-accent">
                <span className="block text-muted-foreground text-xs">Previous</span>
                {prev.label}
              </Link>
            ) : (
              <span />
            )}
            {next ? (
              <Link href={next.href} className="rounded-lg border p-3 text-right transition-colors hover:bg-accent">
                <span className="block text-muted-foreground text-xs">Next</span>
                {next.label}
              </Link>
            ) : null}
          </nav>
        </footer>
      </article>
      {toc.length > 1 ? (
        <aside className="hidden w-56 shrink-0 xl:block" aria-label="On this page">
          <p className="mb-2 font-semibold text-sm">On this page</p>
          <ul className="space-y-1 border-l text-sm">
            {toc.map((item) => (
              <li key={item.url}>
                <a
                  href={item.url}
                  className={`-ml-px block border-l border-transparent py-0.5 text-muted-foreground transition-colors hover:border-foreground hover:text-foreground ${
                    item.depth === 3 ? 'pl-6' : 'pl-3'
                  }`}
                >
                  {item.title}
                </a>
              </li>
            ))}
          </ul>
        </aside>
      ) : null}
    </div>
  );
}
