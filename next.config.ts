import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Logo uploads go through a Server Action
  experimental: { serverActions: { bodySizeLimit: '2mb' } },
  serverExternalPackages: ['pdf-lib', '@pdf-lib/fontkit', 'resend', 'postgres'],
  // The invoice PDF embeds Poppins (for the ₹ symbol) — make sure the font files ship with every server function.
  outputFileTracingIncludes: { '/**': ['./src/fonts/**/*', './src/brand/**/*'] },
  // Old-style links (and links from your website) land on the built-in pages.
  poweredByHeader: false,
  // Security headers on every response (the per-request Content-Security-Policy is added in src/proxy.ts).
  async headers() {
    const common = [
      { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'Referrer-Policy', value: 'no-referrer' },
      { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=()' },
      { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
      { key: 'Cross-Origin-Resource-Policy', value: 'same-origin' },
      { key: 'X-DNS-Prefetch-Control', value: 'off' },
      { key: 'X-Permitted-Cross-Domain-Policies', value: 'none' },
    ];
    return [
      { source: '/:path*', headers: [...common, { key: 'X-Frame-Options', value: 'DENY' }] },
      // invoice PDFs may only be shown inside this app's own invoice page
      { source: '/api/invoices/:id/pdf', headers: [{ key: 'X-Frame-Options', value: 'SAMEORIGIN' }, { key: 'Content-Security-Policy', value: "frame-ancestors 'self'" }, { key: 'Cache-Control', value: 'private, no-store' }, { key: 'X-Robots-Tag', value: 'noindex' }] },
      { source: '/api/:path*', headers: [{ key: 'Cache-Control', value: 'private, no-store' }] },
      // link-preview image and icons must be fetchable by WhatsApp, LinkedIn, iMessage etc.
      { source: '/:file(opengraph-image|twitter-image|icon|apple-icon|icon-192|icon-512-maskable)(.*)', headers: [{ key: 'Cross-Origin-Resource-Policy', value: 'cross-origin' }, { key: 'Cache-Control', value: 'public, max-age=86400' }] },
    ];
  },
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
