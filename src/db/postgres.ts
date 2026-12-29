/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import "dotenv/config";
import fs from "fs";
import path from "path";
import { Pool } from "pg";
import { PGlite } from "@electric-sql/pglite";
import type { AppConfig, MaintenanceCard } from "../types.ts";

export interface SqlQueryResult<T = Record<string, any>> {
  rows: T[];
  rowCount?: number | null;
}

interface PgExecutor {
  mode: "pg-server" | "pglite-embedded";
  label: string;
  query<T = Record<string, any>>(sql: string, params?: any[]): Promise<SqlQueryResult<T>>;
  exec(sql: string): Promise<void>;
  transaction<T>(fn: (tx: { query<R = Record<string, any>>(sql: string, params?: any[]): Promise<SqlQueryResult<R>> }) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

const SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS maintenance_cards (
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
  )`,
  `CREATE INDEX IF NOT EXISTS idx_maintenance_cards_status ON maintenance_cards (status)`,
  `CREATE INDEX IF NOT EXISTS idx_maintenance_cards_vehicle_id ON maintenance_cards (vehicle_id)`,
  `CREATE INDEX IF NOT EXISTS idx_maintenance_cards_trailer_id ON maintenance_cards (trailer_id)`,
  `CREATE INDEX IF NOT EXISTS idx_maintenance_cards_driver_name ON maintenance_cards (driver_name)`,
  `CREATE INDEX IF NOT EXISTS idx_maintenance_cards_date_in ON maintenance_cards (date_in)`,
  `CREATE TABLE IF NOT EXISTS app_config (
    key TEXT PRIMARY KEY,
    value JSONB NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS db_migrations (
    name TEXT PRIMARY KEY,
    applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`
];

let executor: PgExecutor | null = null;
let initPromise: Promise<PgExecutor> | null = null;

function createServerPoolExecutor(): PgExecutor {
  const connectionString = process.env.DATABASE_URL?.trim();
  const pool = connectionString
    ? new Pool({
        connectionString,
        max: 10,
        connectionTimeoutMillis: 10000,
        idleTimeoutMillis: 30000,
      })
    : new Pool({
        host: process.env.PGHOST || "127.0.0.1",
        port: parseInt(process.env.PGPORT || "5432", 10),
        user: process.env.PGUSER || "postgres",
        password: process.env.PGPASSWORD ?? "",
        database: process.env.PGDATABASE || "fleet_maintenance",
        max: 10,
        connectionTimeoutMillis: 10000,
        idleTimeoutMillis: 30000,
      });

  pool.on("error", (err) => {
    console.error("Unexpected error on idle PostgreSQL client:", err);
  });

  const label = connectionString
    ? "Local PostgreSQL Server (DATABASE_URL)"
    : `Local PostgreSQL Server (${process.env.PGHOST || "127.0.0.1"}:${process.env.PGPORT || "5432"}/${process.env.PGDATABASE || "fleet_maintenance"})`;

  return {
    mode: "pg-server",
    label,
    async query<T = Record<string, any>>(sql: string, params: any[] = []): Promise<SqlQueryResult<T>> {
      const res = await pool.query(sql, params);
      return { rows: res.rows as T[], rowCount: res.rowCount };
    },
    async exec(sql: string): Promise<void> {
      await pool.query(sql);
    },
    async transaction<T>(fn): Promise<T> {
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const result = await fn({
          async query<R = Record<string, any>>(sql: string, params: any[] = []) {
            const res = await client.query(sql, params);
            return { rows: res.rows as R[], rowCount: res.rowCount };
          },
        });
        await client.query("COMMIT");
        return result;
      } catch (err) {
        await client.query("ROLLBACK").catch(() => {});
        throw err;
      } finally {
        client.release();
      }
    },
    async close(): Promise<void> {
      await pool.end();
    },
  };
}

async function createEmbeddedPgliteExecutor(): Promise<PgExecutor> {
  const dataDir = path.resolve(process.cwd(), process.env.PGDATA_DIR || "./pgdata");
  fs.mkdirSync(dataDir, { recursive: true });
  const pg = new PGlite(dataDir);
  await pg.waitReady;

  return {
    mode: "pglite-embedded",
    label: `Embedded Local PostgreSQL (${dataDir})`,
    async query<T = Record<string, any>>(sql: string, params: any[] = []): Promise<SqlQueryResult<T>> {
      const res = await pg.query<T>(sql, params);
      return { rows: res.rows, rowCount: res.affectedRows ?? res.rows.length };
    },
    async exec(sql: string): Promise<void> {
      await pg.exec(sql);
    },
    async transaction<T>(fn): Promise<T> {
      return await pg.transaction(async (tx) => {
        return await fn({
          async query<R = Record<string, any>>(sql: string, params: any[] = []) {
            const res = await tx.query<R>(sql, params);
            return { rows: res.rows, rowCount: res.affectedRows ?? res.rows.length };
          },
        });
      });
    },
    async close(): Promise<void> {
      await pg.close();
    },
  };
}

function hasExplicitPgServerConfig(): boolean {
  const hasUrl = Boolean(process.env.DATABASE_URL && process.env.DATABASE_URL.trim().length > 0);
  const hasHost = Boolean(process.env.PGHOST && process.env.PGHOST.trim().length > 0);
  const hasDb = Boolean(process.env.PGDATABASE && process.env.PGDATABASE.trim().length > 0);
  const forceServer = process.env.PG_MODE?.toLowerCase() === "server";
  return hasUrl || hasHost || hasDb || forceServer;
}

async function applySchema(exec: PgExecutor): Promise<void> {
  for (const stmt of SCHEMA_STATEMENTS) {
    await exec.exec(stmt);
  }
}

function sanitizeCardText(val?: string | null): string {
  if (!val) return "";
  const trimmed = String(val).trim();
  if (trimmed === "[]" || trimmed === "") return "";
  return String(val);
}

function rowToMaintenanceCard(row: Record<string, any>): MaintenanceCard {
  const card: MaintenanceCard = {
    id: row.id,
    vehicle_id: row.vehicle_id ?? "",
    driver_name: row.driver_name ?? "",
    trailer_id: row.trailer_id ?? "",
    damage_type: row.damage_type ?? "",
    date_in: row.date_in ?? "",
    status: (row.status as MaintenanceCard["status"]) || "check_in",
    destination: (row.destination as MaintenanceCard["destination"]) || "workshop",
    item_type: (row.item_type as MaintenanceCard["item_type"]) || "vehicle",
    diagnosis: row.diagnosis ?? "",
    repair_details: sanitizeCardText(row.repair_details),
    parts: sanitizeCardText(row.parts),
    work_team: row.work_team ?? "",
    worker_name: row.worker_name ?? "",
  };

  if (row.date_out) card.date_out = row.date_out;
  if (row.transferred_to_workshop_at) card.transferred_to_workshop_at = row.transferred_to_workshop_at;
  if (row.transferred_to_parking_at) card.transferred_to_parking_at = row.transferred_to_parking_at;
  if (row.machine_name) card.machine_name = row.machine_name;
  if (row.vehicle_model) card.vehicle_model = row.vehicle_model;
  if (row.vehicle_wheel_config) card.vehicle_wheel_config = row.vehicle_wheel_config;
  if (row.trailer_type) card.trailer_type = row.trailer_type;
  if (row.trailer_wheel_config) card.trailer_wheel_config = row.trailer_wheel_config;
  if (row.signature_mechanic) card.signature_mechanic = row.signature_mechanic;
  if (row.signature_electrician) card.signature_electrician = row.signature_electrician;
  if (row.signature_manager) card.signature_manager = row.signature_manager;

  return card;
}

const UPSERT_CARD_SQL = `
  INSERT INTO maintenance_cards (
    id, vehicle_id, driver_name, trailer_id, damage_type,
    date_in, date_out, status, destination,
    transferred_to_workshop_at, transferred_to_parking_at,
    item_type, machine_name, vehicle_model, vehicle_wheel_config,
    trailer_type, trailer_wheel_config,
    diagnosis, repair_details, parts, work_team, worker_name,
    signature_mechanic, signature_electrician, signature_manager,
    updated_at
  ) VALUES (
    $1, $2, $3, $4, $5,
    $6, $7, $8, $9,
    $10, $11,
    $12, $13, $14, $15,
    $16, $17,
    $18, $19, $20, $21, $22,
    $23, $24, $25,
    NOW()
  )
  ON CONFLICT (id) DO UPDATE SET
    vehicle_id = EXCLUDED.vehicle_id,
    driver_name = EXCLUDED.driver_name,
    trailer_id = EXCLUDED.trailer_id,
    damage_type = EXCLUDED.damage_type,
    date_in = EXCLUDED.date_in,
    date_out = EXCLUDED.date_out,
    status = EXCLUDED.status,
    destination = EXCLUDED.destination,
    transferred_to_workshop_at = EXCLUDED.transferred_to_workshop_at,
    transferred_to_parking_at = EXCLUDED.transferred_to_parking_at,
    item_type = EXCLUDED.item_type,
    machine_name = EXCLUDED.machine_name,
    vehicle_model = EXCLUDED.vehicle_model,
    vehicle_wheel_config = EXCLUDED.vehicle_wheel_config,
    trailer_type = EXCLUDED.trailer_type,
    trailer_wheel_config = EXCLUDED.trailer_wheel_config,
    diagnosis = EXCLUDED.diagnosis,
    repair_details = EXCLUDED.repair_details,
    parts = EXCLUDED.parts,
    work_team = EXCLUDED.work_team,
    worker_name = EXCLUDED.worker_name,
    signature_mechanic = EXCLUDED.signature_mechanic,
    signature_electrician = EXCLUDED.signature_electrician,
    signature_manager = EXCLUDED.signature_manager,
    updated_at = NOW()
`;

function cardToParams(card: MaintenanceCard): any[] {
  return [
    card.id,
    card.vehicle_id ?? "",
    card.driver_name ?? "",
    card.trailer_id ?? "",
    card.damage_type ?? "",
    card.date_in ?? "",
    card.date_out ?? null,
    card.status || "check_in",
    card.destination || "workshop",
    card.transferred_to_workshop_at ?? null,
    card.transferred_to_parking_at ?? null,
    card.item_type || "vehicle",
    card.machine_name ?? null,
    card.vehicle_model ?? null,
    card.vehicle_wheel_config ?? null,
    card.trailer_type ?? null,
    card.trailer_wheel_config ?? null,
    card.diagnosis ?? "",
    sanitizeCardText(card.repair_details),
    sanitizeCardText(card.parts),
    card.work_team ?? "",
    card.worker_name ?? "",
    card.signature_mechanic ?? null,
    card.signature_electrician ?? null,
    card.signature_manager ?? null,
  ];
}

const CONFIG_KEYS: Array<keyof AppConfig> = [
  "db_path",
  "default_vehicles",
  "default_trailers",
  "default_drivers",
  "default_work_teams",
  "default_workers",
  "default_machines",
  "driver_phones",
  "worker_phones",
  "vehicle_specs",
  "trailer_specs",
  "machine_specs",
  "html_template",
  "daily_report_template",
  "monthly_report_template",
];

async function migrateLegacyFilesIfNeeded(exec: PgExecutor): Promise<void> {
  const migCheck = await exec.query<{ name: string }>(
    `SELECT name FROM db_migrations WHERE name = $1`,
    ["legacy_json_import_v1"]
  );
  if (migCheck.rows.length > 0) {
    return;
  }

  const configPath = path.join(process.cwd(), "config.json");
  let legacyConfig: Partial<AppConfig> | null = null;
  if (fs.existsSync(configPath)) {
    try {
      legacyConfig = JSON.parse(fs.readFileSync(configPath, "utf-8"));
    } catch (err) {
      console.warn("Could not parse legacy config.json during migration:", err);
    }
  }

  const legacyDbFile = path.resolve(process.cwd(), legacyConfig?.db_path || "./maintenance.db");
  let legacyCards: MaintenanceCard[] = [];
  if (fs.existsSync(legacyDbFile)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(legacyDbFile, "utf-8"));
      if (Array.isArray(parsed)) {
        legacyCards = parsed;
      }
    } catch (err) {
      console.warn("Could not parse legacy maintenance.db during migration:", err);
    }
  }

  // Only import if PostgreSQL tables are currently empty
  const existingCardsCount = await exec.query<{ count: string }>(`SELECT COUNT(*)::text AS count FROM maintenance_cards`);
  const existingConfigCount = await exec.query<{ count: string }>(`SELECT COUNT(*)::text AS count FROM app_config`);

  await exec.transaction(async (tx) => {
    if (Number(existingCardsCount.rows[0]?.count || 0) === 0 && legacyCards.length > 0) {
      for (const card of legacyCards) {
        if (!card || typeof card.id !== "string") continue;
        await tx.query(UPSERT_CARD_SQL, cardToParams(card));
      }
      console.log(`[PostgreSQL] Migrated ${legacyCards.length} maintenance cards from legacy maintenance.db`);
    }

    if (Number(existingConfigCount.rows[0]?.count || 0) === 0 && legacyConfig) {
      // Sync valid historical trailers from migrated cards into default_trailers
      const trailers = Array.isArray(legacyConfig.default_trailers) ? [...legacyConfig.default_trailers] : [];
      const invalidKeywords = ["بدون", "بلاش", "بلا", "لاشي", "الحافلة", "—", "-"];
      let addedTrailers = false;
      for (const c of legacyCards) {
        const t = (c.trailer_id || "").replace(/\*$/, "").trim();
        if (t && t.length >= 2 && !invalidKeywords.some((k) => t.includes(k))) {
          if (!trailers.some((dt) => dt.trim().toLowerCase() === t.toLowerCase())) {
            trailers.push(t);
            addedTrailers = true;
          }
        }
      }
      if (addedTrailers) {
        trailers.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
      }
      legacyConfig.default_trailers = trailers;
      legacyConfig.db_path = "postgresql";

      for (const key of CONFIG_KEYS) {
        if (legacyConfig[key] !== undefined) {
          await tx.query(
            `INSERT INTO app_config (key, value, updated_at)
             VALUES ($1, $2::jsonb, NOW())
             ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
            [key, JSON.stringify(legacyConfig[key])]
          );
        }
      }
      console.log(`[PostgreSQL] Migrated fleet lists and templates from legacy config.json`);
    }

    await tx.query(
      `INSERT INTO db_migrations (name) VALUES ($1) ON CONFLICT (name) DO NOTHING`,
      ["legacy_json_import_v1"]
    );
  });
}

