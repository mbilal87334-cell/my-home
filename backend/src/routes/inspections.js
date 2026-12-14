import { Router } from 'express';
import multer from 'multer';
import { notifyProjectOwners, writeAuditLog } from '../db/database.js';
import { requireEngineeringAccess } from '../middleware/auth.js';
import { getProjectFloorOrThrow } from '../middleware/projectContext.js';
import { createStorageService, validateFileMagicBytes } from '../services/storageService.js';

export const DEFAULT_CHECKLIST_TEMPLATES = [
  {
    id: 'slab_concrete',
    category: 'Structural',
    title: 'RCC Roof Slab & Concrete Pour Inspection',
    items: [
      'Rebar spacing, bar diameter & lap lengths match structural drawing',
      'Cover blocks placed properly under bottom mesh & beams',
      'Shuttering props braced, plumbed & joints taped against slurry leak',
      'Electrical conduits & fan hooks embedded and tested before pour',
      'Concrete slump & M20/M25 mix ratio verified with vibrator ready',
    ],
  },
  {
    id: 'masonry_plaster',
    category: 'Quality',
    title: 'Brickwork & Plastering Quality Checklist',
    items: [
      'Bricks pre-soaked cleanly before laying',
      'Plumb line, right angles & mortar joint thickness (10-12mm) verified',
      'Cement-sand mortar proportion (1:4 / 1:5) maintained',
      'Chicken mesh fixed at brick-RCC column junctions to prevent cracks',
      '7-day curing schedule active and logged',
    ],
  },
  {
    id: 'site_safety',
    category: 'Safety',
    title: 'Daily Construction Site Safety & PPE Audit',
    items: [
      'Workers wearing safety helmets, gloves & steel-toe boots at heights',
      'Scaffolding planks secured with toe-boards & guardrails',
      'Temporary electrical distribution board has ELCB/RCCB breaker',
      'Open slab edges, staircase & lift cutouts barricaded',
      'First-aid box & fire extinguisher accessible on site',
    ],
  },
  {
    id: 'electrical_plumbing',
    category: 'Electrical',
    title: 'Concealed Electrical & Plumbing Pressure Check',
    items: [
      'Concealed CPVC/UPVC pipes pressure-tested cleanly for zero leaks',
      'Wall chases sealed cleanly with chicken mesh before plaster',
      'Earthing pit resistance & separate phase/neutral colour coding verified',
      'Bathroom & balcony waterproofing coat flood-tested for 48 hours',
    ],
  },
];

