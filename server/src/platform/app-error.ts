export interface ErrorDefinition {
  readonly code: string;
  readonly statusCode: number;
  readonly message: string;
}

export type ErrorDetail = Readonly<Record<string, unknown>>;

export class AppError extends Error {
  readonly definition: ErrorDefinition;
  readonly detail: ErrorDetail | undefined;

  constructor(definition: ErrorDefinition, detail?: ErrorDetail) {
    super(definition.message);
    this.name = 'AppError';
    this.definition = definition;
    this.detail = detail;
  }
}