export async function initDatabase(): Promise<PgExecutor> {
  if (executor) return executor;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    let selected: PgExecutor;

    if (hasExplicitPgServerConfig()) {
      const serverExec = createServerPoolExecutor();
      try {
        await serverExec.query("SELECT 1");
        selected = serverExec;
      } catch (err) {
        await serverExec.close().catch(() => {});
        const allowFallback = process.env.PG_FALLBACK_EMBEDDED !== "false" && process.env.PG_MODE?.toLowerCase() !== "server";
        if (!allowFallback) {
          console.error("[PostgreSQL] Failed to connect to local PostgreSQL server:", err);
          throw new Error("فشل الاتصال بخادم PostgreSQL المحلي. تأكد من تشغيل خدمة PostgreSQL وصحة إعدادات .env.", { cause: err });
        }
        console.warn("[PostgreSQL] Local PostgreSQL server not reachable, falling back to embedded local PostgreSQL (./pgdata).");
        selected = await createEmbeddedPgliteExecutor();
      }
    } else {
      selected = await createEmbeddedPgliteExecutor();
    }

    await applySchema(selected);
    await migrateLegacyFilesIfNeeded(selected);

    console.log(`[PostgreSQL] Connected and ready: ${selected.label}`);
    executor = selected;
    return selected;
  })();

  try {
    return await initPromise;
  } catch (err) {
    initPromise = null;
    throw err;
  }
}

