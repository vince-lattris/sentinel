CREATE TABLE holdings (
  id INTEGER CONSTRAINT holdings_pkey PRIMARY KEY AUTOINCREMENT,
  ticker TEXT NOT NULL,
  market TEXT NOT NULL,
  portfolio TEXT NOT NULL,
  quantity TEXT NOT NULL,
  average_cost TEXT NOT NULL,
  manual_price TEXT,
  manual_currency TEXT,
  CONSTRAINT holdings_portfolio_check CHECK (portfolio IN ('personal', 'superannuation')),
  CONSTRAINT holdings_manual_price_check CHECK (
    (manual_price IS NULL AND manual_currency IS NULL)
    OR (manual_price IS NOT NULL AND manual_currency IS NOT NULL AND manual_currency GLOB '[A-Z][A-Z][A-Z]')
  )
) STRICT;

CREATE TABLE trades (
  id INTEGER CONSTRAINT trades_pkey PRIMARY KEY AUTOINCREMENT,
  holding_id INTEGER NOT NULL,
  date TEXT NOT NULL,
  kind TEXT NOT NULL,
  quantity TEXT,
  price TEXT,
  amount TEXT,
  ratio TEXT,
  average_cost TEXT,
  CONSTRAINT trades_holding_id_fkey FOREIGN KEY (holding_id) REFERENCES holdings (id) ON DELETE RESTRICT,
  CONSTRAINT trades_date_check CHECK (date(date) IS date),
  CONSTRAINT trades_kind_check CHECK (kind IN ('buy', 'sell', 'dividend', 'split', 'deposit', 'withdrawal', 'adjustment'))
) STRICT;

CREATE INDEX trades_holding_date_idx ON trades (holding_id, date, id);

CREATE TABLE prices (
  id INTEGER CONSTRAINT prices_pkey PRIMARY KEY AUTOINCREMENT,
  holding_id INTEGER NOT NULL,
  date TEXT NOT NULL,
  close TEXT NOT NULL,
  currency TEXT NOT NULL,
  CONSTRAINT prices_holding_id_fkey FOREIGN KEY (holding_id) REFERENCES holdings (id) ON DELETE CASCADE,
  CONSTRAINT prices_holding_date_key UNIQUE (holding_id, date),
  CONSTRAINT prices_date_check CHECK (date(date) IS date),
  CONSTRAINT prices_currency_check CHECK (currency GLOB '[A-Z][A-Z][A-Z]')
) STRICT;

CREATE TABLE portfolio_snapshots (
  date TEXT CONSTRAINT portfolio_snapshots_pkey PRIMARY KEY,
  total TEXT,
  personal_total TEXT,
  superannuation_total TEXT,
  CONSTRAINT portfolio_snapshots_date_check CHECK (date(date) IS date)
) STRICT;

CREATE TABLE portfolio_snapshot_holdings (
  date TEXT NOT NULL,
  holding_id INTEGER NOT NULL,
  ticker TEXT NOT NULL,
  market TEXT NOT NULL,
  portfolio TEXT NOT NULL,
  value TEXT,
  missing_code TEXT,
  missing_from TEXT,
  CONSTRAINT portfolio_snapshot_holdings_pkey PRIMARY KEY (date, holding_id),
  CONSTRAINT portfolio_snapshot_holdings_date_fkey FOREIGN KEY (date) REFERENCES portfolio_snapshots (date) ON DELETE CASCADE,
  CONSTRAINT portfolio_snapshot_holdings_portfolio_check CHECK (portfolio IN ('personal', 'superannuation'))
) STRICT;
