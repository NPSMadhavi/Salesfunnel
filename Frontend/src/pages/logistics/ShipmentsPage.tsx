import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../../services/api';
import { Shipment, SalesOrder, Warehouse } from '../../types';
import { StatusBadge, LoadingSpinner, EmptyState, Modal } from '../../components/common';
import { Truck, Plus, CheckCircle2, MapPin, Send, AlertCircle, FileCheck, RotateCcw, X, Users, Package, Eye, Warehouse as WarehouseIcon, ClipboardList } from 'lucide-react';
import { LogisticsWarehouseStockPanel, StockRequestModal, StockRequestPrefill } from './LogisticsWarehouseStockPanel';

export const ShipmentsPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<'SHIPMENTS' | 'RELEASED_QUEUE' | 'WAREHOUSE_STOCK' | 'STOCK_REQUESTS'>('RELEASED_QUEUE');

  const [selectedOrderForShip, setSelectedOrderForShip] = useState<SalesOrder | null>(null);
  const [selectedShipmentForPOD, setSelectedShipmentForPOD] = useState<Shipment | null>(null);
  const [selectedOrderForReturn, setSelectedOrderForReturn] = useState<any | null>(null);
  const [selectedShipmentIdForDetails, setSelectedShipmentIdForDetails] = useState<string | null>(null);
  const [stockRequestPrefill, setStockRequestPrefill] = useState<StockRequestPrefill | null>(null);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const showToast = React.useCallback((type: 'success' | 'error', message: string) => {
    setToast({ type, message });
    setTimeout(() => setToast(null), 4000);
  }, []);

  // Form states
  const [carrier, setCarrier] = useState('V-Trans Chemical Logistics');
  const [trackingNumber, setTrackingNumber] = useState('');
  const [warehouseId, setWarehouseId] = useState('');

  const [receiverName, setReceiverName] = useState('');
  const [customerAcceptance, setCustomerAcceptance] = useState<'ACCEPTED' | 'REJECTED' | 'DISPUTED'>('ACCEPTED');
  const [podNotes, setPodNotes] = useState('Goods received intact with test certificates and SDS.');

  const [returnReason, setReturnReason] = useState('Customer reported packaging damage during transit');
  const [returnedQty, setReturnedQty] = useState(1);

  // Fetch released orders waiting for fulfillment
  const { data: fulfillmentQueue, isLoading: loadingQueue } = useQuery({
    queryKey: ['fulfillment-queue'],
    queryFn: async () => {
      const res: any = await api.get('/logistics/fulfillment-queue');
      return res.data as SalesOrder[];
    },
  });

  // Fetch shipments
  const { data: shipments, isLoading: loadingShipments } = useQuery({
    queryKey: ['shipments'],
    queryFn: async () => {
      const res: any = await api.get('/logistics/shipments');
      return res.data as Shipment[];
    },
  });

  // Fetch active warehouses
  const { data: warehouses } = useQuery({
    queryKey: ['warehouses-active'],
    queryFn: async () => {
      const res: any = await api.get('/inventory/warehouses?activeOnly=true');
      return res.data as Warehouse[];
    },
  });

  // Fetch Order & Delivery Details for selected shipment
  const {
    data: shipmentDetails,
    isLoading: loadingDetails,
    error: detailsError,
  } = useQuery({
    queryKey: ['shipment-details', selectedShipmentIdForDetails],
    queryFn: async () => {
      const res: any = await api.get(`/logistics/shipments/${selectedShipmentIdForDetails}`);
      return res.data as {
        id: string;
        shipmentNumber: string;
        orderNumber: string;
        status: string;
        customer: {
          companyName: string;
          contactPerson: string;
          phone: string;
          email: string;
        };
        deliveryAddress: {
          address: string;
          city: string | null;
          state: string | null;
          postalCode: string | null;
          country: string | null;
        };
        products: {
          id: string;
          productName: string;
          sku: string;
          quantity: number;
          uom: string;
        }[];
      };
    },
    enabled: !!selectedShipmentIdForDetails,
    staleTime: 30000,
  });

  // Create shipment mutation
  const createShipmentMutation = useMutation({
    mutationFn: async (payload: any) => {
      const res: any = await api.post('/logistics/shipments', payload);
      return res;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['shipments'] });
      queryClient.invalidateQueries({ queryKey: ['fulfillment-queue'] });
      queryClient.invalidateQueries({ queryKey: ['inventory-overview'] });
      queryClient.invalidateQueries({ queryKey: ['products'] });
      queryClient.invalidateQueries({ queryKey: ['my-assigned-products'] });
      setSelectedOrderForShip(null);
    },
    onError: (err: any) => {
      showToast('error', err.message || 'Error creating shipment');
    },
  });

  // Allocate stock in WH-DEL-01 mutation
  const allocateStockMutation = useMutation({
    mutationFn: async ({ orderId, warehouseId }: { orderId: string; warehouseId: string }) => {
      const res: any = await api.post('/inventory/reserve', { orderId, warehouseId });
      return res;
    },
    onSuccess: (res: any) => {
      queryClient.invalidateQueries({ queryKey: ['fulfillment-queue'] });
      queryClient.invalidateQueries({ queryKey: ['wh-del-01-stock'] });
      showToast(res?.hasShortage ? 'error' : 'success', res?.message || 'Stock allocation processed.');
    },
    onError: (err: any) => {
      showToast('error', err?.response?.data?.message || err.message || 'Failed to allocate stock');
    },
  });

  // Dispatch shipment mutation
  const dispatchMutation = useMutation({
    mutationFn: async (id: string) => {
      const res: any = await api.post(`/logistics/shipments/${id}/dispatch`, { location: 'Regional Hub' });
      return res;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['shipments'] });
      queryClient.invalidateQueries({ queryKey: ['inventory-overview'] });
      queryClient.invalidateQueries({ queryKey: ['products'] });
      queryClient.invalidateQueries({ queryKey: ['my-assigned-products'] });
      showToast('success', 'Shipment dispatched with carrier!');
    },
    onError: (err: any) => {
      showToast('error', err?.response?.data?.message || err.message || 'Failed to dispatch shipment');
    },
  });

  // Record POD mutation
  const podMutation = useMutation({
    mutationFn: async ({ id, payload }: { id: string; payload: any }) => {
      const res: any = await api.post(`/delivery/shipments/${id}/pod`, payload);
      return res;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['shipments'] });
      queryClient.invalidateQueries({ queryKey: ['orders'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-stats'] });
      setSelectedShipmentForPOD(null);
      showToast('success', 'Proof of Delivery and customer acceptance recorded! Order closure and commission eligibility are calculated.');
    },
    onError: (err: any) => {
      showToast('error', err?.response?.data?.message || err.message || 'Failed to record Proof of Delivery');
    },
  });

  // Submit return request mutation
  const returnMutation = useMutation({
    mutationFn: async (payload: any) => {
      const res: any = await api.post('/returns', payload);
      return res;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['orders'] });
      setSelectedOrderForReturn(null);
      showToast('success', 'Return request filed. Order moved to DISPUTED to prevent closure pending inspection.');
    },
    onError: (err: any) => {
      showToast('error', err?.response?.data?.message || err.message || 'Failed to submit return request');
    },
  });

  const handleShipmentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrderForShip) return;

    const wh = warehouseId || warehouses?.[0]?.id;

    const itemsToShip = selectedOrderForShip.lines
      .filter((l) => Number(l.remainingQuantity) > 0)
      .map((l) => ({
        orderLineId: l.id,
        productId: l.productId,
        quantity: Number(l.remainingQuantity),
      }));

    if (itemsToShip.length === 0) {
      showToast('error', 'No remaining unshipped quantity on this order. Check Active Shipments to dispatch.');
      return;
    }

    createShipmentMutation.mutate({
      orderId: selectedOrderForShip.id,
      warehouseId: wh,
      carrier,
      trackingNumber: trackingNumber || `TRK-${Math.floor(10000000 + Math.random() * 90000000)}`,
      shippingAddress: selectedOrderForShip.shippingAddress,
      items: itemsToShip,
    });
  };

  const handlePODSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedShipmentForPOD) return;
    podMutation.mutate({
      id: selectedShipmentForPOD.id,
      payload: {
        receiverName,
        customerAcceptance,
        customerNotes: podNotes,
      },
    });
  };

  const handleReturnSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrderForReturn) return;
    returnMutation.mutate({
      orderId: selectedOrderForReturn.orderId,
      shipmentId: selectedOrderForReturn.id,
      reason: returnReason,
      returnedQuantity: Number(returnedQty),
    });
  };

  if (loadingQueue || loadingShipments) return <LoadingSpinner text="Loading logistics fulfillment tasks..." />;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Logistics, Packaging & Shipment Tracking</h1>
          <p className="text-xs text-slate-500 mt-1">
            Dispatch released orders, log carrier tracking updates, confirm customer delivery, and capture POD receipts.
          </p>
        </div>

        <div className="flex flex-wrap bg-slate-200 p-1 rounded-lg text-xs font-semibold gap-1">
          <button
            onClick={() => setActiveTab('RELEASED_QUEUE')}
            className={`px-3 py-1.5 rounded-md ${
              activeTab === 'RELEASED_QUEUE' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            Ready for Fulfillment ({fulfillmentQueue?.length || 0})
          </button>
          <button
            onClick={() => setActiveTab('SHIPMENTS')}
            className={`px-3 py-1.5 rounded-md ${
              activeTab === 'SHIPMENTS' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            Active Shipments ({shipments?.length || 0})
          </button>
          <button
            onClick={() => setActiveTab('WAREHOUSE_STOCK')}
            className={`px-3 py-1.5 rounded-md inline-flex items-center gap-1.5 ${
              activeTab === 'WAREHOUSE_STOCK' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            <WarehouseIcon className="w-3.5 h-3.5" />
            Warehouse Stock
          </button>
          <button
            onClick={() => setActiveTab('STOCK_REQUESTS')}
            className={`px-3 py-1.5 rounded-md inline-flex items-center gap-1.5 ${
              activeTab === 'STOCK_REQUESTS' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            <ClipboardList className="w-3.5 h-3.5" />
            My Stock Requests
          </button>
        </div>
      </div>

      {/* RELEASED FULFILLMENT QUEUE */}
      {activeTab === 'RELEASED_QUEUE' && (
        <div>
          {fulfillmentQueue?.length === 0 ? (
            <EmptyState
              title="Fulfillment Queue Empty"
              description="Orders appear here immediately when Finance verifies payment or approves credit clearance."
            />
          ) : (
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase font-semibold">
                  <tr>
                    <th className="py-3 px-4">Order Ref</th>
                    <th className="py-3 px-4">Customer & Destination</th>
                    <th className="py-3 px-4">Order Lines</th>
                    <th className="py-3 px-4">Payment Clearance</th>
                    <th className="py-3 px-4 text-right">Fulfillment Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {fulfillmentQueue?.map((ord) => (
                    <tr key={ord.id} className="hover:bg-slate-50/50 transition-colors">
                      <td className="py-3 px-4 font-bold font-mono text-slate-900">
                        <p>{ord.orderNumber}</p>
                        <span className="text-[10px] text-slate-400 font-normal">PO: {ord.customerPoRef || 'Direct'}</span>
                      </td>

                      <td className="py-3 px-4">
                        <p className="font-semibold text-slate-800">{ord.customer?.companyName}</p>
                        <p className="text-[10px] text-slate-500 line-clamp-1">{ord.shippingAddress}</p>
                      </td>

                      <td className="py-3 px-4 text-slate-600 space-y-1">
                        {ord.lines?.map((l: any) => (
                          <div key={l.id} className="flex flex-wrap items-center gap-1.5">
                            <span className="font-semibold text-slate-800">{l.product?.name || l.sku}</span>
                            <span className="text-slate-300">|</span>
                            <span className="text-slate-700 font-medium whitespace-nowrap">
                              Order Qty: {Number(l.quantity)} {l.uom}
                            </span>
                            <span className="text-slate-300">|</span>
                            <span
                              className={`px-2 py-0.5 rounded text-[11px] font-semibold border whitespace-nowrap ${
                                Number(l.whDelAvailable ?? 0) > 0 && Number(l.whDelAvailable ?? 0) >= Number(l.quantity || 0)
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : 'bg-rose-50 text-rose-700 border-rose-200'
                              }`}
                            >
                              Available: {Number(l.whDelAvailable ?? 0)} {l.uom}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                const orderQty = Number(l.quantity || 0);
                                const availQty = Number(l.whDelAvailable ?? 0);
                                const shortageQty = Math.max(0, orderQty - availQty);
                                setStockRequestPrefill({
                                  productId: l.productId,
                                  productName: l.product?.name || l.sku,
                                  sku: l.sku,
                                  uom: l.uom,
                                  availableQuantity: availQty,
                                  orderId: ord.id,
                                  orderNumber: ord.orderNumber,
                                  requiredQuantity: orderQty,
                                  suggestedQuantity: shortageQty > 0 ? shortageQty : orderQty,
                                });
                              }}
                              className="px-2.5 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 text-[11px] font-semibold hover:bg-indigo-100 whitespace-nowrap transition-colors"
                            >
                              Request Stock
                            </button>
                            {l.pendingStockRequest && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200 text-[10px] font-semibold whitespace-nowrap">
                                {l.pendingStockRequest.requestNumber} Pending
                              </span>
                            )}
                          </div>
                        ))}
                      </td>

                      <td className="py-3 px-4">
                        <span className="inline-flex items-center text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded border border-emerald-200">
                          <CheckCircle2 className="w-3.5 h-3.5 mr-1" />
                          Clearance Verified
                        </span>
                      </td>

                      <td className="py-3 px-4 text-right">
                        {ord.lines?.some((l: any) => Number(l.remainingQuantity) > 0) ? (
                          <div className="inline-flex items-center gap-1.5 justify-end">
                            {warehouses && warehouses.length > 0 && ord.lines?.some((l: any) => Number(l.reservedForOrder || 0) < Number(l.remainingQuantity)) && (
                              <button
                                type="button"
                                disabled={allocateStockMutation.isPending}
                                onClick={() =>
                                  allocateStockMutation.mutate({
                                    orderId: ord.id,
                                    warehouseId: warehouses[0].id,
                                  })
                                }
                                className="px-2.5 py-1.5 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-700 font-semibold text-xs"
                              >
                                Allocate Stock
                              </button>
                            )}
                            <button
                              onClick={() => {
                                setSelectedOrderForShip(ord);
                                if (warehouses && warehouses.length > 0) setWarehouseId(warehouses[0].id);
                              }}
                              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs shadow-sm flex items-center"
                            >
                              <Truck className="w-3.5 h-3.5 mr-1" />
                              <span>Pack & Create Shipment</span>
                            </button>
                          </div>
                        ) : (
                          <button
                            onClick={() => setActiveTab('SHIPMENTS')}
                            className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs inline-flex items-center ml-auto"
                          >
                            <span>View Active Shipment</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {activeTab === 'WAREHOUSE_STOCK' && (
        <LogisticsWarehouseStockPanel
          mode="STOCK"
          onToast={(msg) => showToast('success', msg)}
        />
      )}

      {activeTab === 'STOCK_REQUESTS' && (
        <LogisticsWarehouseStockPanel
          mode="REQUESTS"
          onToast={(msg) => showToast('success', msg)}
        />
      )}

      <StockRequestModal
        prefill={stockRequestPrefill}
        onClose={() => setStockRequestPrefill(null)}
        onSubmitted={(msg) => showToast('success', msg)}
      />

      {/* ACTIVE SHIPMENTS TAB */}
      {activeTab === 'SHIPMENTS' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase font-semibold">
              <tr>
                <th className="py-3 px-4">Shipment No</th>
                <th className="py-3 px-4">Customer & Carrier</th>
                <th className="py-3 px-4">Tracking Code</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {shipments?.map((shp) => (
                <tr key={shp.id} className="hover:bg-slate-50/50 transition-colors">
                  <td className="py-3 px-4 font-bold font-mono text-slate-900">
                    <p>{shp.shipmentNumber}</p>
                    <span className="text-[10px] text-slate-400 font-normal">Order: {shp.order?.orderNumber}</span>
                  </td>

                  <td className="py-3 px-4">
                    <p className="font-semibold text-slate-800">{shp.customer?.companyName}</p>
                    <p className="text-[10px] text-slate-500 font-medium">Carrier: {shp.carrier}</p>
                  </td>

                  <td className="py-3 px-4 font-mono font-bold text-slate-700">{shp.trackingNumber}</td>

                  <td className="py-3 px-4">
                    <StatusBadge status={shp.status} />
                  </td>

                  <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => setSelectedShipmentIdForDetails(shp.id)}
                      className="px-2.5 py-1 rounded border border-slate-200 text-slate-700 hover:bg-slate-100 text-[11px] font-semibold inline-flex items-center transition-colors"
                    >
                      <Eye className="w-3 h-3 mr-1" />
                      <span>Details</span>
                    </button>

                    {shp.status === 'PROCESSING' && (
                      <button
                        onClick={() => dispatchMutation.mutate(shp.id)}
                        disabled={dispatchMutation.isPending}
                        className="px-2.5 py-1 rounded bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs"
                      >
                        Dispatch Carrier
                      </button>
                    )}

                    {shp.status !== 'DELIVERED' && (
                      <button
                        onClick={() => {
                          setSelectedShipmentForPOD(shp);
                          setReceiverName('Warehouse Store Incharge');
                        }}
                        className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs"
                      >
                        Record POD
                      </button>
                    )}

                    {shp.status === 'DELIVERED' && (
                      <button
                        onClick={() => setSelectedOrderForReturn(shp)}
                        className="px-2 py-1 rounded border border-rose-200 text-rose-600 hover:bg-rose-50 text-[11px] font-semibold inline-flex items-center"
                      >
                        <RotateCcw className="w-3 h-3 mr-1" />
                        <span>Raise Return</span>
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Create Shipment Modal */}
      <Modal
        isOpen={!!selectedOrderForShip}
        onClose={() => setSelectedOrderForShip(null)}
        title={`Prepare Shipment: ${selectedOrderForShip?.orderNumber}`}
      >
        <form onSubmit={handleShipmentSubmit} className="space-y-4 text-xs">
          <div className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-600">Dispatching From</span>
            <span className="text-xs font-bold text-slate-900">Warehouse</span>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Chemical Logistics Carrier *</label>
              <input
                type="text"
                required
                value={carrier}
                onChange={(e) => setCarrier(e.target.value)}
                className="mt-1 w-full text-xs p-2.5 rounded-lg border border-slate-300"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">Airway Bill / Consignment No</label>
              <input
                type="text"
                value={trackingNumber}
                onChange={(e) => setTrackingNumber(e.target.value)}
                placeholder="Auto-generated if blank"
                className="mt-1 w-full text-xs p-2.5 rounded-lg border border-slate-300 font-mono uppercase"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">Delivery Destination Address</label>
            <textarea
              rows={2}
              value={selectedOrderForShip?.shippingAddress}
              disabled
              className="mt-1 w-full text-xs p-2.5 rounded-lg border border-slate-200 bg-slate-100"
            />
          </div>

          <div className="pt-3 border-t border-slate-100 flex justify-end space-x-2">
            <button
              type="button"
              onClick={() => setSelectedOrderForShip(null)}
              className="px-4 py-2 border border-slate-200 text-xs font-semibold rounded-lg text-slate-600 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={createShipmentMutation.isPending}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg transition-colors"
            >
              {createShipmentMutation.isPending ? 'Packaging...' : 'Generate Consignment'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Record Proof of Delivery (POD) Modal */}
      <Modal
        isOpen={!!selectedShipmentForPOD}
        onClose={() => setSelectedShipmentForPOD(null)}
        title={`Record Proof of Delivery: ${selectedShipmentForPOD?.shipmentNumber}`}
      >
        <form onSubmit={handlePODSubmit} className="space-y-4 text-xs">
          <div>
            <label className="block text-xs font-semibold text-slate-700">Receiver Contact Name *</label>
            <input
              type="text"
              required
              value={receiverName}
              onChange={(e) => setReceiverName(e.target.value)}
              className="mt-1 w-full text-xs p-2.5 rounded-lg border border-slate-300"
              placeholder="e.g. Anil Sood (Receiving Incharge)"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">Customer Acceptance Status *</label>
            <select
              value={customerAcceptance}
              onChange={(e) => setCustomerAcceptance(e.target.value as any)}
              className="mt-1 w-full text-xs p-2.5 rounded-lg border border-slate-300"
            >
              <option value="ACCEPTED">Accepted in Full (Good Sound Condition)</option>
              <option value="DISPUTED">Disputed (Damage / Leakage / Shortage)</option>
              <option value="REJECTED">Rejected by Customer</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">Delivery Inspection Notes</label>
            <textarea
              rows={3}
              value={podNotes}
              onChange={(e) => setPodNotes(e.target.value)}
              className="mt-1 w-full text-xs p-2.5 rounded-lg border border-slate-300"
            />
          </div>

          <div className="pt-3 border-t border-slate-100 flex justify-end space-x-2">
            <button
              type="button"
              onClick={() => setSelectedShipmentForPOD(null)}
              className="px-4 py-2 border border-slate-200 text-xs font-semibold rounded-lg text-slate-600 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={podMutation.isPending}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg transition-colors"
            >
              {podMutation.isPending ? 'Saving...' : 'Save POD & Customer Confirmation'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Return Request Modal */}
      <Modal
        isOpen={!!selectedOrderForReturn}
        onClose={() => setSelectedOrderForReturn(null)}
        title="File Customer Return / Dispute Request"
      >
        <form onSubmit={handleReturnSubmit} className="space-y-4 text-xs">
          <div>
            <label className="block text-xs font-semibold text-slate-700">Return Reason *</label>
            <textarea
              rows={3}
              required
              value={returnReason}
              onChange={(e) => setReturnReason(e.target.value)}
              className="mt-1 w-full text-xs p-2.5 rounded-lg border border-slate-300"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">Returned Quantity (Units) *</label>
            <input
              type="number"
              min="1"
              required
              value={returnedQty}
              onChange={(e) => setReturnedQty(Number(e.target.value))}
              className="mt-1 w-full text-xs p-2.5 rounded-lg border border-slate-300"
            />
          </div>

          <div className="pt-3 border-t border-slate-100 flex justify-end space-x-2">
            <button
              type="button"
              onClick={() => setSelectedOrderForReturn(null)}
              className="px-4 py-2 border border-slate-200 text-xs font-semibold rounded-lg text-slate-600 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={returnMutation.isPending}
              className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold rounded-lg transition-colors"
            >
              File Return & Dispute
            </button>
          </div>
        </form>
      </Modal>

      {/* Toast Notification */}
      {/* Order & Delivery Details Modal */}
      {selectedShipmentIdForDetails && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setSelectedShipmentIdForDetails(null)}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-2xl w-full max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="p-1.5 rounded-lg bg-slate-100 text-slate-700">
                  <Truck className="w-4 h-4" />
                </div>
                <h2 className="text-base font-bold text-slate-900">Order & Delivery Details</h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedShipmentIdForDetails(null)}
                aria-label="Close modal"
                className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 space-y-4">
              {loadingDetails ? (
                <LoadingSpinner text="Loading order & delivery details..." />
              ) : detailsError || !shipmentDetails ? (
                <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl flex items-center gap-2.5 text-xs text-rose-700">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>
                    {(detailsError as any)?.response?.data?.message ||
                      (detailsError as any)?.message ||
                      'Unable to load shipment details. Please try again.'}
                  </span>
                </div>
              ) : (
                <>
                  {/* A. Shipment Details */}
                  <div className="bg-slate-50 border border-slate-200/80 rounded-xl px-4 py-3 grid grid-cols-1 sm:grid-cols-3 gap-3 items-center">
                    <div>
                      <p className="text-[11px] font-medium text-slate-500">Shipment No.</p>
                      <p className="text-sm font-bold text-slate-900 font-mono mt-0.5">
                        {shipmentDetails.shipmentNumber}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] font-medium text-slate-500">Order No.</p>
                      <p className="text-sm font-bold text-blue-700 font-mono mt-0.5">
                        {shipmentDetails.orderNumber}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] font-medium text-slate-500">Status</p>
                      <div className="mt-0.5">
                        <StatusBadge status={shipmentDetails.status} />
                      </div>
                    </div>
                  </div>

                  {/* B. Customer Details & C. Delivery Address */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* Customer Details */}
                    <div className="border border-slate-200/80 rounded-xl overflow-hidden bg-slate-50/40">
                      <div className="px-4 py-2.5 bg-slate-100/70 border-b border-slate-200/70 flex items-center gap-2">
                        <Users className="w-3.5 h-3.5 text-slate-700" />
                        <h3 className="text-xs font-bold text-slate-900">Customer Details</h3>
                      </div>
                      <div className="p-4 space-y-2 text-xs">
                        <div className="grid grid-cols-[95px_1fr] gap-2">
                          <span className="text-slate-500">Customer</span>
                          <span className="font-bold text-slate-900 break-words">
                            {shipmentDetails.customer.companyName || 'Not Available'}
                          </span>
                        </div>
                        <div className="grid grid-cols-[95px_1fr] gap-2">
                          <span className="text-slate-500">Contact Person</span>
                          <span className="font-medium text-slate-800 break-words">
                            {shipmentDetails.customer.contactPerson || 'Not Available'}
                          </span>
                        </div>
                        <div className="grid grid-cols-[95px_1fr] gap-2">
                          <span className="text-slate-500">Phone</span>
                          <span className="font-medium text-slate-800 break-words">
                            {shipmentDetails.customer.phone || 'Not Available'}
                          </span>
                        </div>
                        <div className="grid grid-cols-[95px_1fr] gap-2">
                          <span className="text-slate-500">Email</span>
                          <span className="font-medium text-slate-800 break-all">
                            {shipmentDetails.customer.email || 'Not Available'}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Delivery Address */}
                    <div className="border border-slate-200/80 rounded-xl overflow-hidden bg-slate-50/40">
                      <div className="px-4 py-2.5 bg-slate-100/70 border-b border-slate-200/70 flex items-center gap-2">
                        <MapPin className="w-3.5 h-3.5 text-slate-700" />
                        <h3 className="text-xs font-bold text-slate-900">Delivery Address</h3>
                      </div>
                      <div className="p-4 text-xs text-slate-800 space-y-1 leading-relaxed">
                        <p className="font-medium break-words">
                          {shipmentDetails.deliveryAddress.address || 'Not Available'}
                        </p>
                        {(shipmentDetails.deliveryAddress.city ||
                          shipmentDetails.deliveryAddress.state ||
                          shipmentDetails.deliveryAddress.postalCode) && (
                          <p>
                            {[
                              shipmentDetails.deliveryAddress.city,
                              shipmentDetails.deliveryAddress.state,
                            ]
                              .filter(Boolean)
                              .join(', ')}
                            {shipmentDetails.deliveryAddress.postalCode
                              ? ` - ${shipmentDetails.deliveryAddress.postalCode}`
                              : ''}
                          </p>
                        )}
                        {shipmentDetails.deliveryAddress.country && (
                          <p className="font-semibold text-slate-900">
                            {shipmentDetails.deliveryAddress.country}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* D. Product Details */}
                  <div className="border border-slate-200/80 rounded-xl overflow-hidden">
                    <div className="px-4 py-2.5 bg-slate-100/70 border-b border-slate-200/70 flex items-center gap-2">
                      <Package className="w-3.5 h-3.5 text-slate-700" />
                      <h3 className="text-xs font-bold text-slate-900">Product Details</h3>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                          <tr>
                            <th className="py-2.5 px-4">Product</th>
                            <th className="py-2.5 px-4">SKU</th>
                            <th className="py-2.5 px-4 text-right">Quantity</th>
                            <th className="py-2.5 px-4 text-center">UOM</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {shipmentDetails.products.length === 0 ? (
                            <tr>
                              <td colSpan={4} className="py-4 px-4 text-center text-slate-400">
                                No product items found for this order.
                              </td>
                            </tr>
                          ) : (
                            shipmentDetails.products.map((item) => (
                              <tr key={item.id} className="hover:bg-slate-50/50">
                                <td className="py-2.5 px-4 font-semibold text-slate-900">
                                  {item.productName}
                                </td>
                                <td className="py-2.5 px-4 font-mono text-slate-700">
                                  {item.sku}
                                </td>
                                <td className="py-2.5 px-4 text-right font-bold text-slate-900">
                                  {item.quantity}
                                </td>
                                <td className="py-2.5 px-4 text-center font-medium text-slate-700">
                                  {item.uom}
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
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-3.5 border-t border-slate-100 flex justify-end">
              <button
                type="button"
                onClick={() => setSelectedShipmentIdForDetails(null)}
                className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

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
