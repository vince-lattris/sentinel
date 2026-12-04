import { Injectable } from '@nestjs/common';
import type { TransactionFilter, TransactionOrder } from '../records/index.js';
import { RecordsService } from '../records/index.js';
import { csvRow, toCsv } from './rules.js';

@Injectable()
export class ExportService {
  readonly #records: RecordsService;

  constructor(records: RecordsService) {
    this.#records = records;
  }

  async transactionsCsv({
    filter,
    order,
  }: {
    filter: TransactionFilter;
    order: TransactionOrder;
  }): Promise<string> {
    const accounts = new Map(
      (await this.#records.allAccounts()).map((account) => [account.id, account.name]),
    );
    const transactions = await this.#records.listAllTransactions({ filter, order });
    return toCsv(
      transactions.map((transaction) => {
        const accountName = accounts.get(transaction.accountId);
        if (accountName === undefined) {
          throw new Error(`Transaction ${transaction.id} points at a missing account`);
        }
        return csvRow({ transaction, accountName });
      }),
    );
  }
}
