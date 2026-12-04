import { Module } from '@nestjs/common';
import { PortfolioModule } from '../portfolio/index.js';
import { BrokerageAccountsController } from './controllers/brokerage-accounts.controller.js';
import { BrokerageService } from './service.js';

@Module({
  imports: [PortfolioModule],
  controllers: [BrokerageAccountsController],
  providers: [BrokerageService],
  exports: [BrokerageService],
})
export class BrokerageModule {}
