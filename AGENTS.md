# Sentinel local API

Base URL `http://127.0.0.1:4310/api`. Every non-GET request below takes `Content-Type: application/json` and a JSON body. Use `{}` when there are no fields, including for DELETE.

IDs are positive safe integers. Dates are `YYYY-MM-DD` and `lastSyncedAt` is a UTC ISO timestamp. Bank amounts are signed integer cents with a `currency` field. Portfolio amounts and quantities use exact decimal strings. `currency` applies to `averageCost` on holdings and to monetary trade fields. `manualCurrency` applies to `manualPrice`, and `baseCurrency` (`AUD`) applies to values and totals. Price and close replies carry their own `currency`. Currency codes are ISO 4217.

Errors have `{code, message, statusCode, detail?}`. Common errors are 400 `request:invalid` (validation may include `detail.fields`), 403 `host:not-allowed` or `request:cross-origin`, 404 `route:not-found`, 413 `request:too-large` (100 kB JSON limit), 415 `request:not-json`, and 500 `server:unexpected` (may include `detail.errorId`). The tables give additional errors.

Read [the gotchas](docs/guides/gotchas.md) first. They cover what this API can't tell you: which market code to use, and what counts as cash, debt and spending.

## Reads

All reads return 200. Paged reads return `Page<T> = {items: T[], total, page, pageSize}`. `page` starts at 1. `pageSize` is 1–500 and defaults to 50 (100 for accounts).

### Accounts and transactions

| Method and path                             | Query                                     | Reply                                                 | Additional errors      |
| ------------------------------------------- | ----------------------------------------- | ----------------------------------------------------- | ---------------------- |
| `GET /accounts`                             | Paging                                    | `Page<Account>`                                       |                        |
| `GET /accounts/:id`                         |                                           | `Account`                                             | 404 `record:not-found` |
| `GET /transactions`                         | Transaction filters, sorting, paging      | `Page<Transaction>`                                   |                        |
| `GET /transactions/:id`                     |                                           | `Transaction`                                         | 404 `record:not-found` |
| `GET /transactions/uncategorised-merchants` | Paging, `sort=count` (default) or `spend` | `Page<MerchantGroup>`                                 |                        |
| `GET /exports/transactions.csv`             | Transaction filters and sorting           | `text/csv` attachment `transactions.csv`, all matches |                        |
| `GET /preferences`                          |                                           | `Preferences`                                         |                        |

Optional transaction filters are `from` and `to` (inclusive dates), `accountId`, `search` (description substring, max 200 characters), `impactTag`, `categorised` (`true` or `false`), `categoryId`, and `taxRelated` (`true` or `false`). Sorting takes `sort=date` or `amount` and `direction=asc` or `desc` (default `date`, `desc`). `impactTag` is `real-in`, `real-out`, or `neutral`. Recurring frequencies are `weekly`, `fortnightly`, `monthly`, `quarterly`, and `yearly`.

- `Account = {id, name, institution, currency, type, accountNumber, nickname, balanceCents, syncedRange, lastSyncedAt}`. Every field from `type` onward can be `null`. `syncedRange` has `{from, to}`.
  - `type` is the account type as Redbark reports it, such as `transaction`, `credit-card` or `loan`. It is `null` until the account's next sync.
  - `accountNumber` is masked to its last four digits, like `xxxx1234`.
  - `nickname` is the name the user gave the account in Redbark.
  - Several accounts can share a `name`. Tell them apart by `nickname` or `accountNumber`.
- `Transaction = {id, accountId, date, description, merchantName, amountCents, currency, category, redbarkCategory, impactTag, taxRelated, note, recurringFrequency}`. `merchantName`, `category`, `redbarkCategory`, `impactTag`, `note`, and `recurringFrequency` can be `null`. `category` is a `Category` and `taxRelated` is boolean.
  - `category` is the user's own: set by hand or by a rule.
  - `redbarkCategory` is Redbark's top-level category name for the transaction, such as `Food and drink`. It is shown only while `category` is `null` and `Preferences.redbarkCategories` is `true`. It has no impact tag.
  - A transaction with only a `redbarkCategory` counts as uncategorised, for the `categorised` filter and the merchant review.
