/**
 * Multi-project request scoping & backend ownership authorization.
 * Every financial and operational endpoint resolves `req.projectId` and verifies
 * the authenticated user is authorized to access that project.
 */
export function resolveProjectContext(db) {
  return async (req, res, next) => {
    try {
      const raw =
        req.params?.projectId ||
        req.headers['x-project-id'] ||
        req.query?.project_id ||
        req.body?.project_id;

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
      } else {
        // Backwards-compatible default to primary active project (Project #1)
        project = await db.get(
          'SELECT * FROM projects WHERE is_deleted = FALSE ORDER BY id ASC LIMIT 1'
        );
      }

      if (!project) {
        return res.status(404).json({ error: 'Construction project not found.' });
      }

      if (
        req.user &&
        req.user.role !== 'admin' &&
        project.owner_user_id !== null &&
        Number(project.owner_user_id) !== Number(req.user.id)
      ) {
        return res.status(403).json({
          error: 'Access denied: you are not authorized to access this construction project.',
        });
      }

      req.projectId = Number(project.id);
      req.project = project;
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
