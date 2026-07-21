
/*
# SLIM Boardroom Booking App — Initial Schema

## Summary
Sets up all tables required for the Sri Lanka Institute of Marketing (SLIM) boardroom booking system.

## New Tables

### app_users
Stores application-level user accounts with username/password/role.
- id (uuid, primary key)
- username (text, unique, not null)
- password (text, not null) — stored as plaintext for this internal system
- role (text, not null) — either 'admin' or 'user'
- created_at (timestamptz)

### rooms
Stores boardroom / meeting room names.
- id (uuid, primary key)
- name (text, unique, not null)
- created_at (timestamptz)

### bookings
Stores time-slot reservations for rooms.
- id (uuid, primary key)
- room_id (uuid, FK → rooms.id ON DELETE CASCADE)
- title (text, not null) — meeting title
- start_time (timestamptz, not null)
- end_time (timestamptz, not null)
- booked_by (text, not null) — references app_users.username
- created_at (timestamptz)

## Security
- RLS enabled on all three tables.
- All policies grant anon + authenticated access (internal shared system, custom auth at app layer).
- No user-id ownership check needed — access control is enforced in the application layer.

## Seed Data
Inserts default admin user and two default rooms on first run (guarded with ON CONFLICT DO NOTHING).
*/

-- app_users
CREATE TABLE IF NOT EXISTS app_users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  username text UNIQUE NOT NULL,
  password text NOT NULL,
  role text NOT NULL DEFAULT 'user' CHECK (role IN ('admin', 'user')),
  created_at timestamptz DEFAULT now()
);

ALTER TABLE app_users ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "anon_select_app_users" ON app_users;
CREATE POLICY "anon_select_app_users" ON app_users FOR SELECT
  TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "anon_insert_app_users" ON app_users;
CREATE POLICY "anon_insert_app_users" ON app_users FOR INSERT
  TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "anon_update_app_users" ON app_users;
CREATE POLICY "anon_update_app_users" ON app_users FOR UPDATE
  TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "anon_delete_app_users" ON app_users;
CREATE POLICY "anon_delete_app_users" ON app_users FOR DELETE
  TO anon, authenticated USING (true);

-- rooms
CREATE TABLE IF NOT EXISTS rooms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text UNIQUE NOT NULL,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE rooms ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "anon_select_rooms" ON rooms;
CREATE POLICY "anon_select_rooms" ON rooms FOR SELECT
  TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "anon_insert_rooms" ON rooms;
CREATE POLICY "anon_insert_rooms" ON rooms FOR INSERT
  TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "anon_update_rooms" ON rooms;
CREATE POLICY "anon_update_rooms" ON rooms FOR UPDATE
  TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "anon_delete_rooms" ON rooms;
CREATE POLICY "anon_delete_rooms" ON rooms FOR DELETE
  TO anon, authenticated USING (true);

-- bookings
CREATE TABLE IF NOT EXISTS bookings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id uuid NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  title text NOT NULL,
  start_time timestamptz NOT NULL,
  end_time timestamptz NOT NULL,
  booked_by text NOT NULL,
  created_at timestamptz DEFAULT now(),
  CONSTRAINT bookings_time_check CHECK (end_time > start_time)
);

ALTER TABLE bookings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "anon_select_bookings" ON bookings;
CREATE POLICY "anon_select_bookings" ON bookings FOR SELECT
  TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "anon_insert_bookings" ON bookings;
CREATE POLICY "anon_insert_bookings" ON bookings FOR INSERT
  TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "anon_update_bookings" ON bookings;
CREATE POLICY "anon_update_bookings" ON bookings FOR UPDATE
  TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "anon_delete_bookings" ON bookings;
CREATE POLICY "anon_delete_bookings" ON bookings FOR DELETE
  TO anon, authenticated USING (true);

-- Seed data
INSERT INTO app_users (username, password, role)
VALUES ('admin', '123', 'admin')
ON CONFLICT (username) DO NOTHING;

INSERT INTO rooms (name) VALUES ('Board Room 1') ON CONFLICT (name) DO NOTHING;
INSERT INTO rooms (name) VALUES ('Board Room 2') ON CONFLICT (name) DO NOTHING;