- `Preferences = {redbarkCategories}`. `redbarkCategories` is boolean and starts `true`.
- `MerchantGroup = {merchantName, currency, count, spendCents}`. `merchantName` can be `null`. Spend counts outflows as positive cents.
- CSV columns are `Date,Account,Description,Merchant,Amount,Currency,Category,Impact tag,Tax related`. `Amount` is in major units with two decimal places. Unclassified rows show `Uncategorised` and `Untagged`. The tax column is `Yes` or `No`.

### Categories and rules

| Method and path      | Query                      | Reply                                               |
| -------------------- | -------------------------- | --------------------------------------------------- |
| `GET /categories`    |                            | `Category[]`                                        |
| `GET /rules`         |                            | `Rule[]`                                            |
| `GET /rules/preview` | `pattern`, `match`, paging | `Page<Transaction>` with the match count in `total` |

`Category = {id, name, colour}`. `Rule = {id, category, pattern, match, impactTag, taxRelated, note}`. The rule's `category` is a `Category` and `note` can be `null`. The `pattern` is nonblank, at most 200 characters. `match` is `begins-with` or `contains`. Rule matching trims surrounding whitespace and ignores case.

### Holdings, trades, prices and portfolio

| Method and path                          | Query                                               | Reply                                                         | Additional errors       |
| ---------------------------------------- | --------------------------------------------------- | ------------------------------------------------------------- | ----------------------- |
| `GET /holdings`                          |                                                     | `HoldingView[]`                                               |                         |
| `GET /holdings/:holdingId`               |                                                     | `HoldingView`                                                 | 404 `holding:not-found` |
| `GET /holdings/:holdingId/trades`        |                                                     | `Trade[]`                                                     | 404 `holding:not-found` |
| `GET /holdings/:holdingId/price-history` |                                                     | `Close[]`                                                     | 404 `holding:not-found` |
| `GET /prices/search`                     | `query` (1–100 characters after trimming), `market` | `{ticker, market, name}[]`                                    | Yahoo errors below      |
| `GET /portfolio/totals`                  |                                                     | `Totals` plus `missing: {holdingId, name, reason: Missing}[]` |                         |
| `GET /portfolio/snapshots`               |                                                     | `Snapshot[]`                                                  |                         |
| `GET /brokerage-accounts`                |                                                     | `BrokerageAccount[]`                                          |                         |

- `Holding = {id, ticker, market, portfolio, currency, quantity, averageCost, manualPrice, manualCurrency, heldAt, note, brokerageAccountId, redbarkExchange}`. `portfolio` is `personal` or `superannuation`. `currency`, `averageCost`, `manualPrice`, `manualCurrency`, `heldAt`, `note`, `brokerageAccountId`, and `redbarkExchange` can be `null`. `heldAt` names where the holding is held, such as a broker, a super fund or a hardware wallet. The same ticker can be held in several places as separate holdings.
  - `brokerageAccountId` is `null` for a holding the user entered by hand. Its `quantity` and `averageCost` come from its trades.
  - Otherwise it is the `BrokerageAccount` a sync brought the holding in from. Redbark sets its `quantity` and `averageCost`, and it has no trades. `averageCost` is `null` when Redbark gives none: the cost is unknown, not zero. Its `heldAt` is the account's name, cut to 80 characters, and its `portfolio` is the account's.
  - A synced holding's `ticker` is Yahoo's symbol, with the exchange suffix where Yahoo uses one, such as `BHP.AX` on `ASX`.
  - `redbarkExchange` is set only on a synced holding whose exchange Sentinel doesn't recognise: Redbark's exchange code, or `UNKNOWN` when Redbark gave none. Such a holding may not price until its `market` is Yahoo's code; its `market` can be changed, and later syncs keep it.
  - A synced holding Redbark no longer lists stays, with `quantity` and `averageCost` of `0`. A deleted synced holding comes back at the next sync while Redbark still lists it.
