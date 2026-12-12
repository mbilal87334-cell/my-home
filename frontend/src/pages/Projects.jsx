import { useEffect, useState, useCallback } from 'react';
import {
  Plus,
  Search,
  Building2,
  MapPin,
  User,
  Layers,
  ArrowRight,
  Edit3,
  Archive,
  ArchiveRestore,
  Trash2,
  Globe2,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import { api } from '../services/api';
import { formatINR } from '../utils/format';
import { useLabel } from '../i18n/translations';
import ProjectPhoto from '../components/ProjectPhoto';
import ProjectModal from '../components/ProjectModal';
import { PageHeader, SectionCard, StatTile, StatusBadge, Button, Modal, EmptyState, FormField } from '../components/ui';

function getProjectStatusBadge(status, isArchived) {
  if (isArchived || status === 'Archived') return 'partial';
  if (status === 'Completed') return 'paid';
  if (status === 'Paused' || status === 'On Hold') return 'unpaid';
  return 'info';
}

export default function Projects({
  activeProjectId,
  isSuperAdmin = true,
  lang,
  onSelectProject,
  onOpenOverview,
  onProjectsChanged,
}) {
  const L = useLabel(lang);
  const [projects, setProjects] = useState([]);
  const [totals, setTotals] = useState({});
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [archiveTab, setArchiveTab] = useState('active'); // active | archived | all
  const [modalOpen, setModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deleteError, setDeleteError] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [banner, setBanner] = useState('');

  const loadProjects = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getProjects({ search, status: statusFilter, archived: archiveTab });
      setProjects(res.projects || []);
      setTotals(res.totals || {});
    } catch (err) {
      setBanner(err.message);
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, archiveTab]);

  useEffect(() => {
    loadProjects();
  }, [loadProjects]);

  const nextCodeHint = `MDH-${String(Math.max(1, (totals?.total_projects || projects.length) + 1)).padStart(4, '0')}`;

  const handleToggleArchive = async (p) => {
    try {
      await api.archiveProject(p.id, !Boolean(p.is_archived));
      await loadProjects();
      await onProjectsChanged?.();
    } catch (err) {
      setBanner(err.message);
    }
  };

  const handleConfirmDelete = async (e) => {
    e.preventDefault();
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    setDeleteError('');
    try {
      await api.deleteProject(deleteTarget.id, deleteConfirmText);
      const deletedId = deleteTarget.id;
      setDeleteTarget(null);
      setDeleteConfirmText('');
      await loadProjects();
      await onProjectsChanged?.(deletedId);
    } catch (err) {
      setDeleteError(err.message);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={L('Multi-Home Construction Portfolio', 'பல வீடு கட்டுமான தொகுப்பு')}
        title={L('My Construction Projects', 'என் கட்டுமான திட்டங்கள்')}
        subtitle={L(
          'Create, manage, archive, and switch between completely isolated house construction projects from one account.',
          'ஒவ்வொரு வீட்டின் செலவு, தளம், கூலி மற்றும் பட்ஜெட்டை தனித்தனியாக நிர்வகிக்கவும்.'
        )}
        actions={
          <>
            <Button variant="secondary" size="sm" onClick={onOpenOverview}>
              <Globe2 className="h-4 w-4 text-[#0071E3]" /> All Projects Overview
            </Button>
            {isSuperAdmin && (
              <Button
                variant="primary"
                size="sm"
                onClick={() => {
                  setEditingProject(null);
                  setModalOpen(true);
                }}
              >
                <Plus className="h-4 w-4" /> Add New House
              </Button>
            )}
          </>
        }
      />

      {/* Portfolio KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatTile label="Total Houses" value={totals.total_projects ?? projects.length} />
        <StatTile label="Active Projects" value={totals.active_projects ?? 0} tone="blue" />
        <StatTile label="Completed Houses" value={totals.completed_projects ?? 0} tone="green" />
        <StatTile label="Combined Active Budget" value={formatINR(totals.total_combined_budget || 0)} tone="purple" />
      </div>

      {banner && (
        <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-xs text-amber-900 flex items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            {banner}
          </span>
          <button type="button" onClick={() => setBanner('')} className="font-semibold">
            Dismiss
          </button>
        </div>
      )}

      {/* Search & Filters Bar */}
      <SectionCard>
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-1 flex-col sm:flex-row gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="h-4 w-4 text-[#86868B] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search house name, ID (MDH-...), owner, city..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="apple-input !pl-9"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="apple-input !w-full sm:!w-44"
            >
              <option value="">All Statuses</option>
              <option value="Not Started">Not Started</option>
              <option value="Started">Started</option>
              <option value="In Progress">In Progress</option>
              <option value="On Hold">On Hold</option>
              <option value="Completed">Completed</option>
            </select>
          </div>

          <div className="inline-flex rounded-xl bg-[#F5F5F7] p-1 border border-black/[0.04] self-start">
            {[
              { id: 'active', label: 'Active Houses' },
              { id: 'archived', label: 'Archived' },
              { id: 'all', label: 'All' },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setArchiveTab(t.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  archiveTab === t.id ? 'bg-[#1D1D1F] text-white shadow-xs' : 'text-[#6E6E73]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>
      </SectionCard>

      {/* House Cards Grid */}
      {loading ? (
        <div className="erp-card p-10 text-center text-sm text-[#86868B]">Loading construction projects...</div>
      ) : projects.length === 0 ? (
        <SectionCard>
          <EmptyState
            icon={Building2}
            title="No houses match your filters"
            description="Add a new house project or clear your search/status filter."
            action={
              <Button
                size="sm"
                onClick={() => {
                  setEditingProject(null);
                  setModalOpen(true);
                }}
              >
                <Plus className="h-4 w-4" /> Add New House
              </Button>
            }
          />
        </SectionCard>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {projects.map((p) => {
            const k = p.kpis || {};
            const isSelected = Number(p.id) === Number(activeProjectId);
            const pct = Math.min(100, Number(k.budget_used_pct || 0));

            return (
              <div
                key={p.id}
                className={`erp-card p-5 flex flex-col justify-between gap-4 transition hover:shadow-md ${
                  isSelected ? 'ring-2 ring-[#0071E3] bg-blue-50/15' : ''
                }`}
              >
                <div className="space-y-3.5">
                  {/* Card Top Header */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <ProjectPhoto
                        project={p}
                        className="h-14 w-14 rounded-2xl border border-black/[0.08] shadow-xs"
                        iconClass="h-6 w-6"
                      />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5 mb-0.5">
                          <span className="rounded-md bg-[#F5F5F7] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#424245]">
                            {p.project_code || `MDH-${String(p.id).padStart(4, '0')}`}
                          </span>
                          {isSelected && (
                            <span className="inline-flex items-center gap-0.5 rounded-md bg-[#0071E3] px-1.5 py-0.5 text-[10px] font-bold text-white">
                              <CheckCircle2 className="h-2.5 w-2.5" /> ACTIVE
                            </span>
                          )}
                        </div>
                        <h3 className="text-base font-bold text-[#1D1D1F] truncate" title={p.project_name}>
                          {p.project_name}
                        </h3>
                        <p className="text-xs text-[#6E6E73] truncate">{p.construction_type || 'Independent House'}</p>
                      </div>
                    </div>

                    <StatusBadge status={getProjectStatusBadge(p.status, p.is_archived)}>
                      {p.is_archived ? 'Archived' : p.status}
                    </StatusBadge>
                  </div>

                  {/* Metadata */}
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#6E6E73]">
                    {p.owner_name && (
                      <span className="inline-flex items-center gap-1">
                        <User className="h-3.5 w-3.5 text-[#86868B]" /> {p.owner_name}
                      </span>
                    )}
                    {(p.city || p.location) && (
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5 text-[#86868B]" /> {p.city || p.location}
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1">
                      <Layers className="h-3.5 w-3.5 text-[#86868B]" /> {p.floor_count || p.floors?.length || 4} scopes
                    </span>
                  </div>

                  {/* Financial Progress Box */}
                  <div className="rounded-2xl bg-[#F5F5F7] p-3.5 space-y-2 border border-black/[0.04]">
                    <div className="grid grid-cols-3 gap-2 text-xs">
                      <div>
                        <span className="text-[10.5px] text-[#6E6E73] block">Budget</span>
                        <strong className="tabular-nums text-[#1D1D1F]">{formatINR(k.total_budget || p.total_budget)}</strong>
                      </div>
                      <div>
                        <span className="text-[10.5px] text-[#6E6E73] block">Spent</span>
                        <strong className="tabular-nums text-[#0071E3]">{formatINR(k.total_amount_spent || 0)}</strong>
                      </div>
                      <div>
                        <span className="text-[10.5px] text-[#6E6E73] block">Remaining</span>
                        <strong className={`tabular-nums ${(k.remaining_budget || 0) < 0 ? 'text-red-600' : 'text-emerald-700'}`}>
                          {formatINR(k.remaining_budget ?? p.total_budget)}
                        </strong>
                      </div>
                    </div>

                    <div className="h-2 rounded-full bg-white overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${k.is_over_budget ? 'bg-[#FF3B30]' : 'bg-[#0071E3]'}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <div className="flex justify-between text-[11px] text-[#6E6E73] tabular-nums">
                      <span>{k.budget_used_pct || 0}% utilized</span>
                      <span>Progress: {k.construction_progress_pct || 0}%</span>
                    </div>
                  </div>
                </div>

                {/* Card Actions */}
                <div className="flex items-center gap-2 pt-1 border-t border-[#F2F2F7]">
                  <Button
                    variant={isSelected ? 'dark' : 'primary'}
                    size="sm"
                    className="flex-1"
                    onClick={() => onSelectProject(p.id, true)}
                  >
                    {isSelected ? 'Open Dashboard' : 'Manage House'}
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingProject(p);
                      setModalOpen(true);
                    }}
                    className="h-8 w-8 rounded-xl border border-[#D2D2D7] bg-white flex items-center justify-center text-[#0071E3] hover:bg-blue-50"
                    title="Edit house details & floors"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                  </button>
                  {isSuperAdmin && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleToggleArchive(p)}
                        className="h-8 w-8 rounded-xl border border-[#D2D2D7] bg-white flex items-center justify-center text-[#6E6E73] hover:bg-[#F5F5F7]"
                        title={p.is_archived ? 'Unarchive house' : 'Archive completed house'}
                      >
                        {p.is_archived ? <ArchiveRestore className="h-3.5 w-3.5" /> : <Archive className="h-3.5 w-3.5" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setDeleteError('');
                          setDeleteConfirmText('');
                          setDeleteTarget(p);
                        }}
                        className="h-8 w-8 rounded-xl border border-[#D2D2D7] bg-white flex items-center justify-center text-[#FF3B30] hover:bg-red-50"
                        title="Delete house (with safety snapshot)"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Edit House Modal */}
      <ProjectModal
        open={modalOpen}
        editingProject={editingProject}
        nextCodeHint={nextCodeHint}
        onClose={() => setModalOpen(false)}
        onSaved={async (savedId) => {
          await loadProjects();
          await onProjectsChanged?.(savedId);
        }}
      />

      {/* Strong Confirmation Delete Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Confirm House Project Deletion"
        subtitle="Strong confirmation required — an automatic backup snapshot is saved first"
        maxWidth="max-w-md"
        footer={
          <>
            <Button variant="secondary" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button
              type="submit"
              form="delete-house-form"
              variant="danger"
              disabled={
                deleting ||
                deleteConfirmText.trim().toLowerCase() !== String(deleteTarget?.project_name || '').trim().toLowerCase()
              }
            >
              {deleting ? 'Deleting...' : 'Delete Project Safely'}
            </Button>
          </>
        }
      >
        {deleteError && (
          <div className="mb-3 rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
            {deleteError}
          </div>
        )}
        <form id="delete-house-form" onSubmit={handleConfirmDelete} className="space-y-4">
          <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900 space-y-1">
            <p className="font-semibold">This will archive & hide "{deleteTarget?.project_name}" from active dashboards.</p>
            <p>All historical ledgers are automatically backed up in cloud snapshots before removal.</p>
          </div>
          <FormField
            label={`Type exact house name "${deleteTarget?.project_name || ''}" to confirm`}
            required
          >
            <input
              type="text"
              required
              value={deleteConfirmText}
              onChange={(e) => setDeleteConfirmText(e.target.value)}
              className="apple-input"
              placeholder={deleteTarget?.project_name || ''}
            />
          </FormField>
        </form>
      </Modal>
    </div>
  );
}
