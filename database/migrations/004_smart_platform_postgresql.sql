-- Migration 004: Smart AI Construction Platform Modules & 5-Role RBAC (PostgreSQL)
-- Safe, idempotent, preserves all existing projects, expenses, bills, labour, updates & settings.

-- 1. Expand users.role CHECK constraint to 5 enterprise roles:
--    SUPER_ADMIN, PROJECT_ADMIN, ENGINEER, ACCOUNTANT, HOUSE_OWNER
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

ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
ALTER TABLE users ADD CONSTRAINT users_role_check CHECK (
  role IN ('SUPER_ADMIN', 'PROJECT_ADMIN', 'ENGINEER', 'ACCOUNTANT', 'HOUSE_OWNER')
);

-- 2. Expand project_assignments.assignment_role
DO $$
DECLARE
  c RECORD;
BEGIN
  FOR c IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'project_assignments'::regclass AND contype = 'c'
  LOOP
    EXECUTE format('ALTER TABLE project_assignments DROP CONSTRAINT IF EXISTS %I', c.conname);
  END LOOP;
END $$;

ALTER TABLE project_assignments DROP CONSTRAINT IF EXISTS project_assignments_role_check;
ALTER TABLE project_assignments ADD CONSTRAINT project_assignments_role_check CHECK (
  assignment_role IN ('HOUSE_OWNER', 'PROJECT_ADMIN', 'ENGINEER', 'ACCOUNTANT')
);

-- 3. Expand bills_attachments.bill_type to include Blueprints, Contracts & Permits
DO $$
DECLARE
  c RECORD;
BEGIN
  FOR c IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'bills_attachments'::regclass AND contype = 'c'
  LOOP
    EXECUTE format('ALTER TABLE bills_attachments DROP CONSTRAINT IF EXISTS %I', c.conname);
  END LOOP;
END $$;

ALTER TABLE bills_attachments DROP CONSTRAINT IF EXISTS bills_attachments_type_check;
ALTER TABLE bills_attachments ADD CONSTRAINT bills_attachments_type_check CHECK (
  bill_type IN ('bill_photo', 'pdf_invoice', 'payment_screenshot', 'blueprint', 'contract', 'permit_approval', 'other')
);

-- 4. Expand notifications.event_type
DO $$
DECLARE
  c RECORD;
BEGIN
  FOR c IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'notifications'::regclass AND contype = 'c'
  LOOP
    EXECUTE format('ALTER TABLE notifications DROP CONSTRAINT IF EXISTS %I', c.conname);
  END LOOP;
END $$;

ALTER TABLE notifications DROP CONSTRAINT IF EXISTS notifications_event_type_check;
ALTER TABLE notifications ADD CONSTRAINT notifications_event_type_check CHECK (
  event_type IN ('update', 'bill', 'payment', 'progress', 'photo', 'expense', 'assignment', 'daily_report', 'inspection', 'task', 'whatsapp')
);

-- 5. WhatsApp settings per project
ALTER TABLE projects ADD COLUMN IF NOT EXISTS whatsapp_number TEXT DEFAULT '';
ALTER TABLE projects ADD COLUMN IF NOT EXISTS whatsapp_alerts_enabled BOOLEAN NOT NULL DEFAULT FALSE;

-- 6. Daily Construction Site Reports
CREATE TABLE IF NOT EXISTS daily_site_reports (
    id SERIAL PRIMARY KEY,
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
    is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
    created_by INTEGER REFERENCES users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_pg_daily_reports_proj ON daily_site_reports(project_id, report_date) WHERE is_deleted = FALSE;

-- 7. Project Timeline & Tasks
CREATE TABLE IF NOT EXISTS project_tasks (
    id SERIAL PRIMARY KEY,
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
    progress_pct DOUBLE PRECISION NOT NULL DEFAULT 0 CHECK (progress_pct >= 0 AND progress_pct <= 100),
    is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
    created_by INTEGER REFERENCES users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_pg_tasks_proj ON project_tasks(project_id, status, due_date) WHERE is_deleted = FALSE;

-- 8. Quality Inspection & Safety Checklists
CREATE TABLE IF NOT EXISTS quality_inspections (
    id SERIAL PRIMARY KEY,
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
    is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
    created_by INTEGER REFERENCES users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_pg_inspections_proj ON quality_inspections(project_id, inspection_date) WHERE is_deleted = FALSE;

-- 9. WhatsApp Dispatch & Notification Log
CREATE TABLE IF NOT EXISTS whatsapp_logs (
    id SERIAL PRIMARY KEY,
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
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_pg_wa_logs_proj ON whatsapp_logs(project_id, created_at);

-- 10. AI Construction Assistant Conversation History
CREATE TABLE IF NOT EXISTS assistant_messages (
    id SERIAL PRIMARY KEY,
    project_id INTEGER NOT NULL REFERENCES projects(id),
    user_id INTEGER NOT NULL REFERENCES users(id),
    role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
    content TEXT NOT NULL,
    citations_json TEXT NOT NULL DEFAULT '[]',
    engine_mode TEXT DEFAULT 'database_grounded',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_pg_ai_msgs_proj_user ON assistant_messages(project_id, user_id, created_at);
