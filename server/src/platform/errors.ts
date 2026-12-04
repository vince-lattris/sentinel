import { localRequestErrors } from '@sentinel/shared';
import type { ErrorDefinition } from './app-error.js';

export const platformErrors = {
  requestInvalid: {
    code: 'request:invalid',
    statusCode: 400,
    message: 'The request is not valid.',
  },
  ...localRequestErrors,
  routeNotFound: {
    code: 'route:not-found',
    statusCode: 404,
    message: 'No route matches this request.',
  },
  requestTooLarge: {
    code: 'request:too-large',
    statusCode: 413,
    message: 'The request body is too large.',
  },
  requestNotJson: {
    code: 'request:not-json',
    statusCode: 415,
    message: 'Send the request body as application/json.',
  },
  serverUnexpected: {
    code: 'server:unexpected',
    statusCode: 500,
    message: 'Something went wrong. Quote the error id when reporting it.',
  },
} as const satisfies Record<string, ErrorDefinition>;
