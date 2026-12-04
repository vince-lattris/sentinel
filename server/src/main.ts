import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { apiPrefix } from '@sentinel/shared';
import { AppModule } from './app.module.js';
import { prepareDemo } from './demo/setup.js';
import { checkRouteDeclarations } from './platform/check-routes.js';
import { loadConfig } from './platform/config.js';
import { ErrorFilter } from './platform/error-filter.js';
import { hardenApp } from './platform/harden-app.js';
import { LogEvent } from './platform/log-events.js';
import { FrameworkLogger, Logger, safe } from './platform/logger.js';
import { summariseError } from './platform/summarise-error.js';
import { createValidationPipe } from './platform/validation.js';
import { serveWebApp } from './platform/web-app.js';

async function bootstrap(logger: Logger): Promise<void> {
  const config = loadConfig();
  if (config.demo) {
    await prepareDemo(config, logger);
  }
  const app = await NestFactory.create<NestExpressApplication>(
    AppModule.register({ config, logger }),
    { abortOnError: false, bodyParser: false, logger: new FrameworkLogger({ logger }) },
  );
  hardenApp(app, config);
  app.use(serveWebApp({ directory: config.webDirectory, logger }));
  app.setGlobalPrefix(apiPrefix);
  app.useGlobalPipes(createValidationPipe());
  app.useGlobalFilters(new ErrorFilter({ logger }));
  checkRouteDeclarations(app);
  app.enableShutdownHooks();
  await app.listen(config.port, config.host);
  logger.info(LogEvent.ServerListening, { host: safe(config.host), port: safe(config.port) });
}

const logger = new Logger();
bootstrap(logger).catch((error: unknown) => {
  logger.fatal(LogEvent.BootFailed, summariseError(error));
  process.exit(1);
});
