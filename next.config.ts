import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Logo uploads go through a Server Action
  experimental: { serverActions: { bodySizeLimit: '2mb' } },
  serverExternalPackages: ['pdf-lib', '@pdf-lib/fontkit', 'resend', 'postgres'],
  // The invoice PDF embeds Poppins (for the ₹ symbol) — make sure the font files ship with every server function.
  outputFileTracingIncludes: { '/**': ['./src/fonts/**/*', './src/brand/**/*'] },
  // Old-style links (and links from your website) land on the built-in pages.
  async redirects() {
    return [
      { source: '/terms-and-conditions', destination: '/terms', permanent: true },
      { source: '/privacy-policy', destination: '/privacy', permanent: true },
    ];
  },
  turbopack: {
    rules: {
      '*.css': { loaders: ['@tailwindcss/turbopack'], as: '*.css' },
    },
  },
};

export default nextConfig;
