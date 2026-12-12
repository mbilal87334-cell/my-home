-- Home Construction Expense Tracker & Financial Management System
-- SQLite Schema (with Foreign Keys, Check Constraints, Audit Trail, and Clean Reference Data)

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS project_settings (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    project_name TEXT NOT NULL DEFAULT 'My Home Construction Project',
    project_name_ta TEXT NOT NULL DEFAULT 'என் வீடு கட்டுமானத் திட்டம்',
    total_budget REAL NOT NULL DEFAULT 6500000.00 CHECK (total_budget > 0),
    status TEXT NOT NULL DEFAULT 'Started' CHECK (status IN ('Started', 'In Progress', 'Paused', 'Completed')),
    currency TEXT NOT NULL DEFAULT 'INR',
    start_date TEXT NOT NULL DEFAULT (date('now', 'localtime')),
    expected_end_date TEXT,
    location TEXT DEFAULT '',
    owner_name TEXT DEFAULT '',
    include_optional_in_budget INTEGER NOT NULL DEFAULT 1 CHECK (include_optional_in_budget IN (0, 1)),
    updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

CREATE TABLE IF NOT EXISTS construction_stages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    stage_order INTEGER NOT NULL UNIQUE,
    name_en TEXT NOT NULL,
    name_ta TEXT NOT NULL,
    weight_pct REAL NOT NULL CHECK (weight_pct >= 0 AND weight_pct <= 100),
    estimated_share_pct REAL NOT NULL DEFAULT 0,
    completion_pct REAL NOT NULL DEFAULT 0 CHECK (completion_pct >= 0 AND completion_pct <= 100),
    status TEXT NOT NULL DEFAULT 'Not Started' CHECK (status IN ('Not Started', 'In Progress', 'Completed')),
    notes TEXT DEFAULT '',
    updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

CREATE TABLE IF NOT EXISTS categories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    slug TEXT NOT NULL UNIQUE,
    name_en TEXT NOT NULL,
    name_ta TEXT NOT NULL,
    group_type TEXT NOT NULL CHECK (group_type IN ('material', 'labour', 'work', 'other')),
    is_optional INTEGER NOT NULL DEFAULT 0 CHECK (is_optional IN (0, 1)),
    estimated_budget_pct REAL NOT NULL DEFAULT 0,
    sort_order INTEGER NOT NULL,
    color_hex TEXT NOT NULL DEFAULT '#0071E3'
);

CREATE TABLE IF NOT EXISTS suppliers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE,
    phone TEXT DEFAULT '',
    address TEXT DEFAULT '',
    gstin TEXT DEFAULT '',
    notes TEXT DEFAULT '',
    is_archived INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

