import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { writeAuditLog } from '../db/database.js';
import { normalizeRole, requireAuth, signAuthToken } from '../middleware/auth.js';

function setAuthCookie(res, token) {
  res.cookie('hct_token', token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}

export function createAuthRouter(db) {
  const router = Router();

  // Public bootstrap check so UI knows if first Admin setup is needed
  router.get('/status', async (_req, res) => {
    const row = await db.get('SELECT COUNT(*) AS cnt FROM users');
    res.json({ has_users: Number(row?.cnt || 0) > 0 });
  });

  // Register (First user automatically becomes admin; subsequent users require admin or ALLOW_PUBLIC_REGISTRATION=true)
  router.post('/register', async (req, res) => {
    try {
      const { full_name, email, phone = '', password, preferred_lang = 'bi' } = req.body;
      const cleanEmail = String(email || '').trim().toLowerCase();
      const cleanName = String(full_name || '').trim();

      if (!cleanName || !cleanEmail || !cleanEmail.includes('@')) {
        return res.status(400).json({ error: 'Valid full name and email address are required.' });
      }
      if (!password || String(password).length < 8) {
        return res.status(400).json({ error: 'Password must be at least 8 characters long.' });
      }

      const countRow = await db.get('SELECT COUNT(*) AS cnt FROM users');
      const existingUsers = Number(countRow?.cnt || 0);

      if (existingUsers > 0 && process.env.ALLOW_PUBLIC_REGISTRATION !== 'true') {
        return res.status(403).json({
          error: 'Admin account already exists. Please log in with your credentials.',
        });
      }

      const dup = await db.get('SELECT id FROM users WHERE LOWER(email) = $1', [cleanEmail]);
      if (dup) {
        return res.status(409).json({ error: 'An account with this email already exists.' });
      }

      const passwordHash = await bcrypt.hash(String(password), 10);
      const role = existingUsers === 0 ? 'SUPER_ADMIN' : 'HOUSE_OWNER';

      const ins = await db.run(
        `INSERT INTO users (full_name, email, phone, password_hash, role, preferred_lang)
         VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
        [cleanName, cleanEmail, String(phone).trim(), passwordHash, role, preferred_lang]
      );

      const user = await db.get(
        'SELECT id, full_name, email, phone, role, preferred_lang, created_at FROM users WHERE id = $1',
        [ins.lastInsertId]
      );

      if (existingUsers === 0) {
        await db.run('UPDATE projects SET owner_user_id = $1 WHERE owner_user_id IS NULL', [user.id]);
      }

      await writeAuditLog(db, {
        userId: user.id,
        entityType: 'user',
        entityId: user.id,
        action: 'AUTH',
        summary: `Registered ${role} user: ${user.email}`,
      });

      const token = signAuthToken(user);
      setAuthCookie(res, token);
      res.status(201).json({ token, user });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  router.post('/login', async (req, res) => {
    try {
      const cleanEmail = String(req.body.email || '').trim().toLowerCase();
      const password = String(req.body.password || '');
      const portal = req.body.portal ? String(req.body.portal).trim().toLowerCase() : '';

      if (!cleanEmail || !password) {
        return res.status(400).json({ error: 'Email and password are required.' });
      }

      const user = await db.get('SELECT * FROM users WHERE LOWER(email) = $1', [cleanEmail]);
      if (!user || !user.is_active) {
        return res.status(401).json({ error: 'Invalid email or password.' });
      }

      const valid = await bcrypt.compare(password, user.password_hash);
      if (!valid) {
        return res.status(401).json({ error: 'Invalid email or password.' });
      }

      const normalizedRole = normalizeRole(user.role);
      if (portal === 'admin' && !['SUPER_ADMIN', 'PROJECT_ADMIN'].includes(normalizedRole)) {
        const targetHint =
          normalizedRole === 'HOUSE_OWNER'
            ? '/owner/login'
            : normalizedRole === 'ENGINEER'
            ? '/engineer/login'
            : '/accountant/login';
        return res.status(403).json({
          error: `${normalizedRole.replace('_', ' ')} accounts must sign in using ${targetHint}.`,
        });
      }
      if (portal === 'owner' && normalizedRole !== 'HOUSE_OWNER') {
        return res.status(403).json({
          error: 'Only House Owner accounts can sign in at /owner/login.',
        });
      }
      if (portal === 'engineer' && normalizedRole !== 'ENGINEER') {
        return res.status(403).json({
          error: 'Only Site Engineer accounts can sign in at /engineer/login.',
        });
      }
      if (portal === 'accountant' && normalizedRole !== 'ACCOUNTANT') {
        return res.status(403).json({
          error: 'Only Accountant accounts can sign in at /accountant/login.',
        });
      }

      await db.run(`UPDATE users SET last_login_at = NOW() WHERE id = $1`, [user.id]);

      const safeUser = {
        id: user.id,
        full_name: user.full_name,
        email: user.email,
        phone: user.phone,
        role: normalizedRole,
        preferred_lang: user.preferred_lang,
      };

      await writeAuditLog(db, {
        userId: user.id,
        entityType: 'user',
        entityId: user.id,
        action: 'AUTH',
        summary: `User logged in: ${user.email}`,
      });

      const token = signAuthToken(safeUser);
      setAuthCookie(res, token);
      res.json({ token, user: safeUser });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  router.post('/logout', (_req, res) => {
    res.clearCookie('hct_token');
    res.json({ logged_out: true });
  });

  router.get('/me', requireAuth(db), async (req, res) => {
    try {
      const assignments = await db.all(
        `SELECT pa.project_id, pa.assignment_role, pa.can_add_expense, pa.can_upload_bill,
                p.project_name, p.project_code
         FROM project_assignments pa
         JOIN projects p ON p.id = pa.project_id AND p.is_deleted = FALSE
         WHERE pa.user_id = $1`,
        [req.user.id]
      );
      res.json({
        user: {
          ...req.user,
          project_assignments: assignments.map((a) => ({
            ...a,
            can_add_expense: Boolean(a.can_add_expense),
            can_upload_bill: Boolean(a.can_upload_bill),
          })),
        },
      });
    } catch {
      res.json({ user: req.user });
    }
  });

  router.put('/profile', requireAuth(db), async (req, res) => {
    const { full_name, phone, preferred_lang } = req.body;
    const cleanName = String(full_name || req.user.full_name).trim();
    const cleanPhone = String(phone ?? req.user.phone ?? '').trim();
    const lang = ['en', 'ta', 'bi'].includes(preferred_lang) ? preferred_lang : req.user.preferred_lang;

    await db.run(
      `UPDATE users SET full_name = $1, phone = $2, preferred_lang = $3, updated_at = NOW() WHERE id = $4`,
      [cleanName, cleanPhone, lang, req.user.id]
    );
    const updated = await db.get(
      'SELECT id, full_name, email, phone, role, preferred_lang FROM users WHERE id = $1',
      [req.user.id]
    );
    await writeAuditLog(db, {
      userId: req.user.id,
      entityType: 'user',
      entityId: req.user.id,
      action: 'UPDATE',
      summary: `Updated profile for ${updated.email}`,
    });
    res.json({ user: updated });
  });

  router.put('/password', requireAuth(db), async (req, res) => {
    const { current_password, new_password } = req.body;
    if (!new_password || String(new_password).length < 8) {
      return res.status(400).json({ error: 'New password must be at least 8 characters.' });
    }
    const userRow = await db.get('SELECT * FROM users WHERE id = $1', [req.user.id]);
    const valid = await bcrypt.compare(String(current_password || ''), userRow.password_hash);
    if (!valid) {
      return res.status(401).json({ error: 'Current password is incorrect.' });
    }
    const newHash = await bcrypt.hash(String(new_password), 10);
    await db.run('UPDATE users SET password_hash = $1, updated_at = NOW() WHERE id = $2', [
      newHash,
      req.user.id,
    ]);
    await writeAuditLog(db, {
      userId: req.user.id,
      entityType: 'user',
      entityId: req.user.id,
      action: 'AUTH',
      summary: `Password changed for ${req.user.email}`,
    });
    res.json({ updated: true });
  });

  return router;
}
