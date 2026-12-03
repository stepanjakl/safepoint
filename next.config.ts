import type { NextConfig } from 'next';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import { withWorkflow } from 'workflow/next';

import { MOVED_ROUTES } from './lib/shell/moved-routes';
import { createDevPausePlugin } from './scripts/runtime/dev-pause-plugin';

const CAPTURED_READ = './fixtures/brunch-orders/sheet-snapshot.json';
const KEPT_FIXTURES = ['./fixtures/brunch-orders/**/*'];

const SECURITY_HEADERS = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  {
    key: 'Permissions-Policy',
    value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
  },
];

const nextConfig: NextConfig = {
  distDir: process.env.NEXT_DIST_DIR || '.next',

  agentRules: false,

  devIndicators: false,

  logging: {
    browserToTerminal:
      process.env.SAFEPOINT_BROWSER_LOGS === 'error' ? 'error' : 'warn',
  },

  allowedDevOrigins: [
    '127.0.0.1',
    '[::1]',
    ...(process.env.SAFEPOINT_DEV_HOST ? [process.env.SAFEPOINT_DEV_HOST] : []),
  ],

  serverExternalPackages: ['@electric-sql/pglite'],

  outputFileTracingIncludes: {
    '/api/trpc/\\[trpc\\]': KEPT_FIXTURES,
    '/.well-known/workflow/v1/flow': KEPT_FIXTURES,
    '/processes/brunch-orders': [CAPTURED_READ],
  },

  redirects: async () => MOVED_ROUTES.map((route) => ({ ...route })),

  poweredByHeader: false,
  headers: async () => [{ source: '/:path*', headers: SECURITY_HEADERS }],

  experimental: { webpackMemoryOptimizations: true },

  webpack(config, { dev, webpack }) {
    if (dev) {
      config.watchOptions = { ...config.watchOptions, aggregateTimeout: 150 };
      config.plugins.push(
        new webpack.SourceMapDevToolPlugin({
          test: /\.css$/,
          filename: '[file].map',
          moduleFilenameTemplate: (info: { absoluteResourcePath: string }) => {
            const file = resolve(config.context, info.absoluteResourcePath);
            return existsSync(file)
              ? pathToFileURL(file).href
              : `webpack:///${info.absoluteResourcePath}`;
          },
        }),
      );
      if (process.env.SAFEPOINT_DEV_PAUSE === '1') {
        config.plugins.push(
          createDevPausePlugin(nextConfig.distDir ?? '.next'),
        );
      }
    }
    return config;
  },

  turbopack: {},
};

export default withWorkflow(nextConfig);
