import { useEffect, useState, useCallback } from 'react';
import { Upload, FileText, Image, Trash2, Link2, AlertCircle, Cloud, CheckCircle2, AlertTriangle, ScanSearch } from 'lucide-react';
import { api, fetchProtectedBlob } from '../services/api';
import { formatINR, formatDateDisplay } from '../utils/format';
import { useLabel } from '../i18n/translations';
import ConfirmModal from '../components/ConfirmModal';
import { Button, EmptyState, FormField, Modal, PageHeader, SectionCard } from '../components/ui';

export default function Bills({ lang, onDataChanged }) {
  const L = useLabel(lang);
  const [bills, setBills] = useState([]);
  const [storageStatus, setStorageStatus] = useState(null);
  const [expenses, setExpenses] = useState([]);
  const [filterType, setFilterType] = useState('');
  const [loading, setLoading] = useState(true);

  const [uploadOpen, setUploadOpen] = useState(false);
  const [file, setFile] = useState(null);
  const [billType, setBillType] = useState('bill_photo');
  const [expenseId, setExpenseId] = useState('');
  const [billNumber, setBillNumber] = useState('');
  const [billDate, setBillDate] = useState('');
  const [notes, setNotes] = useState('');
  const [errMsg, setErrMsg] = useState('');
  const [ocrInfo, setOcrInfo] = useState('');
  const [scanning, setScanning] = useState(false);
  const [uploading, setUploading] = useState(false);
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
      setStorageStatus(bRes.storage_status || null);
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
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('bill_type', billType);
      if (expenseId) fd.append('expense_id', expenseId);
      fd.append('bill_number', billNumber);
      if (billDate) fd.append('bill_date', billDate);
      fd.append('notes', notes);
      await api.uploadBill(fd);
      setUploadOpen(false);
      setFile(null);
      setNotes('');
      setBillNumber('');
      setBillDate('');
      setOcrInfo('');
      await loadData();
      await onDataChanged?.();
    } catch (err) {
      setErrMsg(err.message);
    } finally {
      setUploading(false);
    }
  };

  const handleScanOcr = async () => {
    if (!file || scanning) return;
    setScanning(true);
    setErrMsg('');
    setOcrInfo('');
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await api.scanBillOcr(fd);
      const ocr = res.ocr || {};
      if (ocr.bill_number) setBillNumber(ocr.bill_number);
      if (ocr.bill_date) setBillDate(ocr.bill_date);
      const noteParts = [
        ocr.supplier_name ? `Shop: ${ocr.supplier_name}` : '',
        ocr.total_amount ? `Amount: Rs.${ocr.total_amount}` : '',
        ocr.item_summary || '',
      ].filter(Boolean);
      if (noteParts.length && !notes.trim()) setNotes(noteParts.join(' | '));
      setOcrInfo(ocr.note || 'Scan finished. Review fields manually before saving.');
    } catch (err) {
      setErrMsg(err.message);
    } finally {
      setScanning(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={
          storageStatus && (
            <>
              <Cloud className="h-3.5 w-3.5" />
              Storage: <strong className="uppercase">{storageStatus.provider}</strong>
              {storageStatus.bucket ? ` (${storageStatus.bucket})` : ''}
            </>
          )
        }
        title={L('Bills & Invoices Vault', 'ரசீது & பில் ஆவணங்கள்')}
        subtitle={L(
          'Permanent bill photos, PDF invoices, and UPI screenshots with SHA-256 duplicate blocking.',
          'பில் புகைப்படங்கள், PDF மற்றும் கட்டண ஸ்கிரீன்ஷாட்களை சேமிக்கவும்.'
        )}
        actions={
          <Button
            onClick={() => {
              setErrMsg('');
              setUploadOpen(true);
            }}
          >
            <Upload className="h-4 w-4" />
            {L('Upload Bill / Receipt', 'ரசீது பதிவேற்று')}
          </Button>
        }
      />

      {storageStatus && !storageStatus.configured && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900 flex items-start gap-2.5">
          <AlertTriangle className="h-4.5 w-4.5 text-amber-600 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-semibold">Cloud Storage Configuration Needed on Render</p>
            <p>
              Missing environment variables: <strong>{storageStatus.missing_vars?.join(', ')}</strong>
              {storageStatus.error ? ` (${storageStatus.error})` : ''}. Add your Neon Object Storage (<code>AWS_*</code> + <code>S3_BUCKET=uploads</code>) or Cloudinary credentials in Render Environment.
            </p>
          </div>
        </div>
      )}

      {storageStatus?.configured && storageStatus?.persistent_cloud && (
        <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/70 px-4 py-2.5 text-xs text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
          <span>
            Permanent cloud storage is configured (<strong>{storageStatus.provider.toUpperCase()}</strong>). Uploaded bills persist across redeploys and restarts.
          </span>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {[
          { id: '', label: L('All Files', 'அனைத்தும்') },
          { id: 'bill_photo', label: 'Bill Photos' },
          { id: 'pdf_invoice', label: 'PDF Invoices' },
          { id: 'payment_screenshot', label: 'Payment Screenshots' },
          { id: 'blueprint', label: 'Blueprints & 3D' },
          { id: 'contract', label: 'Contracts' },
          { id: 'permit_approval', label: 'Permits & Approvals' },
        ].map((t) => (
          <Button
            key={t.id}
            size="sm"
            variant={filterType === t.id ? 'dark' : 'secondary'}
            onClick={() => setFilterType(t.id)}
          >
            {t.label}
          </Button>
        ))}
      </div>

      {loading ? (
        <SectionCard>
          <div className="py-10 text-center text-sm text-[#86868B]">Loading bills...</div>
        </SectionCard>
      ) : bills.length === 0 ? (
        <SectionCard>
          <EmptyState
            icon={FileText}
            title={L('No bills uploaded yet', 'ரசீதுகள் எதுவும் இல்லை')}
            description="Upload bill photos, PDF invoices, or UPI screenshots to link with your construction expenses."
            action={
              <Button onClick={() => setUploadOpen(true)}>
                <Upload className="h-4 w-4" /> Upload First Bill
              </Button>
            }
          />
        </SectionCard>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {bills.map((b) => (
            <SectionCard key={b.id} className="flex flex-col justify-between">
              <div className="space-y-3">
                <div className="flex items-start gap-2.5">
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
                    className="apple-input text-xs"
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
                  <Button size="sm" variant="ghost" onClick={() => openPreview(b)}>
                    <Image className="h-3.5 w-3.5" /> View Document
                  </Button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(b)}
                    className="rounded-lg p-1.5 text-[#FF3B30] hover:bg-red-50"
                    title="Delete"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </SectionCard>
          ))}
        </div>
      )}

      <Modal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        title="Upload Bill / Invoice"
        maxWidth="max-w-md"
        footer={
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setUploadOpen(false)}>Cancel</Button>
            <Button type="submit" form="bill-upload-form" disabled={uploading}>
              {uploading ? 'Uploading...' : 'Upload'}
            </Button>
          </div>
        }
      >
        <div className="space-y-3">
          {errMsg && (
            <div className="flex items-start gap-2 rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-700">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{errMsg}</span>
            </div>
          )}
          <form id="bill-upload-form" onSubmit={handleUpload} className="space-y-3.5">
            <FormField label="Select File (JPG, PNG, WEBP, PDF)" required>
              <input
                type="file"
                accept="image/*,application/pdf"
                required
                onChange={(e) => {
                  setFile(e.target.files?.[0] || null);
                  setOcrInfo('');
                }}
                className="apple-input text-xs"
              />
              {file && (
                <div className="mt-2 flex items-center justify-between gap-2">
                  <Button type="button" size="sm" variant="gold" disabled={scanning} onClick={handleScanOcr}>
                    <ScanSearch className="h-3.5 w-3.5" />
                    {scanning ? 'Scanning Bill...' : 'Auto-Extract Bill Fields (OCR)'}
                  </Button>
                </div>
              )}
              {ocrInfo && (
                <p className="mt-1.5 rounded-lg bg-blue-50 border border-blue-200 px-2.5 py-1.5 text-[11px] text-[#0B162C]">
                  {ocrInfo}
                </p>
              )}
            </FormField>
            <div className="grid grid-cols-2 gap-3">
              <FormField label="Bill / Invoice #">
                <input
                  type="text"
                  value={billNumber}
                  onChange={(e) => setBillNumber(e.target.value)}
                  className="apple-input text-xs"
                  placeholder="Optional"
                />
              </FormField>
              <FormField label="Bill Date">
                <input
                  type="date"
                  value={billDate}
                  onChange={(e) => setBillDate(e.target.value)}
                  className="apple-input text-xs"
                />
              </FormField>
            </div>
            <FormField label="Document Type">
              <select value={billType} onChange={(e) => setBillType(e.target.value)} className="apple-input">
                <option value="bill_photo">Bill Photo</option>
                <option value="pdf_invoice">PDF Invoice</option>
                <option value="payment_screenshot">Payment Screenshot</option>
                <option value="blueprint">Architectural Blueprint / 3D Drawing</option>
                <option value="contract">Contractor Agreement / Contract</option>
                <option value="permit_approval">Government Permit / Plan Approval</option>
                <option value="other">Other Document</option>
              </select>
            </FormField>
            <FormField label="Link to Expense">
              <select value={expenseId} onChange={(e) => setExpenseId(e.target.value)} className="apple-input">
                <option value="">-- Link later --</option>
                {expenses.map((ex) => (
                  <option key={ex.id} value={ex.id}>
                    #{ex.id} • {ex.item_name} ({formatINR(ex.total_amount)})
                  </option>
                ))}
              </select>
            </FormField>
          </form>
        </div>
      </Modal>

      <Modal
        open={Boolean(previewBill)}
        onClose={closePreview}
        title={previewBill?.bill?.original_filename || 'Document Preview'}
        maxWidth="max-w-3xl"
      >
        {previewBill &&
          (previewBill.bill.mime_type === 'application/pdf' ? (
            <iframe src={previewBill.blobUrl} className="w-full h-[65vh] rounded-xl border" title="Bill PDF" />
          ) : (
            <img src={previewBill.blobUrl} alt={previewBill.bill.original_filename} className="max-h-[65vh] mx-auto rounded-xl object-contain" />
          ))}
      </Modal>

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
