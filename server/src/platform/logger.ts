import { writeSync } from 'node:fs';
import type { LoggerService } from '@nestjs/common';
import { LogEvent } from './log-events.js';

type Primitive = string | number | boolean | null;

const safeMark = Symbol('safe-to-log');

export interface SafeValue {
  readonly [safeMark]: Primitive;
}

export type LogFields = Readonly<Record<string, SafeValue>>;

type Level = 'debug' | 'info' | 'warn' | 'error';

export function safe(value: Primitive): SafeValue {
  return { [safeMark]: value };
}

function isSafeValue(value: unknown): value is SafeValue {
  return typeof value === 'object' && value !== null && safeMark in value;
}

export class Logger {
  info(event: LogEvent, fields: LogFields = {}): void {
    this.write('info', event, fields);
  }

  warn(event: LogEvent, fields: LogFields = {}): void {
    this.write('warn', event, fields);
  }

  error(event: LogEvent, fields: LogFields = {}): void {
    this.write('error', event, fields);
  }

  debug(event: LogEvent, fields: LogFields = {}): void {
    this.write('debug', event, fields);
  }

  fatal(event: LogEvent, fields: LogFields = {}): void {
    writeSync(process.stderr.fd, this.format('fatal', event, fields));
  }

  private write(level: Level, event: LogEvent, fields: LogFields): void {
    process.stdout.write(this.format(level, event, fields));
  }

  private format(level: Level | 'fatal', event: LogEvent, fields: LogFields): string {
    const entry: Record<string, Primitive> = { level, event };
    for (const [key, value] of Object.entries(fields)) {
      if (isSafeValue(value)) {
        entry[key] = value[safeMark];
      }
    }
    return `${JSON.stringify(entry)}\n`;
  }
}

export class FrameworkLogger implements LoggerService {
  readonly #logger: Logger;

  constructor({ logger }: { logger: Logger }) {
    this.#logger = logger;
  }

  log(message: unknown, ...context: unknown[]): void {
    this.#logger.info(LogEvent.Framework, this.fields(message, context));
  }

  warn(message: unknown, ...context: unknown[]): void {
    this.#logger.warn(LogEvent.Framework, this.fields(message, context));
  }

  error(message: unknown, ...context: unknown[]): void {
    this.#logger.error(LogEvent.Framework, this.fields(message, context));
  }

  debug(message: unknown, ...context: unknown[]): void {
    this.#logger.debug(LogEvent.Framework, this.fields(message, context));
  }

  verbose(message: unknown, ...context: unknown[]): void {
    this.#logger.debug(LogEvent.Framework, this.fields(message, context));
  }

  fatal(message: unknown, ...context: unknown[]): void {
    this.#logger.error(LogEvent.Framework, this.fields(message, context));
  }

  private fields(message: unknown, context: unknown[]): LogFields {
    const source = context.at(-1);
    return {
      message: safe(typeof message === 'string' ? message : String(message)),
      ...(typeof source === 'string' ? { source: safe(source) } : {}),
    };
  }
}
