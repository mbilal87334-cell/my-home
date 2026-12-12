import { Pool } from 'pg';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const PROJECT_ROOT = path.resolve(__dirname, '..', '..', '..');
export const BACKEND_ROOT = path.resolve(__dirname, '..', '..');
export const DEFAULT_DB_PATH = path.join(BACKEND_ROOT, 'data', 'construction_v2.db');
export const LEGACY_SQLITE_PATH = path.join(BACKEND_ROOT, 'data', 'construction.db');
export const DEFAULT_BACKUP_DIR = path.join(BACKEND_ROOT, 'backups');
export const DEFAULT_BILLS_DIR = path.join(BACKEND_ROOT, 'storage', 'bills');
export const PG_MIGRATION_PATH = path.join(PROJECT_ROOT, 'database', 'migrations', '001_initial_postgresql.sql');
export const SQLITE_MIGRATION_PATH = path.join(PROJECT_ROOT, 'database', 'migrations', '001_initial_sqlite.sql');

export function round2(value) {
  const num = Number(value || 0);
  if (!Number.isFinite(num)) return 0;
  return Math.round((num + Number.EPSILON) * 100) / 100;
}

function adaptSqlForSqlite(sql, params = []) {
  // Replace $1, $2, ... with ? and reorder params if placeholders repeat or appear out of order
  const orderedParams = [];
  const convertedSql = sql.replace(/\$(\d+)/g, (_m, idxStr) => {
    const idx = Number(idxStr) - 1;
    orderedParams.push(params[idx]);
    return '?';
  });
  return {
    sql: convertedSql
      .replace(/\bNOW\(\)/gi, "datetime('now', 'localtime')")
      .replace(/\bILIKE\b/gi, 'LIKE'),
    params: orderedParams.length > 0 || /\$(\d+)/.test(sql) ? orderedParams : params,
  };
}

function normalizeSqliteParams(params) {
  return params.map((p) => {
    if (typeof p === 'boolean') return p ? 1 : 0;
    if (p === undefined) return null;
    return p;
  });
}

function createSqliteWrapper(sqliteDb) {
  const execRaw = (sql, params = []) => {
    const adapted = adaptSqlForSqlite(sql, params);
    const normParams = normalizeSqliteParams(adapted.params);
    const stmt = sqliteDb.prepare(adapted.sql);
    const trimmed = adapted.sql.trim().toUpperCase();
    const returnsRows =
      trimmed.startsWith('SELECT') ||
      trimmed.startsWith('WITH') ||
      trimmed.includes('RETURNING');

    if (returnsRows) {
      const rows = stmt.all(...normParams);
      return {
        rows,
        rowCount: rows.length,
        lastInsertId: rows[0]?.id ?? null,
      };
    }
    const info = stmt.run(...normParams);
    return {
      rows: [],
      rowCount: info.changes ?? 0,
      lastInsertId: info.lastInsertRowid ? Number(info.lastInsertRowid) : null,
    };
  };

  return {
    isPostgres: false,
    raw: sqliteDb,
    async query(sql, params = []) {
      return execRaw(sql, params);
    },
    async all(sql, params = []) {
      return execRaw(sql, params).rows;
    },
    async get(sql, params = []) {
      return execRaw(sql, params).rows[0] ?? null;
    },
    async run(sql, params = []) {
      return execRaw(sql, params);
    },
    async exec(sql) {
      sqliteDb.exec(sql);
    },
    async transaction(fn) {
      sqliteDb.exec('BEGIN');
      try {
        const res = await fn(this);
        sqliteDb.exec('COMMIT');
        return res;
      } catch (err) {
        sqliteDb.exec('ROLLBACK');
        throw err;
      }
    },
    async close() {
      sqliteDb.close();
    },
  };
}

function createPgWrapper(pool) {
  const makeExecutor = (client) => ({
    isPostgres: true,
    raw: pool,
    async query(sql, params = []) {
      const res = await client.query(sql, params);
      return {
        rows: res.rows,
        rowCount: res.rowCount ?? res.rows.length,
        lastInsertId: res.rows[0]?.id ?? null,
      };
    },
    async all(sql, params = []) {
      const res = await client.query(sql, params);
      return res.rows;
    },
    async get(sql, params = []) {
      const res = await client.query(sql, params);
      return res.rows[0] ?? null;
    },
    async run(sql, params = []) {
      const res = await client.query(sql, params);
      return {
        rows: res.rows,
        rowCount: res.rowCount ?? 0,
        lastInsertId: res.rows[0]?.id ?? null,
      };
    },
    async exec(sql) {
      await client.query(sql);
    },
  });

  const base = makeExecutor(pool);
  return {
    ...base,
    async transaction(fn) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const tx = makeExecutor(client);
        const res = await fn(tx);
        await client.query('COMMIT');
        return res;
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    },
    async close() {
      await pool.end();
    },
  };
}

