import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../../services/api';
import { Shipment, SalesOrder, Warehouse } from '../../types';
import { StatusBadge, LoadingSpinner, EmptyState, Modal } from '../../components/common';
import { Truck, Plus, CheckCircle2, MapPin, Send, AlertCircle, FileCheck, RotateCcw, X } from 'lucide-react';

export const ShipmentsPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<'SHIPMENTS' | 'RELEASED_QUEUE'>('RELEASED_QUEUE');

  const [selectedOrderForShip, setSelectedOrderForShip] = useState<SalesOrder | null>(null);
  const [selectedShipmentForPOD, setSelectedShipmentForPOD] = useState<Shipment | null>(null);
  const [selectedOrderForReturn, setSelectedOrderForReturn] = useState<any | null>(null);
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

  // Fetch warehouses
  const { data: warehouses } = useQuery({
    queryKey: ['warehouses'],
    queryFn: async () => {
      const res: any = await api.get('/inventory/warehouses');
      return res.data as Warehouse[];
    },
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
      setSelectedOrderForShip(null);
    },
    onError: (err: any) => {
      showToast('error', err.message || 'Error creating shipment');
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
  });

  const handleShipmentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrderForShip) return;

    const wh = warehouseId || warehouses?.[0]?.id;
    if (!wh) {
      showToast('error', 'Please select a warehouse');
      return;
    }

    createShipmentMutation.mutate({
      orderId: selectedOrderForShip.id,
      warehouseId: wh,
      carrier,
      trackingNumber: trackingNumber || `TRK-${Math.floor(10000000 + Math.random() * 90000000)}`,
      shippingAddress: selectedOrderForShip.shippingAddress,
      items: selectedOrderForShip.lines.map((l) => ({
        orderLineId: l.id,
        productId: l.productId,
        quantity: l.remainingQuantity > 0 ? l.remainingQuantity : l.quantity,
      })),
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

        <div className="flex bg-slate-200 p-1 rounded-lg text-xs font-semibold">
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

                      <td className="py-3 px-4 text-slate-600">
                        {ord.lines?.map((l) => `${l.product?.name || l.sku} (${l.quantity} ${l.uom})`).join(', ')}
                      </td>

                      <td className="py-3 px-4">
                        <span className="inline-flex items-center text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded border border-emerald-200">
                          <CheckCircle2 className="w-3.5 h-3.5 mr-1" />
                          Clearance Verified
                        </span>
                      </td>

                      <td className="py-3 px-4 text-right">
                        <button
                          onClick={() => {
                            setSelectedOrderForShip(ord);
                            if (warehouses && warehouses.length > 0) setWarehouseId(warehouses[0].id);
                          }}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs shadow-sm flex items-center ml-auto"
                        >
                          <Truck className="w-3.5 h-3.5 mr-1" />
                          <span>Pack & Create Shipment</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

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

                  <td className="py-3 px-4 text-right space-x-2">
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
          <div>
            <label className="block text-xs font-semibold text-slate-700">Dispatching Warehouse *</label>
            <select
              required
              value={warehouseId}
              onChange={(e) => setWarehouseId(e.target.value)}
              className="mt-1 w-full text-xs p-2.5 rounded-lg border border-slate-300"
            >
              {warehouses?.map((wh) => (
                <option key={wh.id} value={wh.id}>
                  {wh.name} ({wh.code}) - {wh.location}
                </option>
              ))}
            </select>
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
