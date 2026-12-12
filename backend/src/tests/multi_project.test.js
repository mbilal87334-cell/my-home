import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../app.js';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret-key-minimum-32-chars-long';

async function startTempApp(existingSqlitePath = null) {
  const tmpDir = existingSqlitePath
    ? path.dirname(existingSqlitePath)
    : fs.mkdtempSync(path.join(os.tmpdir(), 'mdh-multi-'));
  const sqlitePath = existingSqlitePath || path.join(tmpDir, 'multi.db');
  const billsDir = path.join(tmpDir, 'bills');
  const { app, db } = await createApp({ databaseUrl: '', sqlitePath, billsDir });
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  return {
    tmpDir,
    sqlitePath,
    billsDir,
    db,
    server,
    baseUrl,
    async close(removeFiles = true) {
      server.close();
      await db.close();
      if (removeFiles) {
        try {
          fs.rmSync(tmpDir, { recursive: true, force: true });
        } catch {
          // ignore windows temp cleanup lock
        }
      }
    },
  };
}

async function apiReq(baseUrl, pathStr, { method = 'GET', body, token, projectId } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (projectId) headers['X-Project-Id'] = String(projectId);
  const isForm = body instanceof FormData;
  if (!isForm && body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(`${baseUrl}${pathStr}`, {
    method,
    headers,
    body: isForm ? body : body !== undefined ? JSON.stringify(body) : undefined,
  });
  const ct = res.headers.get('content-type') || '';
  const data = ct.includes('application/json') ? await res.json() : await res.arrayBuffer();
  return { status: res.status, data };
}

test('Multi-Home ERP: Complete project_id isolation, independent budgets, migration & cross-project guards', async () => {
  const ctx = await startTempApp();
  let restarted = null;
  try {
    // 1. Register primary Admin -> automatically owns migrated Project #1 (My Dream Home ₹65L)
    const reg = await apiReq(ctx.baseUrl, '/api/auth/register', {
      method: 'POST',
      body: { full_name: 'Multi Owner', email: 'owner@multi.test', password: 'Password123!' },
    });
    assert.equal(reg.status, 201);
    const token = reg.data.token;

    const list1 = await apiReq(ctx.baseUrl, '/api/projects', { token });
    assert.equal(list1.status, 200);
    assert.equal(list1.data.projects.length, 1);
    assert.equal(list1.data.projects[0].project_code, 'MDH-0001');
    assert.equal(list1.data.projects[0].total_budget, 6500000);

    // 2. Add House 02 (₹80,00,000, G+1) and House 03 (₹45,00,000, custom 4 floors)
    const h2 = await apiReq(ctx.baseUrl, '/api/projects', {
      method: 'POST',
      token,
      body: {
        project_name: 'House 02 - Green Villa',
        owner_name: 'Karthik',
        owner_phone: '9876543210',
        address: '12 Anna Nagar',
        city: 'Chennai',
        construction_type: 'Modern Villa',
        num_floors: 2,
        floors: [
          { name_en: 'Ground Floor', budget_allocation: 4500000 },
          { name_en: 'First Floor', budget_allocation: 2500000 },
          { name_en: 'Common Works', slug: 'common', budget_allocation: 1000000 },
        ],
      },
    });
    assert.equal(h2.status, 201);
    const h2Id = h2.data.project.id;
    assert.equal(h2.data.project.total_budget, 8000000);
    assert.equal(h2.data.floors.length, 3);
    assert.ok(h2.data.project.project_code.startsWith('MDH-'));

    const h3 = await apiReq(ctx.baseUrl, '/api/projects', {
      method: 'POST',
      token,
      body: {
        project_name: 'House 03 - Garden Duplex',
        owner_name: 'Meena',
        city: 'Coimbatore',
        floors: [
          { name_en: 'Ground Floor', budget_allocation: 2000000 },
          { name_en: 'First Floor', budget_allocation: 1500000 },
          { name_en: 'Common Construction Expenses', slug: 'common', budget_allocation: 1000000 },
        ],
      },
    });
    assert.equal(h3.status, 201);
    const h3Id = h3.data.project.id;
    assert.equal(h3.data.project.total_budget, 4500000);

    // Upload House 02 photo and verify protected retrieval
    const pngBytes = Buffer.from(
      '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
      'hex'
    );
    const photoFd = new FormData();
    photoFd.append('photo', new Blob([pngBytes], { type: 'image/png' }), 'house2.png');
    const photoUp = await apiReq(ctx.baseUrl, `/api/projects/${h2Id}/photo`, {
      method: 'POST',
      token,
      body: photoFd,
    });
    assert.equal(photoUp.status, 200);
    const photoGet = await apiReq(ctx.baseUrl, `/api/projects/${h2Id}/photo`, { token });
    assert.equal(photoGet.status, 200);

    // 3. Record Expense, Supplier, Worker, Attendance, Payment, Inventory & Bill inside House 01
    const h1Exp = await apiReq(ctx.baseUrl, '/api/expenses', {
      method: 'POST',
      token,
      projectId: 1,
      body: {
        expense_date: '2026-12-10',
        floor_id: 1,
        category_id: 3, // Cement
        item_name: 'House1 Ultratech Cement',
        supplier_name: 'Sri Traders',
        quantity: 100,
        unit: 'Bags',
        unit_price: 400,
        paid_amount: 30000,
        bill_number: 'H1-101',
        add_to_inventory: true,
      },
    });
    assert.equal(h1Exp.status, 201);
    const h1ExpId = h1Exp.data.expense.id;

    const h1Worker = await apiReq(ctx.baseUrl, '/api/labour/workers', {
      method: 'POST',
      token,
      projectId: 1,
      body: { name: 'Raju (H1 Mason)', work_type: 'Mason', floor_id: 1, daily_wage: 1200 },
    });
    assert.equal(h1Worker.status, 201);

    await apiReq(ctx.baseUrl, '/api/labour/attendance', {
      method: 'POST',
      token,
      projectId: 1,
      body: { worker_id: h1Worker.data.worker.id, floor_id: 1, work_date: '2026-12-10', day_units: 1 },
    });

    const h1BillFd = new FormData();
    h1BillFd.append('file', new Blob([pngBytes], { type: 'image/png' }), 'h1_bill.png');
    h1BillFd.append('expense_id', String(h1ExpId));
    const h1Bill = await apiReq(ctx.baseUrl, '/api/bills', {
      method: 'POST',
      token,
      projectId: 1,
      body: h1BillFd,
    });
    assert.equal(h1Bill.status, 201);

    // 4. Switch to House 02 -> House 01 records MUST NOT appear anywhere!
    const h2Exps = await apiReq(ctx.baseUrl, '/api/expenses', { token, projectId: h2Id });
    assert.equal(h2Exps.data.expenses.length, 0);

    const h2Sups = await apiReq(ctx.baseUrl, '/api/suppliers', { token, projectId: h2Id });
    assert.equal(h2Sups.data.suppliers.length, 0);

    const h2Workers = await apiReq(ctx.baseUrl, '/api/labour/workers', { token, projectId: h2Id });
    assert.equal(h2Workers.data.workers.length, 0);

    const h2Inv = await apiReq(ctx.baseUrl, '/api/inventory', { token, projectId: h2Id });
    assert.equal(h2Inv.data.materials.length, 0);

    const h2Bills = await apiReq(ctx.baseUrl, '/api/bills', { token, projectId: h2Id });
    assert.equal(h2Bills.data.bills.length, 0);

    const h2Dash = await apiReq(ctx.baseUrl, '/api/dashboard', { token, projectId: h2Id });
    assert.equal(h2Dash.data.kpis.total_amount_spent, 0);
    assert.equal(h2Dash.data.kpis.total_budget, 8000000);
    assert.equal(h2Dash.data.kpis.remaining_budget, 8000000);

    // Cross-project API manipulation guards
    const crossEdit = await apiReq(ctx.baseUrl, `/api/expenses/${h1ExpId}`, {
      method: 'PUT',
      token,
      projectId: h2Id,
      body: { item_name: 'Tamper Attempt', quantity: 1, unit_price: 100, paid_amount: 100 },
    });
    assert.equal(crossEdit.status, 404);

    const crossFloorExp = await apiReq(ctx.baseUrl, '/api/expenses', {
      method: 'POST',
      token,
      projectId: h2Id,
      body: {
        expense_date: '2026-12-11',
        floor_id: 1, // belongs to House 01!
        category_id: 4,
        item_name: 'Cross Floor Leak Attempt',
        quantity: 1,
        unit_price: 500,
      },
    });
    assert.equal(crossFloorExp.status, 400);

    const crossBillDownload = await apiReq(ctx.baseUrl, `/api/bills/${h1Bill.data.bill.id}/file`, {
      token,
      projectId: h2Id,
    });
    assert.equal(crossBillDownload.status, 404);

    // 5. Record separate Expense, same supplier name, Worker & identical bill file inside House 02
    const h2Floor1Id = h2.data.floors[0].id;
    const h2Exp = await apiReq(ctx.baseUrl, '/api/expenses', {
      method: 'POST',
      token,
      projectId: h2Id,
      body: {
        expense_date: '2026-12-11',
        floor_id: h2Floor1Id,
        category_id: 4, // Steel
        item_name: 'House2 TMT Steel',
        supplier_name: 'Sri Traders', // same vendor name allowed per project independently!
        quantity: 2,
        unit: 'Tons',
        unit_price: 60000,
        paid_amount: 70000,
      },
    });
    assert.equal(h2Exp.status, 201);

    const h2Worker = await apiReq(ctx.baseUrl, '/api/labour/workers', {
      method: 'POST',
      token,
      projectId: h2Id,
      body: { name: 'Velu (H2 Bender)', work_type: 'Bar Bender', floor_id: h2Floor1Id, daily_wage: 1500 },
    });
    assert.equal(h2Worker.status, 201);

    // Same PDF/PNG allowed in different project without colliding with House 01 hash
    const h2BillFd = new FormData();
    h2BillFd.append('file', new Blob([pngBytes], { type: 'image/png' }), 'h2_bill.png');
    h2BillFd.append('expense_id', String(h2Exp.data.expense.id));
    const h2Bill = await apiReq(ctx.baseUrl, '/api/bills', {
      method: 'POST',
      token,
      projectId: h2Id,
      body: h2BillFd,
    });
    assert.equal(h2Bill.status, 201);

    // Verify independent KPIs for House 01 vs House 02 vs Global Overview
    const d1 = await apiReq(ctx.baseUrl, '/api/dashboard', { token, projectId: 1 });
    const d2 = await apiReq(ctx.baseUrl, '/api/dashboard', { token, projectId: h2Id });
    assert.equal(d1.data.kpis.total_amount_spent, 41200); // 40000 cement + 1200 mason
    assert.equal(d1.data.kpis.remaining_budget, 6458800);
    assert.equal(d2.data.kpis.total_amount_spent, 120000); // 120000 steel
    assert.equal(d2.data.kpis.remaining_budget, 7880000);
    assert.equal(d2.data.kpis.pending_payments, 50000);

    const overview = await apiReq(ctx.baseUrl, '/api/projects/overview', { token });
    assert.equal(overview.status, 200);
    assert.equal(overview.data.totals.total_projects, 3);
    assert.equal(overview.data.totals.total_combined_budget, 6500000 + 8000000 + 4500000);
    assert.equal(overview.data.totals.total_combined_spent, 41200 + 120000);

    // House-specific Reports verify isolation
    const r2 = await apiReq(ctx.baseUrl, '/api/reports?type=complete', { token, projectId: h2Id });
    assert.equal(r2.data.expenses.length, 1);
    assert.equal(r2.data.expenses[0].item_name, 'House2 TMT Steel');
    assert.equal(r2.data.workers.length, 1);

    const pdf2 = await apiReq(ctx.baseUrl, '/api/reports/export/pdf?type=complete', { token, projectId: h2Id });
    const xlsx2 = await apiReq(ctx.baseUrl, '/api/reports/export/excel?type=complete', { token, projectId: h2Id });
    assert.equal(pdf2.status, 200);
    assert.equal(xlsx2.status, 200);
    assert.ok(pdf2.data.byteLength > 500);
    assert.ok(xlsx2.data.byteLength > 2000);

    // Archive House 03, test strong delete confirmation
    const arch3 = await apiReq(ctx.baseUrl, `/api/projects/${h3Id}/archive`, {
      method: 'PATCH',
      token,
      body: { archived: true },
    });
    assert.equal(Boolean(arch3.data.project.is_archived), true);

    const weakDel = await apiReq(ctx.baseUrl, `/api/projects/${h3Id}`, {
      method: 'DELETE',
      token,
      body: { confirm_name: 'Wrong Name' },
    });
    assert.equal(weakDel.status, 400);

    const strongDel = await apiReq(ctx.baseUrl, `/api/projects/${h3Id}`, {
      method: 'DELETE',
      token,
      body: { confirm_name: 'House 03 - Garden Duplex' },
    });
    assert.equal(strongDel.status, 200);

    // Persistence across server restart
    const sqlitePath = ctx.sqlitePath;
    await ctx.close(false);
    restarted = await startTempApp(sqlitePath);

    const login2 = await apiReq(restarted.baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { email: 'owner@multi.test', password: 'Password123!' },
    });
    assert.equal(login2.status, 200);
    const token2 = login2.data.token;

    const afterRestart = await apiReq(restarted.baseUrl, '/api/projects', { token: token2 });
    assert.equal(afterRestart.data.projects.length, 2); // House 01 & House 02 intact, House 03 soft-deleted
    const d1After = await apiReq(restarted.baseUrl, '/api/dashboard', { token: token2, projectId: 1 });
    assert.equal(d1After.data.kpis.total_amount_spent, 41200);
  } finally {
    if (restarted) {
      await restarted.close(true);
    } else {
      await ctx.close(true);
    }
  }
});
