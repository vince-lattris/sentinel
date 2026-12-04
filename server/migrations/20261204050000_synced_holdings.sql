ALTER TABLE holdings ADD COLUMN brokerage_account_id INTEGER
  CONSTRAINT holdings_brokerage_account_id_fkey REFERENCES brokerage_accounts (id) ON DELETE RESTRICT;

CREATE UNIQUE INDEX holdings_brokerage_instrument_key
  ON holdings (brokerage_account_id, ticker, market)
  WHERE brokerage_account_id IS NOT NULL;
