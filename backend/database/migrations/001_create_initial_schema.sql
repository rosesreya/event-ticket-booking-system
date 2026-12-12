CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Trigger function to automatically refresh updated_at on row updates
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 1. Users: public registration always creates USER; ADMINs created manually or via seed script
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(120) NOT NULL,
  email VARCHAR(255) NOT NULL,
  password_hash TEXT NOT NULL,
  role VARCHAR(20) NOT NULL DEFAULT 'USER' CHECK (role IN ('USER', 'ADMIN')),
  phone_number VARCHAR(20),
  address TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_users_email_lower
  ON users (LOWER(email));

-- 2. Events: DB-generated UUID primary key + normalized unique event_code + nullable description & poster_url + soft-delete
CREATE TABLE IF NOT EXISTS events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_code VARCHAR(50) NOT NULL,
  name VARCHAR(200) NOT NULL,
  description TEXT,
  venue VARCHAR(200) NOT NULL,
  category VARCHAR(50) NOT NULL,
  event_date TIMESTAMPTZ NOT NULL,
  ticket_price NUMERIC(10, 2) NOT NULL CHECK (ticket_price >= 0),
  poster_url TEXT,
  total_seats INTEGER NOT NULL CHECK (total_seats >= 0),
  available_seats INTEGER NOT NULL CHECK (available_seats >= 0 AND available_seats <= total_seats),
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_events_code_lower_trim
  ON events (LOWER(TRIM(event_code)));

DROP TRIGGER IF EXISTS trg_events_set_updated_at ON events;
CREATE TRIGGER trg_events_set_updated_at
  BEFORE UPDATE ON events
  FOR EACH ROW
  EXECUTE FUNCTION set_updated_at();

-- 3. Bookings: snapshots unit_price, total_price, and event summary fields for auditability & soft-deleted events
CREATE TABLE IF NOT EXISTS bookings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id),
  event_id UUID NOT NULL REFERENCES events(id),
  tickets_count INTEGER NOT NULL CHECK (tickets_count >= 1),
  unit_price NUMERIC(10, 2) NOT NULL CHECK (unit_price >= 0),
  total_price NUMERIC(10, 2) NOT NULL CHECK (total_price >= 0),
  status VARCHAR(20) NOT NULL DEFAULT 'confirmed' CHECK (status IN ('confirmed', 'cancelled')),
  booked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  cancelled_at TIMESTAMPTZ,
  event_code_snapshot VARCHAR(50) NOT NULL,
  event_name_snapshot VARCHAR(200) NOT NULL,
  event_venue_snapshot VARCHAR(200) NOT NULL,
  event_date_snapshot TIMESTAMPTZ NOT NULL,
  CONSTRAINT chk_bookings_total_price_matches_tickets
    CHECK (total_price = tickets_count * unit_price),
  CONSTRAINT chk_bookings_status_cancelled_at
    CHECK (
      (status = 'confirmed' AND cancelled_at IS NULL)
      OR (status = 'cancelled' AND cancelled_at IS NOT NULL)
    )
);

CREATE INDEX IF NOT EXISTS idx_events_upcoming_active
  ON events (event_date)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_events_category
  ON events (category);

CREATE INDEX IF NOT EXISTS idx_bookings_user_id
  ON bookings (user_id);

CREATE INDEX IF NOT EXISTS idx_bookings_event_id
  ON bookings (event_id);