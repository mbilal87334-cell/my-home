-- Migration 002: Multi-Home / Multi-Project ERP Architecture (PostgreSQL)
-- Safe, idempotent, preserves all existing Project #1 ("My Dream Home") data intact.

-- 1. Drop single-project CHECK constraint on projects(id = 1) & expand status options
DO $$
DECLARE
  c RECORD;
BEGIN
  FOR c IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'projects'::regclass AND contype = 'c'
  LOOP
    EXECUTE format('ALTER TABLE projects DROP CONSTRAINT IF EXISTS %I', c.conname);
  END LOOP;
END $$;

-- Ensure projects.id has an auto-incrementing sequence
CREATE SEQUENCE IF NOT EXISTS projects_id_seq;
ALTER TABLE projects ALTER COLUMN id SET DEFAULT nextval('projects_id_seq');
SELECT setval('projects_id_seq', COALESCE((SELECT MAX(id) FROM projects), 1), true);

ALTER TABLE projects ADD COLUMN IF NOT EXISTS project_code TEXT;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS owner_user_id INTEGER REFERENCES users(id);
ALTER TABLE projects ADD COLUMN IF NOT EXISTS owner_phone TEXT DEFAULT '';
ALTER TABLE projects ADD COLUMN IF NOT EXISTS address TEXT DEFAULT '';
ALTER TABLE projects ADD COLUMN IF NOT EXISTS city TEXT DEFAULT '';
ALTER TABLE projects ADD COLUMN IF NOT EXISTS construction_type TEXT DEFAULT 'Independent House';
ALTER TABLE projects ADD COLUMN IF NOT EXISTS num_floors INTEGER NOT NULL DEFAULT 3;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS project_image_url TEXT DEFAULT '';
ALTER TABLE projects ADD COLUMN IF NOT EXISTS project_image_key TEXT DEFAULT '';
ALTER TABLE projects ADD COLUMN IF NOT EXISTS project_image_provider TEXT DEFAULT '';
ALTER TABLE projects ADD COLUMN IF NOT EXISTS notes TEXT DEFAULT '';
ALTER TABLE projects ADD COLUMN IF NOT EXISTS is_archived BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS is_deleted BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE projects DROP CONSTRAINT IF EXISTS projects_budget_check;
ALTER TABLE projects ADD CONSTRAINT projects_budget_check CHECK (total_budget > 0);
ALTER TABLE projects DROP CONSTRAINT IF EXISTS projects_status_check;
ALTER TABLE projects ADD CONSTRAINT projects_status_check CHECK (
  status IN ('Not Started', 'Started', 'In Progress', 'On Hold', 'Paused', 'Completed', 'Archived')
);

UPDATE projects
SET project_code = COALESCE(NULLIF(project_code, ''), 'MDH-' || LPAD(id::TEXT, 4, '0')),
    owner_user_id = COALESCE(
      owner_user_id,
      (SELECT id FROM users ORDER BY CASE WHEN role = 'admin' THEN 0 ELSE 1 END, id ASC LIMIT 1)
    )
WHERE project_code IS NULL OR project_code = '' OR owner_user_id IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_pg_projects_code ON projects(project_code) WHERE is_deleted = FALSE;
CREATE INDEX IF NOT EXISTS idx_pg_projects_owner ON projects(owner_user_id) WHERE is_deleted = FALSE;

-- 2. Floors: scope by project_id and allow same floor slugs across different houses
ALTER TABLE floors ADD COLUMN IF NOT EXISTS project_id INTEGER NOT NULL DEFAULT 1 REFERENCES projects(id);
DO $$
DECLARE
  c RECORD;
BEGIN
  FOR c IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'floors'::regclass AND contype = 'u'
  LOOP
    EXECUTE format('ALTER TABLE floors DROP CONSTRAINT IF EXISTS %I', c.conname);
  END LOOP;
END $$;
CREATE UNIQUE INDEX IF NOT EXISTS idx_pg_floors_proj_slug ON floors(project_id, slug);
CREATE INDEX IF NOT EXISTS idx_pg_floors_project ON floors(project_id);

-- 3. Suppliers: scope by project_id so House A suppliers never appear in House B
ALTER TABLE suppliers ADD COLUMN IF NOT EXISTS project_id INTEGER NOT NULL DEFAULT 1 REFERENCES projects(id);
DO $$
DECLARE
  c RECORD;
BEGIN
  FOR c IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'suppliers'::regclass AND contype = 'u'
  LOOP
    EXECUTE format('ALTER TABLE suppliers DROP CONSTRAINT IF EXISTS %I', c.conname);
  END LOOP;
