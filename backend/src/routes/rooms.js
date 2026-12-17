import { Router } from 'express';
import { notifyProjectOwners, round2, writeAuditLog } from '../db/database.js';
import { requireEngineeringAccess } from '../middleware/auth.js';
import { getProjectFloorOrThrow } from '../middleware/projectContext.js';

const VALID_STATUSES = ['Not Started', 'In Progress', 'Completed', 'On Hold'];

export function createRoomsRouter(db) {
  const router = Router();

  router.get('/', async (req, res) => {
    try {
      const pid = req.projectId;
      const { floor_id, status } = req.query;
      let sql = `
        SELECT r.*, f.name_en AS floor_name_en, f.name_ta AS floor_name_ta
        FROM project_rooms r
        LEFT JOIN floors f ON f.id = r.floor_id
        WHERE r.project_id = $1 AND r.is_deleted = FALSE
      `;
      const params = [pid];
      let idx = 2;
      if (floor_id) {
        sql += ` AND r.floor_id = $${idx++}`;
        params.push(Number(floor_id));
      }
      if (status) {
        sql += ` AND r.status = $${idx++}`;
        params.push(status);
      }
      sql += ` ORDER BY COALESCE(f.sort_order, 99) ASC, r.id ASC`;
      const rooms = await db.all(sql, params);

      const summary = {
        total: rooms.length,
        completed: rooms.filter((r) => r.status === 'Completed').length,
        in_progress: rooms.filter((r) => r.status === 'In Progress').length,
        not_started: rooms.filter((r) => r.status === 'Not Started').length,
        avg_completion: rooms.length
          ? round2(rooms.reduce((s, r) => s + Number(r.completion_pct || 0), 0) / rooms.length)
          : 0,
      };
      res.json({ rooms, summary });
    } catch (err) {
      res.status(err.status || 500).json({ error: err.message || 'Failed to load rooms.' });
    }
  });

  router.post('/', requireEngineeringAccess, async (req, res) => {
    try {
      const pid = req.projectId;
      const {
        name,
        floor_id = null,
        room_type = 'Bedroom',
        work_stage = 'Structure',
        completion_pct = 0,
        status = 'Not Started',
        notes = '',
      } = req.body;

      const cleanName = String(name || '').trim();
      if (!cleanName) return res.status(400).json({ error: 'Room name is required.' });
      if (!VALID_STATUSES.includes(status)) {
        return res.status(400).json({ error: 'Invalid room status.' });
      }

      let floorId = null;
      if (floor_id !== undefined && floor_id !== null && String(floor_id).trim() !== '') {
        const fl = await getProjectFloorOrThrow(db, pid, floor_id);
        floorId = fl.id;
      }

      const pct = status === 'Completed' ? 100 : Math.max(0, Math.min(100, Number(completion_pct || 0)));
      const ins = await db.run(
        `INSERT INTO project_rooms
           (project_id, floor_id, name, room_type, work_stage, completion_pct, status, notes, created_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id`,
        [
          pid,
          floorId,
          cleanName,
          String(room_type || 'Bedroom').trim(),
          String(work_stage || 'Structure').trim(),
          pct,
          status,
          String(notes || '').trim(),
          req.user?.id || null,
        ]
      );

      const room = await db.get(
        `SELECT r.*, f.name_en AS floor_name_en, f.name_ta AS floor_name_ta
         FROM project_rooms r LEFT JOIN floors f ON f.id = r.floor_id WHERE r.id = $1`,
        [ins.lastInsertId]
      );

      await writeAuditLog(db, {
        userId: req.user?.id,
        projectId: pid,
        entityType: 'room',
        entityId: room.id,
        action: 'CREATE',
        summary: `Added room progress tracker: ${room.name} (${room.completion_pct}%)`,
        newData: room,
      });

      res.status(201).json({ room });
    } catch (err) {
      res.status(err.status || 400).json({ error: err.message || 'Failed to add room.' });
    }
  });

  router.put('/:id', requireEngineeringAccess, async (req, res) => {
    try {
      const id = Number(req.params.id);
      const pid = req.projectId;
      const existing = await db.get(
        'SELECT * FROM project_rooms WHERE id = $1 AND project_id = $2 AND is_deleted = FALSE',
        [id, pid]
      );
      if (!existing) return res.status(404).json({ error: 'Room not found in this project.' });

      const nextStatus = req.body.status !== undefined ? String(req.body.status) : existing.status;
      if (!VALID_STATUSES.includes(nextStatus)) {
        return res.status(400).json({ error: 'Invalid room status.' });
      }

      let floorId = existing.floor_id;
      if (req.body.floor_id !== undefined) {
        if (req.body.floor_id === null || String(req.body.floor_id).trim() === '') {
          floorId = null;
        } else {
          const fl = await getProjectFloorOrThrow(db, pid, req.body.floor_id);
          floorId = fl.id;
        }
      }

      const nextPct =
        req.body.completion_pct !== undefined
          ? Math.max(0, Math.min(100, Number(req.body.completion_pct)))
          : nextStatus === 'Completed'
            ? 100
            : Number(existing.completion_pct);

      const finalStatus = nextPct >= 100 ? 'Completed' : nextStatus;

      await db.run(
        `UPDATE project_rooms
         SET floor_id = $1, name = $2, room_type = $3, work_stage = $4,
             completion_pct = $5, status = $6, notes = $7, updated_at = NOW()
         WHERE id = $8 AND project_id = $9`,
        [
          floorId,
          String(req.body.name ?? existing.name).trim(),
          String(req.body.room_type ?? existing.room_type).trim(),
          String(req.body.work_stage ?? existing.work_stage).trim(),
          finalStatus === 'Completed' ? 100 : nextPct,
          finalStatus,
          String(req.body.notes ?? existing.notes).trim(),
          id,
          pid,
        ]
      );

      const updated = await db.get(
        `SELECT r.*, f.name_en AS floor_name_en, f.name_ta AS floor_name_ta
         FROM project_rooms r LEFT JOIN floors f ON f.id = r.floor_id WHERE r.id = $1`,
        [id]
      );

      await writeAuditLog(db, {
        userId: req.user?.id,
        projectId: pid,
        entityType: 'room',
        entityId: id,
        action: 'UPDATE',
        summary: `Updated room ${updated.name} -> ${updated.work_stage} (${updated.completion_pct}%)`,
        oldData: existing,
        newData: updated,
      });

      await notifyProjectOwners(db, {
        projectId: pid,
        eventType: 'progress',
        title: `Room Progress: ${updated.name}`,
        message: `${updated.work_stage} — ${updated.completion_pct}% (${updated.status})`,
        entityType: 'room',
        entityId: id,
        actorId: req.user?.id,
      });

      res.json({ room: updated });
    } catch (err) {
      res.status(err.status || 400).json({ error: err.message || 'Failed to update room.' });
    }
  });

  router.delete('/:id', requireEngineeringAccess, async (req, res) => {
    try {
      const id = Number(req.params.id);
      const pid = req.projectId;
      const existing = await db.get(
        'SELECT * FROM project_rooms WHERE id = $1 AND project_id = $2 AND is_deleted = FALSE',
        [id, pid]
      );
      if (!existing) return res.status(404).json({ error: 'Room not found in this project.' });

      await db.run(
        'UPDATE project_rooms SET is_deleted = TRUE, updated_at = NOW() WHERE id = $1 AND project_id = $2',
        [id, pid]
      );

      await writeAuditLog(db, {
        userId: req.user?.id,
        projectId: pid,
        entityType: 'room',
        entityId: id,
        action: 'DELETE',
        summary: `Removed room: ${existing.name}`,
        oldData: existing,
      });

      res.json({ deleted: true, id });
    } catch (err) {
      res.status(err.status || 500).json({ error: err.message || 'Failed to delete room.' });
    }
  });

  return router;
}
