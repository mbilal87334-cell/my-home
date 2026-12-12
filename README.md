# My Dream Home – Construction Management System

A production-ready, bilingual (**English & Tamil / தமிழ்**) full-stack financial & construction management system built for a **₹65,00,000** home construction project (**Ground Floor, First Floor, Second Floor, and Common Construction Expenses** — with **Land purchase cost excluded** from the construction budget).

---

## Core Architecture & Stack

- **Frontend:** React 19, Vite 6, Tailwind CSS v4, Lucide Icons
- **Backend:** Node.js 24, Express 4, Helmet, Express Rate Limit, JWT (`jsonwebtoken` + `HttpOnly` cookies), `bcryptjs`, Multer, PDFKit, ExcelJS
- **Database:** PostgreSQL (`pg` via `DATABASE_URL` in production, automated SQL migrations in `database/migrations/001_initial_postgresql.sql`), with local SQLite fallback for offline tests (`001_initial_sqlite.sql`)
- **Permanent File Storage:** S3-compatible Cloud Object Storage (`@aws-sdk/client-s3` for Cloudflare R2, AWS S3, Backblaze B2, Supabase S3) or Cloudinary, with SHA-256 duplicate blocking and magic-byte validation

---

## 13 Complete Modules

1. **Dashboard** — ₹65,00,000 Construction Budget (Land excluded), Spent, Remaining, Pending, Material & Labour totals, Monthly spend, Weighted Stage Progress, Floor-wise strip
2. **Floor-wise Tracking** — Ground Floor, First Floor, Second Floor, Common Construction Expenses (Material, Labour, Pending, Total — mathematically reconciled with zero double-counting)
3. **Expense Management** — Floor & Category tagging, auto `Quantity × Unit Price`, Paid / Partial / Unpaid split, duplicate bill blocking, follow-up payments, edit & soft-delete with audit trail
4. **Bill & Invoice Upload** — Photo, PDF & UPI screenshot uploads to persistent cloud storage with SHA-256 deduplication
5. **Material Inventory** — Purchased qty, unit price, supplier, site usage, remaining stock
6. **Labour & Contractor Management** — Contractors + Workers, floor-tagged attendance, advances & wage settlements without double counting
7. **Supplier Management** — Supplier directory, GSTIN, contacts, billed totals & pending balances
8. **Budget Management** — Allocate ₹65,00,000 across Floors & 18 Construction Categories
9. **Payment Tracking** — Unified payment ledger & pending dues queue
10. **Financial Analytics** — Interactive Floor comparison, Monthly spend, Category bars, Material vs Labour, Remaining ₹65L burn-down
11. **PDF & Excel Reports** — Complete, Floor-wise, Daily, Monthly, Supplier-wise, Labour reports + `.pdf` & `.xlsx` downloads
12. **Database Backup & Restore** — Cloud JSON snapshots, one-click restore (with pre-restore safety snapshot), and full audit trail
13. **User Profile & Security** — Admin account setup, JWT + HttpOnly cookie auth, password change, rate limiting

---

## Local Development Setup

```bash
cd home-construction-tracker
npm run render:build
npm test
npm start
```

Open `http://localhost:4000` in your browser.

---

## First-Time Admin Account Setup

1. Open the deployed site (or `http://localhost:4000`).
2. On first launch (when zero users exist in PostgreSQL), the app displays **Create Admin Account**.
3. Enter your **Full Name**, **Email**, and a strong **Password (minimum 8 characters)**.
4. After the first admin is created, public registration is automatically locked (`403`) unless explicitly enabled.

---

## Production Deployment (GitHub + Render.com)

See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for the complete Render.com PostgreSQL, Cloudflare R2 / Cloudinary storage, and GitHub CI/CD deployment guide.
