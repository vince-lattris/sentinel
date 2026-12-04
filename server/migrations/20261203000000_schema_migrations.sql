CREATE TABLE schema_migrations (
  name TEXT NOT NULL,
  checksum TEXT NOT NULL,
  applied_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  CONSTRAINT schema_migrations_pkey PRIMARY KEY (name)
) STRICT;
