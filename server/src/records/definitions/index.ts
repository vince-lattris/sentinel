import type { RecordDefinition } from '../engine/definition.js';
import { accountDefinition } from './accounts.js';
import { transactionDefinition } from './transactions.js';

export { accountDefinition, transactionDefinition };

export const recordDefinitions: readonly RecordDefinition[] = [
  accountDefinition,
  transactionDefinition,
];
