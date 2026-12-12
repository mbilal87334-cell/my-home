-- Migration 003: Dual-Portal Architecture (Admin Portal + House Owner Portal) & 3-Role RBAC (PostgreSQL)
-- Safe, idempotent, preserves all existing users, projects, expenses, bills, labour, and settings.

-- 1. Upgrade users.role to enterprise 3-role RBAC: SUPER_ADMIN, PROJECT_ADMIN, HOUSE_OWNER
DO $$
DECLARE
  c RECORD;
BEGIN
  FOR c IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'users'::regclass AND contype = 'c'
  LOOP
    EXECUTE format('ALTER TABLE users DROP CONSTRAINT IF EXISTS %I', c.conname);
  END LOOP;
END $$;

UPDATE users SET role = 'SUPER_ADMIN' WHERE role = 'admin';
UPDATE users SET role = 'PROJECT_ADMIN' WHERE role = 'manager';
UPDATE users SET role = 'HOUSE_OWNER' WHERE role = 'viewer';

ALTER TABLE users ALTER COLUMN role SET DEFAULT 'HOUSE_OWNER';
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
ALTER TABLE users ADD CONSTRAINT users_role_check CHECK (
  role IN ('SUPER_ADMIN', 'PROJECT_ADMIN', 'HOUSE_OWNER')
);

-- 2. Project Assignments (connects HOUSE_OWNER and PROJECT_ADMIN users to specific houses)
CREATE TABLE IF NOT EXISTS project_assignments (
    id SERIAL PRIMARY KEY,
    project_id INTEGER NOT NULL REFERENCES projects(id),
    user_id INTEGER NOT NULL REFERENCES users(id),
    assignment_role TEXT NOT NULL CHECK (assignment_role IN ('HOUSE_OWNER', 'PROJECT_ADMIN')),
    assigned_by INTEGER REFERENCES users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(project_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_pg_proj_assign_user ON project_assignments(user_id);
CREATE INDEX IF NOT EXISTS idx_pg_proj_assign_project ON project_assignments(project_id);

-- 3. Construction Updates & Photo Gallery (posted by Admin, viewed by House Owner)
CREATE TABLE IF NOT EXISTS project_updates (
    id SERIAL PRIMARY KEY,
    project_id INTEGER NOT NULL REFERENCES projects(id),
    floor_id INTEGER REFERENCES floors(id),
    title TEXT NOT NULL,
    description TEXT DEFAULT '',
    update_type TEXT NOT NULL DEFAULT 'progress' CHECK (update_type IN ('progress', 'milestone', 'photo', 'inspection', 'delivery', 'general')),
    progress_pct DOUBLE PRECISION,
    photo_key TEXT DEFAULT '',
    photo_provider TEXT DEFAULT '',
    photo_url TEXT DEFAULT '',
    photo_mime TEXT DEFAULT '',
    original_filename TEXT DEFAULT '',
    is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
    created_by INTEGER REFERENCES users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_pg_updates_project ON project_updates(project_id) WHERE is_deleted = FALSE;

-- 4. Owner & Project Notifications (strictly isolated by project_id and user_id)
CREATE TABLE IF NOT EXISTS notifications (
    id SERIAL PRIMARY KEY,
    project_id INTEGER NOT NULL REFERENCES projects(id),
    user_id INTEGER REFERENCES users(id),
    event_type TEXT NOT NULL CHECK (event_type IN ('update', 'bill', 'payment', 'progress', 'photo', 'expense', 'assignment')),
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    entity_type TEXT DEFAULT '',
    entity_id INTEGER,
    is_read BOOLEAN NOT NULL DEFAULT FALSE,
    read_at TIMESTAMPTZ,
    created_by INTEGER REFERENCES users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_pg_notif_project_user ON notifications(project_id, user_id, is_read);
