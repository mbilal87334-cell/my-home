# Home Construction Expense Tracker & Financial Management System — Architecture

## 1. Overview & Objectives
A full-stack, bilingual (**English & Tamil / தமிழ்**) financial management application built to track every rupee spent on a **₹65,00,000 (₹65 Lakh)** home construction project from day one through final completion.

Key design guarantees:
- **Zero fake data:** Clean database initialized with only reference categories, project configuration, and stage milestones.
- **Exact INR accounting invariants:**
  - `total_amount = round2(quantity * unit_price)` (unless explicit lump-sum/override is confirmed)
  - `pending_amount = max(0, total_amount - paid_amount)`
  - `payment_status`: `Paid` (`paid >= total`), `Unpaid` (`paid == 0`), `Partial` (`0 < paid < total`)
  - **No double-counting of labour advances:** `total_paid = sum(advances) + sum(wage_payments)`, `pending_balance = max(0, total_earned - total_paid)`, `advance_credit = max(0, total_paid - total_earned)`
  - **Remaining Budget:** `remaining_budget = total_budget - total_incurred_cost`, where `total_incurred_cost = active_expenses_total + active_labour_earned_wages`. Also exposes `cash_paid_total` and `total_pending_payables` separately.
- **Duplicate bill protection:** SHA-256 file hash verification on all bill uploads + composite duplicate detection on `(bill_number, supplier_name)` and `(expense_date, supplier_name, total_amount, item_name)`.
- **Historical integrity & backups:** Soft-delete with mandatory confirmation + `audit_logs` trail + one-click SQLite binary `.db` snapshots and JSON archive exports.

---

## 2. Technology Stack
- **Backend:** Node.js (v24) + Express + built-in `node:sqlite` (`DatabaseSync`) + `multer` (bill uploads) + `pdfkit` (PDF reports) + `exceljs` (Excel `.xlsx` exports)
- **Database:** SQLite (`home-construction-tracker/backend/data/construction.db`) with `WAL` mode & `foreign_keys = ON`
- **Frontend:** React 19 + Vite + Tailwind CSS v4 + Lucide Icons + Apple-inspired Light UI
- **Testing:** Node.js built-in test runner (`node --test`) covering financial invariants, labour advance accounting, inventory math, duplicate detection, and API endpoints.

---

## 3. Folder Structure

```text
home-construction-tracker/
├── docs/
│   └── ARCHITECTURE.md
├── database/
│   └── schema.sql
├── backend/
│   ├── package.json
│   ├── data/                  # SQLite database file (construction.db)
│   ├── backups/               # Timestamped .db & .json backups
│   ├── storage/bills/         # Uploaded bill photos, PDFs, payment screenshots
│   └── src/
│       ├── server.js          # Express entrypoint & middleware
│       ├── db/
│       │   └── database.js    # SQLite connection, schema init, migrations, audit helper
│       ├── services/
│       │   ├── financeService.js    # Dashboard KPIs, Remaining ₹65L math, Analytics
│       │   ├── advisorService.js    # AI Financial Advisor (Actuals vs Estimates)
│       │   └── reportService.js     # PDF & Excel report generation
│       ├── routes/
│       │   ├── project.js     # Project settings & construction stages
│       │   ├── categories.js  # 18 construction categories
│       │   ├── expenses.js    # Expense CRUD, duplicate check, CSV historical import
│       │   ├── labour.js      # Workers, daily attendance, advances & wage payments
│       │   ├── inventory.js   # Material inventory & stock movements
│       │   ├── bills.js       # Bill uploads, SHA-256 deduplication, file serving
│       │   ├── analytics.js   # Interactive chart datasets & AI Financial Advisor
│       │   ├── reports.js     # Daily, Monthly, Complete, Supplier, Labour + PDF/Excel
│       │   └── backups.js     # Database backups, audit logs, restore
│       └── tests/
│           └── finance.test.js
└── frontend/
    ├── package.json
    ├── index.html
    └── src/
        ├── App.jsx
        ├── index.css
        ├── i18n/
        │   └── translations.js   # English + Tamil labels & category mappings
        ├── utils/
        │   └── format.js         # Indian Rupee (₹65,00,000) formatter & date helpers
        ├── services/
        │   └── api.js            # Typed API client
        ├── components/
        │   ├── Layout.jsx        # Apple-inspired sidebar + mobile bottom bar + language switch
        │   ├── Charts.jsx        # Interactive SVG charts (Monthly, Category, Budget vs Actual, Burn-down)
        │   └── ConfirmModal.jsx  # Safe delete/edit confirmation modal
        └── pages/
            ├── Dashboard.jsx
            ├── Expenses.jsx
            ├── Labour.jsx
            ├── Inventory.jsx
            ├── Bills.jsx
            ├── Analytics.jsx
            ├── Advisor.jsx
            ├── Reports.jsx
            └── SettingsBackups.jsx
```

---

## 4. Database Entity Relationships

- `project_settings` (1 row): Stores `total_budget` (₹65,00,000), `status` (`Started`), currency (`INR`), and start date.
- `construction_stages` (10 milestone stages): Tracks physical construction completion % independently from spending.
- `categories` (18 fixed categories): English & Tamil names, `group_type` (`material` | `labour` | `work` | `other`), `is_optional` (`Land & Registration`).
- `expenses` -> `categories`, `suppliers`: Core financial ledger with auto-calculated `total_amount`, `paid_amount`, `pending_amount`, `payment_status` (`Paid` | `Partial` | `Unpaid`).
- `bills` -> `expenses` / `labour_transactions`: Stores uploaded files with `file_hash` (SHA-256) to block duplicate bills.
- `workers` -> `labour_attendance`, `labour_transactions`: Tracks daily wage rates, daily attendance units, earned amounts, advances, and settlements without double-counting.
- `material_inventory` -> `material_stock_movements` -> `expenses`: Tracks purchased quantity, unit price, supplier, used quantity, and remaining stock.
- `audit_logs` & `backups`: Full historical audit trail and snapshot management.
