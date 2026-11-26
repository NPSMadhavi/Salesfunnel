import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../../services/api';
import { PurchaseRequest, PurchaseOrder, Supplier, Warehouse } from '../../types';
import { StatusBadge, LoadingSpinner, EmptyState, Modal } from '../../components/common';
import {
  Building2,
  Plus,
  CheckCircle2,
  PackageCheck,
  AlertCircle,
  X,
  Boxes,
  ArrowRight,
  Truck,
  ExternalLink,
} from 'lucide-react';

export const ProcurementPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<'REQUESTS' | 'ORDERS' | 'SUPPLIERS'>('REQUESTS');
  const [selectedPR, setSelectedPR] = useState<PurchaseRequest | null>(null);
  const [supplierId, setSupplierId] = useState('');
  const [targetWarehouseId, setTargetWarehouseId] = useState('');
  const [unitPrice, setUnitPrice] = useState(200);
  const [expectedDeliveryDate, setExpectedDeliveryDate] = useState('');
  const [grnWarehouseMap, setGrnWarehouseMap] = useState<Record<string, string>>({});
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const showToast = React.useCallback((type: 'success' | 'error', message: string) => {
    setToast({ type, message });
    setTimeout(() => setToast(null), 4000);
  }, []);

  const { data: requests, isLoading: loadingReqs } = useQuery({
    queryKey: ['purchase-requests'],
    queryFn: async () => {
      const res: any = await api.get('/procurement/requests');
      return res.data as PurchaseRequest[];
    },
  });

  const { data: purchaseOrders, isLoading: loadingOrders } = useQuery({
    queryKey: ['purchase-orders'],
    queryFn: async () => {
      const res: any = await api.get('/procurement/orders');
      return res.data as any[];
    },
  });

  const { data: suppliers } = useQuery({
    queryKey: ['suppliers'],
    queryFn: async () => {
      const res: any = await api.get('/procurement/suppliers');
      return res.data as Supplier[];
    },
  });

  const { data: warehouses } = useQuery({
    queryKey: ['warehouses'],
    queryFn: async () => {
      const res: any = await api.get('/inventory/warehouses');
      return res.data as Warehouse[];
    },
  });

  // Create PO mutation
  const createPOMutation = useMutation({
    mutationFn: async (payload: any) => {
      const res: any = await api.post('/procurement/orders', payload);
      return res;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['purchase-requests'] });
      queryClient.invalidateQueries({ queryKey: ['purchase-orders'] });
      queryClient.invalidateQueries({ queryKey: ['orders-awaiting-allocation'] });
      setSelectedPR(null);
      showToast('success', 'Purchase Order generated and approved successfully!');
    },
    onError: (err: any) => {
      showToast('error', err?.response?.data?.message || err.message || 'Failed to create PO');
    },
  });

  // Goods receipt (GRN) mutation
  const grnMutation = useMutation({
    mutationFn: async ({ poId, warehouseId }: { poId: string; warehouseId: string }) => {
      const res: any = await api.post('/procurement/grn', { purchaseOrderId: poId, warehouseId });
      return res;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['purchase-orders'] });
      queryClient.invalidateQueries({ queryKey: ['purchase-requests'] });
      queryClient.invalidateQueries({ queryKey: ['inventory-overview'] });
      queryClient.invalidateQueries({ queryKey: ['orders-awaiting-allocation'] });
      queryClient.invalidateQueries({ queryKey: ['fulfillment-queue'] });
      showToast('success', 'Goods Receipt Note (GRN) confirmed. Warehouse stock has been replenished and is ready for order allocation!');
    },
    onError: (err: any) => {
      showToast('error', err?.response?.data?.message || err.message || 'Failed to record GRN');
    },
  });

  const handlePOSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPR || !supplierId) return;
    createPOMutation.mutate({
      purchaseRequestId: selectedPR.id,
      supplierId,
      productId: selectedPR.productId,
      quantity: Number(selectedPR.shortageQuantity ?? selectedPR.requiredQuantity),
      unitPrice: Number(unitPrice),
      taxRate: 9,
      expectedDeliveryDate: expectedDeliveryDate || undefined,
    });
  };

  const handleOpenCreatePO = (pr: PurchaseRequest) => {
    setSelectedPR(pr);
    if (suppliers && suppliers.length > 0) setSupplierId(suppliers[0].id);
    if (warehouses && warehouses.length > 0) setTargetWarehouseId(pr.warehouseId || warehouses[0].id);
    setUnitPrice(Number(pr.product?.basePrice) || 200);
  };

  if (loadingReqs || loadingOrders) return <LoadingSpinner text="Loading procurement records..." />;

  const pendingRequestsCount = requests?.filter((r) => r.status === 'PENDING').length || 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Procurement & Supplier Coordination</h1>
          <p className="text-xs text-slate-500 mt-1">
            Resolve stock shortages triggered by released orders, issue purchase orders, and receive raw materials into warehouse inventory.
          </p>
        </div>

        <div className="flex bg-slate-200 p-1 rounded-lg text-xs font-semibold">
          <button
            onClick={() => setActiveTab('REQUESTS')}
            className={`px-3 py-1.5 rounded-md flex items-center gap-1.5 ${
              activeTab === 'REQUESTS' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            <span>Shortage Requests</span>
            <span
              className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                pendingRequestsCount > 0 ? 'bg-rose-100 text-rose-700' : 'bg-slate-300 text-slate-700'
              }`}
            >
              {requests?.length || 0}
            </span>
          </button>
          <button
            onClick={() => setActiveTab('ORDERS')}
            className={`px-3 py-1.5 rounded-md ${
              activeTab === 'ORDERS' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            Purchase Orders ({purchaseOrders?.length || 0})
          </button>
          <button
            onClick={() => setActiveTab('SUPPLIERS')}
            className={`px-3 py-1.5 rounded-md ${
              activeTab === 'SUPPLIERS' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            Suppliers ({suppliers?.length || 0})
          </button>
        </div>
      </div>

      {/* SHORTAGE PURCHASE REQUESTS TAB */}
      {activeTab === 'REQUESTS' && (
        <div>
          {requests?.length === 0 ? (
            <EmptyState
              title="No Shortages Detected"
              description="Inventory across all warehouse locations is sufficient to fulfill released orders."
            />
          ) : (
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="p-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-700">
                  Active Shortage Requests ({requests?.length})
                </span>
                <span className="text-[11px] text-slate-500">
                  Triggered automatically when sales orders are released with insufficient inventory
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs whitespace-nowrap">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase font-semibold">
                    <tr>
                      <th className="py-3 px-4">Sales Order</th>
                      <th className="py-3 px-4">Customer</th>
                      <th className="py-3 px-4">Product Name & SKU</th>
                      <th className="py-3 px-4 text-center">Required Qty</th>
                      <th className="py-3 px-4 text-center">Available Qty</th>
                      <th className="py-3 px-4 text-center">Shortage Qty</th>
                      <th className="py-3 px-4">Warehouse</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {requests?.map((pr) => {
                      const orderNum = pr.orderNumber || pr.order?.orderNumber || 'N/A';
                      const custName = pr.customerName || pr.order?.customer?.companyName || 'N/A';
                      const prodName = pr.productName || pr.product?.name || 'N/A';
                      const sku = pr.sku || pr.product?.sku || 'N/A';
                      const uom = pr.uom || pr.product?.uom || 'KG';
                      const orderQty = pr.orderQuantity ?? pr.requiredQuantity;
                      const availQty = pr.availableQuantity ?? 0;
                      const shortageQty = pr.shortageQuantity ?? pr.requiredQuantity;
                      const whDisplay = pr.warehouseCode
                        ? `${pr.warehouseCode} - ${pr.warehouseName || ''}`
                        : pr.warehouseName || 'WH-DEL-01 (Northern Regional DC)';

                      return (
                        <tr key={pr.id} className="hover:bg-slate-50/50 transition-colors">
                          <td className="py-3 px-4">
                            <span className="font-bold font-mono text-slate-900 block">{orderNum}</span>
                            <span className="text-[10px] text-slate-400 font-mono">{pr.requestNumber}</span>
                          </td>
                          <td className="py-3 px-4 font-semibold text-slate-800">{custName}</td>
                          <td className="py-3 px-4">
                            <p className="font-semibold text-slate-900">{prodName}</p>
                            <span className="text-[10px] text-emerald-700 font-mono bg-emerald-50 px-1 py-0.5 rounded border border-emerald-200">
                              SKU: {sku}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-center font-bold text-slate-900">
                            {orderQty} {uom}
                          </td>
                          <td className="py-3 px-4 text-center">
                            <span
                              className={`font-bold px-2 py-0.5 rounded ${
                                availQty > 0
                                  ? 'text-emerald-700 bg-emerald-50'
                                  : 'text-rose-700 bg-rose-50'
                              }`}
                            >
                              {availQty} {uom}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-center">
                            <span className="font-bold text-rose-700 bg-rose-100 px-2.5 py-1 rounded-full text-xs">
                              {shortageQty} {uom}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-slate-600 font-medium">
                            <div className="flex items-center gap-1">
                              <Boxes className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              <span className="truncate max-w-[200px]" title={whDisplay}>
                                {whDisplay}
                              </span>
                            </div>
                          </td>
                          <td className="py-3 px-4">
                            <StatusBadge status={pr.status} />
                          </td>
                          <td className="py-3 px-4 text-right">
                            {pr.status === 'PENDING' && (
                              <button
                                onClick={() => handleOpenCreatePO(pr)}
                                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-sm transition-colors"
                              >
                                Create PO →
                              </button>
                            )}
                            {pr.status === 'PO_CREATED' && (
                              <button
                                onClick={() => setActiveTab('ORDERS')}
                                className="px-2.5 py-1 rounded bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100 text-xs font-semibold inline-flex items-center gap-1"
                              >
                                <span>View PO</span>
                                <ExternalLink className="w-3 h-3" />
                              </button>
                            )}
                            {pr.status === 'FULFILLED' && (
                              <span className="text-xs font-bold text-emerald-700 flex items-center justify-end gap-1">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Fulfilled</span>
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* PURCHASE ORDERS TAB */}
      {activeTab === 'ORDERS' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="p-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-700">
              Purchase Orders ({purchaseOrders?.length || 0})
            </span>
            <span className="text-[11px] text-slate-500">
              Manage supplier orders and confirm Goods Receipt Notes (GRN) to inward physical stock
            </span>
          </div>
          {purchaseOrders?.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              <Truck className="w-8 h-8 text-slate-300 mx-auto mb-2" />
              <p className="font-semibold text-slate-600">No Purchase Orders Created</p>
              <p className="text-slate-400 mt-0.5">
                Go to the Shortage Requests tab to generate purchase orders for pending order shortages.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs whitespace-nowrap">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase font-semibold">
                  <tr>
                    <th className="py-3 px-4">PO Number</th>
                    <th className="py-3 px-4">Linked Sales Order</th>
                    <th className="py-3 px-4">Supplier</th>
                    <th className="py-3 px-4">Product Line</th>
                    <th className="py-3 px-4">Total Amount</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Warehouse Receipt (GRN)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {purchaseOrders?.map((po: any) => {
                    const line = po.lines?.[0];
                    const linkedOrderNum = po.purchaseRequest?.order?.orderNumber || 'N/A';
                    const linkedCust = po.purchaseRequest?.order?.customer?.companyName || '';
                    const defaultWhId = grnWarehouseMap[po.id] || warehouses?.[0]?.id || '';

                    return (
                      <tr key={po.id} className="hover:bg-slate-50/50 transition-colors">
                        <td className="py-3 px-4 font-bold font-mono text-slate-900">{po.poNumber}</td>
                        <td className="py-3 px-4">
                          <span className="font-bold font-mono text-indigo-700 block">{linkedOrderNum}</span>
                          {linkedCust && <span className="text-[10px] text-slate-500">{linkedCust}</span>}
                        </td>
                        <td className="py-3 px-4 font-semibold text-slate-800">
                          {po.supplier?.supplierName}
                        </td>
                        <td className="py-3 px-4">
                          <p className="font-semibold text-slate-900">{line?.product?.name || 'Chemical Product'}</p>
                          <p className="text-[10px] text-slate-500">
                            Qty: <strong className="text-slate-800">{line?.quantity} {line?.product?.uom || 'KG'}</strong>
                            {line?.receivedQuantity > 0 && (
                              <span className="ml-1 text-emerald-600 font-semibold">
                                (Received: {line.receivedQuantity})
                              </span>
                            )}
                          </p>
                        </td>
                        <td className="py-3 px-4 font-bold text-slate-900">
                          SGD {Number(po.totalAmount).toLocaleString()}
                        </td>
                        <td className="py-3 px-4">
                          <StatusBadge status={po.status} />
                        </td>
                        <td className="py-3 px-4 text-right">
                          {po.status !== 'FULLY_RECEIVED' ? (
                            <div className="inline-flex items-center gap-2">
                              <select
                                value={defaultWhId}
                                onChange={(e) =>
                                  setGrnWarehouseMap({ ...grnWarehouseMap, [po.id]: e.target.value })
                                }
                                className="text-xs p-1.5 rounded-lg border border-slate-300 bg-white"
                              >
                                {warehouses?.map((wh) => (
                                  <option key={wh.id} value={wh.id}>
                                    {wh.code} ({wh.name.split(' ')[0]})
                                  </option>
                                ))}
                              </select>
                              <button
                                onClick={() => {
                                  const targetWh = defaultWhId || warehouses?.[0]?.id;
                                  if (targetWh) {
                                    grnMutation.mutate({ poId: po.id, warehouseId: targetWh });
                                  } else {
                                    showToast('error', 'Please select a receiving warehouse');
                                  }
                                }}
                                disabled={grnMutation.isPending}
                                className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors inline-flex items-center gap-1 shadow-sm disabled:opacity-50"
                              >
                                <PackageCheck className="w-3.5 h-3.5" />
                                <span>Confirm GRN Receipt</span>
                              </button>
                            </div>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-xs text-emerald-700 font-bold bg-emerald-50 px-2.5 py-1 rounded-lg border border-emerald-200">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Stock Inwarded & Available</span>
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* SUPPLIERS TAB */}
      {activeTab === 'SUPPLIERS' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {suppliers?.map((sup) => (
            <div key={sup.id} className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm text-xs space-y-2">
              <div className="flex justify-between items-start">
                <div>
                  <span className="text-[10px] font-mono text-slate-400 font-bold">{sup.supplierCode}</span>
                  <h3 className="text-sm font-bold text-slate-900">{sup.supplierName}</h3>
                </div>
                <StatusBadge status={sup.status} />
              </div>
              <p className="text-slate-600">Contact: {sup.contactPerson} • {sup.phone}</p>
              <p className="text-slate-500">Supplies: {sup.suppliedProducts}</p>
              <p className="text-[10px] text-slate-400">UEN / GST: {sup.gstin}</p>
            </div>
          ))}
        </div>
      )}

      {/* Create PO Modal */}
      <Modal
        isOpen={!!selectedPR}
        onClose={() => setSelectedPR(null)}
        title={`Generate Purchase Order for ${selectedPR?.productName || selectedPR?.product?.name || 'Chemical'}`}
      >
        <form onSubmit={handlePOSubmit} className="space-y-4 text-xs">
          {/* Linked Order & Product Summary Card */}
          <div className="bg-slate-50 border border-slate-200 p-3 rounded-lg space-y-1">
            <div className="flex justify-between items-center text-[11px]">
              <span className="text-slate-500 font-medium">Linked Sales Order:</span>
              <span className="font-mono font-bold text-slate-800">
                {selectedPR?.orderNumber || selectedPR?.order?.orderNumber}
              </span>
            </div>
            <div className="flex justify-between items-center text-[11px]">
              <span className="text-slate-500 font-medium">Customer:</span>
              <span className="font-semibold text-slate-800">
                {selectedPR?.customerName || selectedPR?.order?.customer?.companyName}
              </span>
            </div>
            <div className="flex justify-between items-center text-[11px]">
              <span className="text-slate-500 font-medium">Product / SKU:</span>
              <span className="font-semibold text-slate-800">
                {selectedPR?.productName || selectedPR?.product?.name} ({selectedPR?.sku || selectedPR?.product?.sku})
              </span>
            </div>
            <div className="flex justify-between items-center text-[11px] pt-1 border-t border-slate-200">
              <span className="text-rose-600 font-bold">Shortage Quantity:</span>
              <span className="font-bold text-rose-700 bg-rose-100 px-2 py-0.5 rounded text-xs">
                {selectedPR?.shortageQuantity ?? selectedPR?.requiredQuantity} {selectedPR?.uom || selectedPR?.product?.uom || 'KG'}
              </span>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">Approved Chemical Supplier *</label>
            <select
              required
              value={supplierId}
              onChange={(e) => setSupplierId(e.target.value)}
              className="mt-1 w-full text-xs p-2.5 rounded-lg border border-slate-300 focus:outline-none focus:border-emerald-500"
            >
              {suppliers?.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.supplierName} ({s.supplierCode})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Order Quantity</label>
              <input
                type="text"
                disabled
                value={`${selectedPR?.shortageQuantity ?? selectedPR?.requiredQuantity} ${selectedPR?.uom || selectedPR?.product?.uom || 'KG'}`}
                className="mt-1 w-full text-xs p-2.5 rounded-lg border border-slate-200 bg-slate-100 font-bold text-slate-800"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">Supplier Unit Price (SGD) *</label>
              <input
                type="number"
                required
                min="1"
                value={unitPrice}
                onChange={(e) => setUnitPrice(Number(e.target.value))}
                className="mt-1 w-full text-xs p-2.5 rounded-lg border border-slate-300 focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">Expected Delivery Date</label>
            <input
              type="date"
              value={expectedDeliveryDate}
              onChange={(e) => setExpectedDeliveryDate(e.target.value)}
              className="mt-1 w-full text-xs p-2.5 rounded-lg border border-slate-300 focus:outline-none focus:border-emerald-500"
            />
          </div>

          <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-2.5 text-[11px] text-emerald-800 flex justify-between items-center">
            <span>Estimated Total (incl. 9% Singapore GST):</span>
            <span className="font-bold text-xs">
              SGD {((Number(selectedPR?.shortageQuantity ?? selectedPR?.requiredQuantity) || 1) * unitPrice * 1.09).toLocaleString('en-SG', { maximumFractionDigits: 2 })}
            </span>
          </div>

          <div className="pt-3 border-t border-slate-100 flex justify-end space-x-2">
            <button
              type="button"
              onClick={() => setSelectedPR(null)}
              className="px-4 py-2 border border-slate-200 text-xs font-semibold rounded-lg text-slate-600 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={createPOMutation.isPending}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg transition-colors shadow-sm disabled:opacity-50"
            >
              {createPOMutation.isPending ? 'Generating...' : 'Issue Purchase Order'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 flex items-start gap-3 bg-white rounded-xl shadow-2xl border border-slate-200/80 p-4 min-w-[320px] max-w-sm animate-in slide-in-from-bottom-3 fade-in duration-200">
          <div className={`p-1.5 rounded-lg shrink-0 ${toast.type === 'success' ? 'bg-emerald-50 text-emerald-600' : 'bg-rose-50 text-rose-600'}`}>
            {toast.type === 'success' ? <CheckCircle2 className="w-5 h-5" /> : <AlertCircle className="w-5 h-5" />}
          </div>
          <div className="flex-1 pr-2">
            <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider">{toast.type === 'success' ? 'Success' : 'Error'}</h4>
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
