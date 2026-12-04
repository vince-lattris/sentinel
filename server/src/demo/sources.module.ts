import { Global, Module } from '@nestjs/common';
import { AppError } from '../platform/app-error.js';
import type { BankDataSource } from '../ports/bank-data.js';
import { bankDataToken } from '../ports/bank-data.js';
import type { BrokerageDataSource } from '../ports/brokerage-data.js';
import { brokerageDataToken } from '../ports/brokerage-data.js';
import type { PriceSource } from '../ports/prices.js';
import { priceSourceToken } from '../ports/prices.js';
import { demoOffline } from './errors.js';

function offline(): Promise<never> {
  return Promise.reject(new AppError(demoOffline));
}

const bankData: BankDataSource = { accounts: offline, transactions: offline };
const brokerageData: BrokerageDataSource = { brokerageAccounts: offline, positions: offline };
const prices: PriceSource = {
  current: offline,
  forex: offline,
  search: offline,
  history: offline,
};

@Global()
@Module({
  providers: [
    { provide: bankDataToken, useValue: bankData },
    { provide: brokerageDataToken, useValue: brokerageData },
    { provide: priceSourceToken, useValue: prices },
  ],
  exports: [bankDataToken, brokerageDataToken, priceSourceToken],
})
export class DemoSourcesModule {}
