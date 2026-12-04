import type { ErrorDefinition } from './app-error.js';
import { platformErrors } from './errors.js';

const declaredByStatus: ReadonlyMap<number, ErrorDefinition> = new Map<number, ErrorDefinition>([
  [400, platformErrors.requestInvalid],
  [404, platformErrors.routeNotFound],
  [413, platformErrors.requestTooLarge],
]);

export function declaredForStatus(status: number): ErrorDefinition | undefined {
  return declaredByStatus.get(status);
}
