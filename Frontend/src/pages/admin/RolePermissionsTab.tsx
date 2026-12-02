import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import api from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import {
  Shield,
  Users,
  Package,
  Building2,
  Target,
  Activity,
  FileText,
  ShoppingCart,
  CreditCard,
  Boxes,
  Truck,
  Award,
  BarChart3,
  Settings,
  LayoutDashboard,
  ShieldCheck,
  ChevronDown,
  ChevronRight,
  Search,
  Check,
  Lock,
  RotateCcw,
  Edit3,
  CheckCircle2,
  AlertCircle,
  X,
} from 'lucide-react';

interface ModuleItem {
  id: string;
  key: string;
  name: string;
  description: string;
  icon: string;
  route: string;
  parentKey?: string | null;
  displayOrder: number;
}

interface RoleDetail {
  id: string;
  name: string;
  description: string;
  permissions: string[];
  modules: string[];
  moduleCount: number;
  permissionCount: number;
  updatedAt?: string;
  updatedBy?: string;
}

const ICON_MAP: Record<string, React.ElementType> = {
  LayoutDashboard,
  Users,
  Building2,
  Package,
  Target,
  Activity,
  FileText,
  ShoppingCart,
  ShieldCheck,
  CreditCard,
  Award,
  Boxes,
  Truck,
  BarChart3,
  Settings,
  Shield,
};

