import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Logo uploads go through a Server Action
  experimental: { serverActions: { bodySizeLimit: '2mb' } },
  serverExternalPackages: ['pdf-lib', 'nodemailer', 'postgres'],
  turbopack: {
    rules: {
      '*.css': { loaders: ['@tailwindcss/turbopack'], as: '*.css' },
    },
  },
};

export default nextConfig;
