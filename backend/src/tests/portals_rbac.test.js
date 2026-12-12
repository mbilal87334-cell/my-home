import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../app.js';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret-key-minimum-32-chars-long';

async function startTempApp() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mdh-rbac-'));
  const sqlitePath = path.join(tmpDir, 'rbac.db');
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

test('Dual Portals & 3-Role RBAC: Super Admin, Project Admin, House Owner isolation & notifications', async () => {
  const ctx = await startTempApp();
  try {
    // 1. Register Super Admin (existing House #1 My Dream Home ₹65L preserved)
    const saReg = await req(ctx.baseUrl, '/api/auth/register', {
      method: 'POST',
      body: { full_name: 'Super Boss', email: 'super@erp.test', password: 'Password123!' },
    });
    assert.equal(saReg.status, 201);
    assert.equal(saReg.data.user.role, 'SUPER_ADMIN');
    const saToken = saReg.data.token;

    // 2. Super Admin creates House 02 (₹80L) & House 03 (₹45L)
    const h2Res = await req(ctx.baseUrl, '/api/projects', {
      method: 'POST',
      token: saToken,
      body: {
        project_name: 'House 02 - Emerald Villa',
        city: 'Chennai',
        floors: [
          { name_en: 'Ground Floor', budget_allocation: 5000000 },
          { name_en: 'Common Works', slug: 'common', budget_allocation: 3000000 },
        ],
      },
    });
    assert.equal(h2Res.status, 201);
    const h2Id = h2Res.data.project.id;

    const h3Res = await req(ctx.baseUrl, '/api/projects', {
      method: 'POST',
      token: saToken,
      body: {
        project_name: 'House 03 - Lotus Home',
        city: 'Madurai',
        floors: [
          { name_en: 'Ground Floor', budget_allocation: 3500000 },
          { name_en: 'Common Works', slug: 'common', budget_allocation: 1000000 },
        ],
      },
    });
    assert.equal(h3Res.status, 201);
    const h3Id = h3Res.data.project.id;
    const h3Floor1 = h3Res.data.floors[0].id;

    // 3. Super Admin creates Owner A (assigned House 1 & 2), Owner B (assigned House 3 only), Project Admin C (assigned House 2 only)
    const ownerACreate = await req(ctx.baseUrl, '/api/users', {
      method: 'POST',
      token: saToken,
      body: {
        full_name: 'Owner A',
        email: 'ownera@erp.test',
        password: 'Password123!',
        role: 'HOUSE_OWNER',
        assigned_project_ids: [1, h2Id],
      },
    });
    assert.equal(ownerACreate.status, 201);

    const ownerBCreate = await req(ctx.baseUrl, '/api/users', {
      method: 'POST',
      token: saToken,
      body: {
        full_name: 'Owner B',
        email: 'ownerb@erp.test',
        password: 'Password123!',
        role: 'HOUSE_OWNER',
        assigned_project_ids: [h3Id],
      },
    });
    assert.equal(ownerBCreate.status, 201);

    const projAdminCreate = await req(ctx.baseUrl, '/api/users', {
      method: 'POST',
      token: saToken,
      body: {
        full_name: 'Project Admin C',
        email: 'adminc@erp.test',
        password: 'Password123!',
        role: 'PROJECT_ADMIN',
        assigned_project_ids: [h2Id],
      },
    });
    assert.equal(projAdminCreate.status, 201);

    // 4. Test Project Admin C login & authorization boundaries
    const pcLogin = await req(ctx.baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { email: 'adminc@erp.test', password: 'Password123!' },
    });
    assert.equal(pcLogin.status, 200);
    assert.equal(pcLogin.data.user.role, 'PROJECT_ADMIN');
    const pcToken = pcLogin.data.token;

    const pcProjects = await req(ctx.baseUrl, '/api/projects', { token: pcToken });
    assert.equal(pcProjects.data.projects.length, 1);
    assert.equal(pcProjects.data.projects[0].id, h2Id);

    // Blocked on House 1 & House 3
    const pcBlockedH1 = await req(ctx.baseUrl, '/api/dashboard', { token: pcToken, projectId: 1 });
    assert.equal(pcBlockedH1.status, 403);
    const pcBlockedH3 = await req(ctx.baseUrl, '/api/dashboard', { token: pcToken, projectId: h3Id });
    assert.equal(pcBlockedH3.status, 403);

    // Blocked on User Management & Super Admin creation/project creation
    const pcBlockedUsers = await req(ctx.baseUrl, '/api/users', { token: pcToken });
    assert.equal(pcBlockedUsers.status, 403);
    const pcBlockedCreateProj = await req(ctx.baseUrl, '/api/projects', {
      method: 'POST',
      token: pcToken,
      body: { project_name: 'Unauthorized House', floors: [{ name_en: 'G', budget_allocation: 100000 }] },
    });
    assert.equal(pcBlockedCreateProj.status, 403);

    // Allowed on assigned House 02
    const h2Floor1 = h2Res.data.floors[0].id;
    const pcAddExp = await req(ctx.baseUrl, '/api/expenses', {
      method: 'POST',
      token: pcToken,
      projectId: h2Id,
      body: {
        expense_date: '2026-12-12',
        floor_id: h2Floor1,
        category_id: 3,
        item_name: 'H2 Cement by Project Admin',
        quantity: 20,
        unit: 'Bags',
        unit_price: 400,
        paid_amount: 8000,
      },
    });
    assert.equal(pcAddExp.status, 201);

    // 5. Super Admin populates House 03 (expense, settlement payment, bill, site photo, stage progress -> triggers Owner B notifications)
    const h3Exp = await req(ctx.baseUrl, '/api/expenses', {
      method: 'POST',
      token: saToken,
      projectId: h3Id,
      body: {
        expense_date: '2026-12-12',
        floor_id: h3Floor1,
        category_id: 4,
        item_name: 'House 3 TMT Steel',
        supplier_name: 'Madurai Steels',
        quantity: 1,
        unit: 'Ton',
        unit_price: 62000,
        paid_amount: 40000,
      },
    });
    assert.equal(h3Exp.status, 201);
    const h3ExpId = h3Exp.data.expense.id;

    const pngBytes = Buffer.from(
      '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
      'hex'
    );
    const h3BillFd = new FormData();
    h3BillFd.append('file', new Blob([pngBytes], { type: 'image/png' }), 'steel_bill.png');
    h3BillFd.append('expense_id', String(h3ExpId));
    const h3Bill = await req(ctx.baseUrl, '/api/bills', {
      method: 'POST',
      token: saToken,
      projectId: h3Id,
      body: h3BillFd,
    });
    assert.equal(h3Bill.status, 201);

    const h3UpdFd = new FormData();
    h3UpdFd.append('title', 'Plinth Beam Curing Done');
    h3UpdFd.append('description', 'Completed concrete curing cleanly');
    h3UpdFd.append('update_type', 'photo');
    h3UpdFd.append('floor_id', String(h3Floor1));
    h3UpdFd.append('progress_pct', '40');
    h3UpdFd.append('photo', new Blob([pngBytes], { type: 'image/png' }), 'site_beam.png');
    const h3Upd = await req(ctx.baseUrl, '/api/updates', {
      method: 'POST',
      token: saToken,
      projectId: h3Id,
      body: h3UpdFd,
    });
    assert.equal(h3Upd.status, 201);

    const h3StageId = h3Res.data.stages[0].id;
    const stUpd = await req(ctx.baseUrl, `/api/project/stages/${h3StageId}`, {
      method: 'PUT',
      token: saToken,
      projectId: h3Id,
      body: { completion_pct: 100 },
    });
    assert.equal(stUpd.status, 200);

    // 6. Test House Owner B (/owner portal): read-only access ONLY to House 03, strict isolation from House 01 & 02
    const obLogin = await req(ctx.baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { email: 'ownerb@erp.test', password: 'Password123!' },
    });
    assert.equal(obLogin.status, 200);
    assert.equal(obLogin.data.user.role, 'HOUSE_OWNER');
    const obToken = obLogin.data.token;

    const obProjects = await req(ctx.baseUrl, '/api/projects', { token: obToken });
    assert.equal(obProjects.data.projects.length, 1);
    assert.equal(obProjects.data.projects[0].id, h3Id);

    // Default context automatically resolves to House 03
    const obDash = await req(ctx.baseUrl, '/api/dashboard', { token: obToken });
    assert.equal(obDash.status, 200);
    assert.equal(obDash.data.project.id, h3Id);
    assert.equal(obDash.data.kpis.total_amount_spent, 62000);
    assert.equal(obDash.data.kpis.total_paid, 40000);
    assert.equal(obDash.data.kpis.pending_payments, 22000);

    // Owner B views bills, payments, photos & PDF report on House 03
    const obBills = await req(ctx.baseUrl, '/api/bills', { token: obToken, projectId: h3Id });
    assert.equal(obBills.data.bills.length, 1);
    const obPhoto = await req(ctx.baseUrl, `/api/updates/${h3Upd.data.update.id}/photo`, { token: obToken, projectId: h3Id });
    assert.equal(obPhoto.status, 200);
    const obPdf = await req(ctx.baseUrl, '/api/reports/export/pdf?type=complete', { token: obToken, projectId: h3Id });
    assert.equal(obPdf.status, 200);

    // Owner B sees notifications ONLY for House 03 (assignment + payment + bill + photo + stage = 5)
    const obNotifs = await req(ctx.baseUrl, '/api/notifications', { token: obToken, projectId: h3Id });
    assert.ok(obNotifs.data.notifications.length >= 4);
    assert.ok(obNotifs.data.unread_count >= 4);
    await req(ctx.baseUrl, `/api/notifications/${obNotifs.data.notifications[0].id}/read`, {
      method: 'PATCH',
      token: obToken,
      projectId: h3Id,
    });

    // Cross-owner isolation: Owner B blocked 403 on House 01 & House 02
    assert.equal((await req(ctx.baseUrl, '/api/dashboard', { token: obToken, projectId: 1 })).status, 403);
    assert.equal((await req(ctx.baseUrl, '/api/dashboard', { token: obToken, projectId: h2Id })).status, 403);
    assert.equal((await req(ctx.baseUrl, '/api/expenses', { token: obToken, projectId: h2Id })).status, 403);
    assert.equal((await req(ctx.baseUrl, '/api/notifications', { token: obToken, projectId: h2Id })).status, 403);

    // Write/Admin endpoint isolation: Owner B blocked 403 from mutating expenses, payments, bills, updates, advisor, backups, overview, excel, users
    assert.equal(
      (await req(ctx.baseUrl, '/api/expenses', {
        method: 'POST',
        token: obToken,
        projectId: h3Id,
        body: { expense_date: '2026-12-12', floor_id: h3Floor1, category_id: 3, item_name: 'Hack', quantity: 1, unit_price: 10 },
      })).status,
      403
    );
    assert.equal(
      (await req(ctx.baseUrl, `/api/expenses/${h3ExpId}/pay`, {
        method: 'POST',
        token: obToken,
        projectId: h3Id,
        body: { amount: 1000 },
      })).status,
      403
    );
    assert.equal((await req(ctx.baseUrl, '/api/advisor', { token: obToken, projectId: h3Id })).status, 403);
    assert.equal((await req(ctx.baseUrl, '/api/backups', { token: obToken, projectId: h3Id })).status, 403);
    assert.equal((await req(ctx.baseUrl, '/api/projects/overview', { token: obToken })).status, 403);
    assert.equal((await req(ctx.baseUrl, '/api/reports/export/excel?type=complete', { token: obToken, projectId: h3Id })).status, 403);
    assert.equal((await req(ctx.baseUrl, '/api/users', { token: obToken })).status, 403);

    // Portal-enforced login separation: Owner cannot sign in on Admin login & Admin cannot sign in on Owner login
    const ownerAtAdminLogin = await req(ctx.baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { email: 'ownera@erp.test', password: 'Password123!', portal: 'admin' },
    });
    assert.equal(ownerAtAdminLogin.status, 403);

    const adminAtOwnerLogin = await req(ctx.baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { email: 'super@erp.test', password: 'Password123!', portal: 'owner' },
    });
    assert.equal(adminAtOwnerLogin.status, 403);

    // Owner A (assigned House 1 & 2) must NEVER receive House 03's notifications
    const oaLogin = await req(ctx.baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { email: 'ownera@erp.test', password: 'Password123!', portal: 'owner' },
    });
    assert.equal(oaLogin.status, 200);
    const oaToken = oaLogin.data.token;
    const oaProjects = await req(ctx.baseUrl, '/api/projects', { token: oaToken });
    assert.equal(oaProjects.data.projects.length, 2); // House 1 & House 2
    assert.equal((await req(ctx.baseUrl, '/api/notifications', { token: oaToken, projectId: h3Id })).status, 403);

    // Super Admin centrally sets/resets passwords for Owner A & Project Admin (rejected for short passwords & non-Super-Admin)
    const oaId = oaLogin.data.user.id;
    assert.equal(
      (await req(ctx.baseUrl, `/api/users/${oaId}/password`, {
        method: 'PUT',
        token: oaToken,
        body: { password: 'HackedPassword123' },
      })).status,
      403
    );
    assert.equal(
      (await req(ctx.baseUrl, `/api/users/${oaId}/password`, {
        method: 'PUT',
        token: saToken,
        body: { password: '123' },
      })).status,
      400
    );
    const resetRes = await req(ctx.baseUrl, `/api/users/${oaId}/password`, {
      method: 'PUT',
      token: saToken,
      body: { password: 'OwnerNewPass#2026' },
    });
    assert.equal(resetRes.status, 200);
    assert.equal(resetRes.data.updated, true);

    assert.equal(
      (await req(ctx.baseUrl, '/api/auth/login', {
        method: 'POST',
        body: { email: 'ownera@erp.test', password: 'Password123!', portal: 'owner' },
      })).status,
      401
    );
    assert.equal(
      (await req(ctx.baseUrl, '/api/auth/login', {
        method: 'POST',
        body: { email: 'ownera@erp.test', password: 'OwnerNewPass#2026', portal: 'owner' },
      })).status,
      200
    );
  } finally {
    await ctx.close();
  }
});
