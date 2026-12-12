import { useEffect, useState, useCallback } from 'react';
import { CreditCard, CheckCircle2, Clock } from 'lucide-react';
import { api } from '../services/api';
import { formatINR, formatDateDisplay, todayISO } from '../utils/format';
import { useLabel } from '../i18n/translations';

export default function Payments({ lang, onDataChanged }) {
  const L = useLabel(lang);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [payModal, setPayModal] = useState(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState('UPI');
  const [payDate, setPayDate] = useState(todayISO());
  const [refNo, setRefNo] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getPayments();
      setData(res);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSettle = async (e) => {
    e.preventDefault();
    if (!payModal) return;
    await api.payExpense(payModal.id, {
      amount: Number(payAmount),
      payment_method: payMethod,
      payment_date: payDate,
      reference_no: refNo,
    });
    setPayModal(null);
    await loadData();
    await onDataChanged?.();
  };

  if (loading || !data) {
    return <div className="apple-card p-10 text-center text-sm text-[#86868B]">Loading payment ledger...</div>;
  }

  const { summary, expense_payments, labour_payments, pending_expenses, pending_workers } = data;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#1D1D1F]">
          {L('Payment Tracking & Settlements', 'கட்டண கண்காணிப்பு & நிலுவை தீர்வு')}
        </h1>
        <p className="text-sm text-[#6E6E73]">
          {L(
            'Track all cash/UPI/bank outflows and settle pending supplier bills and worker balances.',
            'செலுத்திய பணம் மற்றும் சப்ளையர் / தொழிலாளர் நிலுவைகளை உடனுக்குடன் தீர்க்கவும்.'
          )}
        </p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="apple-card p-4">
          <span className="text-xs text-[#6E6E73]">Bill Payments Made</span>
          <p className="text-lg font-bold tabular-nums text-emerald-700 mt-1">
            {formatINR(summary.total_expense_payments)}
          </p>
        </div>
        <div className="apple-card p-4">
          <span className="text-xs text-[#6E6E73]">Labour Payments Made</span>
          <p className="text-lg font-bold tabular-nums text-emerald-700 mt-1">
            {formatINR(summary.total_labour_payments)}
          </p>
        </div>
        <div className="apple-card p-4">
          <span className="text-xs text-red-700">Pending Supplier Bills</span>
          <p className="text-lg font-bold tabular-nums text-red-600 mt-1">
            {formatINR(summary.pending_expenses_total)}
          </p>
        </div>
        <div className="apple-card p-4">
          <span className="text-xs text-red-700">Pending Worker Wages</span>
          <p className="text-lg font-bold tabular-nums text-red-600 mt-1">
            {formatINR(summary.pending_labour_total)}
          </p>
        </div>
      </div>

      {/* Pending Dues Queue */}
      <div className="apple-card p-5 space-y-3">
        <h2 className="text-base font-semibold flex items-center gap-2">
          <Clock className="h-4.5 w-4.5 text-[#FF9500]" />
          {L('Pending Dues Ready to Settle', 'செலுத்த வேண்டிய நிலுவைகள்')}
        </h2>
        {pending_expenses.length === 0 && pending_workers.length === 0 ? (
          <div className="flex items-center gap-2 rounded-xl bg-emerald-50 p-3 text-xs text-emerald-800">
            <CheckCircle2 className="h-4 w-4" />
            <span>Zero pending bills or worker balances!</span>
          </div>
        ) : (
          <div className="divide-y divide-[#F2F2F7] text-sm">
            {pending_expenses.map((e) => (
              <div key={`pe-${e.id}`} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <p className="font-semibold text-[#1D1D1F]">
                    {e.item_name} <span className="text-xs font-normal text-[#86868B]">({e.floor_name_en})</span>
                  </p>
                  <p className="text-xs text-[#6E6E73]">
                    {formatDateDisplay(e.expense_date)} • {e.supplier_name || 'No supplier'} • Total{' '}
                    {formatINR(e.total_amount)} (Paid {formatINR(e.paid_amount)})
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-bold tabular-nums text-red-600">{formatINR(e.pending_amount)} due</span>
                  <button
                    type="button"
                    onClick={() => {
                      setPayModal(e);
                      setPayAmount(String(e.pending_amount));
                      setPayDate(todayISO());
                      setRefNo('');
                    }}
                    className="inline-flex items-center gap-1 rounded-xl bg-[#34C759] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#2DB24E]"
                  >
                    <CreditCard className="h-3.5 w-3.5" /> Pay Now
                  </button>
                </div>
              </div>
            ))}
            {pending_workers.map((w) => (
              <div key={`pw-${w.id}`} className="py-3 flex items-center justify-between">
                <div>
                  <p className="font-semibold">Worker: {w.name} ({w.work_type})</p>
                  <p className="text-xs text-[#6E6E73]">
                    Earned {formatINR(w.total_earned)} • Paid {formatINR(w.total_paid)}
                  </p>
                </div>
                <span className="font-bold tabular-nums text-red-600">{formatINR(w.pending_balance)} due</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Payment History */}
      <div className="apple-card overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E5E5EA]">
          <h2 className="text-base font-semibold">Recent Payment History ({expense_payments.length + labour_payments.length})</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#E5E5EA] bg-[#F5F5F7]/70 uppercase text-[#6E6E73]">
                <th className="py-2.5 px-4">Date</th>
                <th className="py-2.5 px-4">Type</th>
                <th className="py-2.5 px-4">Paid To / Item</th>
                <th className="py-2.5 px-4">Floor</th>
                <th className="py-2.5 px-4">Method / Ref</th>
                <th className="py-2.5 px-4 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F2F2F7] tabular-nums">
              {[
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
              ]
                .sort((a, b) => (b.date || '').localeCompare(a.date || ''))
                .map((row) => (
                  <tr key={row.id}>
                    <td className="py-2.5 px-4">{formatDateDisplay(row.date)}</td>
                    <td className="py-2.5 px-4">{row.type}</td>
                    <td className="py-2.5 px-4 font-medium">{row.title}</td>
                    <td className="py-2.5 px-4">{row.floor}</td>
                    <td className="py-2.5 px-4 text-[#6E6E73]">{row.method}</td>
                    <td className="py-2.5 px-4 text-right font-semibold text-emerald-700">{formatINR(row.amount)}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </div>

      {payModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 backdrop-blur-xs p-4">
          <div className="apple-card w-full max-w-md p-6 shadow-2xl">
            <h3 className="text-base font-bold mb-1">Settle Pending Bill</h3>
            <p className="text-xs text-[#6E6E73] mb-4">
              {payModal.item_name} • Remaining: <strong>{formatINR(payModal.pending_amount)}</strong>
            </p>
            <form onSubmit={handleSettle} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#6E6E73] mb-1">Date</label>
                  <input type="date" required value={payDate} onChange={(e) => setPayDate(e.target.value)} className="apple-input" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#6E6E73] mb-1">Amount (₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    max={payModal.pending_amount}
                    required
                    value={payAmount}
                    onChange={(e) => setPayAmount(e.target.value)}
                    className="apple-input"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#6E6E73] mb-1">Method</label>
                  <select value={payMethod} onChange={(e) => setPayMethod(e.target.value)} className="apple-input">
                    <option value="UPI">UPI</option>
                    <option value="Cash">Cash</option>
                    <option value="Bank Transfer">Bank Transfer</option>
                    <option value="Cheque">Cheque</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#6E6E73] mb-1">UPI / Ref No</label>
                  <input type="text" value={refNo} onChange={(e) => setRefNo(e.target.value)} className="apple-input" />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setPayModal(null)} className="rounded-xl border border-[#D2D2D7] px-4 py-2 text-sm">
                  Cancel
                </button>
                <button type="submit" className="rounded-xl bg-[#34C759] px-4 py-2 text-sm font-medium text-white">
                  Record Payment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
