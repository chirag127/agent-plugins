import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 py-10">
      <h1 className="font-bold text-3xl tracking-tight">Page not found</h1>
      <p className="text-muted-foreground">
        This page does not exist. It may have moved. Go to{' '}
        <Link href="/projects/" className="underline underline-offset-2">
          the list of all projects
        </Link>
        , or press Ctrl+K to search.
      </p>
    </div>
  );
}
