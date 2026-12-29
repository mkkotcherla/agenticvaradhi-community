import fs from "node:fs";
import path from "node:path";
import initSqlJs, { type Database, type SqlJsStatic } from "sql.js";

let sqlJsPromise: Promise<SqlJsStatic> | null = null;

async function getSqlJs(): Promise<SqlJsStatic> {
  if (!sqlJsPromise) {
    sqlJsPromise = initSqlJs();
  }
  return sqlJsPromise;
}

/**
 * Storage abstraction designed for local ACID SQLite (sql.js) today and
 * drop-in PostgreSQL / CockroachDB transactional adapters in production.
 *
 * NOTE: Local SQLite file persistence is suitable for local verification and
 * single-node servers, NOT ephemeral serverless filesystems (see docs/DEPLOYMENT_COMPATIBILITY.md).
 */
export interface TransactionalStorageAdapter {
  readonly backend: "sqlite-local" | "postgres-production";
  exec(sql: string, params?: (string | number | null)[]): void;
  queryAll<T = Record<string, unknown>>(sql: string, params?: (string | number | null)[]): T[];
  queryOne<T = Record<string, unknown>>(sql: string, params?: (string | number | null)[]): T | null;
  transaction<T>(fn: () => T): T;
  persist(): void;
  close(): void;
  getDatabaseSizeBytes(): number;
}

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS nonces (
  tenant_id TEXT NOT NULL,
  nonce TEXT NOT NULL,
  issuer_id TEXT NOT NULL,
  audience TEXT NOT NULL,
  lease_id TEXT NOT NULL,
  operation TEXT NOT NULL,
  payload_digest TEXT NOT NULL,
  uses_count INTEGER NOT NULL DEFAULT 1 CHECK(uses_count >= 0),
  max_uses INTEGER NOT NULL DEFAULT 1 CHECK(max_uses >= 1),
  expires_at_ms INTEGER NOT NULL,
  created_at_ms INTEGER NOT NULL,
  PRIMARY KEY (tenant_id, nonce)
);

CREATE TABLE IF NOT EXISTS idempotency_records (
  tenant_id TEXT NOT NULL,
  idempotency_key TEXT NOT NULL,
  lease_id TEXT NOT NULL,
  operation TEXT NOT NULL,
  payload_digest TEXT NOT NULL,
  status TEXT NOT NULL,
  result_json TEXT,
  created_at_ms INTEGER NOT NULL,
  expires_at_ms INTEGER NOT NULL,
  PRIMARY KEY (tenant_id, idempotency_key)
);

CREATE TABLE IF NOT EXISTS revocations (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT NOT NULL,
  reason TEXT NOT NULL,
  actor_id TEXT NOT NULL,
  revoked_at_ms INTEGER NOT NULL,
  version INTEGER NOT NULL,
  UNIQUE (tenant_id, target_type, target_id)
);

CREATE TABLE IF NOT EXISTS delegation_links (
  tenant_id TEXT NOT NULL,
  parent_lease_id TEXT NOT NULL,
  child_lease_id TEXT NOT NULL,
  PRIMARY KEY (tenant_id, parent_lease_id, child_lease_id)
);

CREATE TABLE IF NOT EXISTS budgets (
  tenant_id TEXT NOT NULL,
  budget_id TEXT NOT NULL,
  scope_type TEXT NOT NULL,
  parent_budget_id TEXT,
  currency TEXT NOT NULL DEFAULT 'INR',
  allocated_minor INTEGER NOT NULL CHECK(allocated_minor >= 0),
  reserved_minor INTEGER NOT NULL DEFAULT 0 CHECK(reserved_minor >= 0),
  committed_minor INTEGER NOT NULL DEFAULT 0 CHECK(committed_minor >= 0),
  max_tx_minor INTEGER,
  expires_at_ms INTEGER,
  version INTEGER NOT NULL DEFAULT 1,
  CHECK(reserved_minor + committed_minor <= allocated_minor),
  PRIMARY KEY (tenant_id, budget_id)
);

CREATE TABLE IF NOT EXISTS budget_reservations (
  tenant_id TEXT NOT NULL,
  reservation_id TEXT NOT NULL,
  budget_id TEXT NOT NULL,
  agent_id TEXT NOT NULL,
  workflow_id TEXT NOT NULL,
  amount_minor INTEGER NOT NULL CHECK(amount_minor > 0),
  status TEXT NOT NULL CHECK(status IN ('reserved', 'committed', 'released', 'expired')),
  created_at_ms INTEGER NOT NULL,
  expires_at_ms INTEGER NOT NULL,
  PRIMARY KEY (tenant_id, reservation_id)
);

CREATE TABLE IF NOT EXISTS agent_states (
  tenant_id TEXT NOT NULL,
  agent_id TEXT NOT NULL,
  group_id TEXT,
  status TEXT NOT NULL CHECK(status IN ('active', 'restricted', 'paused', 'quarantined', 'revoked', 'recovery_pending')),
  reason TEXT NOT NULL,
  actor_id TEXT NOT NULL,
  incident_id TEXT,
  updated_at_ms INTEGER NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (tenant_id, agent_id)
);

