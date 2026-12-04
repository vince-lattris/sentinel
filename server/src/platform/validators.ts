import { applyDecorators } from '@nestjs/common';
import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsInt, Max, Min, registerDecorator } from 'class-validator';
import { isCalendarDate } from './calendar-date.js';
import { isDecimal } from './decimal.js';

export function IsCalendarDate(): PropertyDecorator {
  return (target, propertyKey) => {
    registerDecorator({
      name: 'isCalendarDate',
      target: target.constructor,
      propertyName: String(propertyKey),
      validator: {
        validate: (value: unknown) => typeof value === 'string' && isCalendarDate(value),
        defaultMessage: (args) =>
          `${args === undefined ? 'value' : args.property} must be a calendar date written YYYY-MM-DD`,
      },
    });
  };
}

export function PositiveId(): PropertyDecorator {
  return applyDecorators(IsInt(), Min(1), Max(Number.MAX_SAFE_INTEGER));
}

export function PositiveIdFromText(): PropertyDecorator {
  return applyDecorators(
    Type(() => Number),
    PositiveId(),
  );
}

function readBooleanText(value: unknown): unknown {
  if (value === 'true') {
    return true;
  }
  return value === 'false' ? false : value;
}

export function BooleanFromText(): PropertyDecorator {
  return applyDecorators(
    Transform(({ value }: { value: unknown }) => readBooleanText(value)),
    IsBoolean(),
  );
}

export function DecimalText(): PropertyDecorator {
  return (target, propertyKey) => {
    registerDecorator({
      name: 'decimalText',
      target: target.constructor,
      propertyName: String(propertyKey),
      validator: {
        validate: isDecimal,
        defaultMessage: (args) =>
          `${args?.property ?? 'value'} must be a decimal string with up to eight places`,
      },
    });
  };
}
