import type { ErrorDefinition } from '../platform/app-error.js';

export const recordErrors = {
  notFound: {
    code: 'record:not-found',
    statusCode: 404,
    message: 'No record has this id.',
  },
  idsUnknown: {
    code: 'record:ids-unknown',
    statusCode: 400,
    message: 'Some ids in the request match no record. Nothing was changed.',
  },
  referenceUnknown: {
    code: 'record:reference-unknown',
    statusCode: 400,
    message: 'The request points at a record that does not exist.',
  },
  ruleBroken: {
    code: 'record:rule-broken',
    statusCode: 400,
    message: 'The values break a rule of this kind of record.',
  },
  accountSourceUnknown: {
    code: 'account:source-unknown',
    statusCode: 422,
    message: 'A transaction names an account that has not been synced.',
  },
} as const satisfies Record<string, ErrorDefinition>;
