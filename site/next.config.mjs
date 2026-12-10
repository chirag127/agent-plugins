import { createMDX } from 'fumadocs-mdx/next';

// Static export for Cloudflare Pages (project "agent-plugins"). Every page is a folder with index.html,
// so the old Starlight URLs (/<project>/<page>/) keep working. Content comes from scripts/prepare.ts.
const withMDX = createMDX();

/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'export',
  trailingSlash: true,
  reactStrictMode: true,
  images: { unoptimized: true },
  experimental: {
    optimizePackageImports: ['lucide-react'],
  },
};

export default withMDX(nextConfig);
