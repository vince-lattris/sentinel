import { Module } from '@nestjs/common';
import { ManualValuesController } from './controllers/manual-values.controller.js';
import { ManualValuesRepository } from './repository.js';
import { ManualValuesService } from './service.js';

@Module({
  controllers: [ManualValuesController],
  providers: [ManualValuesRepository, ManualValuesService],
  exports: [ManualValuesService],
})
export class ManualValuesModule {}
