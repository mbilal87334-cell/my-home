import { Router } from 'express';

export function createCategoriesRouter(db) {
  const router = Router();

  router.get('/', async (_req, res) => {
    const categories = await db.all('SELECT * FROM expense_categories ORDER BY sort_order ASC');
    const floors = await db.all('SELECT * FROM floors ORDER BY sort_order ASC');
    res.json({ categories, floors });
  });

  return router;
}
