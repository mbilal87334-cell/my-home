import { Router } from 'express';
import { requireFinanceAccess } from '../middleware/auth.js';
import { buildReportData, generateCsvReport, generateExcelReport, generatePdfReportBuffer } from '../services/reportService.js';

function slugifyName(name) {
  return (
    String(name || 'project')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 32) || 'project'
  );
}

export function createReportsRouter(db) {
  const router = Router();

  router.get('/', async (req, res) => {
    const { type = 'complete', date, month, floor_id } = req.query;
    const report = await buildReportData(db, { projectId: req.projectId, type, date, month, floor_id });
    res.json(report);
  });

  router.get('/export/pdf', async (req, res) => {
    try {
      const { type = 'complete', date, month, floor_id } = req.query;
      const report = await buildReportData(db, { projectId: req.projectId, type, date, month, floor_id });
      const pdfBuffer = await generatePdfReportBuffer(report);
      const code = slugifyName(report.project.project_code || report.project.project_name);
      const filename = `${code}_${type}_report_${new Date().toISOString().slice(0, 10)}.pdf`;
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.send(pdfBuffer);
    } catch (err) {
      res.status(500).json({ error: `Failed to generate PDF report: ${err.message}` });
    }
  });

  router.get('/export/excel', requireFinanceAccess, async (req, res) => {
    try {
      const { type = 'complete', date, month, floor_id } = req.query;
      const report = await buildReportData(db, { projectId: req.projectId, type, date, month, floor_id });
      const excelBuffer = await generateExcelReport(report);
      const code = slugifyName(report.project.project_code || report.project.project_name);
      const filename = `${code}_${type}_report_${new Date().toISOString().slice(0, 10)}.xlsx`;
      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      );
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.send(Buffer.from(excelBuffer));
    } catch (err) {
      res.status(500).json({ error: `Failed to generate Excel report: ${err.message}` });
    }
  });

  router.get('/export/csv', requireFinanceAccess, async (req, res) => {
    try {
      const { type = 'complete', date, month, floor_id } = req.query;
      const report = await buildReportData(db, { projectId: req.projectId, type, date, month, floor_id });
      const csv = generateCsvReport(report);
      const code = slugifyName(report.project.project_code || report.project.project_name);
      const filename = `${code}_${type}_report_${new Date().toISOString().slice(0, 10)}.csv`;
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.send(csv);
    } catch (err) {
      res.status(500).json({ error: `Failed to generate CSV report: ${err.message}` });
    }
  });

  return router;
}
