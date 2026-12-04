import { Server } from 'node:http';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { AllowedAddresses } from '@sentinel/shared';
import { refuseRequest } from '@sentinel/shared';
import type { NextFunction, Request, Response } from 'express';
import helmet from 'helmet';
import type { Config } from './config.js';
import { sendError } from './error-body.js';
import { platformErrors } from './errors.js';

type Middleware = (request: Request, response: Response, next: NextFunction) => void;

const bodyLimit = '100kb';
const readMethods: ReadonlySet<string> = new Set(['GET', 'HEAD']);

function header(request: Request, name: string): string | undefined {
  const value = request.headers[name];
  return typeof value === 'string' ? value : undefined;
}

function securityHeaders(): Middleware {
  return helmet({
    contentSecurityPolicy: {
      useDefaults: false,
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'"],
        imgSrc: ["'self'", 'data:'],
        fontSrc: ["'self'"],
        connectSrc: ["'self'"],
        objectSrc: ["'none'"],
        baseUri: ["'none'"],
        formAction: ["'self'"],
        frameAncestors: ["'none'"],
      },
    },
    frameguard: { action: 'deny' },
    strictTransportSecurity: false,
  });
}

function allowOnlyLocalRequests(allowed: AllowedAddresses): Middleware {
  return (request, response, next) => {
    const refusal = refuseRequest(
      {
        method: request.method,
        path: request.path,
        host: header(request, 'host'),
        origin: header(request, 'origin'),
        secFetchSite: header(request, 'sec-fetch-site'),
        secFetchMode: header(request, 'sec-fetch-mode'),
        secFetchDest: header(request, 'sec-fetch-dest'),
      },
      allowed,
    );
    if (refusal === null) {
      next();
      return;
    }
    sendError(response, refusal);
  };
}

function requireJsonBody(): Middleware {
  return (request, response, next) => {
    const mediaType = header(request, 'content-type')?.split(';')[0]?.trim().toLowerCase();
    if (readMethods.has(request.method) || mediaType === 'application/json') {
      next();
      return;
    }
    sendError(response, platformErrors.requestNotJson);
  };
}

export function hardenApp(app: NestExpressApplication, config: Config): void {
  app.disable('x-powered-by');
  app.use(securityHeaders());
  app.use(allowOnlyLocalRequests(config.allowed));
  app.use(requireJsonBody());
  app.useBodyParser('json', { limit: bodyLimit });

  const server: unknown = app.getHttpServer();
  if (!(server instanceof Server)) {
    throw new Error('The HTTP server is not a Node HTTP server');
  }
  server.headersTimeout = 10_000;
  server.requestTimeout = 30_000;
  server.keepAliveTimeout = 5_000;
}