- `BrokerageAccount = {id, name, portfolio}`. A Redbark brokerage account, listed from the first sync that sees it. `portfolio` is `personal`, `superannuation`, or `null` until the user marks it; a sync brings in no holdings from an unmarked account.
- A holding with a `quantity` of `0` is left out of snapshots and price refreshes, so it never blocks a snapshot.
- `HoldingView` adds `manualPriceInUse` (boolean) and `{currentPrice: Price | null, value: string | null, baseCurrency, exchangeRate: Rate | null, missing: Missing | null}` to `Holding`.
- `Trade = {id, holdingId, date, kind, currency, quantity, price, amount, ratio, averageCost}`. Fields from `currency` onward can be `null`.
- `Price = {price, currency, source, date}`. `source` is `yahoo` or `manual`. `date` is `null` for a manual price. `Close = {date, close, currency}`. `Rate = {from, to, rate, date}`, with currency codes in `from` and `to`.
- `Totals = {total, personal, superannuation, baseCurrency, exchangeRates: Rate[]}`. A total is `null` when a holding in it has an unknown value. `Missing = {code, from, to}` has `price:missing` (both currencies `null`) or `forex:missing` (the two currency codes).
- `Snapshot` adds `date` and `holdings: {holdingId, ticker, market, portfolio, value, baseCurrency, exchangeRate, missing}[]` to `Totals`. The holding fields `value`, `exchangeRate`, and `missing` are nullable as in `HoldingView`.

Yahoo errors are 404 `yahoo:not-found`, 429 `yahoo:rate-limited`, 502 `yahoo:invalid-response`, and 503 `yahoo:unavailable`. The demo returns 503 `demo:offline` for ticker searches, bank sync, and backfills for existing accounts or holdings.

### Assets and debts

| Method and path             | Reply           | Additional errors            |
| --------------------------- | --------------- | ---------------------------- |
| `GET /assets-and-debts`     | `ManualValue[]` |                              |
| `GET /assets-and-debts/:id` | `ManualValue`   | 404 `manual-value:not-found` |

`ManualValue = {id, name, kind, value, currency, valuedOn, note}`. These are things with no market price, valued by the user, such as a home, a car or a car loan. `kind` is `asset` or `debt`. `value` is a nonnegative decimal string in `currency`; a debt's `value` is the amount owed. `valuedOn` is the date the user set the value. `note` can be `null`. The list is ordered by kind, then name.

### Runway data

- Cash and bank debts: `GET /accounts`.
- Spending and income: `GET /transactions`.
- Holdings and super: `GET /portfolio/totals`.
- Assets and debts valued by hand: `GET /assets-and-debts`.

## Writes

### Transactions

| Method and path                      | JSON body                                                                                             | Reply               | Additional errors                                    |
| ------------------------------------ | ----------------------------------------------------------------------------------------------------- | ------------------- | ---------------------------------------------------- |
| `POST /transactions/categorise`      | `{transactionIds, categoryId, impactTag, taxRelated}`. 1–1,000 transaction IDs and a boolean tax flag | 200 `Transaction[]` | 400 `record:ids-unknown`, `record:reference-unknown` |
| `PUT /transactions/:id/note`         | `{note}` (string, max 2,000 characters, blank clears it)                                              | 200 `Transaction`   | 404 `record:not-found`                               |
| `PUT /transactions/:id/recurring`    | `{frequency}`                                                                                         | 200 `Transaction`   | 404 `record:not-found`                               |
| `DELETE /transactions/:id/recurring` | `{}`                                                                                                  | 200 `Transaction`   | 404 `record:not-found`                               |

### Categories and rules

`CategoryInput = {name, colour}`. `name` is nonblank, max 80 characters. `colour` is `#RRGGBB`. `RuleInput = {categoryId, pattern, match, impactTag, taxRelated, note?}`. `taxRelated` is boolean and `note` is a string up to 2,000 characters or `null`.

| Method and path          | JSON body                                                   | Reply                        | Additional errors                                                           |
| ------------------------ | ----------------------------------------------------------- | ---------------------------- | --------------------------------------------------------------------------- |
| `POST /categories`       | `CategoryInput`                                             | 201 `Category`               | 409 `category:name-taken`                                                   |
| `PUT /categories/:id`    | `CategoryInput`                                             | 200 `Category`               | 404 `category:not-found`, 409 `category:name-taken`                         |
| `DELETE /categories/:id` | `{}`                                                        | 204 empty                    | 404 `category:not-found`, 409 `category:in-use`                             |
| `POST /rules`            | `RuleInput`                                                 | 201 `Rule`                   | 400 `rule:category-unknown`, 409 `rule:pattern-taken`                       |
| `PUT /rules/:id`         | `RuleInput`                                                 | 200 `Rule`                   | 400 `rule:category-unknown`, 404 `rule:not-found`, 409 `rule:pattern-taken` |
| `DELETE /rules/:id`      | `{}`                                                        | 204 empty                    | 404 `rule:not-found`                                                        |
| `POST /rules/:id/apply`  | `{excludeTransactionIds?}` (up to 10,000 IDs, default `[]`) | 200 `{ruleId, appliedCount}` | 404 `rule:not-found`                                                        |

