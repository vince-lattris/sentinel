import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put } from '@nestjs/common';
import { Reads, Writes } from '../../platform/route-access.js';
import {
  HoldingBody,
  HoldingManualPriceResponse,
  HoldingParams,
  HoldingResponse,
  HoldingViewResponse,
  ManualPriceBody,
} from '../models/http.js';
import { PortfolioService } from '../service.js';

@Controller('holdings')
export class HoldingsController {
  readonly #portfolio: PortfolioService;

  constructor(portfolio: PortfolioService) {
    this.#portfolio = portfolio;
  }

  @Get()
  @Reads()
  async list(): Promise<HoldingViewResponse[]> {
    return (await this.#portfolio.holdings()).map((holding) => new HoldingViewResponse(holding));
  }

  @Get(':holdingId')
  @Reads()
  async get(@Param() { holdingId }: HoldingParams): Promise<HoldingViewResponse> {
    return new HoldingViewResponse(await this.#portfolio.holding(holdingId));
  }

  @Post()
  @Writes()
  async add(@Body() body: HoldingBody): Promise<HoldingResponse> {
    return new HoldingResponse(await this.#portfolio.addHolding(body));
  }

  @Put(':holdingId')
  @Writes()
  async edit(
    @Param() { holdingId }: HoldingParams,
    @Body() body: HoldingBody,
  ): Promise<HoldingResponse> {
    return new HoldingResponse(await this.#portfolio.changeHolding(holdingId, body));
  }

  @Delete(':holdingId')
  @HttpCode(204)
  @Writes()
  delete(@Param() { holdingId }: HoldingParams): Promise<void> {
    return this.#portfolio.deleteHolding(holdingId);
  }

  @Put(':holdingId/manual-price')
  @Writes()
  async setManualPrice(
    @Param() { holdingId }: HoldingParams,
    @Body() { price, currency }: ManualPriceBody,
  ): Promise<HoldingManualPriceResponse> {
    return new HoldingManualPriceResponse(
      await this.#portfolio.setManualPrice(holdingId, { amount: price, currency }),
    );
  }

  @Delete(':holdingId/manual-price')
  @Writes()
  async clearManualPrice(
    @Param() { holdingId }: HoldingParams,
  ): Promise<HoldingManualPriceResponse> {
    return new HoldingManualPriceResponse(await this.#portfolio.setManualPrice(holdingId, null));
  }
}
