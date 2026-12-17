import { useEffect, useMemo, useRef, useState } from 'react';
import { Search, X, ArrowRight, Loader2, Compass } from 'lucide-react';
import { api } from '../services/api';
import { formatINR } from '../utils/format';

export default function GlobalSearchModal({ open, onClose, navItems = [], onNavigate }) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const inputRef = useRef(null);

  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 40);
    } else {
      setQuery('');
      setResults([]);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const term = query.trim();
    if (term.length < 2) {
      setResults([]);
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    const timer = setTimeout(async () => {
      try {
        const res = await api.globalSearch(term);
        if (!cancelled) setResults(res.results || []);
      } catch {
        if (!cancelled) setResults([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 220);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [open, query]);

  const matchedFeatures = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return navItems.slice(0, 8);
    return navItems.filter(
      (n) =>
        String(n.label || '').toLowerCase().includes(q) ||
        String(n.labelTa || '').toLowerCase().includes(q) ||
        String(n.id || '').toLowerCase().includes(q)
    );
  }, [navItems, query]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0B162C]/60 backdrop-blur-xs flex items-start justify-center p-4 sm:pt-20"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl rounded-2xl bg-white border border-black/10 shadow-2xl overflow-hidden animate-fade-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-4 py-3 border-b border-black/[0.08]">
          <Search className="h-4.5 w-4.5 text-[#C8A24D] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search expenses, bills, suppliers, workers, rooms, or jump to any feature..."
            className="w-full bg-transparent text-sm text-[#0B162C] focus:outline-none"
          />
          {loading && <Loader2 className="h-4 w-4 animate-spin text-[#0071E3] shrink-0" />}
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-[#6E6E73] hover:bg-black/5"
            aria-label="Close Search"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[65vh] overflow-y-auto divide-y divide-black/[0.05]">
          {matchedFeatures.length > 0 && (
            <div className="p-3">
              <p className="px-2 pb-1.5 text-[10.5px] font-bold uppercase tracking-wider text-[#6E6E73] flex items-center gap-1.5">
                <Compass className="h-3 w-3 text-[#C8A24D]" />
                {query.trim() ? 'Matching Modules' : 'Quick Feature Jump'}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {matchedFeatures.slice(0, 8).map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        onNavigate(item.id);
                        onClose();
                      }}
                      className="flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs font-medium text-[#0B162C] hover:bg-[#F4F6FA] transition"
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        {Icon && <Icon className="h-3.5 w-3.5 text-[#0071E3] shrink-0" />}
                        <span className="truncate">{item.label}</span>
                      </span>
                      <ArrowRight className="h-3 w-3 text-[#86868B] shrink-0" />
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {query.trim().length >= 2 && (
            <div className="p-3">
              <p className="px-2 pb-1.5 text-[10.5px] font-bold uppercase tracking-wider text-[#6E6E73]">
                Project Records ({results.length})
              </p>
              {!loading && results.length === 0 ? (
                <p className="px-2 py-4 text-xs text-[#6E6E73]">
                  No project expenses, bills, suppliers, workers, materials, rooms, or tasks matched "{query.trim()}".
                </p>
              ) : (
                <div className="space-y-1">
                  {results.map((r) => (
                    <button
                      key={`${r.kind}-${r.id}`}
                      type="button"
                      onClick={() => {
                        onNavigate(r.tab);
                        onClose();
                      }}
                      className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left hover:bg-[#F4F6FA] transition"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="rounded-md bg-[#0B162C]/8 px-1.5 py-0.5 text-[10px] font-bold uppercase text-[#0B162C]">
                            {r.kind.replace('_', ' ')}
                          </span>
                          <p className="text-xs font-semibold text-[#0B162C] truncate">{r.title}</p>
                        </div>
                        <p className="text-[11px] text-[#6E6E73] truncate mt-0.5">{r.subtitle}</p>
                      </div>
                      {r.amount !== undefined && (
                        <span className="text-xs font-bold text-[#0B162C] tabular-nums shrink-0">
                          {formatINR(r.amount)}
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