### Preferences

| Method and path    | JSON body                       | Reply             |
| ------------------ | ------------------------------- | ----------------- |
| `PUT /preferences` | `{redbarkCategories}` (boolean) | 200 `Preferences` |

Setting `redbarkCategories` to `false` hides every `redbarkCategory` at once, so only the user's own categories and rules apply. Setting it back to `true` shows them again at once. Neither changes the user's categories.

### Bank sync

| Method and path               | JSON body                           | Reply                               | Additional errors                                                         |
| ----------------------------- | ----------------------------------- | ----------------------------------- | ------------------------------------------------------------------------- |
| `POST /sync`                  | `{days?}` (default 30)              | 200 `Sync`                          | Bank errors below                                                         |
| `POST /accounts/:id/backfill` | `{days, dryRun}` (boolean `dryRun`) | 200 `Sync` plus `range: {from, to}` | Bank errors below, 404 `record:not-found`, 422 `sync:account-unavailable` |

`days` is an integer from 1 to 2,555, including today. `Sync = {accounts, skippedAccounts, transactionsAdded, transactionsUpdated, transactionsCategorised, holdingsSynced, skippedHoldings, unknownMarkets}`. `accounts` is a count of banking accounts. A dry run returns counts without saving the data.

- `POST /sync` also brings in holdings from each marked brokerage account. A brokerage problem never fails the sync: the account is listed in `skippedAccounts` and banking still syncs. `holdingsSynced` counts the holdings brought in. A backfill never syncs holdings, so its holding fields are `0` and empty.
- `skippedAccounts` contains `{name, reason}`:

  | `reason`          | Meaning                                                                                             |
  | ----------------- | --------------------------------------------------------------------------------------------------- |
  | `not-banking`     | Redbark lists the account as neither banking nor brokerage.                                         |
  | `unavailable`     | Redbark reports the account unavailable. Its saved data stays as it was.                            |
  | `portfolio-unset` | A brokerage account the user has not marked. Its holdings are not brought in.                       |
  | `plan-required`   | A brokerage account whose holdings need Redbark's Professional plan. Banking synced.                |
  | `brokerage-error` | Redbark failed or answered unexpectedly for this brokerage account. Its holdings stay as they were. |
  | `not-listed`      | A brokerage account Sentinel knows that Redbark no longer lists. Its holdings stay as they were.    |

- `skippedHoldings` contains `{account, count}` for each brokerage account with holding rows Sentinel couldn't read, such as a row with no symbol or a cash line. The rest of the account still syncs.
- `unknownMarkets` contains `{account, ticker, market}` for each synced holding still on its `redbarkExchange`. It may not get a Yahoo price until its `market` is set.

Bank errors are 400 `redbark:key-missing`, 401 `redbark:key-refused`, 403 `redbark:access-denied`, 422 `redbark:truncated` or `ingest:invalid-bank-data`, 429 `redbark:rate-limited`, 502 `redbark:invalid-response`, and 503 `redbark:unavailable` or `demo:offline`.

### Holdings, trades, prices and portfolio

`HoldingInput = {ticker, market, portfolio, currency, heldAt?, note?}`. Ticker and market are trimmed and uppercased, up to 64 characters. `heldAt` (max 80 characters) and `note` (max 2,000) are strings or `null`; they are stored trimmed, and blank becomes `null`. A `PUT` replaces both, so send them again to keep them. Ticker matches `^[A-Z0-9^][A-Z0-9.^=+/_-]{0,63}$`, market matches `^[A-Z0-9][A-Z0-9 ._-]{0,63}$`. Trade and manual price inputs take decimal strings of up to eight fractional digits, without exponents.

`TradeInput` has `date`, `kind`, and these fields by kind. The other trade fields can be omitted or `null`. Prices, quantities, amounts, and average costs must be nonnegative. A split ratio must be positive. Trade money uses the holding's currency.

| `kind`               | Fields                             |
| -------------------- | ---------------------------------- |
| `buy`, `deposit`     | `quantity`, `price`                |
| `sell`, `withdrawal` | `quantity`                         |
| `dividend`           | `amount`                           |
| `split`              | `ratio`                            |
| `adjustment`         | `quantity`, optional `averageCost` |

