import type { ErrorDefinition } from '../platform/app-error.js';

export const syncErrors = {
  accountUnavailable: {
    code: 'sync:account-unavailable',
    statusCode: 422,
    message: 'The account is unavailable to sync from Redbark.',
  },
} as const satisfies Record<string, ErrorDefinition>;
