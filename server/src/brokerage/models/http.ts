import { IsIn } from 'class-validator';
import { PositiveIdFromText } from '../../platform/validators.js';
import type { BrokerageAccount, Portfolio } from '../../portfolio/index.js';
import { portfolios } from '../../portfolio/index.js';

export class BrokerageAccountParams {
  @PositiveIdFromText()
  readonly id!: number;
}

export class MarkBrokerageAccountBody {
  @IsIn(portfolios)
  readonly portfolio!: Portfolio;
}

export class BrokerageAccountResponse {
  readonly id: number;
  readonly name: string;
  readonly portfolio: Portfolio | null;

  constructor(account: BrokerageAccount) {
    this.id = account.id;
    this.name = account.name;
    this.portfolio = account.portfolio;
  }
}
