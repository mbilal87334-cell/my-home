import { useEffect, useState, useCallback } from 'react';
import { Globe2, ArrowRight, RefreshCw, AlertTriangle } from 'lucide-react';
import { api } from '../services/api';
import { formatINR } from '../utils/format';
import { useLabel } from '../i18n/translations';
import ProjectPhoto from '../components/ProjectPhoto';
import { PageHeader, SectionCard, StatTile, StatusBadge, Button } from '../components/ui';

export default function Overview({ lang, onSelectProject, onManageProjects }) {
  const L = useLabel(lang);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.getProjectsOverview();
      setData(res);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  if (loading || !data) {
    return (
      <div className="erp-card p-10 text-center text-sm text-[#86868B]">
        {error ? <span className="text-red-600">{error}</span> : 'Loading portfolio overview...'}
      </div>
    );
  }

  const { totals, projects } = data;
  const maxProjectAmount = Math.max(
    ...projects.map((p) => Math.max(Number(p.kpis.total_budget || 0), Number(p.kpis.total_amount_spent || 0))),
    1
  );

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={L('Consolidated Portfolio Analytics', 'ஒட்டுமொத்த திட்ட பகுப்பாய்வு')}
        title={L('All Projects Overview', 'அனைத்து திட்டங்களின் சுருக்கம்')}
        subtitle={L(
          'Read-only consolidated metrics across all house projects. Individual house ledgers remain strictly isolated.',
          'அனைத்து வீடுகளின் மொத்த பட்ஜெட் மற்றும் செலவு ஒப்பீடு (தனித்தனி கணக்குகள் பாதுகாக்கப்படுகின்றன).'
        )}
        actions={
          <>
            <Button variant="secondary" size="sm" onClick={loadOverview}>
              <RefreshCw className="h-3.5 w-3.5" /> Refresh
            </Button>
            <Button variant="primary" size="sm" onClick={onManageProjects}>
              Manage Houses
            </Button>
          </>
        }
      />

      <div className="rounded-xl bg-blue-50/70 border border-blue-200 px-4 py-2.5 text-xs text-blue-900 flex items-center gap-2">
        <Globe2 className="h-4 w-4 text-[#0071E3] shrink-0" />
        <span>
          Consolidated Overview Mode — totals below aggregate non-archived projects. Opening any house switches into its completely independent ERP workspace.
        </span>
      </div>

      {/* Required 7 Consolidated KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-3">
        <StatTile label="Total Houses" value={totals.total_projects} />
        <StatTile label="Combined Budget" value={formatINR(totals.total_combined_budget)} tone="blue" />
        <StatTile label="Combined Spent" value={formatINR(totals.total_combined_spent)} tone="purple" />
        <StatTile label="Remaining Budget" value={formatINR(totals.total_combined_remaining)} tone="green" />
        <StatTile label="Active Projects" value={totals.active_projects} tone="blue" />
        <StatTile label="Completed" value={totals.completed_projects} tone="green" />
        <StatTile label="Over Budget" value={totals.over_budget_projects} tone={totals.over_budget_projects > 0 ? 'red' : 'default'} />
      </div>

      {/* Project-wise Budget vs Actual Visual Comparison */}
      <SectionCard title="Project-wise Budget vs Actual Spending" subtitle="Visual comparison across all construction projects">
        <div className="space-y-4">
          {projects.map((p) => {
            const bPct = Math.min(100, (Number(p.kpis.total_budget || 0) / maxProjectAmount) * 100);
            const sPct = Math.min(100, (Number(p.kpis.total_amount_spent || 0) / maxProjectAmount) * 100);
            return (
              <div key={p.id} className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-mono text-[10.5px] font-bold rounded bg-[#F5F5F7] px-1.5 py-0.5 text-[#424245]">
                      {p.project_code}
                    </span>
                    <span className="font-semibold text-[#1D1D1F] truncate">{p.project_name}</span>
                    {p.kpis.is_over_budget && (
                      <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-red-600">
                        <AlertTriangle className="h-3 w-3" /> Over Budget
                      </span>
                    )}
                  </div>
                  <div className="tabular-nums text-[#6E6E73]">
                    Spent <strong className="text-[#1D1D1F]">{formatINR(p.kpis.total_amount_spent)}</strong> /{' '}
                    {formatINR(p.kpis.total_budget)} ({p.kpis.budget_used_pct}%)
                  </div>
                </div>
                <div className="space-y-1">
                  <div className="h-2 rounded-full bg-[#E5E5EA] overflow-hidden" title="Allocated Budget Scale">
                    <div className="h-full rounded-full bg-[#D1D1D6]" style={{ width: `${bPct}%` }} />
                  </div>
                  <div className="h-2 rounded-full bg-[#F5F5F7] overflow-hidden" title="Actual Spent">
                    <div
                      className={`h-full rounded-full ${p.kpis.is_over_budget ? 'bg-[#FF3B30]' : 'bg-[#0071E3]'}`}
                      style={{ width: `${sPct}%` }}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </SectionCard>

      {/* Project Comparison Table */}
      <SectionCard title="House-by-House Financial Matrix" subtitle="Click any house to enter its isolated ERP dashboard" noPadding>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#E5E5EA] bg-[#F5F5F7]/70 uppercase text-[#6E6E73]">
                <th className="py-3 px-4">House Project</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Budget</th>
                <th className="py-3 px-4 text-right">Spent</th>
                <th className="py-3 px-4 text-right">Paid</th>
                <th className="py-3 px-4 text-right">Pending</th>
                <th className="py-3 px-4 text-right">Remaining</th>
                <th className="py-3 px-4 text-right">Open</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F2F2F7] tabular-nums">
              {projects.map((p) => (
                <tr key={p.id} className="hover:bg-[#F5F5F7]/40 transition">
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-2.5">
                      <ProjectPhoto project={p} className="h-8 w-8 rounded-lg" iconClass="h-4 w-4" />
                      <div>
                        <div className="font-semibold text-[#1D1D1F]">{p.project_name}</div>
                        <div className="text-[10.5px] text-[#6E6E73]">
                          {p.project_code} • {p.city || p.location || p.construction_type}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="py-3 px-4">
                    <StatusBadge
                      status={p.is_archived ? 'partial' : p.status === 'Completed' ? 'paid' : p.kpis.is_over_budget ? 'unpaid' : 'info'}
                    >
                      {p.is_archived ? 'Archived' : p.status}
                    </StatusBadge>
                  </td>
                  <td className="py-3 px-4 text-right font-medium">{formatINR(p.kpis.total_budget)}</td>
                  <td className="py-3 px-4 text-right font-semibold text-[#0071E3]">{formatINR(p.kpis.total_amount_spent)}</td>
                  <td className="py-3 px-4 text-right text-emerald-700">{formatINR(p.kpis.total_paid)}</td>
                  <td className="py-3 px-4 text-right text-red-600">{formatINR(p.kpis.pending_payments)}</td>
                  <td className={`py-3 px-4 text-right font-semibold ${p.kpis.remaining_budget < 0 ? 'text-red-600' : 'text-emerald-700'}`}>
                    {formatINR(p.kpis.remaining_budget)}
                  </td>
                  <td className="py-3 px-4 text-right">
                    <Button size="sm" variant="secondary" onClick={() => onSelectProject(p.id, true)}>
                      Open <ArrowRight className="h-3.5 w-3.5" />
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>
    </div>
  );
}
