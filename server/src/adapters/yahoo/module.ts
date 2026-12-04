import { Global, Module } from '@nestjs/common';
import { priceSourceToken } from '../../ports/prices.js';
import { YahooClient } from './client.js';

@Global()
@Module({
  providers: [{ provide: priceSourceToken, useClass: YahooClient }],
  exports: [priceSourceToken],
})
export class YahooModule {}
