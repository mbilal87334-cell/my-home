import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../app.js';
import { createFullSnapshot, round2 } from '../db/database.js';
import { computeExpenseAmounts, getDashboardSummary } from '../services/financeService.js';
import { runFinancialAdvisor } from '../services/advisorService.js';
import { buildReportData, generateExcelReport, generatePdfReportBuffer } from '../services/reportService.js';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret-key-minimum-32-chars-long';

async function createTempContext(existingDbPath = null) {
  const tmpDir = existingDbPath
    ? path.dirname(existingDbPath)
    : fs.mkdtempSync(path.join(os.tmpdir(), 'mdh-test-'));
  const sqlitePath = existingDbPath || path.join(tmpDir, 'test.db');
  const billsDir = path.join(tmpDir, 'bills');
  const { app, db } = await createApp({ databaseUrl: '', sqlitePath, billsDir });

  return {
    tmpDir,
    sqlitePath,
    billsDir,
    app,
    db,
    async cleanup(removeFiles = true) {
      await db.close();
      if (removeFiles) fs.rmSync(tmpDir, { recursive: true, force: true });
    },
  };
}

async function startServer(app) {
  return new Promise((resolve) => {
    const server = app.listen(0, () => {
      const addr = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

test('Auth protection: unauthenticated requests blocked (401), admin registration & login work', async () => {
  const ctx = await createTempContext();
  const { server, baseUrl } = await startServer(ctx.app);
  try {
    // Unauthenticated dashboard must be blocked
    const unauthRes = await fetch(`${baseUrl}/api/dashboard`);
    assert.equal(unauthRes.status, 401);

    // Public ping & health checks are open
    const pingRes = await fetch(`${baseUrl}/api/ping`);
    assert.equal(pingRes.status, 200);
    const ping = await pingRes.json();
    assert.equal(ping.status, 'awake');

    const headPing = await fetch(`${baseUrl}/api/ping`, { method: 'HEAD' });
    assert.equal(headPing.status, 200);

    const health = await (await fetch(`${baseUrl}/api/health`)).json();
    assert.equal(health.status, 'ok');

    // Register first admin
    const regRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        full_name: 'Homeowner Admin',
        email: 'admin@dreamhome.test',
        password: 'StrongPassword123',
      }),
    });
    assert.equal(regRes.status, 201);
    const regData = await regRes.json();
    assert.ok(regData.token);
    assert.equal(regData.user.role, 'SUPER_ADMIN');

    // Password is hashed in DB
    const dbUser = await ctx.db.get('SELECT password_hash FROM users WHERE email = $1', ['admin@dreamhome.test']);
    assert.notEqual(dbUser.password_hash, 'StrongPassword123');
    assert.ok(dbUser.password_hash.startsWith('$2'));

    // Wrong password rejected
    const badLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'admin@dreamhome.test', password: 'WrongPassword' }),
    });
    assert.equal(badLogin.status, 401);

    // Valid login succeeds
    const okLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'admin@dreamhome.test', password: 'StrongPassword123' }),
    });
    assert.equal(okLogin.status, 200);
  } finally {
    server.close();
    await ctx.cleanup();
  }
});

