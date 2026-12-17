import { normalizeRole } from './auth.js';

export async function userCanAccessProject(db, user, project) {
  if (!user || !project || project.is_deleted) return false;
  const role = normalizeRole(user.role);
  if (role === 'SUPER_ADMIN') return true;
  if (project.owner_user_id !== null && Number(project.owner_user_id) === Number(user.id)) {
    return true;
  }
  const assignment = await db.get(
    `SELECT id FROM project_assignments WHERE project_id = $1 AND user_id = $2`,
    [Number(project.id), Number(user.id)]
  );
  return Boolean(assignment);
}

/**
 * Multi-project request scoping & backend ownership authorization.
 * Every financial and operational endpoint resolves `req.projectId` and verifies
 * the authenticated user's role + assignment on that project.
 */
export function resolveProjectContext(db) {
  return async (req, res, next) => {
    try {
      const raw =
        req.params?.projectId ||
        req.headers['x-project-id'] ||
        req.query?.project_id ||
        req.body?.project_id;

      const role = normalizeRole(req.user?.role);
      let project;

      if (raw !== undefined && raw !== null && String(raw).trim() !== '') {
        const pid = Number(raw);
        if (!Number.isInteger(pid) || pid <= 0) {
          return res.status(400).json({ error: 'Invalid project ID specified.' });
        }
        project = await db.get(
          'SELECT * FROM projects WHERE id = $1 AND is_deleted = FALSE',
          [pid]
        );
        if (!project) {
          return res.status(404).json({ error: 'Construction project not found.' });
        }
        const allowed = await userCanAccessProject(db, req.user, project);
        if (!allowed) {
          return res.status(403).json({
            error: 'Access denied: you are not authorized to access this construction project.',
          });
        }
      } else if (role === 'SUPER_ADMIN') {
        project = await db.get(
          'SELECT * FROM projects WHERE is_deleted = FALSE ORDER BY id ASC LIMIT 1'
        );
        if (!project) {
          return res.status(404).json({ error: 'Construction project not found.' });
        }
      } else {
        // Non-Super-Admin default picks their first assigned house
        project = await db.get(
          `SELECT p.*
           FROM projects p
           LEFT JOIN project_assignments pa ON pa.project_id = p.id AND pa.user_id = $1
           WHERE p.is_deleted = FALSE
             AND (p.owner_user_id = $1 OR pa.user_id IS NOT NULL)
           ORDER BY p.id ASC
           LIMIT 1`,
          [Number(req.user.id)]
        );
        if (!project) {
          return res.status(403).json({
            error: 'No construction project assigned to your account yet. Contact your project administrator.',
          });
        }
      }

      req.projectId = Number(project.id);
      req.project = project;
      if (role !== 'HOUSE_OWNER') {
        req.projectPermissions = { can_add_expense: true, can_upload_bill: true };
      } else {
        const permRow = await db.get(
          `SELECT can_add_expense, can_upload_bill FROM project_assignments WHERE project_id = $1 AND user_id = $2`,
          [Number(project.id), Number(req.user.id)]
        );
        req.projectPermissions = {
          can_add_expense: Boolean(permRow?.can_add_expense || req.user?.permissions?.can_add_expense),
          can_upload_bill: Boolean(permRow?.can_upload_bill || req.user?.permissions?.can_upload_bill),
        };
      }
      next();
    } catch (err) {
      res.status(500).json({ error: err.message || 'Failed to resolve project context.' });
    }
  };
}

export async function getProjectFloorOrThrow(db, projectId, requestedFloorId = null) {
  if (requestedFloorId !== undefined && requestedFloorId !== null && String(requestedFloorId).trim() !== '') {
    const fid = Number(requestedFloorId);
    const floor = await db.get(
      'SELECT * FROM floors WHERE id = $1 AND project_id = $2',
      [fid, Number(projectId)]
    );
    if (!floor) {
      const err = new Error('Invalid floor selected for the active construction project.');
      err.status = 400;
      throw err;
    }
    return floor;
  }

  const fallback = await db.get(
    `SELECT * FROM floors
     WHERE project_id = $1
     ORDER BY CASE WHEN slug = 'common' THEN 0 ELSE 1 END ASC, sort_order ASC
     LIMIT 1`,
    [Number(projectId)]
  );
  if (!fallback) {
    const err = new Error('No floors configured for the active project.');
    err.status = 400;
    throw err;
  }
  return fallback;
}
