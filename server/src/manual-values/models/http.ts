import { Transform } from 'class-transformer';
import { IsIn, IsOptional, IsString, Matches, MaxLength, ValidateIf } from 'class-validator';
import { DecimalText, IsCalendarDate, PositiveIdFromText } from '../../platform/validators.js';
import type { ManualValue, ManualValueKind } from '../types.js';
import { manualValueKinds } from '../types.js';

const currencies = Intl.supportedValuesOf('currency');

function Trimmed(): PropertyDecorator {
  return Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  );
}

export class ManualValueParams {
  @PositiveIdFromText()
  readonly id!: number;
}

export class SaveManualValueBody {
  @IsString()
  @Trimmed()
  @Matches(/\S/)
  @MaxLength(80)
  readonly name!: string;

  @IsIn(manualValueKinds)
  readonly kind!: ManualValueKind;

  @DecimalText()
  readonly value!: string;

  @IsString()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsIn(currencies, { message: 'currency must be an ISO 4217 code' })
  readonly currency!: string;

  @IsCalendarDate()
  readonly valuedOn!: string;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  @MaxLength(2000)
  readonly note: string | null = null;
}

export class ManualValueResponse {
  readonly id: number;
  readonly name: string;
  readonly kind: ManualValueKind;
  readonly value: string;
  readonly currency: string;
  readonly valuedOn: string;
  readonly note: string | null;

  constructor(value: ManualValue) {
    this.id = value.id;
    this.name = value.name;
    this.kind = value.kind;
    this.value = value.value;
    this.currency = value.currency;
    this.valuedOn = value.valuedOn;
    this.note = value.note;
  }
}
