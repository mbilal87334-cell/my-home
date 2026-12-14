import { useState, useMemo } from 'react';
import {
  Box,
  RotateCcw,
  RotateCw,
  Layers,
  Maximize2,
  Eye,
  Compass,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
} from 'lucide-react';
import { formatINR, formatINRCompact } from '../utils/format';
import { useLabel } from '../i18n/translations';
import { PageHeader, SectionCard, StatusBadge, Button } from '../components/ui';

const FLOOR_ARCHITECT_META = [
  {
    match: /common|compound|site|foundation/i,
    zones: ['Footing & Plinth', 'Borewell & Sump', 'Compound Wall', 'EB & Utilities'],
    color: 'from-[#1E293B] to-[#0F172A]',
    elevationH: 38,
  },
  {
    match: /ground/i,
    zones: ['Car Porch & Foyer', 'Living Hall', 'Modular Kitchen', 'Bedroom 1 + Staircase'],
    color: 'from-[#142547] to-[#0B162C]',
    elevationH: 52,
  },
  {
    match: /first/i,
    zones: ['Family Lounge', 'Master Bedroom', 'Kids Bedroom', 'Front Sit-out Balcony'],
    color: 'from-[#1D3564] to-[#132347]',
    elevationH: 50,
  },
  {
    match: /second|terrace|roof/i,
    zones: ['Upper Lounge / Study', 'Guest Suite', 'Solar & Overhead Tank', 'Open Terrace Deck'],
    color: 'from-[#274680] to-[#192F5A]',
    elevationH: 46,
  },
];

function getFloorVisualMeta(fl, idx) {
  const found = FLOOR_ARCHITECT_META.find((m) => m.match.test(`${fl.slug || ''} ${fl.name_en || ''}`));
  return found || FLOOR_ARCHITECT_META[Math.min(idx + 1, FLOOR_ARCHITECT_META.length - 1)];
}

