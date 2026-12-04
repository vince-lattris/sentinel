export interface SkippedBrokerageAccount {
  readonly name: string;
  readonly reason:
    | 'unavailable'
    | 'plan-required'
    | 'portfolio-unset'
    | 'brokerage-error'
    | 'not-listed';
}

export interface UnknownMarket {
  readonly account: string;
  readonly ticker: string;
  readonly market: string;
}

export interface SkippedHoldings {
  readonly account: string;
  readonly count: number;
}

export interface BrokerageSync {
  readonly holdingsSynced: number;
  readonly skippedAccounts: readonly SkippedBrokerageAccount[];
  readonly skippedHoldings: readonly SkippedHoldings[];
  readonly unknownMarkets: readonly UnknownMarket[];
}
