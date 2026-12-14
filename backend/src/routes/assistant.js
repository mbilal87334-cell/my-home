import { Router } from 'express';
import { askProjectAssistant } from '../services/aiAssistantService.js';

export function createAssistantRouter(db) {
  const router = Router();

  router.get('/history', async (req, res) => {
    const rows = await db.all(
      `SELECT id, project_id, user_id, role, content, citations_json, engine_mode, created_at
       FROM assistant_messages
       WHERE project_id = $1 AND user_id = $2
       ORDER BY id ASC
       LIMIT 100`,
      [req.projectId, req.user.id]
    );
    const messages = rows.map((r) => {
      let citations = [];
      try {
        citations = JSON.parse(r.citations_json || '[]');
      } catch {
        citations = [];
      }
      return { ...r, citations };
    });
    res.json({
      messages,
      llm_enabled: Boolean(process.env.GEMINI_API_KEY),
    });
  });

  router.post('/ask', async (req, res) => {
    try {
      const result = await askProjectAssistant(db, {
        projectId: req.projectId,
        userId: req.user.id,
        question: req.body?.question,
      });
      res.status(201).json(result);
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  router.delete('/history', async (req, res) => {
    await db.run(
      'DELETE FROM assistant_messages WHERE project_id = $1 AND user_id = $2',
      [req.projectId, req.user.id]
    );
    res.json({ cleared: true });
  });

  return router;
}
