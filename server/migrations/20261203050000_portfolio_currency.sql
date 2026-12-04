ALTER TABLE holdings ADD COLUMN currency TEXT
  CONSTRAINT holdings_currency_check CHECK (currency GLOB '[A-Z][A-Z][A-Z]');

ALTER TABLE portfolio_snapshot_holdings ADD COLUMN exchange_from TEXT
  CONSTRAINT portfolio_snapshot_holdings_exchange_from_check CHECK (exchange_from GLOB '[A-Z][A-Z][A-Z]');
ALTER TABLE portfolio_snapshot_holdings ADD COLUMN exchange_rate TEXT;
ALTER TABLE portfolio_snapshot_holdings ADD COLUMN exchange_date TEXT
  CONSTRAINT portfolio_snapshot_holdings_exchange_date_check CHECK (date(exchange_date) IS exchange_date)
  CONSTRAINT portfolio_snapshot_holdings_exchange_rate_check CHECK (
    (exchange_from IS NULL AND exchange_rate IS NULL AND exchange_date IS NULL)
    OR (exchange_from IS NOT NULL AND exchange_rate IS NOT NULL AND exchange_date IS NOT NULL)
  );
