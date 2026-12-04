import { Controller, Get, Param, Query } from '@nestjs/common';
import { PageQuery, PageResponse } from '../../platform/page.js';
import { Reads } from '../../platform/route-access.js';
import { AccountResponse, RecordParams } from '../models/http.js';
import { RecordsService } from '../service.js';

@Controller('accounts')
export class AccountsController {
  readonly #records: RecordsService;

  constructor(records: RecordsService) {
    this.#records = records;
  }

  @Get()
  @Reads()
  async list(@Query() query: PageQuery): Promise<PageResponse<AccountResponse>> {
    const page = await this.#records.listAccounts(query.toPageRequest());
    return new PageResponse({
      ...page,
      items: page.items.map((account) => new AccountResponse(account)),
    });
  }

  @Get(':id')
  @Reads()
  async get(@Param() params: RecordParams): Promise<AccountResponse> {
    return new AccountResponse(await this.#records.getAccount(params.id));
  }
}
