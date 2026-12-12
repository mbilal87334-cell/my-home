export function formatINR(value, { decimals = 0 } = {}) {
  const num = Number(value || 0);
  if (!Number.isFinite(num)) return '₹0';
  const abs = Math.abs(num);
  const formatted = abs.toLocaleString('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  return `${num < 0 ? '-' : ''}₹${formatted}`;
}

export function formatLakhs(value) {
  const num = Number(value || 0);
  if (Math.abs(num) >= 100000) {
    return `₹${(num / 100000).toFixed(2)} L`;
  }
  return formatINR(num);
}

export function formatINRCompact(value) {
  const num = Number(value || 0);
  const abs = Math.abs(num);
  const sign = num < 0 ? '-' : '';
  if (abs >= 10000000) {
    const cr = (abs / 10000000).toFixed(2).replace(/\.00$/, '');
    return `${sign}₹${cr}Cr`;
  }
  if (abs >= 100000) {
    const l = (abs / 100000).toFixed(1).replace(/\.0$/, '');
    return `${sign}₹${l}L`;
  }
  if (abs >= 1000) {
    const k = (abs / 1000).toFixed(0);
    return `${sign}₹${k}K`;
  }
  return formatINR(num);
}

export function todayISO() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function currentMonthISO() {
  return todayISO().slice(0, 7);
}

export function formatDateDisplay(isoDate) {
  if (!isoDate) return '—';
  const [y, m, d] = isoDate.slice(0, 10).split('-');
  if (!y || !m || !d) return isoDate;
  return `${d}-${m}-${y}`;
}
