CREATE TABLE categories (
  id INTEGER CONSTRAINT categories_pkey PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  colour TEXT NOT NULL,
  CONSTRAINT categories_name_check CHECK (length(trim(name)) > 0),
  CONSTRAINT categories_colour_check CHECK (colour GLOB '#[0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f]')
) STRICT;

CREATE UNIQUE INDEX categories_name_key ON categories (name COLLATE NOCASE);