export function sanitizeDatabaseUrl(raw) {
  if (!raw) return '';
  let val = String(raw).trim();
  const match = val.match(/(postgres(?:ql)?:\/\/[^\s'"]+)/i);
  if (match) {
    return match[1];
  }
  throw new Error(
    'Invalid DATABASE_URL format: it must start with "postgresql://" (remove any "psql", "-h", or quotes).'
  );
}

export async function createDatabase({
  databaseUrl = process.env.DATABASE_URL,
  sqlitePath = DEFAULT_DB_PATH,
} = {}) {
  let db;
  if (databaseUrl) {
    const cleanUrl = sanitizeDatabaseUrl(databaseUrl);
    const isLocalHost = cleanUrl.includes('localhost') || cleanUrl.includes('127.0.0.1');
    const ssl =
      process.env.PGSSLMODE === 'disable' || isLocalHost
        ? false
        : { rejectUnauthorized: false };
    const pool = new Pool({ connectionString: cleanUrl, ssl });
    db = createPgWrapper(pool);
    const sql = fs.readFileSync(PG_MIGRATION_PATH, 'utf8');
    await db.exec(sql);
    await db.run(
      `INSERT INTO schema_migrations (version) VALUES ($1) ON CONFLICT (version) DO NOTHING`,
      ['001_initial_postgresql']
    );
  } else {
    const { DatabaseSync } = await import('node:sqlite');
    if (sqlitePath !== ':memory:') {
      fs.mkdirSync(path.dirname(sqlitePath), { recursive: true });
    }
    const sqlite = new DatabaseSync(sqlitePath);
    sqlite.exec('PRAGMA foreign_keys = ON;');
    if (sqlitePath !== ':memory:') {
      sqlite.exec('PRAGMA journal_mode = WAL;');
    }
    db = createSqliteWrapper(sqlite);
    const sql = fs.readFileSync(SQLITE_MIGRATION_PATH, 'utf8');
    await db.exec(sql);
    await db.run(
      `INSERT OR IGNORE INTO schema_migrations (version) VALUES ($1)`,
      ['001_initial_sqlite']
    );
  }
  return db;
}

export async function writeAuditLog(
  db,
  { userId = null, entityType, entityId = null, action, summary, oldData = null, newData = null }
) {
  await db.run(
    `INSERT INTO audit_logs (user_id, entity_type, entity_id, action, summary, old_data_json, new_data_json)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [
      userId,
      entityType,
      entityId,
      action,
      summary,
      oldData !== null ? JSON.stringify(oldData) : null,
      newData !== null ? JSON.stringify(newData) : null,
    ]
  );
}

export async function createFullSnapshot(db, { backupType = 'manual', notes = '', userId = null } = {}) {
  const dump = {
    version: '2.0.0',
    exported_at: new Date().toISOString(),
    projects: await db.all('SELECT * FROM projects'),
    floors: await db.all('SELECT * FROM floors ORDER BY sort_order ASC'),
    expense_categories: await db.all('SELECT * FROM expense_categories ORDER BY sort_order ASC'),
    suppliers: await db.all('SELECT * FROM suppliers ORDER BY id ASC'),
    contractors: await db.all('SELECT * FROM contractors ORDER BY id ASC'),
    expenses: await db.all('SELECT * FROM expenses ORDER BY id ASC'),
    payments: await db.all('SELECT * FROM payments ORDER BY id ASC'),
    labour_workers: await db.all('SELECT * FROM labour_workers ORDER BY id ASC'),
    labour_attendance: await db.all('SELECT * FROM labour_attendance ORDER BY id ASC'),
    labour_transactions: await db.all('SELECT * FROM labour_transactions ORDER BY id ASC'),
    bills_attachments: await db.all('SELECT * FROM bills_attachments ORDER BY id ASC'),
    materials: await db.all('SELECT * FROM materials ORDER BY id ASC'),
    inventory_movements: await db.all('SELECT * FROM inventory_movements ORDER BY id ASC'),
    budget_allocations: await db.all('SELECT * FROM budget_allocations ORDER BY id ASC'),
    construction_stages: await db.all('SELECT * FROM construction_stages ORDER BY stage_order ASC'),
  };

  const jsonStr = JSON.stringify(dump);
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const filename = `dream_home_backup_${stamp}_${backupType}.json`;

  const res = await db.run(
    `INSERT INTO backups (filename, storage_type, size_bytes, backup_type, snapshot_json, notes, created_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
    [filename, 'json_snapshot', Buffer.byteLength(jsonStr, 'utf8'), backupType, jsonStr, notes || '', userId]
  );

  await writeAuditLog(db, {
    userId,
    entityType: 'backup',
    entityId: res.lastInsertId,
    action: 'BACKUP',
    summary: `Created ${backupType} cloud snapshot backup: ${filename}`,
    newData: { filename, size_bytes: Buffer.byteLength(jsonStr, 'utf8') },
  });

  return {
    id: res.lastInsertId,
    filename,
    size_bytes: Buffer.byteLength(jsonStr, 'utf8'),
    backup_type: backupType,
    notes,
  };
}