export const RolePermissionsTab: React.FC = () => {
  const queryClient = useQueryClient();
  const { refreshAuth } = useAuth();
  const [expandedCards, setExpandedCards] = useState<Record<string, boolean>>({});
  const [editingRole, setEditingRole] = useState<RoleDetail | null>(null);
  const [originalModules, setOriginalModules] = useState<string[]>([]);
  const [selectedModules, setSelectedModules] = useState<string[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const showToast = (type: 'success' | 'error', message: string) => {
    setToast({ type, message });
    setTimeout(() => setToast(null), 4000);
  };

  const { data: rolesRes, isLoading } = useQuery({
    queryKey: ['admin-roles'],
    queryFn: async () => (await api.get('/admin/roles')) as any,
  });

  const meta = rolesRes?.meta || {};
  const roleDetails: RoleDetail[] = meta.roles || [];
  const modules: ModuleItem[] = meta.modules || [];
  const protectedSuperAdminModules: string[] = meta.protectedSuperAdminModules || ['system_administration'];
  const summary = meta.summary || {
    totalRoles: roleDetails.length,
    totalModules: modules.length,
    totalAvailablePermissions: 0,
    totalAssignedPermissions: 0,
    lastUpdated: null,
  };

  const moduleNameByKey = useMemo(() => {
    const map = new Map<string, string>();
    modules.forEach((m) => map.set(m.key, m.name));
    return map;
  }, [modules]);

  const updateMutation = useMutation({
    mutationFn: async ({ role, moduleKeys }: { role: string; moduleKeys: string[] }) =>
      api.put(`/admin/roles/${role}`, { modules: moduleKeys }),
    onSuccess: async (res: any) => {
      queryClient.invalidateQueries({ queryKey: ['admin-roles'] });
      queryClient.invalidateQueries({ queryKey: ['admin-audit-logs'] });
      await refreshAuth();
      setShowConfirmModal(false);
      setEditingRole(null);
      setModalError(null);
      showToast('success', res?.message || 'Role module access updated and persisted.');
    },
    onError: (err: any) => {
      setShowConfirmModal(false);
      setModalError(err?.response?.data?.message || err?.message || 'Failed to update role modules.');
    },
  });

  const openEditor = (role: RoleDetail) => {
    setEditingRole(role);
    const initialMods = [...(role.modules || [])];
    setOriginalModules(initialMods);
    setSelectedModules(initialMods);
    setSearchTerm('');
    setModalError(null);
  };

  const isProtectedModule = (moduleKey: string) =>
    editingRole?.name === 'SUPER_ADMIN' && protectedSuperAdminModules.includes(moduleKey);

  const toggleModule = (moduleKey: string) => {
    if (isProtectedModule(moduleKey) && selectedModules.includes(moduleKey)) {
      setModalError('System & RBAC Administration is protected for SUPER_ADMIN and cannot be removed.');
      return;
    }
    setModalError(null);
    setSelectedModules((prev) =>
      prev.includes(moduleKey) ? prev.filter((k) => k !== moduleKey) : [...prev, moduleKey]
    );
  };

  const filteredModules = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return modules;
    return modules.filter(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        (m.description || '').toLowerCase().includes(q)
    );
  }, [modules, searchTerm]);

  const diffSummary = useMemo(() => {
    const origSet = new Set(originalModules);
    const currSet = new Set(selectedModules);
    const added = selectedModules.filter((k) => !origSet.has(k));
    const removed = originalModules.filter((k) => !currSet.has(k));
    return {
      currentCount: originalModules.length,
      added,
      removed,
      finalCount: selectedModules.length,
      hasChanges: added.length > 0 || removed.length > 0,
    };
  }, [originalModules, selectedModules]);

  if (isLoading) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-xs text-slate-500">
        Loading Role & Permission registry...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 px-4 py-3 rounded-xl shadow-lg border text-xs font-semibold flex items-center gap-2 ${
            toast.type === 'success'
              ? 'bg-emerald-600 text-white border-emerald-500'
              : 'bg-rose-600 text-white border-rose-500'
          }`}
        >
          {toast.type === 'success' ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
          <span>{toast.message}</span>
        </div>
      )}

      {/* A. Page Header & Summary Cards */}
      <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-100">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200">
              <Shield className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900">Role & Permission Management</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Manage role-based access, module permissions and application security from one centralized location.
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 text-slate-700 text-xs font-semibold border border-slate-200">
            <Lock className="w-3.5 h-3.5 text-emerald-600" />
            PostgreSQL Module RBAC
          </span>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mt-5">
          <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/70">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Total Roles</div>
            <div className="text-2xl font-bold text-slate-900 mt-1">{summary.totalRoles}</div>
          </div>
          <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/70">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Registered Modules</div>
            <div className="text-2xl font-bold text-slate-900 mt-1">{summary.totalModules ?? modules.length}</div>
          </div>
          <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/50">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700">Assigned Permissions</div>
            <div className="text-2xl font-bold text-emerald-900 mt-1">{summary.totalAssignedPermissions}</div>
          </div>
          <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/70">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Last Updated</div>
            <div className="text-sm font-bold text-slate-900 mt-2">
              {summary.lastUpdated ? new Date(summary.lastUpdated).toLocaleString('en-SG') : 'Initial Seed'}
            </div>
          </div>
        </div>
      </div>

      {/* B. Modern Role Cards (2-col desktop, 1-col mobile) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {roleDetails.map((role) => {
          const isExpanded = Boolean(expandedCards[role.name]);
          const assignedMods = role.modules || [];
          const visibleMods = isExpanded ? assignedMods : assignedMods.slice(0, 5);
          const hiddenCount = Math.max(0, assignedMods.length - 5);

          return (
            <div
              key={role.name}
              className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm hover:border-slate-300 transition-all flex flex-col justify-between gap-4"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-base font-bold text-slate-900 tracking-tight">{role.name}</h3>
                      {role.name === 'SUPER_ADMIN' && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-100 text-purple-800 border border-purple-200">
                          Protected
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 mt-1 leading-relaxed">{role.description}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => openEditor(role)}
                    className="shrink-0 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-sm"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    Edit Permissions
                  </button>
                </div>

                {/* Compact Module Chips */}
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {visibleMods.map((modKey) => (
                    <span
                      key={modKey}
                      className="px-2.5 py-1 rounded-md bg-emerald-50 border border-emerald-200 text-[11px] font-medium text-emerald-800"
                    >
                      {moduleNameByKey.get(modKey) || modKey}
                    </span>
                  ))}
                  {!isExpanded && hiddenCount > 0 && (
                    <span className="px-2.5 py-1 rounded-md bg-slate-100 border border-slate-200 text-[11px] font-semibold text-slate-600">
                      +{hiddenCount} more
                    </span>
                  )}
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                <div className="font-semibold text-slate-600">
                  <span className="text-slate-900">{role.moduleCount}</span> Modules{' '}
                  <span className="text-slate-300 mx-1">|</span>{' '}
                  <span className="text-slate-900">{role.permissionCount}</span> Permissions
                </div>
                {assignedMods.length > 5 && (
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedCards((prev) => ({ ...prev, [role.name]: !prev[role.name] }))
                    }
                    className="text-emerald-700 hover:text-emerald-800 font-semibold flex items-center gap-1"
                  >
                    {isExpanded ? 'Collapse' : 'View All Modules'}
                    {isExpanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* 2. Simplified Module-Level Edit Role Permissions Modal */}
      {editingRole && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden">
            {/* Modal Header */}
            <div className="px-6 py-4 bg-slate-900 text-white flex items-start justify-between gap-4 shrink-0">
              <div>
                <div className="flex items-center gap-2.5">
                  <h3 className="text-base font-bold">Edit Role Permissions</h3>
                  <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 text-xs font-mono font-semibold">
                    Selected Role: {editingRole.name}
                  </span>
                </div>
                <p className="text-xs text-slate-300 mt-1">
                  Select the application modules accessible to this role. All module permissions are mapped automatically.
                </p>
              </div>
              <div className="flex items-center gap-3">
                <span className="px-3 py-1 rounded-lg bg-slate-800 border border-slate-700 text-xs font-semibold text-emerald-300">
                  Selected: {selectedModules.length} Modules
                </span>
                <button
                  type="button"
                  onClick={() => setEditingRole(null)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
                  aria-label="Close modal"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Search Modules */}
            <div className="px-6 py-3 border-b border-slate-200 bg-slate-50 shrink-0">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search application modules..."
                  className="w-full pl-9 pr-4 py-2 bg-white border border-slate-300 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
              {modalError && (
                <div className="mt-2 px-3 py-2 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium">
                  {modalError}
                </div>
              )}
            </div>

            {/* Module-Only Selection List (No individual permissions displayed) */}
            <div className="flex-1 overflow-y-auto p-6 space-y-2.5">
              {filteredModules.map((mod) => {
                const Icon = ICON_MAP[mod.icon] || Shield;
                const checked = selectedModules.includes(mod.key);
                const locked = isProtectedModule(mod.key);

                return (
                  <label
                    key={mod.key}
                    className={`p-3.5 rounded-xl border cursor-pointer flex items-center justify-between gap-4 transition-all ${
                      checked
                        ? 'bg-emerald-50/70 border-emerald-400 shadow-xs'
                        : 'bg-white border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={locked && checked}
                        onChange={() => toggleModule(mod.key)}
                        className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 shrink-0"
                      />
                      <div
                        className={`p-2 rounded-lg border shrink-0 ${
                          checked
                            ? 'bg-emerald-100 border-emerald-200 text-emerald-700'
                            : 'bg-slate-50 border-slate-200 text-slate-600'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-slate-900">{mod.name}</span>
                          {locked && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-purple-100 text-purple-700 text-[10px] font-semibold">
                              <Lock className="w-2.5 h-2.5" />
                              Protected
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500 truncate mt-0.5">{mod.description}</p>
                      </div>
                    </div>

                    {checked && <Check className="w-4 h-4 text-emerald-600 shrink-0" />}
                  </label>
                );
              })}

              {filteredModules.length === 0 && (
                <div className="text-center py-8 text-xs text-slate-500">
                  No modules match "{searchTerm}".
                </div>
              )}

              {/* Change Summary Before Saving */}
              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-2 mt-4">
                <div className="text-xs font-bold text-slate-800 uppercase tracking-wider">Change Summary</div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div>
                    <span className="text-slate-500">Currently Assigned:</span>{' '}
                    <strong className="text-slate-900">{diffSummary.currentCount}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">Modules Added:</span>{' '}
                    <strong className="text-emerald-700">+{diffSummary.added.length}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">Modules Removed:</span>{' '}
                    <strong className="text-rose-700">-{diffSummary.removed.length}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">Final Modules:</span>{' '}
                    <strong className="text-slate-900">{diffSummary.finalCount}</strong>
                  </div>
                </div>
                {(diffSummary.added.length > 0 || diffSummary.removed.length > 0) && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {diffSummary.added.map((k) => (
                      <span key={`add-${k}`} className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-semibold">
                        + {moduleNameByKey.get(k) || k}
                      </span>
                    ))}
                    {diffSummary.removed.map((k) => (
                      <span key={`rem-${k}`} className="px-2 py-0.5 rounded bg-rose-100 text-rose-800 text-[10px] font-semibold">
                        - {moduleNameByKey.get(k) || k}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Fixed Modal Footer */}
            <div className="px-6 py-4 bg-white border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setSelectedModules([...originalModules]);
                  setModalError(null);
                }}
                disabled={!diffSummary.hasChanges}
                className="px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 flex items-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset Changes
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setEditingRole(null)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={!diffSummary.hasChanges || updateMutation.isPending}
                  onClick={() => setShowConfirmModal(true)}
                  className="px-5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold disabled:opacity-50 shadow-sm"
                >
                  Save Changes
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Dialog */}
      {showConfirmModal && editingRole && (
        <div className="fixed inset-0 z-[60] bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-md w-full p-5 space-y-4 shadow-xl border border-slate-200">
            <h4 className="text-base font-bold text-slate-900">Confirm Module Access Update</h4>
            <p className="text-xs text-slate-600 leading-relaxed">
              Apply module changes to <strong>{editingRole.name}</strong>?{' '}
              <span className="text-emerald-700 font-semibold">+{diffSummary.added.length} added</span>,{' '}
              <span className="text-rose-700 font-semibold">-{diffSummary.removed.length} removed</span>{' '}
              (Final: <strong>{diffSummary.finalCount} modules</strong>).
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowConfirmModal(false)}
                className="px-4 py-2 border border-slate-300 rounded-lg text-xs font-semibold text-slate-700"
              >
                Back
              </button>
              <button
                type="button"
                disabled={updateMutation.isPending}
                onClick={() => updateMutation.mutate({ role: editingRole.name, moduleKeys: selectedModules })}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold disabled:opacity-50"
              >
                {updateMutation.isPending ? 'Saving...' : 'Confirm & Save'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
