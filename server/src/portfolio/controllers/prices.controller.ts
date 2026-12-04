import { Body, Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { Reads, Writes } from '../../platform/route-access.js';
import {
  ClosingPriceResponse,
  HistoryBackfillBody,
  HoldingParams,
  PriceRefreshResponse,
  TickerQuery,
  TickerResponse,
} from '../models/http.js';
import { PortfolioService } from '../service.js';

@Controller()
export class PricesController {
  readonly #portfolio: PortfolioService;

  constructor(portfolio: PortfolioService) {
    this.#portfolio = portfolio;
  }

  @Get('prices/search')
  @Reads()
  async search(@Query() { query, market }: TickerQuery): Promise<TickerResponse[]> {
    return (await this.#portfolio.search(query, market)).map(
      (ticker) => new TickerResponse(ticker),
    );
  }

  @Post('prices/refresh')
  @HttpCode(200)
  @Writes()
  async refresh(): Promise<PriceRefreshResponse> {
    return new PriceRefreshResponse(await this.#portfolio.refresh());
  }

  @Get('holdings/:holdingId/price-history')
  @Reads()
  async history(@Param() { holdingId }: HoldingParams): Promise<ClosingPriceResponse[]> {
    return (await this.#portfolio.history(holdingId)).map(
      (price) => new ClosingPriceResponse(price),
    );
  }

  @Post('holdings/:holdingId/price-history/backfill')
  @HttpCode(200)
  @Writes()
  async backfill(
    @Param() { holdingId }: HoldingParams,
    @Body() { days }: HistoryBackfillBody,
  ): Promise<ClosingPriceResponse[]> {
    return (await this.#portfolio.backfill(holdingId, days)).map(
      (price) => new ClosingPriceResponse(price),
    );
  }
}
