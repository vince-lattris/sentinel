PRAGMA legacy_alter_table = ON;

DROP INDEX holdings_brokerage_instrument_key;

ALTER TABLE holdings RENAME TO holdings_before_rebuild;

CREATE TABLE holdings (
  id INTEGER CONSTRAINT holdings_pkey PRIMARY KEY AUTOINCREMENT,
  ticker TEXT NOT NULL,
  market TEXT NOT NULL,
  portfolio TEXT NOT NULL,
  quantity TEXT NOT NULL,
  average_cost TEXT,
  manual_price TEXT,
  manual_currency TEXT,
  currency TEXT,
  held_at TEXT,
  note TEXT,
  brokerage_account_id INTEGER,
  redbark_exchange TEXT,
  CONSTRAINT holdings_portfolio_check CHECK (portfolio IN ('personal', 'superannuation')),
  CONSTRAINT holdings_manual_price_check CHECK (
    (manual_price IS NULL AND manual_currency IS NULL)
    OR (manual_price IS NOT NULL AND manual_currency IS NOT NULL AND manual_currency GLOB '[A-Z][A-Z][A-Z]')
  ),
  CONSTRAINT holdings_currency_check CHECK (currency GLOB '[A-Z][A-Z][A-Z]'),
  CONSTRAINT holdings_held_at_check CHECK (held_at IS NULL OR (length(held_at) > 0 AND held_at = trim(held_at))),
  CONSTRAINT holdings_note_check CHECK (note IS NULL OR (length(note) > 0 AND note = trim(note))),
  CONSTRAINT holdings_brokerage_account_id_fkey FOREIGN KEY (brokerage_account_id) REFERENCES brokerage_accounts (id) ON DELETE RESTRICT,
  CONSTRAINT holdings_average_cost_check CHECK (average_cost IS NOT NULL OR brokerage_account_id IS NOT NULL),
  CONSTRAINT holdings_redbark_exchange_check CHECK (redbark_exchange IS NULL OR brokerage_account_id IS NOT NULL)
) STRICT;

INSERT INTO holdings (
  id, ticker, market, portfolio, quantity, average_cost, manual_price, manual_currency,
  currency, held_at, note, brokerage_account_id
)
SELECT
  id, ticker, market, portfolio, quantity, average_cost, manual_price, manual_currency,
  currency, held_at, note, brokerage_account_id
FROM holdings_before_rebuild;

DELETE FROM sqlite_sequence WHERE name = 'holdings';
INSERT INTO sqlite_sequence (name, seq)
SELECT 'holdings', seq FROM sqlite_sequence WHERE name = 'holdings_before_rebuild';

DROP TABLE holdings_before_rebuild;

CREATE UNIQUE INDEX holdings_brokerage_instrument_key
  ON holdings (brokerage_account_id, ticker, coalesce(redbark_exchange, market))
  WHERE brokerage_account_id IS NOT NULL;

PRAGMA legacy_alter_table = OFF;
