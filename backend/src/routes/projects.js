import { Router } from 'express';
import multer from 'multer';
import { createFullSnapshot, notifyProjectOwners, round2, writeAuditLog } from '../db/database.js';
import { normalizeRole, requireAdminPortal, requireSuperAdmin } from '../middleware/auth.js';
import { userCanAccessProject } from '../middleware/projectContext.js';
import { getDashboardSummary, getGlobalProjectsOverview } from '../services/financeService.js';
import { createStorageService, validateFileMagicBytes } from '../services/storageService.js';

const DEFAULT_STAGES = [
  [1, 'Site Prep & Foundation', 'இடம் & அடித்தளம்', 15, 14],
  [2, 'Ground Floor Structure', 'தரை தளம் கட்டுமானம்', 15, 14],
  [3, 'First Floor Structure', 'முதல் தளம் கட்டுமானம்', 15, 15],
  [4, 'Second Floor & Roof Slab', 'இரண்டாம் தளம் & கூரை', 15, 16],
  [5, 'Plastering (All Floors)', 'பூச்சு வேலை', 10, 9],
  [6, 'Electrical & Plumbing', 'மின்சாரம் & குழாய் அமைப்பு', 10, 9],
  [7, 'Flooring & Tiling', 'தரை & டைல்ஸ் பதித்தல்', 8, 8],
  [8, 'Doors, Windows & Carpentry', 'கதவு, ஜன்னல் & தச்சு வேலை', 5, 6],
  [9, 'Painting & Interior Work', 'வண்ணம் & உள் அலங்காரம்', 5, 6],
  [10, 'Final Finishing & Handover', 'இறுதி வேலைகள் & ஒப்படைப்பு', 2, 3],
];

const ALLOWED_STATUSES = ['Not Started', 'Started', 'In Progress', 'On Hold', 'Paused', 'Completed', 'Archived'];