CREATE TABLE IF NOT EXISTS system_flags (
  tenant_id TEXT NOT NULL,
  flag_key TEXT NOT NULL,
  flag_value TEXT NOT NULL,
  actor_id TEXT NOT NULL,
  updated_at_ms INTEGER NOT NULL,
  PRIMARY KEY (tenant_id, flag_key)
);
`;

export class SqliteAuthorityStore implements TransactionalStorageAdapter {
  readonly backend = "sqlite-local" as const;
  private db: Database;
  private readonly filePath: string | null;
  private readonly lockPath: string | null;
  private inTx = false;
  private recoveredFromCorruption = false;

  private constructor(db: Database, filePath: string | null, lockPath: string | null, recoveredFromCorruption: boolean) {
    this.db = db;
    this.filePath = filePath;
    this.lockPath = lockPath;
    this.recoveredFromCorruption = recoveredFromCorruption;
    this.db.run(SCHEMA_SQL);
  }

  static async open(filePath: string | null = null): Promise<SqliteAuthorityStore> {
    const SQL = await getSqlJs();
    let lockPath: string | null = null;
    if (filePath) {
      const dir = path.dirname(filePath);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      lockPath = `${filePath}.lock`;
      // Single-writer lockfile check
      if (fs.existsSync(lockPath)) {
        throw new Error(`SINGLE_WRITER_LOCK_HELD: Lockfile "${lockPath}" is already held by another writer.`);
      }
      fs.writeFileSync(lockPath, JSON.stringify({ pid: process.pid, acquiredAt: new Date().toISOString() }), { flag: "wx" });
    }

    let db: Database;
    let recoveredFromCorruption = false;
    if (filePath && fs.existsSync(filePath)) {
      try {
        const buf = fs.readFileSync(filePath);
        db = new SQL.Database(new Uint8Array(buf));
        // Integrity check to detect corrupted SQLite files on open
        const checkStmt = db.prepare("PRAGMA integrity_check;");
        checkStmt.step();
        const integrity = checkStmt.getAsObject() as { integrity_check?: string };
        checkStmt.free();
        if (integrity.integrity_check !== "ok") {
          throw new Error(`SQLite integrity_check failed: ${String(integrity.integrity_check)}`);
        }
      } catch {
        // Backup corrupted file and reinitialize cleanly (fail-safe corruption recovery)
        const corruptBackup = `${filePath}.corrupt.${Date.now()}`;
        fs.renameSync(filePath, corruptBackup);
        db = new SQL.Database();
        recoveredFromCorruption = true;
      }
    } else {
      db = new SQL.Database();
    }
    const store = new SqliteAuthorityStore(db, filePath, lockPath, recoveredFromCorruption);
    if (filePath) store.persist();
    return store;
  }

  wasRecoveredFromCorruption(): boolean {
    return this.recoveredFromCorruption;
  }

  exec(sql: string, params: (string | number | null)[] = []): void {
    const stmt = this.db.prepare(sql);
    try {
      stmt.bind(params);
      stmt.step();
    } finally {
      stmt.free();
    }
  }

  queryAll<T = Record<string, unknown>>(sql: string, params: (string | number | null)[] = []): T[] {
    const stmt = this.db.prepare(sql);
    const rows: T[] = [];
    try {
      stmt.bind(params);
      while (stmt.step()) {
        rows.push(stmt.getAsObject() as T);
      }
    } finally {
      stmt.free();
    }
    return rows;
  }

  queryOne<T = Record<string, unknown>>(sql: string, params: (string | number | null)[] = []): T | null {
    const all = this.queryAll<T>(sql, params);
    return all.length > 0 ? all[0] : null;
  }

  transaction<T>(fn: () => T): T {
    if (this.inTx) {
      return fn();
    }
    this.inTx = true;
    this.db.run("BEGIN IMMEDIATE");
    try {
      const result = fn();
      this.db.run("COMMIT");
      this.inTx = false;
      if (this.filePath) this.persist();
      return result;
    } catch (err) {
      try {
        this.db.run("ROLLBACK");
      } catch {
        // Ignore rollback error if transaction already aborted
      }
      this.inTx = false;
      throw err;
    }
  }

  persist(): void {
    if (!this.filePath) return;
    const dir = path.dirname(this.filePath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    const data = this.db.export();
    // Atomic temp-file write + fsync + rename for crash-consistent durability
    const tmp = `${this.filePath}.tmp`;
    const fd = fs.openSync(tmp, "w");
    try {
      fs.writeSync(fd, Buffer.from(data));
      fs.fsyncSync(fd);
    } finally {
      fs.closeSync(fd);
    }
    fs.renameSync(tmp, this.filePath);
  }

  getDatabaseSizeBytes(): number {
    return this.db.export().byteLength;
  }

  close(): void {
    if (this.filePath) this.persist();
    this.db.close();
    if (this.lockPath && fs.existsSync(this.lockPath)) {
      fs.unlinkSync(this.lockPath);
    }
  }
}
