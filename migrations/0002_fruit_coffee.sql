-- Adds the fruit coffee method. SQLite cannot change a CHECK constraint in place,
-- so the table is rebuilt and the existing rows are copied across.
CREATE TABLE shots_new (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user TEXT NOT NULL,
  method TEXT NOT NULL CHECK (method IN ('espresso', 'pourover', 'fruit')),
  bean TEXT NOT NULL DEFAULT '',
  roast_date TEXT,
  grind REAL,
  dose REAL,
  time_s REAL,
  yield_g REAL,
  pressure REAL,
  temp REAL,
  score INTEGER,
  taste INTEGER,
  note TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  -- Fruit coffee only. `yield_g` holds the coffee amount for this method.
  fruit TEXT NOT NULL DEFAULT '',
  juice_g REAL,
  water_g REAL,
  syrup_g REAL,
  ice_g REAL
);

INSERT INTO shots_new (id, user, method, bean, roast_date, grind, dose, time_s, yield_g, pressure, temp, score, taste, note, created_at)
SELECT id, user, method, bean, roast_date, grind, dose, time_s, yield_g, pressure, temp, score, taste, note, created_at FROM shots;

DROP TABLE shots;
ALTER TABLE shots_new RENAME TO shots;
CREATE INDEX idx_shots_user ON shots (user, method, created_at DESC);
