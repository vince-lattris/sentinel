import { Injectable } from '@nestjs/common';
import { ConstraintViolation, Database } from '../database/index.js';
import { AppError } from '../platform/app-error.js';
import { platformErrors } from '../platform/errors.js';
import type { RowReader } from '../platform/row-reader.js';
import { readRows } from '../platform/row-reader.js';
import type { FilterValues, RecordDefinition, Statement, Values } from '../records/index.js';
import { deleteById, insertRecord, selectAll, selectByIds, updateByIds } from '../records/index.js';
import { holdingDefinition } from './definitions/holdings.js';
import { priceDefinition } from './definitions/prices.js';
import { tradeDefinition } from './definitions/trades.js';
import { portfolioErrors } from './errors.js';
import { exchangeRates, normalizeTrade } from './rules.js';
import type {
  BrokerageAccount,
  ClosingPrice,
  Holding,
  HoldingInput,
  ListedBrokerageAccount,
  Portfolio,
  Snapshot,
  SnapshotHolding,
  Trade,
  TradeInput,
} from './types.js';
import { baseCurrency, portfolios, tradeKinds } from './types.js';

function readHolding(row: RowReader): Holding {
  return {
    id: row.integer('id'),
    ticker: row.text('ticker'),
    market: row.text('market'),
    portfolio: row.oneOf('portfolio', portfolios),
    currency: row.textOrNull('currency'),
    quantity: row.text('quantity'),
    averageCost: row.textOrNull('averageCost'),
    manualPrice: row.textOrNull('manualPrice'),
    manualCurrency: row.textOrNull('manualCurrency'),
    heldAt: row.textOrNull('heldAt'),
    note: row.textOrNull('note'),
    brokerageAccountId: row.integerOrNull('brokerageAccountId'),
    redbarkExchange: row.textOrNull('redbarkExchange'),
  };
}

const brokerageColumns = 'id, source_id AS sourceId, name, portfolio';

function readBrokerageAccount(row: RowReader): BrokerageAccount {
  return {
    id: row.integer('id'),
    sourceId: row.text('sourceId'),
    name: row.text('name'),
    portfolio: row.oneOfOrNull('portfolio', portfolios),
  };
}

function readTrade(row: RowReader, holding: Holding): Trade {
  return normalizeTrade({
    id: row.integer('id'),
    holdingId: holding.id,
    currency: holding.currency,
    date: row.text('date'),
    kind: row.oneOf('kind', tradeKinds),
    quantity: row.textOrNull('quantity'),
    price: row.textOrNull('price'),
    amount: row.textOrNull('amount'),
    ratio: row.textOrNull('ratio'),
    averageCost: row.textOrNull('averageCost'),
  });
}

const missingCodes = [
  portfolioErrors.priceMissing.code,
  portfolioErrors.forexMissing.code,
] as const;

function readSnapshotHolding(row: RowReader): SnapshotHolding {
  const code = row.oneOfOrNull('missing_code', missingCodes);
  const from = row.textOrNull('exchange_from');
  return {
    holdingId: row.integer('holding_id'),
    ticker: row.text('ticker'),
    market: row.text('market'),
    portfolio: row.oneOf('portfolio', portfolios),
    value: row.textOrNull('value'),
    baseCurrency,
    exchangeRate:
      from === null
        ? null
        : {
            from,
            to: baseCurrency,
            rate: row.text('exchange_rate'),
            date: row.text('exchange_date'),
          },
    missing:
      code === null
        ? null
        : {
            code,
            from: row.textOrNull('missing_from'),
            to: code === portfolioErrors.forexMissing.code ? baseCurrency : null,
          },
  };
}

@Injectable()
export class PortfolioRepository {
  readonly #database: Database;

  constructor(database: Database) {
    this.#database = database;
  }

  transaction<T>(work: (repository: PortfolioRepository) => Promise<T>): Promise<T> {
    return this.#database.transaction((database) => work(new PortfolioRepository(database)));
  }

