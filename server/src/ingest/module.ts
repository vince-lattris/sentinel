import { Module } from '@nestjs/common';
import { RecordsModule } from '../records/index.js';
import { RulesModule } from '../rules/index.js';
import { IngestService } from './service.js';

@Module({
  imports: [RecordsModule, RulesModule],
  providers: [IngestService],
  exports: [IngestService],
})
export class IngestModule {}
