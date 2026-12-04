CREATE TABLE rules (
  id INTEGER CONSTRAINT rules_pkey PRIMARY KEY AUTOINCREMENT,
  category_id INTEGER NOT NULL,
  pattern TEXT NOT NULL,
  match_mode TEXT NOT NULL,
  impact_tag TEXT NOT NULL,
  tax_related INTEGER NOT NULL,
  note TEXT,
  CONSTRAINT rules_category_id_fkey FOREIGN KEY (category_id) REFERENCES categories (id) ON DELETE RESTRICT,
  CONSTRAINT rules_pattern_check CHECK (length(pattern) > 0 AND pattern = trim(pattern)),
  CONSTRAINT rules_match_mode_check CHECK (match_mode IN ('begins-with', 'contains')),
  CONSTRAINT rules_impact_tag_check CHECK (impact_tag IN ('real-in', 'real-out', 'neutral')),
  CONSTRAINT rules_tax_related_check CHECK (tax_related IN (0, 1)),
  CONSTRAINT rules_note_check CHECK (note IS NULL OR length(note) > 0)
) STRICT;

CREATE UNIQUE INDEX rules_pattern_key ON rules (pattern COLLATE NOCASE);

CREATE INDEX rules_category_id_idx ON rules (category_id);
