import React, { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { Invoice, SalesOrder } from '../../types';
import { StatusBadge, LoadingSpinner, EmptyState, Modal } from '../../components/common';
import { Receipt, Plus, Download, CreditCard, DollarSign, AlertCircle, CheckCircle2, ShieldCheck, X, Award, FileText, Eye, Pencil } from 'lucide-react';

export const InvoicesPage: React.FC = () => {
  const { user, hasPermission } = useAuth();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();

  const canViewInvoices = hasPermission(['invoices:generate', 'payments:verify', 'credit:approve']);
  const canViewPayments = hasPermission(['invoices:generate', 'payments:verify', 'credit:approve', 'config:manage']);
  const canViewCommissionConfig = hasPermission('commissions:approve');
  const canViewAudit = hasPermission('audit:view');

  const explicitSub = searchParams.get('sub');
  const defaultSub = canViewInvoices
    ? 'invoices'
    : canViewPayments
    ? 'payments'
    : canViewCommissionConfig
    ? 'commissions'
    : canViewAudit
    ? 'audit'
    : 'invoices';
  const activeSubTab = explicitSub || defaultSub;

  const isActiveSubTabAllowed =
    (activeSubTab === 'invoices' && canViewInvoices) ||
    (activeSubTab === 'payments' && canViewPayments) ||
    (activeSubTab === 'commissions' && canViewCommissionConfig) ||
    (activeSubTab === 'audit' && canViewAudit);

  const setActiveSubTab = (sub: string) => {
    const currentParams = new URLSearchParams(searchParams);
    if (sub === 'invoices') {
      currentParams.delete('sub');
    } else {
      currentParams.set('sub', sub);
    }
    setSearchParams(currentParams);
  };

  const [isGenerateOpen, setIsGenerateOpen] = useState(false);
  const [isPaymentOpen, setIsPaymentOpen] = useState(false);
  const [selectedInvoiceForPay, setSelectedInvoiceForPay] = useState<Invoice | null>(null);
  const [previewInvoice, setPreviewInvoice] = useState<Invoice | null>(null);
  const [editInvoiceTarget, setEditInvoiceTarget] = useState<Invoice | null>(null);
  const [editDueDate, setEditDueDate] = useState('');
  const [editBillingAddress, setEditBillingAddress] = useState('');
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Fetch configs for Payment Policies & Commission Config sub-modules
  const { data: configsData } = useQuery({
    queryKey: ['admin-configs-finance'],
    queryFn: async () => {
      try {
        const res: any = await api.get('/admin/configs');
        return res.data || {};
      } catch {
        return {};
      }
    },
    enabled: (activeSubTab === 'payments' && canViewPayments) || (activeSubTab === 'commissions' && canViewCommissionConfig),
  });

  const { data: companyTaxData } = useQuery({
    queryKey: ['company-tax-config'],
    queryFn: async () => (await api.get('/admin/company-config')) as any,
  });
  const companyGstRate = Number(companyTaxData?.data?.gstRate ?? 9);
  const companyCurrency = companyTaxData?.data?.defaultCurrency || 'SGD';

  // Fetch Audit Logs sub-module
  const { data: auditLogsData } = useQuery({
    queryKey: ['audit-logs-finance'],
    queryFn: async () => {
      try {
        const res: any = await api.get('/admin/audit-logs');
        return res.data || [];
      } catch {
        return [];
      }
    },
    enabled: activeSubTab === 'audit' && canViewAudit,
  });

  const updateConfigMutation = useMutation({
    mutationFn: async ({ section, payload }: { section: string; payload: any }) => {
      const res: any = await api.put(`/admin/configs/${section}`, payload);
      return res;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-configs-finance'] });
      queryClient.invalidateQueries({ queryKey: ['admin-configs'] });
      showToast('success', 'Finance policy configuration updated successfully.');
    },
    onError: (err: any) => {
      showToast('error', err.message || 'Failed to update configuration.');
    },
  });

  const showToast = React.useCallback((type: 'success' | 'error', message: string) => {
    setToast({ type, message });
    setTimeout(() => setToast(null), 4000);
  }, []);

  const handleDownloadInvoicePdf = async (inv: Invoice) => {
    try {
      setDownloadingId(inv.id);
      const res = await api.get(`/finance/invoices/${inv.id}/pdf`, { responseType: 'blob' });
      const blob = new Blob([res as any], { type: 'application/pdf' });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `Tax_Invoice_${inv.invoiceNumber}.pdf`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
    } catch (err: any) {
      console.error('Invoice download error:', err);
      const fallbackUrl = inv.pdfUrl || `/uploads/pdf/Tax_Invoice_${inv.invoiceNumber}.pdf`;
      const link = document.createElement('a');
      link.href = fallbackUrl;
      link.setAttribute('download', `Tax_Invoice_${inv.invoiceNumber}.pdf`);
      link.target = '_blank';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } finally {
      setDownloadingId(null);
    }
  };

  // Form states
  const [orderId, setOrderId] = useState('');
  const [dueDate, setDueDate] = useState('2026-12-15');

  const [paymentAmount, setPaymentAmount] = useState(0);
  const [paymentReference, setPaymentReference] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('Bank Transfer (NEFT/RTGS)');
  const [paymentNotes, setPaymentNotes] = useState('');

  // Fetch invoices
  const { data: invoices, isLoading } = useQuery({
    queryKey: ['invoices'],
    queryFn: async () => {
      const res: any = await api.get('/finance/invoices');
      return res.data as Invoice[];
    },
  });

  const targetOrderId = searchParams.get('orderId');

  // Fetch approved orders ready for invoicing
  const { data: approvedOrders } = useQuery({
    queryKey: ['approved-orders'],
    queryFn: async () => {
      const res: any = await api.get('/orders?status=SALES_APPROVED');
      return res.data as SalesOrder[];
    },
  });

  React.useEffect(() => {
    if (!targetOrderId || !approvedOrders?.length) return;
    const match = approvedOrders.find((o) => o.id === targetOrderId);
    if (match) {
      setOrderId(match.id);
      setIsGenerateOpen(true);
    }
  }, [targetOrderId, approvedOrders]);

  // Generate invoice mutation
  const generateMutation = useMutation({
    mutationFn: async (payload: any) => {
      const res: any = await api.post('/finance/invoices/generate', payload);
      return res;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['invoices'] });
      queryClient.invalidateQueries({ queryKey: ['approved-orders'] });
      queryClient.invalidateQueries({ queryKey: ['orders'] });
      setIsGenerateOpen(false);
    },
    onError: (err: any) => {
      showToast('error', err.message || 'Error generating invoice');
    },
  });

  // Edit invoice mutation
  const updateInvoiceMutation = useMutation({
    mutationFn: async ({ id, dueDate, billingAddress }: { id: string; dueDate: string; billingAddress: string }) =>
      api.put(`/finance/invoices/${id}`, { dueDate, billingAddress }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['invoices'] });
      setEditInvoiceTarget(null);
      showToast('success', 'Invoice updated successfully and PDF regenerated.');
    },
    onError: (err: any) => {
      showToast('error', err?.response?.data?.message || err.message || 'Failed to update invoice');
    },
  });

  // Record payment mutation
  const paymentMutation = useMutation({
    mutationFn: async (payload: any) => {
      const res: any = await api.post('/finance/payments/record', payload);
      return res;
    },
    onSuccess: (data: any) => {
      queryClient.invalidateQueries({ queryKey: ['invoices'] });
      queryClient.invalidateQueries({ queryKey: ['orders'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-stats'] });
      setIsPaymentOpen(false);
      setSelectedInvoiceForPay(null);
      if (data.data?.orderReleased) {
        showToast('success', 'Payment verified in full! Order has been RELEASED to Logistics for fulfillment.');
      } else {
        showToast('success', `Partial payment recorded. Outstanding balance: SGD ${Number(data.data?.outstandingAmount || 0).toLocaleString()}. Release held.`);
      }
    },
    onError: (err: any) => {
      showToast('error', err.message || 'Payment recording failed');
    },
  });

  const renderConfigEditor = (sectionKey: string, title: string) => {
    const sectionData = (configsData && configsData[sectionKey]) || {
      advancePaymentPercent: 30,
      creditPeriodDays: 30,
      autoReleaseThreshold: 100,
      strictPaymentClearance: true,
      requireSuperAdminSignoff: true,
      standardCommissionRate: 5.0,
      acceleratorCommissionRate: 8.0,
      minDealSizeThreshold: 10000,
      enablePerformanceTiering: true,
    };
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div>
            <h3 className="text-base font-bold text-slate-900">{title}</h3>
            <p className="text-xs text-slate-500 mt-0.5">Enterprise financial policies & operational threshold controls.</p>
          </div>
          <span className="text-xs px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 font-semibold border border-emerald-200">
            Active Singapore Enterprise Policy
          </span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {Object.entries(sectionData).map(([k, v]) => (
            <div key={k} className="p-3.5 bg-slate-50 rounded-lg border border-slate-200 flex items-center justify-between">
              <div>
                <div className="text-xs font-semibold text-slate-600 uppercase tracking-wider">{k}</div>
                <div className="text-sm font-bold text-slate-900 mt-0.5">{String(v)}</div>
              </div>
              {typeof v === 'boolean' ? (
                <button
                  type="button"
                  onClick={() => updateConfigMutation.mutate({ section: sectionKey, payload: { [k]: !v } })}
                  className={`px-3 py-1 rounded-md text-xs font-semibold shadow-xs ${
                    v ? 'bg-emerald-600 text-white' : 'bg-slate-300 text-slate-700'
                  }`}
                >
                  {v ? 'Enabled' : 'Disabled'}
                </button>
              ) : (
                <span className="text-xs font-semibold px-2 py-0.5 rounded bg-slate-200 text-slate-700">Value</span>
              )}
            </div>
          ))}
        </div>
      </div>
    );
  };

  const handleGenerateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!orderId) return;
    generateMutation.mutate({ orderId, dueDate });
  };

  const handlePaymentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedInvoiceForPay) return;
    paymentMutation.mutate({
      invoiceId: selectedInvoiceForPay.id,
      amount: Number(paymentAmount),
      paymentReference,
      paymentMethod,
      notes: paymentNotes,
    });
  };

  if (isLoading) return <LoadingSpinner text="Loading tax invoices & payments..." />;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800 uppercase tracking-wide">
              Finance Module
            </span>
            <h1 className="text-xl font-bold text-slate-900">Finance & Invoices</h1>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            IRAS-compliant Singapore GST ({companyGstRate}%) tax invoices, payment reconciliation ({companyCurrency}), commission controls, and audit logs.
          </p>
        </div>

        {activeSubTab === 'invoices' && canViewInvoices && (
          <button
            onClick={() => setIsGenerateOpen(true)}
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold transition-colors flex items-center shadow-sm"
          >
            <Plus className="w-4 h-4 mr-1.5" />
            <span>Generate Singapore GST Tax Invoice</span>
          </button>
        )}
      </div>

      {/* Sub-Module Tabs Header */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
        {canViewInvoices && (
          <button
            type="button"
            onClick={() => setActiveSubTab('invoices')}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-all ${
              activeSubTab === 'invoices'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200'
            }`}
          >
            <Receipt className="w-4 h-4" />
            <span>Invoices & Billing</span>
          </button>
        )}

        {canViewPayments && (
          <button
            type="button"
            onClick={() => setActiveSubTab('payments')}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-all ${
              activeSubTab === 'payments'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200'
            }`}
          >
            <CreditCard className="w-4 h-4" />
            <span>Payment Policies</span>
          </button>
        )}

        {canViewCommissionConfig && (
          <button
            type="button"
            onClick={() => setActiveSubTab('commissions')}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-all ${
              activeSubTab === 'commissions'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200'
            }`}
          >
            <Award className="w-4 h-4" />
            <span>Commission Config</span>
          </button>
        )}

        {canViewAudit && (
          <button
            type="button"
            onClick={() => setActiveSubTab('audit')}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-all ${
              activeSubTab === 'audit'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200'
            }`}
          >
            <FileText className="w-4 h-4" />
            <span>Reports & Audit Logs</span>
          </button>
        )}
      </div>

      {!isActiveSubTabAllowed && (
        <div className="bg-white rounded-xl border border-rose-200 p-8 text-center space-y-2 shadow-sm">
          <AlertCircle className="w-8 h-8 text-rose-500 mx-auto" />
          <h3 className="text-base font-bold text-slate-900">Access Restricted</h3>
          <p className="text-xs text-slate-600">
            Your current role (<strong>{(user?.role || '').replace(/_/g, ' ')}</strong>) is not authorized to access this Finance section.
          </p>
        </div>
      )}

      {/* 1. Invoices & Billing Sub-Module */}
      {activeSubTab === 'invoices' && canViewInvoices && (
        <>
          {/* Approved Orders Awaiting Invoice Generation */}
          {approvedOrders && approvedOrders.length > 0 && (
        <div className="bg-emerald-50/60 rounded-xl border border-emerald-200 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <h2 className="text-xs font-bold uppercase tracking-wider text-emerald-900">
                Approved Orders Awaiting Tax Invoice ({approvedOrders.length})
              </h2>
            </div>
            <span className="text-[11px] text-emerald-700 font-medium">
              Sales Ops approved • Ready for invoice generation
            </span>
          </div>

          <div className="bg-white rounded-lg border border-emerald-200 overflow-hidden shadow-2xs">
            <table className="w-full text-left text-xs">
              <thead className="bg-emerald-50/50 border-b border-emerald-100 text-slate-600 font-semibold">
                <tr>
                  <th className="py-2.5 px-3">Order Number</th>
                  <th className="py-2.5 px-3">Customer</th>
                  <th className="py-2.5 px-3">Sales Representative</th>
                  <th className="py-2.5 px-3">Order Value</th>
                  <th className="py-2.5 px-3">Payment Terms</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {approvedOrders.map((ord) => (
                  <tr key={ord.id} className="hover:bg-slate-50/50 transition-colors">
                    <td className="py-2.5 px-3 font-mono font-bold text-slate-900">{ord.orderNumber}</td>
                    <td className="py-2.5 px-3 font-semibold text-slate-800">{ord.customer?.companyName}</td>
                    <td className="py-2.5 px-3 text-slate-600">{ord.createdBy?.name || 'Sales Representative'}</td>
                    <td className="py-2.5 px-3 font-bold text-slate-900">SGD {Number(ord.totalAmount).toLocaleString()}</td>
                    <td className="py-2.5 px-3 text-slate-600">{ord.paymentTerms}</td>
                    <td className="py-2.5 px-3">
                      <StatusBadge status={ord.status} />
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <button
                        type="button"
                        disabled={generateMutation.isPending}
                        onClick={() => {
                          setOrderId(ord.id);
                          setIsGenerateOpen(true);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs shadow-sm transition-colors inline-flex items-center gap-1.5"
                      >
                        <Receipt className="w-3.5 h-3.5" />
                        <span>Generate Tax Invoice</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Invoices List */}
      {invoices?.length === 0 ? (
        <EmptyState
          title="No Invoices Yet"
          description="Invoices are generated from orders approved by Sales Operations."
          action={{ label: 'Generate Invoice', onClick: () => setIsGenerateOpen(true) }}
        />
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase font-semibold">
              <tr>
                <th className="py-3 px-4">Invoice No / Ref</th>
                <th className="py-3 px-4">Customer</th>
                <th className="py-3 px-4">Invoice Total</th>
                <th className="py-3 px-4">Paid Amount</th>
                <th className="py-3 px-4">Outstanding Balance</th>
                <th className="py-3 px-4">Payment Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {invoices?.map((inv) => (
                <tr key={inv.id} className="hover:bg-slate-50/50 transition-colors">
                  <td className="py-3 px-4 font-bold text-slate-900 font-mono">
                    <p>{inv.invoiceNumber}</p>
                    <span className="text-[10px] text-slate-400 font-normal">
                      Order: {inv.order?.orderNumber} • Due: {new Date(inv.dueDate).toLocaleDateString()}
                    </span>
                  </td>

                  <td className="py-3 px-4">
                    <p className="font-semibold text-slate-800">{inv.customer?.companyName}</p>
                    <p className="text-[10px] text-slate-400">UEN / GST: {inv.customer?.gstin || 'N/A'}</p>
                  </td>

                  <td className="py-3 px-4 font-bold text-slate-900">
                    SGD {Number(inv.totalAmount).toLocaleString()}
                  </td>

                  <td className="py-3 px-4 font-semibold text-emerald-700">
                    SGD {Number(inv.paidAmount).toLocaleString()}
                  </td>

                  <td className="py-3 px-4 font-bold text-rose-700">
                    SGD {Number(inv.outstandingAmount).toLocaleString()}
                  </td>

                  <td className="py-3 px-4">
                    <StatusBadge status={inv.paymentStatus} />
                  </td>

                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <div className="inline-flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => setPreviewInvoice(inv)}
                        className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-indigo-600 transition-colors"
                        title="Preview Invoice"
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setEditInvoiceTarget(inv);
                          setEditDueDate(inv.dueDate ? new Date(inv.dueDate).toISOString().slice(0, 10) : '2026-12-15');
                          setEditBillingAddress(inv.billingAddress || inv.customer?.billingAddress || 'Corporate Office');
                        }}
                        className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-blue-50 hover:text-blue-600 transition-colors"
                        title="Edit Invoice"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDownloadInvoicePdf(inv)}
                        disabled={downloadingId === inv.id}
                        className="inline-flex items-center px-2 py-1 rounded border border-slate-200 text-[11px] font-semibold text-slate-600 hover:bg-slate-50 transition-colors disabled:opacity-50"
                        title="Download Invoice PDF"
                      >
                        <Download className={`w-3 h-3 mr-1 ${downloadingId === inv.id ? 'animate-bounce text-emerald-600' : ''}`} />
                        <span>{downloadingId === inv.id ? 'Downloading...' : 'PDF'}</span>
                      </button>

                      {inv.paymentStatus !== 'PAID' && (
                        <button
                          onClick={() => {
                            setSelectedInvoiceForPay(inv);
                            setPaymentAmount(inv.outstandingAmount);
                            setPaymentReference(`UTR-${Math.floor(10000000 + Math.random() * 90000000)}`);
                            setIsPaymentOpen(true);
                          }}
                          className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold transition-colors"
                        >
                          Record Payment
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
        </>
      )}

      {/* 2. Payment Policies Sub-Module */}
      {activeSubTab === 'payments' && canViewPayments && (
        <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between pb-4 border-b border-slate-100">
            <div>
              <div className="flex items-center gap-2">
                <CreditCard className="w-5 h-5 text-emerald-600" />
                <h3 className="text-base font-bold text-slate-900">Payment Policies & Terms</h3>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Singapore corporate credit terms, mandatory advance deposits, and settlement tolerances.
              </p>
            </div>
            <span className="text-xs px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 font-semibold border border-emerald-200">
              Finance Enforced
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {Object.entries((configsData?.paymentPolicies || {
              creditTermDays: 30,
              advancePaymentPercentage: 100,
              allowCreditSales: true,
              gracePeriodDays: 7,
              currency: 'SGD',
              singaporeGstRate: '9%'
            })).map(([k, v]) => (
              <div key={k} className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 flex items-center justify-between">
                <div>
                  <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">{k}</div>
                  <div className="text-sm font-bold text-slate-900 mt-0.5">{String(v)}</div>
                </div>
                {typeof v === 'boolean' && (
                  <button
                    type="button"
                    onClick={() => updateConfigMutation.mutate({ section: 'paymentPolicies', payload: { [k]: !v } })}
                    className={`px-3 py-1 rounded text-xs font-semibold ${v ? 'bg-emerald-600 text-white' : 'bg-slate-300 text-slate-700'}`}
                  >
                    {v ? 'Active' : 'Disabled'}
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 3. Commission Configuration Sub-Module */}
      {activeSubTab === 'commissions' && canViewCommissionConfig && (
        <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between pb-4 border-b border-slate-100">
            <div>
              <div className="flex items-center gap-2">
                <Award className="w-5 h-5 text-indigo-600" />
                <h3 className="text-base font-bold text-slate-900">Commission Configuration & Accruals</h3>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Sales representative commission rates, milestone payout thresholds, and quota targets.
              </p>
            </div>
            <span className="text-xs px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-700 font-semibold border border-indigo-200">
              Incentive Matrix
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {Object.entries((configsData?.commission || {
              baseCommissionRate: '2.5%',
              targetOverachievementBonus: '1.0%',
              payoutOnDelivery: true,
              payoutCurrency: 'SGD'
            })).map(([k, v]) => (
              <div key={k} className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 flex items-center justify-between">
                <div>
                  <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">{k}</div>
                  <div className="text-sm font-bold text-slate-900 mt-0.5">{String(v)}</div>
                </div>
                {typeof v === 'boolean' && (
                  <button
                    type="button"
                    onClick={() => updateConfigMutation.mutate({ section: 'commission', payload: { [k]: !v } })}
                    className={`px-3 py-1 rounded text-xs font-semibold ${v ? 'bg-emerald-600 text-white' : 'bg-slate-300 text-slate-700'}`}
                  >
                    {v ? 'Active' : 'Disabled'}
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 4. Reports & Audit Logs Sub-Module */}
      {activeSubTab === 'audit' && canViewAudit && (
        <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between pb-4 border-b border-slate-100">
            <div>
              <div className="flex items-center gap-2">
                <FileText className="w-5 h-5 text-slate-700" />
                <h3 className="text-base font-bold text-slate-900">Reports & Finance Audit Logs</h3>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Immutable trace of financial transactions, tax invoicing, payment verifications, and compliance changes.
              </p>
            </div>
            <span className="text-xs px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 font-semibold border border-slate-200">
              Audit Trail
            </span>
          </div>

          <div className="space-y-2 max-h-96 overflow-y-auto">
            {auditLogsData && auditLogsData.length > 0 ? (
              auditLogsData.map((log: any) => (
                <div
                  key={log.id}
                  className="p-3 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between text-xs"
                >
                  <div>
                    <span className="font-semibold text-slate-900">{log.action}</span>
                    <span className="mx-2 text-slate-400">•</span>
                    <span className="text-slate-600 font-mono">
                      {log.entityType} ({log.entityId})
                    </span>
                  </div>
                  <div className="text-slate-500 font-medium">
                    {log.user?.email || 'System'} • {new Date(log.createdAt).toLocaleString()}
                  </div>
                </div>
              ))
            ) : (
              <p className="text-xs text-slate-400 italic py-4 text-center">No audit logs recorded for this period.</p>
            )}
          </div>
        </div>
      )}

      {/* Generate Invoice Modal */}
      <Modal isOpen={isGenerateOpen} onClose={() => setIsGenerateOpen(false)} title={`Generate Singapore GST (${companyGstRate}%) Tax Invoice`}>
        <form onSubmit={handleGenerateSubmit} className="space-y-4">
          <p className="text-xs text-slate-600">
            Select an approved sales order. The system will calculate Singapore GST @ {companyGstRate}%, itemize goods and tax amounts, and generate the official IRAS-compliant downloadable tax invoice PDF.
          </p>

          <div>
            <label className="block text-xs font-semibold text-slate-700">Approved Sales Order *</label>
            <select
              required
              value={orderId}
              onChange={(e) => setOrderId(e.target.value)}
              className="mt-1 w-full text-xs p-2.5 rounded-lg border border-slate-300 focus:outline-none focus:border-emerald-500"
            >
              <option value="">-- Choose Approved Order --</option>
              {approvedOrders?.map((ord) => (
                <option key={ord.id} value={ord.id}>
                  {ord.orderNumber} - {ord.customer?.companyName} (SGD {Number(ord.totalAmount).toLocaleString()})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">Payment Due Date *</label>
            <input
              type="date"
              required
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="mt-1 w-full text-xs p-2.5 rounded-lg border border-slate-300"
            />
          </div>

          <div className="pt-3 border-t border-slate-100 flex justify-end space-x-2">
            <button
              type="button"
              onClick={() => setIsGenerateOpen(false)}
              className="px-4 py-2 border border-slate-200 text-xs font-semibold rounded-lg text-slate-600 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={generateMutation.isPending || !orderId}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg transition-colors disabled:opacity-50"
            >
              {generateMutation.isPending ? 'Generating PDF...' : 'Issue Invoice'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Record Payment Modal */}
      <Modal
        isOpen={isPaymentOpen}
        onClose={() => setIsPaymentOpen(false)}
        title={`Record Payment for ${selectedInvoiceForPay?.invoiceNumber}`}
      >
        {selectedInvoiceForPay && (
          <form onSubmit={handlePaymentSubmit} className="space-y-4 text-xs">
            <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
              <div className="flex justify-between font-bold text-slate-800">
                <span>Invoice Total: SGD {Number(selectedInvoiceForPay.totalAmount).toLocaleString()}</span>
                <span>Outstanding: SGD {Number(selectedInvoiceForPay.outstandingAmount).toLocaleString()}</span>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">Payment Amount (SGD) *</label>
              <input
                type="number"
                step="0.01"
                required
                max={selectedInvoiceForPay.outstandingAmount}
                value={paymentAmount}
                onChange={(e) => setPaymentAmount(Number(e.target.value))}
                className="mt-1 w-full text-xs p-2.5 rounded-lg border border-slate-300 focus:outline-none focus:border-emerald-500 font-bold"
              />
              <span className="text-[10px] text-slate-400 mt-1 block">
                Enter full amount for release clearance, or partial amount for installment.
              </span>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">Payment Reference / UTR Number *</label>
              <input
                type="text"
                required
                value={paymentReference}
                onChange={(e) => setPaymentReference(e.target.value)}
                className="mt-1 w-full text-xs p-2.5 rounded-lg border border-slate-300 font-mono uppercase"
                placeholder="e.g. DBS-FAST-99887766"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">Payment Mode</label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                className="mt-1 w-full text-xs p-2.5 rounded-lg border border-slate-300"
              >
                <option value="DBS / OCBC / UOB FAST (Singapore)">DBS / OCBC / UOB FAST (Singapore)</option>
                <option value="PayNow Corporate (Singapore UEN)">PayNow Corporate (Singapore UEN)</option>
                <option value="Interbank GIRO (Singapore)">Interbank GIRO (Singapore)</option>
                <option value="Letter of Credit (LC)">Letter of Credit (LC)</option>
                <option value="Cheque / Cashier's Order">Cheque / Cashier's Order</option>
              </select>
            </div>

            <div className="pt-3 border-t border-slate-100 flex justify-end space-x-2">
              <button
                type="button"
                onClick={() => setIsPaymentOpen(false)}
                className="px-4 py-2 border border-slate-200 text-xs font-semibold rounded-lg text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={paymentMutation.isPending || paymentAmount <= 0}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg transition-colors"
              >
                {paymentMutation.isPending ? 'Verifying...' : 'Confirm & Reconcile Payment'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Preview Invoice Modal */}
      <Modal
        isOpen={!!previewInvoice}
        onClose={() => setPreviewInvoice(null)}
        title={`Invoice Preview: ${previewInvoice?.invoiceNumber || ''}`}
      >
        {previewInvoice && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-3 bg-slate-50 p-3 rounded-lg border border-slate-200">
              <div>
                <p className="text-slate-400">Billed To</p>
                <p className="font-bold text-slate-900">{previewInvoice.customer?.companyName}</p>
                <p className="text-[10px] text-slate-500">UEN / GST: {previewInvoice.customer?.gstin || 'N/A'}</p>
              </div>
              <div>
                <p className="text-slate-400">Payment Status</p>
                <StatusBadge status={previewInvoice.paymentStatus} />
                <p className="text-[10px] text-slate-500 mt-1">
                  Due: {new Date(previewInvoice.dueDate).toLocaleDateString()}
                </p>
              </div>
              <div className="col-span-2">
                <p className="text-slate-400">Billing Address</p>
                <p className="text-slate-800">{previewInvoice.billingAddress}</p>
              </div>
            </div>

            <div className="border border-slate-200 rounded-lg divide-y divide-slate-100">
              {previewInvoice.lines?.map((l: any, idx: number) => (
                <div key={idx} className="p-2.5 flex justify-between items-center">
                  <div>
                    <p className="font-semibold text-slate-900">{l.description}</p>
                    <p className="text-[10px] text-slate-500">
                      Qty: {l.quantity} × SGD {Number(l.unitPrice).toFixed(2)} (GST: {l.taxRate}%)
                    </p>
                  </div>
                  <span className="font-bold text-slate-900">SGD {Number(l.totalAmount).toFixed(2)}</span>
                </div>
              ))}
            </div>

            <div className="bg-slate-50 border border-slate-200 p-3 rounded-lg space-y-1">
              <div className="flex justify-between text-slate-600">
                <span>Subtotal</span>
                <span className="font-mono">SGD {Number(previewInvoice.subtotal || 0).toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Discount</span>
                <span className="font-mono">- SGD {Number((previewInvoice as any).discountAmount || 0).toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Taxable Amount</span>
                <span className="font-mono">
                  SGD {(Number(previewInvoice.subtotal || 0) - Number((previewInvoice as any).discountAmount || 0)).toFixed(2)}
                </span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Singapore GST ({companyGstRate}%)</span>
                <span className="font-mono">SGD {Number(previewInvoice.taxAmount || 0).toFixed(2)}</span>
              </div>
              <div className="flex justify-between font-bold text-slate-900 pt-1 border-t border-slate-200">
                <span>Total Invoice</span>
                <span className="font-mono">SGD {Number(previewInvoice.totalAmount || 0).toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-emerald-700 font-semibold">
                <span>Amount Paid</span>
                <span className="font-mono">SGD {Number(previewInvoice.paidAmount || 0).toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-rose-700 font-bold">
                <span>Balance Due</span>
                <span className="font-mono">SGD {Number(previewInvoice.outstandingAmount || 0).toFixed(2)}</span>
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* Edit Invoice Modal */}
      <Modal
        isOpen={!!editInvoiceTarget}
        onClose={() => setEditInvoiceTarget(null)}
        title={`Edit Invoice: ${editInvoiceTarget?.invoiceNumber || ''}`}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!editInvoiceTarget) return;
            updateInvoiceMutation.mutate({
              id: editInvoiceTarget.id,
              dueDate: editDueDate,
              billingAddress: editBillingAddress,
            });
          }}
          className="space-y-4 text-xs"
        >
          <div>
            <label className="block font-semibold text-slate-700">Payment Due Date *</label>
            <input
              type="date"
              required
              value={editDueDate}
              onChange={(e) => setEditDueDate(e.target.value)}
              className="mt-1 w-full p-2.5 rounded-lg border border-slate-300"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700">Billing Address *</label>
            <textarea
              rows={2}
              required
              value={editBillingAddress}
              onChange={(e) => setEditBillingAddress(e.target.value)}
              className="mt-1 w-full p-2.5 rounded-lg border border-slate-300"
            />
          </div>
          <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditInvoiceTarget(null)}
              className="px-4 py-2 border border-slate-200 rounded-lg text-slate-600 font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={updateInvoiceMutation.isPending}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-semibold"
            >
              {updateInvoiceMutation.isPending ? 'Saving...' : 'Save Changes'}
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
