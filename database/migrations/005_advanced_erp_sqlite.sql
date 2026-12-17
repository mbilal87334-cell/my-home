-- Migration 005: Advanced ERP Modules (Rooms, Purchase Orders, Smart Reminders, Worker/Material Links, Granular Permissions) - SQLite
-- Safe, idempotent inside schema_migrations transaction.

-- 1. Room-wise Progress Tracking
CREATE TABLE IF NOT EXISTS project_rooms (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id INTEGER NOT NULL REFERENCES projects(id),
    floor_id INTEGER REFERENCES floors(id),
    name TEXT NOT NULL,
    room_type TEXT NOT NULL DEFAULT 'Bedroom',
    work_stage TEXT NOT NULL DEFAULT 'Structure',
    completion_pct REAL NOT NULL DEFAULT 0 CHECK (completion_pct >= 0 AND completion_pct <= 100),
    status TEXT NOT NULL DEFAULT 'Not Started' CHECK (status IN ('Not Started', 'In Progress', 'Completed', 'On Hold')),
    notes TEXT DEFAULT '',
    is_deleted INTEGER NOT NULL DEFAULT 0,
    created_by INTEGER REFERENCES users(id),
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

CREATE INDEX IF NOT EXISTS idx_sq_rooms_proj ON project_rooms(project_id, floor_id) WHERE is_deleted = 0;

-- 2. Supplier Purchase Orders
CREATE TABLE IF NOT EXISTS purchase_orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id INTEGER NOT NULL REFERENCES projects(id),
    supplier_id INTEGER REFERENCES suppliers(id),
    floor_id INTEGER REFERENCES floors(id),
    po_number TEXT NOT NULL,
    order_date TEXT NOT NULL,
    expected_date TEXT DEFAULT '',
    material_name TEXT NOT NULL,
    quantity REAL NOT NULL DEFAULT 1,
    unit TEXT DEFAULT 'Units',
    unit_price REAL NOT NULL DEFAULT 0,
    total_amount REAL NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'Ordered' CHECK (status IN ('Draft', 'Ordered', 'Delivered', 'Cancelled')),
    notes TEXT DEFAULT '',
    is_deleted INTEGER NOT NULL DEFAULT 0,
    created_by INTEGER REFERENCES users(id),
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

CREATE INDEX IF NOT EXISTS idx_sq_po_proj ON purchase_orders(project_id, supplier_id, order_date) WHERE is_deleted = 0;

-- 3. Smart Calendar & Reminders
CREATE TABLE IF NOT EXISTS project_reminders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id INTEGER NOT NULL REFERENCES projects(id),
    title TEXT NOT NULL,
    reminder_type TEXT NOT NULL DEFAULT 'Custom' CHECK (reminder_type IN ('Work Schedule', 'Material Purchase', 'Worker Payment', 'Supplier Payment', 'Milestone', 'Custom')),
    reminder_date TEXT NOT NULL,
    amount REAL NOT NULL DEFAULT 0,
    related_entity TEXT DEFAULT '',
    status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Completed', 'Dismissed')),
    notes TEXT DEFAULT '',
    is_deleted INTEGER NOT NULL DEFAULT 0,
    created_by INTEGER REFERENCES users(id),
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

CREATE INDEX IF NOT EXISTS idx_sq_reminders_proj ON project_reminders(project_id, reminder_date) WHERE is_deleted = 0;

-- 4. Optional Worker & Material linking columns on expenses
ALTER TABLE expenses ADD COLUMN worker_id INTEGER REFERENCES labour_workers(id);
ALTER TABLE expenses ADD COLUMN material_id INTEGER REFERENCES materials(id);
CREATE INDEX IF NOT EXISTS idx_sq_expenses_worker ON expenses(project_id, worker_id) WHERE is_deleted = 0;
CREATE INDEX IF NOT EXISTS idx_sq_expenses_material ON expenses(project_id, material_id) WHERE is_deleted = 0;

-- 5. Granular owner/user permissions
ALTER TABLE project_assignments ADD COLUMN can_add_expense INTEGER NOT NULL DEFAULT 0;
ALTER TABLE project_assignments ADD COLUMN can_upload_bill INTEGER NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN permissions_json TEXT NOT NULL DEFAULT '{}';
