export const apiPrefix = 'api';

export function isApiPath(path: string): boolean {
  const lower = path.toLowerCase();
  return lower === `/${apiPrefix}` || lower.startsWith(`/${apiPrefix}/`);
}

export interface Refusal {
  readonly code: string;
  readonly statusCode: number;
  readonly message: string;
}

export const localRequestErrors = {
  hostNotAllowed: {
    code: 'host:not-allowed',
    statusCode: 403,
    message: 'This server only answers requests addressed to localhost.',
  },
  requestCrossOrigin: {
    code: 'request:cross-origin',
    statusCode: 403,
    message: 'This server only answers its own pages and local tools.',
  },
} as const satisfies Record<string, Refusal>;

export interface AllowedAddresses {
  readonly hosts: readonly string[];
  readonly origins: readonly string[];
}

export function allowedAddresses({ host, port }: { host: string; port: number }): AllowedAddresses {
  const hosts = [`${host}:${port}`, `localhost:${port}`];
  return { hosts, origins: hosts.map((allowed) => `http://${allowed}`) };
}

export interface RequestFacts {
  readonly method: string;
  readonly path: string;
  readonly host: string | undefined;
  readonly origin: string | undefined;
  readonly secFetchSite: string | undefined;
  readonly secFetchMode: string | undefined;
  readonly secFetchDest: string | undefined;
}

const sameOriginSites: ReadonlySet<string> = new Set(['same-origin', 'none']);

function isPageNavigation(request: RequestFacts): boolean {
  return (
    request.method === 'GET' &&
    request.secFetchMode === 'navigate' &&
    request.secFetchDest === 'document' &&
    !isApiPath(request.path)
  );
}

export function refuseRequest(request: RequestFacts, allowed: AllowedAddresses): Refusal | null {
  if (request.host === undefined || !allowed.hosts.includes(request.host)) {
    return localRequestErrors.hostNotAllowed;
  }
  if (request.origin !== undefined && !allowed.origins.includes(request.origin)) {
    return localRequestErrors.requestCrossOrigin;
  }
  const site = request.secFetchSite;
  if (site === undefined || sameOriginSites.has(site) || isPageNavigation(request)) {
    return null;
  }
  return localRequestErrors.requestCrossOrigin;
}
