import { applyDecorators } from '@nestjs/common';
import { IsBoolean, IsInt, Max, Min } from 'class-validator';
import type { SkippedHoldings, UnknownMarket } from '../../brokerage/index.js';
import { SyncedRangeResponse } from '../../records/index.js';
import type { BackfillResult, SkippedAccount, SyncResult } from '../types.js';

function SyncDays(): PropertyDecorator {
  return applyDecorators(IsInt(), Min(1), Max(2555));
}

export class SyncBody {
  @SyncDays()
  readonly days = 30;
}

export class BackfillBody {
  @SyncDays()
  readonly days!: number;

  @IsBoolean()
  readonly dryRun!: boolean;
}

export class SkippedAccountResponse {
  readonly name: string;
  readonly reason: SkippedAccount['reason'];

  constructor(account: SkippedAccount) {
    this.name = account.name;
    this.reason = account.reason;
  }
}

export class SkippedHoldingsResponse {
  readonly account: string;
  readonly count: number;

  constructor(skipped: SkippedHoldings) {
    this.account = skipped.account;
    this.count = skipped.count;
  }
}

export class UnknownMarketResponse {
  readonly account: string;
  readonly ticker: string;
  readonly market: string;

  constructor(holding: UnknownMarket) {
    this.account = holding.account;
    this.ticker = holding.ticker;
    this.market = holding.market;
  }
}

export class SyncResponse {
  readonly accounts: number;
  readonly skippedAccounts: readonly SkippedAccountResponse[];
  readonly transactionsAdded: number;
  readonly transactionsUpdated: number;
  readonly transactionsCategorised: number;
  readonly holdingsSynced: number;
  readonly skippedHoldings: readonly SkippedHoldingsResponse[];
  readonly unknownMarkets: readonly UnknownMarketResponse[];

  constructor(result: SyncResult) {
    this.accounts = result.accounts;
    this.skippedAccounts = result.skippedAccounts.map(
      (account) => new SkippedAccountResponse(account),
    );
    this.transactionsAdded = result.transactionsAdded;
    this.transactionsUpdated = result.transactionsUpdated;
    this.transactionsCategorised = result.transactionsCategorised;
    this.holdingsSynced = result.holdingsSynced;
    this.skippedHoldings = result.skippedHoldings.map(
      (skipped) => new SkippedHoldingsResponse(skipped),
    );
    this.unknownMarkets = result.unknownMarkets.map(
      (holding) => new UnknownMarketResponse(holding),
    );
  }
}

export class BackfillResponse extends SyncResponse {
  readonly range: SyncedRangeResponse;

  constructor(result: BackfillResult) {
    super(result);
    this.range = new SyncedRangeResponse(result.range);
  }
}
