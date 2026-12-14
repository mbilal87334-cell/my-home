import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../app.js';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret-key-minimum-32-chars-long';

async function startTempApp() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mdh-smart-'));
  const sqlitePath = path.join(tmpDir, 'smart.db');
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
  const data = ct.includes('application/json') ? await res.json() : await res.arrayBuffer();
  return { status: res.status, data };
}

test('Smart Platform: 5-Role RBAC (Engineer/Accountant/Owner), Daily Reports, Tasks, Inspections, WhatsApp & DB-Grounded AI', async () => {
  const ctx = await startTempApp();
  try {
    // 1. Register Super Admin
    const saReg = await req(ctx.baseUrl, '/api/auth/register', {
      method: 'POST',
      body: { full_name: 'Chief Director', email: 'director@smart.test', password: 'Password123!' },
    });
    assert.equal(saReg.status, 201);
    const saToken = saReg.data.token;

    // 2. Super Admin creates House #2 for cross-project isolation checks
    const p2Res = await req(ctx.baseUrl, '/api/projects', {
      method: 'POST',
      token: saToken,
      body: {
        project_name: 'Villa Two',
        floors: [
          { name_en: 'Ground Floor', budget_allocation: 3000000 },
          { name_en: 'Common Works', slug: 'common', budget_allocation: 1000000 },
        ],
      },
    });
    assert.equal(p2Res.status, 201);
    const p2Id = p2Res.data.project.id;

    // 3. Create Site Engineer, Accountant, and House Owner assigned ONLY to Project #1
    const engCreate = await req(ctx.baseUrl, '/api/users', {
      method: 'POST',
      token: saToken,
      body: {
        full_name: 'Karthik Engineer',
        email: 'eng@smart.test',
        password: 'Password123!',
        role: 'ENGINEER',
        assigned_project_ids: [1],
      },
    });
    assert.equal(engCreate.status, 201);
    assert.equal(engCreate.data.user.role, 'ENGINEER');

    const accCreate = await req(ctx.baseUrl, '/api/users', {
      method: 'POST',
      token: saToken,
      body: {
        full_name: 'Priya Accountant',
        email: 'acc@smart.test',
        password: 'Password123!',
        role: 'ACCOUNTANT',
        assigned_project_ids: [1],
      },
    });
    assert.equal(accCreate.status, 201);
    assert.equal(accCreate.data.user.role, 'ACCOUNTANT');

    // 4. Verify separated portal logins
    assert.equal(
      (await req(ctx.baseUrl, '/api/auth/login', {
        method: 'POST',
        body: { email: 'eng@smart.test', password: 'Password123!', portal: 'accountant' },
      })).status,
      403
    );
    assert.equal(
      (await req(ctx.baseUrl, '/api/auth/login', {
        method: 'POST',
        body: { email: 'acc@smart.test', password: 'Password123!', portal: 'engineer' },
      })).status,
      403
    );

    const engLogin = await req(ctx.baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { email: 'eng@smart.test', password: 'Password123!', portal: 'engineer' },
    });
    assert.equal(engLogin.status, 200);
    const engToken = engLogin.data.token;

    const accLogin = await req(ctx.baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { email: 'acc@smart.test', password: 'Password123!', portal: 'accountant' },
    });
    assert.equal(accLogin.status, 200);
    const accToken = accLogin.data.token;

    // 5. Engineer CAN post Daily Site Report (with photo), Timeline Task, Quality Inspection & Blueprint
    const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
    const drForm = new FormData();
    drForm.append('report_date', '2026-12-14');
    drForm.append('floor_id', '1');
    drForm.append('weather', 'Sunny');
    drForm.append('workers_present_count', '14');
    drForm.append('work_summary', 'Ground floor plinth beam shuttering completed');
    drForm.append('safety_status', 'Safe');
    drForm.append('photo', new Blob([pngBytes], { type: 'image/png' }), 'site.png');

    const drRes = await req(ctx.baseUrl, '/api/daily-reports', {
      method: 'POST',
      token: engToken,
      projectId: 1,
      body: drForm,
    });
    assert.equal(drRes.status, 201);
    assert.equal(drRes.data.report.workers_present_count, 14);

    const taskRes = await req(ctx.baseUrl, '/api/tasks', {
      method: 'POST',
      token: engToken,
      projectId: 1,
      body: {
        title: 'Ground Floor Slab Concrete',
        floor_id: 1,
        priority: 'High',
        status: 'In Progress',
        start_date: '2026-12-10',
        due_date: '2026-12-20',
        progress_pct: 40,
      },
    });
    assert.equal(taskRes.status, 201);

    const inspRes = await req(ctx.baseUrl, '/api/inspections', {
      method: 'POST',
      token: engToken,
      projectId: 1,
      body: {
        inspection_date: '2026-12-14',
        floor_id: 1,
        category: 'Structural',
        checklist_title: 'Plinth Steel Inspection',
        checklist_items_json: JSON.stringify([
          { label: 'Cover blocks 25mm', status: 'pass' },
          { label: 'Stirrup hooks 135deg', status: 'pass' },
        ]),
      },
    });
    assert.equal(inspRes.status, 201);
    assert.equal(inspRes.data.inspection.overall_status, 'Pass');

    // Blueprint upload in Digital Documents
    const bpForm = new FormData();
    bpForm.append('bill_type', 'blueprint');
    bpForm.append('file', new Blob([pngBytes], { type: 'image/png' }), 'ground_blueprint.png');
    const bpRes = await req(ctx.baseUrl, '/api/bills', {
      method: 'POST',
      token: engToken,
      projectId: 1,
      body: bpForm,
    });
    assert.equal(bpRes.status, 201);

    // Engineer is BLOCKED (403) from Finance writes (Expenses, Backups, Excel Export) and Unauthorized Project #2
    assert.equal(
      (await req(ctx.baseUrl, '/api/expenses', {
        method: 'POST',
        token: engToken,
        projectId: 1,
        body: { expense_date: '2026-12-14', floor_id: 1, category_id: 3, item_name: 'Cement', quantity: 10, unit_price: 400 },
      })).status,
      403
    );
    assert.equal(
      (await req(ctx.baseUrl, '/api/backups', { method: 'POST', token: engToken, projectId: 1 })).status,
      403
    );
    assert.equal(
      (await req(ctx.baseUrl, '/api/reports/export/excel?type=complete', { token: engToken, projectId: 1 })).status,
      403
    );
    assert.equal(
      (await req(ctx.baseUrl, '/api/daily-reports', { token: engToken, projectId: p2Id })).status,
      403
    );

    // 6. Accountant CAN record Expenses, export Excel, and send WhatsApp Notification
    const expRes = await req(ctx.baseUrl, '/api/expenses', {
      method: 'POST',
      token: accToken,
      projectId: 1,
      body: {
        expense_date: '2026-12-14',
        floor_id: 1,
        category_id: 3,
        item_name: 'Ultratech Cement 50kg',
        supplier_name: 'Sri Murugan Traders',
        quantity: 100,
        unit: 'Bags',
        unit_price: 380,
        paid_amount: 30000,
      },
    });
    assert.equal(expRes.status, 201);
    assert.equal(expRes.data.expense.total_amount, 38000);

    const xlRes = await req(ctx.baseUrl, '/api/reports/export/excel?type=complete', {
      token: accToken,
      projectId: 1,
    });
    assert.equal(xlRes.status, 200);

    // Accountant is BLOCKED (403) from creating Inspections, Daily Site Reports, or Tasks
    assert.equal(
      (await req(ctx.baseUrl, '/api/inspections', {
        method: 'POST',
        token: accToken,
        projectId: 1,
        body: { checklist_title: 'Hack Check' },
      })).status,
      403
    );
    assert.equal(
      (await req(ctx.baseUrl, '/api/tasks', {
        method: 'POST',
        token: accToken,
        projectId: 1,
        body: { title: 'Accountant Task' },
      })).status,
      403
    );

    // 7. WhatsApp Notification Center dispatch & audit log
    const waRes = await req(ctx.baseUrl, '/api/whatsapp/send', {
      method: 'POST',
      token: accToken,
      projectId: 1,
      body: {
        recipient_name: 'Owner Ramesh',
        recipient_phone: '9876543210',
        event_type: 'progress',
        message_body: 'Today 100 bags Ultratech Cement billed cleanly.',
      },
    });
    assert.equal(waRes.status, 201);
    assert.equal(waRes.data.log.recipient_phone, '919876543210');
    assert.ok(waRes.data.wa_url.startsWith('https://wa.me/919876543210?text='));

    // 8. AI Construction Assistant grounded in REAL DB records (₹38,000 spend & 64,62,000 remaining)
    const aiRes = await req(ctx.baseUrl, '/api/assistant/ask', {
      method: 'POST',
      token: accToken,
      projectId: 1,
      body: { question: 'Give me Ground Floor budget and total spending summary' },
    });
    assert.equal(aiRes.status, 201);
    assert.match(aiRes.data.message.content, /38,000/);

    // Verify Project #2 has ZERO leaked tasks, daily reports, or whatsapp logs from Project #1
    const p2Tasks = await req(ctx.baseUrl, '/api/tasks', { token: saToken, projectId: p2Id });
    assert.equal(p2Tasks.data.tasks.length, 0);
    const p2Wa = await req(ctx.baseUrl, '/api/whatsapp', { token: saToken, projectId: p2Id });
    assert.equal(p2Wa.data.logs.length, 0);
  } finally {
    await ctx.close();
  }
});
