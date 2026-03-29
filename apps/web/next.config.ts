import type { NextConfig } from 'next';

const config: NextConfig = {
  transpilePackages: [
    '@blackdog/api',
    '@blackdog/db',
    '@blackdog/types',
    '@blackdog/validators',
    '@blackdog/ui',
    '@blackdog/editor-3d',
  ],
  images: {
    remotePatterns: [{ protocol: 'https', hostname: '**' }],
  },
  serverExternalPackages: ['@prisma/client'],
};

export default config;
