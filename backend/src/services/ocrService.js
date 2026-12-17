import zlib from 'node:zlib';

function extractTextFromPdfBuffer(buffer) {
  const latin = buffer.toString('latin1');
  const chunks = [];

  // 1. Decompress /FlateDecode streams if present
  const streamRegex = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
  let match;
  while ((match = streamRegex.exec(latin)) !== null) {
    const rawStream = Buffer.from(match[1], 'latin1');
    try {
      const inflated = zlib.inflateSync(rawStream).toString('latin1');
      chunks.push(inflated);
    } catch {
      chunks.push(match[1]);
    }
  }
  chunks.push(latin);

  // 2. Pull readable PDF text strings inside (...) parentheses used by Tj / TJ operators
  const extractedTokens = [];
  for (const block of chunks) {
    const parenRegex = /\(([^()\\]{2,200})\)/g;
    let m;
    while ((m = parenRegex.exec(block)) !== null) {
      const clean = m[1].replace(/[^\x20-\x7E]/g, ' ').replace(/\s+/g, ' ').trim();
      if (clean.length >= 2 && /[A-Za-z0-9]/.test(clean)) {
        extractedTokens.push(clean);
      }
    }
  }

  return extractedTokens.join('\n').slice(0, 12000);
}

function normalizeExtractedDate(raw) {
  if (!raw) return '';
  const iso = raw.match(/\b(20\d{2})[-/](\d{1,2})[-/](\d{1,2})\b/);
  if (iso) {
    return `${iso[1]}-${String(iso[2]).padStart(2, '0')}-${String(iso[3]).padStart(2, '0')}`;
  }
  const dmy = raw.match(/\b(\d{1,2})[-/.](\d{1,2})[-/.](20\d{2}|\d{2})\b/);
  if (dmy) {
    const yyyy = dmy[3].length === 2 ? `20${dmy[3]}` : dmy[3];
    const mm = Number(dmy[2]);
    const dd = Number(dmy[1]);
    if (mm >= 1 && mm <= 12 && dd >= 1 && dd <= 31) {
      return `${yyyy}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
    }
  }
  return '';
}

function parseInvoiceFieldsFromText(text, filename = '') {
  const safeText = String(text || '');
  const lines = safeText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 1);

  // Extract date from text or filename fallback (e.g. IMG-20261211-WA0110.jpg)
  let bill_date = '';
  const dateLabelMatch = safeText.match(/(?:date|dated|dt|inv\.?\s*date)\s*[:-]?\s*([0-9]{1,4}[-/.][0-9]{1,2}[-/.][0-9]{2,4})/i);
  if (dateLabelMatch) {
    bill_date = normalizeExtractedDate(dateLabelMatch[1]);
  }
  if (!bill_date) {
    bill_date = normalizeExtractedDate(safeText);
  }
  if (!bill_date) {
    const fnameDate = String(filename).match(/(20\d{2})(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])/);
    if (fnameDate) {
      bill_date = `${fnameDate[1]}-${fnameDate[2]}-${fnameDate[3]}`;
    }
  }

  // Extract amount: prefer labeled totals, else largest realistic INR figure
  let total_amount = null;
  const totalRegex =
    /(?:grand\s*total|net\s*amount|net\s*payable|total\s*amount|invoice\s*total|bill\s*amount|total)\s*[:-]?\s*(?:rs\.?|inr|₹)?\s*([0-9,]+(?:\.[0-9]{1,2})?)/gi;
  let tMatch;
  const labeledTotals = [];
  while ((tMatch = totalRegex.exec(safeText)) !== null) {
    const num = Number(tMatch[1].replace(/,/g, ''));
    if (Number.isFinite(num) && num > 0 && num < 50000000) labeledTotals.push(num);
  }
  if (labeledTotals.length > 0) {
    total_amount = labeledTotals[labeledTotals.length - 1];
  } else {
    const currRegex = /(?:rs\.?|inr|₹)\s*([0-9,]+(?:\.[0-9]{1,2})?)/gi;
    let cMatch;
    const nums = [];
    while ((cMatch = currRegex.exec(safeText)) !== null) {
      const num = Number(cMatch[1].replace(/,/g, ''));
      if (Number.isFinite(num) && num > 0 && num < 50000000) nums.push(num);
    }
    if (nums.length > 0) {
      total_amount = Math.max(...nums);
    }
  }

  // Extract invoice / bill number
  let bill_number = '';
  const invMatch = safeText.match(
    /(?:invoice|inv|bill|receipt)\s*(?:no\.?|number|#)\s*[:-]?\s*([A-Z0-9][A-Z0-9/-]{1,24})/i
  );
  if (invMatch) {
    bill_number = invMatch[1].trim();
  }

  // Extract supplier / shop name (usually top non-generic header line or after "M/s" / "Supplier")
  let supplier_name = '';
  const msMatch = safeText.match(/(?:m\/s\.?|supplier|vendor|shop)\s*[:-]?\s*([A-Za-z0-9 &.,'-]{3,60})/i);
  if (msMatch) {
    supplier_name = msMatch[1].split(/\r?\n/)[0].trim();
  } else {
    const headerCandidate = lines.find(
      (l) =>
        l.length >= 4 &&
        l.length <= 60 &&
        /[A-Za-z]{3,}/.test(l) &&
        !/^(tax invoice|invoice|cash memo|bill|receipt|gstin|date|total|original)/i.test(l)
    );
    if (headerCandidate) supplier_name = headerCandidate;
  }

  return {
    bill_date,
    total_amount,
    supplier_name,
    bill_number,
  };
}

export async function runBillOcr({ buffer, mimeType, filename }) {
  const apiKey = String(process.env.GEMINI_API_KEY || '').trim();
  const isPdf = mimeType === 'application/pdf';

  // Optional AI Vision extraction when GEMINI_API_KEY is configured
  if (apiKey && typeof fetch === 'function') {
    try {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(apiKey)}`;
      const promptText =
        'Extract invoice fields as strict JSON with keys: supplier_name (string), bill_date (YYYY-MM-DD or empty string), total_amount (number or null), bill_number (string), item_summary (string). Return ONLY JSON without markdown fences.';
      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                { text: promptText },
                {
                  inline_data: {
                    mime_type: mimeType,
                    data: buffer.toString('base64'),
                  },
                },
              ],
            },
          ],
          generationConfig: { temperature: 0.1 },
        }),
      });
      if (resp.ok) {
        const json = await resp.json();
        const rawText = json?.candidates?.[0]?.content?.parts?.[0]?.text || '';
        const cleaned = rawText.replace(/```json|```/gi, '').trim();
        const parsed = JSON.parse(cleaned);
        return {
          ocr_mode: 'gemini_vision',
          confidence: 'high',
          supplier_name: String(parsed.supplier_name || '').trim(),
          bill_date: normalizeExtractedDate(parsed.bill_date) || String(parsed.bill_date || '').trim(),
          total_amount:
            parsed.total_amount !== null && parsed.total_amount !== undefined && Number.isFinite(Number(parsed.total_amount))
              ? Number(parsed.total_amount)
              : null,
          bill_number: String(parsed.bill_number || '').trim(),
          item_summary: String(parsed.item_summary || '').trim(),
          raw_text: '',
          note: 'Extracted with Gemini Vision OCR. Please verify before saving.',
        };
      }
    } catch {
      // Fall back cleanly to built-in parser
    }
  }

  if (isPdf) {
    const rawText = extractTextFromPdfBuffer(buffer);
    const parsed = parseInvoiceFieldsFromText(rawText, filename);
    const foundCount = [parsed.bill_date, parsed.total_amount, parsed.supplier_name, parsed.bill_number].filter(Boolean).length;
    return {
      ocr_mode: 'pdf_text_parser',
      confidence: foundCount >= 2 ? 'medium' : 'low',
      supplier_name: parsed.supplier_name,
      bill_date: parsed.bill_date,
      total_amount: parsed.total_amount,
      bill_number: parsed.bill_number,
      item_summary: '',
      raw_text: rawText.slice(0, 1200),
      note:
        foundCount > 0
          ? 'Extracted from PDF text layer. Review and manually adjust any fields if needed.'
          : 'Scanned/image PDF detected without embedded text. Please enter bill fields manually (or configure GEMINI_API_KEY for full vision OCR).',
    };
  }

  // Image without Gemini key: parse filename metadata (e.g. WhatsApp IMG-YYYYMMDD-...) honestly without fabricating data
  const parsed = parseInvoiceFieldsFromText('', filename);
  return {
    ocr_mode: 'filename_metadata',
    confidence: parsed.bill_date ? 'low' : 'manual',
    supplier_name: '',
    bill_date: parsed.bill_date,
    total_amount: null,
    bill_number: '',
    item_summary: '',
    raw_text: '',
    note: parsed.bill_date
      ? 'Date detected from filename. Enter amount & supplier manually (set GEMINI_API_KEY on Render for automatic photo OCR).'
      : 'Image validated safely. Enter supplier, date, and amount manually (set GEMINI_API_KEY on Render for automatic photo OCR).',
  };
}
