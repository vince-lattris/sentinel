CREATE TABLE brokerage_accounts (
  id INTEGER CONSTRAINT brokerage_accounts_pkey PRIMARY KEY AUTOINCREMENT,
  source_id TEXT NOT NULL,
  name TEXT NOT NULL,
  portfolio TEXT,
  CONSTRAINT brokerage_accounts_source_id_key UNIQUE (source_id),
  CONSTRAINT brokerage_accounts_name_check CHECK (length(name) > 0 AND name = trim(name)),
  CONSTRAINT brokerage_accounts_portfolio_check CHECK (portfolio IS NULL OR portfolio IN ('personal', 'superannuation'))
) STRICT;
