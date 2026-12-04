import type { Request } from 'express';
import { AppError } from './app-error.js';
import type { LogFields } from './logger.js';
import { safe } from './logger.js';

function statusOf(error: unknown): number | null {
  if (error instanceof AppError) {
    return error.definition.statusCode;
  }
  if (typeof error === 'object' && error !== null && 'status' in error) {
    return typeof error.status === 'number' ? error.status : null;
  }
  return null;
}

export function summariseError(error: unknown, request?: Request): LogFields {
  const isError = error instanceof Error;
  return {
    name: safe(isError ? error.name : typeof error),
    message: safe(isError ? error.message : null),
    code: safe(error instanceof AppError ? error.definition.code : null),
    status: safe(statusOf(error)),
    method: safe(request === undefined ? null : request.method),
    path: safe(request === undefined ? null : request.path),
  };
}
