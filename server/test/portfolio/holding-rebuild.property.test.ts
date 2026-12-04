import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import * as gs from '@hegeldev/hegel/generators';
import { afterEach, expect, test, vi } from 'vitest';
import { describeConfig } from '../../src/platform/config.js';
import { propertyAsync } from '../support/property.js';
import { fakeRedbark } from '../support/redbark.js';
import { withServices } from '../support/services.js';

const rebuild = '20261204060000_synced_holding_source.sql';

function migrationsBefore(directory: string): string {
  const source = describeConfig().migrationsDirectory;
  const before = join(directory, 'before');
  mkdirSync(before);
  for (const name of readdirSync(source).filter((file) => file < rebuild)) {
    copyFileSync(join(source, name), join(before, name));
  }
  return before;
}

function rows(database: DatabaseSync, sql: string): unknown[] {
  return database.prepare(sql).all();
}

const holdingRows = gs.arrays(
  gs.tuples(gs.sampledFrom(['AAPL', 'MSFT', 'IBM']), gs.integers({ minValue: 0, maxValue: 3 })),
  { minSize: 1, maxSize: 3 },
);

afterEach(() => {
  vi.unstubAllGlobals();
});

test('[R89] rebuilding holdings for an unknown cost keeps every holding, id, trade, price and link, and never reuses an id', () =>
  propertyAsync(async (tc) => {
    const drawn = tc.draw(holdingRows, 'holdings with trade counts');
    const deleteLast = tc.draw(gs.booleans(), 'delete the newest holding');
    const synced = tc.draw(gs.booleans(), 'one synced holding');
    const directory = mkdtempSync(join(tmpdir(), 'sentinel-rebuild-'));
    const databasePath = join(directory, 'sentinel.sqlite');
    try {
      await withServices(() => Promise.resolve(), {
        databasePath,
        migrationsDirectory: migrationsBefore(directory),
      });
      const old = new DatabaseSync(databasePath);
      old.exec('PRAGMA foreign_keys = ON');
      old.exec(
        "INSERT INTO brokerage_accounts (source_id, name, portfolio) VALUES ('acct_b', 'Example Broker', 'personal')",
      );
      const addHolding = old.prepare(
        "INSERT INTO holdings (ticker, market, portfolio, quantity, average_cost, currency, brokerage_account_id) VALUES (?, 'NASDAQ', 'personal', ?, '10', 'USD', ?)",
      );
      const addTrade = old.prepare(
        "INSERT INTO trades (holding_id, date, kind, quantity, price) VALUES (?, '2026-11-02', 'buy', '1', '10')",
      );
      const addPrice = old.prepare(
        "INSERT INTO prices (holding_id, date, close, currency) VALUES (?, '2026-11-03', '11', 'USD')",
      );
      const kept: { id: number; ticker: string; trades: number; synced: boolean }[] = [];
      for (const [ticker, trades] of drawn) {
        const id = Number(addHolding.run(ticker, String(trades), null).lastInsertRowid);
        for (let count = 0; count < trades; count += 1) {
          addTrade.run(id);
        }
        addPrice.run(id);
        kept.push({ id, ticker, trades, synced: false });
      }
      if (synced) {
        const id = Number(addHolding.run('MSFT', '2', 1).lastInsertRowid);
        kept.push({ id, ticker: 'MSFT', trades: 0, synced: true });
      }
      const newest = Number(addHolding.run('BHP.AX', '0', null).lastInsertRowid);
      if (deleteLast) {
        old.prepare('DELETE FROM holdings WHERE id = ?').run(newest);
      } else {
        kept.push({ id: newest, ticker: 'BHP.AX', trades: 0, synced: false });
      }
      old.close();

      await withServices(
        async (services) => {
          fakeRedbark();
          const holdings = await services.portfolio.holdings();
          expect(
            holdings
              .map(({ id, ticker, brokerageAccountId, averageCost, redbarkExchange }) => ({
                id,
                ticker,
                synced: brokerageAccountId !== null,
                averageCost,
                redbarkExchange,
              }))
              .toSorted((a, b) => a.id - b.id),
          ).toEqual(
            kept.map(({ id, ticker, synced: fromBroker }) => ({
              id,
              ticker,
              synced: fromBroker,
              averageCost: '10',
              redbarkExchange: null,
            })),
          );
          for (const { id, trades } of kept) {
            expect(await services.portfolio.trades(id)).toHaveLength(trades);
          }
          for (const { id, trades } of kept.filter(({ trades: count }) => count > 0)) {
            await expect(services.portfolio.deleteHolding(id)).rejects.toMatchObject({
              definition: { code: 'holding:has-trades' },
            });
            expect(await services.portfolio.history(id)).toHaveLength(trades > 0 ? 1 : 0);
          }
          const added = await services.portfolio.addHolding({
            ticker: 'CBA.AX',
            market: 'ASX',
            portfolio: 'personal',
            currency: 'AUD',
            heldAt: null,
            note: null,
          });
          expect(added.id).toBe(newest + 1);
        },
        { databasePath },
      );

      const after = new DatabaseSync(databasePath);
      expect(rows(after, 'PRAGMA foreign_key_check')).toEqual([]);
      expect(
        rows(after, 'SELECT DISTINCT "table" AS parent FROM pragma_foreign_key_list(\'trades\')'),
      ).toEqual([{ parent: 'holdings' }]);
      expect(
        rows(after, 'SELECT DISTINCT "table" AS parent FROM pragma_foreign_key_list(\'prices\')'),
      ).toEqual([{ parent: 'holdings' }]);
      expect(
        rows(
          after,
          "SELECT name FROM sqlite_schema WHERE name IN ('holdings_before_rebuild', 'holdings_brokerage_instrument_key') ORDER BY name",
        ),
      ).toEqual([{ name: 'holdings_brokerage_instrument_key' }]);
      after.close();
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  }));
