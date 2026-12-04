import { Module } from '@nestjs/common';
import { RecordsModule } from '../records/index.js';
import { ExportController } from './controllers/export.controller.js';
import { ExportService } from './service.js';

@Module({
  imports: [RecordsModule],
  controllers: [ExportController],
  providers: [ExportService],
})
export class ExportModule {}
