-- Migration 005: Advanced ERP Modules (Rooms, Purchase Orders, Smart Reminders, Worker/Material Links, Granular Permissions) - PostgreSQL
-- Safe, idempotent, preserves all existing records.

-- 1. Room-wise Progress Tracking
CREATE TABLE IF NOT EXISTS project_rooms (
    id SERIAL PRIMARY KEY,
    project_id INTEGER NOT NULL REFERENCES projects(id),
    floor_id INTEGER REFERENCES floors(id),
    name TEXT NOT NULL,
    room_type TEXT NOT NULL DEFAULT 'Bedroom',
    work_stage TEXT NOT NULL DEFAULT 'Structure',
    completion_pct DOUBLE PRECISION NOT NULL DEFAULT 0 CHECK (completion_pct >= 0 AND completion_pct <= 100),
    status TEXT NOT NULL DEFAULT 'Not Started' CHECK (status IN ('Not Started', 'In Progress', 'Completed', 'On Hold')),
    notes TEXT DEFAULT '',
    is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
    created_by INTEGER REFERENCES users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_pg_rooms_proj ON project_rooms(project_id, floor_id) WHERE is_deleted = FALSE;

-- 2. Supplier Purchase Orders
CREATE TABLE IF NOT EXISTS purchase_orders (
    id SERIAL PRIMARY KEY,
    project_id INTEGER NOT NULL REFERENCES projects(id),
    supplier_id INTEGER REFERENCES suppliers(id),
    floor_id INTEGER REFERENCES floors(id),
    po_number TEXT NOT NULL,
    order_date TEXT NOT NULL,
    expected_date TEXT DEFAULT '',
    material_name TEXT NOT NULL,
    quantity DOUBLE PRECISION NOT NULL DEFAULT 1,
    unit TEXT DEFAULT 'Units',
    unit_price DOUBLE PRECISION NOT NULL DEFAULT 0,
    total_amount DOUBLE PRECISION NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'Ordered' CHECK (status IN ('Draft', 'Ordered', 'Delivered', 'Cancelled')),
    notes TEXT DEFAULT '',
    is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
    created_by INTEGER REFERENCES users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_pg_po_proj ON purchase_orders(project_id, supplier_id, order_date) WHERE is_deleted = FALSE;

-- 3. Smart Calendar & Reminders
CREATE TABLE IF NOT EXISTS project_reminders (
    id SERIAL PRIMARY KEY,
    project_id INTEGER NOT NULL REFERENCES projects(id),
    title TEXT NOT NULL,
    reminder_type TEXT NOT NULL DEFAULT 'Custom' CHECK (reminder_type IN ('Work Schedule', 'Material Purchase', 'Worker Payment', 'Supplier Payment', 'Milestone', 'Custom')),
    reminder_date TEXT NOT NULL,
    amount DOUBLE PRECISION NOT NULL DEFAULT 0,
    related_entity TEXT DEFAULT '',
    status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Completed', 'Dismissed')),
    notes TEXT DEFAULT '',
    is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
    created_by INTEGER REFERENCES users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_pg_reminders_proj ON project_reminders(project_id, reminder_date) WHERE is_deleted = FALSE;

-- 4. Optional Worker & Material linking columns on expenses
ALTER TABLE expenses ADD COLUMN IF NOT EXISTS worker_id INTEGER REFERENCES labour_workers(id);
ALTER TABLE expenses ADD COLUMN IF NOT EXISTS material_id INTEGER REFERENCES materials(id);
CREATE INDEX IF NOT EXISTS idx_pg_expenses_worker ON expenses(project_id, worker_id) WHERE is_deleted = FALSE;
CREATE INDEX IF NOT EXISTS idx_pg_expenses_material ON expenses(project_id, material_id) WHERE is_deleted = FALSE;

-- 5. Granular owner/user permissions
ALTER TABLE project_assignments ADD COLUMN IF NOT EXISTS can_add_expense BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE project_assignments ADD COLUMN IF NOT EXISTS can_upload_bill BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE users ADD COLUMN IF NOT EXISTS permissions_json TEXT NOT NULL DEFAULT '{}';
