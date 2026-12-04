import type { OnModuleInit } from '@nestjs/common';
import { Inject, Injectable } from '@nestjs/common';
import { AppError } from '../platform/app-error.js';
import { isCalendarDate } from '../platform/calendar-date.js';
import { ExactDecimal } from '../platform/decimal.js';
import { platformErrors } from '../platform/errors.js';
import type { Clock } from '../ports/clock.js';
import { clockToken } from '../ports/clock.js';
import type {
  MarketPrice,
  MarketQuote,
  PriceInstrument,
  PriceSource,
  TickerMatch,
} from '../ports/prices.js';
import { priceSourceToken } from '../ports/prices.js';
import { checkDefinitions } from '../records/index.js';
import { holdingDefinition } from './definitions/holdings.js';
import { priceDefinition } from './definitions/prices.js';
import { tradeDefinition } from './definitions/trades.js';
import { portfolioErrors } from './errors.js';
import { PortfolioRepository } from './repository.js';
import {
  normaliseHoldingInput,
  portfolioTotals,
  replayTrades,
  requireHandEntered,
  requireHoldingCurrency,
  syncedHoldingChange,
  syncedPlace,
  validateTrade,
} from './rules.js';
import type {
  BrokerageAccount,
  BrokerageHoldings,
  ClosingPrice,
  CurrentPrice,
  ExchangeRate,
  Holding,
  HoldingInput,
  HoldingView,
  HoldingWithManualPriceStatus,
  ListedBrokerageAccount,
  MeasuredHolding,
  Portfolio,
  PriceRefresh,
  PriceUpdated,
  SkippedPrice,
  Snapshot,
  Trade,
  TradeInput,
} from './types.js';
import { baseCurrency } from './types.js';

type QuoteResult =
  | { readonly quote: MarketQuote; readonly code: null }
  | { readonly quote: null; readonly code: string };

interface ValuationRequest {
  readonly holdings: readonly Holding[];
  readonly refresh: boolean;
  readonly quotes?: ReadonlyMap<number, QuoteResult>;
}

function closingPrice(price: MarketPrice): ClosingPrice {
  return { date: price.date, close: price.amount.toText(), currency: price.currency };
}

function currentPrice(quote: MarketPrice): CurrentPrice {
  return {
    price: quote.amount.toText(),
    currency: quote.currency,
    date: quote.date,
    source: 'yahoo',
  };
}

function instrumentKey({ ticker, market }: PriceInstrument): string {
  return JSON.stringify([ticker, market]);
}

function nonZero(holdings: readonly Holding[]): Holding[] {
  return holdings.filter(({ quantity }) => !ExactDecimal.from(quantity).zero);
}

function holdingName({ ticker, market }: Holding): string {
  return `${ticker} (${market})`;
}

function snapshotFor(date: string, holdings: readonly MeasuredHolding[]): Snapshot {
  return {
    date,
    ...portfolioTotals(holdings),
    holdings: holdings.map(({ holding }) => ({
      holdingId: holding.id,
      ticker: holding.ticker,
      market: holding.market,
      portfolio: holding.portfolio,
      value: holding.value,
      baseCurrency,
      exchangeRate: holding.exchangeRate,
      missing: holding.missing,
    })),
  };
}

@Injectable()
export class PortfolioService implements OnModuleInit {
  readonly #repository: PortfolioRepository;
  readonly #prices: PriceSource;
  readonly #clock: Clock;
  #pendingWrite: Promise<unknown> = Promise.resolve();

  constructor(
    repository: PortfolioRepository,
    @Inject(priceSourceToken) prices: PriceSource,
    @Inject(clockToken) clock: Clock,
  ) {
    this.#repository = repository;
    this.#prices = prices;
    this.#clock = clock;
  }

  onModuleInit(): void {
    checkDefinitions([holdingDefinition, tradeDefinition, priceDefinition]);
  }

