CREATE TABLE manual_values (
  id INTEGER CONSTRAINT manual_values_pkey PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  kind TEXT NOT NULL,
  value TEXT NOT NULL,
  currency TEXT NOT NULL,
  valued_on TEXT NOT NULL,
  note TEXT,
  CONSTRAINT manual_values_name_check CHECK (length(trim(name)) > 0 AND name = trim(name)),
  CONSTRAINT manual_values_kind_check CHECK (kind IN ('asset', 'debt')),
  CONSTRAINT manual_values_value_check CHECK (value GLOB '[0-9]*' AND value NOT GLOB '*[^0-9.]*'),
  CONSTRAINT manual_values_currency_check CHECK (currency GLOB '[A-Z][A-Z][A-Z]'),
  CONSTRAINT manual_values_valued_on_check CHECK (date(valued_on) IS valued_on),
  CONSTRAINT manual_values_note_check CHECK (note IS NULL OR length(note) > 0)
) STRICT;
