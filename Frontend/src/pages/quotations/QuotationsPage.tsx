import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../../services/api';
import { Quotation, Product, Customer } from '../../types';
import { StatusBadge, LoadingSpinner, EmptyState, Modal } from '../../components/common';
import { FileText, Plus, Download, CheckCircle, AlertCircle, Trash2, Eye, Pencil } from 'lucide-react';

export const QuotationsPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editingQuotation, setEditingQuotation] = useState<Quotation | null>(null);
  const [previewQuotation, setPreviewQuotation] = useState<Quotation | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Quotation | null>(null);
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

  const { data: companyConfigData } = useQuery({
    queryKey: ['company-tax-config'],
    queryFn: async () => (await api.get('/admin/company-config')) as any,
  });
  const defaultGstRate = Number(companyConfigData?.data?.gstRate ?? 9);
  const defaultCurrency = companyConfigData?.data?.defaultCurrency || 'SGD';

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
      if (editingQuotation) {
        return api.put(`/quotations/${editingQuotation.id}`, payload);
      }
      return api.post('/quotations', payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['quotations'] });
      setIsCreateOpen(false);
      setEditingQuotation(null);
      setErrorMessage('');
    },
    onError: (err: any) => {
      setErrorMessage(err?.response?.data?.message || err.message || 'Quotation save failed');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => api.delete(`/quotations/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['quotations'] });
      setDeleteTarget(null);
      setErrorMessage('');
    },
    onError: (err: any) => {
      setErrorMessage(err?.response?.data?.message || err.message || 'Failed to delete quotation');
      setDeleteTarget(null);
    },
  });

  const openCreateModal = () => {
    setEditingQuotation(null);
    setCustomerId('');
    setValidUntil('2026-12-31');
    setPaymentTerms('Advance Payment Required');
    setDeliveryTerms('Door Delivery to Customer Plant');
    setItems([{ productId: '', quantity: 2, unitPrice: 18500, discountPercent: 0, taxRate: defaultGstRate }]);
    setErrorMessage('');
    setIsCreateOpen(true);
  };

  const openEditModal = (q: Quotation) => {
    setEditingQuotation(q);
    setCustomerId(q.customerId);
    setValidUntil(q.validUntil ? new Date(q.validUntil).toISOString().slice(0, 10) : '2026-12-31');
    setPaymentTerms(q.paymentTerms || 'Advance Payment Required');
    setDeliveryTerms(q.deliveryTerms || 'Door Delivery to Customer Plant');
    setItems(
      (q.items || []).map((it) => ({
        productId: it.productId,
        quantity: Number(it.quantity),
        unitPrice: Number(it.unitPrice),
        discountPercent: Number(it.discountPercent || 0),
        taxRate: Number(it.taxRate ?? 9),
      }))
    );
    setErrorMessage('');
    setIsCreateOpen(true);
  };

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
    setItems([...items, { productId: '', quantity: 1, unitPrice: 20000, discountPercent: 0, taxRate: defaultGstRate }]);
  };

  const removeItemRow = (idx: number) => {
    setItems(items.filter((_, i) => i !== idx));
  };

  const updateItem = (idx: number, field: string, val: any) => {
    const updated = [...items];
    if (field === 'discountPercent') {
      const num = Number(val);
      if (Number.isNaN(num) || num < 0) {
        (updated[idx] as any)[field] = 0;
      } else if (num > 100) {
        (updated[idx] as any)[field] = 100;
      } else {
        (updated[idx] as any)[field] = num;
      }
    } else {
      (updated[idx] as any)[field] = val;
    }

    // Auto-fill unit price when product selected
    if (field === 'productId') {
      const p = myProducts?.find((prod) => prod.id === val);
      if (p) {
        updated[idx].unitPrice = Number(p.basePrice);
      }
    }
    setItems(updated);
  };

  const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
  const liveTotals = items.reduce(
    (acc, it) => {
      const qty = Math.max(0, Number(it.quantity || 0));
      const price = Math.max(0, Number(it.unitPrice || 0));
      const discPct = Math.min(100, Math.max(0, Number(it.discountPercent || 0)));
      const taxPct = Math.max(0, Number(it.taxRate ?? defaultGstRate));
      const lineGross = round2(qty * price);
      const lineDisc = round2(lineGross * (discPct / 100));
      const lineTaxable = round2(lineGross - lineDisc);
      const lineTax = round2(lineTaxable * (taxPct / 100));
      acc.subtotal = round2(acc.subtotal + lineGross);
      acc.totalDiscount = round2(acc.totalDiscount + lineDisc);
      acc.taxableAmount = round2(acc.taxableAmount + lineTaxable);
      acc.totalTax = round2(acc.totalTax + lineTax);
      acc.grandTotal = round2(acc.subtotal - acc.totalDiscount + acc.totalTax);
      return acc;
    },
    { subtotal: 0, totalDiscount: 0, taxableAmount: 0, totalTax: 0, grandTotal: 0 }
  );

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
      currency: editingQuotation ? editingQuotation.currency : defaultCurrency,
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
          onClick={openCreateModal}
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
          action={{ label: 'Prepare Quotation', onClick: openCreateModal }}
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

                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <div className="inline-flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => setPreviewQuotation(q)}
                        className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-indigo-600 transition-colors"
                        title="Preview Quotation"
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => openEditModal(q)}
                        className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-blue-50 hover:text-blue-600 transition-colors"
                        title="Edit Quotation"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => setDeleteTarget(q)}
                        className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-rose-50 hover:text-rose-600 transition-colors"
                        title="Delete Quotation"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>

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
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Prepare / Edit Quotation Modal */}
      <Modal
        isOpen={isCreateOpen}
        onClose={() => {
          setIsCreateOpen(false);
          setEditingQuotation(null);
        }}
        title={editingQuotation ? `Edit Quotation: ${editingQuotation.quotationNumber}` : 'Create Multi-Line Quotation'}
      >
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

            <div className="space-y-2.5 max-h-64 overflow-y-auto custom-scrollbar">
              {items.map((item, idx) => (
                <div
                  key={idx}
                  className="p-3 bg-slate-50 rounded-lg border border-slate-200 grid grid-cols-12 gap-2.5 items-end text-xs"
                >
                  <div className="col-span-12 md:col-span-5">
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">Product</label>
                    <select
                      required
                      value={item.productId}
                      onChange={(e) => updateItem(idx, 'productId', e.target.value)}
                      className="w-full p-2 rounded-lg border border-slate-300 bg-white"
                    >
                      <option value="">Select Authorized Product</option>
                      {myProducts?.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="col-span-6 md:col-span-2">
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">Quantity</label>
                    <input
                      type="number"
                      min="1"
                      placeholder="Qty"
                      value={item.quantity}
                      onChange={(e) => updateItem(idx, 'quantity', Number(e.target.value))}
                      className="w-full p-2 rounded-lg border border-slate-300 bg-white"
                    />
                  </div>

                  <div className="col-span-6 md:col-span-2">
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">Unit Price (SGD)</label>
                    <input
                      type="number"
                      placeholder="Price"
                      value={item.unitPrice}
                      onChange={(e) => updateItem(idx, 'unitPrice', Number(e.target.value))}
                      className="w-full p-2 rounded-lg border border-slate-300 bg-white"
                    />
                  </div>

                  <div className="col-span-10 md:col-span-2">
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">Discount (%)</label>
                    <input
                      type="number"
                      min="0"
                      max="100"
                      step="0.01"
                      placeholder="0"
                      value={item.discountPercent}
                      onChange={(e) => updateItem(idx, 'discountPercent', e.target.value)}
                      className="w-full p-2 rounded-lg border border-slate-300 bg-white"
                    />
                  </div>

                  <div className="col-span-2 md:col-span-1 flex justify-end pb-1.5">
                    {items.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeItemRow(idx)}
                        title="Remove item"
                        className="p-1 text-rose-500 hover:text-rose-700"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-1 text-xs">
              <div className="flex justify-between text-slate-600">
                <span>Subtotal</span>
                <span className="font-mono font-semibold text-slate-900">SGD {liveTotals.subtotal.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Total Discount</span>
                <span className="font-mono font-semibold text-slate-900">- SGD {liveTotals.totalDiscount.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Taxable Amount</span>
                <span className="font-mono font-semibold text-slate-900">SGD {liveTotals.taxableAmount.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>GST ({defaultGstRate}%)</span>
                <span className="font-mono font-semibold text-slate-900">SGD {liveTotals.totalTax.toFixed(2)}</span>
              </div>
              <div className="pt-1.5 border-t border-slate-200 flex justify-between font-bold text-emerald-800 text-sm">
                <span>Grand Total</span>
                <span className="font-mono">SGD {liveTotals.grandTotal.toFixed(2)}</span>
              </div>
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
              {createMutation.isPending
                ? 'Saving...'
                : editingQuotation
                ? 'Update Quotation'
                : 'Create Quotation'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Preview Quotation Modal */}
      <Modal
        isOpen={!!previewQuotation}
        onClose={() => setPreviewQuotation(null)}
        title={`Quotation Preview: ${previewQuotation?.quotationNumber || ''}`}
      >
        {previewQuotation && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-3 bg-slate-50 p-3 rounded-lg border border-slate-200">
              <div>
                <p className="text-slate-400">Customer</p>
                <p className="font-bold text-slate-900">{previewQuotation.customer?.companyName}</p>
              </div>
              <div>
                <p className="text-slate-400">Status</p>
                <StatusBadge status={previewQuotation.status} />
              </div>
              <div>
                <p className="text-slate-400">Payment Terms</p>
                <p className="font-semibold text-slate-800">{previewQuotation.paymentTerms}</p>
              </div>
              <div>
                <p className="text-slate-400">Delivery Terms</p>
                <p className="font-semibold text-slate-800">{previewQuotation.deliveryTerms}</p>
              </div>
            </div>

            <div className="border border-slate-200 rounded-lg divide-y divide-slate-100">
              {previewQuotation.items?.map((it, idx) => (
                <div key={idx} className="p-2.5 flex justify-between items-center">
                  <div>
                    <p className="font-semibold text-slate-900">{it.product?.name || it.sku}</p>
                    <p className="text-[10px] text-slate-500">
                      {it.quantity} {it.uom} × SGD {Number(it.unitPrice).toFixed(2)} (Disc: {it.discountPercent}%, GST: {it.taxRate}%)
                    </p>
                  </div>
                  <span className="font-bold text-slate-900">SGD {Number(it.lineTotal).toFixed(2)}</span>
                </div>
              ))}
            </div>

            <div className="bg-emerald-50 border border-emerald-200 p-3 rounded-lg space-y-1.5">
              <div className="flex justify-between text-slate-600">
                <span>Subtotal</span>
                <span className="font-mono font-semibold text-slate-900">SGD {Number(previewQuotation.subtotal || 0).toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Total Discount</span>
                <span className="font-mono font-semibold text-slate-900">- SGD {Number(previewQuotation.discountAmount || 0).toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Taxable Amount</span>
                <span className="font-mono font-semibold text-slate-900">
                  SGD {(Number(previewQuotation.subtotal || 0) - Number(previewQuotation.discountAmount || 0)).toFixed(2)}
                </span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>GST ({defaultGstRate}%)</span>
                <span className="font-mono font-semibold text-slate-900">SGD {Number(previewQuotation.taxAmount || 0).toFixed(2)}</span>
              </div>
              <div className="pt-1.5 border-t border-emerald-200 flex justify-between items-center">
                <span className="font-semibold text-emerald-900">Grand Total (incl. GST)</span>
                <span className="text-sm font-black font-mono text-emerald-800">
                  SGD {Number(previewQuotation.totalAmount || 0).toFixed(2)}
                </span>
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* Delete Quotation Confirmation Modal */}
      <Modal
        isOpen={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        title="Delete Quotation?"
      >
        <div className="space-y-4 text-xs">
          <p className="text-slate-600">
            Are you sure you want to delete quotation <strong>{deleteTarget?.quotationNumber}</strong>? This cannot be undone.
          </p>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setDeleteTarget(null)}
              className="px-4 py-2 border border-slate-200 rounded-lg text-slate-600 font-semibold"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={deleteMutation.isPending}
              onClick={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}
              className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-lg font-semibold"
            >
              {deleteMutation.isPending ? 'Deleting...' : 'Delete'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
