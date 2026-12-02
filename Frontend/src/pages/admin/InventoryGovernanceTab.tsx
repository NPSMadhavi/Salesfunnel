import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../../services/api';
import {
  Boxes,
  Package,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Shield,
  Sliders,
  Plus,
  Eye,
  FileText,
  ArrowLeftRight,
  ClipboardCheck,
} from 'lucide-react';

type ApprovalSubTab = 'PO' | 'GRN' | 'ADJUSTMENTS' | 'TRANSFERS' | 'EXCEPTIONS';

export const InventoryGovernanceTab: React.FC = () => {
  const queryClient = useQueryClient();
  const [subTab, setSubTab] = useState<ApprovalSubTab>('PO');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [detailModal, setDetailModal] = useState<any | null>(null);
  const [reviewTarget, setReviewTarget] = useState<{
    kind: 'PO' | 'GRN' | 'ADJ' | 'TRF';
    id: string;
    label: string;
    decision: 'APPROVED' | 'REJECTED';
  } | null>(null);
  const [reviewRemarks, setReviewRemarks] = useState('');
  const [showAdjModal, setShowAdjModal] = useState(false);
  const [adjForm, setAdjForm] = useState({
    warehouseId: '',
    productId: '',
    adjustmentType: 'PHYSICAL_CORRECTION',
    direction: 'INCREASE',
    quantity: 1,
    reason: '',
    notes: '',
  });

  const { data: dashRes } = useQuery({
    queryKey: ['inv-gov-dashboard'],
    queryFn: async () => (await api.get('/inventory-governance/dashboard')) as any,
  });
  const dash = dashRes?.data || {};

  const { data: policyRes } = useQuery({
    queryKey: ['inv-gov-policy'],
    queryFn: async () => (await api.get('/inventory-governance/policy')) as any,
  });
  const policy = policyRes?.data || {};

  const { data: approvalsRes } = useQuery({
    queryKey: ['inv-gov-approvals'],
    queryFn: async () => (await api.get('/inventory-governance/approvals')) as any,
  });
  const approvals = approvalsRes?.data || {
    purchaseOrders: [],
    goodsReceipts: [],
    stockAdjustments: [],
    warehouseTransfers: [],
    exceptions: [],
  };

  const { data: warehousesRes } = useQuery({
    queryKey: ['admin-warehouses-list'],
    queryFn: async () => (await api.get('/warehouses')) as any,
  });
  const warehouses = warehousesRes?.data || [];

  const { data: productsRes } = useQuery({
    queryKey: ['admin-products-list'],
    queryFn: async () => (await api.get('/products')) as any,
  });
  const products = productsRes?.data || [];

  const { data: auditRes } = useQuery({
    queryKey: ['admin-audit-logs'],
    queryFn: async () => (await api.get('/admin/audit-logs')) as any,
  });
  const inventoryAudits = (auditRes?.data || []).filter((l: any) =>
    ['InventoryPolicy', 'StockAdjustment', 'GoodsReceipt', 'PurchaseOrder', 'StockTransfer', 'SALES_ORDER'].includes(l.entity) ||
    String(l.action).includes('INVENTORY') ||
    String(l.action).includes('GRN') ||
    String(l.action).includes('PURCHASE_ORDER') ||
    String(l.action).includes('STOCK')
  );

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['inv-gov-dashboard'] });
    queryClient.invalidateQueries({ queryKey: ['inv-gov-policy'] });
    queryClient.invalidateQueries({ queryKey: ['inv-gov-approvals'] });
    queryClient.invalidateQueries({ queryKey: ['admin-audit-logs'] });
    queryClient.invalidateQueries({ queryKey: ['admin-products-list'] });
    queryClient.invalidateQueries({ queryKey: ['inventory-overview'] });
    queryClient.invalidateQueries({ queryKey: ['products'] });
    queryClient.invalidateQueries({ queryKey: ['my-assigned-products'] });
  };

  const updatePolicyMutation = useMutation({
    mutationFn: async (payload: any) => api.put('/inventory-governance/policy', payload),
    onSuccess: (res: any) => {
      invalidateAll();
      setFeedback({ type: 'success', message: res?.message || 'Inventory policy saved to PostgreSQL.' });
    },
    onError: (err: any) => {
      setFeedback({ type: 'error', message: err?.response?.data?.message || 'Failed to update policy.' });
    },
  });

  const reviewMutation = useMutation({
    mutationFn: async ({
      kind,
      id,
      decision,
      remarks,
    }: {
      kind: 'PO' | 'GRN' | 'ADJ' | 'TRF';
      id: string;
      decision: 'APPROVED' | 'REJECTED';
      remarks: string;
    }) => {
      const pathMap = {
        PO: `/inventory-governance/purchase-orders/${id}/review`,
        GRN: `/inventory-governance/grn/${id}/review`,
        ADJ: `/inventory-governance/adjustments/${id}/review`,
        TRF: `/inventory-governance/transfers/${id}/review`,
      };
      return api.patch(pathMap[kind], { decision, remarks });
    },
    onSuccess: (res: any) => {
      invalidateAll();
      setReviewTarget(null);
      setReviewRemarks('');
      setFeedback({ type: 'success', message: res?.message || 'Review decision recorded.' });
    },
    onError: (err: any) => {
      setFeedback({ type: 'error', message: err?.response?.data?.message || 'Review action failed.' });
    },
  });

  const createAdjMutation = useMutation({
    mutationFn: async (payload: any) => api.post('/inventory-governance/adjustments', payload),
    onSuccess: (res: any) => {
      invalidateAll();
      setShowAdjModal(false);
      setAdjForm({
        warehouseId: '',
        productId: '',
        adjustmentType: 'PHYSICAL_CORRECTION',
        direction: 'INCREASE',
        quantity: 1,
        reason: '',
        notes: '',
      });
      setFeedback({ type: 'success', message: res?.message || 'Stock adjustment submitted.' });
    },
    onError: (err: any) => {
      setFeedback({ type: 'error', message: err?.response?.data?.message || 'Failed to submit stock adjustment.' });
    },
  });

  const kpiCards = [
    { label: 'Total Warehouses', value: dash.totalWarehouses ?? 0, tone: 'slate' },
    { label: 'Total Products', value: dash.totalProducts ?? 0, tone: 'slate' },
    { label: 'Total Physical Stock', value: `${Number(dash.totalPhysicalStock ?? 0).toLocaleString()} KG`, tone: 'indigo' },
    { label: 'Total Reserved Stock', value: `${Number(dash.totalReservedStock ?? 0).toLocaleString()} KG`, tone: 'amber' },
    { label: 'Total Available Stock', value: `${Number(dash.totalAvailableStock ?? 0).toLocaleString()} KG`, tone: 'emerald' },
    { label: 'Below Reorder Level', value: dash.productsBelowReorderLevel ?? 0, tone: 'rose' },
    { label: 'Shortage Requests', value: dash.stockShortageRequests ?? 0, tone: 'amber' },
    { label: 'Pending Approvals', value: dash.pendingInventoryApprovals ?? 0, tone: 'purple' },
    { label: 'Pending Adjustments', value: dash.pendingStockAdjustments ?? 0, tone: 'amber' },
    { label: 'Pending Transfers', value: dash.pendingWarehouseTransfers ?? 0, tone: 'indigo' },
  ];

  const statusBadge = (st: string) => {
    const s = String(st || '').toUpperCase();
    const cls =
      s === 'APPROVED' || s === 'FULLY_RECEIVED' || s === 'RECEIVED'
        ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
        : s === 'PENDING_APPROVAL' || s === 'PENDING' || s === 'PO_CREATED'
        ? 'bg-amber-100 text-amber-800 border-amber-200'
        : 'bg-rose-100 text-rose-800 border-rose-200';
    return <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${cls}`}>{s}</span>;
  };

  return (
    <div className="space-y-6">
      {/* Header & Summary Cards */}
      <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-indigo-50 text-indigo-700">
              <Boxes className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900">Inventory Governance & Controls</h2>
              <p className="text-xs text-slate-500">
                Centralized Super Admin oversight for stock levels, PO/GRN/Adjustment/Transfer approvals, policies, and immutable audit logs.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowAdjModal(true)}
            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 shadow-sm"
          >
            <Plus className="w-4 h-4" />
            Stock Adjustment / Override
          </button>
        </div>

        {feedback && (
          <div
            className={`mt-4 px-4 py-3 rounded-lg text-xs font-medium border ${
              feedback.type === 'success'
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                : 'bg-red-50 text-red-800 border-red-200'
            }`}
          >
            {feedback.message}
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 mt-5">
          {kpiCards.map((c) => (
            <div key={c.label} className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">{c.label}</div>
              <div className="text-xl font-bold text-slate-900 mt-1">{c.value}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Super Admin Approval Action Center */}
      <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2">
            <ClipboardCheck className="w-5 h-5 text-emerald-600" />
            <h3 className="text-base font-bold text-slate-900">Super Admin Approval Action Center</h3>
          </div>
          <div className="flex flex-wrap gap-1.5 bg-slate-100 p-1 rounded-lg">
            {(
              [
                { id: 'PO', label: `Purchase Orders (${dash.pendingPoApprovals ?? 0})` },
                { id: 'GRN', label: `GRN Approvals (${dash.pendingGrnApprovals ?? 0})` },
                { id: 'ADJUSTMENTS', label: `Stock Adjustments (${dash.pendingStockAdjustments ?? 0})` },
                { id: 'TRANSFERS', label: `Warehouse Transfers (${dash.pendingWarehouseTransfers ?? 0})` },
                { id: 'EXCEPTIONS', label: `Exceptions / Shortages (${approvals.exceptions?.length ?? 0})` },
              ] as { id: ApprovalSubTab; label: string }[]
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${
                  subTab === t.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto border border-slate-200 rounded-xl">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase font-semibold">
              <tr>
                <th className="px-3 py-2.5">Request ID</th>
                <th className="px-3 py-2.5">Type</th>
                <th className="px-3 py-2.5">Product / SKU</th>
                <th className="px-3 py-2.5">Warehouse / Supplier</th>
                <th className="px-3 py-2.5 text-right">Qty / Value</th>
                <th className="px-3 py-2.5">Date</th>
                <th className="px-3 py-2.5">Status</th>
                <th className="px-3 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {subTab === 'PO' &&
                (approvals.purchaseOrders || []).map((po: any) => {
                  const line = po.lines?.[0];
                  const qty = po.lines?.reduce((s: number, l: any) => s + Number(l.quantity), 0) || 0;
                  return (
                    <tr key={po.id} className="hover:bg-slate-50">
                      <td className="px-3 py-2.5 font-mono font-semibold text-slate-900">{po.poNumber}</td>
                      <td className="px-3 py-2.5">Purchase Order</td>
                      <td className="px-3 py-2.5">{line?.product ? `${line.product.name} (${line.product.sku})` : '—'}</td>
                      <td className="px-3 py-2.5">{po.supplier?.supplierName || '—'}</td>
                      <td className="px-3 py-2.5 text-right font-mono">
                        {qty} • SGD {Number(po.totalAmount).toFixed(2)}
                      </td>
                      <td className="px-3 py-2.5">{new Date(po.createdAt).toLocaleDateString('en-SG')}</td>
                      <td className="px-3 py-2.5">{statusBadge(po.status)}</td>
                      <td className="px-3 py-2.5 text-right space-x-1.5">
                        <button type="button" onClick={() => setDetailModal(po)} className="text-slate-600 hover:text-slate-900">
                          <Eye className="w-3.5 h-3.5 inline" />
                        </button>
                        {po.status === 'PENDING_APPROVAL' && (
                          <>
                            <button
                              type="button"
                              onClick={() => setReviewTarget({ kind: 'PO', id: po.id, label: po.poNumber, decision: 'APPROVED' })}
                              className="px-2 py-1 rounded bg-emerald-600 text-white font-semibold"
                            >
                              Approve
                            </button>
                            <button
                              type="button"
                              onClick={() => setReviewTarget({ kind: 'PO', id: po.id, label: po.poNumber, decision: 'REJECTED' })}
                              className="px-2 py-1 rounded bg-rose-600 text-white font-semibold"
                            >
                              Reject
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  );
                })}

              {subTab === 'GRN' &&
                (approvals.goodsReceipts || []).map((g: any) => {
                  const line = g.purchaseOrder?.lines?.[0];
                  return (
                    <tr key={g.id} className="hover:bg-slate-50">
                      <td className="px-3 py-2.5 font-mono font-semibold text-slate-900">{g.grnNumber}</td>
                      <td className="px-3 py-2.5">GRN ({g.purchaseOrder?.poNumber})</td>
                      <td className="px-3 py-2.5">{line?.product ? `${line.product.name} (${line.product.sku})` : '—'}</td>
                      <td className="px-3 py-2.5">{g.warehouse?.name || '—'}</td>
                      <td className="px-3 py-2.5 text-right font-mono">
                        Recv: {Number(g.receivedQuantity)} / Rej: {Number(g.rejectedQuantity)}
                      </td>
                      <td className="px-3 py-2.5">{new Date(g.createdAt).toLocaleDateString('en-SG')}</td>
                      <td className="px-3 py-2.5">{statusBadge(g.status)}</td>
                      <td className="px-3 py-2.5 text-right space-x-1.5">
                        <button type="button" onClick={() => setDetailModal(g)} className="text-slate-600 hover:text-slate-900">
                          <Eye className="w-3.5 h-3.5 inline" />
                        </button>
                        {g.status === 'PENDING_APPROVAL' && (
                          <>
                            <button
                              type="button"
                              onClick={() => setReviewTarget({ kind: 'GRN', id: g.id, label: g.grnNumber, decision: 'APPROVED' })}
                              className="px-2 py-1 rounded bg-emerald-600 text-white font-semibold"
                            >
                              Approve
                            </button>
                            <button
                              type="button"
                              onClick={() => setReviewTarget({ kind: 'GRN', id: g.id, label: g.grnNumber, decision: 'REJECTED' })}
                              className="px-2 py-1 rounded bg-rose-600 text-white font-semibold"
                            >
                              Reject
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  );
                })}

              {subTab === 'ADJUSTMENTS' &&
                (approvals.stockAdjustments || []).map((a: any) => (
                  <tr key={a.id} className="hover:bg-slate-50">
                    <td className="px-3 py-2.5 font-mono font-semibold text-slate-900">{a.adjustmentNumber}</td>
                    <td className="px-3 py-2.5">{a.adjustmentType} ({a.direction})</td>
                    <td className="px-3 py-2.5">{a.product ? `${a.product.name} (${a.product.sku})` : '—'}</td>
                    <td className="px-3 py-2.5">{a.warehouse?.name || '—'}</td>
                    <td className="px-3 py-2.5 text-right font-mono">{Number(a.quantity)} {a.product?.uom}</td>
                    <td className="px-3 py-2.5">{new Date(a.createdAt).toLocaleDateString('en-SG')}</td>
                    <td className="px-3 py-2.5">{statusBadge(a.status)}</td>
                    <td className="px-3 py-2.5 text-right space-x-1.5">
                      <button type="button" onClick={() => setDetailModal(a)} className="text-slate-600 hover:text-slate-900">
                        <Eye className="w-3.5 h-3.5 inline" />
                      </button>
                      {a.status === 'PENDING_APPROVAL' && (
                        <>
                          <button
                            type="button"
                            onClick={() => setReviewTarget({ kind: 'ADJ', id: a.id, label: a.adjustmentNumber, decision: 'APPROVED' })}
                            className="px-2 py-1 rounded bg-emerald-600 text-white font-semibold"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => setReviewTarget({ kind: 'ADJ', id: a.id, label: a.adjustmentNumber, decision: 'REJECTED' })}
                            className="px-2 py-1 rounded bg-rose-600 text-white font-semibold"
                          >
                            Reject
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}

              {subTab === 'TRANSFERS' &&
                (approvals.warehouseTransfers || []).map((t: any) => (
                  <tr key={t.id} className="hover:bg-slate-50">
                    <td className="px-3 py-2.5 font-mono font-semibold text-slate-900">{t.transferNumber}</td>
                    <td className="px-3 py-2.5">Transfer</td>
                    <td className="px-3 py-2.5">{t.product ? `${t.product.name} (${t.product.sku})` : '—'}</td>
                    <td className="px-3 py-2.5">{t.sourceWarehouse?.code} → {t.destinationWarehouse?.code}</td>
                    <td className="px-3 py-2.5 text-right font-mono">{Number(t.quantity)}</td>
                    <td className="px-3 py-2.5">{new Date(t.createdAt).toLocaleDateString('en-SG')}</td>
                    <td className="px-3 py-2.5">{statusBadge(t.status)}</td>
                    <td className="px-3 py-2.5 text-right space-x-1.5">
                      <button type="button" onClick={() => setDetailModal(t)} className="text-slate-600 hover:text-slate-900">
                        <Eye className="w-3.5 h-3.5 inline" />
                      </button>
                      {t.status === 'PENDING_APPROVAL' && (
                        <>
                          <button
                            type="button"
                            onClick={() => setReviewTarget({ kind: 'TRF', id: t.id, label: t.transferNumber, decision: 'APPROVED' })}
                            className="px-2 py-1 rounded bg-emerald-600 text-white font-semibold"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => setReviewTarget({ kind: 'TRF', id: t.id, label: t.transferNumber, decision: 'REJECTED' })}
                            className="px-2 py-1 rounded bg-rose-600 text-white font-semibold"
                          >
                            Reject
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}

              {subTab === 'EXCEPTIONS' &&
                (approvals.exceptions || []).map((pr: any) => (
                  <tr key={pr.id} className="hover:bg-slate-50">
                    <td className="px-3 py-2.5 font-mono font-semibold text-slate-900">{pr.requestNumber}</td>
                    <td className="px-3 py-2.5">Shortage ({pr.priority})</td>
                    <td className="px-3 py-2.5">{pr.product ? `${pr.product.name} (${pr.product.sku})` : '—'}</td>
                    <td className="px-3 py-2.5">{pr.order?.orderNumber || 'General'}</td>
                    <td className="px-3 py-2.5 text-right font-mono">{Number(pr.requiredQuantity)} {pr.product?.uom}</td>
                    <td className="px-3 py-2.5">{new Date(pr.createdAt).toLocaleDateString('en-SG')}</td>
                    <td className="px-3 py-2.5">{statusBadge(pr.status)}</td>
                    <td className="px-3 py-2.5 text-right">
                      <button type="button" onClick={() => setDetailModal(pr)} className="text-slate-600 hover:text-slate-900">
                        <Eye className="w-3.5 h-3.5 inline" />
                      </button>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Centralized Inventory Policies (PostgreSQL-persisted) */}
      <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
        <div className="flex items-center gap-2 mb-4 pb-3 border-b border-slate-100">
          <Sliders className="w-5 h-5 text-indigo-600" />
          <div>
            <h3 className="text-base font-bold text-slate-900">Centralized Inventory Policies</h3>
                </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {[
            { key: 'requirePoApproval', label: 'Require Super Admin Approval for POs' },
            { key: 'requireGrnApproval', label: 'Require Super Admin Approval for GRNs' },
            { key: 'requireAdjustmentApproval', label: 'Require Super Admin Approval for Adjustments' },
            { key: 'requireTransferApproval', label: 'Require Super Admin Approval for Transfers' },
            { key: 'allowNegativeInventory', label: 'Allow Negative Inventory' },
            { key: 'requireAllocationBeforeShipment', label: 'Mandatory Stock Allocation Before Shipment' },
            { key: 'enableLowStockAlerts', label: 'Enable Low-Stock Alerts' },
            { key: 'enableDiscrepancyAlerts', label: 'Enable Discrepancy Alerts' },
          ].map((item) => {
            const val = Boolean(policy[item.key]);
            return (
              <div key={item.key} className="p-3 rounded-lg border border-slate-200 bg-slate-50 flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-800">{item.label}</span>
                <button
                  type="button"
                  onClick={() => updatePolicyMutation.mutate({ [item.key]: !val })}
                  className={`px-3 py-1 rounded text-xs font-bold ${
                    val ? 'bg-emerald-600 text-white' : 'bg-slate-300 text-slate-700'
                  }`}
                >
                  {val ? 'Enabled' : 'Disabled'}
                </button>
              </div>
            );
          })}

          {[
            { key: 'poApprovalThreshold', label: 'PO Approval Threshold (SGD)' },
            { key: 'defaultReorderLevel', label: 'Default Reorder Level (KG)' },
            { key: 'defaultMinStockLevel', label: 'Default Minimum Stock Level (KG)' },
          ].map((num) => (
            <div key={num.key} className="p-3 rounded-lg border border-slate-200 bg-slate-50 flex items-center justify-between gap-2">
              <div>
                <div className="text-[11px] font-medium text-slate-500">{num.label}</div>
                <div className="text-sm font-bold text-slate-900">{Number(policy[num.key] ?? 0)}</div>
              </div>
              <button
                type="button"
                onClick={() => {
                  const nextVal = window.prompt(`Update ${num.label}:`, String(policy[num.key] ?? 0));
                  if (nextVal !== null && !Number.isNaN(Number(nextVal))) {
                    updatePolicyMutation.mutate({ [num.key]: Number(nextVal) });
                  }
                }}
                className="text-xs font-semibold text-indigo-600 hover:underline"
              >
                Edit
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Immutable Inventory Audit Trail */}
      <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
        <div className="flex items-center gap-2 mb-3">
          <FileText className="w-4 h-4 text-slate-700" />
          <h3 className="text-sm font-bold text-slate-900">Immutable Inventory & Governance Audit Trail</h3>
        </div>
        <div className="max-h-64 overflow-y-auto divide-y divide-slate-100 text-xs">
          {inventoryAudits.slice(0, 25).map((log: any) => (
            <div key={log.id} className="py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
              <div>
                <span className="font-bold text-slate-900">{log.action}</span>{' '}
                <span className="text-slate-500">({log.entity})</span>{' '}
                <span className="text-slate-600">by {log.user?.name || log.userEmail || 'System'}</span>
              </div>
              <div className="text-[11px] text-slate-400 font-mono">{new Date(log.createdAt).toLocaleString('en-SG')}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Review Decision Modal */}
      {reviewTarget && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl max-w-md w-full p-5 space-y-4 shadow-xl">
            <h4 className="text-base font-bold text-slate-900">
              {reviewTarget.decision === 'APPROVED' ? 'Approve' : 'Reject'} {reviewTarget.label}
            </h4>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Remarks {reviewTarget.decision === 'REJECTED' ? '(Required)' : '(Optional)'}
              </label>
              <textarea
                rows={3}
                value={reviewRemarks}
                onChange={(e) => setReviewRemarks(e.target.value)}
                placeholder="Enter approval or rejection remarks..."
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setReviewTarget(null);
                  setReviewRemarks('');
                }}
                className="px-4 py-2 border border-slate-300 rounded-lg text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={reviewMutation.isPending || (reviewTarget.decision === 'REJECTED' && reviewRemarks.trim().length < 2)}
                onClick={() =>
                  reviewMutation.mutate({
                    kind: reviewTarget.kind,
                    id: reviewTarget.id,
                    decision: reviewTarget.decision,
                    remarks: reviewRemarks.trim(),
                  })
                }
                className={`px-4 py-2 text-white rounded-lg text-xs font-semibold disabled:opacity-50 ${
                  reviewTarget.decision === 'APPROVED' ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-rose-600 hover:bg-rose-700'
                }`}
              >
                Confirm {reviewTarget.decision === 'APPROVED' ? 'Approval' : 'Rejection'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Stock Adjustment Modal */}
      {showAdjModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              createAdjMutation.mutate(adjForm);
            }}
            className="bg-white rounded-xl max-w-lg w-full p-5 space-y-4 shadow-xl"
          >
            <h4 className="text-base font-bold text-slate-900">Submit Stock Adjustment / Override Request</h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Warehouse *</label>
                <select
                  required
                  value={adjForm.warehouseId}
                  onChange={(e) => setAdjForm({ ...adjForm, warehouseId: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                >
                  <option value="">Select warehouse...</option>
                  {warehouses.map((w: any) => (
                    <option key={w.id} value={w.id}>{w.name} ({w.code})</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Product *</label>
                <select
                  required
                  value={adjForm.productId}
                  onChange={(e) => setAdjForm({ ...adjForm, productId: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                >
                  <option value="">Select product...</option>
                  {products.map((p: any) => (
                    <option key={p.id} value={p.id}>{p.name} ({p.sku})</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Adjustment Type *</label>
                <select
                  value={adjForm.adjustmentType}
                  onChange={(e) => setAdjForm({ ...adjForm, adjustmentType: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                >
                  <option value="PHYSICAL_CORRECTION">Physical Stock Correction</option>
                  <option value="DAMAGED">Damaged Stock</option>
                  <option value="EXPIRED">Expired Stock</option>
                  <option value="MISSING">Missing Stock</option>
                  <option value="WRITE_OFF">Stock Write-Off</option>
                  <option value="MANUAL_INWARD">Manual Inward Adjustment</option>
                  <option value="OVERRIDE">Exceptional Stock Override</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Direction *</label>
                <select
                  value={adjForm.direction}
                  onChange={(e) => setAdjForm({ ...adjForm, direction: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                >
                  <option value="INCREASE">Increase (+)</option>
                  <option value="DECREASE">Decrease (-)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Quantity *</label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={adjForm.quantity}
                  onChange={(e) => setAdjForm({ ...adjForm, quantity: Number(e.target.value) })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Reason *</label>
                <input
                  type="text"
                  required
                  value={adjForm.reason}
                  onChange={(e) => setAdjForm({ ...adjForm, reason: e.target.value })}
                  placeholder="Mandatory reason..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">Supporting Notes</label>
                <textarea
                  rows={2}
                  value={adjForm.notes}
                  onChange={(e) => setAdjForm({ ...adjForm, notes: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowAdjModal(false)} className="px-4 py-2 border rounded-lg text-xs font-semibold">
                Cancel
              </button>
              <button
                type="submit"
                disabled={createAdjMutation.isPending}
                className="px-4 py-2 bg-indigo-600 text-white rounded-lg text-xs font-semibold"
              >
                Submit Request
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Details Modal */}
      {detailModal && (() => {
        const refNo =
          detailModal.poNumber ||
          detailModal.grnNumber ||
          detailModal.adjustmentNumber ||
          detailModal.transferNumber ||
          detailModal.requestNumber ||
          detailModal.id;
        const lines = detailModal.lines || detailModal.purchaseOrder?.lines || [];
        const supplierName = detailModal.supplier?.supplierName || detailModal.purchaseOrder?.supplier?.supplierName;
        const warehouseLabel = detailModal.warehouse
          ? `${detailModal.warehouse.name} (${detailModal.warehouse.code})`
          : detailModal.sourceWarehouse
          ? `${detailModal.sourceWarehouse.name} (${detailModal.sourceWarehouse.code}) → ${detailModal.destinationWarehouse?.name} (${detailModal.destinationWarehouse?.code})`
          : null;

        return (
          <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-2xl max-w-2xl w-full shadow-2xl border border-slate-200 overflow-hidden">
              <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
                <div>
                  <div className="flex items-center gap-2.5">
                    <h4 className="text-base font-bold">Request Details</h4>
                    <span className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700 text-xs font-mono text-emerald-300">
                      {refNo}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-300 mt-0.5">
                    Created {new Date(detailModal.createdAt).toLocaleString('en-SG')}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  {detailModal.status && statusBadge(detailModal.status)}
                  <button
                    type="button"
                    onClick={() => setDetailModal(null)}
                    className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200"
                  >
                    Close
                  </button>
                </div>
              </div>

              <div className="p-6 space-y-5 max-h-[75vh] overflow-y-auto text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {supplierName && (
                    <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                      <div className="text-[10px] font-bold uppercase text-slate-400">Supplier</div>
                      <div className="font-semibold text-slate-900 mt-0.5">{supplierName}</div>
                    </div>
                  )}
                  {warehouseLabel && (
                    <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                      <div className="text-[10px] font-bold uppercase text-slate-400">Warehouse</div>
                      <div className="font-semibold text-slate-900 mt-0.5">{warehouseLabel}</div>
                    </div>
                  )}
                  {detailModal.product && (
                    <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                      <div className="text-[10px] font-bold uppercase text-slate-400">Product</div>
                      <div className="font-semibold text-slate-900 mt-0.5">
                        {detailModal.product.name} ({detailModal.product.sku})
                      </div>
                    </div>
                  )}
                  {detailModal.quantity !== undefined && (
                    <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                      <div className="text-[10px] font-bold uppercase text-slate-400">Quantity</div>
                      <div className="font-semibold text-slate-900 mt-0.5">
                        {Number(detailModal.quantity)} {detailModal.product?.uom || 'KG'}
                        {detailModal.direction ? ` (${detailModal.direction})` : ''}
                      </div>
                    </div>
                  )}
                  {detailModal.receivedQuantity !== undefined && (
                    <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                      <div className="text-[10px] font-bold uppercase text-slate-400">GRN Quantities</div>
                      <div className="font-semibold text-slate-900 mt-0.5">
                        Received: {Number(detailModal.receivedQuantity)} • Rejected: {Number(detailModal.rejectedQuantity || 0)}
                      </div>
                    </div>
                  )}
                  {detailModal.expectedDeliveryDate && (
                    <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                      <div className="text-[10px] font-bold uppercase text-slate-400">Expected Delivery</div>
                      <div className="font-semibold text-slate-900 mt-0.5">
                        {new Date(detailModal.expectedDeliveryDate).toLocaleDateString('en-SG')}
                      </div>
                    </div>
                  )}
                  {(detailModal.requestedByName || detailModal.receivedBy) && (
                    <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                      <div className="text-[10px] font-bold uppercase text-slate-400">Submitted By</div>
                      <div className="font-semibold text-slate-900 mt-0.5">
                        {detailModal.requestedByName || detailModal.receivedBy}
                      </div>
                    </div>
                  )}
                  {detailModal.approvedByName && (
                    <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                      <div className="text-[10px] font-bold uppercase text-slate-400">Reviewed By</div>
                      <div className="font-semibold text-slate-900 mt-0.5">
                        {detailModal.approvedByName}
                        {detailModal.approvedAt ? ` • ${new Date(detailModal.approvedAt).toLocaleString('en-SG')}` : ''}
                      </div>
                    </div>
                  )}
                </div>

                {detailModal.totalAmount !== undefined && (
                  <div className="p-4 rounded-xl bg-emerald-50/60 border border-emerald-200 grid grid-cols-3 gap-3 text-center">
                    <div>
                      <div className="text-[10px] font-bold uppercase text-emerald-700">Subtotal</div>
                      <div className="text-sm font-bold text-slate-900 mt-0.5">SGD {Number(detailModal.subtotal || 0).toFixed(2)}</div>
                    </div>
                    <div>
                      <div className="text-[10px] font-bold uppercase text-emerald-700">Tax</div>
                      <div className="text-sm font-bold text-slate-900 mt-0.5">SGD {Number(detailModal.taxAmount || 0).toFixed(2)}</div>
                    </div>
                    <div>
                      <div className="text-[10px] font-bold uppercase text-emerald-700">Total Value</div>
                      <div className="text-sm font-bold text-emerald-800 mt-0.5">SGD {Number(detailModal.totalAmount || 0).toFixed(2)}</div>
                    </div>
                  </div>
                )}

                {lines.length > 0 && (
                  <div className="border border-slate-200 rounded-xl overflow-hidden">
                    <div className="px-3 py-2 bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-600">
                      Line Items
                    </div>
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50/50 border-b border-slate-200 text-slate-500">
                        <tr>
                          <th className="px-3 py-2">Product</th>
                          <th className="px-3 py-2 text-right">Qty</th>
                          <th className="px-3 py-2 text-right">Unit Price</th>
                          <th className="px-3 py-2 text-right">Line Total</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {lines.map((l: any) => (
                          <tr key={l.id}>
                            <td className="px-3 py-2 font-medium text-slate-900">
                              {l.product?.name || l.productId} {l.product?.sku ? `(${l.product.sku})` : ''}
                            </td>
                            <td className="px-3 py-2 text-right font-mono">{Number(l.quantity)} {l.product?.uom || ''}</td>
                            <td className="px-3 py-2 text-right font-mono">SGD {Number(l.unitPrice || 0).toFixed(2)}</td>
                            <td className="px-3 py-2 text-right font-mono font-semibold">SGD {Number(l.lineTotal || 0).toFixed(2)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {(detailModal.reason || detailModal.inspectionNotes || detailModal.notes || detailModal.approvalRemarks || detailModal.rejectionRemarks) && (
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                    {detailModal.reason && (
                      <div><span className="font-bold text-slate-700">Reason:</span> {detailModal.reason}</div>
                    )}
                    {detailModal.inspectionNotes && (
                      <div><span className="font-bold text-slate-700">Inspection Notes:</span> {detailModal.inspectionNotes}</div>
                    )}
                    {detailModal.notes && (
                      <div><span className="font-bold text-slate-700">Notes:</span> {detailModal.notes}</div>
                    )}
                    {(detailModal.approvalRemarks || detailModal.rejectionRemarks) && (
                      <div><span className="font-bold text-slate-700">Review Remarks:</span> {detailModal.approvalRemarks || detailModal.rejectionRemarks}</div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