CREATE TABLE IF NOT EXISTS expenses (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    expense_date TEXT NOT NULL,
    category_id INTEGER NOT NULL REFERENCES categories(id),
    supplier_id INTEGER REFERENCES suppliers(id),
    supplier_name TEXT NOT NULL DEFAULT '',
    item_name TEXT NOT NULL,
    quantity REAL NOT NULL DEFAULT 1 CHECK (quantity >= 0),
    unit TEXT NOT NULL DEFAULT 'Units',
    unit_price REAL NOT NULL DEFAULT 0 CHECK (unit_price >= 0),
    total_amount REAL NOT NULL CHECK (total_amount >= 0),
    payment_method TEXT NOT NULL DEFAULT 'Cash' CHECK (payment_method IN ('Cash', 'UPI', 'Bank Transfer', 'Cheque', 'Card', 'Credit')),
    paid_amount REAL NOT NULL DEFAULT 0 CHECK (paid_amount >= 0),
    pending_amount REAL NOT NULL DEFAULT 0 CHECK (pending_amount >= 0),
    payment_status TEXT NOT NULL CHECK (payment_status IN ('Paid', 'Partial', 'Unpaid')),
    bill_number TEXT DEFAULT '',
    notes TEXT DEFAULT '',
    is_historical INTEGER NOT NULL DEFAULT 0 CHECK (is_historical IN (0, 1)),
    is_deleted INTEGER NOT NULL DEFAULT 0 CHECK (is_deleted IN (0, 1)),
    deleted_at TEXT,
    delete_reason TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

CREATE INDEX IF NOT EXISTS idx_expenses_date ON expenses(expense_date) WHERE is_deleted = 0;
CREATE INDEX IF NOT EXISTS idx_expenses_category ON expenses(category_id) WHERE is_deleted = 0;
CREATE INDEX IF NOT EXISTS idx_expenses_supplier ON expenses(supplier_name) WHERE is_deleted = 0;
CREATE INDEX IF NOT EXISTS idx_expenses_status ON expenses(payment_status) WHERE is_deleted = 0;

CREATE TABLE IF NOT EXISTS workers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    phone TEXT DEFAULT '',
    work_type TEXT NOT NULL,
    work_type_ta TEXT DEFAULT '',
    is_contractor INTEGER NOT NULL DEFAULT 0 CHECK (is_contractor IN (0, 1)),
    daily_wage REAL NOT NULL DEFAULT 0 CHECK (daily_wage >= 0),
    notes TEXT DEFAULT '',
    is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
    is_deleted INTEGER NOT NULL DEFAULT 0 CHECK (is_deleted IN (0, 1)),
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

CREATE TABLE IF NOT EXISTS labour_attendance (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    worker_id INTEGER NOT NULL REFERENCES workers(id),
    work_date TEXT NOT NULL,
    attendance_status TEXT NOT NULL CHECK (attendance_status IN ('Present', 'Half-Day', 'Overtime', 'Absent')),
    day_units REAL NOT NULL DEFAULT 1.0 CHECK (day_units >= 0),
    daily_wage_snapshot REAL NOT NULL CHECK (daily_wage_snapshot >= 0),
    overtime_bonus REAL NOT NULL DEFAULT 0 CHECK (overtime_bonus >= 0),
    earned_amount REAL NOT NULL CHECK (earned_amount >= 0),
    work_description TEXT DEFAULT '',
    is_deleted INTEGER NOT NULL DEFAULT 0 CHECK (is_deleted IN (0, 1)),
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_labour_att_unique ON labour_attendance(worker_id, work_date) WHERE is_deleted = 0;

CREATE TABLE IF NOT EXISTS labour_transactions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    worker_id INTEGER NOT NULL REFERENCES workers(id),
    transaction_date TEXT NOT NULL,
    transaction_type TEXT NOT NULL CHECK (transaction_type IN ('advance', 'wage_payment')),
    amount REAL NOT NULL CHECK (amount > 0),
    payment_method TEXT NOT NULL DEFAULT 'Cash' CHECK (payment_method IN ('Cash', 'UPI', 'Bank Transfer', 'Cheque', 'Card')),
    reference_no TEXT DEFAULT '',
    notes TEXT DEFAULT '',
    is_deleted INTEGER NOT NULL DEFAULT 0 CHECK (is_deleted IN (0, 1)),
    deleted_at TEXT,
    delete_reason TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

CREATE INDEX IF NOT EXISTS idx_labour_tx_worker ON labour_transactions(worker_id) WHERE is_deleted = 0;

CREATE TABLE IF NOT EXISTS bills (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    expense_id INTEGER REFERENCES expenses(id),
    labour_transaction_id INTEGER REFERENCES labour_transactions(id),
    bill_number TEXT DEFAULT '',
    bill_date TEXT DEFAULT '',
    bill_type TEXT NOT NULL DEFAULT 'bill_photo' CHECK (bill_type IN ('bill_photo', 'pdf_invoice', 'payment_screenshot', 'other')),
    original_filename TEXT NOT NULL,
    stored_filename TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    file_size INTEGER NOT NULL,
    file_hash TEXT NOT NULL,
    notes TEXT DEFAULT '',
    is_deleted INTEGER NOT NULL DEFAULT 0 CHECK (is_deleted IN (0, 1)),
    uploaded_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

CREATE INDEX IF NOT EXISTS idx_bills_hash ON bills(file_hash) WHERE is_deleted = 0;
CREATE INDEX IF NOT EXISTS idx_bills_expense ON bills(expense_id) WHERE is_deleted = 0;

CREATE TABLE IF NOT EXISTS material_inventory (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    material_name TEXT NOT NULL,
    category_id INTEGER NOT NULL REFERENCES categories(id),
    unit TEXT NOT NULL DEFAULT 'Units',
    reorder_level REAL NOT NULL DEFAULT 0 CHECK (reorder_level >= 0),
    notes TEXT DEFAULT '',
    is_deleted INTEGER NOT NULL DEFAULT 0 CHECK (is_deleted IN (0, 1)),
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

CREATE TABLE IF NOT EXISTS material_stock_movements (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    material_id INTEGER NOT NULL REFERENCES material_inventory(id),
    movement_date TEXT NOT NULL,
    movement_type TEXT NOT NULL CHECK (movement_type IN ('purchase', 'usage', 'adjustment')),
    quantity REAL NOT NULL CHECK (quantity > 0),
    unit_price REAL NOT NULL DEFAULT 0 CHECK (unit_price >= 0),
    total_cost REAL NOT NULL DEFAULT 0 CHECK (total_cost >= 0),
    supplier_name TEXT DEFAULT '',
    expense_id INTEGER REFERENCES expenses(id),
    used_for_stage TEXT DEFAULT '',
    notes TEXT DEFAULT '',
    is_deleted INTEGER NOT NULL DEFAULT 0 CHECK (is_deleted IN (0, 1)),
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

CREATE INDEX IF NOT EXISTS idx_stock_material ON material_stock_movements(material_id) WHERE is_deleted = 0;

CREATE TABLE IF NOT EXISTS audit_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    entity_type TEXT NOT NULL,
    entity_id INTEGER,
    action TEXT NOT NULL CHECK (action IN ('CREATE', 'UPDATE', 'DELETE', 'RESTORE', 'BACKUP', 'IMPORT')),
    summary TEXT NOT NULL,
    old_data_json TEXT,
    new_data_json TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

CREATE TABLE IF NOT EXISTS backups (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    filename TEXT NOT NULL,
    file_path TEXT NOT NULL,
    size_bytes INTEGER NOT NULL,
    backup_type TEXT NOT NULL DEFAULT 'manual' CHECK (backup_type IN ('manual', 'auto')),
    notes TEXT DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

-- Seed Project Configuration (1 row, ₹65,00,000 Budget, Started)
INSERT OR IGNORE INTO project_settings (id, project_name, project_name_ta, total_budget, status, currency)
VALUES (1, 'My Home Construction Project', 'என் வீடு கட்டுமானத் திட்டம்', 6500000.00, 'Started', 'INR');

-- Seed 18 Required Construction Categories (English + Tamil)
INSERT OR IGNORE INTO categories (id, slug, name_en, name_ta, group_type, is_optional, estimated_budget_pct, sort_order, color_hex) VALUES
(1,  'land-registration', 'Land & Registration (Optional)', 'நிலம் & பதிவு (விருப்பத்தேர்வு)', 'other',    1, 0.0,  1,  '#64748B'),
(2,  'foundation',        'Foundation',                     'அடித்தளம்',                         'work',     0, 12.0, 2,  '#78716C'),
(3,  'cement',            'Cement',                         'சிமெண்ட்',                          'material', 0, 10.0, 3,  '#475569'),
(4,  'steel',             'Steel',                          'கம்பி / இரும்பு',                   'material', 0, 11.0, 4,  '#334155'),
(5,  'sand',              'Sand',                           'மணல்',                              'material', 0, 5.0,  5,  '#D97706'),
(6,  'jelly',             'Jelly',                          'ஜல்லி',                             'material', 0, 4.0,  6,  '#92400E'),
(7,  'bricks',            'Bricks',                         'செங்கல்',                            'material', 0, 7.0,  7,  '#DC2626'),
(8,  'labour',            'Labour',                         'கூலி / தொழிலாளர்',                  'labour',   0, 22.0, 8,  '#0071E3'),
(9,  'roofing',           'Roofing',                        'கூரை / தளம்',                       'work',     0, 6.0,  9,  '#2563EB'),
(10, 'electrical',        'Electrical',                     'மின்சாரம்',                          'material', 0, 4.0,  10, '#EAB308'),
(11, 'plumbing',          'Plumbing',                       'குழாய் வேலை',                       'material', 0, 4.0,  11, '#0891B2'),
(12, 'flooring',          'Flooring',                       'தரைத்தளம்',                         'material', 0, 5.0,  12, '#0D9488'),
(13, 'doors-windows',     'Doors & Windows',                'கதவு & ஜன்னல்கள்',                  'material', 0, 3.5,  13, '#B45309'),
(14, 'painting',          'Painting',                       'வண்ணம் பூசுதல்',                    'material', 0, 2.5,  14, '#7C3AED'),
(15, 'carpentry',         'Carpentry',                      'தச்சு வேலை',                        'work',     0, 1.5,  15, '#9A3412'),
(16, 'interior-work',     'Interior Work',                  'உள் அலங்காரம்',                     'work',     0, 1.5,  16, '#DB2777'),
(17, 'finishing',         'Finishing',                      'இறுதி வேலைகள்',                     'work',     0, 0.5,  17, '#059669'),
(18, 'other-expenses',    'Other Expenses',                 'இதர செலவுகள்',                      'other',    0, 0.5,  18, '#6B7280');

-- Seed Construction Stages (for physical progress tracking & AI future-stage estimation)
INSERT OR IGNORE INTO construction_stages (id, stage_order, name_en, name_ta, weight_pct, estimated_share_pct, completion_pct, status) VALUES
(1, 1, 'Site Prep & Foundation',       'இடம் & அடித்தளம்',               15, 14, 0, 'Not Started'),
(2, 2, 'Plinth Beam & Basement',       'பிளிந்த் & தரை மட்டம்',           10, 8,  0, 'Not Started'),
(3, 3, 'Columns, Beams & Brick Work',  'தூண்கள் & செங்கல் சுவர்',         20, 22, 0, 'Not Started'),
(4, 4, 'Roofing & Concrete Slab',      'கூரை & கான்கிரீட் தளம்',          15, 16, 0, 'Not Started'),
(5, 5, 'Plastering (Inner & Outer)',   'பூச்சு வேலை (உள் & வெளி)',        10, 9,  0, 'Not Started'),
(6, 6, 'Electrical & Plumbing',        'மின்சாரம் & குழாய் அமைப்பு',       10, 9,  0, 'Not Started'),
(7, 7, 'Flooring & Tiling',            'தரை & டைல்ஸ் பதித்தல்',           8,  8,  0, 'Not Started'),
(8, 8, 'Doors, Windows & Carpentry',   'கதவு, ஜன்னல் & தச்சு வேலை',        5,  6,  0, 'Not Started'),
(9, 9, 'Painting & Interior Work',     'வண்ணம் & உள் அலங்காரம்',           5,  5,  0, 'Not Started'),
(10,10,'Final Finishing & Handover',   'இறுதி வேலைகள் & ஒப்படைப்பு',       2,  3,  0, 'Not Started');
