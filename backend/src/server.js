import 'dotenv/config';
import { createApp } from './app.js';
import { createFullSnapshot } from './db/database.js';

const PORT = Number(process.env.PORT || 4000);

async function start() {
  const { app, db } = await createApp();

  // Create automatic daily JSON snapshot inside the persistent database
  try {
    const today = new Date().toISOString().slice(0, 10);
    const existingToday = await db.get(
      `SELECT id FROM backups WHERE backup_type = 'auto' AND CAST(created_at AS TEXT) LIKE $1 LIMIT 1`,
      [`${today}%`]
    );
    if (!existingToday) {
      await createFullSnapshot(db, {
        backupType: 'auto',
        notes: 'Automatic daily startup snapshot',
      });
    }
  } catch (err) {
    console.warn('Startup auto-backup note:', err.message);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(
      `My Dream Home API listening on port ${PORT} (db=${db.isPostgres ? 'PostgreSQL' : 'SQLite'})`
    );
  });
}

start().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
