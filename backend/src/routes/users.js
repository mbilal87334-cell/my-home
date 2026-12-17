import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { notifyProjectOwners, writeAuditLog } from '../db/database.js';
import { normalizeRole, requireSuperAdmin } from '../middleware/auth.js';

export function createUsersRouter(db) {
  const router = Router();

  // Super Admin only: list all admins and house owners with assigned houses
  router.get('/', requireSuperAdmin, async (req, res) => {
    const roleFilter = req.query.role ? normalizeRole(req.query.role) : null;
    const users = await db.all(
      `SELECT id, full_name, email, phone, role, preferred_lang, is_active, permissions_json, last_login_at, created_at
       FROM users
       ORDER BY CASE role WHEN 'SUPER_ADMIN' THEN 0 WHEN 'PROJECT_ADMIN' THEN 1 ELSE 2 END, full_name ASC`
    );

    const assignments = await db.all(
      `SELECT pa.user_id, pa.project_id, pa.assignment_role, pa.can_add_expense, pa.can_upload_bill,
              p.project_name, p.project_code
       FROM project_assignments pa
       JOIN projects p ON p.id = pa.project_id AND p.is_deleted = FALSE`
    );
    const assignMap = new Map();
    for (const a of assignments) {
      if (!assignMap.has(a.user_id)) assignMap.set(a.user_id, []);
      assignMap.get(a.user_id).push({
        project_id: a.project_id,
        project_name: a.project_name,
        project_code: a.project_code,
        assignment_role: a.assignment_role,
        can_add_expense: Boolean(a.can_add_expense),
        can_upload_bill: Boolean(a.can_upload_bill),
      });
    }

    let list = users.map((u) => {
      let parsedPerms = {};
      try {
        parsedPerms = u.permissions_json ? JSON.parse(u.permissions_json) : {};
      } catch {
        parsedPerms = {};
      }
      return {
        ...u,
        role: normalizeRole(u.role),
        permissions: parsedPerms,
        assigned_projects: assignMap.get(u.id) || [],
      };
    });

    if (roleFilter) {
      list = list.filter((u) => u.role === roleFilter);
    }

    res.json({ users: list });
  });

  // Super Admin creates House Owner, Project Admin, or Super Admin
  router.post('/', requireSuperAdmin, async (req, res) => {
    try {
      const {
        full_name,
        email,
        phone = '',
        password,
        role = 'HOUSE_OWNER',
        preferred_lang = 'bi',
        assigned_project_ids = [],
      } = req.body;

      const cleanName = String(full_name || '').trim();
      const cleanEmail = String(email || '').trim().toLowerCase();
      const cleanRole = normalizeRole(role);

      if (!cleanName || !cleanEmail || !cleanEmail.includes('@')) {
        return res.status(400).json({ error: 'Valid full name and email are required.' });
      }
      if (!password || String(password).length < 8) {
        return res.status(400).json({ error: 'Password must be at least 8 characters.' });
      }
      if (!['SUPER_ADMIN', 'PROJECT_ADMIN', 'ENGINEER', 'ACCOUNTANT', 'HOUSE_OWNER'].includes(cleanRole)) {
        return res.status(400).json({ error: 'Invalid role selected.' });
      }

      const dup = await db.get('SELECT id FROM users WHERE LOWER(email) = $1', [cleanEmail]);
      if (dup) {
        return res.status(409).json({ error: `User with email "${cleanEmail}" already exists.` });
      }

      const hash = await bcrypt.hash(String(password), 10);
      const ins = await db.run(
        `INSERT INTO users (full_name, email, phone, password_hash, role, preferred_lang)
         VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
        [cleanName, cleanEmail, String(phone).trim(), hash, cleanRole, preferred_lang]
      );
      const userId = ins.lastInsertId;

      if (Array.isArray(assigned_project_ids) && assigned_project_ids.length > 0 && cleanRole !== 'SUPER_ADMIN') {
        const assignRole = cleanRole;
        for (const rawPid of assigned_project_ids) {
          const pid = Number(rawPid);
          const proj = await db.get('SELECT * FROM projects WHERE id = $1 AND is_deleted = FALSE', [pid]);
          if (!proj) continue;
          await db.run(
            `INSERT INTO project_assignments (project_id, user_id, assignment_role, assigned_by)
             VALUES ($1, $2, $3, $4)`,
            [pid, userId, assignRole, req.user.id]
          );
          if (assignRole === 'HOUSE_OWNER') {
            await db.run(
              `UPDATE projects SET owner_user_id = COALESCE(owner_user_id, $1) WHERE id = $2`,
              [userId, pid]
            );
            await notifyProjectOwners(db, {
              projectId: pid,
              eventType: 'assignment',
              title: 'Welcome to House Owner Portal',
              message: `Your account has been linked to "${proj.project_name}" (${proj.project_code}).`,
              entityType: 'project',
              entityId: pid,
              actorId: req.user.id,
            });
          }
        }
      }

      const created = await db.get(
        'SELECT id, full_name, email, phone, role, preferred_lang, is_active, created_at FROM users WHERE id = $1',
        [userId]
      );

      await writeAuditLog(db, {
        userId: req.user.id,
        entityType: 'user',
        entityId: userId,
        action: 'CREATE',
        summary: `Created ${cleanRole} account: ${created.full_name} (${created.email})`,
        newData: created,
      });

      res.status(201).json({ user: created });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  // Update user details, role, active state, or assigned projects
  router.put('/:id', requireSuperAdmin, async (req, res) => {
    try {
      const targetId = Number(req.params.id);
      const existing = await db.get('SELECT * FROM users WHERE id = $1', [targetId]);
      if (!existing) return res.status(404).json({ error: 'User not found.' });

      const cleanName = String(req.body.full_name ?? existing.full_name).trim();
      const cleanPhone = String(req.body.phone ?? existing.phone ?? '').trim();
      const cleanEmail =
        req.body.email !== undefined
          ? String(req.body.email).trim().toLowerCase()
          : existing.email;
      const nextRole = req.body.role ? normalizeRole(req.body.role) : normalizeRole(existing.role);
      const nextActive = req.body.is_active !== undefined ? Boolean(req.body.is_active) : Boolean(existing.is_active);

      if (!cleanName || !cleanEmail || !cleanEmail.includes('@')) {
        return res.status(400).json({ error: 'Valid full name and email are required.' });
      }
      if (cleanEmail !== existing.email.toLowerCase()) {
        const dupEmail = await db.get('SELECT id FROM users WHERE LOWER(email) = $1 AND id != $2', [
          cleanEmail,
          targetId,
        ]);
        if (dupEmail) {
          return res.status(409).json({ error: `Another account already uses "${cleanEmail}".` });
        }
      }
      if (targetId === Number(req.user.id) && !nextActive) {
        return res.status(400).json({ error: 'You cannot deactivate your own logged-in account.' });
      }
      if (req.body.password !== undefined && req.body.password !== '') {
        if (String(req.body.password).length < 8) {
          return res.status(400).json({ error: 'Password must be at least 8 characters long.' });
        }
      }

      await db.run(
        `UPDATE users SET full_name = $1, email = $2, phone = $3, role = $4, is_active = $5, updated_at = NOW() WHERE id = $6`,
        [cleanName, cleanEmail, cleanPhone, nextRole, nextActive, targetId]
      );

      if (req.body.password && String(req.body.password).length >= 8) {
        const hash = await bcrypt.hash(String(req.body.password), 10);
        await db.run('UPDATE users SET password_hash = $1, updated_at = NOW() WHERE id = $2', [hash, targetId]);
      }

      if (Array.isArray(req.body.assigned_project_ids) && nextRole !== 'SUPER_ADMIN') {
        const assignRole = nextRole;
        await db.run('DELETE FROM project_assignments WHERE user_id = $1', [targetId]);
        for (const rawPid of req.body.assigned_project_ids) {
          const pid = Number(rawPid);
          const proj = await db.get('SELECT id, project_name, project_code FROM projects WHERE id = $1 AND is_deleted = FALSE', [pid]);
          if (!proj) continue;
          await db.run(
            `INSERT INTO project_assignments (project_id, user_id, assignment_role, assigned_by)
             VALUES ($1, $2, $3, $4)`,
            [pid, targetId, assignRole, req.user.id]
          );
          if (assignRole === 'HOUSE_OWNER') {
            await db.run('UPDATE projects SET owner_user_id = $1 WHERE id = $2', [targetId, pid]);
          }
        }
      }

      const updated = await db.get(
        'SELECT id, full_name, email, phone, role, preferred_lang, is_active FROM users WHERE id = $1',
        [targetId]
      );

      await writeAuditLog(db, {
        userId: req.user.id,
        entityType: 'user',
        entityId: targetId,
        action: 'UPDATE',
        summary: `Updated user #${targetId}: ${updated.full_name} (${updated.role})`,
      });

      res.json({ user: updated });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  // Super Admin sets/resets password for ANY user account (Super Admin, Project Admin, or House Owner)
  router.put('/:id/password', requireSuperAdmin, async (req, res) => {
    try {
      const targetId = Number(req.params.id);
      const existing = await db.get('SELECT id, full_name, email, role FROM users WHERE id = $1', [targetId]);
      if (!existing) return res.status(404).json({ error: 'User not found.' });

      const rawPassword = String(req.body.password ?? req.body.new_password ?? '');
      if (rawPassword.length < 8) {
        return res.status(400).json({ error: 'Password must be at least 8 characters long.' });
      }

      const hash = await bcrypt.hash(rawPassword, 10);
      await db.run('UPDATE users SET password_hash = $1, updated_at = NOW() WHERE id = $2', [hash, targetId]);

      await writeAuditLog(db, {
        userId: req.user.id,
        entityType: 'user',
        entityId: targetId,
        action: 'AUTH',
        summary: `Super Admin set/reset password for ${existing.full_name} (${existing.email})`,
      });

      res.json({ updated: true, id: targetId, email: existing.email, role: normalizeRole(existing.role) });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  // Super Admin updates granular permissions for an Owner / user account across assigned projects
  router.put('/:id/permissions', requireSuperAdmin, async (req, res) => {
    try {
      const targetId = Number(req.params.id);
      const existing = await db.get('SELECT * FROM users WHERE id = $1', [targetId]);
      if (!existing) return res.status(404).json({ error: 'User not found.' });

      const canAddExpense = Boolean(req.body.can_add_expense);
      const canUploadBill = Boolean(req.body.can_upload_bill);
      const nextPerms = {
        can_add_expense: canAddExpense,
        can_upload_bill: canUploadBill,
      };

      await db.run(
        'UPDATE users SET permissions_json = $1, updated_at = NOW() WHERE id = $2',
        [JSON.stringify(nextPerms), targetId]
      );

      if (req.body.project_id) {
        await db.run(
          `UPDATE project_assignments
           SET can_add_expense = $1, can_upload_bill = $2
           WHERE user_id = $3 AND project_id = $4`,
          [canAddExpense, canUploadBill, targetId, Number(req.body.project_id)]
        );
      } else {
        await db.run(
          `UPDATE project_assignments
           SET can_add_expense = $1, can_upload_bill = $2
           WHERE user_id = $3`,
          [canAddExpense, canUploadBill, targetId]
        );
      }

      await writeAuditLog(db, {
        userId: req.user.id,
        projectId: req.body.project_id ? Number(req.body.project_id) : null,
        entityType: 'user',
        entityId: targetId,
        action: 'UPDATE',
        summary: `Updated permissions for ${existing.full_name}: add_expense=${canAddExpense}, upload_bill=${canUploadBill}`,
        newData: nextPerms,
      });

      res.json({ updated: true, id: targetId, permissions: nextPerms });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  router.delete('/:id', requireSuperAdmin, async (req, res) => {
    const targetId = Number(req.params.id);
    if (targetId === Number(req.user.id)) {
      return res.status(400).json({ error: 'Cannot deactivate your own Super Admin account.' });
    }
    const existing = await db.get('SELECT * FROM users WHERE id = $1', [targetId]);
    if (!existing) return res.status(404).json({ error: 'User not found.' });

    await db.run('UPDATE users SET is_active = FALSE, updated_at = NOW() WHERE id = $1', [targetId]);
    await writeAuditLog(db, {
      userId: req.user.id,
      entityType: 'user',
      entityId: targetId,
      action: 'DELETE',
      summary: `Deactivated user account: ${existing.email}`,
    });
    res.json({ deactivated: true, id: targetId });
  });

  return router;
}
