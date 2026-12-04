import { SetMetadata } from '@nestjs/common';

export type RouteAccess = 'read' | 'write';

export const routeAccessKey = 'route-access';

export function Reads(): MethodDecorator {
  return SetMetadata(routeAccessKey, 'read');
}

export function Writes(): MethodDecorator {
  return SetMetadata(routeAccessKey, 'write');
}
