-- Quote requests submitted from the website.
-- The app also creates this table automatically on first use (lib/db.ts).
CREATE TABLE IF NOT EXISTS quote_requests (
  id          BIGSERIAL PRIMARY KEY,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  name        TEXT        NOT NULL,
  phone       TEXT        NOT NULL,
  email       TEXT,
  service     TEXT        NOT NULL,
  quantity    TEXT,
  needed_by   DATE,
  details     TEXT,
  source_page TEXT,
  status      TEXT        NOT NULL DEFAULT 'new'
              CHECK (status IN ('new', 'contacted', 'quoted', 'won', 'lost')),
  notes       TEXT
);

CREATE INDEX IF NOT EXISTS quote_requests_created_at_idx ON quote_requests (created_at DESC);
CREATE INDEX IF NOT EXISTS quote_requests_status_idx ON quote_requests (status);
