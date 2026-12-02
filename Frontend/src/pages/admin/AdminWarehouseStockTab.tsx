import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../../services/api';
import {
  Warehouse,
  Package,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Search,
  RefreshCw,
  Plus,
  Sliders,
  History,
  ClipboardList,
  X,
  ArrowUpRight,
  ArrowDownRight,
} from 'lucide-react';

type StockStatus = 'HEALTHY' | 'LOW_STOCK' | 'OUT_OF_STOCK' | 'NOT_CONFIGURED';

const statusBadgeClass = (status: StockStatus) => {
  switch (status) {
    case 'HEALTHY':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    case 'LOW_STOCK':
      return 'bg-amber-50 text-amber-700 border-amber-200';
    case 'OUT_OF_STOCK':
      return 'bg-rose-50 text-rose-700 border-rose-200';
    default:
      return 'bg-slate-100 text-slate-600 border-slate-200';
  }
};

const statusLabel = (status: StockStatus) => {
  switch (status) {
    case 'HEALTHY':
      return 'Healthy';
    case 'LOW_STOCK':
      return 'Low Stock';
    case 'OUT_OF_STOCK':
      return 'Out of Stock';
    default:
      return 'Not Configured';
  }
};

export const AdminWarehouseStockTab: React.FC = () => {
  const queryClient = useQueryClient();
  const [subTab, setSubTab] = useState<'inventory' | 'requests' | 'history'>('inventory');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [requestStatusFilter, setRequestStatusFilter] = useState<string>('PENDING');
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Modals
  const [stockModalItem, setStockModalItem] = useState<any | null>(null);
  const [updateType, setUpdateType] = useState<'INWARD' | 'ADJUSTMENT'>('INWARD');
  const [direction, setDirection] = useState<'INCREASE' | 'DECREASE'>('INCREASE');
  const [quantity, setQuantity] = useState('');
  const [reason, setReason] = useState('');
  const [reference, setReference] = useState('');

  const [thresholdModalItem, setThresholdModalItem] = useState<any | null>(null);
  const [minStockInput, setMinStockInput] = useState('');
  const [reorderInput, setReorderInput] = useState('');

  const [approveModalReq, setApproveModalReq] = useState<any | null>(null);
  const [approvedQtyInput, setApprovedQtyInput] = useState('');
  const [approveUpdateType, setApproveUpdateType] = useState<'INWARD' | 'ADJUSTMENT'>('INWARD');
  const [approveRemarks, setApproveRemarks] = useState('');

  const [rejectModalReq, setRejectModalReq] = useState<any | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  const showToast = (type: 'success' | 'error', text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 5000);
  };

  const { data: stockRes, isLoading: loadingStock, error: stockError, refetch: refetchStock } = useQuery({
    queryKey: ['wh-del-01-stock', search, statusFilter],
    queryFn: async () => {
      const res: any = await api.get('/inventory/wh-del-01/stock', {
        params: { search: search || undefined, status: statusFilter },
      });
      return res?.data;
    },
  });

  const { data: requestsRes, isLoading: loadingRequests, error: requestsError } = useQuery({
    queryKey: ['wh-del-01-stock-requests', requestStatusFilter],
    queryFn: async () => {
      const res: any = await api.get('/inventory/stock-requests', {
        params: { status: requestStatusFilter },
      });
      return res?.data || [];
    },
  });

  const { data: movementsRes, isLoading: loadingMovements, error: movementsError } = useQuery({
    queryKey: ['wh-del-01-movements'],
    queryFn: async () => {
      const res: any = await api.get('/inventory/wh-del-01/movements');
      return res?.data || [];
    },
    enabled: subTab === 'history',
  });

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['wh-del-01-stock'] });
    queryClient.invalidateQueries({ queryKey: ['wh-del-01-stock-requests'] });
    queryClient.invalidateQueries({ queryKey: ['wh-del-01-movements'] });
    queryClient.invalidateQueries({ queryKey: ['notifications'] });
  };

  const stockUpdateMutation = useMutation({
    mutationFn: async (payload: any) => api.post('/inventory/wh-del-01/stock-update', payload),
    onSuccess: (res: any) => {
      showToast('success', res?.message || 'Stock updated successfully.');
      setStockModalItem(null);
      setQuantity('');
      setReason('');
      setReference('');
      invalidateAll();
    },
    onError: (err: any) => {
      showToast('error', err?.message || 'Failed to update stock.');
    },
  });

  const thresholdMutation = useMutation({
    mutationFn: async ({ productId, minStockLevel, reorderLevel }: any) =>
      api.patch(`/inventory/products/${productId}/thresholds`, { minStockLevel, reorderLevel }),
    onSuccess: (res: any) => {
      showToast('success', res?.message || 'Threshold updated.');
      setThresholdModalItem(null);
      invalidateAll();
    },
    onError: (err: any) => {
      showToast('error', err?.message || 'Failed to update threshold.');
    },
  });

  const approveMutation = useMutation({
    mutationFn: async ({ id, approvedQuantity, updateType, remarks }: any) =>
      api.post(`/inventory/stock-requests/${id}/approve`, { approvedQuantity, updateType, remarks }),
    onSuccess: (res: any) => {
      showToast('success', res?.message || 'Stock request approved.');
      setApproveModalReq(null);
      invalidateAll();
    },
    onError: (err: any) => {
      showToast('error', err?.message || 'Failed to approve stock request.');
    },
  });

  const rejectMutation = useMutation({
    mutationFn: async ({ id, reason }: any) =>
      api.post(`/inventory/stock-requests/${id}/reject`, { reason }),
    onSuccess: (res: any) => {
      showToast('success', res?.message || 'Stock request rejected.');
      setRejectModalReq(null);
      setRejectReason('');
      invalidateAll();
    },
    onError: (err: any) => {
      showToast('error', err?.message || 'Failed to reject stock request.');
    },
  });

  const warehouse = stockRes?.warehouse;
  const summary = stockRes?.summary;
  const items: any[] = stockRes?.items || [];
  const requests: any[] = requestsRes || [];
  const movements: any[] = movementsRes || [];

  return (
    <div className="space-y-5">
      {toast && (
        <div
          className={`px-4 py-3 rounded-lg border text-sm font-medium flex items-center justify-between ${
            toast.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <span>{toast.text}</span>
          <button onClick={() => setToast(null)} className="text-current opacity-70 hover:opacity-100">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Header */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-100">
            <Warehouse className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-bold text-slate-900">Warehouse Stock Management</h2>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Warehouse — Manage stock levels, product thresholds, and Logistics stock requests.
            </p>
          </div>
        </div>
        <button
          onClick={() => refetchStock()}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Refresh Stock
        </button>
      </div>

      {/* Overview KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
        <div className="bg-white rounded-xl border border-slate-200 p-3.5 shadow-sm">
          <div className="text-[11px] font-semibold text-slate-500 uppercase">Catalog Products</div>
          <div className="text-xl font-bold text-slate-900 mt-1">{summary?.totalProducts ?? 0}</div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-3.5 shadow-sm">
          <div className="text-[11px] font-semibold text-slate-500 uppercase">Available Stock</div>
          <div className="text-xl font-bold text-emerald-700 mt-1">{summary?.totalAvailableStock ?? 0}</div>
          <div className="text-[10px] text-slate-400">Reserved: {summary?.totalReservedStock ?? 0}</div>
        </div>
        <div className="bg-white rounded-xl border border-emerald-200 bg-emerald-50/30 p-3.5 shadow-sm">
          <div className="text-[11px] font-semibold text-emerald-700 uppercase">Healthy</div>
          <div className="text-xl font-bold text-emerald-800 mt-1">{summary?.healthyCount ?? 0}</div>
        </div>
        <div className="bg-white rounded-xl border border-amber-200 bg-amber-50/30 p-3.5 shadow-sm">
          <div className="text-[11px] font-semibold text-amber-700 uppercase">Low Stock</div>
          <div className="text-xl font-bold text-amber-800 mt-1">{summary?.lowStockCount ?? 0}</div>
        </div>
        <div className="bg-white rounded-xl border border-rose-200 bg-rose-50/30 p-3.5 shadow-sm">
          <div className="text-[11px] font-semibold text-rose-700 uppercase">Out of Stock</div>
          <div className="text-xl font-bold text-rose-800 mt-1">{summary?.outOfStockCount ?? 0}</div>
        </div>
        <button
          onClick={() => setSubTab('requests')}
          className="text-left bg-white rounded-xl border border-indigo-200 bg-indigo-50/40 p-3.5 shadow-sm hover:border-indigo-400 transition"
        >
          <div className="text-[11px] font-semibold text-indigo-700 uppercase">Pending Requests</div>
          <div className="text-xl font-bold text-indigo-900 mt-1">{summary?.pendingStockRequestsCount ?? 0}</div>
        </button>
      </div>

      {/* Sub-navigation */}
      <div className="flex items-center gap-2 border-b border-slate-200">
        <button
          onClick={() => setSubTab('inventory')}
          className={`px-4 py-2.5 text-sm font-semibold border-b-2 transition flex items-center gap-2 ${
            subTab === 'inventory'
              ? 'border-emerald-600 text-emerald-700'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Package className="w-4 h-4" />
          Warehouse Stock
        </button>
        <button
          onClick={() => setSubTab('requests')}
          className={`px-4 py-2.5 text-sm font-semibold border-b-2 transition flex items-center gap-2 ${
            subTab === 'requests'
              ? 'border-emerald-600 text-emerald-700'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <ClipboardList className="w-4 h-4" />
          Stock Requests
          {(summary?.pendingStockRequestsCount ?? 0) > 0 && (
            <span className="px-1.5 py-0.5 text-[10px] rounded-full bg-indigo-600 text-white">
              {summary.pendingStockRequestsCount}
            </span>
          )}
        </button>
        <button
          onClick={() => setSubTab('history')}
          className={`px-4 py-2.5 text-sm font-semibold border-b-2 transition flex items-center gap-2 ${
            subTab === 'history'
              ? 'border-emerald-600 text-emerald-700'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <History className="w-4 h-4" />
          Stock Movement History
        </button>
      </div>

      {/* 1. Product Stock Table */}
      {subTab === 'inventory' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex flex-col md:flex-row gap-3 justify-between">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by product name, SKU, or category..."
                className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              {['ALL', 'HEALTHY', 'LOW_STOCK', 'OUT_OF_STOCK', 'NOT_CONFIGURED'].map((st) => (
                <button
                  key={st}
                  onClick={() => setStatusFilter(st)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                    statusFilter === st
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {st === 'ALL' ? 'All' : statusLabel(st as StockStatus)}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-500 uppercase">
                  <th className="px-4 py-3">Product / SKU</th>
                  <th className="px-4 py-3">UOM</th>
                  <th className="px-4 py-3 text-right">Physical</th>
                  <th className="px-4 py-3 text-right">Reserved</th>
                  <th className="px-4 py-3 text-right">Available</th>
                  <th className="px-4 py-3 text-right">Min Threshold</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {loadingStock ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-8 text-center text-slate-500">
                      Loading Warehouse stock...
                    </td>
                  </tr>
                ) : stockError ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-8 text-center text-rose-600 font-medium">
                      {(stockError as Error).message || 'Failed to load Warehouse stock.'}
                    </td>
                  </tr>
                ) : items.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-8 text-center text-slate-500">
                      No matching products found in Warehouse.
                    </td>
                  </tr>
                ) : (
                  items.map((item) => (
                    <tr key={item.productId} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-900">{item.name}</div>
                        <div className="text-xs text-slate-500">
                          {item.sku} • {item.categoryName}
                        </div>
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-700">{item.uom}</td>
                      <td className="px-4 py-3 text-right font-medium text-slate-700">{item.physicalQuantity}</td>
                      <td className="px-4 py-3 text-right text-slate-500">{item.reservedQuantity}</td>
                      <td className="px-4 py-3 text-right font-bold text-slate-900">{item.availableQuantity}</td>
                      <td className="px-4 py-3 text-right text-slate-600">
                        {item.minStockLevel !== null ? `${item.minStockLevel} ${item.uom}` : 'Not Set'}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${statusBadgeClass(
                            item.stockStatus
                          )}`}
                        >
                          {statusLabel(item.stockStatus)}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            onClick={() => {
                              setStockModalItem(item);
                              setUpdateType('INWARD');
                              setDirection('INCREASE');
                              setQuantity('');
                              setReason('');
                              setReference('');
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            Update Stock
                          </button>
                          <button
                            onClick={() => {
                              setThresholdModalItem(item);
                              setMinStockInput(item.minStockLevel !== null ? String(item.minStockLevel) : '');
                              setReorderInput(item.reorderLevel !== null ? String(item.reorderLevel) : '');
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-700 text-xs font-semibold hover:bg-slate-50"
                            title="Configure product threshold"
                          >
                            <Sliders className="w-3.5 h-3.5" />
                            Threshold
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 2. Stock Requests Approval Queue */}
      {subTab === 'requests' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex items-center justify-between flex-wrap gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Logistics Stock Requests (Warehouse)</h3>
              <p className="text-xs text-slate-500">Review shortage requests submitted by Logistics before updating inventory.</p>
            </div>
            <div className="flex items-center gap-2">
              {['PENDING', 'APPROVED', 'REJECTED', 'ALL'].map((st) => (
                <button
                  key={st}
                  onClick={() => setRequestStatusFilter(st)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${
                    requestStatusFilter === st
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-500 uppercase">
                  <th className="px-4 py-3">Request #</th>
                  <th className="px-4 py-3">Product</th>
                  <th className="px-4 py-3">Linked Order</th>
                  <th className="px-4 py-3 text-right">Requested Qty</th>
                  <th className="px-4 py-3">Requested By</th>
                  <th className="px-4 py-3">Reason</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {loadingRequests ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-8 text-center text-slate-500">
                      Loading stock requests...
                    </td>
                  </tr>
                ) : requestsError ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-8 text-center text-rose-600 font-medium">
                      {(requestsError as Error).message || 'Failed to load stock requests.'}
                    </td>
                  </tr>
                ) : requests.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-8 text-center text-slate-500">
                      No {requestStatusFilter !== 'ALL' ? requestStatusFilter.toLowerCase() : ''} stock requests found.
                    </td>
                  </tr>
                ) : (
                  requests.map((req) => (
                    <tr key={req.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-semibold text-slate-900">
                        <div>{req.requestNumber}</div>
                        <div className="text-[11px] text-slate-400">
                          {new Date(req.createdAt).toLocaleString()}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900">{req.product?.name}</div>
                        <div className="text-xs text-slate-500">{req.product?.sku}</div>
                      </td>
                      <td className="px-4 py-3 text-xs font-medium text-slate-700">
                        {req.order?.orderNumber || 'General Stock'}
                      </td>
                      <td className="px-4 py-3 text-right font-bold text-slate-900">
                        {req.requestedQuantity} {req.uom}
                        {req.approvedQuantity !== null && req.status === 'APPROVED' && (
                          <div className="text-[11px] font-normal text-emerald-700">
                            Approved: {req.approvedQuantity} {req.uom}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-700">
                        <div>{req.requestedBy?.name}</div>
                        <div className="text-slate-400">{req.requestedBy?.email}</div>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600 max-w-xs">
                        <div>{req.reason}</div>
                        {req.reviewRemarks && (
                          <div className="text-[11px] text-slate-500 mt-1 italic">
                            Review: {req.reviewRemarks}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                            req.status === 'APPROVED'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : req.status === 'REJECTED'
                                ? 'bg-rose-50 text-rose-700 border-rose-200'
                                : 'bg-amber-50 text-amber-700 border-amber-200'
                          }`}
                        >
                          {req.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        {req.status === 'PENDING' ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              onClick={() => {
                                setApproveModalReq(req);
                                setApprovedQtyInput(String(req.requestedQuantity));
                                setApproveUpdateType('INWARD');
                                setApproveRemarks('');
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Approve
                            </button>
                            <button
                              onClick={() => {
                                setRejectModalReq(req);
                                setRejectReason('');
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 text-rose-700 text-xs font-semibold hover:bg-rose-50"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              Reject
                            </button>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">
                            {req.reviewedBy?.name || 'Reviewed'}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 3. Stock Movement History */}
      {subTab === 'history' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="p-4 border-b border-slate-200">
            <h3 className="text-sm font-bold text-slate-900">Warehouse Audit & Movement Ledger</h3>
            <p className="text-xs text-slate-500">Complete history of inward receipts, adjustments, reservations, and dispatches.</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-500 uppercase">
                  <th className="px-4 py-3">Timestamp</th>
                  <th className="px-4 py-3">Product</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3 text-right">Prev Qty</th>
                  <th className="px-4 py-3 text-right">Change</th>
                  <th className="px-4 py-3 text-right">New Qty</th>
                  <th className="px-4 py-3">Performed By</th>
                  <th className="px-4 py-3">Notes / Reference</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {loadingMovements ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-8 text-center text-slate-500">
                      Loading movement history...
                    </td>
                  </tr>
                ) : movementsError ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-8 text-center text-rose-600 font-medium">
                      {(movementsError as Error).message || 'Failed to load movement history.'}
                    </td>
                  </tr>
                ) : movements.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-8 text-center text-slate-500">
                      No movements recorded yet in Warehouse.
                    </td>
                  </tr>
                ) : (
                  movements.map((m) => (
                    <tr key={m.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">
                        {new Date(m.createdAt).toLocaleString()}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900">{m.product?.name}</div>
                        <div className="text-xs text-slate-500">{m.product?.sku}</div>
                      </td>
                      <td className="px-4 py-3">
                        <span className="px-2 py-0.5 rounded text-xs font-semibold bg-slate-100 text-slate-700">
                          {m.movementType}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right text-slate-500">
                        {m.previousQuantity !== null ? `${m.previousQuantity} ${m.product?.uom}` : '—'}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-slate-900">
                        {m.quantity} {m.product?.uom}
                      </td>
                      <td className="px-4 py-3 text-right font-bold text-slate-900">
                        {m.newQuantity !== null ? `${m.newQuantity} ${m.product?.uom}` : '—'}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-700">
                        {m.performedByUser?.name || m.performedBy || 'SYSTEM'}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600 max-w-sm">{m.notes || '—'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Update Stock Modal */}
      {stockModalItem && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-md w-full p-5 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">Update Stock — Warehouse</h3>
                <p className="text-xs text-slate-500">
                  {stockModalItem.name} ({stockModalItem.sku}) • Current Available: <strong>{stockModalItem.availableQuantity} {stockModalItem.uom}</strong>
                </p>
              </div>
              <button onClick={() => setStockModalItem(null)} className="text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Update Type</label>
                <div className="grid grid-cols-2 gap-2">
                  {(['INWARD', 'ADJUSTMENT'] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => {
                        setUpdateType(t);
                        if (t === 'INWARD') setDirection('INCREASE');
                      }}
                      className={`py-2 px-3 rounded-lg border text-xs font-semibold ${
                        updateType === t
                          ? 'bg-emerald-50 border-emerald-500 text-emerald-800'
                          : 'border-slate-200 text-slate-600'
                      }`}
                    >
                      {t === 'INWARD' ? 'Stock Inward (+)' : 'Stock Adjustment (+/-)'}
                    </button>
                  ))}
                </div>
              </div>

              {updateType === 'ADJUSTMENT' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Adjustment Direction</label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setDirection('INCREASE')}
                      className={`py-2 px-3 rounded-lg border text-xs font-semibold flex items-center justify-center gap-1 ${
                        direction === 'INCREASE'
                          ? 'bg-emerald-50 border-emerald-500 text-emerald-800'
                          : 'border-slate-200 text-slate-600'
                      }`}
                    >
                      <ArrowUpRight className="w-3.5 h-3.5" /> Increase
                    </button>
                    <button
                      type="button"
                      onClick={() => setDirection('DECREASE')}
                      className={`py-2 px-3 rounded-lg border text-xs font-semibold flex items-center justify-center gap-1 ${
                        direction === 'DECREASE'
                          ? 'bg-rose-50 border-rose-500 text-rose-800'
                          : 'border-slate-200 text-slate-600'
                      }`}
                    >
                      <ArrowDownRight className="w-3.5 h-3.5" /> Decrease
                    </button>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Quantity ({stockModalItem.uom}) *
                </label>
                <input
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  placeholder={`Enter quantity in ${stockModalItem.uom}`}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Reason *</label>
                <input
                  type="text"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  placeholder="e.g., Physical cycle count / Warehouse replenishment"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Reference / Batch (Optional)</label>
                <input
                  type="text"
                  value={reference}
                  onChange={(e) => setReference(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  placeholder="e.g., BATCH-2026-09"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                onClick={() => setStockModalItem(null)}
                className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600"
              >
                Cancel
              </button>
              <button
                disabled={stockUpdateMutation.isPending || !quantity || Number(quantity) <= 0 || !reason.trim()}
                onClick={() =>
                  stockUpdateMutation.mutate({
                    productId: stockModalItem.productId,
                    updateType,
                    direction,
                    quantity: Number(quantity),
                    reason: reason.trim(),
                    reference: reference.trim() || undefined,
                  })
                }
                className="px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 disabled:opacity-50"
              >
                {stockUpdateMutation.isPending ? 'Saving...' : 'Confirm Stock Update'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Threshold Modal */}
      {thresholdModalItem && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-md w-full p-5 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">Configure Product Stock Thresholds</h3>
                <p className="text-xs text-slate-500">
                  {thresholdModalItem.name} ({thresholdModalItem.sku}) • UOM: {thresholdModalItem.uom}
                </p>
              </div>
              <button onClick={() => setThresholdModalItem(null)} className="text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Minimum Stock Level ({thresholdModalItem.uom})
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={minStockInput}
                  onChange={(e) => setMinStockInput(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  placeholder="Leave blank or 0 for Not Configured"
                />
                <p className="text-[11px] text-slate-400 mt-1">
                  Available stock ≤ Minimum Stock Level will classify this product as LOW STOCK in Warehouse.
                </p>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Reorder Level ({thresholdModalItem.uom}, optional)
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={reorderInput}
                  onChange={(e) => setReorderInput(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  placeholder="Defaults to Minimum Stock Level"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                onClick={() => setThresholdModalItem(null)}
                className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600"
              >
                Cancel
              </button>
              <button
                disabled={thresholdMutation.isPending}
                onClick={() =>
                  thresholdMutation.mutate({
                    productId: thresholdModalItem.productId,
                    minStockLevel: minStockInput.trim() === '' ? null : Number(minStockInput),
                    reorderLevel: reorderInput.trim() === '' ? null : Number(reorderInput),
                  })
                }
                className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 disabled:opacity-50"
              >
                {thresholdMutation.isPending ? 'Saving...' : 'Save Thresholds'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Approve Stock Request Modal */}
      {approveModalReq && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-md w-full p-5 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">Approve Stock Request {approveModalReq.requestNumber}</h3>
                <p className="text-xs text-slate-500">
                  {approveModalReq.product?.name} • Requested: {approveModalReq.requestedQuantity} {approveModalReq.uom}
                </p>
              </div>
              <button onClick={() => setApproveModalReq(null)} className="text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Approved Quantity ({approveModalReq.uom}) *
                </label>
                <input
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={approvedQtyInput}
                  onChange={(e) => setApprovedQtyInput(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Inventory Update Type</label>
                <select
                  value={approveUpdateType}
                  onChange={(e) => setApproveUpdateType(e.target.value as any)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                >
                  <option value="INWARD">Stock Inward</option>
                  <option value="ADJUSTMENT">Stock Adjustment</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Approval Remarks (Optional)</label>
                <textarea
                  rows={2}
                  value={approveRemarks}
                  onChange={(e) => setApproveRemarks(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  placeholder="Optional remarks for Logistics..."
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                onClick={() => setApproveModalReq(null)}
                className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600"
              >
                Cancel
              </button>
              <button
                disabled={approveMutation.isPending || !approvedQtyInput || Number(approvedQtyInput) <= 0}
                onClick={() =>
                  approveMutation.mutate({
                    id: approveModalReq.id,
                    approvedQuantity: Number(approvedQtyInput),
                    updateType: approveUpdateType,
                    remarks: approveRemarks.trim() || undefined,
                  })
                }
                className="px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 disabled:opacity-50"
              >
                {approveMutation.isPending ? 'Approving...' : 'Approve & Update Stock'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reject Stock Request Modal */}
      {rejectModalReq && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-md w-full p-5 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">Reject Stock Request {rejectModalReq.requestNumber}</h3>
                <p className="text-xs text-slate-500">
                  {rejectModalReq.product?.name} • {rejectModalReq.requestedQuantity} {rejectModalReq.uom}
                </p>
              </div>
              <button onClick={() => setRejectModalReq(null)} className="text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Rejection Reason *</label>
              <textarea
                rows={3}
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                placeholder="Explain why this stock request is rejected..."
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                onClick={() => setRejectModalReq(null)}
                className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600"
              >
                Cancel
              </button>
              <button
                disabled={rejectMutation.isPending || rejectReason.trim().length < 3}
                onClick={() =>
                  rejectMutation.mutate({
                    id: rejectModalReq.id,
                    reason: rejectReason.trim(),
                  })
                }
                className="px-4 py-2 rounded-lg bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 disabled:opacity-50"
              >
                {rejectMutation.isPending ? 'Rejecting...' : 'Confirm Rejection'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
