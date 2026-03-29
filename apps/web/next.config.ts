import type { NextConfig } from 'next';

const config: NextConfig = {
  transpilePackages: [
    '@milkdog/api',
    '@milkdog/db',
    '@milkdog/types',
    '@milkdog/validators',
    '@milkdog/ui',
    '@milkdog/editor-3d',
  ],
  images: {
    remotePatterns: [{ protocol: 'https', hostname: '**' }],
  },
  serverExternalPackages: ['@prisma/client'],
};

export default config;
