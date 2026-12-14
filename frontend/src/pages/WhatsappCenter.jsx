import { useEffect, useState, useCallback } from 'react';
import { MessageCircle, Send, ExternalLink, CheckCircle2, AlertTriangle, Settings2 } from 'lucide-react';
import { api } from '../services/api';
import { formatDateDisplay } from '../utils/format';
import { useLabel } from '../i18n/translations';
import { PageHeader, SectionCard, StatusBadge, Button, FormField } from '../components/ui';

export default function WhatsappCenter({ lang }) {
  const L = useLabel(lang);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [recipientName, setRecipientName] = useState('');
  const [recipientPhone, setRecipientPhone] = useState('');
  const [eventType, setEventType] = useState('progress');
  const [messageBody, setMessageBody] = useState('');
  const [alertsEnabled, setAlertsEnabled] = useState(false);
  const [defaultPhone, setDefaultPhone] = useState('');
  const [sending, setSending] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [lastWaUrl, setLastWaUrl] = useState('');
  const [banner, setBanner] = useState('');
  const [errMsg, setErrMsg] = useState('');

  const loadCenter = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getWhatsappCenter();
      setData(res);
      setDefaultPhone(res.settings?.whatsapp_number || '');
      setAlertsEnabled(Boolean(res.settings?.whatsapp_alerts_enabled));
      if (!recipientPhone && res.settings?.whatsapp_number) {
        setRecipientPhone(res.settings.whatsapp_number);
      }
      if (!recipientName && res.settings?.owner_name) {
        setRecipientName(res.settings.owner_name);
      }
      if (!messageBody && res.templates?.[0]) {
        setMessageBody(res.templates[0].body);
        setEventType(res.templates[0].event_type);
      }
    } catch (err) {
      setErrMsg(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCenter();
  }, [loadCenter]);

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    setSavingSettings(true);
    setErrMsg('');
    try {
      await api.updateWhatsappSettings({
        whatsapp_number: defaultPhone,
        whatsapp_alerts_enabled: alertsEnabled,
      });
      setBanner('WhatsApp recipient settings saved cleanly.');
      await loadCenter();
    } catch (err) {
      setErrMsg(err.message);
    } finally {
      setSavingSettings(false);
    }
  };

  const handleSend = async (e) => {
    e.preventDefault();
    if (sending) return;
    setSending(true);
    setErrMsg('');
    setLastWaUrl('');
    try {
      const res = await api.sendWhatsappMessage({
        recipient_name: recipientName,
        recipient_phone: recipientPhone,
        event_type: eventType,
        message_body: messageBody,
      });
      setLastWaUrl(res.wa_url || '');
      setBanner(
        res.log?.delivery_status === 'sent'
          ? `Sent via WhatsApp Cloud API (ID: ${res.log.provider_message_id})`
          : 'Message logged & WhatsApp dispatch link ready — click "Open in WhatsApp" below to send immediately.'
      );
      await loadCenter();
    } catch (err) {
      setErrMsg(err.message);
    } finally {
      setSending(false);
    }
  };

  if (loading) {
    return <div className="erp-card p-10 text-center text-sm text-[#5A657D]">Loading WhatsApp center...</div>;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={L('Client & Site Communication', 'வாட்ஸ்அப் அறிவிப்பு மையம்')}
        title={L('WhatsApp Notifications', 'வாட்ஸ்அப் அறிவிப்புகள்')}
        subtitle={L(
          'Dispatch live budget summaries, pending payment reminders, and daily site updates directly via WhatsApp.',
          'தினசரி முன்னேற்றம், பட்ஜெட் சுருக்கம் & கட்டண நினைவூட்டல்களை வாட்ஸ்அப்பில் உடனுக்குடன் அனுப்புங்கள்.'
        )}
        actions={
          <StatusBadge status={data?.cloud_configured ? 'Completed' : 'Partial'}>
            {data?.cloud_configured ? 'WhatsApp Cloud API Connected' : 'Direct wa.me Dispatch Mode'}
          </StatusBadge>
        }
      />

      {banner && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs font-medium text-emerald-800">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" /> {banner}
          </span>
          {lastWaUrl && (
            <a
              href={lastWaUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              Open in WhatsApp <ExternalLink className="h-3.5 w-3.5" />
            </a>
          )}
        </div>
      )}

      {errMsg && (
        <div className="flex items-center gap-2 rounded-xl bg-red-50 border border-red-200 px-4 py-2.5 text-xs text-red-700">
          <AlertTriangle className="h-4 w-4 shrink-0" /> {errMsg}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 space-y-5">
          <SectionCard title="Compose & Send WhatsApp Update" subtitle="Choose a database-backed template or write a custom update">
            <div className="flex flex-wrap gap-2 mb-4">
              {(data?.templates || []).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setMessageBody(t.body);
                    setEventType(t.event_type);
                  }}
                  className="rounded-xl bg-[#FBF7EC] border border-[#C8A24D]/40 px-3 py-1.5 text-xs font-semibold text-[#8C6D1F] hover:bg-[#F4E7C3]"
                >
                  {t.title}
                </button>
              ))}
            </div>

            <form onSubmit={handleSend} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <FormField label="Recipient Name">
                  <input
                    type="text"
                    value={recipientName}
                    onChange={(e) => setRecipientName(e.target.value)}
                    className="apple-input"
                    placeholder="House Owner / Contractor"
                  />
                </FormField>
                <FormField label="WhatsApp Mobile Number" required>
                  <input
                    type="text"
                    required
                    value={recipientPhone}
                    onChange={(e) => setRecipientPhone(e.target.value)}
                    className="apple-input"
                    placeholder="e.g. 9876543210 or +919876543210"
                  />
                </FormField>
              </div>

              <FormField label="Message Content" required>
                <textarea
                  rows={8}
                  required
                  value={messageBody}
                  onChange={(e) => setMessageBody(e.target.value)}
                  className="apple-input font-sans text-xs sm:text-sm"
                />
              </FormField>

              <div className="flex flex-wrap items-center justify-end gap-2">
                <Button type="submit" disabled={sending} variant="primary">
                  <Send className="h-4 w-4" />
                  {sending
                    ? 'Preparing...'
                    : data?.cloud_configured
                    ? 'Send via WhatsApp Cloud API'
                    : 'Generate WhatsApp Dispatch & Log'}
                </Button>
              </div>
            </form>
          </SectionCard>
        </div>

        <div className="lg:col-span-5 space-y-5">
          <SectionCard
            title={
              <span className="inline-flex items-center gap-2">
                <Settings2 className="h-4 w-4 text-[#C8A24D]" /> Project WhatsApp Default
              </span>
            }
            subtitle="Configure default owner WhatsApp number for this house"
          >
            <form onSubmit={handleSaveSettings} className="space-y-3">
              <FormField label="Default Owner WhatsApp Number">
                <input
                  type="text"
                  value={defaultPhone}
                  onChange={(e) => setDefaultPhone(e.target.value)}
                  className="apple-input"
                  placeholder="+91 98..."
                />
              </FormField>
              <label className="flex items-center gap-2 text-xs text-[#0B162C] cursor-pointer">
                <input
                  type="checkbox"
                  checked={alertsEnabled}
                  onChange={(e) => setAlertsEnabled(e.target.checked)}
                />
                Enable WhatsApp Cloud API automatic alert preference (requires optional Meta tokens on Render)
              </label>
              <Button type="submit" size="sm" variant="gold" disabled={savingSettings}>
                {savingSettings ? 'Saving...' : 'Save Settings'}
              </Button>
            </form>
          </SectionCard>

          <SectionCard title={`Dispatch History (${(data?.logs || []).length})`} noPadding>
            {(data?.logs || []).length === 0 ? (
              <div className="p-8 text-center text-xs text-[#64748B]">
                No WhatsApp messages logged for this project yet.
              </div>
            ) : (
              <div className="divide-y divide-[#E5E9F0] max-h-80 overflow-y-auto">
                {data.logs.map((l) => (
                  <div key={l.id} className="p-3.5 space-y-1 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-[#0B162C] inline-flex items-center gap-1">
                        <MessageCircle className="h-3.5 w-3.5 text-emerald-600" />
                        {l.recipient_name || l.recipient_phone}
                      </span>
                      <StatusBadge status={l.delivery_status === 'sent' ? 'Completed' : l.delivery_status === 'failed' ? 'Failed' : 'Partial'}>
                        {l.delivery_status}
                      </StatusBadge>
                    </div>
                    <p className="text-[#5A657D] line-clamp-2">{l.message_body}</p>
                    <p className="text-[10.5px] text-[#64748B]">
                      {l.recipient_phone} • {formatDateDisplay(l.created_at)}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </SectionCard>
        </div>
      </div>
    </div>
  );
}
