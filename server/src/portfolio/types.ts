import type { ExactDecimal } from '../platform/decimal.js';
import type { PriceInstrument } from '../ports/prices.js';
import type { portfolioErrors } from './errors.js';

export const portfolios = ['personal', 'superannuation'] as const;
export type Portfolio = (typeof portfolios)[number];
export const baseCurrency = 'AUD';

export const tradeKinds = [
  'buy',
  'sell',
  'dividend',
  'split',
  'deposit',
  'withdrawal',
  'adjustment',
] as const;
export type TradeKind = (typeof tradeKinds)[number];

export interface HoldingInput extends PriceInstrument {
  readonly portfolio: Portfolio;
  readonly currency: string;
  readonly heldAt: string | null;
  readonly note: string | null;
}

export interface Position {
  readonly quantity: string;
  readonly averageCost: string;
}

export interface Holding extends Omit<HoldingInput, 'currency'> {
  readonly id: number;
  readonly currency: string | null;
  readonly quantity: string;
  readonly averageCost: string | null;
  readonly manualPrice: string | null;
  readonly manualCurrency: string | null;
  readonly brokerageAccountId: number | null;
  readonly redbarkExchange: string | null;
}

export interface BrokerageAccount {
  readonly id: number;
  readonly sourceId: string;
  readonly name: string;
  readonly portfolio: Portfolio | null;
}

export interface ListedBrokerageAccount {
  readonly sourceId: string;
  readonly name: string;
}

export interface SyncedPosition extends PriceInstrument {
  readonly currency: string;
  readonly quantity: string;
  readonly averageCost: string | null;
  readonly knownMarket: boolean;
}

export interface BrokerageHoldings {
  readonly brokerageAccountId: number;
  readonly positions: readonly SyncedPosition[];
}

export interface HoldingWithManualPriceStatus extends Holding {
  readonly manualPriceInUse: boolean;
}

export interface TradeInput {
  readonly date: string;
  readonly kind: TradeKind;
  readonly quantity: string | null;
  readonly price: string | null;
  readonly amount: string | null;
  readonly ratio: string | null;
  readonly averageCost: string | null;
}

export interface Trade extends TradeInput {
  readonly id: number;
  readonly holdingId: number;
  readonly currency: string | null;
}

export interface ClosingPrice {
  readonly date: string;
  readonly close: string;
  readonly currency: string;
}

export interface CurrentPrice {
  readonly price: string;
  readonly currency: string;
  readonly source: 'yahoo' | 'manual';
  readonly date: string | null;
}

type PortfolioErrors = typeof portfolioErrors;
export interface MissingValue {
  readonly code: PortfolioErrors['priceMissing' | 'forexMissing']['code'];
  readonly from: string | null;
  readonly to: typeof baseCurrency | null;
}

export interface ExchangeRate {
  readonly from: string;
  readonly to: typeof baseCurrency;
  readonly rate: string;
  readonly date: string;
}

export interface HoldingView extends HoldingWithManualPriceStatus {
  readonly currentPrice: CurrentPrice | null;
  readonly value: string | null;
  readonly baseCurrency: typeof baseCurrency;
  readonly exchangeRate: ExchangeRate | null;
  readonly missing: MissingValue | null;
}

export interface PortfolioTotals {
  readonly total: string | null;
  readonly personal: string | null;
  readonly superannuation: string | null;
  readonly baseCurrency: typeof baseCurrency;
  readonly exchangeRates: readonly ExchangeRate[];
}

export interface MeasuredHolding {
  readonly holding: HoldingView;
  readonly value: ExactDecimal | null;
}

export interface SnapshotHolding extends PriceInstrument {
  readonly holdingId: number;
  readonly portfolio: Portfolio;
  readonly value: string | null;
  readonly baseCurrency: typeof baseCurrency;
  readonly exchangeRate: ExchangeRate | null;
  readonly missing: MissingValue | null;
}

export interface Snapshot extends PortfolioTotals {
  readonly date: string;
  readonly holdings: readonly SnapshotHolding[];
}

export interface PriceUpdated {
  readonly holdingId: number;
  readonly name: string;
  readonly price: CurrentPrice;
}

export interface SkippedPrice {
  readonly holdingId: number;
  readonly name: string;
  readonly code: string;
}

export interface PriceRefresh {
  readonly updated: readonly PriceUpdated[];
  readonly manual: readonly PriceUpdated[];
  readonly unpriceable: readonly SkippedPrice[];
  readonly snapshot: Snapshot | null;
  readonly snapshotSkipped: PortfolioErrors['priceMissing']['code'] | null;
}
