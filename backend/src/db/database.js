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
export const PG_MIGRATION_002_PATH = path.join(PROJECT_ROOT, 'database', 'migrations', '002_multi_project_postgresql.sql');
export const SQLITE_MIGRATION_002_PATH = path.join(PROJECT_ROOT, 'database', 'migrations', '002_multi_project_sqlite.sql');
export const PG_MIGRATION_003_PATH = path.join(PROJECT_ROOT, 'database', 'migrations', '003_portals_rbac_postgresql.sql');
export const SQLITE_MIGRATION_003_PATH = path.join(PROJECT_ROOT, 'database', 'migrations', '003_portals_rbac_sqlite.sql');
export const PG_MIGRATION_004_PATH = path.join(PROJECT_ROOT, 'database', 'migrations', '004_smart_platform_postgresql.sql');
export const SQLITE_MIGRATION_004_PATH = path.join(PROJECT_ROOT, 'database', 'migrations', '004_smart_platform_sqlite.sql');
export const PG_MIGRATION_005_PATH = path.join(PROJECT_ROOT, 'database', 'migrations', '005_advanced_erp_postgresql.sql');
export const SQLITE_MIGRATION_005_PATH = path.join(PROJECT_ROOT, 'database', 'migrations', '005_advanced_erp_sqlite.sql');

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
    await db.exec(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version TEXT PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);
    const mig001Done = await db.get(
      `SELECT version FROM schema_migrations WHERE version = $1`,
      ['001_initial_postgresql']
    );
    if (!mig001Done) {
      const sql = fs.readFileSync(PG_MIGRATION_PATH, 'utf8');
      await db.transaction(async (tx) => {
        await tx.exec(sql);
        await tx.run(
          `INSERT INTO schema_migrations (version) VALUES ($1) ON CONFLICT (version) DO NOTHING`,
          ['001_initial_postgresql']
        );
      });
    }
    const mig002Done = await db.get(
      `SELECT version FROM schema_migrations WHERE version = $1`,
      ['002_multi_project_postgresql']
    );
    if (!mig002Done) {
      const sql2 = fs.readFileSync(PG_MIGRATION_002_PATH, 'utf8');
      await db.transaction(async (tx) => {
        await tx.exec(sql2);
        await tx.run(
          `INSERT INTO schema_migrations (version) VALUES ($1) ON CONFLICT (version) DO NOTHING`,
          ['002_multi_project_postgresql']
        );
      });
    }
    const mig003Done = await db.get(
      `SELECT version FROM schema_migrations WHERE version = $1`,
      ['003_portals_rbac_postgresql']
    );
    if (!mig003Done) {
      const sql3 = fs.readFileSync(PG_MIGRATION_003_PATH, 'utf8');
      await db.transaction(async (tx) => {
        await tx.exec(sql3);
        await tx.run(
          `INSERT INTO schema_migrations (version) VALUES ($1) ON CONFLICT (version) DO NOTHING`,
          ['003_portals_rbac_postgresql']
        );
      });
    }
    const mig004Done = await db.get(
      `SELECT version FROM schema_migrations WHERE version = $1`,
      ['004_smart_platform_postgresql']
    );
    if (!mig004Done) {
      const sql4 = fs.readFileSync(PG_MIGRATION_004_PATH, 'utf8');
      await db.transaction(async (tx) => {
        await tx.exec(sql4);
        await tx.run(
          `INSERT INTO schema_migrations (version) VALUES ($1) ON CONFLICT (version) DO NOTHING`,
          ['004_smart_platform_postgresql']
        );
      });
    }
    const mig005Done = await db.get(
      `SELECT version FROM schema_migrations WHERE version = $1`,
      ['005_advanced_erp_postgresql']
    );
    if (!mig005Done) {
      const sql5 = fs.readFileSync(PG_MIGRATION_005_PATH, 'utf8');
      await db.transaction(async (tx) => {
        await tx.exec(sql5);
        await tx.run(
          `INSERT INTO schema_migrations (version) VALUES ($1) ON CONFLICT (version) DO NOTHING`,
          ['005_advanced_erp_postgresql']
        );
      });
    }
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
    await db.exec(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version TEXT PRIMARY KEY,
        applied_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
      );
    `);
    const mig001Done = await db.get(
      `SELECT version FROM schema_migrations WHERE version = $1`,
      ['001_initial_sqlite']
    );
    if (!mig001Done) {
      const sql = fs.readFileSync(SQLITE_MIGRATION_PATH, 'utf8');
      await db.exec(sql);
      await db.run(
        `INSERT OR IGNORE INTO schema_migrations (version) VALUES ($1)`,
        ['001_initial_sqlite']
      );
    }
    const mig002Done = await db.get(
      `SELECT version FROM schema_migrations WHERE version = $1`,
      ['002_multi_project_sqlite']
    );
    if (!mig002Done) {
      const sql2 = fs.readFileSync(SQLITE_MIGRATION_002_PATH, 'utf8');
      sqlite.exec('PRAGMA foreign_keys = OFF;');
      try {
        await db.transaction(async (tx) => {
          await tx.exec(sql2);
          await tx.run(
            `INSERT OR IGNORE INTO schema_migrations (version) VALUES ($1)`,
            ['002_multi_project_sqlite']
          );
        });
      } finally {
        sqlite.exec('PRAGMA foreign_keys = ON;');
      }
    }
    const mig003Done = await db.get(
      `SELECT version FROM schema_migrations WHERE version = $1`,
      ['003_portals_rbac_sqlite']
    );
    if (!mig003Done) {
      const sql3 = fs.readFileSync(SQLITE_MIGRATION_003_PATH, 'utf8');
      sqlite.exec('PRAGMA foreign_keys = OFF;');
      try {
        await db.transaction(async (tx) => {
          await tx.exec(sql3);
          await tx.run(
            `INSERT OR IGNORE INTO schema_migrations (version) VALUES ($1)`,
            ['003_portals_rbac_sqlite']
          );
        });
      } finally {
        sqlite.exec('PRAGMA foreign_keys = ON;');
      }
    }
    const mig004Done = await db.get(
      `SELECT version FROM schema_migrations WHERE version = $1`,
      ['004_smart_platform_sqlite']
    );
    if (!mig004Done) {
      const sql4 = fs.readFileSync(SQLITE_MIGRATION_004_PATH, 'utf8');
      sqlite.exec('PRAGMA foreign_keys = OFF;');
      try {
        await db.transaction(async (tx) => {
          await tx.exec(sql4);
          await tx.run(
            `INSERT OR IGNORE INTO schema_migrations (version) VALUES ($1)`,
            ['004_smart_platform_sqlite']
          );
        });
      } finally {
        sqlite.exec('PRAGMA foreign_keys = ON;');
      }
    }
    const mig005Done = await db.get(
      `SELECT version FROM schema_migrations WHERE version = $1`,
      ['005_advanced_erp_sqlite']
    );
    if (!mig005Done) {
      const sql5 = fs.readFileSync(SQLITE_MIGRATION_005_PATH, 'utf8');
      sqlite.exec('PRAGMA foreign_keys = OFF;');
      try {
        await db.transaction(async (tx) => {
          await tx.exec(sql5);
          await tx.run(
            `INSERT OR IGNORE INTO schema_migrations (version) VALUES ($1)`,
            ['005_advanced_erp_sqlite']
          );
        });
      } finally {
        sqlite.exec('PRAGMA foreign_keys = ON;');
      }
    }
  }
  return db;
}

export async function writeAuditLog(
  db,
  { userId = null, projectId = null, entityType, entityId = null, action, summary, oldData = null, newData = null }
) {
  await db.run(
    `INSERT INTO audit_logs (user_id, project_id, entity_type, entity_id, action, summary, old_data_json, new_data_json)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [
      userId,
      projectId,
      entityType,
      entityId,
      action,
      summary,
      oldData !== null ? JSON.stringify(oldData) : null,
      newData !== null ? JSON.stringify(newData) : null,
    ]
  );
}

