import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../../services/api';
import { Quotation, Product, Customer } from '../../types';
import { StatusBadge, LoadingSpinner, EmptyState, Modal } from '../../components/common';
import { FileText, Plus, Download, CheckCircle, AlertCircle, Trash2 } from 'lucide-react';

export const QuotationsPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const handleDownloadPdf = async (q: Quotation) => {
    try {
      setDownloadingId(q.id);
      const res = await api.get(`/quotations/${q.id}/pdf`, { responseType: 'blob' });
      const blob = new Blob([res as any], { type: 'application/pdf' });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `Quotation_${q.quotationNumber}.pdf`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
    } catch (err: any) {
      console.error('Download error:', err);
      const fallbackUrl = q.pdfUrl || `/uploads/pdf/Quotation_${q.quotationNumber}_Rev1.pdf`;
      const link = document.createElement('a');
      link.href = fallbackUrl;
      link.setAttribute('download', `Quotation_${q.quotationNumber}.pdf`);
      link.target = '_blank';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } finally {
      setDownloadingId(null);
    }
  };

  // Quotation form state
  const [customerId, setCustomerId] = useState('');
  const [validUntil, setValidUntil] = useState('2026-12-31');
  const [paymentTerms, setPaymentTerms] = useState('Advance Payment Required');
  const [deliveryTerms, setDeliveryTerms] = useState('Door Delivery to Customer Plant');
  const [items, setItems] = useState([
    { productId: '', quantity: 2, unitPrice: 18500, discountPercent: 0, taxRate: 9 },
  ]);

  const { data: quotations, isLoading } = useQuery({
    queryKey: ['quotations'],
    queryFn: async () => {
      const res: any = await api.get('/quotations');
      return res.data as Quotation[];
    },
  });

  const { data: customers } = useQuery({
    queryKey: ['customers'],
    queryFn: async () => {
      const res: any = await api.get('/customers');
      return res.data as Customer[];
    },
  });

  const { data: myProducts } = useQuery({
    queryKey: ['my-assigned-products'],
    queryFn: async () => {
      const res: any = await api.get('/products/my-assigned');
      return res.data as Product[];
    },
  });

  const createMutation = useMutation({
    mutationFn: async (payload: any) => {
      const res: any = await api.post('/quotations', payload);
      return res;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['quotations'] });
      setIsCreateOpen(false);
      setErrorMessage('');
    },
    onError: (err: any) => {
      setErrorMessage(err.message || 'Quotation creation failed');
    },
  });

  const acceptMutation = useMutation({
    mutationFn: async (id: string) => {
      const res: any = await api.post(`/quotations/${id}/accept`, {});
      return res;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['quotations'] });
    },
  });

  const addItemRow = () => {
    setItems([...items, { productId: '', quantity: 1, unitPrice: 20000, discountPercent: 0, taxRate: 9 }]);
  };

  const removeItemRow = (idx: number) => {
    setItems(items.filter((_, i) => i !== idx));
  };

  const updateItem = (idx: number, field: string, val: any) => {
    const updated = [...items];
    (updated[idx] as any)[field] = val;

    // Auto-fill unit price when product selected
    if (field === 'productId') {
      const p = myProducts?.find((prod) => prod.id === val);
      if (p) {
        updated[idx].unitPrice = Number(p.basePrice);
      }
    }
    setItems(updated);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');

    if (!customerId) {
      setErrorMessage('Please select a customer');
      return;
    }
    if (items.some((i) => !i.productId)) {
      setErrorMessage('Please select a product for all item rows');
      return;
    }

    createMutation.mutate({
      customerId,
      validUntil,
      paymentTerms,
      deliveryTerms,
      items,
    });
  };

  if (isLoading) return <LoadingSpinner text="Loading quotations..." />;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Commercial Quotations</h1>
          <p className="text-xs text-slate-500 mt-1">
            Generate formal price estimates with tax breakdown, generate PDF files, and record customer acceptance.
          </p>
        </div>

        <button
          onClick={() => {
            setErrorMessage('');
            setIsCreateOpen(true);
          }}
          className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold transition-colors flex items-center shadow-sm"
        >
          <Plus className="w-4 h-4 mr-1.5" />
          <span>Prepare Quotation</span>
        </button>
      </div>

      {/* Quotations List */}
      {quotations?.length === 0 ? (
        <EmptyState
          title="No Quotations Yet"
          description="Prepare a formal quotation for your authorized customers using your assigned products."
          action={{ label: 'Prepare Quotation', onClick: () => setIsCreateOpen(true) }}
        />
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase font-semibold">
              <tr>
                <th className="py-3 px-4">Quotation No</th>
                <th className="py-3 px-4">Customer</th>
                <th className="py-3 px-4">Product Lines</th>
                <th className="py-3 px-4">Subtotal</th>
                <th className="py-3 px-4">Grand Total (Inc. Tax)</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {quotations?.map((q) => (
                <tr key={q.id} className="hover:bg-slate-50/50 transition-colors">
                  <td className="py-3 px-4 font-bold text-slate-900 font-mono">
                    <p>{q.quotationNumber}</p>
                    <span className="text-[10px] text-slate-400 font-normal">
                      Valid: {new Date(q.validUntil).toLocaleDateString()}
                    </span>
                  </td>

                  <td className="py-3 px-4">
                    <p className="font-semibold text-slate-800">{q.customer?.companyName}</p>
                    <p className="text-[10px] text-slate-400">{q.paymentTerms}</p>
                  </td>

                  <td className="py-3 px-4 text-slate-600">
                    {q.items?.map((it) => `${it.product?.name || it.sku} (${it.quantity} ${it.uom})`).join(', ')}
                  </td>

                  <td className="py-3 px-4 font-medium text-slate-700">
                    SGD {Number(q.subtotal).toLocaleString()}
                  </td>

                  <td className="py-3 px-4 font-bold text-slate-900">
                    SGD {Number(q.totalAmount).toLocaleString()}
                  </td>

                  <td className="py-3 px-4">
                    <StatusBadge status={q.status} />
                  </td>

                  <td className="py-3 px-4 text-right space-x-2">
                    <button
                      type="button"
                      onClick={() => handleDownloadPdf(q)}
                      disabled={downloadingId === q.id}
                      className="inline-flex items-center px-2 py-1 rounded border border-slate-200 text-[11px] font-semibold text-slate-600 hover:bg-slate-50 transition-colors disabled:opacity-50"
                      title="Download Quotation PDF"
                    >
                      <Download className={`w-3 h-3 mr-1 ${downloadingId === q.id ? 'animate-bounce text-emerald-600' : ''}`} />
                      <span>{downloadingId === q.id ? 'Downloading...' : 'PDF'}</span>
                    </button>

                    {q.status !== 'ACCEPTED' && (
                      <button
                        onClick={() => acceptMutation.mutate(q.id)}
                        disabled={acceptMutation.isPending}
                        className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold transition-colors"
                      >
                        Customer Accept
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Prepare Quotation Modal */}
      <Modal isOpen={isCreateOpen} onClose={() => setIsCreateOpen(false)} title="Create Multi-Line Quotation">
        {errorMessage && (
          <div className="mb-4 p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center space-x-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Customer *</label>
              <select
                required
                value={customerId}
                onChange={(e) => setCustomerId(e.target.value)}
                className="mt-1 w-full text-xs p-2.5 rounded-lg border border-slate-300 focus:outline-none focus:border-emerald-500"
              >
                <option value="">-- Select Customer --</option>
                {customers?.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.companyName} ({c.customerNumber})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">Valid Until *</label>
              <input
                type="date"
                required
                value={validUntil}
                onChange={(e) => setValidUntil(e.target.value)}
                className="mt-1 w-full text-xs p-2.5 rounded-lg border border-slate-300"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">Payment Terms</label>
              <input
                type="text"
                value={paymentTerms}
                onChange={(e) => setPaymentTerms(e.target.value)}
                className="mt-1 w-full text-xs p-2.5 rounded-lg border border-slate-300"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">Delivery Terms</label>
              <input
                type="text"
                value={deliveryTerms}
                onChange={(e) => setDeliveryTerms(e.target.value)}
                className="mt-1 w-full text-xs p-2.5 rounded-lg border border-slate-300"
              />
            </div>
          </div>

          {/* Product Items Table */}
          <div className="pt-2">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold text-slate-800 uppercase tracking-wider">Product Line Items</span>
              <button
                type="button"
                onClick={addItemRow}
                className="text-xs font-bold text-emerald-600 hover:text-emerald-700"
              >
                + Add Item
              </button>
            </div>

            <div className="space-y-2 max-h-56 overflow-y-auto custom-scrollbar">
              {items.map((item, idx) => (
                <div key={idx} className="p-2.5 bg-slate-50 rounded-lg border border-slate-200 grid grid-cols-12 gap-2 items-center text-xs">
                  <div className="col-span-5">
                    <select
                      required
                      value={item.productId}
                      onChange={(e) => updateItem(idx, 'productId', e.target.value)}
                      className="w-full p-1.5 rounded border border-slate-300 bg-white"
                    >
                      <option value="">Select Authorized Product</option>
                      {myProducts?.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="col-span-2">
                    <input
                      type="number"
                      min="1"
                      placeholder="Qty"
                      value={item.quantity}
                      onChange={(e) => updateItem(idx, 'quantity', Number(e.target.value))}
                      className="w-full p-1.5 rounded border border-slate-300 bg-white"
                    />
                  </div>

                  <div className="col-span-2">
                    <input
                      type="number"
                      placeholder="Price"
                      value={item.unitPrice}
                      onChange={(e) => updateItem(idx, 'unitPrice', Number(e.target.value))}
                      className="w-full p-1.5 rounded border border-slate-300 bg-white"
                    />
                  </div>

                  <div className="col-span-2">
                    <input
                      type="number"
                      placeholder="Disc %"
                      value={item.discountPercent}
                      onChange={(e) => updateItem(idx, 'discountPercent', Number(e.target.value))}
                      className="w-full p-1.5 rounded border border-slate-300 bg-white"
                    />
                  </div>

                  <div className="col-span-1 text-right">
                    {items.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeItemRow(idx)}
                        className="text-rose-500 hover:text-rose-700"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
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
              disabled={createMutation.isPending}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg transition-colors"
            >
              {createMutation.isPending ? 'Generating PDF...' : 'Create Quotation'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
