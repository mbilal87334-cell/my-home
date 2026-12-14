import { Router } from 'express';
import multer from 'multer';
import { notifyProjectOwners, writeAuditLog } from '../db/database.js';
import { requireEngineeringAccess } from '../middleware/auth.js';
import { getProjectFloorOrThrow } from '../middleware/projectContext.js';
import { createStorageService, validateFileMagicBytes } from '../services/storageService.js';

export function createDailyReportsRouter(db, billsDir) {
  const router = Router();
  const storage = createStorageService({ billsDir });

  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 12 * 1024 * 1024 },
    fileFilter: (_req, file, cb) => {
      const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
      if (allowed.includes(file.mimetype)) cb(null, true);
      else cb(new Error('Only JPG, PNG, WEBP, or GIF site photos are supported.'));
    },
  });

  router.get('/', async (req, res) => {
    const pid = req.projectId;
    const { floor_id, from_date, to_date } = req.query;
    let sql = `
      SELECT r.*, f.name_en AS floor_name_en, f.name_ta AS floor_name_ta,
             u.full_name AS author_name
      FROM daily_site_reports r
      LEFT JOIN floors f ON f.id = r.floor_id
      LEFT JOIN users u ON u.id = r.created_by
      WHERE r.project_id = $1 AND r.is_deleted = FALSE
    `;
    const params = [pid];
    let pIdx = 2;
    if (floor_id) {
      sql += ` AND r.floor_id = $${pIdx++}`;
      params.push(Number(floor_id));
    }
    if (from_date) {
      sql += ` AND r.report_date >= $${pIdx++}`;
      params.push(String(from_date));
    }
    if (to_date) {
      sql += ` AND r.report_date <= $${pIdx++}`;
      params.push(String(to_date));
    }
    sql += ` ORDER BY r.report_date DESC, r.id DESC LIMIT 120`;
    const reports = await db.all(sql, params);
    res.json({ reports });
  });

  router.post('/', requireEngineeringAccess, upload.single('photo'), async (req, res) => {
    try {
      const pid = req.projectId;
      const {
        report_date = new Date().toISOString().slice(0, 10),
        floor_id = null,
        weather = 'Sunny',
        temperature = '',
        supervisor_name = '',
        workers_present_count = 0,
        work_summary,
        materials_used_summary = '',
        issues_blockers = '',
        safety_status = 'Safe',
      } = req.body;

      const cleanSummary = String(work_summary || '').trim();
      if (!cleanSummary) {
        return res.status(400).json({ error: 'Daily work summary is required.' });
      }
      if (!['Safe', 'Caution', 'Incident'].includes(safety_status)) {
        return res.status(400).json({ error: 'Invalid safety status.' });
      }

      let floorId = null;
      if (floor_id !== undefined && floor_id !== null && String(floor_id).trim() !== '') {
        const fl = await getProjectFloorOrThrow(db, pid, floor_id);
        floorId = fl.id;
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
          prefix: `daily_reports/project_${pid}`,
        });
        mimeType = req.file.mimetype;
        origName = req.file.originalname;
      }

      const workersCount = Math.max(0, Math.round(Number(workers_present_count || 0)));
      const ins = await db.run(
        `INSERT INTO daily_site_reports (
           project_id, floor_id, report_date, weather, temperature, supervisor_name,
           workers_present_count, work_summary, materials_used_summary, issues_blockers,
           safety_status, photo_key, photo_provider, photo_url, photo_mime, original_filename, created_by
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17) RETURNING id`,
        [
          pid,
          floorId,
          String(report_date).slice(0, 10),
          String(weather || 'Sunny').trim(),
          String(temperature || '').trim(),
          String(supervisor_name || req.user?.full_name || '').trim(),
          workersCount,
          cleanSummary,
          String(materials_used_summary || '').trim(),
          String(issues_blockers || '').trim(),
          safety_status,
          stored.storage_key,
          stored.storage_provider,
          stored.file_url,
          mimeType,
          origName,
          req.user?.id || null,
        ]
      );

      const created = await db.get(
        `SELECT r.*, f.name_en AS floor_name_en, f.name_ta AS floor_name_ta
         FROM daily_site_reports r
         LEFT JOIN floors f ON f.id = r.floor_id
         WHERE r.id = $1`,
        [ins.lastInsertId]
      );

      await writeAuditLog(db, {
        userId: req.user?.id,
        projectId: pid,
        entityType: 'daily_report',
        entityId: created.id,
        action: 'CREATE',
        summary: `Logged Daily Site Report (${created.report_date}): ${cleanSummary.slice(0, 80)}`,
        newData: created,
      });

      await notifyProjectOwners(db, {
        projectId: pid,
        eventType: 'daily_report',
        title: `Daily Site Report (${created.report_date})`,
        message: `${cleanSummary.slice(0, 140)} (${workersCount} workers on site, Safety: ${safety_status})`,
        entityType: 'daily_report',
        entityId: created.id,
        actorId: req.user?.id || null,
      });

      res.status(201).json({ report: created });
    } catch (err) {
      res.status(err.status || 400).json({ error: err.message });
    }
  });

  router.get('/:id/photo', async (req, res) => {
    try {
      const id = Number(req.params.id);
      const rep = await db.get(
        'SELECT * FROM daily_site_reports WHERE id = $1 AND project_id = $2 AND is_deleted = FALSE',
        [id, req.projectId]
      );
      if (!rep || !rep.photo_key) {
        return res.status(404).json({ error: 'Site report photo not found.' });
      }
      const buf = await storage.getFileStreamOrBuffer({
        storage_provider: rep.photo_provider || 'local',
        storage_key: rep.photo_key,
        file_url: rep.photo_url,
      });
      if (!buf) return res.status(404).json({ error: 'Photo missing in storage.' });
      res.setHeader('Content-Type', rep.photo_mime || 'image/jpeg');
      res.setHeader('Cache-Control', 'private, max-age=300');
      res.send(buf);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  router.delete('/:id', requireEngineeringAccess, async (req, res) => {
    const id = Number(req.params.id);
    const existing = await db.get(
      'SELECT * FROM daily_site_reports WHERE id = $1 AND project_id = $2 AND is_deleted = FALSE',
      [id, req.projectId]
    );
    if (!existing) return res.status(404).json({ error: 'Daily site report not found.' });

    await db.run(
      'UPDATE daily_site_reports SET is_deleted = TRUE WHERE id = $1 AND project_id = $2',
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
      entityType: 'daily_report',
      entityId: id,
      action: 'DELETE',
      summary: `Removed daily report #${id} (${existing.report_date})`,
    });
    res.json({ deleted: true, id });
  });

  return router;
}
