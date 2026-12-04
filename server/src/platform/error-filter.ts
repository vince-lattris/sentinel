import { randomUUID } from 'node:crypto';
import type { ArgumentsHost, ExceptionFilter } from '@nestjs/common';
import { Catch, HttpException } from '@nestjs/common';
import type { Request, Response } from 'express';
import type { ErrorDefinition, ErrorDetail } from './app-error.js';
import { AppError } from './app-error.js';
import { sendError } from './error-body.js';
import { platformErrors } from './errors.js';
import { declaredForStatus } from './http-statuses.js';
import { LogEvent } from './log-events.js';
import type { Logger } from './logger.js';
import { safe } from './logger.js';
import { summariseError } from './summarise-error.js';

interface Described {
  definition: ErrorDefinition;
  detail: ErrorDetail | undefined;
}

@Catch()
export class ErrorFilter implements ExceptionFilter {
  readonly #logger: Logger;

  constructor({ logger }: { logger: Logger }) {
    this.#logger = logger;
  }

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const request = http.getRequest<Request>();
    const { definition, detail } = this.describe(exception, request);
    sendError(http.getResponse<Response>(), definition, detail);
  }

  private describe(exception: unknown, request: Request): Described {
    if (exception instanceof AppError) {
      return { definition: exception.definition, detail: exception.detail };
    }
    const declared =
      exception instanceof HttpException ? declaredForStatus(exception.getStatus()) : undefined;
    if (declared !== undefined) {
      return { definition: declared, detail: undefined };
    }
    return {
      definition: platformErrors.serverUnexpected,
      detail: this.logUnexpected(exception, request),
    };
  }

  private logUnexpected(exception: unknown, request: Request): ErrorDetail {
    const errorId = randomUUID();
    this.#logger.error(LogEvent.UnexpectedError, {
      errorId: safe(errorId),
      ...summariseError(exception, request),
      stack: safe(exception instanceof Error ? (exception.stack ?? null) : null),
    });
    return { errorId };
  }
}