  async holdings(): Promise<Holding[]> {
    return (await this.#list(holdingDefinition, {})).map(readHolding);
  }

  async holding(id: number): Promise<Holding> {
    const [row] = await this.#rows(selectByIds(holdingDefinition, [id]));
    if (row === undefined) {
      throw new AppError(portfolioErrors.holdingNotFound, { id });
    }
    return readHolding(row);
  }

  async addHolding(input: HoldingInput): Promise<Holding> {
    const id = await this.#insert(holdingDefinition, { ...input, quantity: '0', averageCost: '0' });
    return this.holding(id);
  }

  async syncedHoldings(brokerageAccountId: number): Promise<Holding[]> {
    return (await this.#list(holdingDefinition, { brokerageAccountId })).map(readHolding);
  }

  async addSyncedHolding(values: Values): Promise<Holding> {
    return this.holding(await this.#insert(holdingDefinition, values));
  }

  async brokerageAccounts(): Promise<BrokerageAccount[]> {
    const rows = await this.#rows({
      sql: `SELECT ${brokerageColumns} FROM brokerage_accounts ORDER BY name COLLATE NOCASE, id`,
      parameters: [],
    });
    return rows.map(readBrokerageAccount);
  }

  async brokerageAccount(id: number): Promise<BrokerageAccount> {
    const [row] = await this.#rows({
      sql: `SELECT ${brokerageColumns} FROM brokerage_accounts WHERE id = ?`,
      parameters: [id],
    });
    if (row === undefined) {
      throw new AppError(portfolioErrors.brokerageAccountNotFound, { id });
    }
    return readBrokerageAccount(row);
  }

  async recordBrokerageAccount({
    sourceId,
    name,
  }: ListedBrokerageAccount): Promise<BrokerageAccount> {
    const [row] = await this.#rows({
      sql: `INSERT INTO brokerage_accounts (source_id, name) VALUES (?, ?) ON CONFLICT (source_id) DO UPDATE SET name = excluded.name RETURNING ${brokerageColumns}`,
      parameters: [sourceId, name],
    });
    if (row === undefined) {
      throw new AppError(platformErrors.serverUnexpected);
    }
    return readBrokerageAccount(row);
  }

  async markBrokerageAccount(id: number, portfolio: Portfolio): Promise<BrokerageAccount> {
    const [row] = await this.#rows({
      sql: `UPDATE brokerage_accounts SET portfolio = ? WHERE id = ? RETURNING ${brokerageColumns}`,
      parameters: [portfolio, id],
    });
    if (row === undefined) {
      throw new AppError(portfolioErrors.brokerageAccountNotFound, { id });
    }
    await this.#database.query('UPDATE holdings SET portfolio = ? WHERE brokerage_account_id = ?', [
      portfolio,
      id,
    ]);
    return readBrokerageAccount(row);
  }

  async changeHolding(id: number, patch: Values): Promise<Holding> {
    await this.#rows(updateByIds({ definition: holdingDefinition, ids: [id], patch }));
    return this.holding(id);
  }

  async deleteHolding(id: number): Promise<void> {
    try {
      const [row] = await this.#rows(deleteById(holdingDefinition, id));
      if (row === undefined) {
        throw new AppError(portfolioErrors.holdingNotFound, { id });
      }
    } catch (error) {
      if (error instanceof ConstraintViolation && error.kind === 'foreign-key') {
        throw new AppError(portfolioErrors.holdingHasTrades, { id });
      }
      throw error;
    }
  }

  async hasTrades(holdingId: number): Promise<boolean> {
    const rows = await this.#rows({
      sql: 'SELECT 1 FROM trades WHERE holding_id = ? LIMIT 1',
      parameters: [holdingId],
    });
    return rows.length > 0;
  }

  async trades(holding: Holding): Promise<Trade[]> {
    return (await this.#list(tradeDefinition, { holdingId: holding.id })).map((row) =>
      readTrade(row, holding),
    );
  }

  async trade(holding: Holding, id: number): Promise<Trade> {
    const [row] = await this.#rows(selectByIds(tradeDefinition, [id]));
    if (row === undefined || row.integer('holdingId') !== holding.id) {
      throw new AppError(portfolioErrors.tradeNotFound, { holdingId: holding.id, id });
    }
    return readTrade(row, holding);
  }

  async addTrade(holding: Holding, input: TradeInput): Promise<Trade> {
    const id = await this.#insert(tradeDefinition, { holdingId: holding.id, ...input });
    return this.trade(holding, id);
  }

  async changeTrade(holding: Holding, id: number, input: TradeInput): Promise<Trade> {
    await this.trade(holding, id);
    await this.#rows(updateByIds({ definition: tradeDefinition, ids: [id], patch: { ...input } }));
    return this.trade(holding, id);
  }

  async deleteTrade(holding: Holding, id: number): Promise<void> {
    await this.trade(holding, id);
    await this.#rows(deleteById(tradeDefinition, id));
  }

  async history(holdingId: number): Promise<ClosingPrice[]> {
    return (await this.#list(priceDefinition, { holdingId })).map((row) => ({
      date: row.text('date'),
      close: row.text('close'),
      currency: row.text('currency'),
    }));
  }

  async saveHistory(holdingId: number, prices: readonly ClosingPrice[]): Promise<void> {
    if (prices.length === 0) {
      return;
    }
    const dates = prices.map(({ date }) => date).toSorted();
    const existing = new Map(
      (await this.#list(priceDefinition, { holdingId, from: dates[0], to: dates.at(-1) })).map(
        (row) => [row.text('date'), row.integer('id')],
      ),
    );
    for (const { date, close, currency } of prices) {
      const id = existing.get(date);
      if (id === undefined) {
        existing.set(
          date,
          await this.#insert(priceDefinition, { holdingId, date, close, currency }),
        );
      } else {
        await this.#rows(
          updateByIds({ definition: priceDefinition, ids: [id], patch: { close, currency } }),
        );
      }
    }
  }

  async saveSnapshot(snapshot: Snapshot): Promise<void> {
    await this.#database.query('DELETE FROM portfolio_snapshots WHERE date = ?', [snapshot.date]);
    await this.#database.query(
      'INSERT INTO portfolio_snapshots (date, total, personal_total, superannuation_total) VALUES (?, ?, ?, ?)',
      [snapshot.date, snapshot.total, snapshot.personal, snapshot.superannuation],
    );
    for (const holding of snapshot.holdings) {
      await this.#database.query(
        'INSERT INTO portfolio_snapshot_holdings (date, holding_id, ticker, market, portfolio, value, missing_code, missing_from, exchange_from, exchange_rate, exchange_date) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [
          snapshot.date,
          holding.holdingId,
          holding.ticker,
          holding.market,
          holding.portfolio,
          holding.value,
          holding.missing?.code ?? null,
          holding.missing?.from ?? null,
          holding.exchangeRate?.from ?? null,
          holding.exchangeRate?.rate ?? null,
          holding.exchangeRate?.date ?? null,
        ],
      );
    }
  }

  async snapshots(): Promise<Snapshot[]> {
    const holdings = new Map<string, SnapshotHolding[]>();
    const rows = readRows(
      await this.#database.query(
        'SELECT * FROM portfolio_snapshot_holdings ORDER BY date, ticker, holding_id',
      ),
    );
    for (const row of rows) {
      const date = row.text('date');
      const list = holdings.get(date) ?? [];
      list.push(readSnapshotHolding(row));
      holdings.set(date, list);
    }
    return readRows(
      await this.#database.query('SELECT * FROM portfolio_snapshots ORDER BY date DESC'),
    ).map((row) => {
      const date = row.text('date');
      const entries = holdings.get(date) ?? [];
      return {
        date,
        total: row.textOrNull('total'),
        personal: row.textOrNull('personal_total'),
        superannuation: row.textOrNull('superannuation_total'),
        baseCurrency,
        exchangeRates: exchangeRates(entries),
        holdings: entries,
      };
    });
  }

  #list(definition: RecordDefinition, filters: FilterValues): Promise<RowReader[]> {
    return this.#rows(selectAll(definition, { ...definition.order.default, filters }));
  }

  async #insert(definition: RecordDefinition, values: Values): Promise<number> {
    const [row] = await this.#rows(insertRecord(definition, values));
    if (row === undefined) {
      throw new AppError(platformErrors.serverUnexpected);
    }
    return row.integer('id');
  }

  async #rows({ sql, parameters }: Statement): Promise<RowReader[]> {
    return readRows(await this.#database.query(sql, parameters));
  }
}
