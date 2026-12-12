import 'dotenv/config';
import { createDatabase } from './database.js';

async function main() {
  const db = await createDatabase();
  console.log(`Database migration complete (engine=${db.isPostgres ? 'PostgreSQL' : 'SQLite'}).`);
  await db.close();
}

main().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});
