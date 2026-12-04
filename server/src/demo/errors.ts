import type { ErrorDefinition } from '../platform/app-error.js';

export const demoOffline = {
  code: 'demo:offline',
  statusCode: 503,
  message: 'External data sources are unavailable in the demo.',
} as const satisfies ErrorDefinition;