export async function getDbEngineInfo(): Promise<{ mode: string; label: string }> {
  const db = await initDatabase();
  return { mode: db.mode, label: db.label };
}

export async function getAppConfig(defaults: {
  html_template: string;
  daily_report_template: string;
  monthly_report_template: string;
}): Promise<AppConfig> {
  try {
    const db = await initDatabase();
    const res = await db.query<{ key: string; value: any }>(`SELECT key, value FROM app_config`);
    const map: Record<string, any> = {};
    for (const row of res.rows) {
      map[row.key] = row.value;
    }

    return {
      db_path: "postgresql",
      default_vehicles: Array.isArray(map.default_vehicles) ? map.default_vehicles : [],
      default_trailers: Array.isArray(map.default_trailers) ? map.default_trailers : [],
      default_drivers: Array.isArray(map.default_drivers) ? map.default_drivers : [],
      default_work_teams: Array.isArray(map.default_work_teams) ? map.default_work_teams : [],
      default_workers: Array.isArray(map.default_workers) ? map.default_workers : [],
      default_machines: Array.isArray(map.default_machines) ? map.default_machines : [],
      driver_phones: map.driver_phones && typeof map.driver_phones === "object" ? map.driver_phones : {},
      worker_phones: map.worker_phones && typeof map.worker_phones === "object" ? map.worker_phones : {},
      vehicle_specs: map.vehicle_specs && typeof map.vehicle_specs === "object" ? map.vehicle_specs : {},
      trailer_specs: map.trailer_specs && typeof map.trailer_specs === "object" ? map.trailer_specs : {},
      machine_specs: map.machine_specs && typeof map.machine_specs === "object" ? map.machine_specs : {},
      html_template: typeof map.html_template === "string" && map.html_template ? map.html_template : defaults.html_template,
      daily_report_template:
        typeof map.daily_report_template === "string" && map.daily_report_template
          ? map.daily_report_template
          : defaults.daily_report_template,
      monthly_report_template:
        typeof map.monthly_report_template === "string" && map.monthly_report_template
          ? map.monthly_report_template
          : defaults.monthly_report_template,
    };
  } catch (error) {
    console.error("[PostgreSQL] getAppConfig failed:", error);
    throw new Error("فشل تحميل إعدادات النظام من قاعدة البيانات.", { cause: error });
  }
}

