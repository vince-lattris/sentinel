import { Module } from '@nestjs/common';
import { CategoriesModule } from '../categories/index.js';
import { PreferencesModule } from '../preferences/index.js';
import { AccountsController } from './controllers/accounts.controller.js';
import { TransactionsController } from './controllers/transactions.controller.js';
import { RecordsRepository } from './repository.js';
import { RecordsService } from './service.js';

@Module({
  imports: [CategoriesModule, PreferencesModule],
  controllers: [AccountsController, TransactionsController],
  providers: [RecordsRepository, RecordsService],
  exports: [RecordsService],
})
export class RecordsModule {}
