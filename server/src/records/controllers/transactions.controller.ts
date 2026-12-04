import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put, Query } from '@nestjs/common';
import { PageResponse } from '../../platform/page.js';
import { Reads, Writes } from '../../platform/route-access.js';
import {
  CategoriseBody,
  ListTransactionsQuery,
  MerchantGroupResponse,
  NoteBody,
  RecordParams,
  RecurringBody,
  TransactionResponse,
  UncategorisedMerchantsQuery,
} from '../models/http.js';
import { RecordsService } from '../service.js';

@Controller('transactions')
export class TransactionsController {
  readonly #records: RecordsService;

  constructor(records: RecordsService) {
    this.#records = records;
  }

  @Get()
  @Reads()
  async list(@Query() query: ListTransactionsQuery): Promise<PageResponse<TransactionResponse>> {
    const page = await this.#records.listTransactions({
      filter: query.toFilter(),
      order: query.toOrder(),
      request: query.toPageRequest(),
    });
    return new PageResponse({
      ...page,
      items: page.items.map((transaction) => new TransactionResponse(transaction)),
    });
  }

  @Get('uncategorised-merchants')
  @Reads()
  async uncategorisedMerchants(
    @Query() query: UncategorisedMerchantsQuery,
  ): Promise<PageResponse<MerchantGroupResponse>> {
    const page = await this.#records.uncategorisedMerchants({
      sort: query.sort,
      request: query.toPageRequest(),
    });
    return new PageResponse({
      ...page,
      items: page.items.map((group) => new MerchantGroupResponse(group)),
    });
  }

  @Post('categorise')
  @Writes()
  @HttpCode(200)
  async categorise(@Body() body: CategoriseBody): Promise<TransactionResponse[]> {
    const transactions = await this.#records.categorise({
      ids: body.transactionIds,
      categorisation: {
        categoryId: body.categoryId,
        impactTag: body.impactTag,
        taxRelated: body.taxRelated,
      },
    });
    return transactions.map((transaction) => new TransactionResponse(transaction));
  }

  @Get(':id')
  @Reads()
  async get(@Param() params: RecordParams): Promise<TransactionResponse> {
    return new TransactionResponse(await this.#records.getTransaction(params.id));
  }

  @Put(':id/note')
  @Writes()
  async setNote(
    @Param() params: RecordParams,
    @Body() body: NoteBody,
  ): Promise<TransactionResponse> {
    return new TransactionResponse(await this.#records.setNote({ id: params.id, note: body.note }));
  }

  @Put(':id/recurring')
  @Writes()
  async setRecurring(
    @Param() params: RecordParams,
    @Body() body: RecurringBody,
  ): Promise<TransactionResponse> {
    return new TransactionResponse(
      await this.#records.setRecurring({ id: params.id, frequency: body.frequency }),
    );
  }

  @Delete(':id/recurring')
  @Writes()
  async clearRecurring(@Param() params: RecordParams): Promise<TransactionResponse> {
    return new TransactionResponse(
      await this.#records.setRecurring({ id: params.id, frequency: null }),
    );
  }
}
