import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import cookieParser from 'cookie-parser';
import fs from 'node:fs';
import path from 'node:path';
import {
  createDatabase,
  DEFAULT_BILLS_DIR,
  DEFAULT_DB_PATH,
} from './db/database.js';
import {
  requireAdminWritesOnly,
  requireAuth,
  requireBillWriteOrPermittedOwner,
  requireEngineeringWritesOnly,
  requireExpenseWriteOrPermittedOwner,
  requireFinanceWritesOnly,
} from './middleware/auth.js';
import { resolveProjectContext } from './middleware/projectContext.js';
import { createAuthRouter } from './routes/auth.js';
import { createUsersRouter } from './routes/users.js';
import { createProjectsRouter } from './routes/projects.js';
import { createUpdatesRouter } from './routes/updates.js';
import { createDailyReportsRouter } from './routes/dailyReports.js';
import { createTasksRouter } from './routes/tasks.js';
import { createRoomsRouter } from './routes/rooms.js';
import { createRemindersRouter } from './routes/reminders.js';
import { createSearchRouter } from './routes/search.js';
import { createInspectionsRouter } from './routes/inspections.js';
import { createWhatsappRouter } from './routes/whatsapp.js';
import { createAssistantRouter } from './routes/assistant.js';
import { createNotificationsRouter } from './routes/notifications.js';
import { createProjectRouter } from './routes/project.js';
import { createCategoriesRouter } from './routes/categories.js';
import { createSuppliersRouter } from './routes/suppliers.js';
import { createExpensesRouter } from './routes/expenses.js';
import { createPaymentsRouter } from './routes/payments.js';
import { createLabourRouter } from './routes/labour.js';
import { createInventoryRouter } from './routes/inventory.js';
import { createBillsRouter } from './routes/bills.js';
import { createAnalyticsRouter } from './routes/analytics.js';
import { createReportsRouter } from './routes/reports.js';
import { createBackupsRouter } from './routes/backups.js';

export async function createApp({
  databaseUrl = process.env.DATABASE_URL,
  sqlitePath = DEFAULT_DB_PATH,
  billsDir = DEFAULT_BILLS_DIR,
  db: providedDb = null,
} = {}) {
  const db = providedDb || (await createDatabase({ databaseUrl, sqlitePath }));

  const app = express();
  app.set('trust proxy', 1); // Required behind Render.com reverse proxy for rate limiting & secure cookies

  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );

  const allowedOrigins = (process.env.CORS_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  app.use(
    cors({
      origin: allowedOrigins.length ? allowedOrigins : true,
      credentials: true,
    })
  );
  app.use(cookieParser());
  app.use(express.json({ limit: '15mb' }));

  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: process.env.NODE_ENV === 'test' ? 1000 : 30,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many authentication attempts. Please wait 15 minutes and try again.' },
  });

  const apiLimiter = rateLimit({
    windowMs: 1 * 60 * 1000,
    max: process.env.NODE_ENV === 'test' ? 5000 : 240,
    standardHeaders: true,
    legacyHeaders: false,
  });

  // Lightweight zero-DB keep-alive ping for UptimeRobot (keeps Render awake without waking Neon Postgres)
  app.get('/api/ping', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      status: 'awake',
      service: 'My Dream Home – Construction Management System',
      timestamp: new Date().toISOString(),
    });
  });

  // Public health check for Render.com monitoring
  app.get('/api/health', async (_req, res) => {
    try {
      await db.get('SELECT 1 AS ok');
      res.json({
        status: 'ok',
        service: 'My Dream Home – Construction Management System',
        database: db.isPostgres ? 'postgresql' : 'sqlite',
        timestamp: new Date().toISOString(),
      });
    } catch (err) {
      res.status(503).json({ status: 'error', error: err.message });
    }
  });

  // Authentication routes (rate-limited)
  app.use('/api/auth', authLimiter, createAuthRouter(db));

  // All financial & operational routes require authenticated session
  const authGuard = requireAuth(db);
  const projectScope = resolveProjectContext(db);
  app.use('/api', apiLimiter);
  // User & Portal Assignment management (Super Admin only)
  app.use('/api/users', authGuard, createUsersRouter(db));
  // Multi-house CRUD & Global Overview (independent of single active project)
  app.use('/api/projects', authGuard, createProjectsRouter(db, billsDir));
  // Active-house scoped modules (strictly isolated by project_id, role write guards enforced)
  app.use('/api/project', authGuard, projectScope, requireAdminWritesOnly, createProjectRouter(db));
  app.use('/api/categories', authGuard, projectScope, createCategoriesRouter(db));
  app.use('/api/suppliers', authGuard, projectScope, requireFinanceWritesOnly, createSuppliersRouter(db));
  app.use('/api/expenses', authGuard, projectScope, requireExpenseWriteOrPermittedOwner, createExpensesRouter(db));
  app.use('/api/payments', authGuard, projectScope, createPaymentsRouter(db));
  app.use('/api/labour', authGuard, projectScope, requireAdminWritesOnly, createLabourRouter(db));
  app.use('/api/inventory', authGuard, projectScope, requireEngineeringWritesOnly, createInventoryRouter(db));
  app.use('/api/bills', authGuard, projectScope, requireBillWriteOrPermittedOwner, createBillsRouter(db, billsDir));
  app.use('/api/updates', authGuard, projectScope, requireEngineeringWritesOnly, createUpdatesRouter(db, billsDir));
  app.use('/api/daily-reports', authGuard, projectScope, requireEngineeringWritesOnly, createDailyReportsRouter(db, billsDir));
  app.use('/api/tasks', authGuard, projectScope, requireEngineeringWritesOnly, createTasksRouter(db));
  app.use('/api/rooms', authGuard, projectScope, createRoomsRouter(db));
  app.use('/api/reminders', authGuard, projectScope, createRemindersRouter(db));
  app.use('/api/search', authGuard, projectScope, createSearchRouter(db));
  app.use('/api/inspections', authGuard, projectScope, requireEngineeringWritesOnly, createInspectionsRouter(db, billsDir));
  app.use('/api/whatsapp', authGuard, projectScope, createWhatsappRouter(db));
  app.use('/api/assistant', authGuard, projectScope, createAssistantRouter(db));
  app.use('/api/notifications', authGuard, projectScope, createNotificationsRouter(db));
  app.use('/api/reports', authGuard, projectScope, createReportsRouter(db));
  app.use('/api/backups', authGuard, projectScope, createBackupsRouter(db));
  app.use('/api', authGuard, projectScope, createAnalyticsRouter(db));

  // Serve built frontend in production
  const frontendDist = path.resolve(path.dirname(DEFAULT_DB_PATH), '..', '..', 'frontend', 'dist');
  if (fs.existsSync(frontendDist)) {
    app.use(express.static(frontendDist));
    app.get(/^(?!\/api).*/, (_req, res) => {
      res.sendFile(path.join(frontendDist, 'index.html'));
    });
  }

  app.use((err, _req, res, _next) => {
    res.status(err.status || 400).json({ error: err.message || 'Unexpected server error' });
  });

  return { app, db };
}
