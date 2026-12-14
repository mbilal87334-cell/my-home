import { Router } from 'express';
import multer from 'multer';
import { notifyProjectOwners, writeAuditLog } from '../db/database.js';
import { requireEngineeringAccess } from '../middleware/auth.js';
import { getProjectFloorOrThrow } from '../middleware/projectContext.js';
import { createStorageService, validateFileMagicBytes } from '../services/storageService.js';

export function createUpdatesRouter(db, billsDir) {
  const router = Router();
  const storage = createStorageService({ billsDir });

  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 12 * 1024 * 1024 },
    fileFilter: (_req, file, cb) => {
      const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
      if (allowed.includes(file.mimetype)) cb(null, true);
      else cb(new Error('Only JPG, PNG, WEBP, or GIF construction photos are supported.'));
    },
  });

  router.get('/', async (req, res) => {
    const pid = req.projectId;
    const onlyPhotos = req.query.only_photos === 'true';
    const sql = `
      SELECT u.*, f.name_en AS floor_name_en, f.name_ta AS floor_name_ta,
             usr.full_name AS author_name
      FROM project_updates u
      LEFT JOIN floors f ON f.id = u.floor_id
      LEFT JOIN users usr ON usr.id = u.created_by
      WHERE u.project_id = $1 AND u.is_deleted = FALSE${onlyPhotos ? " AND u.photo_key != ''" : ''}
      ORDER BY u.created_at DESC, u.id DESC
      LIMIT 100
    `;
    const updates = await db.all(sql, [pid]);
    res.json({ updates });
  });

  router.post('/', requireEngineeringAccess, upload.single('photo'), async (req, res) => {
    try {
      const pid = req.projectId;
      const {
        title,
        description = '',
        update_type = 'progress',
        floor_id = null,
        progress_pct = null,
      } = req.body;

      const cleanTitle = String(title || '').trim();
      if (!cleanTitle) {
        return res.status(400).json({ error: 'Update title is required.' });
      }
      if (!['progress', 'milestone', 'photo', 'inspection', 'delivery', 'general'].includes(update_type)) {
        return res.status(400).json({ error: 'Invalid update type.' });
      }

      let floorId = null;
      if (floor_id !== undefined && floor_id !== null && String(floor_id).trim() !== '') {
        const floor = await getProjectFloorOrThrow(db, pid, floor_id);
        floorId = floor.id;
      }

      let stored = { storage_key: '', storage_provider: '', file_url: '' };
      let mimeType = '';
      let origName = '';
      if (req.file) {
        if (!validateFileMagicBytes(req.file.buffer, req.file.mimetype)) {
          return res.status(400).json({ error: 'Security check failed: Invalid image signature.' });
        }
        stored = await storage.uploadFile({
          buffer: req.file.buffer,
          originalFilename: req.file.originalname,
          mimeType: req.file.mimetype,
          prefix: `updates/project_${pid}`,
        });
        mimeType = req.file.mimetype;
        origName = req.file.originalname;
      }

      const pct =
        progress_pct !== undefined && progress_pct !== null && progress_pct !== ''
          ? Math.max(0, Math.min(100, Number(progress_pct)))
          : null;

      const ins = await db.run(
        `INSERT INTO project_updates (
           project_id, floor_id, title, description, update_type, progress_pct,
           photo_key, photo_provider, photo_url, photo_mime, original_filename, created_by
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12) RETURNING id`,
        [
          pid,
          floorId,
          cleanTitle,
          String(description || '').trim(),
          update_type,
          pct,
          stored.storage_key,
          stored.storage_provider,
          stored.file_url,
          mimeType,
          origName,
          req.user?.id || null,
        ]
      );

      const created = await db.get(
        `SELECT u.*, f.name_en AS floor_name_en, f.name_ta AS floor_name_ta, usr.full_name AS author_name
         FROM project_updates u
         LEFT JOIN floors f ON f.id = u.floor_id
         LEFT JOIN users usr ON usr.id = u.created_by
         WHERE u.id = $1`,
        [ins.lastInsertId]
      );

      await writeAuditLog(db, {
        userId: req.user?.id,
        projectId: pid,
        entityType: 'project_update',
        entityId: created.id,
        action: 'CREATE',
        summary: `Posted site update: "${cleanTitle}"${stored.storage_key ? ' (with construction photo)' : ''}`,
      });

      await notifyProjectOwners(db, {
        projectId: pid,
        eventType: stored.storage_key ? 'photo' : 'update',
        title: stored.storage_key ? `New Site Photo: ${cleanTitle}` : `Project Update: ${cleanTitle}`,
        message: String(description || cleanTitle).trim(),
        entityType: 'project_update',
        entityId: created.id,
        actorId: req.user?.id || null,
      });

      res.status(201).json({ update: created });
    } catch (err) {
      res.status(err.status || 400).json({ error: err.message });
    }
  });

  router.get('/:id/photo', async (req, res) => {
    try {
      const id = Number(req.params.id);
      const upd = await db.get(
        'SELECT * FROM project_updates WHERE id = $1 AND project_id = $2 AND is_deleted = FALSE',
        [id, req.projectId]
      );
      if (!upd || !upd.photo_key) {
        return res.status(404).json({ error: 'Construction photo not found in this project.' });
      }
      const buf = await storage.getFileStreamOrBuffer({
        storage_provider: upd.photo_provider || 'local',
        storage_key: upd.photo_key,
        file_url: upd.photo_url,
      });
      if (!buf) return res.status(404).json({ error: 'Photo missing in storage.' });

      res.setHeader('Content-Type', upd.photo_mime || 'image/jpeg');
      res.setHeader('Cache-Control', 'private, max-age=300');
      res.send(buf);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  router.delete('/:id', requireEngineeringAccess, async (req, res) => {
    const id = Number(req.params.id);
    const existing = await db.get(
      'SELECT * FROM project_updates WHERE id = $1 AND project_id = $2 AND is_deleted = FALSE',
      [id, req.projectId]
    );
    if (!existing) return res.status(404).json({ error: 'Project update not found.' });

    await db.run(
      'UPDATE project_updates SET is_deleted = TRUE WHERE id = $1 AND project_id = $2',
      [id, req.projectId]
    );
    if (existing.photo_key) {
      await storage.deleteStoredFile({
        storage_provider: existing.photo_provider,
        storage_key: existing.photo_key,
      });
    }
    await writeAuditLog(db, {
      userId: req.user?.id,
      projectId: req.projectId,
      entityType: 'project_update',
      entityId: id,
      action: 'DELETE',
      summary: `Removed project update "${existing.title}"`,
    });
    res.json({ deleted: true, id });
  });

  return router;
}
