import React, { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../../services/api';
import {
  Warehouse,
  Search,
  RefreshCw,
  Send,
  X,
  ClipboardList,
  Package,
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

export interface StockRequestPrefill {
  productId: string;
  productName: string;
  sku: string;
  uom: string;
  availableQuantity?: number;
  orderId?: string;
  orderNumber?: string;
  requiredQuantity?: number;
  suggestedQuantity?: number;
}

export const StockRequestModal: React.FC<{
  prefill: StockRequestPrefill | null;
  onClose: () => void;
  onSubmitted: (msg: string) => void;
}> = ({ prefill, onClose, onSubmitted }) => {
  const queryClient = useQueryClient();
  const [requestedQty, setRequestedQty] = useState(
    prefill?.suggestedQuantity ? String(prefill.suggestedQuantity) : ''
  );
  const [reason, setReason] = useState(
    prefill?.orderNumber
      ? `Insufficient stock in Warehouse for Order ${prefill.orderNumber}`
      : 'Low/out of stock replenishment needed in Warehouse'
  );
  const [remarks, setRemarks] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (prefill) {
      setRequestedQty(
        prefill.suggestedQuantity !== undefined && prefill.suggestedQuantity > 0
          ? String(prefill.suggestedQuantity)
          : ''
      );
      setReason(
        prefill.orderNumber
          ? `Insufficient stock in Warehouse for Order ${prefill.orderNumber}`
          : 'Low/out of stock replenishment needed in Warehouse'
      );
      setRemarks('');
      setError(null);
    }
  }, [prefill]);

  const mutation = useMutation({
    mutationFn: async () =>
      api.post('/inventory/stock-requests', {
        productId: prefill!.productId,
        orderId: prefill?.orderId || null,
        requiredQuantity: prefill?.requiredQuantity ?? Number(requestedQty),
        requestedQuantity: Number(requestedQty),
        uom: prefill!.uom,
        reason: reason.trim(),
        remarks: remarks.trim() || undefined,
      }),
    onSuccess: (res: any) => {
      queryClient.invalidateQueries({ queryKey: ['logistics-stock-requests'] });
      queryClient.invalidateQueries({ queryKey: ['wh-del-01-stock-requests'] });
      queryClient.invalidateQueries({ queryKey: ['fulfillment-queue'] });
      queryClient.invalidateQueries({ queryKey: ['wh-del-01-stock'] });
      onSubmitted(res?.message || 'Stock request submitted to Admin.');
      onClose();
    },
    onError: (err: any) => {
      setError(err?.message || 'Failed to submit stock request.');
    },
  });

  if (!prefill) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
      <div className="bg-white rounded-xl max-w-md w-full p-5 shadow-xl space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div>
            <h3 className="text-base font-bold text-slate-900">Request Stock from Admin</h3>
            <p className="text-xs text-slate-500">
              {prefill.productName} ({prefill.sku}) • Warehouse
            </p>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-700">
            <X className="w-5 h-5" />
          </button>
        </div>

        {error && (
          <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
            {error}
          </div>
        )}

        <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 text-xs space-y-1">
          {prefill.orderNumber && (
            <div className="flex justify-between">
              <span className="text-slate-500">Linked Sales Order:</span>
              <span className="font-semibold text-slate-900">{prefill.orderNumber}</span>
            </div>
          )}
          {prefill.availableQuantity !== undefined && (
            <div className="flex justify-between">
              <span className="text-slate-500">Warehouse Available:</span>
              <span className="font-semibold text-slate-900">
                {prefill.availableQuantity} {prefill.uom}
              </span>
            </div>
          )}
          {prefill.requiredQuantity !== undefined && (
            <div className="flex justify-between">
              <span className="text-slate-500">Order Required:</span>
              <span className="font-semibold text-slate-900">
                {prefill.requiredQuantity} {prefill.uom}
              </span>
            </div>
          )}
        </div>

        <div className="space-y-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Requested Quantity ({prefill.uom}) *
            </label>
            <input
              type="number"
              min="0.01"
              step="0.01"
              value={requestedQty}
              onChange={(e) => setRequestedQty(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              placeholder={`Enter quantity in ${prefill.uom}`}
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Reason *</label>
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Remarks (Optional)</label>
            <textarea
              rows={2}
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              placeholder="Any urgency or dispatch notes for Admin..."
            />
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={mutation.isPending || !requestedQty || Number(requestedQty) <= 0 || reason.trim().length < 3}
            onClick={() => mutation.mutate()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 disabled:opacity-50"
          >
            <Send className="w-3.5 h-3.5" />
            {mutation.isPending ? 'Submitting...' : 'Submit Stock Request'}
          </button>
        </div>
      </div>
    </div>
  );
};

export const LogisticsWarehouseStockPanel: React.FC<{
  mode: 'STOCK' | 'REQUESTS';
  onToast: (msg: string) => void;
}> = ({ mode, onToast }) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [prefill, setPrefill] = useState<StockRequestPrefill | null>(null);

  const { data: stockRes, isLoading: loadingStock, error: stockError, refetch } = useQuery({
    queryKey: ['wh-del-01-stock', search, statusFilter],
    queryFn: async () => {
      const res: any = await api.get('/inventory/wh-del-01/stock', {
        params: { search: search || undefined, status: statusFilter },
      });
      return res?.data;
    },
    enabled: mode === 'STOCK',
  });

  const { data: requestsRes, isLoading: loadingRequests, error: requestsError } = useQuery({
    queryKey: ['logistics-stock-requests'],
    queryFn: async () => {
      const res: any = await api.get('/inventory/stock-requests');
      return res?.data || [];
    },
    enabled: mode === 'REQUESTS',
  });

  const warehouse = stockRes?.warehouse;
  const summary = stockRes?.summary;
  const items: any[] = stockRes?.items || [];
  const requests: any[] = requestsRes || [];

  return (
    <div className="space-y-4">
      {mode === 'STOCK' && (
        <>
          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-100">
                <Warehouse className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-bold text-slate-900">Warehouse</h3>
                </div>
                <p className="text-xs text-slate-500">
                  Read-only live warehouse inventory. Submit a Stock Request to Admin if stock is insufficient.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3 text-xs">
              <span className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 font-semibold">
                Healthy: {summary?.healthyCount ?? 0}
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-amber-50 text-amber-700 font-semibold">
                Low: {summary?.lowStockCount ?? 0}
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-rose-50 text-rose-700 font-semibold">
                Out: {summary?.outOfStockCount ?? 0}
              </span>
              <button
                onClick={() => refetch()}
                className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
                title="Refresh stock"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="p-4 border-b border-slate-200 flex flex-col md:flex-row gap-3 justify-between">
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search product name or SKU..."
                  className="w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-lg"
                />
              </div>
              <div className="flex items-center gap-1.5 flex-wrap">
                {['ALL', 'HEALTHY', 'LOW_STOCK', 'OUT_OF_STOCK', 'NOT_CONFIGURED'].map((st) => (
                  <button
                    key={st}
                    onClick={() => setStatusFilter(st)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border ${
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
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase font-semibold">
                  <tr>
                    <th className="py-3 px-4">Product / SKU</th>
                    <th className="py-3 px-4">UOM</th>
                    <th className="py-3 px-4 text-right">Physical</th>
                    <th className="py-3 px-4 text-right">Reserved</th>
                    <th className="py-3 px-4 text-right">Available</th>
                    <th className="py-3 px-4 text-right">Min Level</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loadingStock ? (
                    <tr>
                      <td colSpan={8} className="py-8 text-center text-slate-500">
                        Loading Warehouse stock...
                      </td>
                    </tr>
                  ) : stockError ? (
                    <tr>
                      <td colSpan={8} className="py-8 text-center text-rose-600 font-medium">
                        {(stockError as Error).message || 'Failed to load Warehouse stock.'}
                      </td>
                    </tr>
                  ) : items.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-8 text-center text-slate-500">
                        No products match your filter.
                      </td>
                    </tr>
                  ) : (
                    items.map((item) => (
                      <tr key={item.productId} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-900">{item.name}</div>
                          <div className="text-[11px] text-slate-500">{item.sku}</div>
                        </td>
                        <td className="py-3 px-4 font-medium text-slate-700">{item.uom}</td>
                        <td className="py-3 px-4 text-right text-slate-700">{item.physicalQuantity}</td>
                        <td className="py-3 px-4 text-right text-slate-500">{item.reservedQuantity}</td>
                        <td className="py-3 px-4 text-right font-bold text-slate-900">{item.availableQuantity}</td>
                        <td className="py-3 px-4 text-right text-slate-500">
                          {item.minStockLevel !== null ? `${item.minStockLevel} ${item.uom}` : 'Not Set'}
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${statusBadgeClass(
                              item.stockStatus
                            )}`}
                          >
                            {statusLabel(item.stockStatus)}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            onClick={() =>
                              setPrefill({
                                productId: item.productId,
                                productName: item.name,
                                sku: item.sku,
                                uom: item.uom,
                                availableQuantity: item.availableQuantity,
                                suggestedQuantity:
                                  item.minStockLevel && item.availableQuantity < item.minStockLevel
                                    ? Math.max(1, item.minStockLevel - item.availableQuantity)
                                    : 10,
                              })
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-700 font-semibold hover:bg-indigo-100"
                          >
                            <Send className="w-3 h-3" />
                            Request Stock
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {mode === 'REQUESTS' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex items-center gap-2">
            <ClipboardList className="w-4 h-4 text-indigo-600" />
            <div>
              <h3 className="text-sm font-bold text-slate-900">Stock Requests to Admin</h3>
              <p className="text-xs text-slate-500">Track pending, approved, and rejected stock replenishment requests.</p>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase font-semibold">
                <tr>
                  <th className="py-3 px-4">Request #</th>
                  <th className="py-3 px-4">Product</th>
                  <th className="py-3 px-4">Linked Order</th>
                  <th className="py-3 px-4 text-right">Requested</th>
                  <th className="py-3 px-4 text-right">Approved</th>
                  <th className="py-3 px-4">Reason & Remarks</th>
                  <th className="py-3 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loadingRequests ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-slate-500">
                      Loading stock requests...
                    </td>
                  </tr>
                ) : requestsError ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-rose-600 font-medium">
                      {(requestsError as Error).message || 'Failed to load stock requests.'}
                    </td>
                  </tr>
                ) : requests.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-slate-500">
                      No stock requests submitted yet.
                    </td>
                  </tr>
                ) : (
                  requests.map((r) => (
                    <tr key={r.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-semibold text-slate-900">
                        <div>{r.requestNumber}</div>
                        <div className="text-[11px] text-slate-400">
                          {new Date(r.createdAt).toLocaleString()}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-900">{r.product?.name}</div>
                        <div className="text-[11px] text-slate-500">{r.product?.sku}</div>
                      </td>
                      <td className="py-3 px-4 font-medium text-slate-700">
                        {r.order?.orderNumber || 'General Stock'}
                      </td>
                      <td className="py-3 px-4 text-right font-semibold text-slate-900">
                        {r.requestedQuantity} {r.uom}
                      </td>
                      <td className="py-3 px-4 text-right text-emerald-700 font-semibold">
                        {r.approvedQuantity !== null ? `${r.approvedQuantity} ${r.uom}` : '—'}
                      </td>
                      <td className="py-3 px-4 text-slate-600 max-w-xs">
                        <div>{r.reason}</div>
                        {r.reviewRemarks && (
                          <div className="text-[11px] text-slate-500 italic mt-0.5">
                            Admin: {r.reviewRemarks}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                            r.status === 'APPROVED'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : r.status === 'REJECTED'
                                ? 'bg-rose-50 text-rose-700 border-rose-200'
                                : 'bg-amber-50 text-amber-700 border-amber-200'
                          }`}
                        >
                          {r.status}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <StockRequestModal
        prefill={prefill}
        onClose={() => setPrefill(null)}
        onSubmitted={(msg) => onToast(msg)}
      />
    </div>
  );
};
