import { Module } from '@nestjs/common';
import { BrokerageModule } from '../brokerage/index.js';
import { IngestModule } from '../ingest/index.js';
import { RecordsModule } from '../records/index.js';
import { SyncController } from './controllers/sync.controller.js';
import { SyncService } from './service.js';

@Module({
  imports: [IngestModule, RecordsModule, BrokerageModule],
  controllers: [SyncController],
  providers: [SyncService],
})
export class SyncModule {}
