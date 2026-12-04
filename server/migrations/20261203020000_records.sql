CREATE TABLE accounts (
  id INTEGER CONSTRAINT accounts_pkey PRIMARY KEY AUTOINCREMENT,
  source_id TEXT NOT NULL,
  name TEXT NOT NULL,
  institution TEXT NOT NULL,
  currency TEXT NOT NULL,
  balance_cents INTEGER,
  synced_from TEXT,
  synced_to TEXT,
  last_synced_at TEXT,
  CONSTRAINT accounts_source_id_key UNIQUE (source_id),
  CONSTRAINT accounts_currency_check CHECK (currency GLOB '[A-Z][A-Z][A-Z]'),
  CONSTRAINT accounts_synced_range_check CHECK (
    (synced_from IS NULL) = (synced_to IS NULL)
    AND (
      synced_from IS NULL
      OR (date(synced_from) IS synced_from AND date(synced_to) IS synced_to AND synced_from <= synced_to)
    )
  )
) STRICT;

CREATE TABLE transactions (
  id INTEGER CONSTRAINT transactions_pkey PRIMARY KEY AUTOINCREMENT,
  source_id TEXT NOT NULL,
  account_id INTEGER NOT NULL,
  date TEXT NOT NULL,
  description TEXT NOT NULL,
  merchant_name TEXT,
  amount_cents INTEGER NOT NULL,
  currency TEXT NOT NULL,
  category_id INTEGER,
  impact_tag TEXT,
  tax_related INTEGER NOT NULL DEFAULT 0,
  note TEXT,
  recurring_frequency TEXT,
  CONSTRAINT transactions_source_id_key UNIQUE (source_id),
  CONSTRAINT transactions_account_id_fkey FOREIGN KEY (account_id) REFERENCES accounts (id),
  CONSTRAINT transactions_category_id_fkey FOREIGN KEY (category_id) REFERENCES categories (id) ON DELETE RESTRICT,
  CONSTRAINT transactions_date_check CHECK (date(date) IS date),
  CONSTRAINT transactions_currency_check CHECK (currency GLOB '[A-Z][A-Z][A-Z]'),
  CONSTRAINT transactions_impact_tag_check CHECK (impact_tag IS NULL OR impact_tag IN ('real-in', 'real-out', 'neutral')),
  CONSTRAINT transactions_categorised_impact_check CHECK (category_id IS NULL OR impact_tag IS NOT NULL),
  CONSTRAINT transactions_tax_related_check CHECK (tax_related IN (0, 1)),
  CONSTRAINT transactions_note_check CHECK (note IS NULL OR length(note) > 0),
  CONSTRAINT transactions_recurring_frequency_check CHECK (
    recurring_frequency IS NULL
    OR recurring_frequency IN ('weekly', 'fortnightly', 'monthly', 'quarterly', 'yearly')
  )
) STRICT;

CREATE INDEX transactions_date_idx ON transactions (date, id);
CREATE INDEX transactions_account_id_idx ON transactions (account_id);
CREATE INDEX transactions_category_id_idx ON transactions (category_id);
