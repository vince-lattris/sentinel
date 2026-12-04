import { Global, Module } from '@nestjs/common';
import { bankDataToken } from '../../ports/bank-data.js';
import { brokerageDataToken } from '../../ports/brokerage-data.js';
import { RedbarkClient } from './client.js';

@Global()
@Module({
  providers: [
    RedbarkClient,
    { provide: bankDataToken, useExisting: RedbarkClient },
    { provide: brokerageDataToken, useExisting: RedbarkClient },
  ],
  exports: [bankDataToken, brokerageDataToken],
})
export class RedbarkModule {}
