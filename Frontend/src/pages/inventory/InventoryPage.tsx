import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../../services/api';
import { InventoryItem, Warehouse } from '../../types';
import { LoadingSpinner, EmptyState } from '../../components/common';
import { Boxes, MapPin, AlertTriangle, CheckCircle2, Package, ArrowRight, AlertCircle, X } from 'lucide-react';

export const InventoryPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const showToast = React.useCallback((type: 'success' | 'error', message: string) => {
    setToast({ type, message });
    setTimeout(() => setToast(null), 5000);
  }, []);

  const { data: inventory, isLoading } = useQuery({
    queryKey: ['inventory-overview'],
    queryFn: async () => {
      const res: any = await api.get('/inventory/overview');
      return res.data as InventoryItem[];
    },
  });

  const { data: warehouses } = useQuery({
    queryKey: ['warehouses-active'],
    queryFn: async () => {
      const res: any = await api.get('/inventory/warehouses?activeOnly=true');
      return res.data as Warehouse[];
    },
  });

  const { data: ordersAwaiting, isLoading: loadingOrders } = useQuery({
    queryKey: ['orders-awaiting-allocation'],
    queryFn: async () => {
      const res: any = await api.get('/inventory/orders-awaiting-allocation');
      return res.data as any[];
    },
  });

  // Check & allocate stock mutation
  const reserveMutation = useMutation({
    mutationFn: async ({ orderId, warehouseId }: { orderId: string; warehouseId: string }) => {
      const res: any = await api.post('/inventory/reserve', { orderId, warehouseId });
      return res;
    },
    onSuccess: (data: any) => {
      queryClient.invalidateQueries({ queryKey: ['inventory-overview'] });
      queryClient.invalidateQueries({ queryKey: ['orders-awaiting-allocation'] });
      queryClient.invalidateQueries({ queryKey: ['purchase-requests'] });
      queryClient.invalidateQueries({ queryKey: ['products'] });
      queryClient.invalidateQueries({ queryKey: ['my-assigned-products'] });
      if (data.hasShortage) {
        showToast('error', 'Stock shortage detected. Purchase Request generated automatically for Procurement.');
      } else {
        showToast('success', 'All items reserved successfully in warehouse!');
      }
    },
    onError: (err: any) => {
      showToast('error', err?.response?.data?.message || err.message || 'Stock reservation failed');
    },
  });

  if (isLoading) return <LoadingSpinner text="Loading warehouse inventory..." />;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-xl font-bold text-slate-900">Warehouse Inventory & Stock Allocation</h1>
        <p className="text-xs text-slate-500 mt-1">
          Monitor available, reserved, and incoming chemical quantities across regional distribution centers.
        </p>
      </div>

      {/* Warehouse Overview Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {warehouses?.map((wh) => (
          <div key={wh.id} className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex items-start space-x-3">
            <div className="p-2.5 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 shrink-0">
              <MapPin className="w-5 h-5" />
            </div>
            <div>
              <span className="text-[10px] font-bold font-mono text-slate-400">{wh.code}</span>
              <h3 className="text-sm font-bold text-slate-900">{wh.name}</h3>
              <p className="text-xs text-slate-500 mt-0.5">{wh.location}</p>
              <p className="text-[11px] text-slate-400 mt-1">Contact: {wh.contactPerson} ({wh.contactPhone})</p>
            </div>
          </div>
        ))}
      </div>

      {/* Released Orders Awaiting Stock Allocation */}
      {((ordersAwaiting && ordersAwaiting.length > 0) || loadingOrders) && (
        <div className="bg-white rounded-xl border border-amber-200 shadow-sm overflow-hidden">
          <div className="bg-amber-50 px-4 py-3 border-b border-amber-200 flex items-center space-x-2">
            <Package className="w-4 h-4 text-amber-600" />
            <h2 className="text-sm font-bold text-amber-800">Released Orders Awaiting Inventory Allocation</h2>
            {ordersAwaiting && (
              <span className="ml-auto text-xs font-bold bg-amber-200 text-amber-800 px-2 py-0.5 rounded-full">
                {ordersAwaiting.length} order{ordersAwaiting.length !== 1 ? 's' : ''}
              </span>
            )}
          </div>

          {loadingOrders ? (
            <div className="p-6 text-center text-xs text-slate-500">Loading orders...</div>
          ) : (
            <div className="divide-y divide-slate-100">
              {ordersAwaiting?.map((order: any) => (
                <div key={order.id} className="p-4">
                  <div className="flex flex-col sm:flex-row sm:items-start gap-3">
                    <div className="flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-bold text-slate-900 font-mono">{order.orderNumber}</span>
                        <span className="text-xs bg-blue-100 text-blue-700 px-2 py-0.5 rounded font-semibold">{order.status}</span>
                        {order.hasShortagePR && (
                          <span className="text-xs bg-orange-100 text-orange-700 px-2 py-0.5 rounded font-semibold flex items-center gap-1">
                            <AlertTriangle className="w-3 h-3" /> PR Created
                          </span>
                        )}
                        {order.allReserved && (
                          <span className="text-xs bg-emerald-100 text-emerald-700 px-2 py-0.5 rounded font-semibold flex items-center gap-1">
                            <CheckCircle2 className="w-3 h-3" /> Reserved
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">Customer: <span className="font-semibold text-slate-700">{order.customer?.companyName}</span></p>

                      {/* Line items with inventory status */}
                      <div className="mt-3 space-y-2">
                        {order.lineInventory?.map((li: any) => (
                          <div key={li.lineId} className="bg-slate-50 rounded-lg px-3 py-2 flex flex-wrap items-center gap-2 text-xs">
                            <span className="font-mono font-bold text-emerald-700">{li.sku}</span>
                            <span className="text-slate-700 font-semibold">{li.productName}</span>
                            <ArrowRight className="w-3 h-3 text-slate-400 shrink-0" />
                            <span className="text-slate-600">Need: <strong>{li.required} {li.uom}</strong></span>
                            <span className={`font-bold ${li.totalAvailable >= li.required ? 'text-emerald-600' : 'text-rose-600'}`}>
                              Available: {li.totalAvailable} {li.uom}
                            </span>
                            {li.shortage > 0 && (
                              <span className="bg-rose-100 text-rose-700 px-1.5 py-0.5 rounded font-bold">
                                Shortage: {li.shortage} {li.uom}
                              </span>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Action: Check & Allocate */}
                    {!order.allReserved && warehouses && warehouses.length > 0 && (
                      <div className="flex flex-col gap-2 shrink-0">
                        {warehouses.map((wh: any) => (
                          <button
                            key={wh.id}
                            onClick={() => reserveMutation.mutate({ orderId: order.id, warehouseId: wh.id })}
                            disabled={reserveMutation.isPending}
                            className="px-3 py-1.5 text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg transition-colors disabled:opacity-50 flex items-center gap-1 whitespace-nowrap"
                          >
                            <Boxes className="w-3.5 h-3.5" />
                            Allocate from {wh.code}
                          </button>
                        ))}
                      </div>
                    )}
                    {order.allReserved && (
                      <div className="shrink-0 flex items-center gap-1 text-xs font-bold text-emerald-600">
                        <CheckCircle2 className="w-4 h-4" />
                        Stock Reserved
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Inventory Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center space-x-2">
          <Boxes className="w-4 h-4 text-slate-500" />
          <h2 className="text-sm font-bold text-slate-700">Current Stock Levels by Warehouse</h2>
        </div>
        {inventory && inventory.length > 0 ? (
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase font-semibold">
              <tr>
                <th className="py-3 px-4">Product Name / SKU</th>
                <th className="py-3 px-4">Warehouse</th>
                <th className="py-3 px-4">Available Qty</th>
                <th className="py-3 px-4">Reserved Qty</th>
                <th className="py-3 px-4">Incoming</th>
                <th className="py-3 px-4">Stock Health</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {inventory?.map((inv) => {
                const isLow = Number(inv.availableQuantity) <= Number(inv.reorderLevel);
                return (
                  <tr key={inv.id} className="hover:bg-slate-50/50 transition-colors">
                    <td className="py-3 px-4">
                      <p className="font-bold text-slate-900">{inv.product?.name}</p>
                      <p className="text-[10px] font-mono text-emerald-700">SKU: {inv.product?.sku} • {inv.product?.uom}</p>
                    </td>

                    <td className="py-3 px-4 font-medium text-slate-700">{inv.warehouse?.name}</td>

                    <td className="py-3 px-4 font-bold text-slate-900 text-sm">
                      {Number(inv.availableQuantity).toLocaleString()} {inv.product?.uom}
                    </td>

                    <td className="py-3 px-4 font-semibold text-amber-700">
                      {Number(inv.reservedQuantity).toLocaleString()} {inv.product?.uom}
                    </td>

                    <td className="py-3 px-4 font-semibold text-blue-700">
                      {Number(inv.incomingQuantity || 0).toLocaleString()} {inv.product?.uom}
                    </td>

                    <td className="py-3 px-4">
                      {isLow ? (
                        <span className="inline-flex items-center text-[11px] font-bold text-rose-700 bg-rose-50 px-2 py-0.5 rounded border border-rose-200">
                          <AlertTriangle className="w-3 h-3 mr-1" />
                          Reorder Required
                        </span>
                      ) : (
                        <span className="inline-flex items-center text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                          <CheckCircle2 className="w-3 h-3 mr-1" />
                          Healthy Stock
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : (
          <div className="p-8 text-center text-sm text-slate-500">
            <Boxes className="w-10 h-10 text-slate-300 mx-auto mb-2" />
            <p className="font-semibold text-slate-600">No inventory records found</p>
            <p className="text-xs text-slate-400 mt-1">Warehouse stock will appear here after goods are received via Procurement.</p>
          </div>
        )}
      </div>

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 flex items-start gap-3 bg-white rounded-xl shadow-2xl border border-slate-200/80 p-4 min-w-[320px] max-w-sm animate-in slide-in-from-bottom-3 fade-in duration-200">
          <div className={`p-1.5 rounded-lg shrink-0 ${toast.type === 'success' ? 'bg-emerald-50 text-emerald-600' : 'bg-rose-50 text-rose-600'}`}>
            {toast.type === 'success' ? <CheckCircle2 className="w-5 h-5" /> : <AlertCircle className="w-5 h-5" />}
          </div>
          <div className="flex-1 pr-2">
            <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider">{toast.type === 'success' ? 'Success' : 'Notice'}</h4>
            <p className="text-sm font-medium text-slate-600 mt-0.5">{toast.message}</p>
          </div>
          <button type="button" onClick={() => setToast(null)} className="text-slate-400 hover:text-slate-600 p-1 rounded-md hover:bg-slate-100 transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
};