| Method and path                                    | JSON body                                         | Reply                                 | Additional errors                                                                                 |
| -------------------------------------------------- | ------------------------------------------------- | ------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `POST /holdings`                                   | `HoldingInput`                                    | 201 `Holding`                         |                                                                                                   |
| `PUT /holdings/:holdingId`                         | `HoldingInput`                                    | 200 `Holding`                         | 404 `holding:not-found`, 409 `holding:currency-locked` or `holding:synced`                        |
| `DELETE /holdings/:holdingId`                      | `{}`                                              | 204 empty                             | 404 `holding:not-found`, 409 `holding:has-trades`                                                 |
| `PUT /holdings/:holdingId/manual-price`            | `{price, currency}` (`price` must be nonnegative) | 200 `Holding` plus `manualPriceInUse` | 404 `holding:not-found`                                                                           |
| `DELETE /holdings/:holdingId/manual-price`         | `{}`                                              | 200 `Holding` plus `manualPriceInUse` | 404 `holding:not-found`                                                                           |
| `POST /holdings/:holdingId/trades`                 | `TradeInput`                                      | 201 `Trade`                           | Trade save errors below                                                                           |
| `PUT /holdings/:holdingId/trades/:tradeId`         | `TradeInput`                                      | 200 `Trade`                           | Trade save errors below, 404 `trade:not-found`                                                    |
| `DELETE /holdings/:holdingId/trades/:tradeId`      | `{}`                                              | 204 empty                             | 404 `holding:not-found` or `trade:not-found`, 409 `holding:synced`, 422 `trade:negative-quantity` |
| `PUT /brokerage-accounts/:id`                      | `{portfolio}`                                     | 200 `BrokerageAccount`                | 404 `brokerage-account:not-found`                                                                 |
| `POST /holdings/:holdingId/price-history/backfill` | `{days}` (integer 1–2,555)                        | 200 `Close[]`                         | 404 `holding:not-found`, Yahoo errors above                                                       |
| `POST /prices/refresh`                             | `{}`                                              | 200 `Refresh`                         |                                                                                                   |
| `POST /portfolio/snapshots`                        | `{}`                                              | 200 `Snapshot`                        |                                                                                                   |

Trade save errors are 400 `trade:invalid`, 404 `holding:not-found`, 409 `holding:currency-missing` or `holding:synced`, and 422 `trade:negative-quantity`.

A synced holding answers 409 `holding:synced` to any trade, and to a `PUT /holdings/:holdingId` that changes its `ticker`, `currency`, or `portfolio`. A `PUT` keeps its `heldAt`, and its `market` unless it has a `redbarkExchange`, whatever the body says. Its `note` and manual price can change, and it can be deleted.

`PUT /brokerage-accounts/:id` marks the account `personal` or `superannuation`. Its synced holdings move to that portfolio at once.

`Refresh = {updated, manual, unpriceable, snapshot, snapshotSkipped}`. `updated` and `manual` contain `{holdingId, name, price: Price}`. `unpriceable` contains `{holdingId, name, code}` with a price source error or `price:missing`. `snapshot` is a `Snapshot` or `null`. `snapshotSkipped` is `price:missing` or `null`.

### Assets and debts

`ManualValueInput = {name, kind, value, currency, valuedOn, note?}`. `name` is nonblank, max 80 characters, and is stored trimmed. `value` is a nonnegative decimal string with up to eight places, stored in its shortest form (`0007.50` becomes `7.5`); a negative value is refused with 400 `request:invalid`. `currency` is stored trimmed and uppercased. `valuedOn` is a date. `note` is a string up to 2,000 characters or `null`; it is stored trimmed, and a blank note becomes `null`.

| Method and path                | JSON body          | Reply             | Additional errors            |
| ------------------------------ | ------------------ | ----------------- | ---------------------------- |
| `POST /assets-and-debts`       | `ManualValueInput` | 201 `ManualValue` |                              |
| `PUT /assets-and-debts/:id`    | `ManualValueInput` | 200 `ManualValue` | 404 `manual-value:not-found` |
| `DELETE /assets-and-debts/:id` | `{}`               | 204 empty         | 404 `manual-value:not-found` |
