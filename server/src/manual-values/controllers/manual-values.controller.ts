import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put } from '@nestjs/common';
import { Reads, Writes } from '../../platform/route-access.js';
import { ManualValueParams, ManualValueResponse, SaveManualValueBody } from '../models/http.js';
import { ManualValuesService } from '../service.js';

@Controller('assets-and-debts')
export class ManualValuesController {
  readonly #values: ManualValuesService;

  constructor(values: ManualValuesService) {
    this.#values = values;
  }

  @Get()
  @Reads()
  async list(): Promise<ManualValueResponse[]> {
    return (await this.#values.list()).map((value) => new ManualValueResponse(value));
  }

  @Get(':id')
  @Reads()
  async get(@Param() params: ManualValueParams): Promise<ManualValueResponse> {
    return new ManualValueResponse(await this.#values.get(params.id));
  }

  @Post()
  @Writes()
  async create(@Body() body: SaveManualValueBody): Promise<ManualValueResponse> {
    return new ManualValueResponse(await this.#values.create(body));
  }

  @Put(':id')
  @Writes()
  async update(
    @Param() params: ManualValueParams,
    @Body() body: SaveManualValueBody,
  ): Promise<ManualValueResponse> {
    return new ManualValueResponse(await this.#values.update({ id: params.id, input: body }));
  }

  @Delete(':id')
  @Writes()
  @HttpCode(204)
  remove(@Param() params: ManualValueParams): Promise<void> {
    return this.#values.remove(params.id);
  }
}
