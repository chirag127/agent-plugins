// Fumadocs content source: the MDX pages that scripts/prepare.ts writes to content/docs.
import { loader } from 'fumadocs-core/source';
import { defineDocs } from 'fumadocs-mdx/macro';

export const docs = defineDocs({
  dir: 'content/docs',
  docs: { async: false },
});

export const source = loader({
  baseUrl: '/',
  source: docs.toFumadocsSource(),
});
