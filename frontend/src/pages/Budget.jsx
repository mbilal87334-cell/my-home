import { useEffect, useState, useCallback } from 'react';
import { Save, CheckCircle2, Sliders, AlertTriangle } from 'lucide-react';
import { api } from '../services/api';
import { formatINR } from '../utils/format';
import { useLabel } from '../i18n/translations';
import { PageHeader, SectionCard, StatTile, StatusBadge, Button } from '../components/ui';

export default function Budget({ analytics, lang, onDataChanged }) {
  const L = useLabel(lang);
  const [floors, setFloors] = useState([]);
  const [allocations, setAllocations] = useState([]);
  const [savedMsg, setSavedMsg] = useState('');
  const [errMsg, setErrMsg] = useState('');
  const [savingFloorId, setSavingFloorId] = useState(null);
  const [savingCats, setSavingCats] = useState(false);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getBudgetAllocations();
      setFloors(res.floors || []);
      setAllocations(
        (res.allocations || []).map((a) => ({
          ...a,
          allocated_amount:
            a.allocated_amount !== null && a.allocated_amount !== undefined
              ? a.allocated_amount
              : Math.round(((res.project?.total_budget || 6500000) * (a.estimated_budget_pct || 0)) / 100),
        }))
      );
    } catch (err) {
      setErrMsg(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSaveFloor = async (fl) => {
    setSavingFloorId(fl.id);
    setErrMsg('');
    try {
      await api.updateFloor(fl.id, { budget_allocation: Number(fl.budget_allocation) });
      setSavedMsg(`Saved allocation for ${fl.name_en}`);
      setTimeout(() => setSavedMsg(''), 2500);
      await onDataChanged?.();
    } catch (err) {
      setErrMsg(err.message);
    } finally {
      setSavingFloorId(null);
    }
  };

  const handleSaveCategories = async () => {
    if (savingCats) return;
    setSavingCats(true);
    setErrMsg('');
    try {
      await api.updateBudgetAllocations(
        allocations.map((a) => ({
          category_id: a.category_id,
          allocated_amount: Number(a.allocated_amount || 0),
          notes: a.notes || '',
        }))
      );
      setSavedMsg('Category budget allocations saved.');
      setTimeout(() => setSavedMsg(''), 2500);
      await onDataChanged?.();
    } catch (err) {
      setErrMsg(err.message);
    } finally {
      setSavingCats(false);
    }
  };

  const actualByCat = new Map(
    (analytics?.category_breakdown || []).map((c) => [Number(c.category_id), c.actual_spent])
  );
  const actualByFloor = new Map(
    (analytics?.floor_breakdown || []).map((f) => [Number(f.floor_id), f.total_expenses])
  );

  const floorAllocSum = floors.reduce((s, f) => s + Number(f.budget_allocation || 0), 0);
  const catAllocSum = allocations
    .filter((a) => !a.is_land_cost)
    .reduce((s, a) => s + Number(a.allocated_amount || 0), 0);
  const projectBudget = analytics?.summary?.project?.total_budget || 6500000;
  const totalSpent = analytics?.kpis?.total_spent || analytics?.summary?.kpis?.total_amount_spent || 0;

  if (loading) return <div className="erp-card p-10 text-center text-sm text-[#86868B]">Loading budget planner...</div>;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={L('Financial Planning', 'நிதி திட்டமிடல்')}
        title={L(`Budget Management (${formatINR(projectBudget)} Construction)`, 'பட்ஜெட் மேலாண்மை')}
        subtitle={L(
          `Allocate and monitor your ${formatINR(projectBudget)} construction budget across floors and categories (Land cost excluded).`,
          'நிலத்தின் விலையைத் தவிர்த்து கட்டுமான பட்ஜெட்டை தளங்கள் மற்றும் வகைகள் வாரியாக திட்டமிடவும்.'
        )}
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <StatTile label="Total Floor Allocations" value={formatINR(floorAllocSum)} tone={floorAllocSum === projectBudget ? 'green' : 'blue'} />
        <StatTile label="Category Targets Sum" value={formatINR(catAllocSum)} tone="blue" />
        <StatTile label="Actual Construction Spent" value={formatINR(totalSpent)} tone={totalSpent > 6500000 ? 'red' : 'default'} />
      </div>

      {savedMsg && (
        <div className="flex items-center gap-2 rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs font-medium text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{savedMsg}</span>
        </div>
      )}

      {errMsg && (
        <div className="flex items-center gap-2 rounded-xl bg-red-50 border border-red-200 px-4 py-2.5 text-xs font-medium text-red-700">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{errMsg}</span>
        </div>
      )}

      {/* Floor Budget Allocations */}
      <SectionCard
        title={
          <span className="inline-flex items-center gap-2">
            <Sliders className="h-4 w-4 text-[#0071E3]" />
            {L('Floor-wise Budget Allocations', 'தள வாரியான பட்ஜெட் ஒதுக்கீடு')}
          </span>
        }
        subtitle="Customize individual floor & common construction budget allocations"
        action={
          <span className="text-xs text-[#6E6E73] tabular-nums">
            Allocated: <strong>{formatINR(floorAllocSum)}</strong> / {formatINR(projectBudget)}
          </span>
        }
      >
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {floors.map((fl) => {
            const actual = actualByFloor.get(Number(fl.id)) || 0;
            const alloc = Number(fl.budget_allocation || 0);
            const pct = alloc > 0 ? Math.min(100, (actual / alloc) * 100) : 0;
            return (
              <div key={fl.id} className="rounded-2xl bg-[#F5F5F7] p-4 space-y-2.5 border border-black/[0.04]">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-[#1D1D1F]">{L(fl.name_en, fl.name_ta)}</span>
                  <span className="text-xs text-[#6E6E73] tabular-nums">
                    Actual: <strong>{formatINR(actual)}</strong> ({pct.toFixed(0)}%)
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-white overflow-hidden">
                  <div
                    className={`h-full rounded-full ${actual > alloc ? 'bg-[#FF3B30]' : 'bg-[#0071E3]'}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min="0"
                    step="10000"
                    value={fl.budget_allocation}
                    onChange={(e) =>
                      setFloors((prev) =>
                        prev.map((x) => (x.id === fl.id ? { ...x, budget_allocation: e.target.value } : x))
                      )
                    }
                    className="apple-input tabular-nums bg-white"
                  />
                  <Button
                    size="sm"
                    onClick={() => handleSaveFloor(fl)}
                    disabled={savingFloorId === fl.id}
                  >
                    {savingFloorId === fl.id ? 'Saving...' : 'Save'}
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      </SectionCard>

      {/* Category Budget Allocations */}
      <SectionCard
        title={L('Category-wise Budget Targets', 'வகை வாரியான பட்ஜெட் இலக்கு')}
        subtitle={`Sum of Construction Category Targets: ${formatINR(catAllocSum)}`}
        action={
          <Button size="sm" onClick={handleSaveCategories} disabled={savingCats}>
            <Save className="h-3.5 w-3.5" /> {savingCats ? 'Saving...' : 'Save Category Targets'}
          </Button>
        }
        noPadding
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-[#E5E5EA] bg-[#F5F5F7]/70 text-[11px] font-semibold uppercase text-[#6E6E73]">
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4 text-right">Target Allocation (₹)</th>
                <th className="py-3 px-4 text-right">Actual Spent</th>
                <th className="py-3 px-4 text-right">Variance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F2F2F7] tabular-nums">
              {allocations.map((a) => {
                const actual = actualByCat.get(Number(a.category_id)) || 0;
                const variance = Number(a.allocated_amount || 0) - actual;
                return (
                  <tr key={a.category_id} className="hover:bg-[#F5F5F7]/40 transition">
                    <td className="py-2.5 px-4 font-medium text-[#1D1D1F]">{L(a.name_en, a.name_ta)}</td>
                    <td className="py-2.5 px-4 text-right w-48">
                      <input
                        type="number"
                        min="0"
                        step="5000"
                        disabled={Boolean(a.is_land_cost)}
                        value={a.is_land_cost ? 0 : a.allocated_amount}
                        onChange={(e) =>
                          setAllocations((prev) =>
                            prev.map((x) =>
                              x.category_id === a.category_id
                                ? { ...x, allocated_amount: e.target.value }
                                : x
                            )
                          )
                        }
                        className="apple-input text-right text-xs disabled:bg-[#F5F5F7]"
                      />
                    </td>
                    <td className="py-2.5 px-4 text-right text-xs font-semibold">{formatINR(actual)}</td>
                    <td className="py-2.5 px-4 text-right text-xs font-semibold">
                      {a.is_land_cost ? (
                        <StatusBadge status="info">Excluded</StatusBadge>
                      ) : variance < 0 ? (
                        <StatusBadge status="unpaid">{formatINR(variance)}</StatusBadge>
                      ) : (
                        <StatusBadge status="paid">{formatINR(variance)}</StatusBadge>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </SectionCard>
    </div>
  );
}
