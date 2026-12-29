-- PostgreSQL Schema for Fleet & Vehicle Maintenance Management System
-- Compatible with local PostgreSQL 14+ (pg) and embedded local PostgreSQL (PGlite)

CREATE TABLE IF NOT EXISTS maintenance_cards (
  id TEXT PRIMARY KEY,
  vehicle_id TEXT NOT NULL DEFAULT '',
  driver_name TEXT NOT NULL DEFAULT '',
  trailer_id TEXT NOT NULL DEFAULT '',
  damage_type TEXT NOT NULL DEFAULT '',
  date_in TEXT NOT NULL DEFAULT '',
  date_out TEXT,
  status TEXT NOT NULL DEFAULT 'check_in',
  destination TEXT NOT NULL DEFAULT 'workshop',
  transferred_to_workshop_at TEXT,
  transferred_to_parking_at TEXT,
  item_type TEXT NOT NULL DEFAULT 'vehicle',
  machine_name TEXT,
  vehicle_model TEXT,
  vehicle_wheel_config TEXT,
  trailer_type TEXT,
  trailer_wheel_config TEXT,
  diagnosis TEXT NOT NULL DEFAULT '',
  repair_details TEXT NOT NULL DEFAULT '',
  parts TEXT NOT NULL DEFAULT '',
  work_team TEXT NOT NULL DEFAULT '',
  worker_name TEXT NOT NULL DEFAULT '',
  signature_mechanic TEXT,
  signature_electrician TEXT,
  signature_manager TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_maintenance_cards_status
  ON maintenance_cards (status);

CREATE INDEX IF NOT EXISTS idx_maintenance_cards_vehicle_id
  ON maintenance_cards (vehicle_id);

CREATE INDEX IF NOT EXISTS idx_maintenance_cards_trailer_id
  ON maintenance_cards (trailer_id);

CREATE INDEX IF NOT EXISTS idx_maintenance_cards_driver_name
  ON maintenance_cards (driver_name);

CREATE INDEX IF NOT EXISTS idx_maintenance_cards_date_in
  ON maintenance_cards (date_in);

CREATE TABLE IF NOT EXISTS app_config (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS db_migrations (
  name TEXT PRIMARY KEY,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
