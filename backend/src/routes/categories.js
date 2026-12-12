import { Router } from 'express';

export function createCategoriesRouter(db) {
  const router = Router();

  router.get('/', async (req, res) => {
    const categories = await db.all('SELECT * FROM expense_categories ORDER BY sort_order ASC');
    const floors = await db.all(
      'SELECT * FROM floors WHERE project_id = $1 ORDER BY sort_order ASC',
      [req.projectId]
    );
    res.json({ categories, floors });
  });

  return router;
}
