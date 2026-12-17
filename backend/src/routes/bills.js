import { Router } from 'express';
import multer from 'multer';
import crypto from 'node:crypto';
import { notifyProjectOwners, writeAuditLog } from '../db/database.js';
import { createStorageService, validateFileMagicBytes } from '../services/storageService.js';
import { runBillOcr } from '../services/ocrService.js';

export function createBillsRouter(db, billsDir) {
  const router = Router();
  const storage = createStorageService({ billsDir });

  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 15 * 1024 * 1024 },
    fileFilter: (_req, file, cb) => {
      const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'application/pdf'];
      if (allowed.includes(file.mimetype)) cb(null, true);
      else cb(new Error('Only JPG, PNG, WEBP, GIF images and PDF files are supported.'));
    },
  });

  router.get('/storage-info', (_req, res) => {
    res.json(storage.getStatus());
  });

  router.post('/ocr', upload.single('file'), async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({ error: 'Please select a bill image or PDF to scan.' });
      }
      if (!validateFileMagicBytes(req.file.buffer, req.file.mimetype)) {
        return res.status(400).json({
          error: 'Security check failed: File contents do not match the declared image/PDF file type.',
        });
      }
      const ocr = await runBillOcr({
        buffer: req.file.buffer,
        mimeType: req.file.mimetype,
        filename: req.file.originalname,
      });
      res.json({ ocr });
    } catch (err) {
      res.status(400).json({ error: err.message || 'OCR scan failed.' });
    }
  });

  router.get('/', async (req, res) => {
    const pid = req.projectId;
    const { bill_type, expense_id } = req.query;
    let sql = `
      SELECT b.*,
             e.item_name AS expense_item_name, e.expense_date, e.supplier_name,
             e.total_amount AS expense_total_amount, e.bill_number AS expense_bill_number,
             c.name_en AS category_name_en, c.name_ta AS category_name_ta,
             f.name_en AS floor_name_en
      FROM bills_attachments b
      LEFT JOIN expenses e ON e.id = b.expense_id AND e.is_deleted = FALSE
      LEFT JOIN expense_categories c ON c.id = e.category_id
      LEFT JOIN floors f ON f.id = e.floor_id
      WHERE b.project_id = $1 AND b.is_deleted = FALSE
    `;
    const params = [pid];
    let pIdx = 2;
    if (bill_type) {
      sql += ` AND b.bill_type = $${pIdx++}`;
      params.push(bill_type);
    }
    if (expense_id) {
      sql += ` AND b.expense_id = $${pIdx++}`;
      params.push(Number(expense_id));
    }
    sql += ` ORDER BY b.uploaded_at DESC, b.id DESC`;

    const bills = await db.all(sql, params);
    res.json({ bills, storage_provider: storage.provider, storage_status: storage.getStatus() });
  });

  router.post('/', upload.single('file'), async (req, res) => {
    try {
      const pid = req.projectId;
      if (!req.file) {
        return res.status(400).json({ error: 'Please select an image or PDF file to upload.' });
      }

      if (!validateFileMagicBytes(req.file.buffer, req.file.mimetype)) {
        return res.status(400).json({
          error: 'Security check failed: File contents do not match the declared image/PDF file type.',
        });
      }

      const fileHash = crypto.createHash('sha256').update(req.file.buffer).digest('hex');

      const existingDup = await db.get(
        `SELECT b.*, e.item_name AS expense_item_name, e.expense_date
         FROM bills_attachments b
         LEFT JOIN expenses e ON e.id = b.expense_id
         WHERE b.project_id = $1 AND b.file_hash = $2 AND b.is_deleted = FALSE
         LIMIT 1`,
        [pid, fileHash]
      );

      if (existingDup) {
        return res.status(409).json({
          code: 'DUPLICATE_BILL_FILE',
          error: `Duplicate bill blocked! This file matches "${existingDup.original_filename}" (Bill #${existingDup.id}).`,
          existing: existingDup,
        });
      }

      const expenseId = req.body.expense_id ? Number(req.body.expense_id) : null;
      if (expenseId) {
        const exp = await db.get(
          'SELECT id FROM expenses WHERE id = $1 AND project_id = $2 AND is_deleted = FALSE',
          [expenseId, pid]
        );
        if (!exp) {
          return res.status(400).json({ error: 'Target expense does not belong to the active construction project.' });
        }
      }

      const stored = await storage.uploadFile({
        buffer: req.file.buffer,
        originalFilename: req.file.originalname,
        mimeType: req.file.mimetype,
        prefix: `bills/project_${pid}`,
      });

      const paymentId = req.body.payment_id ? Number(req.body.payment_id) : null;
      const labourTxId = req.body.labour_transaction_id ? Number(req.body.labour_transaction_id) : null;
      const allowedTypes = [
        'bill_photo',
        'pdf_invoice',
        'payment_screenshot',
        'blueprint',
        'contract',
        'permit_approval',
        'other',
      ];
      const requestedType = req.body.bill_type
        ? String(req.body.bill_type).trim()
        : req.file.mimetype === 'application/pdf'
        ? 'pdf_invoice'
        : 'bill_photo';
      const billType = allowedTypes.includes(requestedType) ? requestedType : 'other';

      const ins = await db.run(
        `INSERT INTO bills_attachments (
           project_id, expense_id, payment_id, labour_transaction_id, bill_number, bill_date, bill_type,
           original_filename, mime_type, file_size, file_hash, storage_provider, storage_key, file_url, notes, uploaded_by
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16) RETURNING id`,
        [
          pid,
          expenseId,
          paymentId,
          labourTxId,
          String(req.body.bill_number || '').trim(),
          String(req.body.bill_date || '').trim(),
          billType,
          req.file.originalname,
          req.file.mimetype,
          req.file.size,
          fileHash,
          stored.storage_provider,
          stored.storage_key,
          stored.file_url,
          String(req.body.notes || '').trim(),
          req.user?.id || null,
        ]
      );

      const created = await db.get('SELECT * FROM bills_attachments WHERE id = $1', [ins.lastInsertId]);
      await writeAuditLog(db, {
        userId: req.user?.id,
        projectId: pid,
        entityType: 'bill',
        entityId: created.id,
        action: 'CREATE',
        summary: `Uploaded ${billType} (${stored.storage_provider}): ${created.original_filename}`,
        newData: created,
      });

      await notifyProjectOwners(db, {
        projectId: pid,
        eventType: 'bill',
        title: `New Bill Uploaded: ${created.original_filename}`,
        message: `Admin uploaded a ${billType.replace('_', ' ')} (${created.original_filename}).`,
        entityType: 'bill',
        entityId: created.id,
        actorId: req.user?.id || null,
      });

      res.status(201).json({ bill: created });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  router.put('/:id/link', async (req, res) => {
    const id = Number(req.params.id);
    const pid = req.projectId;
    const existing = await db.get(
      'SELECT * FROM bills_attachments WHERE id = $1 AND project_id = $2 AND is_deleted = FALSE',
      [id, pid]
    );
    if (!existing) return res.status(404).json({ error: 'Bill not found in this project.' });

    const expenseId = req.body.expense_id ? Number(req.body.expense_id) : null;
    if (expenseId) {
      const exp = await db.get(
        'SELECT id FROM expenses WHERE id = $1 AND project_id = $2 AND is_deleted = FALSE',
        [expenseId, pid]
      );
      if (!exp) return res.status(404).json({ error: 'Target expense not found in this project.' });
    }

    await db.run(
      'UPDATE bills_attachments SET expense_id = $1 WHERE id = $2 AND project_id = $3',
      [expenseId, id, pid]
    );
    const updated = await db.get('SELECT * FROM bills_attachments WHERE id = $1', [id]);
    res.json({ bill: updated });
  });

  router.get('/:id/file', async (req, res) => {
    try {
      const id = Number(req.params.id);
      const pid = req.projectId;
      const bill = await db.get(
        'SELECT * FROM bills_attachments WHERE id = $1 AND project_id = $2 AND is_deleted = FALSE',
        [id, pid]
      );
      if (!bill) return res.status(404).json({ error: 'Bill file not found in this project.' });

      const buf = await storage.getFileStreamOrBuffer(bill);
      if (!buf) return res.status(404).json({ error: 'Stored file not found.' });

      res.setHeader('Content-Type', bill.mime_type);
      res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(bill.original_filename)}"`);
      res.send(buf);
    } catch (err) {
      res.status(500).json({ error: `Unable to load stored bill: ${err.message}` });
    }
  });

  router.delete('/:id', async (req, res) => {
    const id = Number(req.params.id);
    const pid = req.projectId;
    const existing = await db.get(
      'SELECT * FROM bills_attachments WHERE id = $1 AND project_id = $2 AND is_deleted = FALSE',
      [id, pid]
    );
    if (!existing) return res.status(404).json({ error: 'Bill not found in this project.' });

    await db.run(
      'UPDATE bills_attachments SET is_deleted = TRUE WHERE id = $1 AND project_id = $2',
      [id, pid]
    );
    await storage.deleteStoredFile(existing);
    await writeAuditLog(db, {
      userId: req.user?.id,
      projectId: pid,
      entityType: 'bill',
      entityId: id,
      action: 'DELETE',
      summary: `Deleted bill attachment #${id}: ${existing.original_filename}`,
      oldData: existing,
    });
    res.json({ deleted: true, id });
  });

  return router;
}
