import type { IncomingMessage, ServerResponse } from 'node:http';
import { allowedAddresses, apiPrefix, refuseRequest } from '@sentinel/shared';
import vue from '@vitejs/plugin-vue';
import type { Plugin } from 'vite';
import { defineConfig } from 'vite';

const host = '127.0.0.1';
const port = 5173;
const apiTarget = 'http://127.0.0.1:4310';
const chunkBudgetBytes = 250 * 1024;
const allowed = allowedAddresses({ host, port });

function chunkBudget(limit: number): Plugin {
  return {
    name: 'sentinel-chunk-budget',
    apply: 'build',
    generateBundle(_options, bundle) {
      for (const output of Object.values(bundle)) {
        if (output.type === 'chunk' && Buffer.byteLength(output.code) > limit) {
          this.error(`${output.fileName} is over the ${limit / 1024} kB chunk budget`);
        }
      }
    },
  };
}

function header(request: IncomingMessage, name: string): string | undefined {
  const value = request.headers[name];
  return typeof value === 'string' ? value : undefined;
}

function localOnly(): Plugin {
  return {
    name: 'sentinel-local-only',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((request: IncomingMessage, response: ServerResponse, next) => {
        const refusal = refuseRequest(
          {
            method: request.method ?? '',
            path: (request.url ?? '').split(/[?#]/, 1)[0] ?? '',
            host: header(request, 'host'),
            origin: header(request, 'origin'),
            secFetchSite: header(request, 'sec-fetch-site'),
            secFetchMode: header(request, 'sec-fetch-mode'),
            secFetchDest: header(request, 'sec-fetch-dest'),
          },
          allowed,
        );
        if (refusal === null) {
          next();
          return;
        }
        response.statusCode = refusal.statusCode;
        response.setHeader('content-type', 'application/json');
        response.end(JSON.stringify(refusal));
      });
    },
  };
}

export default defineConfig({
  plugins: [vue(), chunkBudget(chunkBudgetBytes), localOnly()],
  server: {
    host,
    port,
    strictPort: true,
    proxy: {
      [`/${apiPrefix}`]: {
        target: apiTarget,
        changeOrigin: true,
        configure: (proxy) => {
          proxy.on('proxyReq', (proxyRequest) => {
            if (proxyRequest.getHeader('origin') !== undefined) {
              proxyRequest.setHeader('origin', apiTarget);
            }
          });
        },
      },
    },
  },
});
