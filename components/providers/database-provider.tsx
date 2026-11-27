"use client";

import type { Database, SqlValue } from "sql.js";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { exportDatabaseBytes, openDatabase, persistDatabase, replaceDatabase, resetDatabase } from "@/lib/db/client";
import type { DbParams } from "@/lib/types";

type DatabaseContextValue = {
  ready: boolean;
  error: string | null;
  version: number;
  query: <T>(sql: string, params?: DbParams) => T[];
  first: <T>(sql: string, params?: DbParams) => T | null;
  execute: (sql: string, params?: DbParams) => void;
  runBatch: (statements: { sql: string; params?: DbParams }[]) => void;
  exportData: () => Uint8Array | null;
  importData: (bytes: Uint8Array) => Promise<void>;
  reset: () => Promise<void>;
};

const DatabaseContext = createContext<DatabaseContextValue | null>(null);

export function DatabaseProvider({ children }: { children: ReactNode }) {
  const dbRef = useRef<Database | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let cancelled = false;

    openDatabase()
      .then((db) => {
        if (cancelled) {
          db.close();
          return;
        }
        dbRef.current = db;
        setReady(true);
      })
      .catch((cause: unknown) => {
        if (!cancelled) {
          setError(cause instanceof Error ? cause.message : "Impossible d'ouvrir la base de données");
        }
      });

    return () => {
      cancelled = true;
      if (timerRef.current) clearTimeout(timerRef.current);
      dbRef.current?.close();
      dbRef.current = null;
    };
  }, []);

  const schedulePersist = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      const db = dbRef.current;
      if (!db) return;
      persistDatabase(db).catch((cause: unknown) => {
        setError(cause instanceof Error ? cause.message : "Sauvegarde impossible");
      });
    }, 250);
  }, []);

  useEffect(() => {
    const flush = () => {
      const db = dbRef.current;
      if (db) void persistDatabase(db);
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") flush();
    };

    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, []);

  const query = useCallback(
    <T,>(sql: string, params: DbParams = []): T[] => {
      void ready;
      void version;
      const db = dbRef.current;
      if (!db) return [];
      const statement = db.prepare(sql);
      try {
        statement.bind(params as SqlValue[]);
        const rows: T[] = [];
        while (statement.step()) {
          rows.push(statement.getAsObject() as unknown as T);
        }
        return rows;
      } finally {
        statement.free();
      }
    },
    [ready, version],
  );

  const first = useCallback(
    <T,>(sql: string, params: DbParams = []): T | null => query<T>(sql, params)[0] ?? null,
    [query],
  );

  const execute = useCallback(
    (sql: string, params: DbParams = []) => {
      const db = dbRef.current;
      if (!db) return;
      db.run(sql, params);
      schedulePersist();
      setVersion((value) => value + 1);
    },
    [schedulePersist],
  );

  const runBatch = useCallback(
    (statements: { sql: string; params?: DbParams }[]) => {
      const db = dbRef.current;
      if (!db) return;
      db.run("BEGIN TRANSACTION");
      try {
        for (const statement of statements) {
          db.run(statement.sql, statement.params ?? []);
        }
        db.run("COMMIT");
        schedulePersist();
        setVersion((value) => value + 1);
      } catch (cause) {
        db.run("ROLLBACK");
        throw cause;
      }
    },
    [schedulePersist],
  );

  const exportData = useCallback(() => {
    const db = dbRef.current;
    return db ? exportDatabaseBytes(db) : null;
  }, []);

  const importData = useCallback(
    async (bytes: Uint8Array) => {
      const next = await replaceDatabase(dbRef.current, bytes);
      if (timerRef.current) clearTimeout(timerRef.current);
      dbRef.current = next;
      setVersion((value) => value + 1);
    },
    [],
  );

  const reset = useCallback(async () => {
    const next = await resetDatabase(dbRef.current);
    if (timerRef.current) clearTimeout(timerRef.current);
    dbRef.current = next;
    setVersion((value) => value + 1);
  }, []);

  const value = useMemo<DatabaseContextValue>(
    () => ({ ready, error, version, query, first, execute, runBatch, exportData, importData, reset }),
    [ready, error, version, query, first, execute, runBatch, exportData, importData, reset],
  );

  return <DatabaseContext.Provider value={value}>{children}</DatabaseContext.Provider>;
}

export function useDatabase(): DatabaseContextValue {
  const context = useContext(DatabaseContext);
  if (!context) {
    throw new Error("useDatabase doit être utilisé dans DatabaseProvider");
  }
  return context;
}

export function useDbQuery<T>(sql: string, params: DbParams = []): T[] {
  const { query, ready } = useDatabase();
  const key = JSON.stringify(params);
  return useMemo(
    () => (ready ? query<T>(sql, JSON.parse(key) as DbParams) : []),
    [ready, query, sql, key],
  );
}
