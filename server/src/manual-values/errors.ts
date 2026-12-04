import type { ErrorDefinition } from '../platform/app-error.js';

export const manualValueErrors = {
  notFound: {
    code: 'manual-value:not-found',
    statusCode: 404,
    message: 'No asset or debt has this id.',
  },
} as const satisfies Record<string, ErrorDefinition>;