  async holdings(): Promise<HoldingView[]> {
    const measured = await this.#measure({
      holdings: await this.#repository.holdings(),
      refresh: false,
    });
    return measured.map(({ holding }) => holding);
  }

  async holding(id: number): Promise<HoldingView> {
    const holding = await this.#repository.holding(id);
    return (await this.#value({ holding, rate: this.#rates(false) })).holding;
  }

  addHolding(input: HoldingInput): Promise<Holding> {
    return this.#write(() =>
      this.#repository.transaction((repository) =>
        repository.addHolding(normaliseHoldingInput(input)),
      ),
    );
  }

  changeHolding(id: number, input: HoldingInput): Promise<Holding> {
    return this.#write(() =>
      this.#repository.transaction(async (repository) => {
        const holding = await repository.holding(id);
        const next = syncedHoldingChange(holding, normaliseHoldingInput(input));
        if (
          holding.currency !== null &&
          next.currency !== holding.currency &&
          (await repository.hasTrades(id))
        ) {
          throw new AppError(portfolioErrors.holdingCurrencyLocked, { id });
        }
        return repository.changeHolding(id, { ...next });
      }),
    );
  }

  brokerageAccounts(): Promise<BrokerageAccount[]> {
    return this.#repository.brokerageAccounts();
  }

  recordBrokerageAccounts(
    listed: readonly ListedBrokerageAccount[],
  ): Promise<{ recorded: BrokerageAccount[]; notListed: BrokerageAccount[] }> {
    return this.#write(() =>
      this.#repository.transaction(async (repository) => {
        const sourceIds = new Set(listed.map(({ sourceId }) => sourceId));
        const notListed = (await repository.brokerageAccounts()).filter(
          ({ sourceId }) => !sourceIds.has(sourceId),
        );
        const recorded: BrokerageAccount[] = [];
        for (const account of listed) {
          recorded.push(await repository.recordBrokerageAccount(account));
        }
        return { recorded, notListed };
      }),
    );
  }

  markBrokerageAccount(id: number, portfolio: Portfolio): Promise<BrokerageAccount> {
    return this.#write(() =>
      this.#repository.transaction((repository) => repository.markBrokerageAccount(id, portfolio)),
    );
  }

  syncHoldings({ brokerageAccountId, positions }: BrokerageHoldings): Promise<PriceInstrument[]> {
    return this.#write(() =>
      this.#repository.transaction(async (repository) => {
        const account = await repository.brokerageAccount(brokerageAccountId);
        const { portfolio } = account;
        if (portfolio === null) {
          return [];
        }
        const heldAt = syncedPlace(account.name);
        const held = new Map(
          (await repository.syncedHoldings(brokerageAccountId)).map((holding) => [
            instrumentKey({
              ticker: holding.ticker,
              market: holding.redbarkExchange ?? holding.market,
            }),
            holding,
          ]),
        );
        const unmapped: PriceInstrument[] = [];
        for (const { ticker, market, currency, quantity, averageCost, knownMarket } of positions) {
          const values = { portfolio, heldAt, currency, quantity, averageCost };
          const key = instrumentKey({ ticker, market });
          const holding = held.get(key);
          held.delete(key);
          const saved =
            holding === undefined
              ? await repository.addSyncedHolding({
                  ticker,
                  market,
                  ...values,
                  note: null,
                  brokerageAccountId,
                  redbarkExchange: knownMarket ? null : market,
                })
              : await repository.changeHolding(holding.id, values);
          if (saved.redbarkExchange !== null && saved.market === saved.redbarkExchange) {
            unmapped.push({ ticker: saved.ticker, market: saved.market });
          }
        }
        for (const holding of held.values()) {
          await repository.changeHolding(holding.id, {
            portfolio,
            heldAt,
            quantity: '0',
            averageCost: '0',
          });
        }
        return unmapped;
      }),
    );
  }

  deleteHolding(id: number): Promise<void> {
    return this.#write(() => this.#repository.deleteHolding(id));
  }

  setManualPrice(
    id: number,
    price: { amount: string; currency: string } | null,
  ): Promise<HoldingWithManualPriceStatus> {
    const amount = price === null ? null : ExactDecimal.from(price.amount);
    if (amount?.negative) {
      throw new AppError(platformErrors.requestInvalid, { field: 'price' });
    }
    return this.#write(async () => {
      const holding = await this.#repository.transaction((repository) =>
        repository.changeHolding(id, {
          manualPrice: amount?.toText() ?? null,
          manualCurrency: price?.currency ?? null,
        }),
      );
      const manualPriceInUse = price !== null && (await this.#quote(holding, false)).quote === null;
      return { ...holding, manualPriceInUse };
    });
  }

  trades(holdingId: number): Promise<Trade[]> {
    return this.#repository.transaction(async (repository) =>
      repository.trades(await repository.holding(holdingId)),
    );
  }

  addTrade(holdingId: number, input: TradeInput): Promise<Trade> {
    const trade = validateTrade(input);
    return this.#tradeChange(holdingId, (repository, holding) => {
      requireHoldingCurrency(holding);
      return repository.addTrade(holding, trade);
    });
  }

  changeTrade(holdingId: number, id: number, input: TradeInput): Promise<Trade> {
    const trade = validateTrade(input);
    return this.#tradeChange(holdingId, (repository, holding) => {
      requireHoldingCurrency(holding);
      return repository.changeTrade(holding, id, trade);
    });
  }

  deleteTrade(holdingId: number, id: number): Promise<void> {
    return this.#tradeChange(holdingId, (repository, holding) =>
      repository.deleteTrade(holding, id),
    );
  }

  search(query: string, market: string): Promise<TickerMatch[]> {
    return this.#prices.search(query, market);
  }

  history(holdingId: number): Promise<ClosingPrice[]> {
    return this.#repository.transaction(async (repository) => {
      await repository.holding(holdingId);
      return repository.history(holdingId);
    });
  }

  backfill(holdingId: number, days: number): Promise<ClosingPrice[]> {
    return this.#write(async () => {
      const holding = await this.#repository.holding(holdingId);
      const range = this.#clock.localDateRange(days);
      if (!isCalendarDate(range.from)) {
        throw new AppError(platformErrors.requestInvalid, { field: 'days' });
      }
      const prices = (await this.#prices.history(holding, range)).map(closingPrice);
      await this.#repository.transaction((repository) => repository.saveHistory(holdingId, prices));
      return prices;
    });
  }

  async totals() {
    const measured = await this.#measure({
      holdings: await this.#repository.holdings(),
      refresh: false,
    });
    return {
      totals: portfolioTotals(measured),
      missing: measured.flatMap(({ holding }) =>
        holding.missing === null
          ? []
          : [
              {
                holdingId: holding.id,
                name: holdingName(holding),
                reason: holding.missing,
              },
            ],
      ),
    };
  }

  snapshots(): Promise<Snapshot[]> {
    return this.#repository.transaction((repository) => repository.snapshots());
  }

  snapshot(): Promise<Snapshot> {
    return this.#write(async () => {
      const date = this.#clock.localDateRange(1).to;
      const holdings = nonZero(await this.#repository.holdings());
      const snapshot = snapshotFor(date, await this.#measure({ holdings, refresh: false }));
      await this.#repository.transaction((repository) => repository.saveSnapshot(snapshot));
      return snapshot;
    });
  }

  refresh(): Promise<PriceRefresh> {
    return this.#write(async () => {
      const date = this.#clock.localDateRange(1).to;
      const holdings = nonZero(await this.#repository.holdings());
      const byInstrument = new Map<string, QuoteResult>();
      const quotes = new Map<number, QuoteResult>();
      const closes = new Map<number, ClosingPrice>();
      for (const holding of holdings) {
        const name = holdingName(holding);
        const result = byInstrument.get(name) ?? (await this.#quote(holding, true));
        byInstrument.set(name, result);
        quotes.set(holding.id, result);
        if (result.quote !== null && result.quote.latestClose !== null) {
          closes.set(holding.id, closingPrice(result.quote.latestClose));
        }
      }

      const measured = await this.#measure({ holdings, refresh: true, quotes });
      const updated: PriceUpdated[] = [];
      const manual: PriceUpdated[] = [];
      const unpriceable: SkippedPrice[] = [];
      for (const { holding } of measured) {
        const { id: holdingId, currentPrice: price } = holding;
        const name = holdingName(holding);
        if (price === null) {
          const code = quotes.get(holdingId)?.code ?? portfolioErrors.priceMissing.code;
          unpriceable.push({ holdingId, name, code });
        } else {
          const group = price.source === 'yahoo' ? updated : manual;
          group.push({ holdingId, name, price });
        }
      }
      const snapshotSkipped = unpriceable.length > 0 ? portfolioErrors.priceMissing.code : null;
      const snapshot = snapshotSkipped === null ? snapshotFor(date, measured) : null;
      await this.#repository.transaction(async (repository) => {
        for (const [id, close] of closes) {
          await repository.saveHistory(id, [close]);
        }
        if (snapshot !== null) {
          await repository.saveSnapshot(snapshot);
        }
      });
      return { updated, manual, unpriceable, snapshot, snapshotSkipped };
    });
  }

  #tradeChange<T>(
    id: number,
    change: (repository: PortfolioRepository, holding: Holding) => Promise<T>,
  ): Promise<T> {
    return this.#write(() =>
      this.#repository.transaction(async (repository) => {
        const holding = await repository.holding(id);
        requireHandEntered(holding);
        const result = await change(repository, holding);
        const position = replayTrades(await repository.trades(holding));
        await repository.changeHolding(id, { ...position });
        return result;
      }),
    );
  }

  #write<T>(work: () => Promise<T>): Promise<T> {
    const result = this.#pendingWrite.then(work);
    this.#pendingWrite = result.catch(() => undefined);
    return result;
  }

  async #quote(holding: Holding, refresh: boolean): Promise<QuoteResult> {
    try {
      return { quote: await this.#prices.current(holding, refresh), code: null };
    } catch (error) {
      if (!(error instanceof AppError)) {
        throw error;
      }
      return { quote: null, code: error.definition.code };
    }
  }

  #rates(refresh: boolean): (currency: string) => Promise<MarketPrice | null> {
    const rates = new Map<string, Promise<MarketPrice | null>>();
    return (currency) => {
      const cached = rates.get(currency);
      if (cached !== undefined) {
        return cached;
      }
      const requested = this.#prices
        .forex(currency, baseCurrency, refresh)
        .catch((error: unknown) => {
          if (!(error instanceof AppError)) {
            throw error;
          }
          return null;
        });
      rates.set(currency, requested);
      return requested;
    };
  }

  async #measure({ holdings, refresh, quotes }: ValuationRequest): Promise<MeasuredHolding[]> {
    const rate = this.#rates(refresh);
    const measured: MeasuredHolding[] = [];
    for (const holding of holdings) {
      measured.push(await this.#value({ holding, rate, quote: quotes?.get(holding.id) }));
    }
    return measured;
  }

  async #value({
    holding,
    quote,
    rate,
  }: {
    holding: Holding;
    quote?: QuoteResult | undefined;
    rate: (currency: string) => Promise<MarketPrice | null>;
  }): Promise<MeasuredHolding> {
    const quantity = ExactDecimal.from(holding.quantity);
    const current = (quote ?? (await this.#quote(holding, false))).quote;
    let price: CurrentPrice | null;
    if (current !== null) {
      price = currentPrice(current);
    } else if (holding.manualPrice !== null && holding.manualCurrency !== null) {
      price = {
        price: holding.manualPrice,
        currency: holding.manualCurrency,
        date: null,
        source: 'manual',
      };
    } else {
      price = null;
    }
    const view: Omit<HoldingView, 'value' | 'missing'> = {
      ...holding,
      currentPrice: price,
      manualPriceInUse: price?.source === 'manual',
      baseCurrency,
      exchangeRate: null,
    };
    if (quantity.zero) {
      return { holding: { ...view, value: '0', missing: null }, value: ExactDecimal.zero };
    }
    if (price === null) {
      return {
        holding: {
          ...view,
          value: null,
          missing: { code: portfolioErrors.priceMissing.code, from: null, to: null },
        },
        value: null,
      };
    }
    let value = quantity.times(current?.amount ?? ExactDecimal.from(price.price));
    let exchangeRate: ExchangeRate | null = null;
    if (price.currency !== baseCurrency) {
      const conversion = await rate(price.currency);
      if (conversion === null) {
        return {
          holding: {
            ...view,
            value: null,
            missing: {
              code: portfolioErrors.forexMissing.code,
              from: price.currency,
              to: baseCurrency,
            },
          },
          value: null,
        };
      }
      value = value.times(conversion.amount);
      exchangeRate = {
        from: price.currency,
        to: baseCurrency,
        rate: conversion.amount.toExactText(),
        date: conversion.date,
      };
    }
    return { holding: { ...view, value: value.toText(), exchangeRate, missing: null }, value };
  }
}
