-- 001_init.sql: skema awal Monitoring Armada (PostgreSQL 16)
-- Semua tabel data memakai UUID, created_at/updated_at, dan deleted_at (penghapusan lunak).

CREATE EXTENSION IF NOT EXISTS btree_gist;

-- ---------- acuan tetap ----------
CREATE TABLE projects (
  id   smallint PRIMARY KEY,
  name text NOT NULL UNIQUE
);

CREATE TABLE locations (
  id         smallint PRIMARY KEY,
  name       text NOT NULL UNIQUE,
  project_id smallint NOT NULL REFERENCES projects (id)
);

INSERT INTO projects (id, name) VALUES (1, 'Project P2B'), (2, 'Project MMU');

INSERT INTO locations (id, name, project_id) VALUES
  (1, 'Jayapura', 1), (2, 'Merauke', 1), (3, 'Sorong', 1), (4, 'Timika', 1),
  (5, 'Manokwari', 1), (6, 'Biak', 1), (7, 'Nabire', 1), (8, 'Wamena', 1),
  (9, 'Ambon', 2), (10, 'Masohi', 2), (11, 'Ternate', 2), (12, 'Sofifi', 2),
  (13, 'Tobelo', 2), (14, 'Tual', 2), (15, 'Saumlaki', 2), (16, 'Dobo', 2), (17, 'Moa', 2);

