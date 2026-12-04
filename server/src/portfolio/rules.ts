import { AppError } from '../platform/app-error.js';
import { ExactDecimal } from '../platform/decimal.js';
import { platformErrors } from '../platform/errors.js';
import { portfolioErrors } from './errors.js';
import type {
  ExchangeRate,
  Holding,
  HoldingInput,
  MeasuredHolding,
  PortfolioTotals,
  Position,
  Trade,
  TradeInput,
  TradeKind,
} from './types.js';
import { baseCurrency, portfolios } from './types.js';

const tradeFields = ['quantity', 'price', 'amount', 'ratio', 'averageCost'] as const;
type TradeField = (typeof tradeFields)[number];
const requiredFields: Readonly<Record<TradeKind, readonly TradeField[]>> = {
  buy: ['quantity', 'price'],
  deposit: ['quantity', 'price'],
  sell: ['quantity'],
  withdrawal: ['quantity'],
  dividend: ['amount'],
  split: ['ratio'],
  adjustment: ['quantity'],
};

export function validateTrade(trade: TradeInput): TradeInput {
  const required = requiredFields[trade.kind];
  const missing = required.filter((field) => trade[field] === null);
  const unexpected = tradeFields.filter(
    (field) =>
      trade[field] !== null &&
      !required.includes(field) &&
      !(trade.kind === 'adjustment' && field === 'averageCost'),
  );
  const quantity = decimal(trade.quantity);
  const ratio = decimal(trade.ratio);
  const invalid = [
    ...(quantity?.negative ? ['quantity'] : []),
    ...(ratio?.zero || ratio?.negative ? ['ratio'] : []),
    ...(['price', 'amount', 'averageCost'] as const).filter(
      (field) => decimal(trade[field])?.negative,
    ),
  ];
  if (missing.length || unexpected.length || invalid.length) {
    throw new AppError(portfolioErrors.invalidTrade, {
      kind: trade.kind,
      missing,
      unexpected,
      invalid,
    });
  }
  return normalizeTrade(trade);
}

export function normalizeTrade<T extends TradeInput>(trade: T): T {
  return {
    ...trade,
    quantity: decimal(trade.quantity)?.toText() ?? null,
    price: decimal(trade.price)?.toText() ?? null,
    amount: decimal(trade.amount)?.toText() ?? null,
    ratio: decimal(trade.ratio)?.toText() ?? null,
    averageCost: decimal(trade.averageCost)?.toText() ?? null,
  };
}

export function requireHandEntered(holding: Holding): void {
  if (holding.brokerageAccountId !== null) {
    throw new AppError(portfolioErrors.holdingSynced, { id: holding.id });
  }
}

export function syncedHoldingChange(holding: Holding, input: HoldingInput): HoldingInput {
  if (holding.brokerageAccountId === null) {
    return input;
  }
  if (
    input.ticker !== holding.ticker ||
    input.currency !== holding.currency ||
    input.portfolio !== holding.portfolio
  ) {
    throw new AppError(portfolioErrors.holdingSynced, { id: holding.id });
  }
  return {
    ...input,
    market: holding.redbarkExchange === null ? holding.market : input.market,
    heldAt: holding.heldAt,
  };
}

const placeLength = 80;

export function syncedPlace(accountName: string): string | null {
  const graphemes = new Intl.Segmenter('en', { granularity: 'grapheme' }).segment(
    accountName.trimStart(),
  );
  let place = '';
  for (const { segment } of graphemes) {
    if (place.length + segment.length > placeLength) {
      break;
    }
    place += segment;
  }
  const trimmed = place.trimEnd();
  return trimmed === '' ? null : trimmed;
}

export function requireHoldingCurrency(holding: Holding): void {
  if (holding.currency === null) {
    throw new AppError(portfolioErrors.holdingCurrencyMissing, { id: holding.id });
  }
}

function decimal(input: string | null): ExactDecimal | null {
  return input === null ? null : ExactDecimal.from(input);
}

function requiredDecimal(input: string | null): ExactDecimal {
  if (input === null) {
    throw new AppError(platformErrors.serverUnexpected);
  }
  return ExactDecimal.from(input);
}

export function replayTrades(trades: readonly Trade[]): Position {
  let quantity = ExactDecimal.zero;
  let averageCost = ExactDecimal.zero;
  for (const trade of trades) {
    switch (trade.kind) {
      case 'buy':
      case 'deposit': {
        const traded = requiredDecimal(trade.quantity);
        const cost = quantity.times(averageCost).plus(traded.times(requiredDecimal(trade.price)));
        quantity = quantity.plus(traded);
        averageCost = quantity.zero ? ExactDecimal.zero : cost.dividedBy(quantity);
        break;
      }
      case 'sell':
      case 'withdrawal':
        quantity = quantity.minus(requiredDecimal(trade.quantity));
        break;
      case 'dividend':
        break;
      case 'split': {
        const ratio = requiredDecimal(trade.ratio);
        quantity = quantity.times(ratio);
        averageCost = averageCost.dividedBy(ratio);
        break;
      }
      case 'adjustment':
        quantity = requiredDecimal(trade.quantity);
        averageCost = decimal(trade.averageCost) ?? averageCost;
        break;
    }
    if (quantity.negative) {
      throw new AppError(portfolioErrors.negativeQuantity, { tradeId: trade.id, date: trade.date });
    }
    if (quantity.zero) {
      averageCost = ExactDecimal.zero;
    }
  }
  return { quantity: quantity.toText(), averageCost: averageCost.toText() };
}

function sum(holdings: readonly MeasuredHolding[]): string | null {
  let total = ExactDecimal.zero;
  for (const { value } of holdings) {
    if (value === null) {
      return null;
    }
    total = total.plus(value);
  }
  return total.toText();
}

export function portfolioTotals(holdings: readonly MeasuredHolding[]): PortfolioTotals {
  const [personal, superannuation] = portfolios;
  return {
    total: sum(holdings),
    personal: sum(holdings.filter(({ holding }) => holding.portfolio === personal)),
    superannuation: sum(holdings.filter(({ holding }) => holding.portfolio === superannuation)),
    baseCurrency,
    exchangeRates: exchangeRates(holdings.map(({ holding }) => holding)),
  };
}

export function exchangeRates(
  holdings: readonly { readonly exchangeRate: ExchangeRate | null }[],
): ExchangeRate[] {
  const rates = new Map<string, ExchangeRate>();
  for (const { exchangeRate } of holdings) {
    if (exchangeRate !== null) {
      rates.set(exchangeRate.from, exchangeRate);
    }
  }
  return [...rates.values()].toSorted((a, b) => a.from.localeCompare(b.from));
}

function trimmedOrNull(text: string | null): string | null {
  const trimmed = text === null ? '' : text.trim();
  return trimmed === '' ? null : trimmed;
}

export function normaliseHoldingInput(input: HoldingInput): HoldingInput {
  return { ...input, heldAt: trimmedOrNull(input.heldAt), note: trimmedOrNull(input.note) };
}
