import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put } from '@nestjs/common';
import { Reads, Writes } from '../../platform/route-access.js';
import { HoldingParams, TradeBody, TradeParams, TradeResponse } from '../models/http.js';
import { PortfolioService } from '../service.js';

@Controller('holdings/:holdingId/trades')
export class TradesController {
  readonly #portfolio: PortfolioService;

  constructor(portfolio: PortfolioService) {
    this.#portfolio = portfolio;
  }

  @Get()
  @Reads()
  async list(@Param() { holdingId }: HoldingParams): Promise<TradeResponse[]> {
    return (await this.#portfolio.trades(holdingId)).map((trade) => new TradeResponse(trade));
  }

  @Post()
  @Writes()
  async add(
    @Param() { holdingId }: HoldingParams,
    @Body() body: TradeBody,
  ): Promise<TradeResponse> {
    return new TradeResponse(await this.#portfolio.addTrade(holdingId, body));
  }

  @Put(':tradeId')
  @Writes()
  async edit(
    @Param() { holdingId, tradeId }: TradeParams,
    @Body() body: TradeBody,
  ): Promise<TradeResponse> {
    return new TradeResponse(await this.#portfolio.changeTrade(holdingId, tradeId, body));
  }

  @Delete(':tradeId')
  @HttpCode(204)
  @Writes()
  delete(@Param() { holdingId, tradeId }: TradeParams): Promise<void> {
    return this.#portfolio.deleteTrade(holdingId, tradeId);
  }
}
