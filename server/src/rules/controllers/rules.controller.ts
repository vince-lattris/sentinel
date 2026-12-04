import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put, Query } from '@nestjs/common';
import { PageResponse } from '../../platform/page.js';
import { Reads, Writes } from '../../platform/route-access.js';
import { TransactionResponse } from '../../records/index.js';
import {
  ApplyRuleBody,
  PreviewRuleQuery,
  RuleApplicationResponse,
  RuleParams,
  RuleResponse,
  SaveRuleBody,
} from '../models/http.js';
import { RulesService } from '../service.js';

@Controller('rules')
export class RulesController {
  readonly #rules: RulesService;

  constructor(rules: RulesService) {
    this.#rules = rules;
  }

  @Get()
  @Reads()
  async list(): Promise<RuleResponse[]> {
    const rules = await this.#rules.list();
    return rules.map((rule) => new RuleResponse(rule));
  }

  @Get('preview')
  @Reads()
  async preview(@Query() query: PreviewRuleQuery): Promise<PageResponse<TransactionResponse>> {
    const page = await this.#rules.preview({
      pattern: query.toPattern(),
      request: query.toPageRequest(),
    });
    return new PageResponse({
      ...page,
      items: page.items.map((transaction) => new TransactionResponse(transaction)),
    });
  }

  @Post()
  @Writes()
  async create(@Body() body: SaveRuleBody): Promise<RuleResponse> {
    return new RuleResponse(await this.#rules.create(body.toInput()));
  }

  @Put(':id')
  @Writes()
  async update(@Param() params: RuleParams, @Body() body: SaveRuleBody): Promise<RuleResponse> {
    return new RuleResponse(await this.#rules.update({ id: params.id, input: body.toInput() }));
  }

  @Delete(':id')
  @Writes()
  @HttpCode(204)
  remove(@Param() params: RuleParams): Promise<void> {
    return this.#rules.remove(params.id);
  }

  @Post(':id/apply')
  @Writes()
  @HttpCode(200)
  async apply(
    @Param() params: RuleParams,
    @Body() body: ApplyRuleBody,
  ): Promise<RuleApplicationResponse> {
    return new RuleApplicationResponse(
      await this.#rules.apply({ id: params.id, excludedIds: body.excluded() }),
    );
  }
}
