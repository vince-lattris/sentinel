import { Module } from '@nestjs/common';
import { HoldingsController } from './controllers/holdings.controller.js';
import { PortfolioController } from './controllers/portfolio.controller.js';
import { PricesController } from './controllers/prices.controller.js';
import { TradesController } from './controllers/trades.controller.js';
import { PortfolioRepository } from './repository.js';
import { PortfolioService } from './service.js';

@Module({
  providers: [PortfolioRepository, PortfolioService],
  controllers: [HoldingsController, PortfolioController, PricesController, TradesController],
  exports: [PortfolioService],
})
export class PortfolioModule {}
