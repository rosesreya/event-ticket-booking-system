
-- Add booking code and update timestamp.
ALTER TABLE bookings
ADD COLUMN booking_code VARCHAR(50);

ALTER TABLE bookings
ADD COLUMN updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

-- Generate codes for any existing bookings.
UPDATE bookings
SET booking_code = 'BKG-' || UPPER(REPLACE(id::TEXT, '-', ''));

-- Make booking codes mandatory and unique.
ALTER TABLE bookings
ALTER COLUMN booking_code SET NOT NULL;

CREATE UNIQUE INDEX uq_bookings_booking_code
ON bookings (booking_code);

-- Automatically update updated_at.
DROP TRIGGER IF EXISTS trg_bookings_set_updated_at ON bookings;

CREATE TRIGGER trg_bookings_set_updated_at
BEFORE UPDATE ON bookings
FOR EACH ROW
EXECUTE FUNCTION set_updated_at();
