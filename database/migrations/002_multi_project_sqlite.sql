-- Migration 002: Multi-Home / Multi-Project ERP Architecture (SQLite)
-- Safe, preserves all existing Project #1 data intact when run inside PRAGMA foreign_keys = OFF transaction.

-- 1. Rebuild projects table without CHECK (id = 1) and with multi-project metadata
CREATE TABLE projects_new (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_code TEXT UNIQUE,
    owner_user_id INTEGER REFERENCES users(id),
    project_name TEXT NOT NULL DEFAULT 'My Dream Home – Construction Management System',
    project_name_ta TEXT NOT NULL DEFAULT 'என் கனவு இல்லம் – கட்டுமான மேலாண்மை',
    total_budget REAL NOT NULL DEFAULT 6500000.00 CHECK (total_budget > 0),
    status TEXT NOT NULL DEFAULT 'Started' CHECK (status IN ('Not Started', 'Started', 'In Progress', 'On Hold', 'Paused', 'Completed', 'Archived')),
    currency TEXT NOT NULL DEFAULT 'INR',
    start_date TEXT NOT NULL DEFAULT (date('now', 'localtime')),
    expected_end_date TEXT,
    location TEXT DEFAULT '',
    address TEXT DEFAULT '',
    city TEXT DEFAULT '',
    owner_name TEXT DEFAULT '',
    owner_phone TEXT DEFAULT '',
    construction_type TEXT DEFAULT 'Independent House',
    num_floors INTEGER NOT NULL DEFAULT 3,
    project_image_url TEXT DEFAULT '',
    project_image_key TEXT DEFAULT '',
    project_image_provider TEXT DEFAULT '',
    notes TEXT DEFAULT '',
    exclude_land_cost INTEGER NOT NULL DEFAULT 1,
    is_archived INTEGER NOT NULL DEFAULT 0,
    is_deleted INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

INSERT INTO projects_new (
    id, project_code, owner_user_id, project_name, project_name_ta, total_budget,
    status, currency, start_date, expected_end_date, location, owner_name,
    exclude_land_cost, created_at, updated_at
)
SELECT
    id,
    'MDH-' || printf('%04d', id),
    (SELECT id FROM users ORDER BY CASE WHEN role = 'admin' THEN 0 ELSE 1 END, id ASC LIMIT 1),
    project_name, project_name_ta, total_budget,
    status, currency, start_date, expected_end_date, location, owner_name,
    exclude_land_cost, created_at, updated_at
FROM projects;

DROP TABLE projects;
ALTER TABLE projects_new RENAME TO projects;
CREATE UNIQUE INDEX IF NOT EXISTS idx_sq_projects_code ON projects(project_code) WHERE is_deleted = 0;
CREATE INDEX IF NOT EXISTS idx_sq_projects_owner ON projects(owner_user_id) WHERE is_deleted = 0;

-- 2. Rebuild floors table with project_id and per-project UNIQUE(project_id, slug)
CREATE TABLE floors_new (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id INTEGER NOT NULL DEFAULT 1 REFERENCES projects(id),
    slug TEXT NOT NULL,
    name_en TEXT NOT NULL,
    name_ta TEXT NOT NULL,
    budget_allocation REAL NOT NULL DEFAULT 0 CHECK (budget_allocation >= 0),
    sort_order INTEGER NOT NULL,
    notes TEXT DEFAULT ''
);
INSERT INTO floors_new (id, project_id, slug, name_en, name_ta, budget_allocation, sort_order, notes)
SELECT id, 1, slug, name_en, name_ta, budget_allocation, sort_order, notes FROM floors;
DROP TABLE floors;
ALTER TABLE floors_new RENAME TO floors;
CREATE UNIQUE INDEX IF NOT EXISTS idx_sq_floors_proj_slug ON floors(project_id, slug);
CREATE INDEX IF NOT EXISTS idx_sq_floors_project ON floors(project_id);

-- 3. Rebuild suppliers table with project_id and per-project uniqueness
CREATE TABLE suppliers_new (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id INTEGER NOT NULL DEFAULT 1 REFERENCES projects(id),
    name TEXT NOT NULL,
    phone TEXT DEFAULT '',
    email TEXT DEFAULT '',
    address TEXT DEFAULT '',
    gstin TEXT DEFAULT '',
    category_focus TEXT DEFAULT '',
    notes TEXT DEFAULT '',
    is_archived INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);
INSERT INTO suppliers_new (id, project_id, name, phone, email, address, gstin, category_focus, notes, is_archived, created_at, updated_at)
SELECT id, 1, name, phone, email, address, gstin, category_focus, notes, is_archived, created_at, updated_at FROM suppliers;
DROP TABLE suppliers;
ALTER TABLE suppliers_new RENAME TO suppliers;
CREATE UNIQUE INDEX IF NOT EXISTS idx_sq_suppliers_proj_name ON suppliers(project_id, LOWER(TRIM(name))) WHERE is_archived = 0;
CREATE INDEX IF NOT EXISTS idx_sq_suppliers_project ON suppliers(project_id) WHERE is_archived = 0;

-- 4. Add project_id to contractors, labour_attendance, labour_transactions, inventory_movements
ALTER TABLE contractors ADD COLUMN project_id INTEGER NOT NULL DEFAULT 1 REFERENCES projects(id);
UPDATE contractors SET project_id = COALESCE((SELECT f.project_id FROM floors f WHERE f.id = contractors.floor_id), 1);
CREATE INDEX IF NOT EXISTS idx_sq_contractors_project ON contractors(project_id) WHERE is_deleted = 0;

ALTER TABLE labour_attendance ADD COLUMN project_id INTEGER NOT NULL DEFAULT 1 REFERENCES projects(id);
UPDATE labour_attendance SET project_id = COALESCE((SELECT w.project_id FROM labour_workers w WHERE w.id = labour_attendance.worker_id), 1);
CREATE INDEX IF NOT EXISTS idx_sq_att_project ON labour_attendance(project_id) WHERE is_deleted = 0;

ALTER TABLE labour_transactions ADD COLUMN project_id INTEGER NOT NULL DEFAULT 1 REFERENCES projects(id);
UPDATE labour_transactions SET project_id = COALESCE((SELECT w.project_id FROM labour_workers w WHERE w.id = labour_transactions.worker_id), 1);
CREATE INDEX IF NOT EXISTS idx_sq_ltx_project ON labour_transactions(project_id) WHERE is_deleted = 0;

ALTER TABLE inventory_movements ADD COLUMN project_id INTEGER NOT NULL DEFAULT 1 REFERENCES projects(id);
UPDATE inventory_movements SET project_id = COALESCE((SELECT m.project_id FROM materials m WHERE m.id = inventory_movements.material_id), 1);
CREATE INDEX IF NOT EXISTS idx_sq_inv_project ON inventory_movements(project_id) WHERE is_deleted = 0;

-- 5. Rebuild construction_stages with AUTOINCREMENT id and per-project stage_order uniqueness
CREATE TABLE construction_stages_new (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id INTEGER NOT NULL DEFAULT 1 REFERENCES projects(id),
    floor_id INTEGER REFERENCES floors(id),
    stage_order INTEGER NOT NULL,
    name_en TEXT NOT NULL,
    name_ta TEXT NOT NULL,
    weight_pct REAL NOT NULL CHECK (weight_pct >= 0 AND weight_pct <= 100),
    estimated_share_pct REAL NOT NULL DEFAULT 0,
    completion_pct REAL NOT NULL DEFAULT 0 CHECK (completion_pct >= 0 AND completion_pct <= 100),
    status TEXT NOT NULL DEFAULT 'Not Started' CHECK (status IN ('Not Started', 'In Progress', 'Completed')),
    notes TEXT DEFAULT '',
    updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);
INSERT INTO construction_stages_new (id, project_id, floor_id, stage_order, name_en, name_ta, weight_pct, estimated_share_pct, completion_pct, status, notes, updated_at)
SELECT id, project_id, floor_id, stage_order, name_en, name_ta, weight_pct, estimated_share_pct, completion_pct, status, notes, updated_at FROM construction_stages;
DROP TABLE construction_stages;
ALTER TABLE construction_stages_new RENAME TO construction_stages;
CREATE UNIQUE INDEX IF NOT EXISTS idx_sq_stages_proj_order ON construction_stages(project_id, stage_order);
CREATE INDEX IF NOT EXISTS idx_sq_stages_project ON construction_stages(project_id);

-- 6. Project indexes & per-project duplicate bill hash index
CREATE INDEX IF NOT EXISTS idx_sq_expenses_project ON expenses(project_id) WHERE is_deleted = 0;
CREATE INDEX IF NOT EXISTS idx_sq_payments_project ON payments(project_id) WHERE is_deleted = 0;
CREATE INDEX IF NOT EXISTS idx_sq_workers_project ON labour_workers(project_id) WHERE is_deleted = 0;
CREATE INDEX IF NOT EXISTS idx_sq_bills_project_hash ON bills_attachments(project_id, file_hash) WHERE is_deleted = 0;
CREATE INDEX IF NOT EXISTS idx_sq_materials_project ON materials(project_id) WHERE is_deleted = 0;
CREATE INDEX IF NOT EXISTS idx_sq_budget_alloc_project ON budget_allocations(project_id, category_id);

-- 7. Audit logs & backups project_id
ALTER TABLE audit_logs ADD COLUMN project_id INTEGER REFERENCES projects(id);
ALTER TABLE backups ADD COLUMN project_id INTEGER REFERENCES projects(id);
CREATE INDEX IF NOT EXISTS idx_sq_audit_project ON audit_logs(project_id);
CREATE INDEX IF NOT EXISTS idx_sq_backups_project ON backups(project_id);
