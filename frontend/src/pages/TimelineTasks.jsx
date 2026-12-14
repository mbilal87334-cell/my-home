import { useEffect, useState, useCallback, useMemo } from 'react';
import { CalendarClock, Plus, CheckCircle2, Trash2, AlertTriangle, Play, PauseCircle } from 'lucide-react';
import { api } from '../services/api';
import { formatDateDisplay } from '../utils/format';
import { useLabel } from '../i18n/translations';
import ConfirmModal from '../components/ConfirmModal';
import { PageHeader, SectionCard, StatTile, StatusBadge, Button, FormField, Modal, EmptyState } from '../components/ui';

export default function TimelineTasks({ floors = [], stages = [], lang, readOnly = false }) {
  const L = useLabel(lang);
  const [tasks, setTasks] = useState([]);
  const [summary, setSummary] = useState({});
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errMsg, setErrMsg] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);

  const today = new Date().toISOString().slice(0, 10);
  const nextWeek = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);

  const [form, setForm] = useState({
    title: '',
    description: '',
    floor_id: '',
    stage_id: '',
    assignee_name: '',
    priority: 'Medium',
    status: 'Pending',
    start_date: today,
    due_date: nextWeek,
    progress_pct: 0,
  });

  const loadTasks = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getTasks(statusFilter ? { status: statusFilter } : {});
      setTasks(res.tasks || []);
      setSummary(res.summary || {});
    } catch (err) {
      setErrMsg(err.message);
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    loadTasks();
  }, [loadTasks]);

  const timelineBounds = useMemo(() => {
    if (tasks.length === 0) return { minMs: Date.now(), spanMs: 1 };
    const starts = tasks.map((t) => new Date(t.start_date || today).getTime());
    const ends = tasks.map((t) => new Date(t.due_date || today).getTime());
    const minMs = Math.min(...starts);
    const maxMs = Math.max(...ends, minMs + 86400000);
    return { minMs, spanMs: Math.max(86400000, maxMs - minMs) };
  }, [tasks, today]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setErrMsg('');
    try {
      await api.createTask({
        ...form,
        floor_id: form.floor_id || null,
        stage_id: form.stage_id || null,
        progress_pct: Number(form.progress_pct || 0),
      });
      setModalOpen(false);
      setForm({
        title: '',
        description: '',
        floor_id: '',
        stage_id: '',
        assignee_name: '',
        priority: 'Medium',
        status: 'Pending',
        start_date: today,
        due_date: nextWeek,
        progress_pct: 0,
      });
      await loadTasks();
    } catch (err) {
      setErrMsg(err.message);
    } finally {
      setSaving(false);
    }
  };

  const quickUpdateStatus = async (task, nextStatus) => {
    await api.updateTask(task.id, {
      status: nextStatus,
      progress_pct: nextStatus === 'Completed' ? 100 : nextStatus === 'In Progress' ? Math.max(25, Number(task.progress_pct || 0)) : task.progress_pct,
    });
    await loadTasks();
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={L('Schedule & Milestone Control', 'கால அட்டவணை & மைல்கல்')}
        title={L('Project Timeline & Tasks', 'திட்ட கால அட்டவணை & பணிகள்')}
        subtitle={L(
          'Schedule floor milestones, track start-to-due timeline bars, assign crews, and catch overdue items early.',
          'தள வாரியான பணிகள், கால அட்டவணை மற்றும் தாமதமாகும் பணிகளை கண்காணிக்கவும்.'
        )}
        actions={
          !readOnly && (
            <Button size="sm" variant="gold" onClick={() => setModalOpen(true)}>
              <Plus className="h-4 w-4" /> Add Construction Task
            </Button>
          )
        }
      />

      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <StatTile label="Total Tasks" value={summary.total || 0} />
        <StatTile label="Completed" value={summary.completed || 0} tone="green" />
        <StatTile label="In Progress" value={summary.in_progress || 0} tone="blue" />
        <StatTile label="Blocked" value={summary.blocked || 0} tone="amber" />
        <StatTile label="Overdue" value={summary.overdue || 0} tone={summary.overdue > 0 ? 'red' : 'green'} />
      </div>

      {/* Filter Pills */}
      <div className="inline-flex flex-wrap rounded-xl bg-white p-1 border border-black/[0.06] shadow-xs">
        {['', 'Pending', 'In Progress', 'Blocked', 'Completed'].map((st) => (
          <button
            key={st || 'all'}
            type="button"
            onClick={() => setStatusFilter(st)}
            className={`rounded-lg px-3.5 py-2 text-xs font-medium transition ${
              statusFilter === st ? 'bg-[#0B162C] text-[#F3D88B]' : 'text-[#5A657D]'
            }`}
          >
            {st || 'All Tasks'}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="erp-card p-10 text-center text-sm text-[#5A657D]">Loading project timeline...</div>
      ) : tasks.length === 0 ? (
        <SectionCard>
          <EmptyState
            icon={CalendarClock}
            title="No construction tasks scheduled yet"
            description="Add foundation, column, slab shuttering, electrical, plumbing, and finishing tasks to visualize your project timeline."
            action={
              !readOnly && (
                <Button size="sm" onClick={() => setModalOpen(true)}>
                  <Plus className="h-4 w-4" /> Create First Task
                </Button>
              )
            }
          />
        </SectionCard>
      ) : (
        <div className="space-y-5">
          {/* Visual Timeline Gantt Strip */}
          <SectionCard title="Visual Project Gantt Timeline" subtitle="Relative schedule span across scheduled tasks">
            <div className="space-y-3 overflow-x-auto">
              {tasks.map((t) => {
                const startMs = new Date(t.start_date).getTime();
                const endMs = Math.max(startMs + 86400000, new Date(t.due_date).getTime());
                const leftPct = Math.max(0, Math.min(92, ((startMs - timelineBounds.minMs) / timelineBounds.spanMs) * 100));
                const widthPct = Math.max(6, Math.min(100 - leftPct, ((endMs - startMs) / timelineBounds.spanMs) * 100));
                const barTone =
                  t.status === 'Completed'
                    ? 'bg-emerald-600'
                    : t.is_overdue || t.status === 'Blocked'
                    ? 'bg-red-600'
                    : 'bg-gradient-to-r from-[#0B162C] to-[#C8A24D]';

                return (
                  <div key={t.id} className="grid grid-cols-1 md:grid-cols-12 items-center gap-2 text-xs">
                    <div className="md:col-span-4 min-w-0">
                      <p className="font-semibold text-[#0B162C] truncate">{t.title}</p>
                      <p className="text-[10.5px] text-[#64748B]">
                        {t.floor_name_en || 'Whole Project'} • {formatDateDisplay(t.start_date)} → {formatDateDisplay(t.due_date)}
                      </p>
                    </div>
                    <div className="md:col-span-8 relative h-7 rounded-lg bg-[#F4F6FA] border border-[#0B162C]/[0.06] overflow-hidden">
                      <div
                        className={`absolute top-1 bottom-1 rounded-md ${barTone} text-[10px] font-bold text-white flex items-center px-2 shadow-xs transition-all`}
                        style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                      >
                        <span className="truncate">{t.progress_pct}%</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </SectionCard>

          {/* Task Action Cards */}
          <SectionCard title="Task Tracker & Milestones" noPadding>
            <div className="divide-y divide-[#E5E9F0]">
              {tasks.map((t) => (
                <div key={t.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-[#0B162C]">{t.title}</span>
                      <StatusBadge status={t.is_overdue ? 'Overdue' : t.status}>
                        {t.is_overdue ? 'Overdue' : t.status}
                      </StatusBadge>
                      <span className="rounded-md bg-[#FBF7EC] border border-[#C8A24D]/35 px-2 py-0.5 text-[10.5px] font-semibold text-[#8C6D1F]">
                        {t.priority}
                      </span>
                    </div>
                    {t.description && <p className="text-xs text-[#5A657D]">{t.description}</p>}
                    <p className="text-[11px] text-[#64748B]">
                      {t.floor_name_en || 'Common'} {t.stage_name_en ? `• ${t.stage_name_en}` : ''}{' '}
                      {t.assignee_name ? `• Assigned: ${t.assignee_name}` : ''} • Due {formatDateDisplay(t.due_date)}
                    </p>
                  </div>

                  {!readOnly && (
                    <div className="flex items-center gap-1.5 shrink-0">
                      {t.status !== 'In Progress' && t.status !== 'Completed' && (
                        <button
                          type="button"
                          onClick={() => quickUpdateStatus(t, 'In Progress')}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#D5DAE4] bg-white px-2.5 py-1.5 text-xs font-medium text-[#0B162C] hover:bg-[#F4F6FA]"
                        >
                          <Play className="h-3.5 w-3.5 text-[#0B162C]" /> Start
                        </button>
                      )}
                      {t.status !== 'Completed' && (
                        <button
                          type="button"
                          onClick={() => quickUpdateStatus(t, 'Completed')}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" /> Complete
                        </button>
                      )}
                      {t.status !== 'Blocked' && t.status !== 'Completed' && (
                        <button
                          type="button"
                          onClick={() => quickUpdateStatus(t, 'Blocked')}
                          className="rounded-lg p-1.5 text-amber-600 hover:bg-amber-50"
                          title="Mark Blocked"
                        >
                          <PauseCircle className="h-4 w-4" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(t)}
                        className="rounded-lg p-1.5 text-red-600 hover:bg-red-50"
                        title="Delete task"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </SectionCard>
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Schedule Construction Task"
        maxWidth="max-w-lg"
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit" form="task-form" disabled={saving}>
              {saving ? 'Saving...' : 'Save Task'}
            </Button>
          </>
        }
      >
        {errMsg && (
          <div className="mb-3 rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700 flex items-center gap-1.5">
            <AlertTriangle className="h-4 w-4 shrink-0" /> {errMsg}
          </div>
        )}
        <form id="task-form" onSubmit={handleSubmit} className="space-y-4">
          <FormField label="Task Title" required>
            <input
              type="text"
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              className="apple-input"
              placeholder="e.g. First Floor Roof Shuttering & Steel Binding"
            />
          </FormField>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Floor">
              <select
                value={form.floor_id}
                onChange={(e) => setForm({ ...form, floor_id: e.target.value })}
                className="apple-input"
              >
                <option value="">Whole Project</option>
                {floors.map((f) => (
                  <option key={f.id} value={f.id}>{f.name_en}</option>
                ))}
              </select>
            </FormField>
            <FormField label="Construction Stage">
              <select
                value={form.stage_id}
                onChange={(e) => setForm({ ...form, stage_id: e.target.value })}
                className="apple-input"
              >
                <option value="">General Milestone</option>
                {stages.map((s) => (
                  <option key={s.id} value={s.id}>{s.name_en}</option>
                ))}
              </select>
            </FormField>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Start Date" required>
              <input
                type="date"
                required
                value={form.start_date}
                onChange={(e) => setForm({ ...form, start_date: e.target.value })}
                className="apple-input"
              />
            </FormField>
            <FormField label="Due Date" required>
              <input
                type="date"
                required
                value={form.due_date}
                onChange={(e) => setForm({ ...form, due_date: e.target.value })}
                className="apple-input"
              />
            </FormField>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Priority">
              <select
                value={form.priority}
                onChange={(e) => setForm({ ...form, priority: e.target.value })}
                className="apple-input"
              >
                <option value="Low">Low</option>
                <option value="Medium">Medium</option>
                <option value="High">High</option>
                <option value="Critical">Critical</option>
              </select>
            </FormField>
            <FormField label="Assigned Crew / Contractor">
              <input
                type="text"
                value={form.assignee_name}
                onChange={(e) => setForm({ ...form, assignee_name: e.target.value })}
                className="apple-input"
                placeholder="e.g. Raja Centring Team"
              />
            </FormField>
          </div>

          <FormField label="Task Scope Notes">
            <textarea
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="apple-input"
              placeholder="Technical details, concrete grade, curing plan..."
            />
          </FormField>
        </form>
      </Modal>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Scheduled Task?"
        message={`Remove "${deleteTarget?.title}" from timeline?`}
        onClose={() => setDeleteTarget(null)}
        onConfirm={async () => {
          await api.deleteTask(deleteTarget.id);
          setDeleteTarget(null);
          await loadTasks();
        }}
      />
    </div>
  );
}
