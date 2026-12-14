export function normalizeWhatsappPhone(raw) {
  let digits = String(raw || '').replace(/[^\d]/g, '');
  if (!digits) return '';
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
  if (digits.length === 10) digits = `91${digits}`; // Default India +91 for 10-digit numbers
  return digits.length >= 10 && digits.length <= 15 ? digits : '';
}

export function isWhatsappCloudConfigured() {
  return Boolean(process.env.WHATSAPP_ACCESS_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID);
}

export function buildWaMeUrl(phone, message) {
  const digits = normalizeWhatsappPhone(phone);
  const text = encodeURIComponent(String(message || ''));
  return digits ? `https://wa.me/${digits}?text=${text}` : `https://wa.me/?text=${text}`;
}

export async function dispatchWhatsappMessage(
  db,
  {
    projectId,
    recipientName = '',
    recipientPhone,
    eventType = 'manual',
    messageBody,
    userId = null,
    preferCloud = true,
  }
) {
  const cleanPhone = normalizeWhatsappPhone(recipientPhone);
  if (!cleanPhone) {
    throw new Error('Valid WhatsApp mobile number (10+ digits with country code) is required.');
  }
  const cleanMsg = String(messageBody || '').trim();
  if (!cleanMsg) {
    throw new Error('WhatsApp message text cannot be empty.');
  }

  const waUrl = buildWaMeUrl(cleanPhone, cleanMsg);
  let deliveryMode = 'wa_me_link';
  let deliveryStatus = 'link_generated';
  let providerMessageId = '';
  let errorMessage = '';

  if (preferCloud && isWhatsappCloudConfigured()) {
    deliveryMode = 'cloud_api';
    try {
      const apiUrl = `https://graph.facebook.com/v21.0/${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`;
      const resp = await fetch(apiUrl, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${process.env.WHATSAPP_ACCESS_TOKEN}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to: cleanPhone,
          type: 'text',
          text: { body: cleanMsg },
        }),
      });
      const data = await resp.json().catch(() => ({}));
      if (resp.ok && data?.messages?.[0]?.id) {
        deliveryStatus = 'sent';
        providerMessageId = data.messages[0].id;
      } else {
        deliveryStatus = 'failed';
        errorMessage = data?.error?.message || `WhatsApp Cloud API returned ${resp.status}`;
      }
    } catch (err) {
      deliveryStatus = 'failed';
      errorMessage = err.message;
    }
  }

  const ins = await db.run(
    `INSERT INTO whatsapp_logs (
       project_id, recipient_name, recipient_phone, event_type, message_body,
       delivery_mode, delivery_status, provider_message_id, error_message, created_by
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING id`,
    [
      Number(projectId),
      String(recipientName || '').trim(),
      cleanPhone,
      String(eventType || 'manual').trim(),
      cleanMsg,
      deliveryMode,
      deliveryStatus,
      providerMessageId,
      errorMessage,
      userId,
    ]
  );

  const log = await db.get('SELECT * FROM whatsapp_logs WHERE id = $1', [ins.lastInsertId]);
  return {
    log,
    wa_url: waUrl,
    cloud_configured: isWhatsappCloudConfigured(),
  };
}
