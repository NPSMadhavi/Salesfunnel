import React, { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import {
  CheckCircle2,
  Clock,
  AlertTriangle,
  ArrowRight,
  Package,
  Users,
  Target,
  Activity,
  FileText,
  ShoppingCart,
  ShieldCheck,
  Receipt,
  Boxes,
  Building2,
  Truck,
  Award,
  LayoutDashboard,
} from 'lucide-react';
import { ProductsPage } from '../products/ProductsPage';
import { CustomersPage } from '../customers/CustomersPage';
import { LeadsPage } from '../leads/LeadsPage';
import { OpportunitiesPage } from '../opportunities/OpportunitiesPage';
import { QuotationsPage } from '../quotations/QuotationsPage';
import { OrdersPage } from '../orders/OrdersPage';
import { ApprovalsPage } from '../sales-operations/ApprovalsPage';
import { InvoicesPage } from '../finance/InvoicesPage';
import { ShipmentsPage } from '../logistics/ShipmentsPage';
import { CommissionsPage } from '../commissions/CommissionsPage';

const FUNNEL_MODULES = [
  { id: 'timeline', label: 'Dashboard', icon: LayoutDashboard, role: 'ALL' },
  { id: 'products', label: 'Product Selection', icon: Package, role: 'SALES_EMPLOYEE' },
  { id: 'customers', label: 'Customers', icon: Users, role: 'SALES_EMPLOYEE' },
  { id: 'leads', label: 'Leads', icon: Target, role: 'SALES_EMPLOYEE' },
  { id: 'opportunities', label: 'Opportunities', icon: Activity, role: 'SALES_EMPLOYEE' },
  { id: 'quotations', label: 'Quotations', icon: FileText, role: 'SALES_EMPLOYEE' },
  { id: 'orders', label: 'Sales Orders', icon: ShoppingCart, role: 'SALES_EMPLOYEE' },
  { id: 'approvals', label: 'Sales Ops Approval', icon: ShieldCheck, role: 'SALES_OPERATIONS' },
  { id: 'finance', label: 'Finance & Invoices', icon: Receipt, role: 'FINANCE' },
  { id: 'logistics', label: 'Logistics & POD', icon: Truck, role: 'LOGISTICS' },
  { id: 'commissions', label: 'Commissions', icon: Award, role: 'FINANCE' },
];

export const UnifiedSalesFunnelPage: React.FC = () => {
  const { user, hasPermission } = useAuth();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeModule = searchParams.get('module') || 'timeline';
  const setActiveModule = (mod: string) => setSearchParams({ module: mod });
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);

  const { data: overviewData, isLoading } = useQuery({
    queryKey: ['funnel-overview'],
    queryFn: async () => (await api.get('/funnel/overview')) as any,
  });

  const orders = overviewData?.data?.orders || [];
  const activeOrderId = selectedOrderId || orders[0]?.id || null;

  const { data: timelineData } = useQuery({
    queryKey: ['funnel-order-timeline', activeOrderId],
    queryFn: async () => (await api.get(`/funnel/orders/${activeOrderId}/timeline`)) as any,
    enabled: !!activeOrderId,
  });

  const submitOrderMutation = useMutation({
    mutationFn: async (orderId: string) => api.post(`/orders/${orderId}/submit`, {}),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['funnel-overview'] });
      queryClient.invalidateQueries({ queryKey: ['funnel-order-timeline', activeOrderId] });
    },
  });

  const counts = overviewData?.data?.counts || {};
  const timeline = timelineData?.data?.timeline || [];
  const selectedOrder = timelineData?.data?.order;
  const approvalHistory = timelineData?.data?.approvalHistory || [];
  const paymentInfo = timelineData?.data?.paymentInfo || [];
  const shipmentInfo = timelineData?.data?.shipmentInfo || [];
  const activityTimeline = timelineData?.data?.activityTimeline || [];

  const userRole = user?.role || 'SALES_EMPLOYEE';

  const MODULE_REQUIRED_PERMISSIONS: Record<string, string[]> = {
    timeline: ['funnel:view'],
    products: ['products:view_assigned'],
    customers: ['customers:create', 'customers:edit', 'customers:view_all'],
    leads: ['leads:manage'],
    opportunities: ['opportunities:manage'],
    quotations: ['quotations:create', 'quotations:approve'],
    orders: ['orders:create', 'orders:submit', 'orders:view_all', 'orders:close', 'orders:override'],
    approvals: ['orders:validate', 'approvals:decide'],
    finance: ['invoices:generate', 'payments:verify', 'credit:approve', 'commissions:approve', 'audit:view'],
    commissions: ['commissions:view_own', 'commissions:approve'],
    logistics: ['shipments:dispatch', 'delivery:confirm_pod'],
  };

  const requiredForActive = MODULE_REQUIRED_PERMISSIONS[activeModule];
  const isModuleAllowed =
    activeModule === 'timeline' || (Boolean(requiredForActive) && hasPermission(requiredForActive));

  const statusBadge = (status: string) => {
    switch (status) {
      case 'COMPLETED':
        return 'bg-emerald-100 text-emerald-800 border-emerald-200';
      case 'IN_PROGRESS':
        return 'bg-indigo-100 text-indigo-800 border-indigo-200';
      case 'EXCEPTION':
      case 'BLOCKED':
        return 'bg-rose-100 text-rose-800 border-rose-200';
      default:
        return 'bg-slate-100 text-slate-600 border-slate-200';
    }
  };

  return (
    <div className="space-y-6">
      {/* Unified Sales Funnel Header */}
      <div className="bg-gradient-to-r from-slate-900 via-slate-800 to-indigo-950 text-white rounded-xl p-6 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-indigo-300">
              One Unified Sales Funnel Workspace • Role: {userRole.replace('_', ' ')}
            </span>
            <h1 className="text-2xl font-bold mt-1">Continuous Order-to-Cash Workflow</h1>
            <p className="text-sm text-slate-300 mt-1">
              All 15 business modules operate on one shared order record without separate department portals.
            </p>
          </div>
          <div className="flex flex-wrap gap-3 text-center">
            <div className="bg-white/10 px-3 py-2 rounded-lg">
              <div className="text-lg font-bold">{counts.leads ?? 0}</div>
              <div className="text-[11px] text-slate-300">Leads</div>
            </div>
            <div className="bg-white/10 px-3 py-2 rounded-lg">
              <div className="text-lg font-bold">{counts.opportunities ?? 0}</div>
              <div className="text-[11px] text-slate-300">Opportunities</div>
            </div>
            <div className="bg-white/10 px-3 py-2 rounded-lg">
              <div className="text-lg font-bold">{counts.quotations ?? 0}</div>
              <div className="text-[11px] text-slate-300">Quotations</div>
            </div>
            <div className="bg-white/10 px-3 py-2 rounded-lg">
              <div className="text-lg font-bold">{counts.orders ?? 0}</div>
              <div className="text-[11px] text-slate-300">Sales Orders</div>
            </div>
          </div>
        </div>
      </div>

      {/* Main Unified Timeline View */}
      {activeModule === 'timeline' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Shared Sales Orders List */}
          <div className="lg:col-span-4 bg-white rounded-xl border border-slate-200 p-4 shadow-sm space-y-3">
            <h2 className="font-semibold text-slate-900 text-sm">Active Sales Orders (Shared Record)</h2>
            {isLoading && <div className="text-xs text-slate-500">Loading funnel orders...</div>}
            <div className="space-y-2 max-h-[600px] overflow-y-auto">
              {orders.map((ord: any) => (
                <button
                  key={ord.id}
                  onClick={() => setSelectedOrderId(ord.id)}
                  className={`w-full text-left p-3 rounded-lg border transition-colors ${
                    activeOrderId === ord.id
                      ? 'border-indigo-600 bg-indigo-50/60'
                      : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-sm text-slate-900">{ord.orderNumber}</span>
                    <span className="text-[11px] px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-medium">
                      {ord.status}
                    </span>
                  </div>
                  <div className="text-xs text-slate-600 mt-1">
                    {ord.customer?.companyName || 'Customer'} • {ord.currency || 'SGD'} {Number(ord.totalAmount || 0).toLocaleString()}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    Rep: {ord.salesRep?.name || ord.salesRep?.email || 'Unassigned'}
                  </div>
                </button>
              ))}
              {!isLoading && orders.length === 0 && (
                <div className="text-xs text-slate-500 py-4 text-center">
                  No sales orders yet. Create one in the Sales Orders module.
                </div>
              )}
            </div>
          </div>

          {/* Right: 15-Stage Connected Progress Timeline */}
          <div className="lg:col-span-8 space-y-6">
            {selectedOrder ? (
              <>
                <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
                  <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
                    <div>
                      <h2 className="text-lg font-bold text-slate-900">
                        Order {selectedOrder.orderNumber} — Unified Workflow Timeline
                      </h2>
                      <p className="text-xs text-slate-500">
                        Customer: {selectedOrder.customer?.companyName} • Total: {selectedOrder.currency || 'SGD'}{' '}
                        {Number(selectedOrder.totalAmount || 0).toLocaleString()} • Status:{' '}
                        <span className="font-semibold text-indigo-700">{selectedOrder.status}</span>
                      </p>
                    </div>
                    {timelineData?.data?.isException && (
                      <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-rose-100 text-rose-800 text-xs font-semibold">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        Exception Handling Active
                      </span>
                    )}
                  </div>

                  {/* Connected 15-Stage Progress Timeline */}
                  <div className="mt-4 space-y-2.5">
                    {timeline.map((stage: any) => (
                      <div
                        key={stage.key}
                        className="p-3 rounded-lg border border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 bg-slate-50/50"
                      >
                        <div className="flex items-start gap-3">
                          <div className="mt-0.5">
                            {stage.status === 'COMPLETED' ? (
                              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                            ) : stage.status === 'EXCEPTION' || stage.status === 'BLOCKED' ? (
                              <AlertTriangle className="w-4 h-4 text-rose-600" />
                            ) : (
                              <Clock className="w-4 h-4 text-indigo-600" />
                            )}
                          </div>
                          <div>
                            <div className="text-sm font-semibold text-slate-900">{stage.name}</div>
                            <div className="text-xs text-slate-500">
                              Assigned: {stage.assignedUser} ({stage.assignedRole}) • {stage.pendingAction}
                            </div>
                            {stage.completedAt && (
                              <div className="text-[11px] text-emerald-700 mt-0.5">
                                Completed: {new Date(stage.completedAt).toLocaleString()}
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <span
                            className={`text-[11px] px-2.5 py-0.5 rounded-full border font-medium ${statusBadge(
                              stage.status
                            )}`}
                          >
                            {stage.status}
                          </span>
                          {stage.canAct && stage.status === 'IN_PROGRESS' && (
                            <button
                              onClick={() => {
                                if (stage.key === 'SALES_ORDER' && selectedOrder.status === 'DRAFT') {
                                  submitOrderMutation.mutate(selectedOrder.id);
                                } else if (stage.key === 'SALES_APPROVAL' || stage.key === 'VALIDATION') {
                                  setActiveModule('approvals');
                                } else if (stage.key === 'INVOICE' || stage.key === 'PAYMENT_VERIFICATION') {
                                  setActiveModule('finance');
                                } else if (
                                  stage.key === 'INVENTORY_PROCUREMENT' ||
                                  stage.key === 'SHIPMENT' ||
                                  stage.key === 'DELIVERY' ||
                                  stage.key === 'ORDER_CLOSURE'
                                ) {
                                  setActiveModule('logistics');
                                }
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-indigo-600 text-white text-xs font-medium hover:bg-indigo-700"
                            >
                              Act <ArrowRight className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Approval, Payment, Shipment & Activity Details */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
                    <h3 className="font-semibold text-sm text-slate-900 mb-2">Approval History</h3>
                    {approvalHistory.length === 0 ? (
                      <p className="text-xs text-slate-500">No approval records yet.</p>
                    ) : (
                      <div className="space-y-2 text-xs">
                        {approvalHistory.map((a: any) => (
                          <div key={a.id} className="p-2 bg-slate-50 rounded border">
                            <div className="font-medium">{a.decision || 'PENDING'}</div>
                            <div className="text-slate-500">
                              {a.approver?.name || 'Sales Ops'} • {a.reason || 'No comments'}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
                    <h3 className="font-semibold text-sm text-slate-900 mb-2">Payment & Invoice Info</h3>
                    {paymentInfo.length === 0 ? (
                      <p className="text-xs text-slate-500">No invoices generated yet.</p>
                    ) : (
                      <div className="space-y-2 text-xs">
                        {paymentInfo.map((inv: any) => (
                          <div key={inv.id} className="p-2 bg-slate-50 rounded border">
                            <div className="font-medium">
                              {inv.invoiceNumber} — {inv.paymentStatus}
                            </div>
                            <div className="text-slate-500">
                              Amount: SGD {Number(inv.totalAmount || 0).toLocaleString()}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
                    <h3 className="font-semibold text-sm text-slate-900 mb-2">Shipment & Delivery Info</h3>
                    {shipmentInfo.length === 0 ? (
                      <p className="text-xs text-slate-500">No shipments dispatched yet.</p>
                    ) : (
                      <div className="space-y-2 text-xs">
                        {shipmentInfo.map((s: any) => (
                          <div key={s.id} className="p-2 bg-slate-50 rounded border">
                            <div className="font-medium">
                              {s.trackingNumber || s.id} — {s.status}
                            </div>
                            <div className="text-slate-500">Carrier: {s.carrier || 'Standard'}</div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
                    <h3 className="font-semibold text-sm text-slate-900 mb-2">Activity Timeline</h3>
                    {activityTimeline.length === 0 ? (
                      <p className="text-xs text-slate-500">No status transitions recorded yet.</p>
                    ) : (
                      <div className="space-y-1.5 text-xs max-h-40 overflow-y-auto">
                        {activityTimeline.map((h: any) => (
                          <div key={h.id} className="flex justify-between py-1 border-b border-slate-100">
                            <span className="font-medium">{h.newStatus}</span>
                            <span className="text-slate-400">{new Date(h.createdAt).toLocaleString()}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </>
            ) : (
              <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-sm text-slate-500">
                Select a sales order from the left to view its complete 15-stage workflow timeline.
              </div>
            )}
          </div>
        </div>
      )}

      {/* Unauthorized Module Guard */}
      {activeModule !== 'timeline' && !isModuleAllowed && (
        <div className="bg-white rounded-xl border border-rose-200 p-8 text-center space-y-2 shadow-sm">
          <AlertTriangle className="w-8 h-8 text-rose-500 mx-auto" />
          <h3 className="text-base font-bold text-slate-900">Access Restricted</h3>
          <p className="text-xs text-slate-600">
            Your current role (<strong>{userRole.replace(/_/g, ' ')}</strong>) is not authorized to access this module.
          </p>
        </div>
      )}

      {/* Embedded Unified Modules (Role-Gated) */}
      {isModuleAllowed && activeModule === 'products' && <ProductsPage />}
      {isModuleAllowed && activeModule === 'customers' && <CustomersPage />}
      {isModuleAllowed && activeModule === 'leads' && <LeadsPage />}
      {isModuleAllowed && activeModule === 'opportunities' && <OpportunitiesPage />}
      {isModuleAllowed && activeModule === 'quotations' && <QuotationsPage />}
      {isModuleAllowed && activeModule === 'orders' && <OrdersPage />}
      {isModuleAllowed && activeModule === 'approvals' && <ApprovalsPage />}
      {isModuleAllowed && activeModule === 'finance' && <InvoicesPage />}
      {isModuleAllowed && activeModule === 'logistics' && <ShipmentsPage />}
      {isModuleAllowed && activeModule === 'commissions' && <CommissionsPage />}
    </div>
  );
};
