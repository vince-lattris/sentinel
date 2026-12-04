import { nextCalendarDate } from '../platform/calendar-date.js';
import type { Values } from './engine/definition.js';
import type { Account, IngestAccount, SyncedRange } from './types.js';

function mergeSyncedRange(
  existing: SyncedRange | null | undefined,
  incoming: SyncedRange,
): SyncedRange {
  if (existing === undefined || existing === null) {
    return incoming;
  }
  const [first, second] =
    existing.from <= incoming.from ? [existing, incoming] : [incoming, existing];
  if (first.to < second.from && nextCalendarDate(first.to) !== second.from) {
    return incoming;
  }
  return { from: first.from, to: first.to >= second.to ? first.to : second.to };
}

export function mergeAccount({
  existing,
  incoming,
  syncedAt,
}: {
  existing: Account | undefined;
  incoming: IngestAccount;
  syncedAt: string;
}): Values {
  const synced = mergeSyncedRange(existing?.syncedRange, incoming.synced);
  return {
    sourceId: incoming.sourceId,
    name: incoming.name,
    institution: incoming.institution,
    currency: incoming.currency,
    type: incoming.type,
    accountNumber: incoming.accountNumber,
    nickname: incoming.nickname,
    balanceCents:
      incoming.balanceCents === null ? (existing?.balanceCents ?? null) : incoming.balanceCents,
    syncedFrom: synced.from,
    syncedTo: synced.to,
    lastSyncedAt: syncedAt,
  };
}
