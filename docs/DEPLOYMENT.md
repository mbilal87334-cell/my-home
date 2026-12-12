# Deployment & Maintenance Guide (GitHub + Render.com + PostgreSQL + Cloud Storage)

## 1. Prerequisites
1. A **GitHub** account and repository (e.g., `my-dream-home-construction`).
2. A **Render.com** account connected to your GitHub.
3. A persistent **Object Storage** bucket for bill photos & PDFs (recommended free-tier options):
   - **Cloudflare R2** (10 GB/month free, S3-compatible) — **Recommended**
   - Or **Cloudinary** (free tier image & PDF storage)

---

## 2. Push Source Code to GitHub

From inside `home-construction-tracker/`:
```bash
git status
git remote add origin https://github.com/<YOUR_USERNAME>/<YOUR_REPO>.git
git branch -M main
git push -u origin main
```

> **Security Check:** `.gitignore` excludes `.env`, `node_modules/`, `backend/data/`, `backend/storage/`, `backend/backups/*.db`, and `frontend/dist/`. Never commit secrets.

---

## 3. Configure Permanent File Storage (Cloudflare R2 Example)

1. In Cloudflare Dashboard → **R2 Object Storage** → **Create Bucket** (e.g., `dream-home-bills`).
2. Go to **Manage R2 API Tokens** → **Create API Token** (Object Read & Write for `dream-home-bills`).
3. Note:
   - `S3_BUCKET` = `dream-home-bills`
   - `S3_REGION` = `auto`
   - `S3_ENDPOINT` = `https://<YOUR_CLOUDFLARE_ACCOUNT_ID>.r2.cloudflarestorage.com`
   - `S3_ACCESS_KEY_ID` = `<token access key>`
   - `S3_SECRET_ACCESS_KEY` = `<token secret key>`
   - `CLOUD_STORAGE_PROVIDER` = `s3`

*(Alternatively, for Cloudinary, set `CLOUD_STORAGE_PROVIDER=cloudinary`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`.)*

---

## 4. Deploy to Render.com (Blueprint or Manual)

### Option A: One-Click Blueprint (`render.yaml`)
1. Open [https://dashboard.render.com](https://dashboard.render.com) → **New +** → **Blueprint**.
2. Connect your GitHub repository containing `home-construction-tracker/render.yaml` (if `home-construction-tracker` is the repo root).
3. Render automatically provisions:
   - **PostgreSQL database:** `dream-home-postgres` (injects `DATABASE_URL` automatically)
   - **Web Service:** `my-dream-home-construction`
     - Build Command: `npm run render:build`
     - Start Command: `npm start`
     - Health Check Path: `/api/health`
     - Auto-generates `JWT_SECRET`
4. Fill in the prompted `S3_*` (or `CLOUDINARY_*`) environment variables and click **Apply**.

### Option B: Manual Render Setup
1. Create a **Render PostgreSQL** instance first and copy its **Internal Database URL**.
2. Create a **Web Service** linked to your GitHub repo:
   - **Build Command:** `npm run render:build`
   - **Start Command:** `npm start`
   - **Health Check Path:** `/api/health`
3. Add Environment Variables:
   - `NODE_ENV=production`
   - `DATABASE_URL=<Internal Database URL>`
   - `JWT_SECRET=<64-char random hex>`
   - `CORS_ORIGINS=https://<your-service>.onrender.com`
   - `CLOUD_STORAGE_PROVIDER=s3` (plus `S3_BUCKET`, `S3_REGION`, `S3_ENDPOINT`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`)

---

## 5. Post-Deployment Verification & Maintenance

1. Check `https://<your-service>.onrender.com/api/health` → verify `"status": "ok"` and `"database": "postgresql"`.
2. Open `https://<your-service>.onrender.com/` and create your Admin account.
3. Add a test expense and upload a test bill, then redeploy or restart the service to verify PostgreSQL + Cloud Storage persistence.
4. Use **Profile, Settings & Backups → Snapshot Now / Export JSON** regularly to download offline JSON archives.
5. Note on Render Free PostgreSQL: Render's free PostgreSQL tier expires after 90 days unless upgraded; always keep regular JSON snapshots downloaded or upgrade to a Starter PostgreSQL plan before 90 days.