export async function notifyProjectOwners(
  db,
  { projectId, eventType, title, message, entityType = '', entityId = null, actorId = null }
) {
  if (!projectId) return;
  try {
    const pid = Number(projectId);
    const assigned = await db.all(
      `SELECT u.id
       FROM project_assignments pa
       JOIN users u ON u.id = pa.user_id
       WHERE pa.project_id = $1 AND pa.assignment_role = 'HOUSE_OWNER' AND u.is_active = TRUE`,
      [pid]
    );
    const recipientIds = [...new Set(assigned.map((r) => Number(r.id)))];

    if (recipientIds.length === 0) {
      await db.run(
        `INSERT INTO notifications (project_id, user_id, event_type, title, message, entity_type, entity_id, created_by)
         VALUES ($1, NULL, $2, $3, $4, $5, $6, $7)`,
        [pid, eventType, title, message, entityType, entityId, actorId]
      );
      return;
    }

    for (const uid of recipientIds) {
      await db.run(
        `INSERT INTO notifications (project_id, user_id, event_type, title, message, entity_type, entity_id, created_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [pid, uid, eventType, title, message, entityType, entityId, actorId]
      );
    }
  } catch {
    // Non-blocking notification log
  }
}

export async function createFullSnapshot(
  db,
  { backupType = 'manual', notes = '', userId = null, projectId = null } = {}
) {
  const pid = projectId ? Number(projectId) : null;
  const whereP = pid ? ' WHERE project_id = $1' : '';
  const whereProj = pid ? ' WHERE id = $1' : '';
  const params = pid ? [pid] : [];

  const projects = await db.all(`SELECT * FROM projects${whereProj} ORDER BY id ASC`, params);
  const dump = {
    version: '3.0.0',
    snapshot_scope: pid ? 'project' : 'global',
    project_id: pid,
    exported_at: new Date().toISOString(),
    projects,
    floors: await db.all(`SELECT * FROM floors${whereP} ORDER BY project_id ASC, sort_order ASC`, params),
    expense_categories: await db.all('SELECT * FROM expense_categories ORDER BY sort_order ASC'),
    suppliers: await db.all(`SELECT * FROM suppliers${whereP} ORDER BY id ASC`, params),
    contractors: await db.all(`SELECT * FROM contractors${whereP} ORDER BY id ASC`, params),
    expenses: await db.all(`SELECT * FROM expenses${whereP} ORDER BY id ASC`, params),
    payments: await db.all(`SELECT * FROM payments${whereP} ORDER BY id ASC`, params),
    labour_workers: await db.all(`SELECT * FROM labour_workers${whereP} ORDER BY id ASC`, params),
    labour_attendance: await db.all(`SELECT * FROM labour_attendance${whereP} ORDER BY id ASC`, params),
    labour_transactions: await db.all(`SELECT * FROM labour_transactions${whereP} ORDER BY id ASC`, params),
    bills_attachments: await db.all(`SELECT * FROM bills_attachments${whereP} ORDER BY id ASC`, params),
    materials: await db.all(`SELECT * FROM materials${whereP} ORDER BY id ASC`, params),
    inventory_movements: await db.all(`SELECT * FROM inventory_movements${whereP} ORDER BY id ASC`, params),
    budget_allocations: await db.all(`SELECT * FROM budget_allocations${whereP} ORDER BY id ASC`, params),
    construction_stages: await db.all(`SELECT * FROM construction_stages${whereP} ORDER BY project_id ASC, stage_order ASC`, params),
    project_rooms: await db.all(`SELECT * FROM project_rooms${whereP} ORDER BY id ASC`, params),
    purchase_orders: await db.all(`SELECT * FROM purchase_orders${whereP} ORDER BY id ASC`, params),
    project_reminders: await db.all(`SELECT * FROM project_reminders${whereP} ORDER BY id ASC`, params),
  };

  const jsonStr = JSON.stringify(dump);
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const prefix = pid ? `project_${pid}_backup` : 'dream_home_multi_backup';
  const filename = `${prefix}_${stamp}_${backupType}.json`;

  const res = await db.run(
    `INSERT INTO backups (project_id, filename, storage_type, size_bytes, backup_type, snapshot_json, notes, created_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
    [pid, filename, 'json_snapshot', Buffer.byteLength(jsonStr, 'utf8'), backupType, jsonStr, notes || '', userId]
  );

  await writeAuditLog(db, {
    userId,
    projectId: pid,
    entityType: 'backup',
    entityId: res.lastInsertId,
    action: 'BACKUP',
    summary: `Created ${backupType} cloud snapshot backup: ${filename}`,
    newData: { filename, size_bytes: Buffer.byteLength(jsonStr, 'utf8'), project_id: pid },
  });

  return {
    id: res.lastInsertId,
    project_id: pid,
    filename,
    size_bytes: Buffer.byteLength(jsonStr, 'utf8'),
    backup_type: backupType,
    notes,
  };
}
