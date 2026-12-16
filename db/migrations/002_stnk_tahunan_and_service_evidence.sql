-- 002_stnk_tahunan_and_service_evidence.sql:
-- 1) Tambah jenis dokumen "STNK Tahunan" pada tabel documents
-- 2) Tambah 4 kolom evidence terstruktur pada tabel services: odometer, plat nomor, pekerjaan before, pekerjaan after

ALTER TABLE documents DROP CONSTRAINT IF EXISTS documents_type_check;
ALTER TABLE documents
  ADD CONSTRAINT documents_type_check
  CHECK (type IN ('STNK Tahunan', 'STNK 5 Tahunan', 'KIR', 'Asuransi', 'SIM Driver', 'Lainnya'));

ALTER TABLE services
  ADD COLUMN IF NOT EXISTS odometer_evidence_ids text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS plate_evidence_ids    text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS before_evidence_ids   text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS after_evidence_ids    text[] NOT NULL DEFAULT '{}';
