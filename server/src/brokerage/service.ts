import { Inject, Injectable } from '@nestjs/common';
import { AppError } from '../platform/app-error.js';
import type {
  BrokerageAccountListing,
  BrokerageDataSource,
  BrokeragePositions,
} from '../ports/brokerage-data.js';
import { brokerageDataToken } from '../ports/brokerage-data.js';
import type { BrokerageAccount, Portfolio } from '../portfolio/index.js';
import { PortfolioService } from '../portfolio/index.js';
import type {
  BrokerageSync,
  SkippedBrokerageAccount,
  SkippedHoldings,
  UnknownMarket,
} from './types.js';

async function unlessRefused<T>(work: Promise<T>): Promise<T | null> {
  try {
    return await work;
  } catch (error) {
    if (error instanceof AppError) {
      return null;
    }
    throw error;
  }
}

@Injectable()
export class BrokerageService {
  readonly #source: BrokerageDataSource;
  readonly #portfolio: PortfolioService;

  constructor(
    @Inject(brokerageDataToken) source: BrokerageDataSource,
    portfolio: PortfolioService,
  ) {
    this.#source = source;
    this.#portfolio = portfolio;
  }

  list(): Promise<BrokerageAccount[]> {
    return this.#portfolio.brokerageAccounts();
  }

  mark(id: number, portfolio: Portfolio): Promise<BrokerageAccount> {
    return this.#portfolio.markBrokerageAccount(id, portfolio);
  }

  async sync(): Promise<BrokerageSync> {
    const listings = await unlessRefused(this.#source.brokerageAccounts());
    if (listings === null) {
      return {
        holdingsSynced: 0,
        skippedAccounts: (await this.#portfolio.brokerageAccounts()).map(({ name }) => ({
          name,
          reason: 'brokerage-error',
        })),
        skippedHoldings: [],
        unknownMarkets: [],
      };
    }
    const { recorded, notListed } = await this.#portfolio.recordBrokerageAccounts(listings);
    let holdingsSynced = 0;
    const skippedAccounts: SkippedBrokerageAccount[] = notListed.map(({ name }) => ({
      name,
      reason: 'not-listed',
    }));
    const skippedHoldings: SkippedHoldings[] = [];
    const unknownMarkets: UnknownMarket[] = [];
    for (const [index, account] of recorded.entries()) {
      const { name } = account;
      const listed = await this.#positions(account, listings[index]);
      if ('reason' in listed) {
        skippedAccounts.push({ name, reason: listed.reason });
        continue;
      }
      const unmapped = await this.#portfolio.syncHoldings({
        brokerageAccountId: account.id,
        positions: listed.positions,
      });
      holdingsSynced += listed.positions.length;
      if (listed.skippedRows > 0) {
        skippedHoldings.push({ account: name, count: listed.skippedRows });
      }
      for (const { ticker, market } of unmapped) {
        unknownMarkets.push({ account: name, ticker, market });
      }
    }
    return { holdingsSynced, skippedAccounts, skippedHoldings, unknownMarkets };
  }

  async #positions(
    account: BrokerageAccount,
    listing: BrokerageAccountListing | undefined,
  ): Promise<
    | Extract<BrokeragePositions, { planRequired: false }>
    | { readonly reason: SkippedBrokerageAccount['reason'] }
  > {
    if (listing === undefined || !listing.available) {
      return { reason: 'unavailable' };
    }
    if (account.portfolio === null) {
      return { reason: 'portfolio-unset' };
    }
    const listed = await unlessRefused(this.#source.positions(account.sourceId));
    if (listed === null) {
      return { reason: 'brokerage-error' };
    }
    return listed.planRequired ? { reason: 'plan-required' } : listed;
  }
}
