import { Controller, Get, HttpCode, Post } from '@nestjs/common';
import { Reads, Writes } from '../../platform/route-access.js';
import { PortfolioTotalsResponse, SnapshotResponse } from '../models/http.js';
import { PortfolioService } from '../service.js';

@Controller('portfolio')
export class PortfolioController {
  readonly #portfolio: PortfolioService;

  constructor(portfolio: PortfolioService) {
    this.#portfolio = portfolio;
  }

  @Get('totals')
  @Reads()
  async totals(): Promise<PortfolioTotalsResponse> {
    return new PortfolioTotalsResponse(await this.#portfolio.totals());
  }

  @Get('snapshots')
  @Reads()
  async snapshots(): Promise<SnapshotResponse[]> {
    return (await this.#portfolio.snapshots()).map((snapshot) => new SnapshotResponse(snapshot));
  }

  @Post('snapshots')
  @HttpCode(200)
  @Writes()
  async snapshot(): Promise<SnapshotResponse> {
    return new SnapshotResponse(await this.#portfolio.snapshot());
  }
}
