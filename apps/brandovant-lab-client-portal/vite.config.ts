import { defineConfig, type Plugin } from 'vite';
import { zite } from 'zitejs/start/plugin/vite';

const ACCESS_JS = /[\\/]zitejs[\\/]dist[\\/]esm[\\/]start[\\/]access\.js$/;

function fixNodeSsrDev(): Plugin {
  return {
    name: 'fix-node-ssr-dev',
    configResolved(config) {
      if (config.command === 'serve') {
        const noExternal = [/^@tanstack\//, /^zitejs/];
        if (config.ssr) {
          config.ssr.noExternal = noExternal;
        }
        const ssrEnv = config.environments?.ssr;
        if (ssrEnv?.resolve) {
          ssrEnv.resolve.noExternal = noExternal;
        }
      }
    },
    load(id) {
      if (this.environment?.name === 'client' && ACCESS_JS.test(id.split('?')[0])) {
        return `
import { createMiddleware } from '@tanstack/react-start';
import { tag } from './middlewareKind.js';
export const host = () => { throw new Error('Server only'); };
export const decide = () => { throw new Error('Server only'); };
export const signedIn = tag(createMiddleware(), { kind: 'signedIn' });
export const anyone = tag(createMiddleware(), { kind: 'anyone' });
export const webhook = Object.assign(tag(createMiddleware(), { kind: 'webhook' }), {
  paused: tag(createMiddleware(), { kind: 'webhook', paused: true }),
});
`;
      }
      return undefined;
    },
  };
}

export default defineConfig({
  plugins: [zite({ cloudflare: false }), fixNodeSsrDev()],
  server: {
    host: '0.0.0.0',
    port: 3000,
    allowedHosts: true,
    hmr: process.env.DISABLE_HMR !== 'true',
  },
});
