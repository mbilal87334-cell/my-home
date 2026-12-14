import { Router } from 'express';
import { notifyProjectOwners, writeAuditLog } from '../db/database.js';
import { requireEngineeringAccess } from '../middleware/auth.js';
import { getProjectFloorOrThrow } from '../middleware/projectContext.js';

export function createTasksRouter(db) {
  const router = Router();

  router.get('/', async (req, res) => {
    const pid = req.projectId;
    const { status, floor_id, priority } = req.query;
    let sql = `
      SELECT t.*, f.name_en AS floor_name_en, f.name_ta AS floor_name_ta,
             s.name_en AS stage_name_en
      FROM project_tasks t
      LEFT JOIN floors f ON f.id = t.floor_id
      LEFT JOIN construction_stages s ON s.id = t.stage_id
      WHERE t.project_id = $1 AND t.is_deleted = FALSE
    `;
    const params = [pid];
    let pIdx = 2;
    if (status) {
      sql += ` AND t.status = $${pIdx++}`;
      params.push(status);
    }
    if (floor_id) {
      sql += ` AND t.floor_id = $${pIdx++}`;
      params.push(Number(floor_id));
    }
    if (priority) {
      sql += ` AND t.priority = $${pIdx++}`;
      params.push(priority);
    }
    sql += ` ORDER BY CASE t.status WHEN 'Blocked' THEN 0 WHEN 'In Progress' THEN 1 WHEN 'Pending' THEN 2 ELSE 3 END, t.due_date ASC, t.id DESC`;

    const tasks = await db.all(sql, params);
    const today = new Date().toISOString().slice(0, 10);
    const enriched = tasks.map((t) => ({
      ...t,
      is_overdue: t.status !== 'Completed' && Boolean(t.due_date) && t.due_date < today,
    }));

    const summary = {
      total: enriched.length,
      completed: enriched.filter((t) => t.status === 'Completed').length,
      in_progress: enriched.filter((t) => t.status === 'In Progress').length,
      pending: enriched.filter((t) => t.status === 'Pending').length,
      blocked: enriched.filter((t) => t.status === 'Blocked').length,
      overdue: enriched.filter((t) => t.is_overdue).length,
    };

    res.json({ tasks: enriched, summary });
  });

  router.post('/', requireEngineeringAccess, async (req, res) => {
    try {
      const pid = req.projectId;
      const {
        title,
        description = '',
        floor_id = null,
        stage_id = null,
        assignee_name = '',
        assignee_role = 'Site Team',
        priority = 'Medium',
        status = 'Pending',
        start_date = new Date().toISOString().slice(0, 10),
        due_date = new Date().toISOString().slice(0, 10),
        progress_pct = 0,
      } = req.body;

      const cleanTitle = String(title || '').trim();
      if (!cleanTitle) return res.status(400).json({ error: 'Task title is required.' });
      if (!['Low', 'Medium', 'High', 'Critical'].includes(priority)) {
        return res.status(400).json({ error: 'Invalid priority.' });
      }
      if (!['Pending', 'In Progress', 'Blocked', 'Completed'].includes(status)) {
        return res.status(400).json({ error: 'Invalid task status.' });
      }

      let floorId = null;
      if (floor_id !== undefined && floor_id !== null && String(floor_id).trim() !== '') {
        const fl = await getProjectFloorOrThrow(db, pid, floor_id);
        floorId = fl.id;
      }

      let stageId = null;
      if (stage_id !== undefined && stage_id !== null && String(stage_id).trim() !== '') {
        const st = await db.get('SELECT id FROM construction_stages WHERE id = $1 AND project_id = $2', [
          Number(stage_id),
          pid,
        ]);
        if (!st) return res.status(400).json({ error: 'Invalid construction stage for this project.' });
        stageId = st.id;
      }

      const pct = status === 'Completed' ? 100 : Math.max(0, Math.min(100, Number(progress_pct || 0)));
      const completedAt = status === 'Completed' ? new Date().toISOString().slice(0, 10) : null;

      const ins = await db.run(
        `INSERT INTO project_tasks (
           project_id, floor_id, stage_id, title, description, assignee_name, assignee_role,
           priority, status, start_date, due_date, completed_at, progress_pct, created_by
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14) RETURNING id`,
        [
          pid,
          floorId,
          stageId,
          cleanTitle,
          String(description || '').trim(),
          String(assignee_name || '').trim(),
          String(assignee_role || 'Site Team').trim(),
          priority,
          status,
          String(start_date).slice(0, 10),
          String(due_date).slice(0, 10),
          completedAt,
          pct,
          req.user?.id || null,
        ]
      );

      const created = await db.get(
        `SELECT t.*, f.name_en AS floor_name_en, s.name_en AS stage_name_en
         FROM project_tasks t
         LEFT JOIN floors f ON f.id = t.floor_id
         LEFT JOIN construction_stages s ON s.id = t.stage_id
         WHERE t.id = $1`,
        [ins.lastInsertId]
      );

      await writeAuditLog(db, {
        userId: req.user?.id,
        projectId: pid,
        entityType: 'project_task',
        entityId: created.id,
        action: 'CREATE',
        summary: `Added schedule task "${created.title}" (Due: ${created.due_date})`,
        newData: created,
      });

      res.status(201).json({ task: created });
    } catch (err) {
      res.status(err.status || 400).json({ error: err.message });
    }
  });

  router.put('/:id', requireEngineeringAccess, async (req, res) => {
    try {
      const pid = req.projectId;
      const id = Number(req.params.id);
      const existing = await db.get(
        'SELECT * FROM project_tasks WHERE id = $1 AND project_id = $2 AND is_deleted = FALSE',
        [id, pid]
      );
      if (!existing) return res.status(404).json({ error: 'Task not found.' });

      const nextStatus = req.body.status || existing.status;
      if (!['Pending', 'In Progress', 'Blocked', 'Completed'].includes(nextStatus)) {
        return res.status(400).json({ error: 'Invalid status.' });
      }
      const nextPriority = req.body.priority || existing.priority;
      if (!['Low', 'Medium', 'High', 'Critical'].includes(nextPriority)) {
        return res.status(400).json({ error: 'Invalid priority.' });
      }

      let floorId = existing.floor_id;
      if (req.body.floor_id !== undefined) {
        if (req.body.floor_id === null || req.body.floor_id === '') floorId = null;
        else floorId = (await getProjectFloorOrThrow(db, pid, req.body.floor_id)).id;
      }

      const nextPct =
        nextStatus === 'Completed'
          ? 100
          : req.body.progress_pct !== undefined
          ? Math.max(0, Math.min(100, Number(req.body.progress_pct)))
          : existing.progress_pct;
      const completedAt =
        nextStatus === 'Completed' ? existing.completed_at || new Date().toISOString().slice(0, 10) : null;

      await db.run(
        `UPDATE project_tasks
         SET title = $1, description = $2, floor_id = $3, assignee_name = $4, assignee_role = $5,
             priority = $6, status = $7, start_date = $8, due_date = $9, completed_at = $10,
             progress_pct = $11, updated_at = NOW()
         WHERE id = $12 AND project_id = $13`,
        [
          String(req.body.title ?? existing.title).trim(),
          String(req.body.description ?? existing.description ?? '').trim(),
          floorId,
          String(req.body.assignee_name ?? existing.assignee_name ?? '').trim(),
          String(req.body.assignee_role ?? existing.assignee_role ?? 'Site Team').trim(),
          nextPriority,
          nextStatus,
          String(req.body.start_date ?? existing.start_date).slice(0, 10),
          String(req.body.due_date ?? existing.due_date).slice(0, 10),
          completedAt,
          nextPct,
          id,
          pid,
        ]
      );

      const updated = await db.get(
        `SELECT t.*, f.name_en AS floor_name_en, s.name_en AS stage_name_en
         FROM project_tasks t
         LEFT JOIN floors f ON f.id = t.floor_id
         LEFT JOIN construction_stages s ON s.id = t.stage_id
         WHERE t.id = $1`,
        [id]
      );

      if (existing.status !== 'Completed' && nextStatus === 'Completed') {
        await notifyProjectOwners(db, {
          projectId: pid,
          eventType: 'task',
          title: `Milestone Completed: ${updated.title}`,
          message: `Scheduled work "${updated.title}" has been completed.`,
          entityType: 'project_task',
          entityId: id,
          actorId: req.user?.id || null,
        });
      }

      await writeAuditLog(db, {
        userId: req.user?.id,
        projectId: pid,
        entityType: 'project_task',
        entityId: id,
        action: 'UPDATE',
        summary: `Updated task "${updated.title}" (${nextStatus}, ${nextPct}%)`,
      });

      res.json({ task: updated });
    } catch (err) {
      res.status(err.status || 400).json({ error: err.message });
    }
  });

  router.delete('/:id', requireEngineeringAccess, async (req, res) => {
    const id = Number(req.params.id);
    const existing = await db.get(
      'SELECT * FROM project_tasks WHERE id = $1 AND project_id = $2 AND is_deleted = FALSE',
      [id, req.projectId]
    );
    if (!existing) return res.status(404).json({ error: 'Task not found.' });
    await db.run('UPDATE project_tasks SET is_deleted = TRUE WHERE id = $1 AND project_id = $2', [
      id,
      req.projectId,
    ]);
    await writeAuditLog(db, {
      userId: req.user?.id,
      projectId: req.projectId,
      entityType: 'project_task',
      entityId: id,
      action: 'DELETE',
      summary: `Deleted task "${existing.title}"`,
    });
    res.json({ deleted: true, id });
  });

  return router;
}
