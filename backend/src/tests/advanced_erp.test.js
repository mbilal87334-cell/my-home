import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../app.js';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret-key-minimum-32-chars-long';

async function startTempApp() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mdh-adv-'));
  const sqlitePath = path.join(tmpDir, 'adv.db');
  const billsDir = path.join(tmpDir, 'bills');
  const { app, db } = await createApp({ databaseUrl: '', sqlitePath, billsDir });
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  return {
    tmpDir,
    db,
    server,
    baseUrl,
    async close() {
      server.close();
      await db.close();
      try {
        fs.rmSync(tmpDir, { recursive: true, force: true });
      } catch {
        // ignore lock cleanup on windows
      }
    },
  };
}

async function req(baseUrl, pathStr, { method = 'GET', body, token, projectId } = {}) {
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
  const data = ct.includes('application/json') ? await res.json() : await res.text();
  return { status: res.status, headers: res.headers, data };
}

test('Advanced ERP: Rooms, Purchase Orders, Smart Reminders, Global Search, OCR PDF, Multi-Period Analytics, CSV & Granular Owner Permissions', async () => {
  const ctx = await startTempApp();
  try {
    // 1. Register Super Admin
    const regRes = await req(ctx.baseUrl, '/api/auth/register', {
      method: 'POST',
      body: { full_name: 'ERP Super Admin', email: 'admin@adv-erp.test', password: 'Password123!' },
    });
    assert.equal(regRes.status, 201);
    const adminToken = regRes.data.token;

    // 2. Room-wise Progress CRUD
    const catRes = await req(ctx.baseUrl, '/api/categories', { token: adminToken });
    assert.equal(catRes.status, 200);
    const gfId = catRes.data.floors[0].id;
    const cementCatId = catRes.data.categories.find((c) => c.slug === 'cement').id;

    const roomCreate = await req(ctx.baseUrl, '/api/rooms', {
      method: 'POST',
      token: adminToken,
      body: {
        name: 'Master Bedroom',
        floor_id: gfId,
        room_type: 'Bedroom',
        work_stage: 'Plastering',
        completion_pct: 60,
        status: 'In Progress',
        notes: 'Wall plastering completed on 3 sides',
      },
    });
    assert.equal(roomCreate.status, 201);
    const roomId = roomCreate.data.room.id;

    const roomList = await req(ctx.baseUrl, '/api/rooms', { token: adminToken });
    assert.equal(roomList.status, 200);
    assert.equal(roomList.data.rooms.length, 1);
    assert.equal(roomList.data.summary.avg_completion, 60);

    const roomUpd = await req(ctx.baseUrl, `/api/rooms/${roomId}`, {
      method: 'PUT',
      token: adminToken,
      body: { completion_pct: 100, work_stage: 'Completed', status: 'Completed' },
    });
    assert.equal(roomUpd.status, 200);
    assert.equal(roomUpd.data.room.status, 'Completed');

    // 3. Supplier + Purchase Order CRUD
    const supRes = await req(ctx.baseUrl, '/api/suppliers', {
      method: 'POST',
      token: adminToken,
      body: { name: 'Cauvery Traders', phone: '9876543210', category_focus: 'Cement' },
    });
    assert.equal(supRes.status, 201);
    const supId = supRes.data.supplier.id;

    const poCreate = await req(ctx.baseUrl, '/api/suppliers/purchase-orders', {
      method: 'POST',
      token: adminToken,
      body: {
        supplier_id: supId,
        floor_id: gfId,
        material_name: 'Ultratech Cement 53 Grade',
        quantity: 40,
        unit: 'Bags',
        unit_price: 380,
        status: 'Ordered',
      },
    });
    assert.equal(poCreate.status, 201);
    assert.equal(poCreate.data.purchase_order.total_amount, 15200);

    const poList = await req(ctx.baseUrl, '/api/suppliers/purchase-orders', { token: adminToken });
    assert.equal(poList.status, 200);
    assert.equal(poList.data.purchase_orders.length, 1);

    // 4. Add Today's Expense + Unpaid Expense + Worker Link
    const workerRes = await req(ctx.baseUrl, '/api/labour/workers', {
      method: 'POST',
      token: adminToken,
      body: { name: 'Karthik Mason', work_type: 'Mason', floor_id: gfId, daily_wage: 950 },
    });
    assert.equal(workerRes.status, 201);
    const workerId = workerRes.data.worker.id;

    const today = new Date().toISOString().slice(0, 10);
    const expRes = await req(ctx.baseUrl, '/api/expenses', {
      method: 'POST',
      token: adminToken,
      body: {
        expense_date: today,
        floor_id: gfId,
        category_id: cementCatId,
        supplier_name: 'Cauvery Traders',
        worker_id: workerId,
        item_name: 'Cement Lot Today',
        quantity: 10,
        unit: 'Bags',
        unit_price: 380,
        payment_method: 'Credit',
        paid_amount: 0,
        bill_number: 'INV-9001',
      },
    });
    assert.equal(expRes.status, 201);
    assert.equal(expRes.data.expense.worker_id, workerId);

    // Filter by worker_id
    const expFiltered = await req(ctx.baseUrl, `/api/expenses?worker_id=${workerId}`, { token: adminToken });
    assert.equal(expFiltered.status, 200);
    assert.equal(expFiltered.data.expenses.length, 1);

    // 5. Smart Reminders + Auto Dues Detection
    const remRes = await req(ctx.baseUrl, '/api/reminders', {
      method: 'POST',
      token: adminToken,
      body: {
        title: 'Clear Cauvery Traders Invoice',
        reminder_type: 'Supplier Payment',
        reminder_date: '2025-01-01',
        amount: 3800,
        related_entity: 'Cauvery Traders',
      },
    });
    assert.equal(remRes.status, 201);

    const remList = await req(ctx.baseUrl, '/api/reminders', { token: adminToken });
    assert.equal(remList.status, 200);
    assert.equal(remList.data.reminders.length, 1);
    assert.ok(remList.data.overdue_alerts.length >= 2);

    // 6. Dashboard Today Expenses + Multi-Period Analytics
    const dashRes = await req(ctx.baseUrl, '/api/dashboard', { token: adminToken });
    assert.equal(dashRes.status, 200);
    assert.equal(dashRes.data.kpis.today_expenses, 3800);
    assert.ok(Array.isArray(dashRes.data.upcoming_payments));
    assert.ok(dashRes.data.upcoming_payments.length >= 1);

    const anaRes = await req(ctx.baseUrl, '/api/analytics', { token: adminToken });
    assert.equal(anaRes.status, 200);
    assert.ok(Array.isArray(anaRes.data.daily_series));
    assert.ok(Array.isArray(anaRes.data.weekly_series));
    assert.ok(Array.isArray(anaRes.data.monthly_series));
    assert.ok(Array.isArray(anaRes.data.yearly_series));
    assert.ok(anaRes.data.daily_series.length >= 1);

    // 7. Global Search across records
    const searchRes = await req(ctx.baseUrl, '/api/search?q=Master', { token: adminToken });
    assert.equal(searchRes.status, 200);
    assert.ok(searchRes.data.results.some((r) => r.kind === 'room' && r.title === 'Master Bedroom'));

    // 8. PDF Bill OCR extraction endpoint
    const pdfText =
      '%PDF-1.4\n1 0 obj <<>> endobj\nstream\nBT (SRI MURUGAN TRADERS) Tj (Date: 15/12/2026) Tj (Invoice No: INV-445) Tj (Grand Total: Rs. 12,450.00) Tj ET\nendstream\n%%EOF';
    const ocrForm = new FormData();
    ocrForm.append('file', new Blob([pdfText], { type: 'application/pdf' }), 'invoice_test.pdf');
    const ocrRes = await req(ctx.baseUrl, '/api/bills/ocr', {
      method: 'POST',
      token: adminToken,
      body: ocrForm,
    });
    assert.equal(ocrRes.status, 200);
    assert.equal(ocrRes.data.ocr.bill_date, '2026-12-15');
    assert.equal(ocrRes.data.ocr.total_amount, 12450);
    assert.equal(ocrRes.data.ocr.bill_number, 'INV-445');

    // 9. Material Purchase Report & CSV Export
    const matRepRes = await req(ctx.baseUrl, '/api/reports?type=material', { token: adminToken });
    assert.equal(matRepRes.status, 200);
    assert.equal(matRepRes.data.report_type, 'material');

    const csvRes = await req(ctx.baseUrl, '/api/reports/export/csv?type=complete', { token: adminToken });
    assert.equal(csvRes.status, 200);
    assert.match(csvRes.headers.get('content-type') || '', /text\/csv/i);
    assert.match(csvRes.data, /Cement Lot Today/);

    // 10. Granular House Owner Permissions: 403 by default -> 201 after Super Admin grants can_add_expense
    const ownerCreate = await req(ctx.baseUrl, '/api/users', {
      method: 'POST',
      token: adminToken,
      body: {
        full_name: 'Owner User',
        email: 'owner@adv-erp.test',
        password: 'Password123!',
        role: 'HOUSE_OWNER',
        assigned_project_ids: [1],
      },
    });
    assert.equal(ownerCreate.status, 201);
    const ownerId = ownerCreate.data.user.id;

    const ownerLogin = await req(ctx.baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { email: 'owner@adv-erp.test', password: 'Password123!', portal: 'owner' },
    });
    assert.equal(ownerLogin.status, 200);
    const ownerToken = ownerLogin.data.token;

    // Denied before permission granted
    const deniedExp = await req(ctx.baseUrl, '/api/expenses', {
      method: 'POST',
      token: ownerToken,
      body: {
        expense_date: today,
        floor_id: gfId,
        category_id: cementCatId,
        item_name: 'Owner Unpermitted Test',
        quantity: 1,
        unit_price: 500,
        paid_amount: 500,
      },
    });
    assert.equal(deniedExp.status, 403);

    // Grant can_add_expense & can_upload_bill
    const grantRes = await req(ctx.baseUrl, `/api/users/${ownerId}/permissions`, {
      method: 'PUT',
      token: adminToken,
      body: { project_id: 1, can_add_expense: true, can_upload_bill: true },
    });
    assert.equal(grantRes.status, 200);

    // Permitted after Super Admin grants permission
    const allowedExp = await req(ctx.baseUrl, '/api/expenses', {
      method: 'POST',
      token: ownerToken,
      body: {
        expense_date: today,
        floor_id: gfId,
        category_id: cementCatId,
        item_name: 'Owner Permitted Entry',
        quantity: 1,
        unit_price: 750,
        paid_amount: 750,
      },
    });
    assert.equal(allowedExp.status, 201);

    // House Owner still blocked from deleting/updating expenses
    const deniedDel = await req(ctx.baseUrl, `/api/expenses/${allowedExp.data.expense.id}`, {
      method: 'DELETE',
      token: ownerToken,
    });
    assert.equal(deniedDel.status, 403);
  } finally {
    await ctx.close();
  }
});