-- ---------- unit PLN dan pengguna ----------
CREATE TABLE units (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name       text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX units_name_uq ON units (lower(name));

CREATE TABLE users (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email        text NOT NULL,
  name         text,
  role         text NOT NULL DEFAULT 'admin' CHECK (role IN ('admin', 'viewer')),
  created_at   timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz
);
CREATE UNIQUE INDEX users_email_uq ON users (lower(email));

-- ---------- kendaraan ----------
CREATE TABLE vehicles (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  plate           text NOT NULL,
  plate_key       text GENERATED ALWAYS AS (upper(regexp_replace(plate, '\s+', '', 'g'))) STORED,
  model           text NOT NULL,
  year            integer CHECK (year IS NULL OR year BETWEEN 1900 AND 2200),
  location_id     smallint NOT NULL REFERENCES locations (id),
  category        text NOT NULL CHECK (category IN ('Mobil', 'Motor')),
  status          text NOT NULL DEFAULT 'Aktif' CHECK (status IN ('Aktif', 'Servis', 'Nonaktif', 'Hilang')),
  unit_id         uuid REFERENCES units (id),
  odometer        integer NOT NULL DEFAULT 0 CHECK (odometer >= 0),
  vin             text,
  engine_no       text,
  color           text,
  -- servis terakhir yang diisi manual; servis terakhir efektif = yang terbaru antara ini dan riwayat servis rutin
  last_service_date date,
  last_service_km   integer NOT NULL DEFAULT 0 CHECK (last_service_km >= 0),
  interval_km     integer NOT NULL CHECK (interval_km > 0),
  limit_km        integer NOT NULL CHECK (limit_km > 0),
  interval_months integer NOT NULL DEFAULT 0 CHECK (interval_months >= 0),
  limit_months    integer NOT NULL DEFAULT 0 CHECK (limit_months >= 0),
  tax_date        date,
  tax_cost        bigint CHECK (tax_cost IS NULL OR tax_cost >= 0),
  installment     bigint CHECK (installment IS NULL OR installment >= 0),
  installment_end text CHECK (installment_end IS NULL OR installment_end ~ '^\d{4}-\d{2}$'),
  evidence_ids    text[] NOT NULL DEFAULT '{}',
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  deleted_at      timestamptz
);
-- Nopol unik (tanpa spasi, huruf besar) selama kendaraan belum dihapus
CREATE UNIQUE INDEX vehicles_plate_key_uq ON vehicles (plate_key) WHERE deleted_at IS NULL;
CREATE INDEX vehicles_location_idx ON vehicles (location_id) WHERE deleted_at IS NULL;

-- ---------- catatan per kendaraan ----------
CREATE TABLE odometer_logs (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  vehicle_id   uuid NOT NULL REFERENCES vehicles (id),
  date         date NOT NULL,
  km           integer NOT NULL CHECK (km >= 0),
  notes        text NOT NULL DEFAULT '',
  evidence_ids text[] NOT NULL DEFAULT '{}',
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now(),
  deleted_at   timestamptz
);
CREATE INDEX odometer_logs_vehicle_idx ON odometer_logs (vehicle_id, date DESC) WHERE deleted_at IS NULL;

CREATE TABLE services (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  vehicle_id    uuid NOT NULL REFERENCES vehicles (id),
  date          date NOT NULL,
  km            integer NOT NULL DEFAULT 0 CHECK (km >= 0),
  kind          text NOT NULL DEFAULT 'Servis Rutin',
  workshop      text NOT NULL DEFAULT '',
  workshop_type text CHECK (workshop_type IS NULL OR workshop_type IN ('Rekanan', 'Non-rekanan')),
  cost          bigint NOT NULL DEFAULT 0 CHECK (cost >= 0),
  notes         text NOT NULL DEFAULT '',
  evidence_ids  text[] NOT NULL DEFAULT '{}',
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  deleted_at    timestamptz
);
CREATE INDEX services_vehicle_idx ON services (vehicle_id, date DESC) WHERE deleted_at IS NULL;

CREATE TABLE contracts (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  vehicle_id   uuid NOT NULL REFERENCES vehicles (id),
  contract_no  text NOT NULL,
  unit_id      uuid REFERENCES units (id),
  start_date   date NOT NULL,
  end_date     date NOT NULL,
  monthly_rate bigint NOT NULL DEFAULT 0 CHECK (monthly_rate >= 0),
  km_limit     integer NOT NULL DEFAULT 0 CHECK (km_limit >= 0),
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now(),
  deleted_at   timestamptz,
  CONSTRAINT contracts_dates_ck CHECK (end_date >= start_date),
  -- Satu kendaraan tidak boleh punya dua kontrak yang tanggalnya tumpang tindih
  CONSTRAINT contracts_no_overlap EXCLUDE USING gist (
    vehicle_id WITH =,
    daterange(start_date, end_date, '[]') WITH &&
  ) WHERE (deleted_at IS NULL)
);
CREATE INDEX contracts_vehicle_idx ON contracts (vehicle_id) WHERE deleted_at IS NULL;

CREATE TABLE documents (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  vehicle_id   uuid NOT NULL REFERENCES vehicles (id),
  type         text NOT NULL CHECK (type IN ('STNK 5 Tahunan', 'KIR', 'Asuransi', 'SIM Driver', 'Lainnya')),
  number       text NOT NULL DEFAULT '',
  holder       text NOT NULL DEFAULT '',
  expiry       date NOT NULL,
  link         text NOT NULL DEFAULT '',
  evidence_ids text[] NOT NULL DEFAULT '{}',
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now(),
  deleted_at   timestamptz
);
CREATE INDEX documents_vehicle_idx ON documents (vehicle_id, type, expiry DESC) WHERE deleted_at IS NULL;

CREATE TABLE incidents (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  vehicle_id      uuid NOT NULL REFERENCES vehicles (id),
  date            date NOT NULL,
  type            text NOT NULL CHECK (type IN ('Kecelakaan', 'Mogok', 'Kerusakan', 'Kehilangan')),
  description     text NOT NULL DEFAULT '',
  status          text NOT NULL DEFAULT 'Dilaporkan' CHECK (status IN ('Dilaporkan', 'Diproses', 'Selesai')),
  cost            bigint NOT NULL DEFAULT 0 CHECK (cost >= 0),
  insurance_claim boolean NOT NULL DEFAULT false,
  resolved_date   date,
  evidence_ids    text[] NOT NULL DEFAULT '{}',
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  deleted_at      timestamptz
);
CREATE INDEX incidents_vehicle_idx ON incidents (vehicle_id, date DESC) WHERE deleted_at IS NULL;

CREATE TABLE expenses (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  vehicle_id   uuid NOT NULL REFERENCES vehicles (id),
  date         date NOT NULL,
  category     text NOT NULL CHECK (category IN (
    'Servis Rutin', 'Maintenance/Perbaikan', 'Spare Part', 'Kecelakaan/Kerusakan', 'Pajak/STNK', 'Kir',
    'Perizinan', 'Administrasi', 'Asuransi', 'Mobil Pengganti', 'BBM/Operasional', 'Lain-lain')),
  km           integer NOT NULL DEFAULT 0 CHECK (km >= 0),
  amount       bigint NOT NULL CHECK (amount >= 0),
  notes        text NOT NULL DEFAULT '',
  evidence_ids text[] NOT NULL DEFAULT '{}',
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now(),
  deleted_at   timestamptz
);
CREATE INDEX expenses_vehicle_idx ON expenses (vehicle_id, date DESC) WHERE deleted_at IS NULL;
CREATE INDEX expenses_date_idx ON expenses (date) WHERE deleted_at IS NULL;

-- ---------- foto bukti (berkasnya di volume, metadata di sini) ----------
CREATE TABLE evidence (
  id          text PRIMARY KEY CHECK (id ~ '^ev_[a-z0-9_]{1,60}$'),
  name        text NOT NULL,
  mime_type   text NOT NULL,
  size_bytes  integer NOT NULL CHECK (size_bytes >= 0),
  width       integer NOT NULL DEFAULT 0,
  height      integer NOT NULL DEFAULT 0,
  created_by  uuid REFERENCES users (id),
  created_at  timestamptz NOT NULL DEFAULT now()
);

-- ---------- riwayat aktivitas ----------
CREATE TABLE audit_logs (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  at          timestamptz NOT NULL DEFAULT now(),
  user_id     uuid REFERENCES users (id),
  actor       text NOT NULL,
  action      text NOT NULL,
  detail      text NOT NULL DEFAULT '',
  entity_type text,
  entity_id   uuid
);
CREATE INDEX audit_logs_at_idx ON audit_logs (at DESC);
