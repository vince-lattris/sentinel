import { Body, Controller, Get, Param, Put } from '@nestjs/common';
import { Reads, Writes } from '../../platform/route-access.js';
import {
  BrokerageAccountParams,
  BrokerageAccountResponse,
  MarkBrokerageAccountBody,
} from '../models/http.js';
import { BrokerageService } from '../service.js';

@Controller('brokerage-accounts')
export class BrokerageAccountsController {
  readonly #brokerage: BrokerageService;

  constructor(brokerage: BrokerageService) {
    this.#brokerage = brokerage;
  }

  @Get()
  @Reads()
  async list(): Promise<BrokerageAccountResponse[]> {
    return (await this.#brokerage.list()).map((account) => new BrokerageAccountResponse(account));
  }

  @Put(':id')
  @Writes()
  async mark(
    @Param() { id }: BrokerageAccountParams,
    @Body() { portfolio }: MarkBrokerageAccountBody,
  ): Promise<BrokerageAccountResponse> {
    return new BrokerageAccountResponse(await this.#brokerage.mark(id, portfolio));
  }
}
