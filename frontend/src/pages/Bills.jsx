import { useEffect, useState, useCallback } from 'react';
import { Upload, FileText, Image, Trash2, Link2, AlertCircle, X, Cloud } from 'lucide-react';
import { api, fetchProtectedBlob } from '../services/api';
import { formatINR, formatDateDisplay } from '../utils/format';
import { useLabel } from '../i18n/translations';
import ConfirmModal from '../components/ConfirmModal';

export default function Bills({ lang, onDataChanged }) {
  const L = useLabel(lang);
  const [bills, setBills] = useState([]);
  const [storageProvider, setStorageProvider] = useState('local');
  const [expenses, setExpenses] = useState([]);
  const [filterType, setFilterType] = useState('');
  const [loading, setLoading] = useState(true);

  const [uploadOpen, setUploadOpen] = useState(false);
  const [file, setFile] = useState(null);
  const [billType, setBillType] = useState('bill_photo');
  const [expenseId, setExpenseId] = useState('');
  const [billNumber, setBillNumber] = useState('');
  const [notes, setNotes] = useState('');
  const [errMsg, setErrMsg] = useState('');
  const [previewBill, setPreviewBill] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [bRes, eRes] = await Promise.all([
        api.getBills(filterType ? { bill_type: filterType } : {}),
        api.getExpenses(),
      ]);
      setBills(bRes.bills || []);
      setStorageProvider(bRes.storage_provider || 'local');
      setExpenses(eRes.expenses || []);
    } finally {
      setLoading(false);
    }
  }, [filterType]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openPreview = async (b) => {
    const blob = await fetchProtectedBlob(`/bills/${b.id}/file`);
    const blobUrl = URL.createObjectURL(blob);
    setPreviewBill({ bill: b, blobUrl });
  };

  const closePreview = () => {
    if (previewBill?.blobUrl) URL.revokeObjectURL(previewBill.blobUrl);
    setPreviewBill(null);
  };

  const handleUpload = async (e) => {
    e.preventDefault();
    setErrMsg('');
    if (!file) return setErrMsg('Please choose a file.');
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('bill_type', billType);
      if (expenseId) fd.append('expense_id', expenseId);
      fd.append('bill_number', billNumber);
      fd.append('notes', notes);
      await api.uploadBill(fd);
      setUploadOpen(false);
      setFile(null);
      setNotes('');
      setBillNumber('');
      await loadData();
      await onDataChanged?.();
    } catch (err) {
      setErrMsg(err.message);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-3 py-1 text-[11px] font-medium text-[#0071E3] mb-1.5">
            <Cloud className="h-3.5 w-3.5" />
            Storage Provider: <strong className="uppercase">{storageProvider}</strong>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-[#1D1D1F]">
            {L('Bill & Invoice Vault', 'ரசீது & பில் ஆவணங்கள்')}
          </h1>
          <p className="text-sm text-[#6E6E73]">
            {L(
              'Permanent bill photos, PDF invoices, and UPI screenshots with SHA-256 duplicate blocking.',
              'பில் புகைப்படங்கள், PDF மற்றும் கட்டண ஸ்கிரீன்ஷாட்களை சேமிக்கவும்.'
            )}
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setErrMsg('');
            setUploadOpen(true);
          }}
          className="inline-flex items-center gap-2 rounded-xl bg-[#0071E3] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#0062C4]"
        >
          <Upload className="h-4 w-4" />
          {L('Upload Bill / Receipt', 'ரசீது பதிவேற்று')}
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        {[
          { id: '', label: L('All Files', 'அனைத்தும்') },
          { id: 'bill_photo', label: 'Bill Photos' },
          { id: 'pdf_invoice', label: 'PDF Invoices' },
          { id: 'payment_screenshot', label: 'Payment Screenshots' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setFilterType(t.id)}
            className={`rounded-xl px-3.5 py-1.5 text-xs font-medium border transition ${
              filterType === t.id ? 'bg-[#1D1D1F] text-white border-[#1D1D1F]' : 'bg-white text-[#424245] border-black/[0.08]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="apple-card p-10 text-center text-sm text-[#86868B]">Loading bills...</div>
      ) : bills.length === 0 ? (
        <div className="apple-card p-12 text-center">
          <FileText className="h-8 w-8 text-[#86868B] mx-auto mb-2" />
          <p className="text-sm font-medium">No bills uploaded yet</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {bills.map((b) => (
            <div key={b.id} className="apple-card p-4 flex flex-col justify-between space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-[#0071E3]">
                    {b.mime_type === 'application/pdf' ? <FileText className="h-5 w-5" /> : <Image className="h-5 w-5" />}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold truncate">{b.original_filename}</p>
                    <p className="text-[11px] text-[#86868B]">
                      {formatDateDisplay(b.uploaded_at)} • {(b.file_size / 1024).toFixed(1)} KB • {b.storage_provider}
                    </p>
                  </div>
                </div>
              </div>

              {b.expense_item_name ? (
                <div className="rounded-xl bg-blue-50/70 px-3 py-2 text-xs text-[#0071E3]">
                  <div className="font-medium flex items-center gap-1">
                    <Link2 className="h-3 w-3 shrink-0" />
                    <span className="truncate">{b.expense_item_name}</span>
                  </div>
                  <div className="text-[11px] text-[#424245]">
                    {formatINR(b.expense_total_amount)} • {b.floor_name_en || ''}
                  </div>
                </div>
              ) : (
                <select
                  defaultValue=""
                  onChange={async (e) => {
                    if (!e.target.value) return;
                    await api.linkBill(b.id, Number(e.target.value));
                    await loadData();
                  }}
                  className="apple-input text-xs !py-1.5"
                >
                  <option value="">Link to an expense...</option>
                  {expenses.map((ex) => (
                    <option key={ex.id} value={ex.id}>
                      #{ex.id} {ex.item_name} ({formatINR(ex.total_amount)})
                    </option>
                  ))}
                </select>
              )}

              <div className="flex items-center justify-between pt-2 border-t border-[#F2F2F7]">
                <button
                  type="button"
                  onClick={() => openPreview(b)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#0071E3]"
                >
                  <Image className="h-3.5 w-3.5" /> View Document
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteTarget(b)}
                  className="text-[#FF3B30] hover:opacity-80"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {uploadOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 backdrop-blur-xs p-4">
          <div className="apple-card w-full max-w-md p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold">Upload Bill / Invoice</h3>
              <button type="button" onClick={() => setUploadOpen(false)}><X className="h-4 w-4" /></button>
            </div>
            {errMsg && (
              <div className="mb-3 flex items-start gap-2 rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-700">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{errMsg}</span>
              </div>
            )}
            <form onSubmit={handleUpload} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-[#6E6E73] mb-1">Select File (JPG, PNG, WEBP, PDF) *</label>
                <input type="file" accept="image/*,application/pdf" required onChange={(e) => setFile(e.target.files?.[0] || null)} className="apple-input text-xs" />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#6E6E73] mb-1">Document Type</label>
                <select value={billType} onChange={(e) => setBillType(e.target.value)} className="apple-input">
                  <option value="bill_photo">Bill Photo</option>
                  <option value="pdf_invoice">PDF Invoice</option>
                  <option value="payment_screenshot">Payment Screenshot</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#6E6E73] mb-1">Link to Expense</label>
                <select value={expenseId} onChange={(e) => setExpenseId(e.target.value)} className="apple-input">
                  <option value="">-- Link later --</option>
                  {expenses.map((ex) => (
                    <option key={ex.id} value={ex.id}>
                      #{ex.id} • {ex.item_name} ({formatINR(ex.total_amount)})
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setUploadOpen(false)} className="rounded-xl border px-4 py-2 text-sm">Cancel</button>
                <button type="submit" className="rounded-xl bg-[#0071E3] px-4 py-2 text-sm font-medium text-white">Upload</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {previewBill && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4" onClick={closePreview}>
          <div className="apple-card w-full max-w-3xl p-4 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-3">
              <span className="text-sm font-semibold truncate">{previewBill.bill.original_filename}</span>
              <button type="button" onClick={closePreview} className="p-1"><X className="h-5 w-5" /></button>
            </div>
            {previewBill.bill.mime_type === 'application/pdf' ? (
              <iframe src={previewBill.blobUrl} className="w-full h-[70vh] rounded-xl border" title="Bill PDF" />
            ) : (
              <img src={previewBill.blobUrl} alt={previewBill.bill.original_filename} className="max-h-[70vh] mx-auto rounded-xl object-contain" />
            )}
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Archive Bill?"
        message={deleteTarget ? `Archive "${deleteTarget.original_filename}"?` : ''}
        onConfirm={async () => {
          await api.deleteBill(deleteTarget.id);
          setDeleteTarget(null);
          await loadData();
          await onDataChanged?.();
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
