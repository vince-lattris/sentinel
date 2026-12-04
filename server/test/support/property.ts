import * as hegel from '@hegeldev/hegel';

const settings: hegel.Settings = { profile: 'ci' };

export function property(body: (tc: hegel.TestCase) => void): void {
  hegel.test(body, settings);
}

export function propertyAsync(body: (tc: hegel.TestCase) => Promise<void>): Promise<void> {
  return hegel.testAsync(body, settings);
}