test('Land cost exclusion, Floor-wise accounting, and zero double-counting of labour advances', async () => {
  const ctx = await createTempContext();
  const { server, baseUrl } = await startServer(ctx.app);
  try {
    const reg = await (
      await fetch(`${baseUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ full_name: 'Admin', email: 'a@test.com', password: 'Password123' }),
      })
    ).json();
    const authHeaders = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${reg.token}`,
    };

    // 1. Add Land Cost (Category 1) -> ₹25,00,000 must be EXCLUDED from ₹65L construction budget
    const landRes = await fetch(`${baseUrl}/api/expenses`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        expense_date: '2026-10-01',
        floor_id: 4,
        category_id: 1, // Land & Registration
        item_name: 'Plot Registration',
        quantity: 1,
        unit: 'Lumpsum',
        unit_price: 2500000,
        paid_amount: 2500000,
      }),
    });
    assert.equal(landRes.status, 201);

    // 2. Ground Floor Cement: 100 bags @ ₹400 = ₹40,000 (Paid ₹25,000, Pending ₹15,000)
    await fetch(`${baseUrl}/api/expenses`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        expense_date: '2026-11-05',
        floor_id: 1, // Ground Floor
        category_id: 3, // Cement
        item_name: 'OPC 53 Cement',
        supplier_name: 'Sri Traders',
        quantity: 100,
        unit: 'Bags',
        unit_price: 400,
        paid_amount: 25000,
        bill_number: 'GF-001',
        add_to_inventory: true,
      }),
    });

    // 3. First Floor Bricks: 5000 Nos @ ₹10 = ₹50,000 (Unpaid ₹0 paid)
    await fetch(`${baseUrl}/api/expenses`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        expense_date: '2026-12-01',
        floor_id: 2, // First Floor
        category_id: 7, // Bricks
        item_name: 'Red Clay Bricks',
        supplier_name: 'Kaveri Kilns',
        quantity: 5000,
        unit: 'Nos',
        unit_price: 10,
        paid_amount: 0,
        payment_method: 'Credit',
        bill_number: 'FF-001',
      }),
    });

    // 4. Labour Worker Rajan (₹1,000/day): ₹8,000 advance + 3 days Ground Floor + 3 days First Floor (₹6,000 earned)
    const { worker } = await (
      await fetch(`${baseUrl}/api/labour/workers`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ name: 'Rajan', work_type: 'Mason', daily_wage: 1000, floor_id: 1 }),
      })
    ).json();

    await fetch(`${baseUrl}/api/labour/transactions`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        worker_id: worker.id,
        floor_id: 4,
        transaction_date: '2026-12-01',
        transaction_type: 'advance',
        amount: 8000,
      }),
    });

    for (const [d, fid] of [
      ['2026-12-02', 1],
      ['2026-12-03', 1],
      ['2026-12-04', 1],
      ['2026-12-05', 2],
      ['2026-12-06', 2],
      ['2026-12-07', 2],
    ]) {
      await fetch(`${baseUrl}/api/labour/attendance`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          worker_id: worker.id,
          floor_id: fid,
          work_date: d,
          attendance_status: 'Present',
        }),
      });
    }

    const dash = await (
      await fetch(`${baseUrl}/api/dashboard?month=2026-12`, { headers: authHeaders })
    ).json();

    // Land cost excluded from ₹65L construction budget:
    assert.equal(dash.kpis.excluded_land_cost_total, 2500000);
    // Total construction spent = 40,000 + 50,000 + 8,000 (advance covers 6,000 earned!) = 98,000
    assert.equal(dash.kpis.total_amount_spent, 98000);
    assert.equal(dash.kpis.remaining_budget, 6500000 - 98000);
    assert.equal(dash.kpis.total_paid, 25000 + 8000);
    assert.equal(dash.kpis.pending_payments, 15000 + 50000);

    // Floor reconciliation invariant: SUM(all 4 floors) === overall construction spent!
    const sumFloors = round2(dash.floor_breakdown.reduce((s, f) => s + f.total_expenses, 0));
    const sumFloorsLab = round2(dash.floor_breakdown.reduce((s, f) => s + f.labour_cost, 0));
    const sumFloorsPen = round2(dash.floor_breakdown.reduce((s, f) => s + f.pending_payments, 0));
    assert.equal(sumFloors, dash.kpis.total_amount_spent);
    assert.equal(sumFloorsLab, dash.kpis.total_labour_expenses);
    assert.equal(sumFloorsPen, dash.kpis.pending_payments);

    // Check PDF, Excel, Floor report, and Backup Snapshot + Restore
    const floorReport = await buildReportData(ctx.db, { type: 'floor' });
    assert.equal(floorReport.floors.length, 4);
    const pdfBuf = await generatePdfReportBuffer(floorReport);
    assert.equal(pdfBuf.subarray(0, 5).toString('utf8'), '%PDF-');
    const xlBuf = Buffer.from(await generateExcelReport(floorReport));
    assert.equal(xlBuf.subarray(0, 2).toString('utf8'), 'PK');

    const snap = await createFullSnapshot(ctx.db, { backupType: 'manual', notes: 'Test snapshot' });
    assert.ok(snap.size_bytes > 0);
  } finally {
    server.close();
    await ctx.cleanup();
  }
});

test('Database persistence after server restart & invalid magic-byte upload rejection', async () => {
  const ctx1 = await createTempContext();
  const { server: s1, baseUrl: url1 } = await startServer(ctx1.app);
  let token;
  try {
    const reg = await (
      await fetch(`${url1}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ full_name: 'Owner', email: 'owner@test.com', password: 'Password123' }),
      })
    ).json();
    token = reg.token;

    await fetch(`${url1}/api/expenses`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        expense_date: '2026-12-10',
        floor_id: 3, // Second Floor
        category_id: 4, // Steel
        item_name: 'TMT 12mm Steel',
        quantity: 2,
        unit: 'Tons',
        unit_price: 62000,
        paid_amount: 124000,
      }),
    });

    // Spoofed PNG upload (wrong magic bytes) must be rejected (400)
    const badForm = new FormData();
    badForm.append('file', new Blob([Buffer.from('NOT_A_PNG_EXE')], { type: 'image/png' }), 'fake.png');
    const badUpload = await fetch(`${url1}/api/bills`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: badForm,
    });
    assert.equal(badUpload.status, 400);
  } finally {
    s1.close();
    await ctx1.cleanup(false); // Keep DB file to simulate restart!
  }

  // Restart server pointing to the same database file
  const ctx2 = await createTempContext(ctx1.sqlitePath);
  const { server: s2, baseUrl: url2 } = await startServer(ctx2.app);
  try {
    const dash = await (
      await fetch(`${url2}/api/dashboard`, { headers: { Authorization: `Bearer ${token}` } })
    ).json();
    assert.equal(dash.kpis.total_amount_spent, 124000);
    assert.equal(dash.kpis.remaining_budget, 6500000 - 124000);
    const secondFloor = dash.floor_breakdown.find((f) => f.slug === 'second_floor');
    assert.equal(secondFloor.total_expenses, 124000);
  } finally {
    s2.close();
    await ctx2.cleanup(true);
  }
});
