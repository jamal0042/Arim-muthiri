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

function ensureSchema(db: Database): void {
  db.run(SCHEMA_SQL);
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
