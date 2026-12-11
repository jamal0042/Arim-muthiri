import type { Database, SqlJsStatic } from "sql.js";
import { clearDatabaseBytes, loadDatabaseBytes, saveDatabaseBytes } from "@/lib/db/persistence";
import { SCHEMA_SQL } from "@/lib/db/schema";

let sqlPromise: Promise<SqlJsStatic> | null = null;

async function getSql(): Promise<SqlJsStatic> {
  if (!sqlPromise) {
    sqlPromise = import("sql.js").then((module) =>
      module.default({ locateFile: () => "/sql-wasm.wasm" }),
    );
  }
  return sqlPromise;
}

function addColumnIfMissing(db: Database, table: string, column: string, definition: string): void {
  const tableInfo = db.exec(`PRAGMA table_info(${table})`)[0];
  const columns = new Set((tableInfo?.values ?? []).map((row) => String(row[1])));
  if (!columns.has(column)) {
    db.run(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

function ensureSchema(db: Database): void {
  db.run(SCHEMA_SQL);
  addColumnIfMissing(db, "members", "avance", "REAL NOT NULL DEFAULT 0");
  addColumnIfMissing(db, "contributions", "groupe_id", "TEXT NOT NULL DEFAULT ''");
  addColumnIfMissing(db, "aids", "date_limite", "TEXT NOT NULL DEFAULT ''");
  addColumnIfMissing(db, "aids", "date_versement", "TEXT NOT NULL DEFAULT ''");
  addColumnIfMissing(db, "asset_movements", "beneficiaire", "TEXT NOT NULL DEFAULT ''");
  addColumnIfMissing(db, "asset_movements", "montant_location", "REAL NOT NULL DEFAULT 0");
  addColumnIfMissing(db, "asset_movements", "exonere", "INTEGER NOT NULL DEFAULT 0");
  addColumnIfMissing(db, "asset_movements", "etat_retour", "TEXT NOT NULL DEFAULT ''");
  db.run("CREATE INDEX IF NOT EXISTS idx_contributions_groupe ON contributions(groupe_id)");
  db.run("CREATE INDEX IF NOT EXISTS idx_aids_date_limite ON aids(date_limite)");
  db.run("CREATE INDEX IF NOT EXISTS idx_aids_member ON aids(member_id)");
  db.run("INSERT OR REPLACE INTO settings (key, value) VALUES ('schema_version', '5')");
}

export async function openDatabase(): Promise<Database> {
  const SQL = await getSql();
  const saved = await loadDatabaseBytes();
  const db = saved ? new SQL.Database(saved) : new SQL.Database();
  ensureSchema(db);
  if (!saved) {
    await saveDatabaseBytes(db.export());
  }
  return db;
}

export async function persistDatabase(db: Database): Promise<void> {
  await saveDatabaseBytes(db.export());
}

export function exportDatabaseBytes(db: Database): Uint8Array {
  return db.export();
}

export async function replaceDatabase(current: Database | null, bytes: Uint8Array): Promise<Database> {
  const SQL = await getSql();
  const next = new SQL.Database(bytes);
  ensureSchema(next);
  await saveDatabaseBytes(next.export());
  current?.close();
  return next;
}

export async function resetDatabase(current: Database | null): Promise<Database> {
  const SQL = await getSql();
  await clearDatabaseBytes();
  const next = new SQL.Database();
  ensureSchema(next);
  await saveDatabaseBytes(next.export());
  current?.close();
  return next;
}
