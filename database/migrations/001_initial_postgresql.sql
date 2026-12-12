-- PostgreSQL Production Schema for My Dream Home – Construction Management System
-- Migration 001: Complete Relational Schema with Indexes & Reference Seeds

CREATE TABLE IF NOT EXISTS schema_migrations (
    version TEXT PRIMARY KEY,
    applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    full_name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    phone TEXT DEFAULT '',
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'admin' CHECK (role IN ('admin', 'manager', 'viewer')),
    preferred_lang TEXT NOT NULL DEFAULT 'bi' CHECK (preferred_lang IN ('en', 'ta', 'bi')),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    last_login_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS projects (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    project_name TEXT NOT NULL DEFAULT 'My Dream Home – Construction Management System',
    project_name_ta TEXT NOT NULL DEFAULT 'என் கனவு இல்லம் – கட்டுமான மேலாண்மை',
    total_budget DOUBLE PRECISION NOT NULL DEFAULT 6500000.00 CHECK (total_budget > 0),
    status TEXT NOT NULL DEFAULT 'Started' CHECK (status IN ('Started', 'In Progress', 'Paused', 'Completed')),
    currency TEXT NOT NULL DEFAULT 'INR',
    start_date TEXT NOT NULL DEFAULT TO_CHAR(CURRENT_DATE, 'YYYY-MM-DD'),
    expected_end_date TEXT,
    location TEXT DEFAULT '',
    owner_name TEXT DEFAULT '',
    exclude_land_cost BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS floors (
    id SERIAL PRIMARY KEY,
    slug TEXT NOT NULL UNIQUE,
    name_en TEXT NOT NULL,
    name_ta TEXT NOT NULL,
    budget_allocation DOUBLE PRECISION NOT NULL DEFAULT 0 CHECK (budget_allocation >= 0),
    sort_order INTEGER NOT NULL,
    notes TEXT DEFAULT ''
);

CREATE TABLE IF NOT EXISTS expense_categories (
    id INTEGER PRIMARY KEY,
    slug TEXT NOT NULL UNIQUE,
    name_en TEXT NOT NULL,
    name_ta TEXT NOT NULL,
    group_type TEXT NOT NULL CHECK (group_type IN ('material', 'labour', 'work', 'other')),
    is_optional BOOLEAN NOT NULL DEFAULT FALSE,
    is_land_cost BOOLEAN NOT NULL DEFAULT FALSE,
    estimated_budget_pct DOUBLE PRECISION NOT NULL DEFAULT 0,
    sort_order INTEGER NOT NULL,
    color_hex TEXT NOT NULL DEFAULT '#0071E3'
);

CREATE TABLE IF NOT EXISTS suppliers (
    id SERIAL PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    phone TEXT DEFAULT '',
    email TEXT DEFAULT '',
    address TEXT DEFAULT '',
    gstin TEXT DEFAULT '',
    category_focus TEXT DEFAULT '',
    notes TEXT DEFAULT '',
    is_archived BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS contractors (
    id SERIAL PRIMARY KEY,
    name TEXT NOT NULL,
    phone TEXT DEFAULT '',
    specialty TEXT NOT NULL,
    specialty_ta TEXT DEFAULT '',
    contract_type TEXT NOT NULL DEFAULT 'Daily Rate' CHECK (contract_type IN ('Daily Rate', 'Sq.ft Rate', 'Lumpsum')),
    contract_amount DOUBLE PRECISION NOT NULL DEFAULT 0 CHECK (contract_amount >= 0),
    floor_id INTEGER REFERENCES floors(id),
    notes TEXT DEFAULT '',
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS expenses (
    id SERIAL PRIMARY KEY,
    project_id INTEGER NOT NULL DEFAULT 1 REFERENCES projects(id),
    floor_id INTEGER NOT NULL REFERENCES floors(id),
    category_id INTEGER NOT NULL REFERENCES expense_categories(id),
    supplier_id INTEGER REFERENCES suppliers(id),
    supplier_name TEXT NOT NULL DEFAULT '',
    contractor_id INTEGER REFERENCES contractors(id),
    expense_date TEXT NOT NULL,
    item_name TEXT NOT NULL,
    quantity DOUBLE PRECISION NOT NULL DEFAULT 1 CHECK (quantity >= 0),
    unit TEXT NOT NULL DEFAULT 'Units',
    unit_price DOUBLE PRECISION NOT NULL DEFAULT 0 CHECK (unit_price >= 0),
    total_amount DOUBLE PRECISION NOT NULL CHECK (total_amount >= 0),
    payment_method TEXT NOT NULL DEFAULT 'Cash' CHECK (payment_method IN ('Cash', 'UPI', 'Bank Transfer', 'Cheque', 'Card', 'Credit')),
    paid_amount DOUBLE PRECISION NOT NULL DEFAULT 0 CHECK (paid_amount >= 0),
    pending_amount DOUBLE PRECISION NOT NULL DEFAULT 0 CHECK (pending_amount >= 0),
    payment_status TEXT NOT NULL CHECK (payment_status IN ('Paid', 'Partial', 'Unpaid')),
    bill_number TEXT DEFAULT '',
    notes TEXT DEFAULT '',
    is_historical BOOLEAN NOT NULL DEFAULT FALSE,
    created_by INTEGER REFERENCES users(id),
    is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
    deleted_at TIMESTAMPTZ,
    delete_reason TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_pg_expenses_date ON expenses(expense_date) WHERE is_deleted = FALSE;
CREATE INDEX IF NOT EXISTS idx_pg_expenses_floor ON expenses(floor_id) WHERE is_deleted = FALSE;
CREATE INDEX IF NOT EXISTS idx_pg_expenses_cat ON expenses(category_id) WHERE is_deleted = FALSE;
CREATE INDEX IF NOT EXISTS idx_pg_expenses_supplier ON expenses(supplier_id) WHERE is_deleted = FALSE;

CREATE TABLE IF NOT EXISTS payments (
    id SERIAL PRIMARY KEY,
    project_id INTEGER NOT NULL DEFAULT 1 REFERENCES projects(id),
    expense_id INTEGER REFERENCES expenses(id),
    supplier_id INTEGER REFERENCES suppliers(id),
    floor_id INTEGER REFERENCES floors(id),
    payment_date TEXT NOT NULL,
    amount DOUBLE PRECISION NOT NULL CHECK (amount > 0),
    payment_method TEXT NOT NULL DEFAULT 'Cash' CHECK (payment_method IN ('Cash', 'UPI', 'Bank Transfer', 'Cheque', 'Card')),
    reference_no TEXT DEFAULT '',
    notes TEXT DEFAULT '',
    created_by INTEGER REFERENCES users(id),
    is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_pg_payments_expense ON payments(expense_id) WHERE is_deleted = FALSE;

CREATE TABLE IF NOT EXISTS labour_workers (
    id SERIAL PRIMARY KEY,
    project_id INTEGER NOT NULL DEFAULT 1 REFERENCES projects(id),
    contractor_id INTEGER REFERENCES contractors(id),
    floor_id INTEGER REFERENCES floors(id),
    name TEXT NOT NULL,
    phone TEXT DEFAULT '',
    work_type TEXT NOT NULL,
    work_type_ta TEXT DEFAULT '',
    is_contractor BOOLEAN NOT NULL DEFAULT FALSE,
    daily_wage DOUBLE PRECISION NOT NULL DEFAULT 0 CHECK (daily_wage >= 0),
    notes TEXT DEFAULT '',
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS labour_attendance (
    id SERIAL PRIMARY KEY,
    worker_id INTEGER NOT NULL REFERENCES labour_workers(id),
    floor_id INTEGER NOT NULL REFERENCES floors(id),
    work_date TEXT NOT NULL,
    attendance_status TEXT NOT NULL CHECK (attendance_status IN ('Present', 'Half-Day', 'Overtime', 'Absent')),
    day_units DOUBLE PRECISION NOT NULL DEFAULT 1.0 CHECK (day_units >= 0),
    daily_wage_snapshot DOUBLE PRECISION NOT NULL CHECK (daily_wage_snapshot >= 0),
    overtime_bonus DOUBLE PRECISION NOT NULL DEFAULT 0 CHECK (overtime_bonus >= 0),
    earned_amount DOUBLE PRECISION NOT NULL CHECK (earned_amount >= 0),
    work_description TEXT DEFAULT '',
    is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_pg_labour_att_unique ON labour_attendance(worker_id, work_date) WHERE is_deleted = FALSE;

CREATE TABLE IF NOT EXISTS labour_transactions (
    id SERIAL PRIMARY KEY,
    worker_id INTEGER NOT NULL REFERENCES labour_workers(id),
    floor_id INTEGER NOT NULL REFERENCES floors(id),
    transaction_date TEXT NOT NULL,
    transaction_type TEXT NOT NULL CHECK (transaction_type IN ('advance', 'wage_payment')),
    amount DOUBLE PRECISION NOT NULL CHECK (amount > 0),
    payment_method TEXT NOT NULL DEFAULT 'Cash' CHECK (payment_method IN ('Cash', 'UPI', 'Bank Transfer', 'Cheque', 'Card')),
    reference_no TEXT DEFAULT '',
    notes TEXT DEFAULT '',
    created_by INTEGER REFERENCES users(id),
    is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
    deleted_at TIMESTAMPTZ,
    delete_reason TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS bills_attachments (
    id SERIAL PRIMARY KEY,
    project_id INTEGER NOT NULL DEFAULT 1 REFERENCES projects(id),
    expense_id INTEGER REFERENCES expenses(id),
    payment_id INTEGER REFERENCES payments(id),
    labour_transaction_id INTEGER REFERENCES labour_transactions(id),
    bill_number TEXT DEFAULT '',
    bill_date TEXT DEFAULT '',
    bill_type TEXT NOT NULL DEFAULT 'bill_photo' CHECK (bill_type IN ('bill_photo', 'pdf_invoice', 'payment_screenshot', 'other')),
    original_filename TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    file_size INTEGER NOT NULL,
    file_hash TEXT NOT NULL,
    storage_provider TEXT NOT NULL DEFAULT 'local' CHECK (storage_provider IN ('s3', 'cloudinary', 'local')),
    storage_key TEXT NOT NULL,
    file_url TEXT NOT NULL,
    notes TEXT DEFAULT '',
    uploaded_by INTEGER REFERENCES users(id),
    is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
    uploaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_pg_bills_hash ON bills_attachments(file_hash) WHERE is_deleted = FALSE;

CREATE TABLE IF NOT EXISTS materials (
    id SERIAL PRIMARY KEY,
    project_id INTEGER NOT NULL DEFAULT 1 REFERENCES projects(id),
    material_name TEXT NOT NULL,
    category_id INTEGER NOT NULL REFERENCES expense_categories(id),
    unit TEXT NOT NULL DEFAULT 'Units',
    reorder_level DOUBLE PRECISION NOT NULL DEFAULT 0 CHECK (reorder_level >= 0),
    notes TEXT DEFAULT '',
    is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS inventory_movements (
    id SERIAL PRIMARY KEY,
    material_id INTEGER NOT NULL REFERENCES materials(id),
    floor_id INTEGER REFERENCES floors(id),
    expense_id INTEGER REFERENCES expenses(id),
    movement_date TEXT NOT NULL,
    movement_type TEXT NOT NULL CHECK (movement_type IN ('purchase', 'usage', 'adjustment')),
    quantity DOUBLE PRECISION NOT NULL CHECK (quantity > 0),
    unit_price DOUBLE PRECISION NOT NULL DEFAULT 0 CHECK (unit_price >= 0),
    total_cost DOUBLE PRECISION NOT NULL DEFAULT 0 CHECK (total_cost >= 0),
    supplier_name TEXT DEFAULT '',
    used_for_stage TEXT DEFAULT '',
    notes TEXT DEFAULT '',
    is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS budget_allocations (
    id SERIAL PRIMARY KEY,
    project_id INTEGER NOT NULL DEFAULT 1 REFERENCES projects(id),
    category_id INTEGER REFERENCES expense_categories(id),
    floor_id INTEGER REFERENCES floors(id),
    allocated_amount DOUBLE PRECISION NOT NULL DEFAULT 0 CHECK (allocated_amount >= 0),
    notes TEXT DEFAULT '',
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS construction_stages (
    id INTEGER PRIMARY KEY,
    project_id INTEGER NOT NULL DEFAULT 1 REFERENCES projects(id),
    floor_id INTEGER REFERENCES floors(id),
    stage_order INTEGER NOT NULL UNIQUE,
    name_en TEXT NOT NULL,
    name_ta TEXT NOT NULL,
    weight_pct DOUBLE PRECISION NOT NULL CHECK (weight_pct >= 0 AND weight_pct <= 100),
    estimated_share_pct DOUBLE PRECISION NOT NULL DEFAULT 0,
    completion_pct DOUBLE PRECISION NOT NULL DEFAULT 0 CHECK (completion_pct >= 0 AND completion_pct <= 100),
    status TEXT NOT NULL DEFAULT 'Not Started' CHECK (status IN ('Not Started', 'In Progress', 'Completed')),
    notes TEXT DEFAULT '',
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS audit_logs (
    id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(id),
    entity_type TEXT NOT NULL,
    entity_id INTEGER,
    action TEXT NOT NULL CHECK (action IN ('CREATE', 'UPDATE', 'DELETE', 'RESTORE', 'BACKUP', 'AUTH', 'IMPORT')),
    summary TEXT NOT NULL,
    old_data_json TEXT,
    new_data_json TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS backups (
    id SERIAL PRIMARY KEY,
    filename TEXT NOT NULL,
    storage_type TEXT NOT NULL DEFAULT 'json_snapshot',
    size_bytes INTEGER NOT NULL,
    backup_type TEXT NOT NULL DEFAULT 'manual' CHECK (backup_type IN ('manual', 'auto')),
    snapshot_json TEXT,
    notes TEXT DEFAULT '',
    created_by INTEGER REFERENCES users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Seed Project (₹65,00,000 Construction Budget, Land Cost Excluded)
INSERT INTO projects (id, project_name, project_name_ta, total_budget, status, currency, exclude_land_cost)
VALUES (1, 'My Dream Home – Construction Management System', 'என் கனவு இல்லம் – கட்டுமான மேலாண்மை', 6500000.00, 'Started', 'INR', TRUE)
ON CONFLICT (id) DO NOTHING;

-- Seed Floors (Ground Floor, First Floor, Second Floor, Common Construction Expenses)
INSERT INTO floors (id, slug, name_en, name_ta, budget_allocation, sort_order, notes) VALUES
(1, 'ground_floor', 'Ground Floor', 'தரை தளம்', 2400000.00, 1, 'Foundation, plinth, ground floor structure & finishing'),
(2, 'first_floor',  'First Floor',  'முதல் தளம்', 2000000.00, 2, 'First floor columns, slab, brickwork & finishing'),
(3, 'second_floor', 'Second Floor', 'இரண்டாம் தளம்', 1500000.00, 3, 'Second floor structure, roof & parapet'),
(4, 'common',       'Common Construction Expenses', 'பொது கட்டுமான செலவுகள்', 600000.00, 4, 'Borewell, sump, compound wall, EB, approvals, shared tools')
ON CONFLICT (slug) DO NOTHING;

-- Reset floors sequence after explicit IDs
SELECT setval(pg_get_serial_sequence('floors', 'id'), COALESCE((SELECT MAX(id) FROM floors), 1), true);

-- Seed 18 Construction Categories (Land & Registration flagged is_land_cost = TRUE)
INSERT INTO expense_categories (id, slug, name_en, name_ta, group_type, is_optional, is_land_cost, estimated_budget_pct, sort_order, color_hex) VALUES
(1,  'land-registration', 'Land & Registration (Excluded from ₹65L)', 'நிலம் & பதிவு (பட்ஜெட்டில் சேராது)', 'other', TRUE, TRUE, 0.0, 1, '#64748B'),
(2,  'foundation',        'Foundation',                     'அடித்தளம்',                         'work',     FALSE, FALSE, 12.0, 2,  '#78716C'),
(3,  'cement',            'Cement',                         'சிமெண்ட்',                          'material', FALSE, FALSE, 10.0, 3,  '#475569'),
(4,  'steel',             'Steel',                          'கம்பி / இரும்பு',                   'material', FALSE, FALSE, 11.0, 4,  '#334155'),
(5,  'sand',              'Sand',                           'மணல்',                              'material', FALSE, FALSE, 5.0,  5,  '#D97706'),
(6,  'jelly',             'Jelly',                          'ஜல்லி',                             'material', FALSE, FALSE, 4.0,  6,  '#92400E'),
(7,  'bricks',            'Bricks',                         'செங்கல்',                            'material', FALSE, FALSE, 7.0,  7,  '#DC2626'),
(8,  'labour',            'Labour',                         'கூலி / தொழிலாளர்',                  'labour',   FALSE, FALSE, 22.0, 8,  '#0071E3'),
(9,  'roofing',           'Roofing',                        'கூரை / தளம்',                       'work',     FALSE, FALSE, 6.0,  9,  '#2563EB'),
(10, 'electrical',        'Electrical',                     'மின்சாரம்',                          'material', FALSE, FALSE, 4.0,  10, '#EAB308'),
(11, 'plumbing',          'Plumbing',                       'குழாய் வேலை',                       'material', FALSE, FALSE, 4.0,  11, '#0891B2'),
(12, 'flooring',          'Flooring',                       'தரைத்தளம்',                         'material', FALSE, FALSE, 5.0,  12, '#0D9488'),
(13, 'doors-windows',     'Doors & Windows',                'கதவு & ஜன்னல்கள்',                  'material', FALSE, FALSE, 3.5,  13, '#B45309'),
(14, 'painting',          'Painting',                       'வண்ணம் பூசுதல்',                    'material', FALSE, FALSE, 2.5,  14, '#7C3AED'),
(15, 'carpentry',         'Carpentry',                      'தச்சு வேலை',                        'work',     FALSE, FALSE, 1.5,  15, '#9A3412'),
(16, 'interior-work',     'Interior Work',                  'உள் அலங்காரம்',                     'work',     FALSE, FALSE, 1.5,  16, '#DB2777'),
(17, 'finishing',         'Finishing',                      'இறுதி வேலைகள்',                     'work',     FALSE, FALSE, 0.5,  17, '#059669'),
(18, 'other-expenses',    'Other Expenses',                 'இதர செலவுகள்',                      'other',    FALSE, FALSE, 0.5,  18, '#6B7280')
ON CONFLICT (id) DO NOTHING;

-- Seed Construction Stages
INSERT INTO construction_stages (id, project_id, stage_order, name_en, name_ta, weight_pct, estimated_share_pct, completion_pct, status) VALUES
(1, 1, 1, 'Site Prep & Foundation',       'இடம் & அடித்தளம்',               15, 14, 0, 'Not Started'),
(2, 1, 2, 'Ground Floor Structure',       'தரை தளம் கட்டுமானம்',            15, 14, 0, 'Not Started'),
(3, 1, 3, 'First Floor Structure',        'முதல் தளம் கட்டுமானம்',           15, 15, 0, 'Not Started'),
(4, 1, 4, 'Second Floor & Roof Slab',     'இரண்டாம் தளம் & கூரை',            15, 16, 0, 'Not Started'),
(5, 1, 5, 'Plastering (All Floors)',      'பூச்சு வேலை',                     10, 9,  0, 'Not Started'),
(6, 1, 6, 'Electrical & Plumbing',        'மின்சாரம் & குழாய் அமைப்பு',       10, 9,  0, 'Not Started'),
(7, 1, 7, 'Flooring & Tiling',            'தரை & டைல்ஸ் பதித்தல்',           8,  8,  0, 'Not Started'),
(8, 1, 8, 'Doors, Windows & Carpentry',   'கதவு, ஜன்னல் & தச்சு வேலை',        5,  6,  0, 'Not Started'),
(9, 1, 9, 'Painting & Interior Work',     'வண்ணம் & உள் அலங்காரம்',           5,  6,  0, 'Not Started'),
(10,1,10, 'Final Finishing & Handover',   'இறுதி வேலைகள் & ஒப்படைப்பு',       2,  3,  0, 'Not Started')
ON CONFLICT (id) DO NOTHING;
