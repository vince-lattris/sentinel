export type FieldKind =
  | 'id'
  | 'text'
  | 'integer'
  | 'cents'
  | 'decimal'
  | 'date'
  | 'instant'
  | 'boolean'
  | 'enum';

export type FieldOrigin = 'identity' | 'source' | 'user';

export type FieldValue = string | number | boolean | null;

export type Values = Readonly<Record<string, FieldValue>>;

export interface FieldDefinition {
  readonly column: string;
  readonly kind: FieldKind;
  readonly origin: FieldOrigin;
  readonly nullable: boolean;
  readonly values?: readonly string[];
  readonly reference?: string;
}

export type FilterOperator = 'eq' | 'gte' | 'lte' | 'contains' | 'present';

export interface FilterDefinition {
  readonly field: string;
  readonly operator: FilterOperator;
}

export type SortDirection = 'asc' | 'desc';

export interface OrderDefinition {
  readonly default: { readonly sort: string; readonly direction: SortDirection };
  readonly sortable: Readonly<Record<string, string>>;
}

export interface LimitDefinition {
  readonly defaultPageSize: number;
  readonly maxPageSize: number;
}

export type RecordRule = (values: Values) => string | null;

export interface RecordDefinition {
  readonly name: string;
  readonly table: string;
  readonly identity: string;
  readonly sourceKey?: string;
  readonly fields: Readonly<Record<string, FieldDefinition>>;
  readonly order: OrderDefinition;
  readonly filters: Readonly<Record<string, FilterDefinition>>;
  readonly limits: LimitDefinition;
  readonly rules: readonly RecordRule[];
}

export type FilterValues = Readonly<Record<string, FieldValue | undefined>>;

export interface ListQuery {
  readonly filters: FilterValues;
  readonly sort: string;
  readonly direction: SortDirection;
}
