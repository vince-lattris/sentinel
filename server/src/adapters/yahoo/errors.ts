import type { ErrorDefinition } from '../../platform/app-error.js';

export const yahooErrors = {
  notFound: {
    code: 'yahoo:not-found',
    statusCode: 404,
    message: 'Yahoo has no price data for this ticker and market.',
  },
  rateLimited: {
    code: 'yahoo:rate-limited',
    statusCode: 429,
    message: 'Yahoo is limiting requests. Try again later.',
  },
  unavailable: {
    code: 'yahoo:unavailable',
    statusCode: 503,
    message: 'Yahoo price data is unavailable. Try again later.',
  },
  invalidResponse: {
    code: 'yahoo:invalid-response',
    statusCode: 502,
    message: 'Yahoo returned an unexpected response.',
  },
} as const satisfies Record<string, ErrorDefinition>;
