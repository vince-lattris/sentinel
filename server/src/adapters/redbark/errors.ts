import type { ErrorDefinition } from '../../platform/app-error.js';

export const redbarkErrors = {
  keyMissing: {
    code: 'redbark:key-missing',
    statusCode: 400,
    message: 'Add REDBARK_API_KEY to settings.env before syncing.',
  },
  keyRefused: {
    code: 'redbark:key-refused',
    statusCode: 401,
    message: 'Redbark refused the API key. Check the key in settings.env.',
  },
  accessDenied: {
    code: 'redbark:access-denied',
    statusCode: 403,
    message: 'Check that your Redbark plan includes API access and your key can read bank data.',
  },
  rateLimited: {
    code: 'redbark:rate-limited',
    statusCode: 429,
    message: 'Redbark is limiting requests. Try syncing again later.',
  },
  unavailable: {
    code: 'redbark:unavailable',
    statusCode: 503,
    message: 'Redbark or a connected bank is unavailable. Try syncing again later.',
  },
  truncated: {
    code: 'redbark:truncated',
    statusCode: 422,
    message: 'Redbark returned an incomplete transaction list. Sync fewer days.',
  },
  invalidResponse: {
    code: 'redbark:invalid-response',
    statusCode: 502,
    message: 'Redbark returned an unexpected response.',
  },
} as const satisfies Record<string, ErrorDefinition>;
