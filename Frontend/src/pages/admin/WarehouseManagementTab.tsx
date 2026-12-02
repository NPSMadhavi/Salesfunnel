import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../../services/api';
import {
  Boxes,
  Plus,
  Search,
  Eye,
  Pencil,
  Power,
  AlertTriangle,
  X,
  ChevronLeft,
  ChevronRight,
  ShieldAlert,
  ThermometerSnowflake,
} from 'lucide-react';

const emptyForm = {
  name: '',
  code: '',
  warehouseType: 'Regional Distribution Center',
  warehouseManager: '',
  contactPerson: '',
  contactPhone: '',
  contactEmail: '',
  address: '',
  addressLine2: '',
  city: '',
  state: '',
  country: 'India',
  pinCode: '',
  totalCapacity: 25000,
  capacityUnit: 'KG',
  storageConditions: 'Dry, Ventilated, Ambient (15-30°C)',
  description: '',
  isActive: true,
  supportedCategories: 'Industrial Solvents, Resins & Polymers, Pigments',
  supportedStorageTypes: 'Drums, IBC Totes, Pallets',
  hazmatCapable: true,
  tempControlled: false,
};

export const WarehouseManagementTab: React.FC = () => {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [locationFilter, setLocationFilter] = useState('');
  const [page, setPage] = useState(1);
  const limit = 10;

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingWh, setEditingWh] = useState<any | null>(null);
  const [viewWh, setViewWh] = useState<any | null>(null);
  const [deactivateTarget, setDeactivateTarget] = useState<any | null>(null);
  const [form, setForm] = useState({ ...emptyForm });
  const [formError, setFormError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const showToast = (type: 'success' | 'error', message: string) => {
    setToast({ type, message });
    setTimeout(() => setToast(null), 4000);
  };

  const { data: warehousesRes, isLoading } = useQuery({
    queryKey: ['admin-warehouses', search, statusFilter, locationFilter, page],
    queryFn: async () => {
      const params = new URLSearchParams({
        page: String(page),
        limit: String(limit),
      });
      if (search.trim()) params.set('search', search.trim());
      if (statusFilter !== 'ALL') params.set('status', statusFilter);
      if (locationFilter.trim()) params.set('location', locationFilter.trim());
      return (await api.get(`/warehouses?${params.toString()}`)) as any;
    },
  });

  const warehouses: any[] = warehousesRes?.data || [];
  const summary = warehousesRes?.summary || { total: 0, active: 0, inactive: 0 };
  const pagination = warehousesRes?.pagination || { page: 1, totalPages: 1, total: 0 };

  const saveMutation = useMutation({
    mutationFn: async (payload: any) => {
      if (editingWh) {
        return api.put(`/warehouses/${editingWh.id}`, payload);
      }
      return api.post('/warehouses', payload);
    },
    onSuccess: (res: any) => {
      queryClient.invalidateQueries({ queryKey: ['admin-warehouses'] });
      queryClient.invalidateQueries({ queryKey: ['warehouses'] });
      setIsFormOpen(false);
      setEditingWh(null);
      setForm({ ...emptyForm });
      showToast('success', res?.message || 'Warehouse saved successfully');
    },
    onError: (err: any) => {
      const msg =
        err?.response?.data?.errors?.[0]?.message ||
        err?.response?.data?.message ||
        err?.message ||
        'Failed to save warehouse';
      setFormError(msg);
    },
  });

  const statusMutation = useMutation({
    mutationFn: async ({ id, isActive }: { id: string; isActive: boolean }) =>
      api.patch(`/warehouses/${id}/status`, { isActive }),
    onSuccess: (res: any) => {
      queryClient.invalidateQueries({ queryKey: ['admin-warehouses'] });
      queryClient.invalidateQueries({ queryKey: ['warehouses'] });
      setDeactivateTarget(null);
      showToast('success', res?.message || 'Warehouse status updated');
    },
    onError: (err: any) => {
      showToast('error', err?.response?.data?.message || err?.message || 'Failed to update status');
    },
  });

  const openCreate = () => {
    setEditingWh(null);
    setForm({ ...emptyForm });
    setFormError(null);
    setIsFormOpen(true);
  };

  const openEdit = (wh: any) => {
    setEditingWh(wh);
    setForm({
      name: wh.name || '',
      code: wh.code || '',
      warehouseType: wh.warehouseType || 'Regional Distribution Center',
      warehouseManager: wh.warehouseManager || '',
      contactPerson: wh.contactPerson || '',
      contactPhone: wh.contactPhone || '',
      contactEmail: wh.contactEmail || '',
      address: wh.address || '',
      addressLine2: wh.addressLine2 || '',
      city: wh.city || '',
      state: wh.state || '',
      country: wh.country || 'India',
      pinCode: wh.pinCode || '',
      totalCapacity: Number(wh.totalCapacity || 10000),
      capacityUnit: wh.capacityUnit || 'KG',
      storageConditions: wh.storageConditions || '',
      description: wh.description || '',
      isActive: wh.isActive !== false,
      supportedCategories: wh.supportedCategories || '',
      supportedStorageTypes: wh.supportedStorageTypes || '',
      hazmatCapable: wh.hazmatCapable !== false,
      tempControlled: Boolean(wh.tempControlled),
    });
    setFormError(null);
    setIsFormOpen(true);
  };

  const openView = async (wh: any) => {
    try {
      const res: any = await api.get(`/warehouses/${wh.id}`);
      setViewWh(res.data || wh);
    } catch {
      setViewWh(wh);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!form.name.trim()) return setFormError('Warehouse Name is mandatory.');
    if (!form.address.trim()) return setFormError('Address Line 1 is mandatory.');
    if (!form.city.trim()) return setFormError('City is mandatory.');
    if (!form.state.trim()) return setFormError('State is mandatory.');
    if (Number(form.totalCapacity) <= 0) return setFormError('Total Storage Capacity must be greater than zero.');

    saveMutation.mutate({
      ...form,
      code: form.code.trim() || undefined,
      totalCapacity: Number(form.totalCapacity),
      contactEmail: form.contactEmail.trim() || null,
      contactPhone: form.contactPhone.trim() || null,
    });
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Warehouse Management</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Manage chemical warehouses, storage capacity, hazard capabilities, and active dispatch locations.
          </p>
        </div>
        <button
          onClick={openCreate}
          className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 shadow-sm transition-colors"
        >
          <Plus className="w-4 h-4" />
          <span>Add Warehouse</span>
        </button>
      </div>

      {/* KPI Summary */}
      <div className="grid grid-cols-3 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
          <p className="text-[11px] font-semibold text-slate-500 uppercase">Total Warehouses</p>
          <p className="text-2xl font-black text-slate-900 mt-1">{summary.total}</p>
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
          <p className="text-[11px] font-semibold text-emerald-600 uppercase">Active Warehouses</p>
          <p className="text-2xl font-black text-emerald-700 mt-1">{summary.active}</p>
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
          <p className="text-[11px] font-semibold text-slate-500 uppercase">Inactive Warehouses</p>
          <p className="text-2xl font-black text-slate-700 mt-1">{summary.inactive}</p>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search by warehouse name or code..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-300 focus:outline-none focus:border-emerald-500"
          />
        </div>
        <div className="flex flex-wrap gap-2">
          <input
            type="text"
            placeholder="Filter by city / state..."
            value={locationFilter}
            onChange={(e) => {
              setLocationFilter(e.target.value);
              setPage(1);
            }}
            className="text-xs px-3 py-2 rounded-lg border border-slate-300"
          />
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="text-xs px-3 py-2 rounded-lg border border-slate-300 bg-white"
          >
            <option value="ALL">All Statuses</option>
            <option value="ACTIVE">Active Only</option>
            <option value="INACTIVE">Inactive Only</option>
          </select>
        </div>
      </div>

      {/* Data Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
        {isLoading ? (
          <div className="p-8 text-center text-xs text-slate-500">Loading warehouses...</div>
        ) : warehouses.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-500">
            <Boxes className="w-8 h-8 text-slate-300 mx-auto mb-2" />
            No warehouses match your current filters.
          </div>
        ) : (
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase font-semibold">
              <tr>
                <th className="py-3 px-4">Code / ID</th>
                <th className="py-3 px-4">Warehouse Name & Type</th>
                <th className="py-3 px-4">Manager & Contact</th>
                <th className="py-3 px-4">City / State / Country</th>
                <th className="py-3 px-4">Capacity & Utilization</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {warehouses.map((wh) => {
                const cap = Number(wh.totalCapacity || 10000);
                const util = Number(wh.currentUtilization || 0);
                const pct = Math.min(100, Math.round((util / Math.max(1, cap)) * 100));
                return (
                  <tr key={wh.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-mono">
                      <p className="font-bold text-slate-900">{wh.code}</p>
                      <p className="text-[10px] text-slate-400 truncate max-w-[90px]" title={wh.id}>
                        {wh.id.slice(0, 8)}...
                      </p>
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-bold text-slate-900">{wh.name}</p>
                      <div className="flex items-center gap-1.5 mt-0.5 text-[10px] text-slate-500">
                        <span>{wh.warehouseType || 'Distribution Center'}</span>
                        {wh.hazmatCapable && (
                          <span className="inline-flex items-center gap-0.5 text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded font-semibold">
                            <ShieldAlert className="w-2.5 h-2.5" /> Hazmat
                          </span>
                        )}
                        {wh.tempControlled && (
                          <span className="inline-flex items-center gap-0.5 text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded font-semibold">
                            <ThermometerSnowflake className="w-2.5 h-2.5" /> Temp
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-semibold text-slate-800">{wh.warehouseManager || wh.contactPerson || '—'}</p>
                      <p className="text-[10px] text-slate-500">{wh.contactPhone || '—'}</p>
                    </td>
                    <td className="py-3 px-4 text-slate-700">
                      <p>{[wh.city, wh.state].filter(Boolean).join(', ') || wh.location}</p>
                      <p className="text-[10px] text-slate-400">{wh.country || 'India'}</p>
                    </td>
                    <td className="py-3 px-4 min-w-[160px]">
                      <div className="flex justify-between text-[11px] mb-1">
                        <span className="font-semibold text-slate-800">
                          {util.toLocaleString()} / {cap.toLocaleString()} {wh.capacityUnit || 'KG'}
                        </span>
                        <span className="text-slate-500">{pct}%</span>
                      </div>
                      <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                        <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${pct}%` }} />
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          wh.isActive ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-600'
                        }`}
                      >
                        {wh.isActive ? 'ACTIVE' : 'INACTIVE'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap space-x-1">
                      <button
                        onClick={() => openView(wh)}
                        title="View Warehouse"
                        className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100"
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => openEdit(wh)}
                        title="Edit Warehouse"
                        className="p-1.5 rounded-lg text-blue-600 hover:bg-blue-50"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      {wh.isActive ? (
                        <button
                          onClick={() => setDeactivateTarget(wh)}
                          title="Deactivate Warehouse"
                          className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50"
                        >
                          <Power className="w-3.5 h-3.5" />
                        </button>
                      ) : (
                        <button
                          onClick={() => statusMutation.mutate({ id: wh.id, isActive: true })}
                          title="Activate Warehouse"
                          className="p-1.5 rounded-lg text-emerald-600 hover:bg-emerald-50"
                        >
                          <Power className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}

        {/* Pagination */}
        <div className="px-4 py-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
          <span>
            Showing page <strong>{pagination.page}</strong> of <strong>{pagination.totalPages}</strong> (
            {pagination.total} total)
          </span>
          <div className="flex gap-1">
            <button
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="p-1.5 rounded-lg border border-slate-200 disabled:opacity-40 hover:bg-slate-50"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              disabled={page >= pagination.totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="p-1.5 rounded-lg border border-slate-200 disabled:opacity-40 hover:bg-slate-50"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Create / Edit Warehouse Modal */}
      {isFormOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-3xl max-h-[90vh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between sticky top-0 bg-white z-10">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  {editingWh ? `Edit Warehouse: ${editingWh.code}` : 'Create New Warehouse'}
                </h3>
                <p className="text-[11px] text-slate-500">
                  Active warehouses are immediately available for Inventory allocation and Logistics dispatch.
                </p>
              </div>
              <button onClick={() => setIsFormOpen(false)} className="p-1.5 rounded-lg hover:bg-slate-100">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-6 text-xs">
              {formError && (
                <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              {/* Basic Info */}
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">Basic Information</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="font-semibold text-slate-700">Warehouse Name *</label>
                    <input
                      required
                      value={form.name}
                      onChange={(e) => setForm({ ...form, name: e.target.value })}
                      className="mt-1 w-full p-2.5 rounded-lg border border-slate-300"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-700">Warehouse Code (auto-generated if blank)</label>
                    <input
                      value={form.code}
                      onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
                      placeholder="Auto (e.g. WH-003)"
                      className="mt-1 w-full p-2.5 rounded-lg border border-slate-300 font-mono"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-700">Warehouse Type</label>
                    <select
                      value={form.warehouseType}
                      onChange={(e) => setForm({ ...form, warehouseType: e.target.value })}
                      className="mt-1 w-full p-2.5 rounded-lg border border-slate-300 bg-white"
                    >
                      <option value="Regional Distribution Center">Regional Distribution Center</option>
                      <option value="Chemical Logistics Hub">Chemical Logistics Hub</option>
                      <option value="Hazmat Bonded Warehouse">Hazmat Bonded Warehouse</option>
                      <option value="Cold Storage Facility">Cold Storage Facility</option>
                    </select>
                  </div>
                  <div>
                    <label className="font-semibold text-slate-700">Warehouse Manager</label>
                    <input
                      value={form.warehouseManager}
                      onChange={(e) => setForm({ ...form, warehouseManager: e.target.value })}
                      className="mt-1 w-full p-2.5 rounded-lg border border-slate-300"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-700">Contact Person</label>
                    <input
                      value={form.contactPerson}
                      onChange={(e) => setForm({ ...form, contactPerson: e.target.value })}
                      className="mt-1 w-full p-2.5 rounded-lg border border-slate-300"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-700">Contact Number</label>
                    <input
                      value={form.contactPhone}
                      onChange={(e) => setForm({ ...form, contactPhone: e.target.value })}
                      className="mt-1 w-full p-2.5 rounded-lg border border-slate-300"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="font-semibold text-slate-700">Email Address</label>
                    <input
                      type="email"
                      value={form.contactEmail}
                      onChange={(e) => setForm({ ...form, contactEmail: e.target.value })}
                      className="mt-1 w-full p-2.5 rounded-lg border border-slate-300"
                    />
                  </div>
                </div>
              </div>

              {/* Location Info */}
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">Location Information</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="sm:col-span-2">
                    <label className="font-semibold text-slate-700">Address Line 1 *</label>
                    <input
                      required
                      value={form.address}
                      onChange={(e) => setForm({ ...form, address: e.target.value })}
                      className="mt-1 w-full p-2.5 rounded-lg border border-slate-300"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="font-semibold text-slate-700">Address Line 2</label>
                    <input
                      value={form.addressLine2}
                      onChange={(e) => setForm({ ...form, addressLine2: e.target.value })}
                      className="mt-1 w-full p-2.5 rounded-lg border border-slate-300"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-700">City *</label>
                    <input
                      required
                      value={form.city}
                      onChange={(e) => setForm({ ...form, city: e.target.value })}
                      className="mt-1 w-full p-2.5 rounded-lg border border-slate-300"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-700">State *</label>
                    <input
                      required
                      value={form.state}
                      onChange={(e) => setForm({ ...form, state: e.target.value })}
                      className="mt-1 w-full p-2.5 rounded-lg border border-slate-300"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-700">Country</label>
                    <input
                      value={form.country}
                      onChange={(e) => setForm({ ...form, country: e.target.value })}
                      className="mt-1 w-full p-2.5 rounded-lg border border-slate-300"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-700">PIN Code</label>
                    <input
                      value={form.pinCode}
                      onChange={(e) => setForm({ ...form, pinCode: e.target.value })}
                      className="mt-1 w-full p-2.5 rounded-lg border border-slate-300"
                    />
                  </div>
                </div>
              </div>

              {/* Capacity Info */}
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">Capacity Information</h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="font-semibold text-slate-700">Total Storage Capacity *</label>
                    <input
                      type="number"
                      min="1"
                      required
                      value={form.totalCapacity}
                      onChange={(e) => setForm({ ...form, totalCapacity: Number(e.target.value) })}
                      className="mt-1 w-full p-2.5 rounded-lg border border-slate-300"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-700">Capacity Unit</label>
                    <select
                      value={form.capacityUnit}
                      onChange={(e) => setForm({ ...form, capacityUnit: e.target.value })}
                      className="mt-1 w-full p-2.5 rounded-lg border border-slate-300 bg-white"
                    >
                      <option value="KG">KG</option>
                      <option value="MT">MT</option>
                      <option value="L">Liters (L)</option>
                      <option value="PALLETS">Pallets</option>
                    </select>
                  </div>
                  <div>
                    <label className="font-semibold text-slate-700">Storage Conditions</label>
                    <input
                      value={form.storageConditions}
                      onChange={(e) => setForm({ ...form, storageConditions: e.target.value })}
                      className="mt-1 w-full p-2.5 rounded-lg border border-slate-300"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <label className="font-semibold text-slate-700">Warehouse Description</label>
                    <textarea
                      rows={2}
                      value={form.description}
                      onChange={(e) => setForm({ ...form, description: e.target.value })}
                      className="mt-1 w-full p-2.5 rounded-lg border border-slate-300"
                    />
                  </div>
                </div>
              </div>

              {/* Operational Configuration */}
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">
                  Operational Configuration
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="font-semibold text-slate-700">Operational Status</label>
                    <select
                      value={form.isActive ? 'ACTIVE' : 'INACTIVE'}
                      onChange={(e) => setForm({ ...form, isActive: e.target.value === 'ACTIVE' })}
                      className="mt-1 w-full p-2.5 rounded-lg border border-slate-300 bg-white"
                    >
                      <option value="ACTIVE">Active</option>
                      <option value="INACTIVE">Inactive</option>
                    </select>
                  </div>
                  <div>
                    <label className="font-semibold text-slate-700">Supported Product Categories</label>
                    <input
                      value={form.supportedCategories}
                      onChange={(e) => setForm({ ...form, supportedCategories: e.target.value })}
                      className="mt-1 w-full p-2.5 rounded-lg border border-slate-300"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-700">Supported Storage Types</label>
                    <input
                      value={form.supportedStorageTypes}
                      onChange={(e) => setForm({ ...form, supportedStorageTypes: e.target.value })}
                      className="mt-1 w-full p-2.5 rounded-lg border border-slate-300"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap gap-6 mt-3">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.hazmatCapable}
                      onChange={(e) => setForm({ ...form, hazmatCapable: e.target.checked })}
                      className="rounded border-slate-300 text-emerald-600"
                    />
                    <span className="font-semibold text-slate-700">Hazardous Material Handling Capability</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.tempControlled}
                      onChange={(e) => setForm({ ...form, tempControlled: e.target.checked })}
                      className="rounded border-slate-300 text-emerald-600"
                    />
                    <span className="font-semibold text-slate-700">Temperature-Controlled Storage Availability</span>
                  </label>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsFormOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-slate-600 font-semibold hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saveMutation.isPending}
                  className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold disabled:opacity-50"
                >
                  {saveMutation.isPending ? 'Saving...' : 'Save Warehouse'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* View Warehouse Modal */}
      {viewWh && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl p-6 space-y-4 text-xs">
            <div className="flex items-start justify-between border-b border-slate-100 pb-3">
              <div>
                <span className="font-mono text-[11px] font-bold text-emerald-700">{viewWh.code}</span>
                <h3 className="text-base font-bold text-slate-900">{viewWh.name}</h3>
              </div>
              <button onClick={() => setViewWh(null)} className="p-1.5 rounded-lg hover:bg-slate-100">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3 bg-slate-50 p-3 rounded-xl">
              <div>
                <p className="text-slate-400">Manager & Contact</p>
                <p className="font-semibold text-slate-800">
                  {viewWh.warehouseManager || viewWh.contactPerson || '—'} • {viewWh.contactPhone || '—'}
                </p>
              </div>
              <div>
                <p className="text-slate-400">Capacity</p>
                <p className="font-semibold text-slate-800">
                  {Number(viewWh.currentUtilization || 0).toLocaleString()} /{' '}
                  {Number(viewWh.totalCapacity || 0).toLocaleString()} {viewWh.capacityUnit || 'KG'}
                </p>
              </div>
              <div className="col-span-2">
                <p className="text-slate-400">Address</p>
                <p className="text-slate-800">
                  {viewWh.address}, {[viewWh.city, viewWh.state, viewWh.country, viewWh.pinCode].filter(Boolean).join(', ')}
                </p>
              </div>
            </div>
            <div>
              <p className="font-bold text-slate-700 mb-2">Warehouse Stock Balances</p>
              {viewWh.inventories?.length > 0 ? (
                <div className="border border-slate-200 rounded-xl divide-y divide-slate-100 max-h-48 overflow-y-auto">
                  {viewWh.inventories.map((inv: any) => (
                    <div key={inv.id} className="p-2.5 flex justify-between">
                      <span className="font-semibold text-slate-800">
                        {inv.product?.name} ({inv.product?.sku})
                      </span>
                      <span className="font-mono text-slate-700">
                        Avail: <strong>{Number(inv.availableQuantity)}</strong> • Reserved:{' '}
                        <strong>{Number(inv.reservedQuantity)}</strong>
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-slate-500">No inventory records in this warehouse yet.</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Deactivate Confirmation Modal */}
      {deactivateTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md p-6 space-y-4 text-xs">
            <h3 className="text-sm font-bold text-slate-900">Deactivate Warehouse?</h3>
            <p className="text-slate-600">
              Deactivating <strong>{deactivateTarget.name}</strong> will prevent new stock allocations and shipment dispatches from this warehouse while preserving all historical shipments and inventory balances.
            </p>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setDeactivateTarget(null)}
                className="px-4 py-2 rounded-lg border border-slate-200 text-slate-600 font-semibold"
              >
                Cancel
              </button>
              <button
                onClick={() => statusMutation.mutate({ id: deactivateTarget.id, isActive: false })}
                className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold"
              >
                Deactivate Warehouse
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 flex items-center gap-3 bg-white rounded-xl shadow-2xl border border-slate-200 p-4 text-xs">
          <span className={toast.type === 'success' ? 'text-emerald-600 font-bold' : 'text-rose-600 font-bold'}>
            {toast.type === 'success' ? 'SUCCESS:' : 'ERROR:'}
          </span>
          <span className="text-slate-700">{toast.message}</span>
        </div>
      )}
    </div>
  );
};
