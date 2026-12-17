import { useEffect, useState, useCallback } from 'react';
import { History, RefreshCw } from 'lucide-react';
import { api } from '../services/api';
import { useLabel } from '../i18n/translations';
import { Button, EmptyState, PageHeader, SectionCard } from '../components/ui';

export default function ActivityHistory({ lang }) {
  const L = useLabel(lang);
  const [logs, setLogs] = useState([]);
  const [filter, setFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [errMsg, setErrMsg] = useState('');

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setErrMsg('');
    try {
      const res = await api.getAuditLogs();
      setLogs(res.logs || []);
    } catch (err) {
      setErrMsg(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  const filtered = filter.trim()
    ? logs.filter(
        (l) =>
          String(l.summary || '').toLowerCase().includes(filter.toLowerCase()) ||
          String(l.entity_type || '').toLowerCase().includes(filter.toLowerCase()) ||
          String(l.user_name || '').toLowerCase().includes(filter.toLowerCase())
      )
    : logs;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={L('Audit Trail', 'தணிக்கை வரலாறு')}
        title={L('Activity History & Audit Log', 'செயல்பாட்டு வரலாறு')}
        subtitle={L(
          'Chronological log of all expense entries, edits, deletions, payments, uploads, and project updates.',
          'செலவுகள், திருத்தங்கள், ரசீதுகள் மற்றும் கட்டணங்களின் முழு செயல்பாட்டு பதிவு.'
        )}
        actions={
          <Button variant="secondary" size="sm" onClick={loadLogs}>
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </Button>
        }
      />

      {errMsg && (
        <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs text-red-700">{errMsg}</div>
      )}

      <SectionCard
        title={`Recorded Activities (${filtered.length})`}
        action={
          <input
            type="text"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Filter by action, module, user..."
            className="apple-input !w-56 text-xs"
          />
        }
      >
        {loading ? (
          <div className="py-10 text-center text-sm text-[#6E6E73]">Loading activity history...</div>
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={History}
            title="No matching activity entries"
            description="Actions taken across the ERP appear here with user attribution and timestamps."
          />
        ) : (
          <div className="divide-y divide-black/[0.06] max-h-[65vh] overflow-y-auto">
            {filtered.map((l) => (
              <div key={l.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${
                        l.action === 'DELETE'
                          ? 'bg-red-50 text-red-700'
                          : l.action === 'CREATE'
                            ? 'bg-emerald-50 text-emerald-700'
                            : l.action === 'BACKUP' || l.action === 'RESTORE'
                              ? 'bg-purple-50 text-purple-700'
                              : 'bg-blue-50 text-[#0071E3]'
                      }`}
                    >
                      {l.action}
                    </span>
                    <span className="text-[11px] font-semibold uppercase text-[#6E6E73]">{l.entity_type}</span>
                    <p className="text-xs sm:text-sm font-medium text-[#0B162C]">{l.summary}</p>
                  </div>
                </div>
                <div className="text-[11px] text-[#6E6E73] shrink-0 tabular-nums">
                  {l.user_name || 'System'} • {new Date(l.created_at).toLocaleString('en-IN')}
                </div>
              </div>
            ))}
          </div>
        )}
      </SectionCard>
    </div>
  );
}
