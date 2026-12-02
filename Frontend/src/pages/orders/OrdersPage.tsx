import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../../services/api';
import { SalesOrder, Quotation } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { StatusBadge, LoadingSpinner, EmptyState, Modal } from '../../components/common';
import { ShoppingCart, Plus, Send, Eye, FileText, CheckCircle2, Clock, AlertTriangle, RefreshCw, History } from 'lucide-react';

export const OrdersPage: React.FC = () => {
  const { user, hasPermission } = useAuth();
  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();
  const targetOrderId = searchParams.get('orderId');
  const [selectedOrder, setSelectedOrder] = useState<SalesOrder | null>(null);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [selectedQuotationId, setSelectedQuotationId] = useState('');
  const [orderBillingAddress, setOrderBillingAddress] = useState('');
  const [orderShippingAddress, setOrderShippingAddress] = useState('');
  const [customerPoRef, setCustomerPoRef] = useState('PO-CLIENT-2026-');
  const [orderNotice, setOrderNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Resolve Hold / Resubmit state (Sales Employee)
  const [isResubmitOpen, setIsResubmitOpen] = useState(false);
  const [resubmitRemarks, setResubmitRemarks] = useState('');
  const [resubmitNotes, setResubmitNotes] = useState('');
  const [resubmitPoRef, setResubmitPoRef] = useState('');
  const [resubmitExpectedDate, setResubmitExpectedDate] = useState('');

  // Change Status / Reopen Review state (Sales Ops)
  const [isReopenOpen, setIsReopenOpen] = useState(false);
  const [reopenTargetStatus, setReopenTargetStatus] = useState<'SUBMITTED' | 'SALES_APPROVED' | 'REJECTED'>('SUBMITTED');
  const [reopenReason, setReopenReason] = useState('');

  // Fetch orders
  const { data: orders, isLoading } = useQuery({
    queryKey: ['orders'],
    queryFn: async () => {
      const res: any = await api.get('/orders');
      return res.data as SalesOrder[];
    },
  });

  // Auto-open order when navigated from a notification (?orderId=...)
  useEffect(() => {
    if (!targetOrderId || !orders) return;
    const match = orders.find((o) => o.id === targetOrderId);
    if (match) {
      setSelectedOrder(match);
    }
  }, [targetOrderId, orders]);

  // Fetch accepted quotations to create orders from
  const { data: acceptedQuotations } = useQuery({
    queryKey: ['accepted-quotations'],
    queryFn: async () => {
      const res: any = await api.get('/quotations?status=ACCEPTED');
      return res.data as Quotation[];
    },
  });

  // Submit order mutation
  const submitMutation = useMutation({
    mutationFn: async (id: string) => {
      const res: any = await api.post(`/orders/${id}/submit`, {});
      return res;
    },
    onSuccess: (res: any) => {
      queryClient.invalidateQueries({ queryKey: ['orders'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-stats'] });
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      if (selectedOrder) {
        setSelectedOrder(null);
      }
      setOrderNotice({
        type: 'success',
        text: res?.message || 'Sales Order submitted successfully. Sales Operations approval is pending.',
      });
      setTimeout(() => setOrderNotice(null), 5000);
    },
    onError: (err: any) => {
      setOrderNotice({
        type: 'error',
        text: err?.response?.data?.message || err?.message || 'Failed to submit Sales Order',
      });
      setTimeout(() => setOrderNotice(null), 5000);
    },
  });

  // Create order from quotation mutation
  const createFromQuotationMutation = useMutation({
    mutationFn: async (quoteId: string) => {
      const quote = acceptedQuotations?.find((q) => q.id === quoteId);
      if (!quote) throw new Error('Quotation not found');

      const payload = {
        customerId: quote.customerId,
        quotationId: quote.id,
        opportunityId: quote.opportunityId || undefined,
        billingAddress: orderBillingAddress.trim() || quote.customer?.billingAddress || undefined,
        shippingAddress:
          orderShippingAddress.trim() ||
          quote.customer?.shippingAddress ||
          quote.customer?.billingAddress ||
          undefined,
        customerPoRef,
        paymentTerms: quote.paymentTerms,
        lines: quote.items.map((it) => ({
          productId: it.productId,
          quantity: Number(it.quantity),
          unitPrice: Number(it.unitPrice),
          discountPercent: Number(it.discountPercent),
          taxRate: Number(it.taxRate),
        })),
      };

      const res: any = await api.post('/orders', payload);
      return res;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['orders'] });
      setIsCreateOpen(false);
    },
  });

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedQuotationId) return;
    createFromQuotationMutation.mutate(selectedQuotationId);
  };

  // Resolve Hold / Resubmit mutation (Sales Employee)
  const resubmitMutation = useMutation({
    mutationFn: async (payload: {
      id: string;
      remarks: string;
      notes?: string;
      customerPoRef?: string;
      expectedDeliveryDate?: string;
    }) => {
      const { id, ...body } = payload;
      const res: any = await api.post(`/orders/${id}/resubmit`, body);
      return res;
    },
    onSuccess: (res: any) => {
      queryClient.invalidateQueries({ queryKey: ['orders'] });
      queryClient.invalidateQueries({ queryKey: ['approval-queue'] });
      queryClient.invalidateQueries({ queryKey: ['returned-orders-ops'] });
      queryClient.invalidateQueries({ queryKey: ['on-hold-orders-ops'] });
      queryClient.invalidateQueries({ queryKey: ['approval-stats'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-stats'] });
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      setIsResubmitOpen(false);
      setSelectedOrder(null);
      setResubmitRemarks('');
      setOrderNotice({
        type: 'success',
        text: res?.message || 'Hold resolved and Sales Order resubmitted for review.',
      });
      setTimeout(() => setOrderNotice(null), 5000);
    },
    onError: (err: any) => {
      setOrderNotice({
        type: 'error',
        text: err?.response?.data?.message || err?.message || 'Failed to resubmit order',
      });
      setTimeout(() => setOrderNotice(null), 5000);
    },
  });

  // Change Status / Reopen Review mutation (Sales Operations)
  const reopenMutation = useMutation({
    mutationFn: async (payload: {
      orderId: string;
      targetStatus: 'SUBMITTED' | 'SALES_APPROVED' | 'REJECTED';
      reason: string;
    }) => {
      const { orderId, ...body } = payload;
      const res: any = await api.post(`/approvals/${orderId}/reopen`, body);
      return res;
    },
    onSuccess: (res: any) => {
      queryClient.invalidateQueries({ queryKey: ['orders'] });
      queryClient.invalidateQueries({ queryKey: ['approval-queue'] });
      queryClient.invalidateQueries({ queryKey: ['returned-orders-ops'] });
      queryClient.invalidateQueries({ queryKey: ['on-hold-orders-ops'] });
      queryClient.invalidateQueries({ queryKey: ['approval-stats'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-stats'] });
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      setIsReopenOpen(false);
      setSelectedOrder(null);
      setReopenReason('');
      setOrderNotice({
        type: 'success',
        text: res?.message || 'Order status updated successfully.',
      });
      setTimeout(() => setOrderNotice(null), 5000);
    },
    onError: (err: any) => {
      setOrderNotice({
        type: 'error',
        text: err?.response?.data?.message || err?.message || 'Failed to change order status',
      });
      setTimeout(() => setOrderNotice(null), 5000);
    },
  });

  const openResubmitModal = (order: SalesOrder) => {
    setResubmitRemarks('');
    setResubmitNotes((order as any).notes || '');
    setResubmitPoRef(order.customerPoRef || '');
    setResubmitExpectedDate(
      (order as any).expectedDeliveryDate
        ? new Date((order as any).expectedDeliveryDate).toISOString().split('T')[0]
        : ''
    );
    setIsResubmitOpen(true);
  };

  const openReopenModal = (order: SalesOrder) => {
    setReopenTargetStatus('SUBMITTED');
    setReopenReason('');
    setIsReopenOpen(true);
  };

  const getLatestHoldInfo = (order: SalesOrder | null) => {
    if (!order) return null;
    const approvals: any[] = (order as any).approvals || [];
    const holdApproval =
      approvals.find((a) => a.decision === 'HOLD' || a.decision === 'RETURN_FOR_CORRECTION') ||
      approvals[0];
    if (holdApproval) {
      return {
        remarks: holdApproval.reason || holdApproval.remarks,
        reviewer: holdApproval.approver?.name || 'Sales Operations',
        timestamp: holdApproval.createdAt,
        decision: holdApproval.decision,
      };
    }
    const history: any[] = (order as any).statusHistory || [];
    const holdHist = history.find((h) => h.newStatus === 'ON_HOLD' || h.newStatus === 'RETURNED');
    if (holdHist) {
      return {
        remarks: holdHist.reason,
        reviewer: 'Sales Operations',
        timestamp: holdHist.createdAt || holdHist.changedAt,
        decision: holdHist.newStatus,
      };
    }
    return null;
  };

  const getLatestReturnInfo = (order: SalesOrder | null) => {
    if (!order) return null;
    const approvals: any[] = (order as any).approvals || [];
    const retApproval = approvals.find((a) => a.decision === 'RETURN_FOR_CORRECTION');
    if (retApproval) {
      let reqFields: string[] = [];
      if (retApproval.requiredFields) {
        try {
          reqFields = JSON.parse(retApproval.requiredFields);
        } catch {
          reqFields = [];
        }
      }
      return {
        returnReason: retApproval.returnReason || retApproval.reason,
        remarks: retApproval.reason,
        reviewer: retApproval.approver?.name || 'Sales Operations',
        timestamp: retApproval.createdAt,
        requiredFields: reqFields,
        reviewCycle: retApproval.reviewCycle || 1,
      };
    }
    const history: any[] = (order as any).statusHistory || [];
    const retHist = history.find((h) => h.newStatus === 'RETURNED');
    if (retHist) {
      return {
        returnReason: retHist.reason,
        remarks: retHist.reason,
        reviewer: 'Sales Operations',
        timestamp: retHist.createdAt || retHist.changedAt,
        requiredFields: [] as string[],
        reviewCycle: 1,
      };
    }
    return null;
  };

  const latestHoldInfo = getLatestHoldInfo(selectedOrder);
  const latestReturnInfo = getLatestReturnInfo(selectedOrder);

  const canEmployeeCorrectReturn =
    !!selectedOrder &&
    selectedOrder.status === 'RETURNED' &&
    user?.role === 'SALES_EMPLOYEE' &&
    (!selectedOrder.createdById || selectedOrder.createdById === user?.id) &&
    hasPermission(['orders:submit', 'orders:create']);

  const canEmployeeResolveHold =
    !!selectedOrder &&
    selectedOrder.status === 'ON_HOLD' &&
    user?.role === 'SALES_EMPLOYEE' &&
    (!selectedOrder.createdById || selectedOrder.createdById === user?.id) &&
    hasPermission(['orders:submit', 'orders:create']);

  const canOpsReopenHold =
    !!selectedOrder &&
    selectedOrder.status === 'ON_HOLD' &&
    (user?.role === 'SALES_OPERATIONS' || user?.role === 'SUPER_ADMIN') &&
    hasPermission(['orders:validate', 'approvals:decide']);

  if (isLoading) return <LoadingSpinner text="Loading sales orders..." />;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Sales Order Management</h1>
          <p className="text-xs text-slate-500 mt-1">
            Track transactions from submission, operational verification, invoice issuance, fulfillment, to closure.
          </p>
        </div>

        {user?.role === 'SALES_EMPLOYEE' && (
          <button
            onClick={() => setIsCreateOpen(true)}
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold transition-colors flex items-center shadow-sm"
          >
            <Plus className="w-4 h-4 mr-1.5" />
            <span>Create Order from Accepted Quotation</span>
          </button>
        )}
      </div>

      {/* Submission Toast / Banner */}
      {orderNotice && (
        <div
          className={`p-3 rounded-xl border text-xs font-semibold flex items-center justify-between ${
            orderNotice.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <span>{orderNotice.text}</span>
          <button onClick={() => setOrderNotice(null)} className="ml-3 text-slate-500 hover:text-slate-800">
            ×
          </button>
        </div>
      )}

      {/* Orders Table */}
      {orders?.length === 0 ? (
        <EmptyState
          title="No Sales Orders"
          description="Create a sales order from an accepted commercial quotation to trigger the approval and delivery workflow."
          action={
            user?.role === 'SALES_EMPLOYEE'
              ? { label: 'Create Order', onClick: () => setIsCreateOpen(true) }
              : undefined
          }
        />
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase font-semibold">
              <tr>
                <th className="py-3 px-4">Order Number</th>
                <th className="py-3 px-4">Customer</th>
                <th className="py-3 px-4">Lines & Quantity</th>
                <th className="py-3 px-4">Order Value</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {orders?.map((ord) => (
                <tr key={ord.id} className="hover:bg-slate-50/50 transition-colors">
                  <td className="py-3 px-4 font-bold text-slate-900 font-mono">
                    <p>{ord.orderNumber}</p>
                    <span className="text-[10px] text-slate-400 font-normal">
                      PO: {ord.customerPoRef || 'Direct'} • {ord.paymentTerms}
                    </span>
                  </td>

                  <td className="py-3 px-4 font-semibold text-slate-800">
                    <p>{ord.customer?.companyName}</p>
                    <p className="text-[10px] text-slate-400 font-normal">Rep: {ord.createdBy?.name || 'Staff'}</p>
                  </td>

                  <td className="py-3 px-4 text-slate-600">
                    {ord.lines?.map((l) => `${l.product?.name || l.sku} (${l.quantity} ${l.uom})`).join(', ')}
                  </td>

                  <td className="py-3 px-4 font-bold text-slate-900">
                    SGD {Number(ord.totalAmount).toLocaleString()}
                  </td>

                  <td className="py-3 px-4">
                    <StatusBadge status={ord.status} />
                  </td>

                  <td className="py-3 px-4 text-right space-x-2">
                    <button
                      onClick={() => setSelectedOrder(ord)}
                      className="px-2.5 py-1 rounded border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-100 transition-colors inline-flex items-center"
                    >
                      <Eye className="w-3.5 h-3.5 mr-1" />
                      <span>Details</span>
                    </button>

                    {ord.status === 'DRAFT' && user?.role === 'SALES_EMPLOYEE' && (
                      <button
                        onClick={() => submitMutation.mutate(ord.id)}
                        disabled={submitMutation.isPending}
                        className="px-2.5 py-1 rounded bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors inline-flex items-center"
                      >
                        <Send className="w-3.5 h-3.5 mr-1" />
                        <span>Submit</span>
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Create Order from Quotation Modal */}
      <Modal
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        title="Create Order from Accepted Quotation"
      >
        <form onSubmit={handleCreateSubmit} className="space-y-4">
          <p className="text-xs text-slate-600 leading-relaxed">
            Select an accepted commercial quotation to automatically load verified product lines, agreed prices, discounts,
            and customer addresses.
          </p>

          <div>
            <label className="block text-xs font-semibold text-slate-700">Accepted Quotation *</label>
            <select
              required
              value={selectedQuotationId}
              onChange={(e) => {
                const qId = e.target.value;
                setSelectedQuotationId(qId);
                const q = acceptedQuotations?.find((item) => item.id === qId);
                setOrderBillingAddress(q?.customer?.billingAddress || '');
                setOrderShippingAddress(q?.customer?.shippingAddress || q?.customer?.billingAddress || '');
              }}
              className="mt-1 w-full text-xs p-2.5 rounded-lg border border-slate-300 focus:outline-none focus:border-emerald-500"
            >
              <option value="">-- Choose Accepted Quotation --</option>
              {acceptedQuotations?.map((q) => (
                <option key={q.id} value={q.id}>
                  {q.quotationNumber} - {q.customer?.companyName} (SGD {Number(q.totalAmount).toLocaleString()})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">Customer Purchase Order Reference</label>
            <input
              type="text"
              value={customerPoRef}
              onChange={(e) => setCustomerPoRef(e.target.value)}
              className="mt-1 w-full text-xs p-2.5 rounded-lg border border-slate-300 focus:outline-none focus:border-emerald-500"
              placeholder="e.g. PO-CUST-2026-902"
            />
          </div>

          {selectedQuotationId && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700">Billing Address</label>
                <input
                  type="text"
                  value={orderBillingAddress}
                  onChange={(e) => setOrderBillingAddress(e.target.value)}
                  className="mt-1 w-full text-xs p-2.5 rounded-lg border border-slate-300 focus:outline-none focus:border-emerald-500"
                  placeholder="Customer billing address"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Shipping Address</label>
                <input
                  type="text"
                  value={orderShippingAddress}
                  onChange={(e) => setOrderShippingAddress(e.target.value)}
                  className="mt-1 w-full text-xs p-2.5 rounded-lg border border-slate-300 focus:outline-none focus:border-emerald-500"
                  placeholder="Customer shipping address"
                />
              </div>
            </div>
          )}

          <div className="pt-3 border-t border-slate-100 flex justify-end space-x-2">
            <button
              type="button"
              onClick={() => setIsCreateOpen(false)}
              className="px-4 py-2 border border-slate-200 text-xs font-semibold rounded-lg text-slate-600 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={createFromQuotationMutation.isPending || !selectedQuotationId}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg transition-colors disabled:opacity-50"
            >
              {createFromQuotationMutation.isPending ? 'Generating...' : 'Create Sales Order'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Order Details Modal */}
      <Modal
        isOpen={!!selectedOrder}
        onClose={() => setSelectedOrder(null)}
        title={`Order Details: ${selectedOrder?.orderNumber}`}
      >
        {selectedOrder && (
          <div className="space-y-4 text-xs">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <p className="font-bold text-slate-800 text-sm">{selectedOrder.customer?.companyName}</p>
                <p className="text-slate-400 font-mono">PO Ref: {selectedOrder.customerPoRef || 'Direct'}</p>
              </div>
              <StatusBadge status={selectedOrder.status} />
            </div>

            <div>
              <p className="font-bold text-slate-700 uppercase tracking-wider text-[10px] mb-1.5">Product Lines</p>
              <div className="space-y-1.5 bg-slate-50 p-2.5 rounded-lg border border-slate-100">
                {selectedOrder.lines?.map((line) => (
                  <div key={line.id} className="flex justify-between items-center text-slate-700">
                    <span>
                      {line.product?.name || line.sku} × {line.quantity} {line.uom}
                    </span>
                    <span className="font-bold">SGD {Number(line.lineTotal).toLocaleString()}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-2">
              <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
                <span className="text-[10px] text-slate-400 uppercase font-semibold">Payment Terms</span>
                <p className="font-bold text-slate-800 mt-0.5">{selectedOrder.paymentTerms}</p>
              </div>

              <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
                <span className="text-[10px] text-slate-400 uppercase font-semibold">Total Amount</span>
                <p className="font-bold text-emerald-700 text-sm mt-0.5">
                  SGD {Number(selectedOrder.totalAmount).toLocaleString()}
                </p>
              </div>
            </div>

            {selectedOrder.status === 'RETURNED' && (
              <div className="bg-orange-50 border border-orange-200 rounded-xl p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-orange-800 font-semibold text-xs">
                    <AlertTriangle className="w-4 h-4 text-orange-600" />
                    <span>Order Returned for Correction</span>
                  </div>
                  <StatusBadge status={selectedOrder.status} />
                </div>
                {latestReturnInfo ? (
                  <div className="text-xs text-orange-950 space-y-1.5">
                    <p>
                      <span className="font-semibold">Correction Required / Return Reason:</span>{' '}
                      {latestReturnInfo.returnReason}
                    </p>
                    {latestReturnInfo.remarks && latestReturnInfo.remarks !== latestReturnInfo.returnReason && (
                      <p>
                        <span className="font-semibold">Previous Review Remarks:</span>{' '}
                        {latestReturnInfo.remarks}
                      </p>
                    )}
                    <p className="text-[11px] text-orange-700">
                      Previous Reviewer: <strong>{latestReturnInfo.reviewer}</strong>
                      {latestReturnInfo.timestamp
                        ? ` • Return Date: ${new Date(latestReturnInfo.timestamp).toLocaleString()}`
                        : ''}
                    </p>
                    {latestReturnInfo.requiredFields.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        <span className="text-[11px] font-semibold text-orange-800">Fields to Update:</span>
                        {latestReturnInfo.requiredFields.map((fk) => (
                          <span
                            key={fk}
                            className="px-2 py-0.5 rounded bg-orange-100 border border-orange-300 text-[10px] font-semibold text-orange-900"
                          >
                            {fk === 'customerPoRef'
                              ? 'Customer PO Reference'
                              : fk === 'expectedDeliveryDate'
                              ? 'Expected Delivery Date'
                              : 'Order Notes'}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  <p className="text-xs text-orange-800">
                    This order was returned by Sales Operations for correction before resubmission.
                  </p>
                )}
              </div>
            )}

            {selectedOrder.status === 'ON_HOLD' && (
              <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-amber-800 font-semibold text-xs">
                    <AlertTriangle className="w-4 h-4 text-amber-600" />
                    <span>Order Currently On Hold</span>
                  </div>
                  <StatusBadge status={selectedOrder.status} />
                </div>
                {latestHoldInfo ? (
                  <div className="text-xs text-amber-900 space-y-1">
                    <p>
                      <span className="font-semibold">Previous Review Remarks:</span>{' '}
                      {latestHoldInfo.remarks}
                    </p>
                    <p className="text-[11px] text-amber-700">
                      Reviewed by {latestHoldInfo.reviewer}
                      {latestHoldInfo.timestamp
                        ? ` on ${new Date(latestHoldInfo.timestamp).toLocaleString()}`
                        : ''}
                    </p>
                  </div>
                ) : (
                  <p className="text-xs text-amber-800">
                    This order is currently on hold pending resolution or review reopening.
                  </p>
                )}
              </div>
            )}

            {/* Review History Timeline */}
            {(((selectedOrder as any).approvals?.length || 0) > 0 ||
              ((selectedOrder as any).statusHistory?.length || 0) > 0) && (
              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-3.5 py-2 bg-slate-50 border-b border-slate-200 flex items-center gap-2">
                  <History className="w-3.5 h-3.5 text-slate-600" />
                  <span className="text-xs font-bold text-slate-800">Review History</span>
                </div>
                <div className="p-3 space-y-2.5 max-h-48 overflow-y-auto text-xs">
                  {((selectedOrder as any).approvals || []).map((ap: any, idx: number) => (
                    <div key={ap.id || idx} className="p-2.5 rounded-lg bg-slate-50 border border-slate-200/80 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-slate-900">
                          Cycle #{ap.reviewCycle || ((selectedOrder as any).approvals.length - idx)} • {ap.decision.replace(/_/g, ' ')}
                        </span>
                        <span className="text-[10px] text-slate-500">
                          {ap.createdAt ? new Date(ap.createdAt).toLocaleString() : ''}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-700">
                        <span className="font-semibold">Reviewer:</span> {ap.approver?.name || 'Sales Operations'}
                      </p>
                      <p className="text-[11px] text-slate-700">
                        <span className="font-semibold">
                          {ap.decision === 'RETURN_FOR_CORRECTION' ? 'Return Reason:' : 'Remarks:'}
                        </span>{' '}
                        {ap.returnReason || ap.reason}
                      </p>
                      {ap.employeeResponse && (
                        <p className="text-[11px] text-emerald-800 bg-emerald-50 border border-emerald-200 rounded px-2 py-1 mt-1">
                          <span className="font-semibold">Employee Response:</span> {ap.employeeResponse}
                          {ap.resubmittedAt ? ` (${new Date(ap.resubmittedAt).toLocaleString()})` : ''}
                        </p>
                      )}
                    </div>
                  ))}
                  {((selectedOrder as any).approvals || []).length === 0 &&
                    ((selectedOrder as any).statusHistory || []).map((h: any, idx: number) => (
                      <div key={h.id || idx} className="flex items-center justify-between text-[11px] py-1 border-b border-slate-100 last:border-b-0">
                        <span className="font-medium text-slate-700">
                          {h.previousStatus} → {h.newStatus}
                          {h.reason ? ` (${h.reason})` : ''}
                        </span>
                        <span className="text-slate-400 shrink-0 ml-2">
                          {h.createdAt ? new Date(h.createdAt).toLocaleString() : ''}
                        </span>
                      </div>
                    ))}
                </div>
              </div>
            )}

            {selectedOrder.status === 'DRAFT' && user?.role === 'SALES_EMPLOYEE' && (
              <div className="pt-3 border-t border-slate-100 flex justify-end">
                <button
                  onClick={() => submitMutation.mutate(selectedOrder.id)}
                  disabled={submitMutation.isPending}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-lg text-xs"
                >
                  Submit to Sales Operations
                </button>
              </div>
            )}

            {(canEmployeeCorrectReturn || canEmployeeResolveHold || canOpsReopenHold) && (
              <div className="pt-3 border-t border-slate-100 flex flex-wrap justify-end gap-2">
                {canEmployeeCorrectReturn && (
                  <button
                    onClick={() => openResubmitModal(selectedOrder)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-orange-600 hover:bg-orange-700 text-white font-semibold rounded-lg text-xs"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Correct &amp; Resubmit for Review
                  </button>
                )}
                {canEmployeeResolveHold && (
                  <button
                    onClick={() => openResubmitModal(selectedOrder)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white font-semibold rounded-lg text-xs"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Resolve Hold / Resubmit for Review
                  </button>
                )}
                {canOpsReopenHold && (
                  <button
                    onClick={() => openReopenModal(selectedOrder)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-lg text-xs"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Change Status / Reopen Review
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Correct & Resubmit / Resolve Hold Modal (Sales Employee) */}
      <Modal
        isOpen={isResubmitOpen}
        onClose={() => setIsResubmitOpen(false)}
        title={
          selectedOrder?.status === 'RETURNED'
            ? `Correct & Resubmit Order: ${selectedOrder?.orderNumber || ''}`
            : `Resolve Hold & Resubmit: ${selectedOrder?.orderNumber || ''}`
        }
      >
        {(() => {
          const isReturnedModal = selectedOrder?.status === 'RETURNED';
          const reqFields = isReturnedModal ? latestReturnInfo?.requiredFields || [] : [];
          const needPo = reqFields.includes('customerPoRef');
          const needDate = reqFields.includes('expectedDeliveryDate');
          const needNotes = reqFields.includes('notes');
          const missingRequired =
            (needPo && !resubmitPoRef.trim()) ||
            (needDate && !resubmitExpectedDate) ||
            (needNotes && !resubmitNotes.trim());

          return (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!selectedOrder || !resubmitRemarks.trim() || missingRequired) return;
                resubmitMutation.mutate({
                  id: selectedOrder.id,
                  remarks: resubmitRemarks.trim(),
                  notes: resubmitNotes,
                  customerPoRef: resubmitPoRef,
                  expectedDeliveryDate: resubmitExpectedDate || undefined,
                });
              }}
              className="space-y-4"
            >
              <div
                className={`rounded-xl p-3 text-xs space-y-1 border ${
                  isReturnedModal
                    ? 'bg-orange-50 border-orange-200 text-orange-950'
                    : 'bg-amber-50 border-amber-200 text-amber-900'
                }`}
              >
                <div className="font-semibold flex items-center gap-1.5">
                  <AlertTriangle className={`w-3.5 h-3.5 ${isReturnedModal ? 'text-orange-600' : 'text-amber-600'}`} />
                  <span>{isReturnedModal ? 'Previous Review Feedback (Return Reason)' : 'Hold Reason & Previous Remarks'}</span>
                </div>
                <p>
                  {isReturnedModal
                    ? latestReturnInfo?.returnReason || 'No return reason recorded.'
                    : latestHoldInfo?.remarks || 'No remarks recorded.'}
                </p>
                {(isReturnedModal ? latestReturnInfo?.reviewer : latestHoldInfo?.reviewer) && (
                  <p className={`text-[11px] ${isReturnedModal ? 'text-orange-700' : 'text-amber-700'}`}>
                    By {isReturnedModal ? latestReturnInfo?.reviewer : latestHoldInfo?.reviewer}
                    {(isReturnedModal ? latestReturnInfo?.timestamp : latestHoldInfo?.timestamp)
                      ? ` (${new Date(
                          (isReturnedModal ? latestReturnInfo?.timestamp : latestHoldInfo?.timestamp)!
                        ).toLocaleString()})`
                      : ''}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Customer PO Reference {needPo ? <span className="text-orange-600">* (Required)</span> : ''}
                  </label>
                  <input
                    type="text"
                    value={resubmitPoRef}
                    onChange={(e) => setResubmitPoRef(e.target.value)}
                    required
                    className={`w-full px-3 py-2 border rounded-lg text-xs ${
                      needPo ? 'border-orange-400 ring-2 ring-orange-200 bg-orange-50/30' : 'border-slate-200'
                    }`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Expected Delivery Date {needDate ? <span className="text-orange-600">* (Required)</span> : ''}
                  </label>
                  <input
                    type="date"
                    value={resubmitExpectedDate}
                    onChange={(e) => setResubmitExpectedDate(e.target.value)}
                    required={needDate}
                    className={`w-full px-3 py-2 border rounded-lg text-xs ${
                      needDate ? 'border-orange-400 ring-2 ring-orange-200 bg-orange-50/30' : 'border-slate-200'
                    }`}
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Order Notes {needNotes ? <span className="text-orange-600">* (Required)</span> : '(Permitted Update)'}
                </label>
                <textarea
                  rows={2}
                  value={resubmitNotes}
                  onChange={(e) => setResubmitNotes(e.target.value)}
                  required={needNotes}
                  placeholder="Optional updated order notes..."
                  className={`w-full px-3 py-2 border rounded-lg text-xs ${
                    needNotes ? 'border-orange-400 ring-2 ring-orange-200 bg-orange-50/30' : 'border-slate-200'
                  }`}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Correction / Response Remarks *
                </label>
                <textarea
                  rows={3}
                  required
                  value={resubmitRemarks}
                  onChange={(e) => setResubmitRemarks(e.target.value)}
                  placeholder={
                    isReturnedModal
                      ? 'Explain what corrections you have made...'
                      : 'Explain what was corrected or provide requested clarification for Sales Operations...'
                  }
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsResubmitOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={resubmitMutation.isPending || !resubmitRemarks.trim() || missingRequired}
                  className={`px-4 py-2 disabled:opacity-50 text-white text-xs font-semibold rounded-lg ${
                    isReturnedModal ? 'bg-orange-600 hover:bg-orange-700' : 'bg-amber-600 hover:bg-amber-700'
                  }`}
                >
                  {resubmitMutation.isPending
                    ? 'Submitting...'
                    : isReturnedModal
                    ? 'Correct & Resubmit for Review'
                    : 'Submit for Re-review'}
                </button>
              </div>
            </form>
          );
        })()}
      </Modal>

      {/* Change Status / Reopen Review Modal (Sales Operations) */}
      <Modal
        isOpen={isReopenOpen}
        onClose={() => setIsReopenOpen(false)}
        title={`Change Status / Reopen Review: ${selectedOrder?.orderNumber || ''}`}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!selectedOrder || !reopenReason.trim()) return;
            reopenMutation.mutate({
              orderId: selectedOrder.id,
              targetStatus: reopenTargetStatus,
              reason: reopenReason.trim(),
            });
          }}
          className="space-y-4"
        >
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs text-slate-700 space-y-1">
            <div>
              <span className="font-semibold">Current Status:</span> ON HOLD
            </div>
            {latestHoldInfo?.remarks && (
              <div>
                <span className="font-semibold">Previous Hold Remarks:</span> {latestHoldInfo.remarks}
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              New Status Transition *
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {[
                { val: 'SUBMITTED', label: 'Reopen Review (SUBMITTED)' },
                { val: 'SALES_APPROVED', label: 'Approve (SALES_APPROVED)' },
                { val: 'REJECTED', label: 'Reject (REJECTED)' },
              ].map((opt) => (
                <button
                  key={opt.val}
                  type="button"
                  onClick={() => setReopenTargetStatus(opt.val as any)}
                  className={`py-2 px-3 rounded-lg text-xs font-semibold border transition-all ${
                    reopenTargetStatus === opt.val
                      ? 'border-emerald-600 bg-emerald-50 text-emerald-700'
                      : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Remarks / Reason *
            </label>
            <textarea
              rows={3}
              required
              value={reopenReason}
              onChange={(e) => setReopenReason(e.target.value)}
              placeholder="Provide reason for reopening review or changing order status..."
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setIsReopenOpen(false)}
              className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={reopenMutation.isPending || !reopenReason.trim()}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold rounded-lg"
            >
              {reopenMutation.isPending ? 'Updating...' : 'Confirm Status Change'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
