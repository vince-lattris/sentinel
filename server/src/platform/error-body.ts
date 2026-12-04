import type { Response } from 'express';
import type { ErrorDefinition, ErrorDetail } from './app-error.js';

export interface ErrorBody {
  code: string;
  message: string;
  statusCode: number;
  detail?: ErrorDetail;
}

export function toErrorBody(definition: ErrorDefinition, detail?: ErrorDetail): ErrorBody {
  return {
    code: definition.code,
    message: definition.message,
    statusCode: definition.statusCode,
    ...(detail === undefined ? {} : { detail }),
  };
}

export function sendError(
  response: Response,
  definition: ErrorDefinition,
  detail?: ErrorDetail,
): void {
  response.status(definition.statusCode).json(toErrorBody(definition, detail));
}
