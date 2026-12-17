import { useEffect, useState, useCallback, useMemo } from 'react';
import { CalendarDays, Plus, AlertTriangle, CheckCircle2, Trash2, Clock } from 'lucide-react';
import { api } from '../services/api';
import { formatINR, formatDateDisplay, todayISO } from '../utils/format';
import { useLabel } from '../i18n/translations';
import ConfirmModal from '../components/ConfirmModal';
import { Button, EmptyState, FormField, Modal, PageHeader, SectionCard, StatTile } from '../components/ui';

const REMINDER_TYPES = [
  'Work Schedule',
  'Material Purchase',
  'Worker Payment',
  'Supplier Payment',
  'Milestone',
  'Custom',
];

export default function CalendarReminders({ lang, userRole, onNavigate }) {
  const L = useLabel(lang);
  const canWrite = ['SUPER_ADMIN', 'PROJECT_ADMIN', 'ENGINEER', 'ACCOUNTANT', 'admin'].includes(userRole);
  const [reminders, setReminders] = useState([]);
  const [autoEvents, setAutoEvents] = useState({ supplier_dues: [], worker_dues: [], low_stock_materials: [], upcoming_tasks: [] });
  const [overdueAlerts, setOverdueAlerts] = useState([]);
  const [summary, setSummary] = useState({ total_reminders: 0, pending_reminders: 0, overdue_count: 0, total_due_amount: 0 });
  const [loading, setLoading] = useState(true);
  const [errMsg, setErrMsg] = useState('');

  const [monthCursor, setMonthCursor] = useState(todayISO().slice(0, 7));
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [form, setForm] = useState({
    title: '',
    reminder_type: 'Work Schedule',
    reminder_date: todayISO(),
    amount: '',
    related_entity: '',
    notes: '',
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrMsg('');
    try {
      const res = await api.getReminders();
      setReminders(res.reminders || []);
      setAutoEvents(res.auto_events || { supplier_dues: [], worker_dues: [], low_stock_materials: [], upcoming_tasks: [] });
      setOverdueAlerts(res.overdue_alerts || []);
      setSummary(res.summary || { total_reminders: 0, pending_reminders: 0, overdue_count: 0, total_due_amount: 0 });
    } catch (err) {
      setErrMsg(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const calendarCells = useMemo(() => {
    const [yStr, mStr] = monthCursor.split('-');
    const year = Number(yStr);
    const month = Number(mStr) - 1;
    const first = new Date(year, month, 1);
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const startPad = first.getDay();

    const eventMap = new Map();
    const pushEvt = (dt, evt) => {
      if (!dt || !dt.startsWith(monthCursor)) return;
      if (!eventMap.has(dt)) eventMap.set(dt, []);
      eventMap.get(dt).push(evt);
    };

    for (const r of reminders) {
      pushEvt(r.reminder_date, { label: r.title, kind: r.status === 'Completed' ? 'done' : 'reminder' });
    }
    for (const t of autoEvents.upcoming_tasks || []) {
      pushEvt(t.due_date, { label: `Task: ${t.title}`, kind: 'task' });
    }
    for (const d of autoEvents.supplier_dues || []) {
      pushEvt(d.expense_date, { label: `Due: ${d.supplier_name || d.item_name}`, kind: 'due' });
    }

    const cells = [];
    for (let i = 0; i < startPad; i++) cells.push(null);
    for (let day = 1; day <= daysInMonth; day++) {
      const dateStr = `${monthCursor}-${String(day).padStart(2, '0')}`;
      cells.push({ day, dateStr, events: eventMap.get(dateStr) || [] });
    }
    return cells;
  }, [monthCursor, reminders, autoEvents]);

  const handleSave = async (e) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setErrMsg('');
    try {
      await api.createReminder({
        ...form,
        amount: Number(form.amount || 0),
      });
      setModalOpen(false);
      setForm({
        title: '',
        reminder_type: 'Work Schedule',
        reminder_date: todayISO(),
        amount: '',
        related_entity: '',
        notes: '',
      });
      await loadData();
    } catch (err) {
      setErrMsg(err.message);
    } finally {
      setSaving(false);
    }
  };

  const toggleStatus = async (r) => {
    const next = r.status === 'Completed' ? 'Pending' : 'Completed';
    await api.updateReminder(r.id, { status: next });
    await loadData();
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={L('Schedule & Alerts', 'அட்டவணை & எச்சரிக்கைகள்')}
        title={L('Smart Calendar & Reminders', 'நாள்காட்டி & நினைவூட்டல்கள்')}
        subtitle={L(
          'Construction schedules, material purchase dates, worker/supplier payment reminders & live overdue dues.',
          'கட்டுமான பணி திட்டம், பொருள் வாங்கும் தேதி, கூலி & சப்ளையர் கட்டண நினைவூட்டல்கள்.'
        )}
        actions={
          <>
            <input
              type="month"
              value={monthCursor}
              onChange={(e) => setMonthCursor(e.target.value)}
              className="apple-input !w-auto text-xs"
            />
            {canWrite && (
              <Button onClick={() => setModalOpen(true)}>
                <Plus className="h-4 w-4" />
                {L('Add Reminder', 'நினைவூட்டல் சேர்')}
              </Button>
            )}
          </>
        }
      />

      {errMsg && (
        <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs text-red-700">{errMsg}</div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatTile label="Pending Reminders" value={summary.pending_reminders} tone="blue" />
        <StatTile label="Overdue Alerts" value={summary.overdue_count} tone="red" />
        <StatTile label="Total Pending Dues" value={formatINR(summary.total_due_amount)} tone="amber" />
        <StatTile label="Low Stock Materials" value={(autoEvents.low_stock_materials || []).length} tone="purple" />
      </div>

      {/* Overdue Payment Alerts */}
      {overdueAlerts.length > 0 && (
        <SectionCard
          title={L('Live Payment & Overdue Alerts', 'நிலுவை & காலாவதி எச்சரிக்கைகள்')}
          subtitle="Calculated directly from unpaid supplier bills, worker wage balances, and overdue reminders"
        >
          <div className="divide-y divide-black/[0.06] max-h-72 overflow-y-auto">
            {overdueAlerts.slice(0, 12).map((a, idx) => (
              <div key={`${a.source}-${a.source_id}-${idx}`} className="py-2.5 flex items-center justify-between gap-3">
                <div className="flex items-start gap-2.5 min-w-0">
                  <AlertTriangle className={`h-4 w-4 mt-0.5 shrink-0 ${a.is_overdue ? 'text-red-600' : 'text-amber-600'}`} />
                  <div className="min-w-0">
                    <p className="text-xs sm:text-sm font-semibold text-[#0B162C] truncate">{a.title}</p>
                    <p className="text-[11px] text-[#6E6E73] truncate">
                      {a.subtitle} • {formatDateDisplay(a.due_date)}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {a.amount > 0 && (
                    <span className="text-xs font-bold tabular-nums text-red-600">{formatINR(a.amount)}</span>
                  )}
                  {onNavigate && a.tab !== 'calendar' && (
                    <Button size="sm" variant="secondary" onClick={() => onNavigate(a.tab)}>
                      Pay
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </SectionCard>
      )}

      {/* Monthly Calendar Grid */}
      <SectionCard title={L(`Schedule Calendar (${monthCursor})`, `மாதாந்திர நாள்காட்டி (${monthCursor})`)}>
        <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] font-bold text-[#6E6E73] pb-2">
          {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
            <div key={d}>{d}</div>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-1.5">
          {calendarCells.map((cell, i) =>
            !cell ? (
              <div key={`pad-${i}`} className="min-h-[68px] rounded-xl bg-black/[0.02]" />
            ) : (
              <div
                key={cell.dateStr}
                className={`min-h-[68px] rounded-xl border p-1.5 text-left ${
                  cell.dateStr === todayISO()
                    ? 'border-[#C8A24D] bg-[#FBF7EC]/60'
                    : 'border-black/[0.07] bg-white'
                }`}
              >
                <div className="text-[11px] font-bold text-[#0B162C] tabular-nums">{cell.day}</div>
                <div className="mt-1 space-y-0.5">
                  {cell.events.slice(0, 2).map((ev, j) => (
                    <div
                      key={j}
                      className={`truncate rounded px-1 py-0.5 text-[9.5px] font-medium ${
                        ev.kind === 'due'
                          ? 'bg-red-50 text-red-700'
                          : ev.kind === 'task'
                            ? 'bg-blue-50 text-[#0071E3]'
                            : ev.kind === 'done'
                              ? 'bg-emerald-50 text-emerald-700 line-through'
                              : 'bg-amber-50 text-amber-800'
                      }`}
                      title={ev.label}
                    >
                      {ev.label}
                    </div>
                  ))}
                  {cell.events.length > 2 && (
                    <div className="text-[9px] text-[#6E6E73] pl-1">+{cell.events.length - 2} more</div>
                  )}
                </div>
              </div>
            )
          )}
        </div>
      </SectionCard>

      {/* Custom Reminders List */}
      <SectionCard title={L('Construction Reminders', 'கட்டுமான நினைவூட்டல்கள்')}>
        {loading ? (
          <div className="py-8 text-center text-sm text-[#6E6E73]">Loading reminders...</div>
        ) : reminders.length === 0 ? (
          <EmptyState
            icon={CalendarDays}
            title="No custom reminders added"
            description="Schedule material purchase dates, contractor payments, slab curing dates, or municipal inspections."
            action={canWrite ? <Button size="sm" onClick={() => setModalOpen(true)}>+ Add Reminder</Button> : null}
          />
        ) : (
          <div className="divide-y divide-black/[0.06]">
            {reminders.map((r) => (
              <div key={r.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-start gap-2.5 min-w-0">
                  <button
                    type="button"
                    disabled={!canWrite}
                    onClick={() => toggleStatus(r)}
                    className={`mt-0.5 rounded-full p-1 transition ${
                      r.status === 'Completed' ? 'text-emerald-600' : 'text-[#86868B] hover:text-[#0071E3]'
                    }`}
                  >
                    {r.status === 'Completed' ? <CheckCircle2 className="h-4.5 w-4.5" /> : <Clock className="h-4.5 w-4.5" />}
                  </button>
                  <div className="min-w-0">
                    <p className={`text-sm font-semibold ${r.status === 'Completed' ? 'line-through text-[#86868B]' : 'text-[#0B162C]'}`}>
                      {r.title}
                    </p>
                    <p className="text-xs text-[#6E6E73]">
                      {r.reminder_type} • {formatDateDisplay(r.reminder_date)}
                      {r.related_entity ? ` • ${r.related_entity}` : ''}
                    </p>
                    {r.notes && <p className="text-xs text-[#86868B] mt-0.5">{r.notes}</p>}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {Number(r.amount) > 0 && (
                    <span className="text-xs font-bold tabular-nums text-[#0B162C]">{formatINR(r.amount)}</span>
                  )}
                  {canWrite && (
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(r)}
                      className="rounded-lg p-1.5 text-red-600 hover:bg-red-50"
                      title="Delete reminder"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </SectionCard>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Add Construction Reminder"
        maxWidth="max-w-lg"
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit" form="reminder-form" disabled={saving}>
              {saving ? 'Saving...' : 'Save Reminder'}
            </Button>
          </>
        }
      >
        <form id="reminder-form" onSubmit={handleSave} className="space-y-4">
          <FormField label="Reminder Title" required>
            <input
              type="text"
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              className="apple-input"
              placeholder="e.g. Order 50 bags Ultratech Cement for 1st floor lintel"
            />
          </FormField>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Type">
              <select
                value={form.reminder_type}
                onChange={(e) => setForm({ ...form, reminder_type: e.target.value })}
                className="apple-input"
              >
                {REMINDER_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </FormField>
            <FormField label="Date" required>
              <input
                type="date"
                required
                value={form.reminder_date}
                onChange={(e) => setForm({ ...form, reminder_date: e.target.value })}
                className="apple-input"
              />
            </FormField>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Expected Amount (₹)">
              <input
                type="number"
                min="0"
                step="any"
                value={form.amount}
                onChange={(e) => setForm({ ...form, amount: e.target.value })}
                className="apple-input"
              />
            </FormField>
            <FormField label="Worker / Supplier / Stage">
              <input
                type="text"
                value={form.related_entity}
                onChange={(e) => setForm({ ...form, related_entity: e.target.value })}
                className="apple-input"
              />
            </FormField>
          </div>
          <FormField label="Notes">
            <textarea
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              className="apple-input"
            />
          </FormField>
        </form>
      </Modal>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Reminder?"
        message={deleteTarget ? `Remove reminder "${deleteTarget.title}"?` : ''}
        onConfirm={async () => {
          await api.deleteReminder(deleteTarget.id);
          setDeleteTarget(null);
          await loadData();
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
