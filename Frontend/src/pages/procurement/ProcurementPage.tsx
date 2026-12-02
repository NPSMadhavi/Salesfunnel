import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { Warehouse } from '../../types';
import { StatusBadge, LoadingSpinner, EmptyState, Modal } from '../../components/common';
import {
  ArrowLeftRight,
  Plus,
  CheckCircle2,
  PackageCheck,
  AlertCircle,
  X,
  Boxes,
  Truck,
  Factory,
  History,
} from 'lucide-react';

export const ProcurementPage: React.FC = () => {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<'SHORTAGES' | 'REPLENISHMENTS' | 'TRANSFERS' | 'HISTORY'>('SHORTAGES');
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Replenishment Modal State
  const [repModalOpen, setRepModalOpen] = useState(false);
  const [repForm, setRepForm] = useState({
    warehouseId: '',
    productId: '',
    purchaseRequestId: '',
    orderId: '',
    quantity: 100,
    sourcePlant: 'Hexachem Central Manufacturing Plant',
    notes: '',
  });

  // Transfer Modal State
  const [trfModalOpen, setTrfModalOpen] = useState(false);
  const [trfForm, setTrfForm] = useState({
    sourceWarehouseId: '',
    destinationWarehouseId: '',
    productId: '',
    orderId: '',
    quantity: 100,
    notes: '',
  });

  const showToast = React.useCallback((type: 'success' | 'error', message: string) => {
    setToast({ type, message });
    setTimeout(() => setToast(null), 4000);
  }, []);

  const { data: shortages, isLoading: loadingShortages } = useQuery({
    queryKey: ['replenishment-shortages'],
    queryFn: async () => ((await api.get('/replenishment/shortages')) as any).data as any[],
  });

  const { data: replenishments, isLoading: loadingReps } = useQuery({
    queryKey: ['replenishment-requests'],
    queryFn: async () => ((await api.get('/replenishment/requests')) as any).data as any[],
  });

  const { data: transfers, isLoading: loadingTransfers } = useQuery({
    queryKey: ['warehouse-transfers'],
    queryFn: async () => ((await api.get('/replenishment/transfers')) as any).data as any[],
  });

  const { data: warehouses } = useQuery({
    queryKey: ['warehouses-active'],
    queryFn: async () => ((await api.get('/inventory/warehouses?activeOnly=true')) as any).data as Warehouse[],
  });

  const { data: products } = useQuery({
    queryKey: ['products-catalog'],
    queryFn: async () => ((await api.get('/products')) as any).data as any[],
  });

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['replenishment-shortages'] });
    queryClient.invalidateQueries({ queryKey: ['replenishment-requests'] });
    queryClient.invalidateQueries({ queryKey: ['warehouse-transfers'] });
    queryClient.invalidateQueries({ queryKey: ['inventory-overview'] });
    queryClient.invalidateQueries({ queryKey: ['orders-awaiting-allocation'] });
    queryClient.invalidateQueries({ queryKey: ['products'] });
    queryClient.invalidateQueries({ queryKey: ['my-assigned-products'] });
  };

  const createRepMutation = useMutation({
    mutationFn: async (payload: any) => api.post('/replenishment/requests', payload),
    onSuccess: (res: any) => {
      invalidateAll();
      setRepModalOpen(false);
      showToast('success', res?.message || 'Internal replenishment request created');
    },
    onError: (err: any) => showToast('error', err?.response?.data?.message || err?.message || 'Failed to create replenishment'),
  });

  const approveRepMutation = useMutation({
    mutationFn: async (id: string) => api.post(`/replenishment/requests/${id}/approve`, { decision: 'APPROVED' }),
    onSuccess: () => {
      invalidateAll();
      showToast('success', 'Internal replenishment approved');
    },
    onError: (err: any) => showToast('error', err?.response?.data?.message || err?.message || 'Approval failed'),
  });

  const receiveRepMutation = useMutation({
    mutationFn: async (id: string) => api.post(`/replenishment/requests/${id}/receive`, {}),
    onSuccess: () => {
      invalidateAll();
      showToast('success', 'Stock received into warehouse inventory and ledger updated!');
    },
    onError: (err: any) => showToast('error', err?.response?.data?.message || err?.message || 'Receipt failed'),
  });

  const createTrfMutation = useMutation({
    mutationFn: async (payload: any) => api.post('/replenishment/transfers', payload),
    onSuccess: (res: any) => {
      invalidateAll();
      setTrfModalOpen(false);
      showToast('success', res?.message || 'Inter-warehouse stock transfer created');
    },
    onError: (err: any) => showToast('error', err?.response?.data?.message || err?.message || 'Failed to create transfer'),
  });

  const approveTrfMutation = useMutation({
    mutationFn: async ({ id, decision }: { id: string; decision: 'APPROVED' | 'REJECTED' }) =>
      api.post(`/replenishment/transfers/${id}/approve`, { decision }),
    onSuccess: () => {
      invalidateAll();
      showToast('success', 'Transfer approval status updated');
    },
    onError: (err: any) => showToast('error', err?.response?.data?.message || err?.message || 'Approval failed'),
  });

  const dispatchTrfMutation = useMutation({
    mutationFn: async (id: string) => api.post(`/replenishment/transfers/${id}/dispatch`, {}),
    onSuccess: () => {
      invalidateAll();
      showToast('success', 'Transfer dispatched! Source warehouse stock deducted.');
    },
    onError: (err: any) => showToast('error', err?.response?.data?.message || err?.message || 'Dispatch failed'),
  });

  const receiveTrfMutation = useMutation({
    mutationFn: async (id: string) => api.post(`/replenishment/transfers/${id}/receive`, {}),
    onSuccess: () => {
      invalidateAll();
      showToast('success', 'Transfer received! Destination warehouse stock updated.');
    },
    onError: (err: any) => showToast('error', err?.response?.data?.message || err?.message || 'Receipt failed'),
  });

  if (loadingShortages || loadingReps || loadingTransfers) {
    return <LoadingSpinner text="Loading warehouse replenishment & transfers..." />;
  }

  const pendingShortages = (shortages || []).filter((s) => s.status !== 'FULFILLED').length;
  const activeTransfers = (transfers || []).filter((t) => !['COMPLETED', 'REJECTED', 'CANCELLED'].includes(t.status));
  const historyTransfers = (transfers || []).filter((t) => ['COMPLETED', 'REJECTED', 'CANCELLED'].includes(t.status));

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Inventory Replenishment & Stock Transfers</h1>
          <p className="text-xs text-slate-500 mt-1">
            Company-owned multi-warehouse stock replenishment, inter-warehouse transfers, and shortage resolution.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => {
              setRepForm({
                warehouseId: warehouses?.[0]?.id || '',
                productId: products?.[0]?.id || '',
                purchaseRequestId: '',
                orderId: '',
                quantity: 100,
                sourcePlant: 'Hexachem Central Manufacturing Plant',
                notes: '',
              });
              setRepModalOpen(true);
            }}
            className="px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 shadow-sm"
          >
            <Factory className="w-3.5 h-3.5" />
            <span>New Replenishment</span>
          </button>
          <button
            onClick={() => {
              setTrfForm({
                sourceWarehouseId: warehouses?.[0]?.id || '',
                destinationWarehouseId: warehouses?.[1]?.id || '',
                productId: products?.[0]?.id || '',
                orderId: '',
                quantity: 50,
                notes: '',
              });
              setTrfModalOpen(true);
            }}
            className="px-3 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 shadow-sm"
          >
            <ArrowLeftRight className="w-3.5 h-3.5" />
            <span>New Warehouse Transfer</span>
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap border-b border-slate-200 gap-4">
        <button
          onClick={() => setActiveTab('SHORTAGES')}
          className={`pb-2.5 text-xs font-bold border-b-2 flex items-center gap-1.5 ${
            activeTab === 'SHORTAGES' ? 'border-emerald-600 text-emerald-700' : 'border-transparent text-slate-500'
          }`}
        >
          <span>Stock Shortages</span>
          {pendingShortages > 0 && (
            <span className="px-1.5 py-0.5 rounded-full bg-rose-100 text-rose-700 text-[10px] font-bold">
              {pendingShortages}
            </span>
          )}
        </button>

        <button
          onClick={() => setActiveTab('REPLENISHMENTS')}
          className={`pb-2.5 text-xs font-bold border-b-2 flex items-center gap-1.5 ${
            activeTab === 'REPLENISHMENTS' ? 'border-emerald-600 text-emerald-700' : 'border-transparent text-slate-500'
          }`}
        >
          <span>Replenishment Requests ({replenishments?.length || 0})</span>
        </button>

        <button
          onClick={() => setActiveTab('TRANSFERS')}
          className={`pb-2.5 text-xs font-bold border-b-2 flex items-center gap-1.5 ${
            activeTab === 'TRANSFERS' ? 'border-emerald-600 text-emerald-700' : 'border-transparent text-slate-500'
          }`}
        >
          <span>Warehouse Transfers ({activeTransfers.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('HISTORY')}
          className={`pb-2.5 text-xs font-bold border-b-2 flex items-center gap-1.5 ${
            activeTab === 'HISTORY' ? 'border-emerald-600 text-emerald-700' : 'border-transparent text-slate-500'
          }`}
        >
          <History className="w-3.5 h-3.5" />
          <span>Transfer History ({historyTransfers.length})</span>
        </button>
      </div>

      {/* 1. STOCK SHORTAGES TAB */}
      {activeTab === 'SHORTAGES' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
          {!shortages || shortages.length === 0 ? (
            <EmptyState
              title="No Stock Shortages"
              description="All released sales orders have sufficient stock across active company warehouses."
            />
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase font-semibold">
                <tr>
                  <th className="py-3 px-4">Request / Order</th>
                  <th className="py-3 px-4">Product</th>
                  <th className="py-3 px-4">Required vs Total Stock</th>
                  <th className="py-3 px-4">Other Warehouse Stock</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Resolution</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {shortages.map((pr) => (
                  <tr key={pr.id} className="hover:bg-slate-50/50">
                    <td className="py-3 px-4">
                      <p className="font-mono font-bold text-slate-900">{pr.requestNumber}</p>
                      <p className="text-[10px] text-slate-500">
                        Order: {pr.orderNumber || 'Manual'} • {pr.customerName || 'Internal'}
                      </p>
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-semibold text-slate-900">{pr.productName}</p>
                      <p className="text-[10px] text-slate-500 font-mono">{pr.sku}</p>
                    </td>
                    <td className="py-3 px-4">
                      <span className="font-bold text-slate-900">
                        {Number(pr.requiredQuantity)} {pr.uom}
                      </span>{' '}
                      / <span className="text-slate-600">Avail: {Number(pr.availableStock)} {pr.uom}</span>
                    </td>
                    <td className="py-3 px-4">
                      {pr.transferSources?.length > 0 ? (
                        <div className="space-y-0.5 text-[11px] text-emerald-700">
                          {pr.transferSources.map((src: any) => (
                            <div key={src.warehouseId}>
                              {src.warehouseCode}: <strong>{src.availableQuantity} {pr.uom}</strong>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <span className="text-slate-400">No surplus in other warehouses</span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <StatusBadge status={pr.status} />
                    </td>
                    <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                      {pr.status !== 'FULFILLED' && (
                        <>
                          {pr.transferSources?.length > 0 && (
                            <button
                              onClick={() => {
                                const src = pr.transferSources[0];
                                const dest = warehouses?.find((w) => w.id !== src.warehouseId) || warehouses?.[0];
                                setTrfForm({
                                  sourceWarehouseId: src.warehouseId,
                                  destinationWarehouseId: dest?.id || '',
                                  productId: pr.productId,
                                  orderId: pr.orderId || '',
                                  quantity: Math.min(Number(pr.requiredQuantity), src.availableQuantity),
                                  notes: `Transfer for ${pr.requestNumber}`,
                                });
                                setTrfModalOpen(true);
                              }}
                              className="px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold"
                            >
                              Transfer Stock
                            </button>
                          )}
                          <button
                            onClick={() => {
                              setRepForm({
                                warehouseId: warehouses?.[0]?.id || '',
                                productId: pr.productId,
                                purchaseRequestId: pr.id,
                                orderId: pr.orderId || '',
                                quantity: Number(pr.shortageQuantity || pr.requiredQuantity),
                                sourcePlant: 'Hexachem Central Manufacturing Plant',
                                notes: `Internal replenishment for ${pr.requestNumber}`,
                              });
                              setRepModalOpen(true);
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
                          >
                            Request Replenishment
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* 2. REPLENISHMENT REQUESTS TAB */}
      {activeTab === 'REPLENISHMENTS' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
          {!replenishments || replenishments.length === 0 ? (
            <EmptyState
              title="No Internal Replenishment Requests"
              description="Create an internal replenishment request to replenish warehouse stock from Hexachem production."
            />
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase font-semibold">
                <tr>
                  <th className="py-3 px-4">Replenishment No</th>
                  <th className="py-3 px-4">Target Warehouse</th>
                  <th className="py-3 px-4">Product & Qty</th>
                  <th className="py-3 px-4">Source Plant</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {replenishments.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/50">
                    <td className="py-3 px-4 font-mono font-bold text-slate-900">{r.replenishmentNumber}</td>
                    <td className="py-3 px-4">
                      <p className="font-semibold text-slate-800">{r.warehouse?.name}</p>
                      <p className="text-[10px] text-slate-500 font-mono">{r.warehouse?.code}</p>
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-semibold text-slate-900">{r.product?.name}</p>
                      <p className="text-[10px] text-slate-500">
                        {Number(r.quantity)} {r.product?.uom || 'KG'}
                      </p>
                    </td>
                    <td className="py-3 px-4 text-slate-600">{r.sourcePlant}</td>
                    <td className="py-3 px-4">
                      <StatusBadge status={r.status} />
                    </td>
                    <td className="py-3 px-4 text-right space-x-2">
                      {r.status === 'PENDING' && user?.role === 'SUPER_ADMIN' && (
                        <button
                          onClick={() => approveRepMutation.mutate(r.id)}
                          className="px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold"
                        >
                          Approve
                        </button>
                      )}
                      {r.status !== 'RECEIVED' && r.status !== 'CANCELLED' && (
                        <button
                          onClick={() => receiveRepMutation.mutate(r.id)}
                          disabled={receiveRepMutation.isPending}
                          className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold inline-flex items-center gap-1"
                        >
                          <PackageCheck className="w-3.5 h-3.5" />
                          <span>Confirm Receipt</span>
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* 3. WAREHOUSE TRANSFERS TAB */}
      {activeTab === 'TRANSFERS' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
          {activeTransfers.length === 0 ? (
            <EmptyState
              title="No Active Warehouse Transfers"
              description="Initiate an inter-warehouse transfer to balance stock across active Hexachem warehouses."
            />
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase font-semibold">
                <tr>
                  <th className="py-3 px-4">Transfer No</th>
                  <th className="py-3 px-4">Source → Destination</th>
                  <th className="py-3 px-4">Product & Qty</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {activeTransfers.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50/50">
                    <td className="py-3 px-4 font-mono font-bold text-slate-900">{t.transferNumber}</td>
                    <td className="py-3 px-4">
                      <span className="font-semibold text-slate-800">{t.sourceWarehouse?.code}</span>
                      <span className="mx-1.5 text-slate-400">→</span>
                      <span className="font-semibold text-emerald-700">{t.destinationWarehouse?.code}</span>
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-semibold text-slate-900">{t.product?.name}</p>
                      <p className="text-[10px] text-slate-500">
                        {Number(t.quantity)} {t.product?.uom || 'KG'}
                      </p>
                    </td>
                    <td className="py-3 px-4">
                      <StatusBadge status={t.status} />
                    </td>
                    <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                      {t.status === 'PENDING_APPROVAL' && user?.role === 'SUPER_ADMIN' && (
                        <>
                          <button
                            onClick={() => approveTrfMutation.mutate({ id: t.id, decision: 'APPROVED' })}
                            className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
                          >
                            Approve
                          </button>
                          <button
                            onClick={() => approveTrfMutation.mutate({ id: t.id, decision: 'REJECTED' })}
                            className="px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold"
                          >
                            Reject
                          </button>
                        </>
                      )}
                      {t.status === 'APPROVED' && (
                        <button
                          onClick={() => dispatchTrfMutation.mutate(t.id)}
                          className="px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold inline-flex items-center gap-1"
                        >
                          <Truck className="w-3.5 h-3.5" />
                          <span>Dispatch</span>
                        </button>
                      )}
                      {(t.status === 'IN_TRANSIT' || t.status === 'PARTIALLY_RECEIVED') && (
                        <button
                          onClick={() => receiveTrfMutation.mutate(t.id)}
                          className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold inline-flex items-center gap-1"
                        >
                          <PackageCheck className="w-3.5 h-3.5" />
                          <span>Confirm Receipt</span>
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* 4. TRANSFER HISTORY TAB */}
      {activeTab === 'HISTORY' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
          {historyTransfers.length === 0 ? (
            <EmptyState title="No Completed Transfers" description="Completed or cancelled warehouse transfers will appear here." />
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase font-semibold">
                <tr>
                  <th className="py-3 px-4">Transfer No</th>
                  <th className="py-3 px-4">Route</th>
                  <th className="py-3 px-4">Product & Received Qty</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Updated</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {historyTransfers.map((t) => (
                  <tr key={t.id}>
                    <td className="py-3 px-4 font-mono font-bold text-slate-900">{t.transferNumber}</td>
                    <td className="py-3 px-4">
                      {t.sourceWarehouse?.code} → {t.destinationWarehouse?.code}
                    </td>
                    <td className="py-3 px-4">
                      {t.product?.name} ({Number(t.receivedQuantity)} / {Number(t.quantity)} {t.product?.uom || 'KG'})
                    </td>
                    <td className="py-3 px-4">
                      <StatusBadge status={t.status} />
                    </td>
                    <td className="py-3 px-4 text-slate-500">{new Date(t.updatedAt).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* Create Internal Replenishment Modal */}
      <Modal isOpen={repModalOpen} onClose={() => setRepModalOpen(false)} title="Create Internal Stock Replenishment">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createRepMutation.mutate(repForm);
          }}
          className="space-y-4 text-xs"
        >
          <div>
            <label className="font-semibold text-slate-700">Target Warehouse *</label>
            <select
              required
              value={repForm.warehouseId}
              onChange={(e) => setRepForm({ ...repForm, warehouseId: e.target.value })}
              className="mt-1 w-full p-2.5 rounded-lg border border-slate-300 bg-white"
            >
              <option value="" disabled>
                Select active warehouse...
              </option>
              {warehouses?.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name} ({w.code})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="font-semibold text-slate-700">Product *</label>
            <select
              required
              value={repForm.productId}
              onChange={(e) => setRepForm({ ...repForm, productId: e.target.value })}
              className="mt-1 w-full p-2.5 rounded-lg border border-slate-300 bg-white"
            >
              {products?.map((p: any) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.sku})
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="font-semibold text-slate-700">Quantity *</label>
              <input
                type="number"
                min="1"
                required
                value={repForm.quantity}
                onChange={(e) => setRepForm({ ...repForm, quantity: Number(e.target.value) })}
                className="mt-1 w-full p-2.5 rounded-lg border border-slate-300"
              />
            </div>
            <div>
              <label className="font-semibold text-slate-700">Source Plant</label>
              <input
                value={repForm.sourcePlant}
                onChange={(e) => setRepForm({ ...repForm, sourcePlant: e.target.value })}
                className="mt-1 w-full p-2.5 rounded-lg border border-slate-300"
              />
            </div>
          </div>
          <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
            <button type="button" onClick={() => setRepModalOpen(false)} className="px-4 py-2 rounded-lg border border-slate-200">
              Cancel
            </button>
            <button type="submit" disabled={createRepMutation.isPending} className="px-4 py-2 rounded-lg bg-emerald-600 text-white font-semibold">
              Submit Replenishment
            </button>
          </div>
        </form>
      </Modal>

      {/* Create Inter-Warehouse Transfer Modal */}
      <Modal isOpen={trfModalOpen} onClose={() => setTrfModalOpen(false)} title="Create Inter-Warehouse Stock Transfer">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createTrfMutation.mutate(trfForm);
          }}
          className="space-y-4 text-xs"
        >
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="font-semibold text-slate-700">Source Warehouse *</label>
              <select
                required
                value={trfForm.sourceWarehouseId}
                onChange={(e) => setTrfForm({ ...trfForm, sourceWarehouseId: e.target.value })}
                className="mt-1 w-full p-2.5 rounded-lg border border-slate-300 bg-white"
              >
                <option value="" disabled>
                  Select source...
                </option>
                {warehouses?.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name} ({w.code})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="font-semibold text-slate-700">Destination Warehouse *</label>
              <select
                required
                value={trfForm.destinationWarehouseId}
                onChange={(e) => setTrfForm({ ...trfForm, destinationWarehouseId: e.target.value })}
                className="mt-1 w-full p-2.5 rounded-lg border border-slate-300 bg-white"
              >
                <option value="" disabled>
                  Select destination...
                </option>
                {warehouses?.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name} ({w.code})
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="font-semibold text-slate-700">Product *</label>
              <select
                required
                value={trfForm.productId}
                onChange={(e) => setTrfForm({ ...trfForm, productId: e.target.value })}
                className="mt-1 w-full p-2.5 rounded-lg border border-slate-300 bg-white"
              >
                {products?.map((p: any) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.sku})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="font-semibold text-slate-700">Transfer Quantity *</label>
              <input
                type="number"
                min="1"
                required
                value={trfForm.quantity}
                onChange={(e) => setTrfForm({ ...trfForm, quantity: Number(e.target.value) })}
                className="mt-1 w-full p-2.5 rounded-lg border border-slate-300"
              />
            </div>
          </div>
          <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
            <button type="button" onClick={() => setTrfModalOpen(false)} className="px-4 py-2 rounded-lg border border-slate-200">
              Cancel
            </button>
            <button type="submit" disabled={createTrfMutation.isPending} className="px-4 py-2 rounded-lg bg-indigo-600 text-white font-semibold">
              Create Transfer Request
            </button>
          </div>
        </form>
      </Modal>

      {/* Toast */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 flex items-start gap-3 bg-white rounded-xl shadow-2xl border border-slate-200/80 p-4 min-w-[320px] max-w-sm">
          <div className={`p-1.5 rounded-lg shrink-0 ${toast.type === 'success' ? 'bg-emerald-50 text-emerald-600' : 'bg-rose-50 text-rose-600'}`}>
            {toast.type === 'success' ? <CheckCircle2 className="w-5 h-5" /> : <AlertCircle className="w-5 h-5" />}
          </div>
          <div className="flex-1 pr-2">
            <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider">{toast.type === 'success' ? 'Success' : 'Error'}</h4>
            <p className="text-sm font-medium text-slate-600 mt-0.5">{toast.message}</p>
          </div>
          <button type="button" onClick={() => setToast(null)} className="text-slate-400 hover:text-slate-600 p-1 rounded-md hover:bg-slate-100">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
};
