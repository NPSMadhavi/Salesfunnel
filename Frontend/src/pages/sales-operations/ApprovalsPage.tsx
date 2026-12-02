import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../../services/api';
import { SalesOrder } from '../../types';
import { StatusBadge, LoadingSpinner, EmptyState } from '../../components/common';
import { CheckCircle2, ShieldAlert, AlertCircle, Info, Clock, FileText, X, Package, BadgeDollarSign, ShieldCheck, Gavel } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

export const ApprovalsPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();
  const targetOrderId = searchParams.get('orderId');
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<'PENDING' | 'RETURNED' | 'ON_HOLD' | 'REJECTED' | 'APPROVED'>('PENDING');
  const [selectedOrder, setSelectedOrder] = useState<SalesOrder | null>(null);
  const [decision, setDecision] = useState<'APPROVE' | 'REJECT' | 'RETURN_FOR_CORRECTION' | 'HOLD'>('APPROVE');
  const [reason, setReason] = useState('Prices and compliance verified against company policy.');
  const [requiredCorrectionFields, setRequiredCorrectionFields] = useState<string[]>([]);
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Reopen / Change Status state for ON_HOLD orders
  const [reopenOrder, setReopenOrder] = useState<SalesOrder | null>(null);
  const [reopenTargetStatus, setReopenTargetStatus] = useState<'SUBMITTED' | 'SALES_APPROVED' | 'REJECTED'>('SUBMITTED');
  const [reopenReason, setReopenReason] = useState('');
  const [reopenError, setReopenError] = useState<string | null>(null);

  // Fetch pending approval queue
  const { data: queue, isLoading: isLoadingPending } = useQuery({
    queryKey: ['approval-queue'],
    queryFn: async () => {
      const res: any = await api.get('/approvals/queue?status=SUBMITTED');
      return res.data as SalesOrder[];
    },
  });

  // Fetch ON_HOLD orders
  const { data: onHoldOrders, isLoading: isLoadingOnHold } = useQuery({
    queryKey: ['on-hold-orders-ops'],
    queryFn: async () => {
      const res: any = await api.get('/approvals/queue?status=ON_HOLD');
      return res.data as SalesOrder[];
    },
  });

  // Fetch RETURNED orders
  const { data: returnedOrders, isLoading: isLoadingReturned } = useQuery({
    queryKey: ['returned-orders-ops'],
    queryFn: async () => {
      const res: any = await api.get('/approvals/queue?status=RETURNED');
      return res.data as SalesOrder[];
    },
  });

  // Fetch approved orders
  const { data: approvedOrders, isLoading: isLoadingApproved } = useQuery({
    queryKey: ['approved-orders-ops'],
    queryFn: async () => {
      const res: any = await api.get('/approvals/queue?status=SALES_APPROVED');
      return res.data as SalesOrder[];
    },
  });

  // Fetch rejected orders
  const { data: rejectedOrders, isLoading: isLoadingRejected } = useQuery({
    queryKey: ['rejected-orders-ops'],
    queryFn: async () => {
      const res: any = await api.get('/approvals/queue?status=REJECTED');
      return res.data as SalesOrder[];
    },
  });

  // Auto-open order when navigated from a notification (?orderId=...)
  useEffect(() => {
    if (!targetOrderId) return;
    const match = queue?.find((o) => o.id === targetOrderId) || approvedOrders?.find((o) => o.id === targetOrderId);
    if (match) {
      setSelectedOrder(match);
      setReviewError(null);
      return;
    }
    const holdMatch = onHoldOrders?.find((o) => o.id === targetOrderId);
    if (holdMatch) {
      setActiveTab('ON_HOLD');
      setReopenOrder(holdMatch);
      setReopenTargetStatus('SUBMITTED');
      setReopenReason('');
      setReopenError(null);
    }
  }, [targetOrderId, queue, onHoldOrders, approvedOrders]);

  // Fetch complete order details when reviewing an order
  const {
    data: orderDetail,
    isLoading: isLoadingDetail,
    error: detailError,
  } = useQuery({
    queryKey: ['order-review-detail', selectedOrder?.id],
    queryFn: async () => {
      const res: any = await api.get(`/orders/${selectedOrder!.id}`);
      return res.data as any;
    },
    enabled: !!selectedOrder?.id,
  });

  // Review decision mutation
  const reviewMutation = useMutation({
    mutationFn: async ({
      orderId,
      decision,
      reason,
      returnReason,
      requiredFields,
    }: {
      orderId: string;
      decision: string;
      reason: string;
      returnReason?: string;
      requiredFields?: string[];
    }) => {
      const res: any = await api.post(`/approvals/${orderId}/review`, {
        decision,
        reason,
        returnReason,
        requiredFields,
      });
      return res;
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['approval-queue'] });
      queryClient.invalidateQueries({ queryKey: ['returned-orders-ops'] });
      queryClient.invalidateQueries({ queryKey: ['on-hold-orders-ops'] });
      queryClient.invalidateQueries({ queryKey: ['rejected-orders-ops'] });
      queryClient.invalidateQueries({ queryKey: ['approved-orders-ops'] });
      queryClient.invalidateQueries({ queryKey: ['approved-orders'] });
      queryClient.invalidateQueries({ queryKey: ['orders'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-stats'] });
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      setSelectedOrder(null);
      setRequiredCorrectionFields([]);
      setReviewError(null);
      setToastMessage(
        variables.decision === 'APPROVE'
          ? 'Sales Order Approved – Finance Handoff Initiated. The next step is Finance & Invoicing.'
          : variables.decision === 'REJECT'
          ? 'Sales Order rejected successfully. The submitting employee has been notified.'
          : variables.decision === 'RETURN_FOR_CORRECTION'
          ? 'Sales Order returned for correction. The submitting employee has been notified.'
          : variables.decision === 'HOLD'
          ? 'Sales Order placed on hold successfully. The submitting employee has been notified.'
          : `Order review decision (${variables.decision}) recorded.`
      );
      setTimeout(() => setToastMessage(null), 5000);
    },
    onError: (err: any) => {
      setReviewError(err.message || 'Approval review error');
    },
  });

  // Reopen / Change Status mutation for ON_HOLD orders
  const reopenMutation = useMutation({
    mutationFn: async ({
      orderId,
      targetStatus,
      reason,
    }: {
      orderId: string;
      targetStatus: 'SUBMITTED' | 'SALES_APPROVED' | 'REJECTED';
      reason: string;
    }) => {
      const res: any = await api.post(`/approvals/${orderId}/reopen`, { targetStatus, reason });
      return res;
    },
    onSuccess: (res: any) => {
      queryClient.invalidateQueries({ queryKey: ['approval-queue'] });
      queryClient.invalidateQueries({ queryKey: ['on-hold-orders-ops'] });
      queryClient.invalidateQueries({ queryKey: ['rejected-orders-ops'] });
      queryClient.invalidateQueries({ queryKey: ['approved-orders-ops'] });
      queryClient.invalidateQueries({ queryKey: ['approved-orders'] });
      queryClient.invalidateQueries({ queryKey: ['orders'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-stats'] });
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      setReopenOrder(null);
      setReopenReason('');
      setReopenError(null);
      setToastMessage(res?.message || 'Order status updated successfully.');
      setTimeout(() => setToastMessage(null), 5000);
    },
    onError: (err: any) => {
      setReopenError(err?.response?.data?.message || err?.message || 'Failed to update order status');
    },
  });

  const handleDecisionSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrder) return;
    reviewMutation.mutate({
      orderId: selectedOrder.id,
      decision,
      reason,
      returnReason: decision === 'RETURN_FOR_CORRECTION' ? reason : undefined,
      requiredFields:
        decision === 'RETURN_FOR_CORRECTION' && requiredCorrectionFields.length > 0
          ? requiredCorrectionFields
          : undefined,
    });
  };

  const isLoading = isLoadingPending || isLoadingReturned || isLoadingOnHold || isLoadingRejected || isLoadingApproved;
  if (isLoading) return <LoadingSpinner text="Loading sales operations approval queue..." />;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Sales Operations Review Queue</h1>
          <p className="text-xs text-slate-500 mt-1">
            Verify product eligibility, price and discount limits, margin thresholds, and chemical transportation compliance.
          </p>
        </div>
      </div>

      {/* Toast Notification */}
      {toastMessage && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center justify-between text-xs text-emerald-800 shadow-sm animate-in fade-in duration-200">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span className="font-semibold">{toastMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setToastMessage(null)}
            className="text-emerald-700 hover:text-emerald-900 font-bold px-1.5"
          >
            ×
          </button>
        </div>
      )}

      {/* Info notice for Sales Employees */}
      {user?.role === 'SALES_EMPLOYEE' && queue && queue.length > 0 && (
        <div className="p-3 bg-blue-50 border border-blue-200 rounded-xl flex items-center justify-between text-xs text-blue-800">
          <div className="flex items-center gap-2">
            <Info className="w-4 h-4 text-blue-600 shrink-0" />
            <span>
              You are viewing the queue as <strong>Sales Employee</strong>. Under internal governance rules, employees cannot self-approve their own orders. To approve orders, sign in as a <strong>Sales Ops Manager</strong> or <strong>Super Administrator</strong>.
            </span>
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="flex border-b border-slate-200 space-x-4">
        <button
          type="button"
          onClick={() => setActiveTab('PENDING')}
          className={`pb-2.5 text-xs font-bold border-b-2 transition-colors flex items-center gap-1.5 ${
            activeTab === 'PENDING'
              ? 'border-emerald-600 text-emerald-700'
              : 'border-transparent text-slate-500 hover:text-slate-700'
          }`}
        >
          <span>Pending Review Queue</span>
          <span className="px-1.5 py-0.5 rounded-full bg-slate-100 text-[10px] text-slate-600">
            {queue?.length || 0}
          </span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('RETURNED')}
          className={`pb-2.5 text-xs font-bold border-b-2 transition-colors flex items-center gap-1.5 ${
            activeTab === 'RETURNED'
              ? 'border-orange-600 text-orange-700'
              : 'border-transparent text-slate-500 hover:text-slate-700'
          }`}
        >
          <span>Returned</span>
          <span className="px-1.5 py-0.5 rounded-full bg-orange-50 text-[10px] text-orange-700">
            {returnedOrders?.length || 0}
          </span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('ON_HOLD')}
          className={`pb-2.5 text-xs font-bold border-b-2 transition-colors flex items-center gap-1.5 ${
            activeTab === 'ON_HOLD'
              ? 'border-amber-600 text-amber-700'
              : 'border-transparent text-slate-500 hover:text-slate-700'
          }`}
        >
          <span>On Hold</span>
          <span className="px-1.5 py-0.5 rounded-full bg-amber-50 text-[10px] text-amber-700">
            {onHoldOrders?.length || 0}
          </span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('REJECTED')}
          className={`pb-2.5 text-xs font-bold border-b-2 transition-colors flex items-center gap-1.5 ${
            activeTab === 'REJECTED'
              ? 'border-rose-600 text-rose-700'
              : 'border-transparent text-slate-500 hover:text-slate-700'
          }`}
        >
          <span>Rejected</span>
          <span className="px-1.5 py-0.5 rounded-full bg-rose-50 text-[10px] text-rose-700">
            {rejectedOrders?.length || 0}
          </span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('APPROVED')}
          className={`pb-2.5 text-xs font-bold border-b-2 transition-colors flex items-center gap-1.5 ${
            activeTab === 'APPROVED'
              ? 'border-emerald-600 text-emerald-700'
              : 'border-transparent text-slate-500 hover:text-slate-700'
          }`}
        >
          <span>Approved Orders</span>
          <span className="px-1.5 py-0.5 rounded-full bg-emerald-50 text-[10px] text-emerald-700">
            {approvedOrders?.length || 0}
          </span>
        </button>
      </div>

      {/* Active Tab Content */}
      {activeTab === 'PENDING' ? (
        !queue || queue.length === 0 ? (
          <div className="bg-white rounded-xl border border-slate-200 p-8 text-center space-y-3">
            <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto" />
            <div>
              <h3 className="text-sm font-bold text-slate-900">Approval Queue Clean</h3>
              <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
                All submitted sales orders have been reviewed.{' '}
                {approvedOrders && approvedOrders.length > 0
                  ? `${approvedOrders.length} approved order(s) are ready in 9. Finance & Invoices for tax invoicing.`
                  : 'There are currently no orders pending review.'}
              </p>
            </div>
            {approvedOrders && approvedOrders.length > 0 && (
              <div className="pt-2 flex justify-center">
                <button
                  type="button"
                  onClick={() => setActiveTab('APPROVED')}
                  className="px-3.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  View Approved Orders ({approvedOrders.length})
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase font-semibold">
                <tr>
                  <th className="py-3 px-4">Order Number</th>
                  <th className="py-3 px-4">Customer</th>
                  <th className="py-3 px-4">Sales Representative</th>
                  <th className="py-3 px-4">Order Value</th>
                  <th className="py-3 px-4">Chemical Compliance</th>
                  <th className="py-3 px-4 text-right">Operational Review</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {queue?.map((ord) => {
                  const hasHazardous = ord.lines?.some((l) => l.product?.hazardousFlag);
                  const isCreator = ord.createdById === user?.id && user?.role !== 'SUPER_ADMIN';

                  return (
                    <tr key={ord.id} className="hover:bg-slate-50/50 transition-colors">
                      <td className="py-3 px-4 font-bold text-slate-900 font-mono">
                        <p>{ord.orderNumber}</p>
                        <span className="text-[10px] text-slate-400 font-normal">
                          Terms: {ord.paymentTerms}
                        </span>
                      </td>

                      <td className="py-3 px-4">
                        <p className="font-semibold text-slate-800">{ord.customer?.companyName}</p>
                        <p className="text-[10px] text-slate-400">GSTIN: {ord.customer?.gstin || 'N/A'}</p>
                      </td>

                      <td className="py-3 px-4">
                        <p className="font-medium text-slate-800">{ord.createdBy?.name}</p>
                        <p className="text-[10px] text-slate-400">Territory: {ord.createdBy?.territory || 'National'}</p>
                      </td>

                      <td className="py-3 px-4 font-bold text-slate-900">
                        SGD {Number(ord.totalAmount).toLocaleString()}
                      </td>

                      <td className="py-3 px-4">
                        {hasHazardous ? (
                          <span className="inline-flex items-center text-[11px] font-semibold text-amber-700 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                            <ShieldAlert className="w-3 h-3 mr-1" />
                            Hazchem Class 3
                          </span>
                        ) : (
                          <span className="text-[11px] text-slate-500 font-medium">Standard Industrial</span>
                        )}
                      </td>

                      <td className="py-3 px-4 text-right">
                        {isCreator ? (
                          <div className="inline-flex flex-col items-end gap-0.5">
                            <span className="px-2.5 py-1 text-[11px] font-semibold text-amber-800 bg-amber-50 rounded-lg border border-amber-200 inline-flex items-center gap-1">
                              <Clock className="w-3 h-3 text-amber-600" />
                              <span>Awaiting Ops Review</span>
                            </span>
                          </div>
                        ) : (
                          <button
                            onClick={() => {
                              setSelectedOrder(ord);
                              setDecision('APPROVE');
                              setReason('Prices and compliance verified against company policy.');
                              setReviewError(null);
                            }}
                            className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-sm transition-colors"
                          >
                            Review Order
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )
      ) : activeTab === 'RETURNED' ? (
        /* Returned for Correction Orders Tab */
        !returnedOrders || returnedOrders.length === 0 ? (
          <EmptyState
            title="No Returned Orders"
            description="Orders returned to Sales Employees for correction will appear here until resubmitted."
          />
        ) : (
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase font-semibold">
                <tr>
                  <th className="py-3 px-4">Order Number</th>
                  <th className="py-3 px-4">Customer</th>
                  <th className="py-3 px-4">Sales Representative</th>
                  <th className="py-3 px-4">Order Value</th>
                  <th className="py-3 px-4">Return Reason & Reviewer</th>
                  <th className="py-3 px-4 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {returnedOrders.map((ord) => {
                  const latestReturn = (ord as any).approvals?.[0];
                  return (
                    <tr key={ord.id} className="hover:bg-slate-50/50 transition-colors">
                      <td className="py-3 px-4 font-bold text-slate-900 font-mono">
                        <p>{ord.orderNumber}</p>
                        <span className="text-[10px] text-slate-400 font-normal">
                          Terms: {ord.paymentTerms}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-semibold text-slate-800">{ord.customer?.companyName}</p>
                        <p className="text-[10px] text-slate-400">GSTIN: {ord.customer?.gstin || 'N/A'}</p>
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-medium text-slate-800">{ord.createdBy?.name || 'Representative'}</p>
                      </td>
                      <td className="py-3 px-4 font-bold text-slate-900">
                        SGD {Number(ord.totalAmount).toLocaleString()}
                      </td>
                      <td className="py-3 px-4 max-w-xs">
                        <p className="text-slate-800 font-medium line-clamp-2">
                          {latestReturn?.returnReason || latestReturn?.reason || 'Returned for correction'}
                        </p>
                        {latestReturn?.approver?.name && (
                          <p className="text-[10px] text-slate-400 mt-0.5">
                            By {latestReturn.approver.name} • {new Date(latestReturn.createdAt).toLocaleString()}
                          </p>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <StatusBadge status={ord.status} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )
      ) : activeTab === 'ON_HOLD' ? (
        /* On Hold Orders Tab */
        !onHoldOrders || onHoldOrders.length === 0 ? (
          <EmptyState
            title="No Orders On Hold"
            description="Orders placed on hold during Sales Operations review will appear here for reopening or status change."
          />
        ) : (
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase font-semibold">
                <tr>
                  <th className="py-3 px-4">Order Number</th>
                  <th className="py-3 px-4">Customer</th>
                  <th className="py-3 px-4">Sales Representative</th>
                  <th className="py-3 px-4">Order Value</th>
                  <th className="py-3 px-4">Hold Remarks</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {onHoldOrders.map((ord) => {
                  const latestApproval = (ord as any).approvals?.[0];
                  return (
                    <tr key={ord.id} className="hover:bg-slate-50/50 transition-colors">
                      <td className="py-3 px-4 font-bold text-slate-900 font-mono">
                        <p>{ord.orderNumber}</p>
                        <StatusBadge status={ord.status} />
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-semibold text-slate-800">{ord.customer?.companyName}</p>
                        <p className="text-[10px] text-slate-400">GSTIN: {ord.customer?.gstin || 'N/A'}</p>
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-medium text-slate-800">{ord.createdBy?.name || 'Representative'}</p>
                      </td>
                      <td className="py-3 px-4 font-bold text-slate-900">
                        SGD {Number(ord.totalAmount).toLocaleString()}
                      </td>
                      <td className="py-3 px-4 max-w-xs">
                        <p className="text-slate-700 line-clamp-2">
                          {latestApproval?.reason || latestApproval?.remarks || 'Placed on hold'}
                        </p>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setReopenOrder(ord);
                            setReopenTargetStatus('SUBMITTED');
                            setReopenReason('');
                            setReopenError(null);
                          }}
                          className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold shadow-sm transition-colors"
                        >
                          Change Status / Reopen Review
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )
      ) : activeTab === 'REJECTED' ? (
        /* Rejected Orders Tab */
        !rejectedOrders || rejectedOrders.length === 0 ? (
          <EmptyState
            title="No Rejected Orders"
            description="Orders rejected during Sales Operations review will appear here."
          />
        ) : (
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase font-semibold">
                <tr>
                  <th className="py-3 px-4">Order Number</th>
                  <th className="py-3 px-4">Customer</th>
                  <th className="py-3 px-4">Sales Representative</th>
                  <th className="py-3 px-4">Order Value</th>
                  <th className="py-3 px-4">Rejection Reason & Reviewer</th>
                  <th className="py-3 px-4 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rejectedOrders.map((ord) => {
                  const latestReject = (ord as any).approvals?.[0];
                  return (
                    <tr key={ord.id} className="hover:bg-slate-50/50 transition-colors">
                      <td className="py-3 px-4 font-bold text-slate-900 font-mono">
                        <p>{ord.orderNumber}</p>
                        <span className="text-[10px] text-slate-400 font-normal">
                          Terms: {ord.paymentTerms}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-semibold text-slate-800">{ord.customer?.companyName}</p>
                        <p className="text-[10px] text-slate-400">GSTIN: {ord.customer?.gstin || 'N/A'}</p>
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-medium text-slate-800">{ord.createdBy?.name || 'Representative'}</p>
                      </td>
                      <td className="py-3 px-4 font-bold text-slate-900">
                        SGD {Number(ord.totalAmount).toLocaleString()}
                      </td>
                      <td className="py-3 px-4 max-w-xs">
                        <p className="text-rose-700 font-medium line-clamp-2">
                          {latestReject?.reason || 'Rejected by Sales Operations'}
                        </p>
                        {latestReject?.approver?.name && (
                          <p className="text-[10px] text-slate-400 mt-0.5">
                            By {latestReject.approver.name} • {new Date(latestReject.createdAt).toLocaleString()}
                          </p>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <StatusBadge status={ord.status} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )
      ) : (
        /* Approved Orders Tab */
        !approvedOrders || approvedOrders.length === 0 ? (
          <EmptyState
            title="No Approved Orders Yet"
            description="Orders approved by Sales Operations will appear here and move to 9. Finance & Invoices."
          />
        ) : (
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase font-semibold">
                <tr>
                  <th className="py-3 px-4">Order Number</th>
                  <th className="py-3 px-4">Customer</th>
                  <th className="py-3 px-4">Sales Representative</th>
                  <th className="py-3 px-4">Order Value</th>
                  <th className="py-3 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {approvedOrders.map((ord) => (
                  <tr key={ord.id} className="hover:bg-slate-50/50 transition-colors">
                    <td className="py-3 px-4 font-bold text-slate-900 font-mono">
                      <p>{ord.orderNumber}</p>
                      <span className="text-[10px] text-slate-400 font-normal">
                        Terms: {ord.paymentTerms}
                      </span>
                    </td>

                    <td className="py-3 px-4">
                      <p className="font-semibold text-slate-800">{ord.customer?.companyName}</p>
                      <p className="text-[10px] text-slate-400">UEN / GST: {ord.customer?.gstin || 'N/A'}</p>
                    </td>

                    <td className="py-3 px-4">
                      <p className="font-medium text-slate-800">{ord.createdBy?.name || 'Representative'}</p>
                    </td>

                    <td className="py-3 px-4 font-bold text-slate-900">
                      SGD {Number(ord.totalAmount).toLocaleString()}
                    </td>

                    <td className="py-3 px-4">
                      <StatusBadge status={ord.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      )}

      {/* Simplified Sales Operations Review Modal */}
      {selectedOrder && (() => {
        const ord = orderDetail || selectedOrder;
        const checks = orderDetail?.validationChecks;
        const currency = ord.currency || 'SGD';
        const subtotal = Number(ord.subtotal || 0);
        const discountAmount = Number(ord.discountAmount || 0);
        const taxAmount = Number(ord.taxAmount || 0);
        const grandTotal = Number(ord.totalAmount || 0);
        const fmtMoney = (val: number) =>
          `${currency} ${val.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
        const remarksRequired = decision !== 'APPROVE';
        const isSubmitDisabled =
          reviewMutation.isPending || (remarksRequired && reason.trim().length < 2);

        return (
          <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5">
            <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden">
              {/* Modal Header */}
              <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between gap-4 shrink-0">
                <div>
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <h3 className="text-base font-bold">Sales Operations Review: {ord.orderNumber}</h3>
                    <StatusBadge status={ord.status} />
                  </div>
                  <p className="text-xs text-slate-300 mt-0.5">
                    Review the order details, validation status and take a decision.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedOrder(null)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
                  aria-label="Close review modal"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Scrollable Body */}
              <form onSubmit={handleDecisionSubmit} className="flex flex-col flex-1 min-h-0">
                <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
                  {isLoadingDetail && (
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-slate-600 text-center">
                      Loading order details...
                    </div>
                  )}

                  {detailError && (
                    <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>Failed to load full order details. Showing queue summary.</span>
                    </div>
                  )}

                  {/* 1. Order Details */}
                  <section className="rounded-xl border border-slate-200 bg-slate-50/40 overflow-hidden">
                    <div className="px-4 py-2.5 bg-slate-100/70 border-b border-slate-200/70 flex items-center gap-2">
                      <FileText className="w-3.5 h-3.5 text-slate-700" />
                      <h4 className="text-xs font-bold text-slate-900">Order Details</h4>
                    </div>
                    <div className="p-4 grid grid-cols-2 md:grid-cols-3 gap-x-4 gap-y-3">
                      <div>
                        <div className="text-[11px] text-slate-500">Order Number</div>
                        <div className="font-mono font-bold text-slate-900 mt-0.5">
                          {ord.orderNumber || 'Not Available'}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-slate-500">Order Date</div>
                        <div className="font-bold text-slate-900 mt-0.5">
                          {ord.createdAt ? new Date(ord.createdAt).toLocaleDateString('en-GB') : 'Not Available'}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-slate-500">Sales Representative</div>
                        <div className="font-bold text-slate-900 mt-0.5">
                          {ord.createdBy?.name || 'Not Available'}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-slate-500">Customer Name</div>
                        <div className="font-bold text-slate-900 mt-0.5">
                          {ord.customer?.companyName || 'Not Available'}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-slate-500">Payment Terms</div>
                        <div className="font-bold text-slate-900 mt-0.5">
                          {ord.paymentTerms || 'Not Available'}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-slate-500">Order Status</div>
                        <div className="mt-0.5">
                          <StatusBadge status={ord.status} />
                        </div>
                      </div>
                    </div>
                  </section>

                  {/* 2. Product Details */}
                  <section className="rounded-xl border border-slate-200 overflow-hidden">
                    <div className="px-4 py-2.5 bg-slate-100/70 border-b border-slate-200/70 flex items-center gap-2">
                      <Package className="w-3.5 h-3.5 text-slate-700" />
                      <h4 className="text-xs font-bold text-slate-900">Product Details</h4>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                          <tr>
                            <th className="py-2 px-4">Product Name</th>
                            <th className="py-2 px-4">SKU</th>
                            <th className="py-2 px-4 text-right">Quantity</th>
                            <th className="py-2 px-4 text-right">Unit Price</th>
                            <th className="py-2 px-4 text-right">Line Total</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {(ord.lines || []).map((l: any) => {
                            const qty = Number(l.quantity || 0);
                            const unitPrice = Number(l.unitPrice || 0);
                            const lineTotal = Number(l.lineTotal || 0);
                            return (
                              <tr key={l.id} className="hover:bg-slate-50/50">
                                <td className="py-2.5 px-4 font-semibold text-slate-900">
                                  {l.product?.name || 'Not Available'}
                                </td>
                                <td className="py-2.5 px-4 font-mono text-slate-700">
                                  {l.sku || l.product?.sku || 'Not Available'}
                                </td>
                                <td className="py-2.5 px-4 text-right font-medium text-slate-800 whitespace-nowrap">
                                  {qty} {l.uom || l.product?.uom || 'KG'}
                                </td>
                                <td className="py-2.5 px-4 text-right font-mono text-slate-800 whitespace-nowrap">
                                  {fmtMoney(unitPrice)}
                                </td>
                                <td className="py-2.5 px-4 text-right font-mono font-bold text-slate-900 whitespace-nowrap">
                                  {fmtMoney(lineTotal)}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </section>

                  {/* 3. Order Summary + Validation Status */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* Order Summary */}
                    <section className="rounded-xl border border-emerald-200/80 bg-emerald-50/30 overflow-hidden flex flex-col justify-between">
                      <div className="px-4 py-2.5 bg-emerald-50 border-b border-emerald-100 flex items-center gap-2">
                        <BadgeDollarSign className="w-3.5 h-3.5 text-emerald-700" />
                        <h4 className="text-xs font-bold text-slate-900">Order Summary</h4>
                      </div>
                      <div className="p-4 space-y-2 text-xs">
                        <div className="flex justify-between">
                          <span className="text-slate-600">Subtotal</span>
                          <span className="font-mono font-bold text-slate-900">{fmtMoney(subtotal)}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-600">Discount</span>
                          <span className="font-mono font-semibold text-slate-800">- {fmtMoney(discountAmount)}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-600">GST / Tax Amount</span>
                          <span className="font-mono font-bold text-slate-900">{fmtMoney(taxAmount)}</span>
                        </div>
                        <div className="mt-2 px-3 py-2 rounded-lg bg-emerald-100/80 border border-emerald-200 flex justify-between items-center text-sm font-bold text-slate-900">
                          <span>Grand Total</span>
                          <span className="font-mono text-emerald-950">{fmtMoney(grandTotal)}</span>
                        </div>
                      </div>
                    </section>

                    {/* Validation Status (Strictly 3 checks, no Territory Compliance) */}
                    <section className="rounded-xl border border-slate-200 bg-slate-50/40 overflow-hidden">
                      <div className="px-4 py-2.5 bg-slate-100/70 border-b border-slate-200/70 flex items-center gap-2">
                        <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
                        <h4 className="text-xs font-bold text-slate-900">Validation Status</h4>
                      </div>
                      <div className="p-4 space-y-3 text-xs">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            {checks?.customerValid === false || checks?.customerValidationStatus === 'INCOMPLETE' ? (
                              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                            ) : (
                              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                            )}
                            <span className="text-slate-800">
                              Customer validation:{' '}
                              <strong
                                className={
                                  checks?.customerValid === false || checks?.customerValidationStatus === 'INCOMPLETE'
                                    ? 'text-amber-700'
                                    : 'text-emerald-700'
                                }
                              >
                                {checks?.customerValid === false || checks?.customerValidationStatus === 'INCOMPLETE'
                                  ? 'Incomplete'
                                  : 'Verified'}
                              </strong>
                            </span>
                          </div>
                          {Array.isArray(checks?.customerValidationReasons) &&
                            checks.customerValidationReasons.length > 0 && (
                              <ul className="pl-6 list-disc text-[11px] text-amber-700 space-y-0.5">
                                {checks.customerValidationReasons.map((reason: string, idx: number) => (
                                  <li key={idx}>{reason}</li>
                                ))}
                              </ul>
                            )}
                          <div className="pl-6 text-[11px] text-slate-500">
                            UEN / GST / Reg No:{' '}
                            <span className="font-medium text-slate-700">
                              {checks?.customerRegistrationProvided ? 'Provided' : 'Optional (Not Provided)'}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          {checks?.productAssignmentsVerified === false ? (
                            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                          ) : (
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                          )}
                          <span className="text-slate-800">
                            Product assignment:{' '}
                            <strong className={checks?.productAssignmentsVerified === false ? 'text-amber-700' : 'text-emerald-700'}>
                              {checks?.productAssignmentsVerified === false ? 'Review Required' : 'Verified'}
                            </strong>
                          </span>
                        </div>

                        <div className="flex items-center gap-2">
                          {checks?.pricingWithinAuthority === false ? (
                            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                          ) : (
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                          )}
                          <span className="text-slate-800">
                            Pricing &amp; discount:{' '}
                            <strong className={checks?.pricingWithinAuthority === false ? 'text-amber-700' : 'text-emerald-700'}>
                              {checks?.pricingWithinAuthority === false
                                ? `Exceeds ${checks.maxAllowedDiscount}%`
                                : 'Within limits'}
                            </strong>
                          </span>
                        </div>
                      </div>
                    </section>
                  </div>

                  {/* 4. Review Decision */}
                  <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                    <div className="px-4 py-2.5 bg-slate-100/70 border-b border-slate-200/70 flex items-center gap-2">
                      <Gavel className="w-3.5 h-3.5 text-slate-700" />
                      <h4 className="text-xs font-bold text-slate-900">Review Decision</h4>
                    </div>
                    <div className="p-4 space-y-3">
                      {reviewError && (
                        <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
                          <AlertCircle className="w-4 h-4 shrink-0" />
                          <span>{reviewError}</span>
                        </div>
                      )}

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                          Review Decision *
                        </label>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                          {[
                            { id: 'APPROVE', label: 'Approve', color: 'border-emerald-600 bg-emerald-50 text-emerald-700' },
                            { id: 'REJECT', label: 'Reject', color: 'border-rose-600 bg-rose-50 text-rose-700' },
                            { id: 'RETURN_FOR_CORRECTION', label: 'Return for Fix', color: 'border-orange-500 bg-orange-50 text-orange-700' },
                            { id: 'HOLD', label: 'On Hold', color: 'border-amber-500 bg-amber-50 text-amber-700' },
                          ].map((item) => (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => {
                                const nextDecision = item.id as typeof decision;
                                setDecision(nextDecision);
                                if (nextDecision === 'RETURN_FOR_CORRECTION') {
                                  if (reason === 'Prices and compliance verified against company policy.') {
                                    setReason('');
                                  }
                                } else if (nextDecision === 'APPROVE' && !reason.trim()) {
                                  setReason('Prices and compliance verified against company policy.');
                                }
                              }}
                              className={`py-2 px-2 text-center font-bold rounded-lg border text-xs transition-all ${
                                decision === item.id
                                  ? `${item.color} ring-2 ring-emerald-500/20`
                                  : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                              }`}
                            >
                              {item.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      {decision === 'RETURN_FOR_CORRECTION' && (
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                            Fields Requiring Correction (Optional)
                          </label>
                          <div className="flex flex-wrap gap-2">
                            {[
                              { key: 'customerPoRef', label: 'Customer PO Reference' },
                              { key: 'expectedDeliveryDate', label: 'Expected Delivery Date' },
                              { key: 'notes', label: 'Order Notes' },
                            ].map((f) => {
                              const checked = requiredCorrectionFields.includes(f.key);
                              return (
                                <button
                                  key={f.key}
                                  type="button"
                                  onClick={() =>
                                    setRequiredCorrectionFields((prev) =>
                                      prev.includes(f.key) ? prev.filter((k) => k !== f.key) : [...prev, f.key]
                                    )
                                  }
                                  className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition-colors ${
                                    checked
                                      ? 'border-orange-500 bg-orange-50 text-orange-800'
                                      : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                                  }`}
                                >
                                  {checked ? '✓ ' : '+ '}
                                  {f.label}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          {decision === 'RETURN_FOR_CORRECTION'
                            ? 'Correction Required / Return Reason *'
                            : `Review Remarks / Reason ${remarksRequired ? '*' : ''}`}
                        </label>
                        <textarea
                          rows={2}
                          required={remarksRequired}
                          value={reason}
                          onChange={(e) => setReason(e.target.value)}
                          className="w-full text-xs p-2.5 rounded-lg border border-slate-300 focus:outline-none focus:border-emerald-500"
                          placeholder={
                            decision === 'RETURN_FOR_CORRECTION'
                              ? 'Specify exact corrections required (e.g., Please correct the customer PO reference and provide the expected delivery date before resubmitting.)'
                              : 'State operational verification findings...'
                          }
                        />
                      </div>
                    </div>
                  </section>
                </div>

                {/* Sticky Footer Actions */}
                <div className="px-6 py-3.5 border-t border-slate-100 bg-white flex justify-end gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setSelectedOrder(null)}
                    className="px-4 py-2 border border-slate-200 text-xs font-semibold rounded-lg text-slate-600 hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitDisabled}
                    className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg transition-colors disabled:opacity-50"
                  >
                    {reviewMutation.isPending ? 'Submitting...' : 'Submit Decision'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        );
      })()}

      {/* Change Status / Reopen Review Modal for ON_HOLD orders */}
      {reopenOrder && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Change Status / Reopen Review: {reopenOrder.orderNumber}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {reopenOrder.customer?.companyName} • Current Status: ON_HOLD
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReopenOrder(null)}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {reopenError && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-700 font-medium">
                {reopenError}
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!reopenReason.trim()) return;
                reopenMutation.mutate({
                  orderId: reopenOrder.id,
                  targetStatus: reopenTargetStatus,
                  reason: reopenReason.trim(),
                });
              }}
              className="space-y-4"
            >
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Target Status *
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {[
                    { val: 'SUBMITTED', label: 'Reopen Review' },
                    { val: 'SALES_APPROVED', label: 'Approve Order' },
                    { val: 'REJECTED', label: 'Reject Order' },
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
                  className="w-full text-xs p-2.5 rounded-lg border border-slate-300 focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setReopenOrder(null)}
                  className="px-4 py-2 border border-slate-200 text-xs font-semibold rounded-lg text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={reopenMutation.isPending || !reopenReason.trim()}
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg disabled:opacity-50"
                >
                  {reopenMutation.isPending ? 'Updating...' : 'Confirm Status Change'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
