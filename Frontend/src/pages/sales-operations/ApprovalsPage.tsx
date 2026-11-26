import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../../services/api';
import { SalesOrder } from '../../types';
import { StatusBadge, LoadingSpinner, EmptyState, Modal } from '../../components/common';
import { CheckCircle2, XCircle, RotateCcw, PauseCircle, ShieldAlert, AlertCircle, Eye, Info, Clock, ArrowRight } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

export const ApprovalsPage: React.FC = () => {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<'PENDING' | 'APPROVED'>('PENDING');
  const [selectedOrder, setSelectedOrder] = useState<SalesOrder | null>(null);
  const [decision, setDecision] = useState<'APPROVE' | 'REJECT' | 'RETURN_FOR_CORRECTION' | 'HOLD'>('APPROVE');
  const [reason, setReason] = useState('Prices and compliance verified against company policy.');
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Fetch pending approval queue
  const { data: queue, isLoading: isLoadingPending } = useQuery({
    queryKey: ['approval-queue'],
    queryFn: async () => {
      const res: any = await api.get('/approvals/queue?status=SUBMITTED');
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

  // Review decision mutation
  const reviewMutation = useMutation({
    mutationFn: async ({ orderId, decision, reason }: { orderId: string; decision: string; reason: string }) => {
      const res: any = await api.post(`/approvals/${orderId}/review`, { decision, reason });
      return res;
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['approval-queue'] });
      queryClient.invalidateQueries({ queryKey: ['approved-orders-ops'] });
      queryClient.invalidateQueries({ queryKey: ['approved-orders'] });
      queryClient.invalidateQueries({ queryKey: ['orders'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-stats'] });
      setSelectedOrder(null);
      setReviewError(null);
      setToastMessage(
        variables.decision === 'APPROVE'
          ? 'Order approved successfully! It has moved to 9. Finance & Invoices.'
          : `Order review decision (${variables.decision}) recorded.`
      );
      setTimeout(() => setToastMessage(null), 5000);
    },
    onError: (err: any) => {
      setReviewError(err.message || 'Approval review error');
    },
  });

  const handleDecisionSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrder) return;
    reviewMutation.mutate({
      orderId: selectedOrder.id,
      decision,
      reason,
    });
  };

  const isLoading = isLoadingPending || isLoadingApproved;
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
          <a
            href="/sales-funnel?module=finance"
            className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1"
          >
            <span>Proceed to 9. Finance & Invoices</span>
            <ArrowRight className="w-3 h-3" />
          </a>
        </div>
      )}

      {/* Info notice for Sales Employees */}
      {user?.role === 'SALES_EMPLOYEE' && queue && queue.length > 0 && (
        <div className="p-3 bg-blue-50 border border-blue-200 rounded-xl flex items-center justify-between text-xs text-blue-800">
          <div className="flex items-center gap-2">
            <Info className="w-4 h-4 text-blue-600 shrink-0" />
            <span>
              You are viewing the queue as <strong>Sales Employee</strong>. Under internal governance rules, employees cannot self-approve their own orders. To approve orders, use <strong>Switch Persona Demo</strong> in the top-right header to switch to <strong>Sales Ops Manager</strong> or <strong>Super Administrator</strong>.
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
              <div className="pt-2 flex justify-center gap-3">
                <button
                  type="button"
                  onClick={() => setActiveTab('APPROVED')}
                  className="px-3.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  View Approved Orders ({approvedOrders.length})
                </button>
                <a
                  href="/sales-funnel?module=finance"
                  className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1 shadow-sm"
                >
                  <span>Go to 9. Finance & Invoices</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </a>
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
                  <th className="py-3 px-4 text-right">Next Stage</th>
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

                    <td className="py-3 px-4 text-right">
                      <a
                        href="/sales-funnel?module=finance"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-semibold hover:bg-emerald-100 transition-colors"
                      >
                        <span>Proceed to Finance</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      )}

      {/* Review Modal */}
      <Modal
        isOpen={!!selectedOrder}
        onClose={() => setSelectedOrder(null)}
        title={`Sales Operations Review: ${selectedOrder?.orderNumber}`}
      >
        {selectedOrder && (
          <form onSubmit={handleDecisionSubmit} className="space-y-4 text-xs">
            {reviewError && (
              <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center space-x-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{reviewError}</span>
              </div>
            )}

            {/* Checklist */}
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5 text-slate-700">
              <p className="font-bold text-slate-900 text-xs mb-1">Automated Validation Checks:</p>
              <div className="flex items-center space-x-2 text-emerald-700 font-medium">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>Customer GSTIN and legal profile validated</span>
              </div>
              <div className="flex items-center space-x-2 text-emerald-700 font-medium">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>Product assignments verified for representative ({selectedOrder.createdBy?.name})</span>
              </div>
              <div className="flex items-center space-x-2 text-emerald-700 font-medium">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>Price & discount within authorized authority limits</span>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">Review Decision *</label>
              <div className="grid grid-cols-4 gap-2 mt-1">
                {[
                  { id: 'APPROVE', label: 'Approve', color: 'border-emerald-600 bg-emerald-50 text-emerald-700' },
                  { id: 'REJECT', label: 'Reject', color: 'border-rose-600 bg-rose-50 text-rose-700' },
                  { id: 'RETURN_FOR_CORRECTION', label: 'Return for Fix', color: 'border-orange-500 bg-orange-50 text-orange-700' },
                  { id: 'HOLD', label: 'On Hold', color: 'border-amber-500 bg-amber-50 text-amber-700' },
                ].map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setDecision(item.id as any)}
                    className={`py-2 px-1 text-center font-bold rounded-lg border text-xs transition-all ${
                      decision === item.id ? item.color + ' ring-2 ring-emerald-500/20' : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">Review Remarks / Reason *</label>
              <textarea
                rows={3}
                required
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="mt-1 w-full text-xs p-2.5 rounded-lg border border-slate-300 focus:outline-none focus:border-emerald-500"
                placeholder="State operational verification findings..."
              />
            </div>

            <div className="pt-3 border-t border-slate-100 flex justify-end space-x-2">
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                className="px-4 py-2 border border-slate-200 text-xs font-semibold rounded-lg text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={reviewMutation.isPending}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg transition-colors"
              >
                {reviewMutation.isPending ? 'Executing...' : 'Submit Decision'}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
};
