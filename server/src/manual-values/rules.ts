import { AppError } from '../platform/app-error.js';
import { ExactDecimal } from '../platform/decimal.js';
import { platformErrors } from '../platform/errors.js';
import type { ManualValueInput } from './types.js';

export function normaliseManualValue(input: ManualValueInput): ManualValueInput {
  const value = ExactDecimal.from(input.value);
  if (value.negative) {
    throw new AppError(platformErrors.requestInvalid, { field: 'value' });
  }
  const note = input.note === null ? '' : input.note.trim();
  return {
    ...input,
    name: input.name.trim(),
    value: value.toText(),
    currency: input.currency.trim().toUpperCase(),
    note: note === '' ? null : note,
  };
}
