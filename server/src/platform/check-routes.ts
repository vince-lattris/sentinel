import type { INestApplication } from '@nestjs/common';
import { RequestMethod } from '@nestjs/common';
import { METHOD_METADATA } from '@nestjs/common/constants';
import { ModulesContainer, Reflector } from '@nestjs/core';
import type { RouteAccess } from './route-access.js';
import { routeAccessKey } from './route-access.js';

const readMethods: ReadonlySet<unknown> = new Set([RequestMethod.GET, RequestMethod.HEAD]);
const writeMethods: ReadonlySet<unknown> = new Set([
  RequestMethod.POST,
  RequestMethod.PUT,
  RequestMethod.PATCH,
  RequestMethod.DELETE,
]);

interface Handler {
  readonly label: string;
  readonly method: unknown;
  readonly access: RouteAccess | undefined;
}

export class RouteDeclarationError extends Error {
  override readonly name = 'RouteDeclarationError';
}

function isRouteAccess(value: unknown): value is RouteAccess {
  return value === 'read' || value === 'write';
}

function handlersOf({
  controller,
  reflector,
}: {
  controller: Function;
  reflector: Reflector;
}): Handler[] {
  const prototype: unknown = controller.prototype;
  if (typeof prototype !== 'object' || prototype === null) {
    return [];
  }
  const handlers: Handler[] = [];
  for (const name of Object.getOwnPropertyNames(prototype)) {
    const candidate: unknown = Object.getOwnPropertyDescriptor(prototype, name)?.value;
    if (typeof candidate !== 'function') {
      continue;
    }
    const method: unknown = reflector.get(METHOD_METADATA, candidate);
    if (method === undefined) {
      continue;
    }
    const declared: unknown = reflector.get(routeAccessKey, candidate);
    handlers.push({
      label: `${controller.name}.${name}`,
      method,
      access: isRouteAccess(declared) ? declared : undefined,
    });
  }
  return handlers;
}

function problemWith(handler: Handler): string | null {
  if (handler.access === undefined) {
    return `${handler.label} does not declare whether it reads or writes`;
  }
  const verbs = handler.access === 'read' ? readMethods : writeMethods;
  return verbs.has(handler.method)
    ? null
    : `${handler.label} declares ${handler.access} but its HTTP method is a ${handler.access === 'read' ? 'write' : 'read'}`;
}

export function checkRouteDeclarations(app: INestApplication): void {
  const reflector = new Reflector();
  const problems: string[] = [];
  for (const nestModule of app.get(ModulesContainer).values()) {
    for (const wrapper of nestModule.controllers.values()) {
      if (typeof wrapper.metatype !== 'function') {
        continue;
      }
      for (const handler of handlersOf({ controller: wrapper.metatype, reflector })) {
        const problem = problemWith(handler);
        if (problem !== null) {
          problems.push(problem);
        }
      }
    }
  }
  if (problems.length > 0) {
    throw new RouteDeclarationError(`Route declarations are broken:\n${problems.join('\n')}`);
  }
}
