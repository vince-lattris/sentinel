ALTER TABLE holdings ADD COLUMN held_at TEXT
  CONSTRAINT holdings_held_at_check CHECK (held_at IS NULL OR (length(held_at) > 0 AND held_at = trim(held_at)));

ALTER TABLE holdings ADD COLUMN note TEXT
  CONSTRAINT holdings_note_check CHECK (note IS NULL OR (length(note) > 0 AND note = trim(note)));
