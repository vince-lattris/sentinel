import { Module } from '@nestjs/common';
import { CategoriesModule } from '../categories/index.js';
import { RecordsModule } from '../records/index.js';
import { RulesController } from './controllers/rules.controller.js';
import { RulesRepository } from './repository.js';
import { RulesService } from './service.js';

@Module({
  imports: [CategoriesModule, RecordsModule],
  controllers: [RulesController],
  providers: [RulesRepository, RulesService],
  exports: [RulesService],
})
export class RulesModule {}
