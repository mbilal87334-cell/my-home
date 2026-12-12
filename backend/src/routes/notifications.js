import { Router } from 'express';
import { normalizeRole } from '../middleware/auth.js';

export function createNotificationsRouter(db) {
  const router = Router();

  router.get('/', async (req, res) => {
    const pid = req.projectId;
    const role = normalizeRole(req.user.role);
    const uid = Number(req.user.id);

    // Strictly scoped to active project_id; HOUSE_OWNER sees only their notifications or project-wide ones for that project
    const rows =
      role === 'HOUSE_OWNER'
        ? await db.all(
            `SELECT n.*, p.project_name, p.project_code
             FROM notifications n
             JOIN projects p ON p.id = n.project_id
             WHERE n.project_id = $1 AND (n.user_id = $2 OR n.user_id IS NULL)
             ORDER BY n.created_at DESC, n.id DESC
             LIMIT 60`,
            [pid, uid]
          )
        : await db.all(
            `SELECT n.*, p.project_name, p.project_code
             FROM notifications n
             JOIN projects p ON p.id = n.project_id
             WHERE n.project_id = $1
             ORDER BY n.created_at DESC, n.id DESC
             LIMIT 60`,
            [pid]
          );

    const unreadCount = rows.filter((r) => !Boolean(r.is_read)).length;
    res.json({ notifications: rows, unread_count: unreadCount });
  });

  router.patch('/:id/read', async (req, res) => {
    const id = Number(req.params.id);
    const pid = req.projectId;
    const role = normalizeRole(req.user.role);
    const uid = Number(req.user.id);

    const notif = await db.get('SELECT * FROM notifications WHERE id = $1 AND project_id = $2', [id, pid]);
    if (!notif) return res.status(404).json({ error: 'Notification not found in this project.' });

    if (role === 'HOUSE_OWNER' && notif.user_id !== null && Number(notif.user_id) !== uid) {
      return res.status(403).json({ error: 'Access denied.' });
    }

    await db.run('UPDATE notifications SET is_read = TRUE, read_at = NOW() WHERE id = $1 AND project_id = $2', [id, pid]);
    res.json({ id, is_read: true });
  });

  router.post('/read-all', async (req, res) => {
    const pid = req.projectId;
    const role = normalizeRole(req.user.role);
    const uid = Number(req.user.id);

    if (role === 'HOUSE_OWNER') {
      await db.run(
        `UPDATE notifications SET is_read = TRUE, read_at = NOW()
         WHERE project_id = $1 AND (user_id = $2 OR user_id IS NULL) AND is_read = FALSE`,
        [pid, uid]
      );
    } else {
      await db.run(
        `UPDATE notifications SET is_read = TRUE, read_at = NOW()
         WHERE project_id = $1 AND is_read = FALSE`,
        [pid]
      );
    }
    res.json({ marked_all_read: true });
  });

  return router;
}