function slugifyFloor(name, idx) {
  const clean = String(name || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return clean || `floor_${idx + 1}`;
}

function normalizeFloorList(body) {
  if (Array.isArray(body.floors) && body.floors.length > 0) {
    const usedSlugs = new Set();
    return body.floors.map((fl, idx) => {
      const name_en = String(fl.name_en || fl.name || `Floor ${idx + 1}`).trim();
      let slug = fl.slug ? slugifyFloor(fl.slug, idx) : slugifyFloor(name_en, idx);
      if (usedSlugs.has(slug)) slug = `${slug}_${idx + 1}`;
      usedSlugs.add(slug);
      return {
        id: fl.id ? Number(fl.id) : null,
        slug,
        name_en,
        name_ta: String(fl.name_ta || name_en).trim(),
        budget_allocation: round2(Math.max(0, Number(fl.budget_allocation || 0))),
        sort_order: idx + 1,
        notes: String(fl.notes || '').trim(),
      };
    });
  }

  // Fallback construction from individual floor fields
  const count = Math.max(1, Math.min(20, Number(body.num_floors || 3)));
  const rows = [];
  const floorTemplates = [
    ['ground_floor', 'Ground Floor', 'தரை தளம்', body.ground_floor_budget],
    ['first_floor', 'First Floor', 'முதல் தளம்', body.first_floor_budget],
    ['second_floor', 'Second Floor', 'இரண்டாம் தளம்', body.second_floor_budget],
  ];
  for (let i = 0; i < count; i++) {
    const tpl = floorTemplates[i];
    if (tpl) {
      rows.push({
        slug: tpl[0],
        name_en: tpl[1],
        name_ta: tpl[2],
        budget_allocation: round2(Math.max(0, Number(tpl[3] || 0))),
        sort_order: i + 1,
        notes: '',
      });
    } else {
      const ordinal = i === 3 ? 'Third' : `${i}th`;
      rows.push({
        slug: `floor_${i + 1}`,
        name_en: `${ordinal} Floor`,
        name_ta: `${i}ம் தளம்`,
        budget_allocation: 0,
        sort_order: i + 1,
        notes: '',
      });
    }
  }
  if (Array.isArray(body.additional_floors)) {
    for (const extra of body.additional_floors) {
      const name = String(extra.name_en || extra.name || '').trim();
      if (!name) continue;
      rows.push({
        slug: slugifyFloor(name, rows.length),
        name_en: name,
        name_ta: String(extra.name_ta || name).trim(),
        budget_allocation: round2(Math.max(0, Number(extra.budget_allocation || 0))),
        sort_order: rows.length + 1,
        notes: String(extra.notes || '').trim(),
      });
    }
  }
  rows.push({
    slug: 'common',
    name_en: 'Common Construction Expenses',
    name_ta: 'பொது கட்டுமான செலவுகள்',
    budget_allocation: round2(Math.max(0, Number(body.common_budget || 0))),
    sort_order: rows.length + 1,
    notes: 'Borewell, sump, compound wall, EB, approvals, shared works',
  });
  return rows;
}

async function generateUniqueProjectCode(db, requestedCode = '') {
  const custom = String(requestedCode || '').trim().toUpperCase();
  if (custom) {
    const clash = await db.get(
      'SELECT id FROM projects WHERE LOWER(project_code) = LOWER($1) AND is_deleted = FALSE',
      [custom]
    );
    if (clash) {
      const err = new Error(`Project ID / Code "${custom}" already exists.`);
      err.status = 409;
      throw err;
    }
    return custom;
  }

  const maxRow = await db.get('SELECT COALESCE(MAX(id), 0) AS max_id FROM projects');
  let seq = Number(maxRow?.max_id || 0) + 1;
  while (true) {
    const code = `MDH-${String(seq).padStart(4, '0')}`;
    const clash = await db.get('SELECT id FROM projects WHERE project_code = $1', [code]);
    if (!clash) return code;
    seq += 1;
  }
}

export function createProjectsRouter(db, billsDir) {
  const router = Router();
  const storage = createStorageService({ billsDir });

  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 8 * 1024 * 1024 },
    fileFilter: (_req, file, cb) => {
      const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
      if (allowed.includes(file.mimetype)) cb(null, true);
      else cb(new Error('Only JPG, PNG, WEBP, or GIF house images are allowed.'));
    },
  });

  // Global overview across all authorized houses (Admin Portal only)
  router.get('/overview', requireAdminPortal, async (req, res) => {
    try {
      const overview = await getGlobalProjectsOverview(db, req.user);
      res.json(overview);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // List authorized houses with search & status filtering
  router.get('/', async (req, res) => {
    try {
      const { search = '', status = '', archived = 'all' } = req.query;
      const overview = await getGlobalProjectsOverview(db, req.user);
      let list = overview.projects;

      if (archived === 'active') {
        list = list.filter((p) => !Boolean(p.is_archived) && p.status !== 'Archived');
      } else if (archived === 'archived') {
        list = list.filter((p) => Boolean(p.is_archived) || p.status === 'Archived');
      }

      if (status) {
        list = list.filter((p) => p.status === status);
      }

      if (String(search).trim()) {
        const q = String(search).trim().toLowerCase();
        list = list.filter((p) =>
          [p.project_name, p.project_code, p.owner_name, p.city, p.address, p.construction_type]
            .filter(Boolean)
            .some((v) => String(v).toLowerCase().includes(q))
        );
      }

      res.json({ projects: list, totals: overview.totals });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  router.get('/:id', async (req, res) => {
    const projectId = Number(req.params.id);
    const project = await db.get('SELECT * FROM projects WHERE id = $1 AND is_deleted = FALSE', [projectId]);
    if (!(await userCanAccessProject(db, req.user, project))) {
      return res.status(project ? 403 : 404).json({ error: project ? 'Access denied.' : 'House project not found.' });
    }
    const summary = await getDashboardSummary(db, null, projectId);
    const assignments = await db.all(
      `SELECT pa.id, pa.user_id, pa.assignment_role, u.full_name, u.email, u.phone, u.role
       FROM project_assignments pa
       JOIN users u ON u.id = pa.user_id
       WHERE pa.project_id = $1`,
      [projectId]
    );
    res.json({ ...summary, assignments });
  });

  // Create new house project with customizable floors & automatic construction budget calculation (SUPER_ADMIN only)
  router.post('/', requireSuperAdmin, async (req, res) => {
    try {
      const {
        project_name,
        project_name_ta = '',
        project_code = '',
        owner_name = '',
        owner_phone = '',
        address = '',
        city = '',
        location = '',
        construction_type = 'Independent House',
        num_floors = 3,
        total_budget,
        start_date = new Date().toISOString().slice(0, 10),
        expected_end_date = null,
        status = 'Started',
        notes = '',
        exclude_land_cost = true,
      } = req.body;

      const cleanName = String(project_name || '').trim();
      if (!cleanName) {
        return res.status(400).json({ error: 'House / Project Name is required.' });
      }
      if (!ALLOWED_STATUSES.includes(status)) {
        return res.status(400).json({ error: 'Invalid project status.' });
      }

      const floorRows = normalizeFloorList(req.body);
      if (floorRows.length === 0) {
        return res.status(400).json({ error: 'At least one construction floor or scope is required.' });
      }

      const floorsBudgetSum = round2(floorRows.reduce((s, f) => s + Number(f.budget_allocation || 0), 0));
      const requestedBudget =
        total_budget !== undefined && total_budget !== null && total_budget !== ''
          ? round2(Number(total_budget))
          : floorsBudgetSum;
      const finalBudget = requestedBudget > 0 ? requestedBudget : floorsBudgetSum;

      if (!Number.isFinite(finalBudget) || finalBudget <= 0) {
        return res.status(400).json({
          error: 'Total construction budget must be greater than 0 (enter floor budgets or total budget).',
        });
      }

      const code = await generateUniqueProjectCode(db, project_code);
      const countFloors = floorRows.filter((f) => f.slug !== 'common').length || Number(num_floors || 1);

      const newProjectId = await db.transaction(async (tx) => {
        const ins = await tx.run(
          `INSERT INTO projects (
             project_code, owner_user_id, project_name, project_name_ta, total_budget, status,
             currency, start_date, expected_end_date, location, address, city,
             owner_name, owner_phone, construction_type, num_floors, notes,
             exclude_land_cost, is_archived
           ) VALUES ($1, $2, $3, $4, $5, $6, 'INR', $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18)
           RETURNING id`,
          [
            code,
            req.user?.id || null,
            cleanName,
            String(project_name_ta || cleanName).trim(),
            finalBudget,
            status,
            start_date || new Date().toISOString().slice(0, 10),
            expected_end_date || null,
            String(location || city || '').trim(),
            String(address || '').trim(),
            String(city || '').trim(),
            String(owner_name || '').trim(),
            String(owner_phone || '').trim(),
            String(construction_type || 'Independent House').trim(),
            Math.max(1, Number(num_floors || countFloors)),
            String(notes || '').trim(),
            Boolean(exclude_land_cost),
            status === 'Archived',
          ]
        );
        const pid = ins.lastInsertId;

        for (const fl of floorRows) {
          await tx.run(
            `INSERT INTO floors (project_id, slug, name_en, name_ta, budget_allocation, sort_order, notes)
             VALUES ($1, $2, $3, $4, $5, $6, $7)`,
            [pid, fl.slug, fl.name_en, fl.name_ta, fl.budget_allocation, fl.sort_order, fl.notes]
          );
        }

        for (const [order, nameEn, nameTa, weight, estShare] of DEFAULT_STAGES) {
          await tx.run(
            `INSERT INTO construction_stages (project_id, stage_order, name_en, name_ta, weight_pct, estimated_share_pct, completion_pct, status)
             VALUES ($1, $2, $3, $4, $5, $6, 0, 'Not Started')`,
            [pid, order, nameEn, nameTa, weight, estShare]
          );
        }

        const assignIds = Array.isArray(req.body.assigned_user_ids) ? req.body.assigned_user_ids : [];
        for (const rawUid of assignIds) {
          const uid = Number(rawUid);
          if (!uid) continue;
          const u = await tx.get('SELECT id, role FROM users WHERE id = $1 AND is_active = TRUE', [uid]);
          if (!u) continue;
          const aRole = normalizeRole(u.role) === 'HOUSE_OWNER' ? 'HOUSE_OWNER' : 'PROJECT_ADMIN';
          await tx.run(
            `INSERT INTO project_assignments (project_id, user_id, assignment_role, assigned_by)
             VALUES ($1, $2, $3, $4)`,
            [pid, u.id, aRole, req.user?.id || null]
          );
          if (aRole === 'HOUSE_OWNER') {
            await tx.run('UPDATE projects SET owner_user_id = $1 WHERE id = $2', [u.id, pid]);
          }
        }

        return pid;
      });

      const summary = await getDashboardSummary(db, null, newProjectId);
      await writeAuditLog(db, {
        userId: req.user?.id,
        projectId: newProjectId,
        entityType: 'project',
        entityId: newProjectId,
        action: 'CREATE',
        summary: `Created house project ${code}: "${cleanName}" (Budget: ₹${finalBudget.toLocaleString('en-IN')}, ${floorRows.length} floors)`,
        newData: summary.project,
      });

      res.status(201).json(summary);
    } catch (err) {
      res.status(err.status || 400).json({ error: err.message });
    }
  });

  // Update house metadata & optionally customize floors
  router.put('/:id', requireAdminPortal, async (req, res) => {
    try {
      const projectId = Number(req.params.id);
      const existing = await db.get('SELECT * FROM projects WHERE id = $1 AND is_deleted = FALSE', [projectId]);
      if (!(await userCanAccessProject(db, req.user, existing))) {
        return res.status(existing ? 403 : 404).json({ error: existing ? 'Access denied.' : 'House project not found.' });
      }

      const {
        project_name = existing.project_name,
        project_name_ta = existing.project_name_ta,
        owner_name = existing.owner_name,
        owner_phone = existing.owner_phone,
        address = existing.address,
        city = existing.city,
        location = existing.location,
        construction_type = existing.construction_type,
        num_floors = existing.num_floors,
        total_budget = existing.total_budget,
        start_date = existing.start_date,
        expected_end_date = existing.expected_end_date,
        status = existing.status,
        notes = existing.notes,
        exclude_land_cost = existing.exclude_land_cost,
      } = req.body;

      const cleanName = String(project_name || '').trim();
      if (!cleanName) return res.status(400).json({ error: 'House / Project Name is required.' });
      if (!ALLOWED_STATUSES.includes(status)) return res.status(400).json({ error: 'Invalid project status.' });

      let customFloors = null;
      if (Array.isArray(req.body.floors) && req.body.floors.length > 0) {
        customFloors = normalizeFloorList(req.body);
      }

      const floorsSum = customFloors
        ? round2(customFloors.reduce((s, f) => s + Number(f.budget_allocation || 0), 0))
        : null;
      const budgetNum =
        total_budget !== undefined && total_budget !== null && total_budget !== ''
          ? round2(Number(total_budget))
          : floorsSum;

      if (!Number.isFinite(budgetNum) || budgetNum <= 0) {
        return res.status(400).json({ error: 'Total construction budget must be greater than 0.' });
      }

      await db.transaction(async (tx) => {
        await tx.run(
          `UPDATE projects
           SET project_name = $1, project_name_ta = $2, total_budget = $3, status = $4,
               start_date = $5, expected_end_date = $6, location = $7, address = $8, city = $9,
               owner_name = $10, owner_phone = $11, construction_type = $12, num_floors = $13,
               notes = $14, exclude_land_cost = $15, is_archived = $16, updated_at = NOW()
           WHERE id = $17`,
          [
            cleanName,
            String(project_name_ta || cleanName).trim(),
            budgetNum,
            status,
            start_date || existing.start_date,
            expected_end_date || null,
            String(location || city || '').trim(),
            String(address || '').trim(),
            String(city || '').trim(),
            String(owner_name || '').trim(),
            String(owner_phone || '').trim(),
            String(construction_type || 'Independent House').trim(),
            Math.max(1, Number(num_floors || existing.num_floors || 1)),
            String(notes || '').trim(),
            Boolean(exclude_land_cost),
            status === 'Archived' ? true : Boolean(existing.is_archived && status === existing.status),
            projectId,
          ]
        );

        if (customFloors) {
          const existingFloors = await tx.all('SELECT * FROM floors WHERE project_id = $1', [projectId]);
          const existingById = new Map(existingFloors.map((f) => [Number(f.id), f]));
          const keepIds = new Set();

          for (const fl of customFloors) {
            if (fl.id && existingById.has(fl.id)) {
              keepIds.add(fl.id);
              await tx.run(
                `UPDATE floors SET name_en = $1, name_ta = $2, budget_allocation = $3, sort_order = $4, notes = $5
                 WHERE id = $6 AND project_id = $7`,
                [fl.name_en, fl.name_ta, fl.budget_allocation, fl.sort_order, fl.notes, fl.id, projectId]
              );
            } else {
              let uniqueSlug = fl.slug;
              const slugClash = existingFloors.some((ef) => ef.slug === uniqueSlug);
              if (slugClash) uniqueSlug = `${uniqueSlug}_${Date.now()}`;
              const insFl = await tx.run(
                `INSERT INTO floors (project_id, slug, name_en, name_ta, budget_allocation, sort_order, notes)
                 VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
                [projectId, uniqueSlug, fl.name_en, fl.name_ta, fl.budget_allocation, fl.sort_order, fl.notes]
              );
              keepIds.add(Number(insFl.lastInsertId));
            }
          }

          for (const ef of existingFloors) {
            if (!keepIds.has(Number(ef.id))) {
              const used = await tx.get(
                'SELECT id FROM expenses WHERE project_id = $1 AND floor_id = $2 AND is_deleted = FALSE LIMIT 1',
                [projectId, ef.id]
              );
              const usedAtt = await tx.get(
                'SELECT id FROM labour_attendance WHERE project_id = $1 AND floor_id = $2 AND is_deleted = FALSE LIMIT 1',
                [projectId, ef.id]
              );
              if (used || usedAtt) {
                const err = new Error(
                  `Cannot remove floor "${ef.name_en}" because it already has recorded expenses or attendance.`
                );
                err.status = 409;
                throw err;
              }
              await tx.run('DELETE FROM floors WHERE id = $1 AND project_id = $2', [ef.id, projectId]);
            }
          }
        }
      });

      const summary = await getDashboardSummary(db, null, projectId);
      await writeAuditLog(db, {
        userId: req.user?.id,
        projectId,
        entityType: 'project',
        entityId: projectId,
        action: 'UPDATE',
        summary: `Updated house project ${existing.project_code || projectId}: "${cleanName}" (Budget: ₹${budgetNum.toLocaleString('en-IN')})`,
        oldData: existing,
        newData: summary.project,
      });

      res.json(summary);
    } catch (err) {
      res.status(err.status || 400).json({ error: err.message });
    }
  });

  // Upload House Image / Project Photo
  router.post('/:id/photo', requireAdminPortal, upload.single('photo'), async (req, res) => {
    try {
      const projectId = Number(req.params.id);
      const existing = await db.get('SELECT * FROM projects WHERE id = $1 AND is_deleted = FALSE', [projectId]);
      if (!(await userCanAccessProject(db, req.user, existing))) {
        return res.status(existing ? 403 : 404).json({ error: existing ? 'Access denied.' : 'House project not found.' });
      }
      if (!req.file) {
        return res.status(400).json({ error: 'Please select an image file to upload.' });
      }
      if (!validateFileMagicBytes(req.file.buffer, req.file.mimetype)) {
        return res.status(400).json({ error: 'Invalid image file signature.' });
      }

      const stored = await storage.uploadFile({
        buffer: req.file.buffer,
        originalFilename: req.file.originalname,
        mimeType: req.file.mimetype,
        prefix: 'projects',
      });

      await db.run(
        `UPDATE projects
         SET project_image_url = $1, project_image_key = $2, project_image_provider = $3, updated_at = NOW()
         WHERE id = $4`,
        [stored.file_url, stored.storage_key, stored.storage_provider, projectId]
      );

      const updated = await db.get('SELECT * FROM projects WHERE id = $1', [projectId]);
      await writeAuditLog(db, {
        userId: req.user?.id,
        projectId,
        entityType: 'project',
        entityId: projectId,
        action: 'UPDATE',
        summary: `Uploaded house photo for ${updated.project_name} (${stored.storage_provider})`,
      });
      res.json({ project: updated });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  // Serve protected house photo
  router.get('/:id/photo', async (req, res) => {
    try {
      const projectId = Number(req.params.id);
      const project = await db.get('SELECT * FROM projects WHERE id = $1 AND is_deleted = FALSE', [projectId]);
      if (!(await userCanAccessProject(db, req.user, project)) || !project.project_image_key) {
        return res.status(404).json({ error: 'House photo not found.' });
      }
      const buf = await storage.getFileStreamOrBuffer({
        storage_provider: project.project_image_provider || 'local',
        storage_key: project.project_image_key,
        file_url: project.project_image_url,
      });
      if (!buf) return res.status(404).json({ error: 'House photo missing in storage.' });

      const ext = project.project_image_key.split('.').pop()?.toLowerCase();
      const mimeMap = { png: 'image/png', webp: 'image/webp', gif: 'image/gif' };
      res.setHeader('Content-Type', mimeMap[ext] || 'image/jpeg');
      res.setHeader('Cache-Control', 'private, max-age=300');
      res.send(buf);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // Project Assignments: list, assign owner/project-admin, unassign (SUPER_ADMIN manages)
  router.get('/:id/assignments', requireAdminPortal, async (req, res) => {
    const projectId = Number(req.params.id);
    const project = await db.get('SELECT * FROM projects WHERE id = $1 AND is_deleted = FALSE', [projectId]);
    if (!(await userCanAccessProject(db, req.user, project))) {
      return res.status(project ? 403 : 404).json({ error: project ? 'Access denied.' : 'Project not found.' });
    }
    const assignments = await db.all(
      `SELECT pa.id, pa.project_id, pa.user_id, pa.assignment_role, pa.created_at,
              u.full_name, u.email, u.phone, u.role
       FROM project_assignments pa
       JOIN users u ON u.id = pa.user_id
       WHERE pa.project_id = $1
       ORDER BY pa.assignment_role ASC, u.full_name ASC`,
      [projectId]
    );
    res.json({ assignments });
  });

  router.post('/:id/assignments', requireSuperAdmin, async (req, res) => {
    const projectId = Number(req.params.id);
    const project = await db.get('SELECT * FROM projects WHERE id = $1 AND is_deleted = FALSE', [projectId]);
    if (!project) return res.status(404).json({ error: 'House project not found.' });

    const userId = Number(req.body.user_id);
    const user = await db.get('SELECT * FROM users WHERE id = $1 AND is_active = TRUE', [userId]);
    if (!user) return res.status(404).json({ error: 'Target user account not found.' });

    const uRole = normalizeRole(user.role);
    const allowedAssignRoles = ['HOUSE_OWNER', 'PROJECT_ADMIN', 'ENGINEER', 'ACCOUNTANT'];
    const assignRole =
      req.body.assignment_role && allowedAssignRoles.includes(req.body.assignment_role)
        ? req.body.assignment_role
        : allowedAssignRoles.includes(uRole)
        ? uRole
        : 'PROJECT_ADMIN';

    const existing = await db.get(
      'SELECT id FROM project_assignments WHERE project_id = $1 AND user_id = $2',
      [projectId, userId]
    );
    if (existing) {
      await db.run(
        'UPDATE project_assignments SET assignment_role = $1, assigned_by = $2 WHERE id = $3',
        [assignRole, req.user.id, existing.id]
      );
    } else {
      await db.run(
        'INSERT INTO project_assignments (project_id, user_id, assignment_role, assigned_by) VALUES ($1, $2, $3, $4)',
        [projectId, userId, assignRole, req.user.id]
      );
    }

    if (assignRole === 'HOUSE_OWNER') {
      await db.run(
        `UPDATE projects SET owner_user_id = $1, owner_name = COALESCE(NULLIF(owner_name, ''), $2), owner_phone = COALESCE(NULLIF(owner_phone, ''), $3) WHERE id = $4`,
        [userId, user.full_name, user.phone || '', projectId]
      );
      await notifyProjectOwners(db, {
        projectId,
        eventType: 'assignment',
        title: 'House Portal Access Enabled',
        message: `You have been assigned access to "${project.project_name}" (${project.project_code}).`,
        entityType: 'project',
        entityId: projectId,
        actorId: req.user.id,
      });
    }

    await writeAuditLog(db, {
      userId: req.user.id,
      projectId,
      entityType: 'project_assignment',
      entityId: userId,
      action: 'CREATE',
      summary: `Assigned ${user.full_name} (${assignRole}) to "${project.project_name}"`,
    });

    const assignments = await db.all(
      `SELECT pa.id, pa.project_id, pa.user_id, pa.assignment_role, pa.created_at,
              u.full_name, u.email, u.phone, u.role
       FROM project_assignments pa
       JOIN users u ON u.id = pa.user_id
       WHERE pa.project_id = $1`,
      [projectId]
    );
    res.status(201).json({ assignments });
  });

  router.delete('/:id/assignments/:userId', requireSuperAdmin, async (req, res) => {
    const projectId = Number(req.params.id);
    const targetUid = Number(req.params.userId);
    await db.run(
      'DELETE FROM project_assignments WHERE project_id = $1 AND user_id = $2',
      [projectId, targetUid]
    );
    await db.run(
      'UPDATE projects SET owner_user_id = NULL WHERE id = $1 AND owner_user_id = $2',
      [projectId, targetUid]
    );
    await writeAuditLog(db, {
      userId: req.user.id,
      projectId,
      entityType: 'project_assignment',
      entityId: targetUid,
      action: 'DELETE',
      summary: `Removed user #${targetUid} assignment from project #${projectId}`,
    });
    res.json({ removed: true });
  });

  // Archive / Unarchive completed or paused house (SUPER_ADMIN only)
  router.patch('/:id/archive', requireSuperAdmin, async (req, res) => {
    const projectId = Number(req.params.id);
    const existing = await db.get('SELECT * FROM projects WHERE id = $1 AND is_deleted = FALSE', [projectId]);
    if (!existing) {
      return res.status(404).json({ error: 'House project not found.' });
    }
    const archived = req.body?.archived !== undefined ? Boolean(req.body.archived) : !Boolean(existing.is_archived);
    const nextStatus = archived ? 'Archived' : existing.status === 'Archived' ? 'Completed' : existing.status;

    await db.run(
      'UPDATE projects SET is_archived = $1, status = $2, updated_at = NOW() WHERE id = $3',
      [archived, nextStatus, projectId]
    );
    const updated = await db.get('SELECT * FROM projects WHERE id = $1', [projectId]);
    await writeAuditLog(db, {
      userId: req.user?.id,
      projectId,
      entityType: 'project',
      entityId: projectId,
      action: 'UPDATE',
      summary: `${archived ? 'Archived' : 'Unarchived'} house project "${updated.project_name}"`,
    });
    res.json({ project: updated });
  });

  // Strong-confirmation safe delete (takes safety backup first and soft-deletes, SUPER_ADMIN only)
  router.delete('/:id', requireSuperAdmin, async (req, res) => {
    try {
      const projectId = Number(req.params.id);
      const existing = await db.get('SELECT * FROM projects WHERE id = $1 AND is_deleted = FALSE', [projectId]);
      if (!existing) {
        return res.status(404).json({ error: 'House project not found.' });
      }

      const activeCountRow = await db.get('SELECT COUNT(*) AS cnt FROM projects WHERE is_deleted = FALSE');
      if (Number(activeCountRow?.cnt || 0) <= 1) {
        return res.status(400).json({
          error: 'Cannot delete the only remaining construction project. Add another project before deleting this one.',
        });
      }

      const confirmName = String(req.body?.confirm_name || req.query?.confirm_name || '').trim();
      if (!confirmName || confirmName.toLowerCase() !== String(existing.project_name).trim().toLowerCase()) {
        return res.status(400).json({
          error: `Strong confirmation required: type the exact project name "${existing.project_name}" to delete.`,
        });
      }

      await createFullSnapshot(db, {
        backupType: 'auto',
        notes: `Pre-delete safety snapshot for ${existing.project_name}`,
        userId: req.user?.id || null,
        projectId,
      });

      await db.run(
        `UPDATE projects SET is_deleted = TRUE, is_archived = TRUE, updated_at = NOW() WHERE id = $1`,
        [projectId]
      );

      await writeAuditLog(db, {
        userId: req.user?.id,
        projectId,
        entityType: 'project',
        entityId: projectId,
        action: 'DELETE',
        summary: `Safely soft-deleted house project "${existing.project_name}" (${existing.project_code}) after snapshot backup`,
        oldData: existing,
      });

      res.json({ deleted: true, id: projectId });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  return router;
}
