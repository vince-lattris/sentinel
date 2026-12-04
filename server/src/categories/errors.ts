import type { ErrorDefinition } from '../platform/app-error.js';

export const categoryErrors = {
  notFound: {
    code: 'category:not-found',
    statusCode: 404,
    message: 'No category has this id.',
  },
  nameTaken: {
    code: 'category:name-taken',
    statusCode: 409,
    message: 'A category already has this name.',
  },
  inUse: {
    code: 'category:in-use',
    statusCode: 409,
    message: 'A category that a transaction or a rule uses cannot be deleted.',
  },
} as const satisfies Record<string, ErrorDefinition>;
