import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { isApiPath } from '@sentinel/shared';
import type { NextFunction, Request, Response } from 'express';
import express from 'express';
import { sendError } from './error-body.js';
import { platformErrors } from './errors.js';
import { LogEvent } from './log-events.js';
import type { Logger } from './logger.js';
import { safe } from './logger.js';

const readMethods: ReadonlySet<string> = new Set(['GET', 'HEAD']);

export function serveWebApp({ directory, logger }: { directory: string; logger: Logger }) {
  const indexFile = join(directory, 'index.html');
  const built = existsSync(indexFile);
  if (!built) {
    logger.warn(LogEvent.WebAppNotBuilt, { directory: safe(directory) });
  }
  const assets = express.static(directory, { index: false, redirect: false, fallthrough: true });

  function sendIndex(response: Response, next: NextFunction): void {
    response.sendFile('index.html', { root: directory }, (error: unknown) => {
      if (error !== undefined && error !== null && !response.headersSent) {
        next(error);
      }
    });
  }

  return (request: Request, response: Response, next: NextFunction): void => {
    if (isApiPath(request.path)) {
      next();
      return;
    }
    if (!built || !readMethods.has(request.method)) {
      sendError(response, platformErrors.routeNotFound);
      return;
    }
    assets(request, response, (error?: unknown) => {
      if (error === undefined) {
        sendIndex(response, next);
        return;
      }
      next(error);
    });
  };
}
