import type { ErrorDefinition } from '../platform/app-error.js';

export const ingestErrors = {
  invalidBankData: {
    code: 'ingest:invalid-bank-data',
    statusCode: 422,
    message: 'The bank data is not in the shape the app stores. Nothing was saved.',
  },
} as const satisfies Record<string, ErrorDefinition>;
