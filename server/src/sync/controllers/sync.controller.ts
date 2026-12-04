import { Body, Controller, HttpCode, Param, Post } from '@nestjs/common';
import { Writes } from '../../platform/route-access.js';
import { RecordParams } from '../../records/index.js';
import { BackfillBody, BackfillResponse, SyncBody, SyncResponse } from '../models/http.js';
import { SyncService } from '../service.js';

@Controller()
export class SyncController {
  readonly #sync: SyncService;

  constructor(sync: SyncService) {
    this.#sync = sync;
  }

  @Post('sync')
  @HttpCode(200)
  @Writes()
  async sync(@Body() body: SyncBody): Promise<SyncResponse> {
    return new SyncResponse(await this.#sync.sync(body.days));
  }

  @Post('accounts/:id/backfill')
  @HttpCode(200)
  @Writes()
  async backfill(
    @Param() params: RecordParams,
    @Body() body: BackfillBody,
  ): Promise<BackfillResponse> {
    return new BackfillResponse(
      await this.#sync.backfill({ accountId: params.id, days: body.days, dryRun: body.dryRun }),
    );
  }
}
