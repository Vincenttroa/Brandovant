import { createStart } from '@tanstack/react-start';
import { portalFetch } from './lib/session';

export const startInstance = createStart(() => ({
  serverFns: { fetch: portalFetch },
}));
