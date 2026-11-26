import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../../services/api';
import { SalesOrder, Quotation } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { StatusBadge, LoadingSpinner, EmptyState, Modal } from '../../components/common';
import { ShoppingCart, Plus, Send, Eye, FileText, CheckCircle2, Clock } from 'lucide-react';

export const OrdersPage: React.FC = () => {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [selectedOrder, setSelectedOrder] = useState<SalesOrder | null>(null);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [selectedQuotationId, setSelectedQuotationId] = useState('');
  const [customerPoRef, setCustomerPoRef] = useState('PO-CLIENT-2026-');

  // Fetch orders
  const { data: orders, isLoading } = useQuery({
    queryKey: ['orders'],
    queryFn: async () => {
      const res: any = await api.get('/orders');
      return res.data as SalesOrder[];
    },
  });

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
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['orders'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-stats'] });
      if (selectedOrder) {
        setSelectedOrder(null);
      }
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
        billingAddress: quote.customer?.billingAddress || 'Corporate Office',
        shippingAddress: quote.customer?.shippingAddress || quote.customer?.billingAddress || 'Plant Receiving Dock',
        customerPoRef,
        paymentTerms: quote.paymentTerms,
        lines: quote.items.map((it) => ({
          productId: it.productId,
          quantity: it.quantity,
          unitPrice: it.unitPrice,
          discountPercent: it.discountPercent,
          taxRate: it.taxRate,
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
              onChange={(e) => setSelectedQuotationId(e.target.value)}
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
          </div>
        )}
      </Modal>
    </div>
  );
};
