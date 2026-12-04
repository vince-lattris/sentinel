import { applyDecorators } from '@nestjs/common';
import { Transform } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import { DecimalText, IsCalendarDate, PositiveIdFromText } from '../../platform/validators.js';
import type { TickerMatch } from '../../ports/prices.js';
import type {
  ClosingPrice,
  CurrentPrice,
  ExchangeRate,
  Holding,
  HoldingView,
  HoldingWithManualPriceStatus,
  MissingValue,
  Portfolio,
  PortfolioTotals,
  PriceRefresh,
  PriceUpdated,
  SkippedPrice,
  Snapshot,
  SnapshotHolding,
  Trade,
  TradeKind,
} from '../types.js';
import { baseCurrency, portfolios, tradeKinds } from '../types.js';

const currencies = Intl.supportedValuesOf('currency');

function Trimmed(): PropertyDecorator {
  return Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  );
}

function Uppercase(): PropertyDecorator {
  return Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  );
}

function Market(): PropertyDecorator {
  return applyDecorators(Uppercase(), Matches(/^[A-Z0-9][A-Z0-9 ._-]{0,63}$/));
}

export class HoldingBody {
  @Uppercase()
  @Matches(/^[A-Z0-9^][A-Z0-9.^=+/_-]{0,63}$/)
  readonly ticker!: string;

  @Market()
  readonly market!: string;

  @IsIn(portfolios)
  readonly portfolio!: Portfolio;

  @Trimmed()
  @IsIn(currencies, { message: 'currency must be an ISO 4217 code in major units' })
  readonly currency!: string;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  @MaxLength(80)
  readonly heldAt: string | null = null;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  @MaxLength(2000)
  readonly note: string | null = null;
}

export class HoldingParams {
  @PositiveIdFromText()
  readonly holdingId!: number;
}

export class TradeParams extends HoldingParams {
  @PositiveIdFromText()
  readonly tradeId!: number;
}

export class TradeBody {
  @IsCalendarDate()
  readonly date!: string;

  @IsIn(tradeKinds)
  readonly kind!: TradeKind;

  @IsOptional()
  @DecimalText()
  readonly quantity: string | null = null;

  @IsOptional()
  @DecimalText()
  readonly price: string | null = null;

  @IsOptional()
  @DecimalText()
  readonly amount: string | null = null;

  @IsOptional()
  @DecimalText()
  readonly ratio: string | null = null;

  @IsOptional()
  @DecimalText()
  readonly averageCost: string | null = null;
}

export class ManualPriceBody {
  @DecimalText()
  readonly price!: string;

  @Trimmed()
  @IsIn(currencies, { message: 'currency must be an ISO 4217 code in major units' })
  readonly currency!: string;
}

export class TickerQuery {
  @Trimmed()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  readonly query!: string;

  @Market()
  readonly market!: string;
}

export class HistoryBackfillBody {
  @IsInt()
  @Min(1)
  @Max(2555)
  readonly days!: number;
}

export class HoldingResponse {
  readonly id: number;
  readonly ticker: string;
  readonly market: string;
  readonly portfolio: Portfolio;
  readonly currency: string | null;
  readonly quantity: string;
  readonly averageCost: string | null;
  readonly manualPrice: string | null;
  readonly manualCurrency: string | null;
  readonly heldAt: string | null;
  readonly note: string | null;
  readonly brokerageAccountId: number | null;
  readonly redbarkExchange: string | null;

  constructor(holding: Holding) {
    this.id = holding.id;
    this.ticker = holding.ticker;
    this.market = holding.market;
    this.portfolio = holding.portfolio;
    this.currency = holding.currency;
    this.quantity = holding.quantity;
    this.averageCost = holding.averageCost;
    this.manualPrice = holding.manualPrice;
    this.manualCurrency = holding.manualCurrency;
    this.heldAt = holding.heldAt;
    this.note = holding.note;
    this.brokerageAccountId = holding.brokerageAccountId;
    this.redbarkExchange = holding.redbarkExchange;
  }
}

export class HoldingManualPriceResponse extends HoldingResponse {
  readonly manualPriceInUse: boolean;

  constructor(holding: HoldingWithManualPriceStatus) {
    super(holding);
    this.manualPriceInUse = holding.manualPriceInUse;
  }
}

export class CurrentPriceResponse {
  readonly price: string;
  readonly currency: string;
  readonly source: CurrentPrice['source'];
  readonly date: string | null;

  constructor(price: CurrentPrice) {
    this.price = price.price;
    this.currency = price.currency;
    this.source = price.source;
    this.date = price.date;
  }
}

export class MissingValueResponse {
  readonly code: MissingValue['code'];
  readonly from: string | null;
  readonly to: MissingValue['to'];

  constructor(missing: MissingValue) {
    this.code = missing.code;
    this.from = missing.from;
    this.to = missing.to;
  }
}

export class HoldingViewResponse extends HoldingManualPriceResponse {
  readonly currentPrice: CurrentPriceResponse | null;
  readonly value: string | null;
  readonly baseCurrency = baseCurrency;
  readonly exchangeRate: ExchangeRate | null;
  readonly missing: MissingValueResponse | null;

