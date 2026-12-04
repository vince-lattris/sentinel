ALTER TABLE transactions ADD COLUMN redbark_category TEXT CONSTRAINT transactions_redbark_category_check CHECK (redbark_category IS NULL OR length(trim(redbark_category)) > 0);

CREATE TABLE preferences (
  id INTEGER CONSTRAINT preferences_pkey PRIMARY KEY,
  redbark_categories INTEGER NOT NULL DEFAULT 1,
  CONSTRAINT preferences_single_row_check CHECK (id = 1),
  CONSTRAINT preferences_redbark_categories_check CHECK (redbark_categories IN (0, 1))
) STRICT;

INSERT INTO preferences (id) VALUES (1);
