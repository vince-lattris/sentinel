import type { PriceInstrument } from './prices.js';

export interface BrokerageAccountListing {
  readonly sourceId: string;
  readonly name: string;
  readonly available: boolean;
}

export interface BrokeragePosition extends PriceInstrument {
  readonly currency: string;
  readonly quantity: string;
  readonly averageCost: string | null;
  readonly knownMarket: boolean;
}

export type BrokeragePositions =
  | { readonly planRequired: true }
  | {
      readonly planRequired: false;
      readonly positions: readonly BrokeragePosition[];
      readonly skippedRows: number;
    };

export interface BrokerageDataSource {
  brokerageAccounts(): Promise<BrokerageAccountListing[]>;
  positions(accountId: string): Promise<BrokeragePositions>;
}

export const brokerageDataToken = Symbol('BrokerageDataSource');