  constructor(holding: HoldingView) {
    super(holding);
    this.currentPrice =
      holding.currentPrice === null ? null : new CurrentPriceResponse(holding.currentPrice);
    this.value = holding.value;
    this.exchangeRate = holding.exchangeRate;
    this.missing = holding.missing === null ? null : new MissingValueResponse(holding.missing);
  }
}

export class TradeResponse {
  readonly id: number;
  readonly holdingId: number;
  readonly date: string;
  readonly kind: TradeKind;
  readonly currency: string | null;
  readonly quantity: string | null;
  readonly price: string | null;
  readonly amount: string | null;
  readonly ratio: string | null;
  readonly averageCost: string | null;

  constructor(trade: Trade) {
    this.id = trade.id;
    this.holdingId = trade.holdingId;
    this.date = trade.date;
    this.kind = trade.kind;
    this.currency = trade.currency;
    this.quantity = trade.quantity;
    this.price = trade.price;
    this.amount = trade.amount;
    this.ratio = trade.ratio;
    this.averageCost = trade.averageCost;
  }
}

export class TickerResponse {
  readonly ticker: string;
  readonly market: string;
  readonly name: string;

  constructor(ticker: TickerMatch) {
    this.ticker = ticker.ticker;
    this.market = ticker.market;
    this.name = ticker.name;
  }
}

export class ClosingPriceResponse {
  readonly date: string;
  readonly close: string;
  readonly currency: string;

  constructor(price: ClosingPrice) {
    this.date = price.date;
    this.close = price.close;
    this.currency = price.currency;
  }
}

class TotalsResponse {
  readonly total: string | null;
  readonly personal: string | null;
  readonly superannuation: string | null;
  readonly baseCurrency = baseCurrency;
  readonly exchangeRates: readonly ExchangeRate[];

  constructor(totals: PortfolioTotals) {
    this.total = totals.total;
    this.personal = totals.personal;
    this.superannuation = totals.superannuation;
    this.exchangeRates = totals.exchangeRates;
  }
}

interface HoldingValueProblem {
  readonly holdingId: number;
  readonly name: string;
  readonly reason: MissingValue;
}

class HoldingValueProblemResponse {
  readonly holdingId: number;
  readonly name: string;
  readonly reason: MissingValueResponse;

  constructor(problem: HoldingValueProblem) {
    this.holdingId = problem.holdingId;
    this.name = problem.name;
    this.reason = new MissingValueResponse(problem.reason);
  }
}

export class PortfolioTotalsResponse extends TotalsResponse {
  readonly missing: readonly HoldingValueProblemResponse[];

  constructor({
    totals,
    missing,
  }: {
    totals: PortfolioTotals;
    missing: readonly HoldingValueProblem[];
  }) {
    super(totals);
    this.missing = missing.map((problem) => new HoldingValueProblemResponse(problem));
  }
}

class SnapshotHoldingResponse {
  readonly holdingId: number;
  readonly ticker: string;
  readonly market: string;
  readonly portfolio: Portfolio;
  readonly value: string | null;
  readonly baseCurrency = baseCurrency;
  readonly exchangeRate: ExchangeRate | null;
  readonly missing: MissingValueResponse | null;

  constructor(holding: SnapshotHolding) {
    this.holdingId = holding.holdingId;
    this.ticker = holding.ticker;
    this.market = holding.market;
    this.portfolio = holding.portfolio;
    this.value = holding.value;
    this.exchangeRate = holding.exchangeRate;
    this.missing = holding.missing === null ? null : new MissingValueResponse(holding.missing);
  }
}

export class SnapshotResponse extends TotalsResponse {
  readonly date: string;
  readonly holdings: readonly SnapshotHoldingResponse[];

  constructor(snapshot: Snapshot) {
    super(snapshot);
    this.date = snapshot.date;
    this.holdings = snapshot.holdings.map((holding) => new SnapshotHoldingResponse(holding));
  }
}

class PriceUpdatedResponse {
  readonly holdingId: number;
  readonly name: string;
  readonly price: CurrentPriceResponse;

  constructor(updated: PriceUpdated) {
    this.holdingId = updated.holdingId;
    this.name = updated.name;
    this.price = new CurrentPriceResponse(updated.price);
  }
}

class SkippedPriceResponse {
  readonly holdingId: number;
  readonly name: string;
  readonly code: string;

  constructor(skipped: SkippedPrice) {
    this.holdingId = skipped.holdingId;
    this.name = skipped.name;
    this.code = skipped.code;
  }
}

export class PriceRefreshResponse {
  readonly updated: readonly PriceUpdatedResponse[];
  readonly manual: readonly PriceUpdatedResponse[];
  readonly unpriceable: readonly SkippedPriceResponse[];
  readonly snapshot: SnapshotResponse | null;
  readonly snapshotSkipped: PriceRefresh['snapshotSkipped'];

  constructor(refresh: PriceRefresh) {
    this.updated = refresh.updated.map((updated) => new PriceUpdatedResponse(updated));
    this.manual = refresh.manual.map((manual) => new PriceUpdatedResponse(manual));
    this.unpriceable = refresh.unpriceable.map((skipped) => new SkippedPriceResponse(skipped));
    this.snapshot = refresh.snapshot === null ? null : new SnapshotResponse(refresh.snapshot);
    this.snapshotSkipped = refresh.snapshotSkipped;
  }
}
