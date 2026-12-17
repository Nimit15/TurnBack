import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { NextConfig } from 'next';

const THIS_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(THIS_DIR, '..', '..');

const nextConfig: NextConfig = {
  images: {
    unoptimized: true,
  },
  transpilePackages: [
    '@turnback/contracts',
    '@turnback/core',
    '@turnback/advisor',
    '@turnback/api',
  ],
  serverExternalPackages: ['@cedar-policy/cedar-wasm', '@strands-agents/sdk'],
  outputFileTracingRoot: REPO_ROOT,
  outputFileTracingIncludes: {
    '/api/**': ['../../policies/turnback.cedar'],
  },
  webpack: (config) => {
    config.resolve.extensionAlias = {
      '.js': ['.ts', '.tsx', '.js'],
      '.mjs': ['.mts', '.mjs'],
    };
    return config;
  },
};

export default nextConfig;
