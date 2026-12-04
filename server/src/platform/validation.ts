import type { ValidationError } from '@nestjs/common';
import { ValidationPipe } from '@nestjs/common';
import { AppError } from './app-error.js';
import { platformErrors } from './errors.js';

interface FieldProblem {
  field: string;
  problems: string[];
}

function flatten(errors: ValidationError[], prefix = ''): FieldProblem[] {
  return errors.flatMap((error) => {
    const field = prefix === '' ? error.property : `${prefix}.${error.property}`;
    const own =
      error.constraints === undefined
        ? []
        : [{ field, problems: Object.values(error.constraints) }];
    const nested = error.children === undefined ? [] : flatten(error.children, field);
    return [...own, ...nested];
  });
}

export function createValidationPipe(): ValidationPipe {
  return new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    forbidUnknownValues: true,
    transform: true,
    exceptionFactory: (errors) =>
      new AppError(platformErrors.requestInvalid, { fields: flatten(errors) }),
  });
}
