import { Router } from 'express';
import { buildReportData, generateExcelReport, generatePdfReportBuffer } from '../services/reportService.js';

export function createReportsRouter(db) {
  const router = Router();

  router.get('/', async (req, res) => {
    const { type = 'complete', date, month, floor_id } = req.query;
    const report = await buildReportData(db, { type, date, month, floor_id });
    res.json(report);
  });

  router.get('/export/pdf', async (req, res) => {
    try {
      const { type = 'complete', date, month, floor_id } = req.query;
      const report = await buildReportData(db, { type, date, month, floor_id });
      const pdfBuffer = await generatePdfReportBuffer(report);
      const filename = `dream_home_${type}_report_${new Date().toISOString().slice(0, 10)}.pdf`;
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.send(pdfBuffer);
    } catch (err) {
      res.status(500).json({ error: `Failed to generate PDF report: ${err.message}` });
    }
  });

  router.get('/export/excel', async (req, res) => {
    try {
      const { type = 'complete', date, month, floor_id } = req.query;
      const report = await buildReportData(db, { type, date, month, floor_id });
      const excelBuffer = await generateExcelReport(report);
      const filename = `dream_home_${type}_report_${new Date().toISOString().slice(0, 10)}.xlsx`;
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

  return router;
}