export default function Home3DViewer({ dashboard, lang, loading = false, onRetry, onSelectFloor }) {
  const L = useLabel(lang);
  const floors = dashboard?.floor_breakdown || [];
  const project = dashboard?.project;
  const kpis = dashboard?.kpis;
  const stages = dashboard?.stages || [];

  const [yaw, setYaw] = useState(-36);
  const [pitch, setPitch] = useState(58);
  const [explodeGap, setExplodeGap] = useState(26);
  const [blueprintMode, setBlueprintMode] = useState(false);
  const [selectedFloorId, setSelectedFloorId] = useState(null);
  const [hiddenFloorIds, setHiddenFloorIds] = useState([]);

  const orderedFloors = useMemo(() => {
    const arr = [...floors];
    // Render Common/Foundation at bottom, then Ground -> First -> Second upward
    return arr.sort((a, b) => {
      const aCommon = /common/i.test(a.slug || a.name_en || '') ? -1 : 1;
      const bCommon = /common/i.test(b.slug || b.name_en || '') ? -1 : 1;
      if (aCommon !== bCommon) return aCommon - bCommon;
      return Number(a.sort_order || a.floor_id) - Number(b.sort_order || b.floor_id);
    });
  }, [floors]);

  const activeFloor =
    orderedFloors.find((f) => Number(f.floor_id) === Number(selectedFloorId)) ||
    orderedFloors[orderedFloors.length > 1 ? 1 : 0] ||
    null;

  const toggleVisibility = (fid) => {
    const num = Number(fid);
    setHiddenFloorIds((prev) =>
      prev.includes(num) ? prev.filter((id) => id !== num) : [...prev, num]
    );
  };

  if (!dashboard) {
    return (
      <div className="erp-card p-10 text-center space-y-3">
        <p className="text-sm text-[#5A657D]">
          {loading
            ? L('Loading 3D Architectural Home Viewer...', '3D வீடு வடிவமைப்பு ஏற்றப்படுகிறது...')
            : L('3D floor metrics unavailable.', '3D விவரங்கள் கிடைக்கவில்லை.')}
        </p>
        {!loading && onRetry && (
          <Button size="sm" onClick={onRetry}>
            Retry Loading 3D Viewer
          </Button>
        )}
      </div>
    );
  }

  const visibleFloors = orderedFloors.filter((f) => !hiddenFloorIds.includes(Number(f.floor_id)));

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={L('3D Architectural Intelligence', '3D கட்டிடக்கலை காட்சி')}
        title={L('3D Home Design & Floor Visualizer', '3D வீடு வடிவமைப்பு & தள பார்வை')}
        subtitle={L(
          'Interactive 3D floor-stack visualization synced live to actual budget, expenses, and construction progress.',
          'தரை தளம், முதல் தளம், இரண்டாம் தளம் மற்றும் பொது வேலைகளின் நேரடி பட்ஜெட் & செலவு 3D பார்வை.'
        )}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button
              variant={blueprintMode ? 'gold' : 'secondary'}
              size="sm"
              onClick={() => setBlueprintMode((v) => !v)}
            >
              <Compass className="h-3.5 w-3.5" /> {blueprintMode ? 'Solid Luxury View' : 'CAD Blueprint Grid'}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setYaw(-36);
                setPitch(58);
                setExplodeGap(26);
                setHiddenFloorIds([]);
              }}
            >
              <RotateCcw className="h-3.5 w-3.5" /> Reset Camera
            </Button>
          </div>
        }
      />

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Interactive 3D Viewport */}
        <div className="xl:col-span-7 erp-card-gold p-4 sm:p-6 space-y-5 overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 border border-[#C8A24D]/40 px-2.5 py-0.5 text-[11px] font-semibold text-[#F3D88B]">
                <Box className="h-3.5 w-3.5" /> Interactive 3D Elevation • {kpis?.construction_progress_pct || 0}% Built
              </span>
              <h2 className="text-base sm:text-lg font-bold text-white mt-1.5">
                {project?.project_name} ({visibleFloors.length} Visible Levels)
              </h2>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setYaw((y) => y - 18)}
                className="rounded-xl bg-white/10 hover:bg-white/20 p-2 text-[#F3D88B] transition"
                title="Orbit Left"
              >
                <RotateCcw className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setYaw((y) => y + 18)}
                className="rounded-xl bg-white/10 hover:bg-white/20 p-2 text-[#F3D88B] transition"
                title="Orbit Right"
              >
                <RotateCw className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setExplodeGap((g) => (g > 16 ? 10 : 34))}
                className="rounded-xl bg-white/10 hover:bg-white/20 px-2.5 py-2 text-[11px] font-semibold text-[#F3D88B] inline-flex items-center gap-1 transition"
                title="Explode / Stack Floors"
              >
                <Maximize2 className="h-3.5 w-3.5" /> {explodeGap > 16 ? 'Collapse' : 'Explode'}
              </button>
            </div>
          </div>

          {/* 3D CSS Perspective Stage */}
          <div
            className="relative h-[380px] sm:h-[430px] rounded-2xl border border-[#C8A24D]/25 flex items-center justify-center overflow-hidden select-none"
            style={{
              background: blueprintMode
                ? 'radial-gradient(circle at 50% 45%, #163061 0%, #071124 100%)'
                : 'radial-gradient(circle at 50% 40%, #1C3463 0%, #081226 100%)',
              perspective: '1100px',
            }}
          >
            {/* Subtle CAD Grid Background */}
            <div
              className="absolute inset-0 opacity-20 pointer-events-none"
              style={{
                backgroundImage:
                  'linear-gradient(to right, rgba(200,162,77,0.3) 1px, transparent 1px), linear-gradient(to bottom, rgba(200,162,77,0.3) 1px, transparent 1px)',
                backgroundSize: '28px 28px',
              }}
            />

            {/* 3D Rotated Stack */}
            <div
              className="relative transition-transform duration-300 ease-out"
              style={{
                transformStyle: 'preserve-3d',
                transform: `rotateX(${pitch}deg) rotateZ(${yaw}deg)`,
                width: '230px',
                height: '230px',
              }}
            >
              {/* Site Plot Ground Base */}
              <div
                className="absolute inset-[-26px] rounded-2xl border border-[#C8A24D]/40 bg-[#0B162C]/80 shadow-2xl"
                style={{ transform: 'translateZ(-8px)' }}
              >
                <span className="absolute bottom-2 right-3 text-[10px] font-mono text-[#E6C574]/80">
                  PLOT FOUNDATION BASE
                </span>
              </div>

              {visibleFloors.map((fl, idx) => {
                const isSelected = Number(activeFloor?.floor_id) === Number(fl.floor_id);
                const meta = getFloorVisualMeta(fl, idx);
                const zOffset = idx * (44 + explodeGap);
                const pct = fl.budget_allocation > 0 ? Math.min(100, fl.budget_used_pct) : 0;
                const overBudget = fl.budget_allocation > 0 && fl.total_expenses > fl.budget_allocation;

                return (
                  <button
                    key={fl.floor_id}
                    type="button"
                    onClick={() => setSelectedFloorId(fl.floor_id)}
                    style={{
                      transform: `translateZ(${zOffset}px)`,
                      transformStyle: 'preserve-3d',
                    }}
                    className={`absolute inset-0 rounded-xl border-2 text-left p-3.5 transition-all duration-300 cursor-pointer flex flex-col justify-between shadow-2xl ${
                      blueprintMode
                        ? isSelected
                          ? 'bg-[#1D4ED8]/45 border-[#F3D88B] text-white'
                          : 'bg-[#0F244A]/55 border-sky-400/50 text-sky-100 hover:border-[#F3D88B]'
                        : isSelected
                        ? 'bg-gradient-to-br from-[#233F78] to-[#0B162C] border-[#E6C574] text-white'
                        : `bg-gradient-to-br ${meta.color} border-white/25 text-white/95 hover:border-[#C8A24D]`
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-[10px] font-mono uppercase tracking-wider text-[#F3D88B]">
                          Level {idx + 1}
                        </p>
                        <p className="text-xs font-bold leading-tight truncate">{fl.name_en}</p>
                      </div>
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-[9.5px] font-bold tabular-nums ${
                          overBudget ? 'bg-red-500 text-white' : 'bg-[#C8A24D] text-[#0B162C]'
                        }`}
                      >
                        {pct}%
                      </span>
                    </div>

                    {/* Architectural Room Divider Lines */}
                    <div className="grid grid-cols-2 gap-1 my-1 opacity-75">
                      {meta.zones.slice(0, 4).map((z) => (
                        <div
                          key={z}
                          className="rounded border border-white/20 bg-white/[0.06] px-1.5 py-1 text-[8.5px] truncate"
                        >
                          {z}
                        </div>
                      ))}
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[10px] font-mono">
                        <span>Spent: {formatINRCompact(fl.total_expenses)}</span>
                        <span className="text-[#E6C574]">Bud: {formatINRCompact(fl.budget_allocation)}</span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-white/15 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${overBudget ? 'bg-red-400' : 'bg-[#E6C574]'}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="absolute bottom-3 left-3 rounded-xl bg-[#0B162C]/80 border border-white/10 px-3 py-1.5 text-[10.5px] text-slate-300">
              Click any 3D floor slab to inspect room zones & spend • Yaw {yaw}° / Tilt {pitch}°
            </div>
          </div>

          {/* Camera Sliders & Floor Visibility */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <label className="rounded-xl bg-white/[0.07] border border-white/10 p-3 space-y-1.5">
              <span className="flex justify-between text-slate-300">
                <span>Orbit Angle</span>
                <span className="font-mono text-[#E6C574]">{yaw}°</span>
              </span>
              <input
                type="range"
                min={-180}
                max={180}
                value={yaw}
                onChange={(e) => setYaw(Number(e.target.value))}
                className="w-full accent-[#C8A24D]"
              />
            </label>
            <label className="rounded-xl bg-white/[0.07] border border-white/10 p-3 space-y-1.5">
              <span className="flex justify-between text-slate-300">
                <span>Elevation Tilt</span>
                <span className="font-mono text-[#E6C574]">{pitch}°</span>
              </span>
              <input
                type="range"
                min={25}
                max={80}
                value={pitch}
                onChange={(e) => setPitch(Number(e.target.value))}
                className="w-full accent-[#C8A24D]"
              />
            </label>
            <label className="rounded-xl bg-white/[0.07] border border-white/10 p-3 space-y-1.5">
              <span className="flex justify-between text-slate-300">
                <span>Floor Spacing</span>
                <span className="font-mono text-[#E6C574]">{explodeGap}px</span>
              </span>
              <input
                type="range"
                min={4}
                max={48}
                value={explodeGap}
                onChange={(e) => setExplodeGap(Number(e.target.value))}
                className="w-full accent-[#C8A24D]"
              />
            </label>
          </div>
        </div>

        {/* Right Floor Inspector & Level Toggle Panel */}
        <div className="xl:col-span-5 space-y-5">
          <SectionCard
            title={L('Floor Layers & Visibility', 'தள அடுக்குகள்')}
            subtitle="Click a layer to inspect in 3D or toggle visibility"
          >
            <div className="space-y-2">
              {orderedFloors.map((fl) => {
                const isSelected = Number(activeFloor?.floor_id) === Number(fl.floor_id);
                const isHidden = hiddenFloorIds.includes(Number(fl.floor_id));
                const over = fl.budget_allocation > 0 && fl.total_expenses > fl.budget_allocation;
                return (
                  <div
                    key={fl.floor_id}
                    className={`flex items-center justify-between gap-2 rounded-xl border p-3 transition ${
                      isSelected
                        ? 'border-[#C8A24D] bg-[#FBF7EC]/70'
                        : 'border-[#E5E9F0] bg-white hover:bg-[#F4F6FA]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedFloorId(fl.floor_id)}
                      className="flex items-center gap-2.5 min-w-0 flex-1 text-left"
                    >
                      <Layers className={`h-4 w-4 shrink-0 ${isSelected ? 'text-[#9A7422]' : 'text-[#5A657D]'}`} />
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-[#0B162C] truncate">{fl.name_en}</p>
                        <p className="text-[11px] text-[#5A657D] tabular-nums">
                          Spent {formatINR(fl.total_expenses)} / {formatINR(fl.budget_allocation)}
                        </p>
                      </div>
                    </button>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <StatusBadge status={over ? 'Failed' : 'Completed'}>
                        {fl.budget_used_pct}%
                      </StatusBadge>
                      <button
                        type="button"
                        onClick={() => toggleVisibility(fl.floor_id)}
                        className={`rounded-lg p-1.5 text-xs border transition ${
                          isHidden
                            ? 'bg-slate-100 text-slate-400 border-slate-200'
                            : 'bg-[#0B162C] text-[#E6C574] border-[#0B162C]'
                        }`}
                        title={isHidden ? 'Show Floor in 3D' : 'Hide Floor in 3D'}
                      >
                        <Eye className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </SectionCard>

          {activeFloor && (
            <SectionCard
              title={`${activeFloor.name_en} — Live Blueprint Inspector`}
              subtitle={activeFloor.name_ta}
              action={
                onSelectFloor && (
                  <Button size="sm" variant="secondary" onClick={() => onSelectFloor(activeFloor.floor_id)}>
                    View Expenses
                  </Button>
                )
              }
            >
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="rounded-xl bg-[#F4F6FA] p-3">
                    <span className="text-[#5A657D] block">Allocated Budget</span>
                    <strong className="text-sm text-[#0B162C] tabular-nums">
                      {formatINR(activeFloor.budget_allocation)}
                    </strong>
                  </div>
                  <div className="rounded-xl bg-[#FBF7EC] border border-[#C8A24D]/30 p-3">
                    <span className="text-[#8C6D1F] block">Actual Total Spent</span>
                    <strong className="text-sm text-[#0B162C] tabular-nums">
                      {formatINR(activeFloor.total_expenses)}
                    </strong>
                  </div>
                  <div className="rounded-xl bg-[#F4F6FA] p-3">
                    <span className="text-[#5A657D] block">Material Cost</span>
                    <strong className="text-sm text-[#132347] tabular-nums">
                      {formatINR(activeFloor.material_cost)}
                    </strong>
                  </div>
                  <div className="rounded-xl bg-[#F4F6FA] p-3">
                    <span className="text-[#5A657D] block">Labour Cost</span>
                    <strong className="text-sm text-emerald-700 tabular-nums">
                      {formatINR(activeFloor.labour_cost)}
                    </strong>
                  </div>
                </div>

                <div>
                  <p className="text-xs font-semibold text-[#0B162C] mb-2">
                    Architectural Zones & Planned Scope
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {getFloorVisualMeta(activeFloor, 0).zones.map((z) => (
                      <span
                        key={z}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#EEF2FA] border border-[#0B162C]/10 px-2.5 py-1 text-[11px] font-medium text-[#0B162C]"
                      >
                        <CheckCircle2 className="h-3 w-3 text-[#C8A24D]" /> {z}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="rounded-xl border border-[#E5E9F0] p-3 flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-1.5 text-[#5A657D]">
                    {activeFloor.budget_allocation > 0 && activeFloor.total_expenses > activeFloor.budget_allocation ? (
                      <>
                        <AlertTriangle className="h-4 w-4 text-red-600" /> Floor budget exceeded by{' '}
                        <strong className="text-red-600">
                          {formatINR(activeFloor.total_expenses - activeFloor.budget_allocation)}
                        </strong>
                      </>
                    ) : (
                      <>
                        <Sparkles className="h-4 w-4 text-[#C8A24D]" /> Floor remaining allocation:{' '}
                        <strong className="text-emerald-700">
                          {formatINR(Math.max(0, activeFloor.budget_allocation - activeFloor.total_expenses))}
                        </strong>
                      </>
                    )}
                  </span>
                </div>
              </div>
            </SectionCard>
          )}

          {stages.length > 0 && (
            <SectionCard title="Overall Construction Stage Readiness" subtitle={`${kpis?.construction_progress_pct || 0}% overall completion`}>
              <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                {stages.map((s) => (
                  <div key={s.id} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="font-medium text-[#0B162C] truncate">{s.name_en}</span>
                      <span className="font-mono font-semibold text-[#9A7422]">{s.completion_pct}%</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-[#E5E9F0] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#0B162C] to-[#C8A24D]"
                        style={{ width: `${Math.min(100, Number(s.completion_pct || 0))}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </SectionCard>
          )}
        </div>
      </div>
    </div>
  );
}
