-- Migration 004: Smart AI Construction Platform Modules & 5-Role RBAC (SQLite)

-- 1. Expand users.role CHECK constraint
CREATE TABLE users_v4 (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    full_name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    phone TEXT DEFAULT '',
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'HOUSE_OWNER' CHECK (role IN ('SUPER_ADMIN', 'PROJECT_ADMIN', 'ENGINEER', 'ACCOUNTANT', 'HOUSE_OWNER')),
    preferred_lang TEXT NOT NULL DEFAULT 'bi' CHECK (preferred_lang IN ('en', 'ta', 'bi')),
    is_active INTEGER NOT NULL DEFAULT 1,
    last_login_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

INSERT INTO users_v4 (id, full_name, email, phone, password_hash, role, preferred_lang, is_active, last_login_at, created_at, updated_at)
SELECT id, full_name, email, phone, password_hash, role, preferred_lang, is_active, last_login_at, created_at, updated_at FROM users;
DROP TABLE users;
ALTER TABLE users_v4 RENAME TO users;

-- 2. Expand project_assignments.assignment_role
CREATE TABLE project_assignments_v4 (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id INTEGER NOT NULL REFERENCES projects(id),
    user_id INTEGER NOT NULL REFERENCES users(id),
    assignment_role TEXT NOT NULL CHECK (assignment_role IN ('HOUSE_OWNER', 'PROJECT_ADMIN', 'ENGINEER', 'ACCOUNTANT')),
    assigned_by INTEGER REFERENCES users(id),
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    UNIQUE(project_id, user_id)
);

INSERT INTO project_assignments_v4 (id, project_id, user_id, assignment_role, assigned_by, created_at)
SELECT id, project_id, user_id, assignment_role, assigned_by, created_at FROM project_assignments;
DROP TABLE project_assignments;
ALTER TABLE project_assignments_v4 RENAME TO project_assignments;

CREATE INDEX IF NOT EXISTS idx_sq_proj_assign_user ON project_assignments(user_id);
CREATE INDEX IF NOT EXISTS idx_sq_proj_assign_project ON project_assignments(project_id);

-- 3. Expand bills_attachments.bill_type for blueprints, contracts & permits
CREATE TABLE bills_attachments_v4 (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id INTEGER NOT NULL DEFAULT 1 REFERENCES projects(id),
    expense_id INTEGER REFERENCES expenses(id),
    payment_id INTEGER REFERENCES payments(id),
    labour_transaction_id INTEGER REFERENCES labour_transactions(id),
    bill_number TEXT DEFAULT '',
    bill_date TEXT DEFAULT '',
    bill_type TEXT NOT NULL DEFAULT 'bill_photo' CHECK (bill_type IN ('bill_photo', 'pdf_invoice', 'payment_screenshot', 'blueprint', 'contract', 'permit_approval', 'other')),
    original_filename TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    file_size INTEGER NOT NULL,
    file_hash TEXT NOT NULL,
    storage_provider TEXT NOT NULL DEFAULT 'local' CHECK (storage_provider IN ('s3', 'cloudinary', 'local')),
    storage_key TEXT NOT NULL,
    file_url TEXT NOT NULL,
    notes TEXT DEFAULT '',
    uploaded_by INTEGER REFERENCES users(id),
    is_deleted INTEGER NOT NULL DEFAULT 0,
    uploaded_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

INSERT INTO bills_attachments_v4 (
    id, project_id, expense_id, payment_id, labour_transaction_id, bill_number, bill_date, bill_type,
    original_filename, mime_type, file_size, file_hash, storage_provider, storage_key, file_url,
    notes, uploaded_by, is_deleted, uploaded_at
)
SELECT
    id, project_id, expense_id, payment_id, labour_transaction_id, bill_number, bill_date, bill_type,
    original_filename, mime_type, file_size, file_hash, storage_provider, storage_key, file_url,
    notes, uploaded_by, is_deleted, uploaded_at
FROM bills_attachments;
DROP TABLE bills_attachments;
ALTER TABLE bills_attachments_v4 RENAME TO bills_attachments;

CREATE INDEX IF NOT EXISTS idx_sq_bills_hash ON bills_attachments(file_hash) WHERE is_deleted = 0;
CREATE INDEX IF NOT EXISTS idx_sq_bills_project_hash ON bills_attachments(project_id, file_hash) WHERE is_deleted = 0;

-- 4. Expand notifications.event_type
CREATE TABLE notifications_v4 (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id INTEGER NOT NULL REFERENCES projects(id),
    user_id INTEGER REFERENCES users(id),
    event_type TEXT NOT NULL CHECK (event_type IN ('update', 'bill', 'payment', 'progress', 'photo', 'expense', 'assignment', 'daily_report', 'inspection', 'task', 'whatsapp')),
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    entity_type TEXT DEFAULT '',
    entity_id INTEGER,
    is_read INTEGER NOT NULL DEFAULT 0,
    read_at TEXT,
    created_by INTEGER REFERENCES users(id),
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

INSERT INTO notifications_v4 (id, project_id, user_id, event_type, title, message, entity_type, entity_id, is_read, read_at, created_by, created_at)
SELECT id, project_id, user_id, event_type, title, message, entity_type, entity_id, is_read, read_at, created_by, created_at FROM notifications;
DROP TABLE notifications;
ALTER TABLE notifications_v4 RENAME TO notifications;

CREATE INDEX IF NOT EXISTS idx_sq_notif_project_user ON notifications(project_id, user_id, is_read);

-- 5. WhatsApp columns on projects
ALTER TABLE projects ADD COLUMN whatsapp_number TEXT DEFAULT '';
ALTER TABLE projects ADD COLUMN whatsapp_alerts_enabled INTEGER NOT NULL DEFAULT 0;

-- 6. Daily Construction Site Reports
CREATE TABLE IF NOT EXISTS daily_site_reports (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id INTEGER NOT NULL REFERENCES projects(id),
    floor_id INTEGER REFERENCES floors(id),
    report_date TEXT NOT NULL,
    weather TEXT DEFAULT 'Sunny',
    temperature TEXT DEFAULT '',
    supervisor_name TEXT DEFAULT '',
    workers_present_count INTEGER NOT NULL DEFAULT 0,
    work_summary TEXT NOT NULL,
    materials_used_summary TEXT DEFAULT '',
    issues_blockers TEXT DEFAULT '',
    safety_status TEXT NOT NULL DEFAULT 'Safe' CHECK (safety_status IN ('Safe', 'Caution', 'Incident')),
    photo_key TEXT DEFAULT '',
    photo_provider TEXT DEFAULT '',
    photo_url TEXT DEFAULT '',
    photo_mime TEXT DEFAULT '',
    original_filename TEXT DEFAULT '',
    is_deleted INTEGER NOT NULL DEFAULT 0,
    created_by INTEGER REFERENCES users(id),
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

CREATE INDEX IF NOT EXISTS idx_sq_daily_reports_proj ON daily_site_reports(project_id, report_date) WHERE is_deleted = 0;

-- 7. Project Timeline & Tasks
CREATE TABLE IF NOT EXISTS project_tasks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id INTEGER NOT NULL REFERENCES projects(id),
    floor_id INTEGER REFERENCES floors(id),
    stage_id INTEGER REFERENCES construction_stages(id),
    title TEXT NOT NULL,
    description TEXT DEFAULT '',
    assignee_name TEXT DEFAULT '',
    assignee_role TEXT DEFAULT 'Site Team',
    priority TEXT NOT NULL DEFAULT 'Medium' CHECK (priority IN ('Low', 'Medium', 'High', 'Critical')),
    status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'In Progress', 'Blocked', 'Completed')),
    start_date TEXT NOT NULL,
    due_date TEXT NOT NULL,
    completed_at TEXT,
    progress_pct REAL NOT NULL DEFAULT 0 CHECK (progress_pct >= 0 AND progress_pct <= 100),
    is_deleted INTEGER NOT NULL DEFAULT 0,
    created_by INTEGER REFERENCES users(id),
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

CREATE INDEX IF NOT EXISTS idx_sq_tasks_proj ON project_tasks(project_id, status, due_date) WHERE is_deleted = 0;

-- 8. Quality Inspection & Safety Checklists
CREATE TABLE IF NOT EXISTS quality_inspections (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id INTEGER NOT NULL REFERENCES projects(id),
    floor_id INTEGER REFERENCES floors(id),
    inspection_date TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'Quality' CHECK (category IN ('Quality', 'Safety', 'Structural', 'Electrical', 'Plumbing', 'Finishing')),
    checklist_title TEXT NOT NULL,
    checklist_items_json TEXT NOT NULL DEFAULT '[]',
    passed_count INTEGER NOT NULL DEFAULT 0,
    total_count INTEGER NOT NULL DEFAULT 0,
    overall_status TEXT NOT NULL DEFAULT 'Pending' CHECK (overall_status IN ('Pass', 'Needs Action', 'Failed', 'Pending')),
    inspector_name TEXT DEFAULT '',
    notes TEXT DEFAULT '',
    photo_key TEXT DEFAULT '',
    photo_provider TEXT DEFAULT '',
    photo_url TEXT DEFAULT '',
    photo_mime TEXT DEFAULT '',
    original_filename TEXT DEFAULT '',
    is_deleted INTEGER NOT NULL DEFAULT 0,
    created_by INTEGER REFERENCES users(id),
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

CREATE INDEX IF NOT EXISTS idx_sq_inspections_proj ON quality_inspections(project_id, inspection_date) WHERE is_deleted = 0;

-- 9. WhatsApp Dispatch & Notification Log
CREATE TABLE IF NOT EXISTS whatsapp_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id INTEGER NOT NULL REFERENCES projects(id),
    recipient_name TEXT DEFAULT '',
    recipient_phone TEXT NOT NULL,
    event_type TEXT NOT NULL DEFAULT 'manual',
    message_body TEXT NOT NULL,
    delivery_mode TEXT NOT NULL DEFAULT 'wa_me_link' CHECK (delivery_mode IN ('cloud_api', 'wa_me_link')),
    delivery_status TEXT NOT NULL DEFAULT 'link_generated' CHECK (delivery_status IN ('sent', 'queued', 'link_generated', 'failed')),
    provider_message_id TEXT DEFAULT '',
    error_message TEXT DEFAULT '',
    created_by INTEGER REFERENCES users(id),
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

CREATE INDEX IF NOT EXISTS idx_sq_wa_logs_proj ON whatsapp_logs(project_id, created_at);

-- 10. AI Construction Assistant Conversation History
CREATE TABLE IF NOT EXISTS assistant_messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id INTEGER NOT NULL REFERENCES projects(id),
    user_id INTEGER NOT NULL REFERENCES users(id),
    role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
    content TEXT NOT NULL,
    citations_json TEXT NOT NULL DEFAULT '[]',
    engine_mode TEXT DEFAULT 'database_grounded',
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

CREATE INDEX IF NOT EXISTS idx_sq_ai_msgs_proj_user ON assistant_messages(project_id, user_id, created_at);
