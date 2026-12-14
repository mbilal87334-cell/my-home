import { Router } from 'express';
import { writeAuditLog } from '../db/database.js';
import { requireStaffPortal } from '../middleware/auth.js';
import { getDashboardSummary } from '../services/financeService.js';
import { runFinancialAdvisor } from '../services/advisorService.js';
import {
  dispatchWhatsappMessage,
  isWhatsappCloudConfigured,
  normalizeWhatsappPhone,
} from '../services/whatsappService.js';

function inr(n) {
  return `₹${Math.round(Number(n || 0)).toLocaleString('en-IN')}`;
}

export function createWhatsappRouter(db) {
  const router = Router();

  router.get('/', requireStaffPortal, async (req, res) => {
    const pid = req.projectId;
    const [logs, summary, advisor, projectRow] = await Promise.all([
      db.all(
        `SELECT w.*, u.full_name AS sender_name
         FROM whatsapp_logs w
         LEFT JOIN users u ON u.id = w.created_by
         WHERE w.project_id = $1
         ORDER BY w.created_at DESC, w.id DESC
         LIMIT 60`,
        [pid]
      ),
      getDashboardSummary(db, null, pid),
      runFinancialAdvisor(db, pid),
      db.get('SELECT id, project_name, project_code, owner_name, owner_phone, whatsapp_number, whatsapp_alerts_enabled FROM projects WHERE id = $1', [pid]),
    ]);

    const { kpis, project, floor_breakdown } = summary;
    const warningsCount = (advisor.budget_overrun_warnings || []).length;

    const templates = [
      {
        id: 'budget_summary',
        title: 'Owner Daily Progress & Budget Summary',
        event_type: 'progress',
        body: [
          `🏗️ *${project.project_name}* (${project.project_code})`,
          `📊 Progress: *${kpis.construction_progress_pct}%* completed`,
          `💰 Budget: ${inr(kpis.total_budget)}`,
          `💸 Actual Spent: ${inr(kpis.total_amount_spent)} (${kpis.budget_used_pct}%)`,
          `✅ Paid: ${inr(kpis.total_paid)} | ⏳ Pending: ${inr(kpis.pending_payments)}`,
          `🏦 Remaining Budget: *${inr(kpis.remaining_budget)}*`,
          '',
          '*Floor-wise Breakdown:*',
          ...floor_breakdown.map(
            (f) => `• ${f.name_en}: ${inr(f.total_expenses)} / ${inr(f.budget_allocation)}`
          ),
        ].join('\n'),
      },
      {
        id: 'pending_dues',
        title: 'Pending Bills & Labour Balance Alert',
        event_type: 'payment',
        body: [
          `⏳ *Payment Status — ${project.project_name}*`,
          `Total Pending Dues: *${inr(kpis.pending_payments)}*`,
          `• Partial/Unpaid Bills: ${inr((kpis.partial_pending_amount || 0) + (kpis.unpaid_amount || 0))}`,
          `• Worker Balance Due: ${inr(kpis.labour_pending_balance)}`,
          warningsCount > 0 ? `⚠️ Budget Alerts Active: ${warningsCount}` : '✅ Within Floor & Budget Limits',
        ].join('\n'),
      },
      {
        id: 'overrun_warning',
        title: 'Smart Budget Forecast & Overrun Alert',
        event_type: 'budget_alert',
        body: [
          `⚠️ *Smart Budget Alert — ${project.project_name}*`,
          `Actual Spent: ${inr(kpis.total_amount_spent)} (${kpis.budget_used_pct}% used)`,
          advisor.estimated_future_expenses?.pace_projected_total_cost
            ? `Projected Final Cost (Pace): ${inr(advisor.estimated_future_expenses.pace_projected_total_cost)}`
            : `Est. Remaining Work Cost: ${inr(advisor.estimated_future_expenses?.benchmark_future_estimate_total || 0)}`,
          ...(advisor.budget_overrun_warnings || []).slice(0, 3).map((w) => `• ${w.title}: ${w.detail}`),
        ].join('\n'),
      },
    ];

    res.json({
      cloud_configured: isWhatsappCloudConfigured(),
      settings: {
        whatsapp_number: projectRow?.whatsapp_number || projectRow?.owner_phone || '',
        whatsapp_alerts_enabled: Boolean(projectRow?.whatsapp_alerts_enabled),
        owner_name: projectRow?.owner_name || '',
      },
      templates,
      logs,
    });
  });

  router.put('/settings', requireStaffPortal, async (req, res) => {
    const pid = req.projectId;
    const cleanPhone = req.body.whatsapp_number ? normalizeWhatsappPhone(req.body.whatsapp_number) : '';
    if (req.body.whatsapp_number && !cleanPhone) {
      return res.status(400).json({ error: 'Enter a valid 10+ digit WhatsApp phone number.' });
    }
    const enabled = Boolean(req.body.whatsapp_alerts_enabled);
    await db.run(
      'UPDATE projects SET whatsapp_number = $1, whatsapp_alerts_enabled = $2, updated_at = NOW() WHERE id = $3',
      [cleanPhone, enabled, pid]
    );
    await writeAuditLog(db, {
      userId: req.user?.id,
      projectId: pid,
      entityType: 'project',
      entityId: pid,
      action: 'UPDATE',
      summary: `Updated WhatsApp alert settings (${cleanPhone || 'unset'}, enabled=${enabled})`,
    });
    res.json({ whatsapp_number: cleanPhone, whatsapp_alerts_enabled: enabled });
  });

  router.post('/send', requireStaffPortal, async (req, res) => {
    try {
      const pid = req.projectId;
      const { recipient_name = '', recipient_phone, event_type = 'manual', message_body } = req.body;
      const result = await dispatchWhatsappMessage(db, {
        projectId: pid,
        recipientName: recipient_name,
        recipientPhone: recipient_phone,
        eventType: event_type,
        messageBody: message_body,
        userId: req.user?.id || null,
      });
      await writeAuditLog(db, {
        userId: req.user?.id,
        projectId: pid,
        entityType: 'whatsapp',
        entityId: result.log?.id || null,
        action: 'CREATE',
        summary: `WhatsApp ${result.log?.delivery_mode} (${result.log?.delivery_status}) to ${result.log?.recipient_phone}`,
      });
      res.status(201).json(result);
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  return router;
}