function parseItems(raw) {
  if (Array.isArray(raw)) return raw;
  try {
    const parsed = JSON.parse(raw || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function createInspectionsRouter(db, billsDir) {
  const router = Router();
  const storage = createStorageService({ billsDir });

  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 12 * 1024 * 1024 },
    fileFilter: (_req, file, cb) => {
      const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
      if (allowed.includes(file.mimetype)) cb(null, true);
      else cb(new Error('Only JPG, PNG, WEBP, or GIF inspection photos are supported.'));
    },
  });

  router.get('/templates', (_req, res) => {
    res.json({ templates: DEFAULT_CHECKLIST_TEMPLATES });
  });

  router.get('/', async (req, res) => {
    const pid = req.projectId;
    const rows = await db.all(
      `SELECT q.*, f.name_en AS floor_name_en, f.name_ta AS floor_name_ta,
              u.full_name AS author_name
       FROM quality_inspections q
       LEFT JOIN floors f ON f.id = q.floor_id
       LEFT JOIN users u ON u.id = q.created_by
       WHERE q.project_id = $1 AND q.is_deleted = FALSE
       ORDER BY q.inspection_date DESC, q.id DESC LIMIT 100`,
      [pid]
    );
    const inspections = rows.map((r) => ({
      ...r,
      items: parseItems(r.checklist_items_json),
    }));
    const summary = {
      total: inspections.length,
      passed: inspections.filter((i) => i.overall_status === 'Pass').length,
      needs_action: inspections.filter((i) => i.overall_status === 'Needs Action').length,
      failed: inspections.filter((i) => i.overall_status === 'Failed').length,
    };
    res.json({ inspections, summary });
  });

  router.post('/', requireEngineeringAccess, upload.single('photo'), async (req, res) => {
    try {
      const pid = req.projectId;
      const {
        inspection_date = new Date().toISOString().slice(0, 10),
        floor_id = null,
        category = 'Quality',
        checklist_title,
        checklist_items_json = '[]',
        inspector_name = '',
        notes = '',
      } = req.body;

      const cleanTitle = String(checklist_title || '').trim();
      if (!cleanTitle) return res.status(400).json({ error: 'Inspection title is required.' });
      if (!['Quality', 'Safety', 'Structural', 'Electrical', 'Plumbing', 'Finishing'].includes(category)) {
        return res.status(400).json({ error: 'Invalid inspection category.' });
      }

      let floorId = null;
      if (floor_id !== undefined && floor_id !== null && String(floor_id).trim() !== '') {
        floorId = (await getProjectFloorOrThrow(db, pid, floor_id)).id;
      }

      const items = parseItems(checklist_items_json).map((it) => ({
        label: String(it.label || it.text || '').trim(),
        status: ['pass', 'fail', 'na'].includes(String(it.status || '').toLowerCase())
          ? String(it.status).toLowerCase()
          : 'pass',
        remark: String(it.remark || '').trim(),
      })).filter((it) => it.label);

      const totalCount = items.length;
      const passedCount = items.filter((i) => i.status === 'pass').length;
      const failedCount = items.filter((i) => i.status === 'fail').length;
      let overallStatus = req.body.overall_status;
      if (!['Pass', 'Needs Action', 'Failed', 'Pending'].includes(overallStatus)) {
        if (totalCount === 0) overallStatus = 'Pending';
        else if (failedCount === 0) overallStatus = 'Pass';
        else if (failedCount <= Math.ceil(totalCount * 0.25)) overallStatus = 'Needs Action';
        else overallStatus = 'Failed';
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
          prefix: `inspections/project_${pid}`,
        });
        mimeType = req.file.mimetype;
        origName = req.file.originalname;
      }

      const ins = await db.run(
        `INSERT INTO quality_inspections (
           project_id, floor_id, inspection_date, category, checklist_title, checklist_items_json,
           passed_count, total_count, overall_status, inspector_name, notes,
           photo_key, photo_provider, photo_url, photo_mime, original_filename, created_by
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17) RETURNING id`,
        [
          pid,
          floorId,
          String(inspection_date).slice(0, 10),
          category,
          cleanTitle,
          JSON.stringify(items),
          passedCount,
          totalCount,
          overallStatus,
          String(inspector_name || req.user?.full_name || '').trim(),
          String(notes || '').trim(),
          stored.storage_key,
          stored.storage_provider,
          stored.file_url,
          mimeType,
          origName,
          req.user?.id || null,
        ]
      );

      const created = await db.get(
        `SELECT q.*, f.name_en AS floor_name_en FROM quality_inspections q LEFT JOIN floors f ON f.id = q.floor_id WHERE q.id = $1`,
        [ins.lastInsertId]
      );

      await writeAuditLog(db, {
        userId: req.user?.id,
        projectId: pid,
        entityType: 'quality_inspection',
        entityId: created.id,
        action: 'CREATE',
        summary: `${category} Inspection "${cleanTitle}": ${overallStatus} (${passedCount}/${totalCount})`,
      });

      await notifyProjectOwners(db, {
        projectId: pid,
        eventType: 'inspection',
        title: `${category} Inspection: ${overallStatus}`,
        message: `${cleanTitle} scored ${passedCount}/${totalCount} (${overallStatus}).`,
        entityType: 'quality_inspection',
        entityId: created.id,
        actorId: req.user?.id || null,
      });

      res.status(201).json({ inspection: { ...created, items } });
    } catch (err) {
      res.status(err.status || 400).json({ error: err.message });
    }
  });

  router.get('/:id/photo', async (req, res) => {
    try {
      const id = Number(req.params.id);
      const row = await db.get(
        'SELECT * FROM quality_inspections WHERE id = $1 AND project_id = $2 AND is_deleted = FALSE',
        [id, req.projectId]
      );
      if (!row || !row.photo_key) return res.status(404).json({ error: 'Inspection photo not found.' });
      const buf = await storage.getFileStreamOrBuffer({
        storage_provider: row.photo_provider || 'local',
        storage_key: row.photo_key,
        file_url: row.photo_url,
      });
      if (!buf) return res.status(404).json({ error: 'Photo missing in storage.' });
      res.setHeader('Content-Type', row.photo_mime || 'image/jpeg');
      res.setHeader('Cache-Control', 'private, max-age=300');
      res.send(buf);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  router.delete('/:id', requireEngineeringAccess, async (req, res) => {
    const id = Number(req.params.id);
    const existing = await db.get(
      'SELECT * FROM quality_inspections WHERE id = $1 AND project_id = $2 AND is_deleted = FALSE',
      [id, req.projectId]
    );
    if (!existing) return res.status(404).json({ error: 'Inspection not found.' });
    await db.run('UPDATE quality_inspections SET is_deleted = TRUE WHERE id = $1 AND project_id = $2', [
      id,
      req.projectId,
    ]);
    if (existing.photo_key) {
      await storage.deleteStoredFile({
        storage_provider: existing.photo_provider,
        storage_key: existing.photo_key,
      });
    }
    res.json({ deleted: true, id });
  });

  return router;
}