export async function saveAppConfig(config: AppConfig): Promise<void> {
  try {
    const db = await initDatabase();
    const toSave: AppConfig = { ...config, db_path: "postgresql" };
    await db.transaction(async (tx) => {
      for (const key of CONFIG_KEYS) {
        if (toSave[key] !== undefined) {
          await tx.query(
            `INSERT INTO app_config (key, value, updated_at)
             VALUES ($1, $2::jsonb, NOW())
             ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
            [key, JSON.stringify(toSave[key])]
          );
        }
      }
    });
  } catch (error) {
    console.error("[PostgreSQL] saveAppConfig failed:", error);
    throw new Error("فشل حفظ إعدادات النظام في قاعدة البيانات.", { cause: error });
  }
}

export async function getAllCards(filters?: {
  status?: string;
  vehicle_id?: string;
  search?: string;
}): Promise<MaintenanceCard[]> {
  try {
    const db = await initDatabase();
    const conditions: string[] = [];
    const params: any[] = [];

    if (filters?.status) {
      params.push(filters.status);
      conditions.push(`status = $${params.length}`);
    }
    if (filters?.vehicle_id) {
      params.push(filters.vehicle_id);
      conditions.push(`vehicle_id = $${params.length}`);
    }
    if (filters?.search) {
      params.push(`%${filters.search}%`);
      const p = `$${params.length}`;
      conditions.push(
        `(id ILIKE ${p} OR vehicle_id ILIKE ${p} OR driver_name ILIKE ${p} OR trailer_id ILIKE ${p} OR damage_type ILIKE ${p})`
      );
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
    const res = await db.query(
      `SELECT * FROM maintenance_cards ${whereClause} ORDER BY id DESC`,
      params
    );
    return res.rows.map(rowToMaintenanceCard);
  } catch (error) {
    console.error("[PostgreSQL] getAllCards failed:", error);
    throw new Error("فشل قراءة بطاقات الصيانة من قاعدة البيانات.", { cause: error });
  }
}

export async function getCardById(id: string): Promise<MaintenanceCard | null> {
  try {
    const db = await initDatabase();
    const res = await db.query(`SELECT * FROM maintenance_cards WHERE id = $1`, [id]);
    if (res.rows.length === 0) return null;
    return rowToMaintenanceCard(res.rows[0]);
  } catch (error) {
    console.error("[PostgreSQL] getCardById failed:", error);
    throw new Error("فشل البحث عن بطاقة الصيانة في قاعدة البيانات.", { cause: error });
  }
}

export async function findActiveDuplicateCard(
  trimmedVehicle: string,
  trimmedTrailer: string
): Promise<MaintenanceCard | null> {
  try {
    const db = await initDatabase();
    const orClauses: string[] = [];
    const params: any[] = [];

    if (trimmedVehicle) {
      params.push(trimmedVehicle.toLowerCase());
      orClauses.push(`LOWER(TRIM(vehicle_id)) = $${params.length}`);
    }
    if (trimmedTrailer) {
      params.push(trimmedTrailer.toLowerCase());
      orClauses.push(`LOWER(TRIM(trailer_id)) = $${params.length}`);
    }

    if (orClauses.length === 0) return null;

    const res = await db.query(
      `SELECT * FROM maintenance_cards
       WHERE status <> 'completed' AND (${orClauses.join(" OR ")})
       LIMIT 1`,
      params
    );
    return res.rows.length > 0 ? rowToMaintenanceCard(res.rows[0]) : null;
  } catch (error) {
    console.error("[PostgreSQL] findActiveDuplicateCard failed:", error);
    throw new Error("فشل التحقق من وجود مركبة مكررة في قاعدة البيانات.", { cause: error });
  }
}

export async function getNextSerialId(prefix: string): Promise<string> {
  try {
    const db = await initDatabase();
    const res = await db.query<{ id: string }>(
      `SELECT id FROM maintenance_cards WHERE id LIKE $1`,
      [`${prefix}%`]
    );

    let maxNum = 0;
    for (const row of res.rows) {
      const numPart = parseInt(row.id.slice(prefix.length), 10);
      if (!isNaN(numPart) && numPart > maxNum) {
        maxNum = numPart;
      }
    }

    const nextNum = maxNum + 1;
    return `${prefix}${String(nextNum).padStart(4, "0")}`;
  } catch (error) {
    console.error("[PostgreSQL] getNextSerialId failed:", error);
    throw new Error("فشل توليد الرقم التسلسلي الجديد.", { cause: error });
  }
}

export async function upsertCard(card: MaintenanceCard): Promise<MaintenanceCard> {
  try {
    const db = await initDatabase();
    await db.query(UPSERT_CARD_SQL, cardToParams(card));
    return card;
  } catch (error) {
    console.error("[PostgreSQL] upsertCard failed:", error);
    throw new Error("فشل حفظ بطاقة الصيانة في قاعدة البيانات.", { cause: error });
  }
}

export async function deleteCardById(id: string): Promise<boolean> {
  try {
    const db = await initDatabase();
    const res = await db.query<{ id: string }>(
      `DELETE FROM maintenance_cards WHERE id = $1 RETURNING id`,
      [id]
    );
    return res.rows.length > 0;
  } catch (error) {
    console.error("[PostgreSQL] deleteCardById failed:", error);
    throw new Error("فشل حذف بطاقة الصيانة من قاعدة البيانات.", { cause: error });
  }
}

export async function clearAllCards(): Promise<void> {
  try {
    const db = await initDatabase();
    await db.query(`DELETE FROM maintenance_cards`);
  } catch (error) {
    console.error("[PostgreSQL] clearAllCards failed:", error);
    throw new Error("فشل تهيئة قاعدة البيانات.", { cause: error });
  }
}

export async function replaceAllCards(cards: MaintenanceCard[]): Promise<void> {
  try {
    const db = await initDatabase();
    await db.transaction(async (tx) => {
      await tx.query(`DELETE FROM maintenance_cards`);
      for (const card of cards) {
        if (!card || typeof card.id !== "string") continue;
        await tx.query(UPSERT_CARD_SQL, cardToParams(card));
      }
    });
  } catch (error) {
    console.error("[PostgreSQL] replaceAllCards failed:", error);
    throw new Error("فشل استيراد البطاقات إلى قاعدة البيانات.", { cause: error });
  }
}

export async function closeDatabase(): Promise<void> {
  if (executor) {
    const current = executor;
    executor = null;
    initPromise = null;
    await current.close();
  }
}
