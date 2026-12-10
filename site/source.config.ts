import { defineConfig } from 'fumadocs-mdx/config';

// Global MDX options for the content/docs collection (lib/source.ts).
// README images point at GitHub, so image sizes are not fetched at build time.
export default defineConfig({
  mdxOptions: {
    remarkImageOptions: false,
  },
});