END $$;
CREATE UNIQUE INDEX IF NOT EXISTS idx_pg_suppliers_proj_name ON suppliers(project_id, LOWER(TRIM(name))) WHERE is_archived = FALSE;
CREATE INDEX IF NOT EXISTS idx_pg_suppliers_project ON suppliers(project_id) WHERE is_archived = FALSE;

-- 4. Contractors: scope by project_id
ALTER TABLE contractors ADD COLUMN IF NOT EXISTS project_id INTEGER NOT NULL DEFAULT 1 REFERENCES projects(id);
UPDATE contractors c
SET project_id = COALESCE((SELECT f.project_id FROM floors f WHERE f.id = c.floor_id), 1)
WHERE c.project_id IS NULL;
CREATE INDEX IF NOT EXISTS idx_pg_contractors_project ON contractors(project_id) WHERE is_deleted = FALSE;

-- 5. Transactional project_id columns & backfills
ALTER TABLE labour_attendance ADD COLUMN IF NOT EXISTS project_id INTEGER NOT NULL DEFAULT 1 REFERENCES projects(id);
UPDATE labour_attendance a
SET project_id = COALESCE((SELECT w.project_id FROM labour_workers w WHERE w.id = a.worker_id), 1);
CREATE INDEX IF NOT EXISTS idx_pg_att_project ON labour_attendance(project_id) WHERE is_deleted = FALSE;

ALTER TABLE labour_transactions ADD COLUMN IF NOT EXISTS project_id INTEGER NOT NULL DEFAULT 1 REFERENCES projects(id);
UPDATE labour_transactions t
SET project_id = COALESCE((SELECT w.project_id FROM labour_workers w WHERE w.id = t.worker_id), 1);
CREATE INDEX IF NOT EXISTS idx_pg_ltx_project ON labour_transactions(project_id) WHERE is_deleted = FALSE;

ALTER TABLE inventory_movements ADD COLUMN IF NOT EXISTS project_id INTEGER NOT NULL DEFAULT 1 REFERENCES projects(id);
UPDATE inventory_movements mv
SET project_id = COALESCE((SELECT m.project_id FROM materials m WHERE m.id = mv.material_id), 1);
CREATE INDEX IF NOT EXISTS idx_pg_inv_project ON inventory_movements(project_id) WHERE is_deleted = FALSE;

-- 6. Construction stages: auto-increment ID + per-project stage_order uniqueness
CREATE SEQUENCE IF NOT EXISTS construction_stages_id_seq;
ALTER TABLE construction_stages ALTER COLUMN id SET DEFAULT nextval('construction_stages_id_seq');
SELECT setval('construction_stages_id_seq', COALESCE((SELECT MAX(id) FROM construction_stages), 1), true);

DO $$
DECLARE
  c RECORD;
BEGIN
  FOR c IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'construction_stages'::regclass AND contype = 'u'
  LOOP
    EXECUTE format('ALTER TABLE construction_stages DROP CONSTRAINT IF EXISTS %I', c.conname);
  END LOOP;
END $$;
CREATE UNIQUE INDEX IF NOT EXISTS idx_pg_stages_proj_order ON construction_stages(project_id, stage_order);
CREATE INDEX IF NOT EXISTS idx_pg_stages_project ON construction_stages(project_id);

-- 7. Project indexes across all remaining tables & per-project duplicate bill hash check
CREATE INDEX IF NOT EXISTS idx_pg_expenses_project ON expenses(project_id) WHERE is_deleted = FALSE;
CREATE INDEX IF NOT EXISTS idx_pg_payments_project ON payments(project_id) WHERE is_deleted = FALSE;
CREATE INDEX IF NOT EXISTS idx_pg_workers_project ON labour_workers(project_id) WHERE is_deleted = FALSE;
CREATE INDEX IF NOT EXISTS idx_pg_bills_project_hash ON bills_attachments(project_id, file_hash) WHERE is_deleted = FALSE;
CREATE INDEX IF NOT EXISTS idx_pg_materials_project ON materials(project_id) WHERE is_deleted = FALSE;
CREATE INDEX IF NOT EXISTS idx_pg_budget_alloc_project ON budget_allocations(project_id, category_id);

-- 8. Audit logs & Backups project scoping (nullable for global/auth events)
ALTER TABLE audit_logs ADD COLUMN IF NOT EXISTS project_id INTEGER REFERENCES projects(id);
ALTER TABLE backups ADD COLUMN IF NOT EXISTS project_id INTEGER REFERENCES projects(id);
CREATE INDEX IF NOT EXISTS idx_pg_audit_project ON audit_logs(project_id);
CREATE INDEX IF NOT EXISTS idx_pg_backups_project ON backups(project_id);
