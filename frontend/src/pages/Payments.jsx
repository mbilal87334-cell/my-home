import { useEffect, useState, useCallback } from 'react';
import { CreditCard, CheckCircle2, Clock } from 'lucide-react';
import { api } from '../services/api';
import { formatINR, formatDateDisplay, todayISO } from '../utils/format';
import { useLabel } from '../i18n/translations';
import { PageHeader, SectionCard, StatTile, StatusBadge, Button, FormField, Modal, TablePagination } from '../components/ui';

export default function Payments({ lang, onDataChanged }) {
  const L = useLabel(lang);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const pageSize = 10;
  const [payModal, setPayModal] = useState(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState('UPI');
  const [payDate, setPayDate] = useState(todayISO());
  const [refNo, setRefNo] = useState('');
  const [errMsg, setErrMsg] = useState('');
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getPayments();
      setData(res);
    } catch (err) {
      setErrMsg(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSettle = async (e) => {
    e.preventDefault();
    if (!payModal || saving) return;
    setSaving(true);
    setErrMsg('');
    try {
      await api.payExpense(payModal.id, {
        amount: Number(payAmount),
        payment_method: payMethod,
        payment_date: payDate,
        reference_no: refNo,
      });
      setPayModal(null);
      await loadData();
      await onDataChanged?.();
    } catch (err) {
      setErrMsg(err.message);
    } finally {
      setSaving(false);
    }
  };

  if (loading || !data) {
    return <div className="erp-card p-10 text-center text-sm text-[#86868B]">Loading payment ledger...</div>;
  }

  const { summary, expense_payments, labour_payments, pending_expenses, pending_workers } = data;
  const combinedHistory = [
    ...expense_payments.map((p) => ({
      id: `ep-${p.id}`,
      date: p.payment_date,
      type: 'Supplier / Bill',
      title: `${p.item_name || 'Expense'} (${p.supplier_name || 'Direct'})`,
      floor: p.floor_name_en || '—',
      method: `${p.payment_method}${p.reference_no ? ` • ${p.reference_no}` : ''}`,
      amount: p.amount,
    })),
    ...labour_payments.map((t) => ({
      id: `lp-${t.id}`,
      date: t.transaction_date,
      type: t.transaction_type === 'advance' ? 'Labour Advance' : 'Labour Wage',
      title: `${t.worker_name} (${t.work_type})`,
      floor: t.floor_name_en || '—',
      method: `${t.payment_method}${t.reference_no ? ` • ${t.reference_no}` : ''}`,
      amount: t.amount,
    })),
  ].sort((a, b) => (b.date || '').localeCompare(a.date || ''));

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={L('Cashflow & Dues', 'பணம் & நிலுவை')}
        title={L('Payment Tracking & Settlements', 'கட்டண கண்காணிப்பு & நிலுவை தீர்வு')}
        subtitle={L(
          'Track all cash/UPI/bank outflows and settle pending supplier bills and worker balances.',
          'செலுத்திய பணம் மற்றும் சப்ளையர் / தொழிலாளர் நிலுவைகளை உடனுக்குடன் தீர்க்கவும்.'
        )}
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatTile label="Bill Payments Made" value={formatINR(summary.total_expense_payments)} tone="green" />
        <StatTile label="Labour Payments Made" value={formatINR(summary.total_labour_payments)} tone="green" />
        <StatTile label="Pending Supplier Bills" value={formatINR(summary.pending_expenses_total)} tone="red" />
        <StatTile label="Pending Worker Wages" value={formatINR(summary.pending_labour_total)} tone="red" />
      </div>

      {/* Pending Dues Queue */}
      <SectionCard
        title={
          <span className="inline-flex items-center gap-2">
            <Clock className="h-4 w-4 text-[#FF9500]" />
            {L('Pending Dues Ready to Settle', 'செலுத்த வேண்டிய நிலுவைகள்')}
          </span>
        }
        subtitle={`${pending_expenses.length} unpaid/partial bills • ${pending_workers.length} pending worker balances`}
      >
        {pending_expenses.length === 0 && pending_workers.length === 0 ? (
          <div className="flex items-center gap-2 rounded-xl bg-emerald-50 border border-emerald-200 p-3.5 text-xs font-medium text-emerald-800">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>Zero pending bills or worker balances!</span>
          </div>
        ) : (
          <div className="divide-y divide-[#F2F2F7] text-sm">
            {pending_expenses.map((e) => (
              <div key={`pe-${e.id}`} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div>
                  <p className="font-semibold text-[#1D1D1F]">
                    {e.item_name} <span className="text-xs font-normal text-[#0071E3]">({e.floor_name_en})</span>
                  </p>
                  <p className="text-xs text-[#6E6E73]">
                    {formatDateDisplay(e.expense_date)} • {e.supplier_name || 'No supplier'} • Total{' '}
                    {formatINR(e.total_amount)} (Paid {formatINR(e.paid_amount)})
                  </p>
                </div>
                <div className="flex items-center gap-3 self-start sm:self-center">
                  <StatusBadge status="unpaid">{formatINR(e.pending_amount)} due</StatusBadge>
                  <Button
                    size="sm"
                    variant="success"
                    onClick={() => {
                      setErrMsg('');
                      setPayModal(e);
                      setPayAmount(String(e.pending_amount));
                      setPayDate(todayISO());
                      setRefNo('');
                    }}
                  >
                    <CreditCard className="h-3.5 w-3.5" /> Pay Now
                  </Button>
                </div>
              </div>
            ))}
            {pending_workers.map((w) => (
              <div key={`pw-${w.id}`} className="py-3 flex items-center justify-between gap-2">
                <div>
                  <p className="font-semibold text-[#1D1D1F]">Worker: {w.name} ({w.work_type})</p>
                  <p className="text-xs text-[#6E6E73]">
                    Earned {formatINR(w.total_earned)} • Paid {formatINR(w.total_paid)}
                  </p>
                </div>
                <StatusBadge status="unpaid">{formatINR(w.pending_balance)} due</StatusBadge>
              </div>
            ))}
          </div>
        )}
      </SectionCard>

      {/* Payment History */}
      <SectionCard
        title={`Recent Payment History (${combinedHistory.length})`}
        subtitle="Chronological outflow ledger across supplier bills and labour wages"
        noPadding
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] uppercase text-[#64748B]">
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4">Type</th>
                <th className="py-3 px-4">Paid To / Item</th>
                <th className="py-3 px-4">Floor</th>
                <th className="py-3 px-4">Method / Ref</th>
                <th className="py-3 px-4 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] tabular-nums">
              {combinedHistory.slice((page - 1) * pageSize, page * pageSize).map((row) => (
                <tr key={row.id} className="hover:bg-[#F8FAFC] transition">
                  <td className="py-3 px-4 whitespace-nowrap">{formatDateDisplay(row.date)}</td>
                  <td className="py-3 px-4">
                    <StatusBadge status="info">{row.type}</StatusBadge>
                  </td>
                  <td className="py-3 px-4 font-medium text-[#0F172A]">{row.title}</td>
                  <td className="py-3 px-4 text-emerald-700 font-medium">{row.floor}</td>
                  <td className="py-3 px-4 text-[#64748B]">{row.method}</td>
                  <td className="py-3 px-4 text-right font-semibold text-emerald-600">{formatINR(row.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <TablePagination page={page} pageSize={pageSize} totalItems={combinedHistory.length} onPageChange={setPage} />
      </SectionCard>

      <Modal
        open={Boolean(payModal)}
        onClose={() => setPayModal(null)}
        title="Settle Pending Bill"
        subtitle={payModal ? `${payModal.item_name} • Remaining: ${formatINR(payModal.pending_amount)}` : ''}
        maxWidth="max-w-md"
        footer={
          <>
            <Button variant="secondary" onClick={() => setPayModal(null)}>Cancel</Button>
            <Button type="submit" form="settle-payment-form" variant="success" disabled={saving}>
              {saving ? 'Recording...' : 'Record Payment'}
            </Button>
          </>
        }
      >
        {errMsg && <p className="mb-3 rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">{errMsg}</p>}
        <form id="settle-payment-form" onSubmit={handleSettle} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Date" required>
              <input type="date" required value={payDate} onChange={(e) => setPayDate(e.target.value)} className="apple-input" />
            </FormField>
            <FormField label="Amount (₹)" required>
              <input
                type="number"
                step="0.01"
                min="0.01"
                max={payModal?.pending_amount}
                required
                value={payAmount}
                onChange={(e) => setPayAmount(e.target.value)}
                className="apple-input"
              />
            </FormField>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Method">
              <select value={payMethod} onChange={(e) => setPayMethod(e.target.value)} className="apple-input">
                <option value="UPI">UPI</option>
                <option value="Cash">Cash</option>
                <option value="Bank Transfer">Bank Transfer</option>
                <option value="Cheque">Cheque</option>
              </select>
            </FormField>
            <FormField label="UPI / Ref No">
              <input type="text" value={refNo} onChange={(e) => setRefNo(e.target.value)} className="apple-input" />
            </FormField>
          </div>
        </form>
      </Modal>
    </div>
  );
}
