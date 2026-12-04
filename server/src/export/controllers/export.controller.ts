import { Controller, Get, Header, Query } from '@nestjs/common';
import { Reads } from '../../platform/route-access.js';
import { OrderedTransactionQuery } from '../../records/index.js';
import { ExportService } from '../service.js';

@Controller('exports')
export class ExportController {
  readonly #exports: ExportService;

  constructor(exports: ExportService) {
    this.#exports = exports;
  }

  @Get('transactions.csv')
  @Reads()
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="transactions.csv"')
  transactions(@Query() query: OrderedTransactionQuery): Promise<string> {
    return this.#exports.transactionsCsv({ filter: query.toFilter(), order: query.toOrder() });
  }
}
