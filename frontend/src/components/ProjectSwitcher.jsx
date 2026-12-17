import { useEffect, useRef, useState } from 'react';
import { ChevronDown, Check, Plus, Building2, Globe2, Search } from 'lucide-react';
import { formatINRCompact } from '../utils/format';
import ProjectPhoto from './ProjectPhoto';
import { StatusBadge } from './ui';

export default function ProjectSwitcher({
  projects = [],
  activeProject,
  onSelectProject,
  onOpenProjects,
  onOpenOverview,
  onAddNewHouse,
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const ref = useRef(null);

  useEffect(() => {
    const handleClick = (e) => {
      if (ref.current && !ref.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  const activeList = projects.filter((p) => !Boolean(p.is_archived) && p.status !== 'Archived');
  const displayList = activeList.length > 0 ? activeList : projects;

  const filtered = query.trim()
    ? displayList.filter((p) =>
        [p.project_name, p.project_code, p.city, p.owner_name]
          .filter(Boolean)
          .some((v) => String(v).toLowerCase().includes(query.toLowerCase()))
      )
    : displayList;

  const current = activeProject || displayList[0];

  return (
    <div ref={ref} className="relative min-w-0">
      <button
        type="button"
        onClick={() => {
          setQuery('');
          setOpen((v) => !v);
        }}
        className="flex items-center gap-2.5 rounded-xl border border-black/[0.08] bg-white px-2.5 py-1.5 text-left shadow-xs hover:bg-[#FAFAFA] transition min-w-0 max-w-[235px] sm:max-w-[330px]"
        aria-label="Switch construction house project"
      >
        <ProjectPhoto project={current} className="h-8 w-8 rounded-lg" iconClass="h-4 w-4" />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="text-xs sm:text-[13px] font-bold text-[#1D1D1F] truncate">
              {current?.project_name || 'Select House'}
            </span>
          </div>
          <div className="flex items-center gap-1.5 text-[10.5px] text-[#64748B] truncate tabular-nums">
            <span className="font-semibold text-emerald-600">
              {formatINRCompact(current?.total_budget || 6500000)}
            </span>
            <span>•</span>
            <span className="truncate">{current?.is_archived ? 'Archived' : current?.status || 'Started'}</span>
          </div>
        </div>
        <ChevronDown className={`h-4 w-4 shrink-0 text-[#6E6E73] transition ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div className="absolute left-0 mt-2 w-80 sm:w-96 max-w-[calc(100vw-2rem)] rounded-2xl bg-white border border-black/[0.09] shadow-2xl z-50 overflow-hidden">
          <div className="px-3.5 py-2.5 border-b border-[#F2F2F7] flex items-center justify-between bg-[#FAFAFB]">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#6E6E73]">
              Switch Construction Project ({projects.length})
            </span>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onOpenOverview?.();
              }}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 hover:underline"
            >
              <Globe2 className="h-3 w-3" /> All Overview
            </button>
          </div>

          {displayList.length > 4 && (
            <div className="p-2.5 border-b border-[#F2F2F7]">
              <div className="relative">
                <Search className="h-3.5 w-3.5 text-[#86868B] absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Filter houses..."
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  className="apple-input !h-8 !pl-8 text-xs"
                />
              </div>
            </div>
          )}

          <div className="max-h-64 overflow-y-auto divide-y divide-[#F2F2F7]">
            {filtered.map((p) => {
              const isSelected = Number(p.id) === Number(current?.id);
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    onSelectProject?.(p.id, false);
                  }}
                  className={`flex w-full items-center gap-3 px-3.5 py-2.5 text-left transition ${
                    isSelected ? 'bg-blue-50/70' : 'hover:bg-[#F5F5F7]'
                  }`}
                >
                  <ProjectPhoto project={p} className="h-9 w-9 rounded-xl" iconClass="h-4 w-4" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#1D1D1F] truncate">{p.project_name}</span>
                      {isSelected && <Check className="h-4 w-4 shrink-0 text-[#0071E3]" />}
                    </div>
                    <div className="flex items-center gap-2 mt-0.5 text-[11px] text-[#6E6E73] tabular-nums">
                      <span className="font-mono text-[10px]">{p.project_code}</span>
                      <span>•</span>
                      <span className="font-semibold text-[#1D1D1F]">{formatINRCompact(p.total_budget)}</span>
                      <StatusBadge status={p.status === 'Completed' ? 'paid' : 'info'}>{p.status}</StatusBadge>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="p-2.5 border-t border-[#E5E5EA] bg-[#FAFAFB] flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onOpenProjects?.();
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#D2D2D7] bg-white px-3 h-8 text-xs font-medium text-[#1D1D1F] hover:bg-[#F5F5F7]"
            >
              <Building2 className="h-3.5 w-3.5 text-[#0071E3]" /> All Houses
            </button>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onAddNewHouse?.();
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 h-8 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              <Plus className="h-3.5 w-3.5" /> Add House
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
