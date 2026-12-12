import { useEffect, useState, useCallback } from 'react';
import { Save, CheckCircle2, Sliders } from 'lucide-react';
import { api } from '../services/api';
import { formatINR } from '../utils/format';
import { useLabel } from '../i18n/translations';

export default function Budget({ analytics, lang, onDataChanged }) {
  const L = useLabel(lang);
  const [floors, setFloors] = useState([]);
  const [allocations, setAllocations] = useState([]);
  const [savedMsg, setSavedMsg] = useState('');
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
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSaveFloor = async (fl) => {
    await api.updateFloor(fl.id, { budget_allocation: Number(fl.budget_allocation) });
    setSavedMsg(`Saved allocation for ${fl.name_en}`);
    setTimeout(() => setSavedMsg(''), 2500);
    await onDataChanged?.();
  };

  const handleSaveCategories = async () => {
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

  if (loading) return <div className="apple-card p-10 text-center text-sm text-[#86868B]">Loading budget planner...</div>;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#1D1D1F]">
          {L('Budget Management (₹65,00,000 Construction)', 'பட்ஜெட் மேலாண்மை (₹65,00,000)')}
        </h1>
        <p className="text-sm text-[#6E6E73]">
          {L(
            'Allocate and monitor your ₹65,00,000 construction budget across floors and categories (Land cost excluded).',
            'நிலத்தின் விலையைத் தவிர்த்து ₹65,00,000 கட்டுமான பட்ஜெட்டை தளங்கள் மற்றும் வகைகள் வாரியாக திட்டமிடவும்.'
          )}
        </p>
      </div>

      {savedMsg && (
        <div className="flex items-center gap-2 rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs font-medium text-emerald-800">
          <CheckCircle2 className="h-4 w-4" />
          <span>{savedMsg}</span>
        </div>
      )}

      {/* Floor Budget Allocations */}
      <div className="apple-card p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h2 className="text-base font-semibold flex items-center gap-2">
            <Sliders className="h-4 w-4 text-[#0071E3]" />
            {L('Floor-wise Budget Allocations', 'தள வாரியான பட்ஜெட் ஒதுக்கீடு')}
          </h2>
          <span className="text-xs text-[#6E6E73] tabular-nums">
            Total Floor Allocations: <strong>{formatINR(floorAllocSum)}</strong> / ₹65,00,000
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {floors.map((fl) => {
            const actual = actualByFloor.get(Number(fl.id)) || 0;
            return (
              <div key={fl.id} className="rounded-2xl bg-[#F5F5F7] p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold">{L(fl.name_en, fl.name_ta)}</span>
                  <span className="text-xs text-[#6E6E73] tabular-nums">
                    Actual: <strong>{formatINR(actual)}</strong>
                  </span>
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
                    className="apple-input tabular-nums"
                  />
                  <button
                    type="button"
                    onClick={() => handleSaveFloor(fl)}
                    className="rounded-xl bg-[#0071E3] px-3.5 py-2 text-xs font-medium text-white shrink-0"
                  >
                    Save
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Category Budget Allocations */}
      <div className="apple-card overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E5E5EA] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold">
              {L('Category-wise Budget Targets', 'வகை வாரியான பட்ஜெட் இலக்கு')}
            </h2>
            <p className="text-xs text-[#86868B] tabular-nums">
              Sum of Construction Category Targets: <strong>{formatINR(catAllocSum)}</strong>
            </p>
          </div>
          <button
            type="button"
            onClick={handleSaveCategories}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0071E3] px-4 py-2 text-xs font-medium text-white"
          >
            <Save className="h-3.5 w-3.5" /> Save Category Targets
          </button>
        </div>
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
                  <tr key={a.category_id}>
                    <td className="py-2.5 px-4 font-medium">
                      {L(a.name_en, a.name_ta)}
                    </td>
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
                        className="apple-input text-right !py-1 text-xs disabled:bg-[#F5F5F7]"
                      />
                    </td>
                    <td className="py-2.5 px-4 text-right text-xs font-semibold">{formatINR(actual)}</td>
                    <td
                      className={`py-2.5 px-4 text-right text-xs font-semibold ${
                        variance < 0 && !a.is_land_cost ? 'text-red-600' : 'text-emerald-700'
                      }`}
                    >
                      {a.is_land_cost ? 'Excluded' : formatINR(variance)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
