-- Migration 003: Dual-Portal Architecture (Admin Portal + House Owner Portal) & 3-Role RBAC (SQLite)

CREATE TABLE users_new (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    full_name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    phone TEXT DEFAULT '',
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'HOUSE_OWNER' CHECK (role IN ('SUPER_ADMIN', 'PROJECT_ADMIN', 'HOUSE_OWNER')),
    preferred_lang TEXT NOT NULL DEFAULT 'bi' CHECK (preferred_lang IN ('en', 'ta', 'bi')),
    is_active INTEGER NOT NULL DEFAULT 1,
    last_login_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

INSERT INTO users_new (id, full_name, email, phone, password_hash, role, preferred_lang, is_active, last_login_at, created_at, updated_at)
SELECT
    id, full_name, email, phone, password_hash,
    CASE role
      WHEN 'admin' THEN 'SUPER_ADMIN'
      WHEN 'manager' THEN 'PROJECT_ADMIN'
      WHEN 'viewer' THEN 'HOUSE_OWNER'
      WHEN 'SUPER_ADMIN' THEN 'SUPER_ADMIN'
      WHEN 'PROJECT_ADMIN' THEN 'PROJECT_ADMIN'
      ELSE 'HOUSE_OWNER'
    END,
    preferred_lang, is_active, last_login_at, created_at, updated_at
FROM users;

DROP TABLE users;
ALTER TABLE users_new RENAME TO users;

CREATE TABLE IF NOT EXISTS project_assignments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id INTEGER NOT NULL REFERENCES projects(id),
    user_id INTEGER NOT NULL REFERENCES users(id),
    assignment_role TEXT NOT NULL CHECK (assignment_role IN ('HOUSE_OWNER', 'PROJECT_ADMIN')),
    assigned_by INTEGER REFERENCES users(id),
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    UNIQUE(project_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_sq_proj_assign_user ON project_assignments(user_id);
CREATE INDEX IF NOT EXISTS idx_sq_proj_assign_project ON project_assignments(project_id);

CREATE TABLE IF NOT EXISTS project_updates (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id INTEGER NOT NULL REFERENCES projects(id),
    floor_id INTEGER REFERENCES floors(id),
    title TEXT NOT NULL,
    description TEXT DEFAULT '',
    update_type TEXT NOT NULL DEFAULT 'progress' CHECK (update_type IN ('progress', 'milestone', 'photo', 'inspection', 'delivery', 'general')),
    progress_pct REAL,
    photo_key TEXT DEFAULT '',
    photo_provider TEXT DEFAULT '',
    photo_url TEXT DEFAULT '',
    photo_mime TEXT DEFAULT '',
    original_filename TEXT DEFAULT '',
    is_deleted INTEGER NOT NULL DEFAULT 0,
    created_by INTEGER REFERENCES users(id),
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

CREATE INDEX IF NOT EXISTS idx_sq_updates_project ON project_updates(project_id) WHERE is_deleted = 0;

CREATE TABLE IF NOT EXISTS notifications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id INTEGER NOT NULL REFERENCES projects(id),
    user_id INTEGER REFERENCES users(id),
    event_type TEXT NOT NULL CHECK (event_type IN ('update', 'bill', 'payment', 'progress', 'photo', 'expense', 'assignment')),
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    entity_type TEXT DEFAULT '',
    entity_id INTEGER,
    is_read INTEGER NOT NULL DEFAULT 0,
    read_at TEXT,
    created_by INTEGER REFERENCES users(id),
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

CREATE INDEX IF NOT EXISTS idx_sq_notif_project_user ON notifications(project_id, user_id, is_read);
