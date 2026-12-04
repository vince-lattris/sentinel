import type { ErrorDefinition } from '../platform/app-error.js';

export const ruleErrors = {
  notFound: {
    code: 'rule:not-found',
    statusCode: 404,
    message: 'No rule has this id.',
  },
  patternTaken: {
    code: 'rule:pattern-taken',
    statusCode: 409,
    message: 'A rule already has this pattern.',
  },
  categoryUnknown: {
    code: 'rule:category-unknown',
    statusCode: 400,
    message: 'The category this rule files transactions under does not exist.',
  },
} as const satisfies Record<string, ErrorDefinition>;
