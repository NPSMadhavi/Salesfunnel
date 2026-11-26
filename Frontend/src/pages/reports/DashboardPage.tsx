import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '../../context/AuthContext';
import api from '../../services/api';
import { KPICard, LoadingSpinner } from '../../components/common';
import {
  Target,
  ShoppingCart,
  Receipt,
  Boxes,
  Award,
  Users,
  Activity,
  CheckCircle2,
  Clock,
  ArrowUpRight,
  TrendingUp,
} from 'lucide-react';
import { Link } from 'react-router-dom';

export const DashboardPage: React.FC = () => {
  const { user } = useAuth();
  const role = user?.role || 'SALES_EMPLOYEE';

  const { data, isLoading } = useQuery({
    queryKey: ['dashboard-stats', role],
    queryFn: async () => {
      const res: any = await api.get('/reports/dashboard');
      return res.data;
    },
  });

  if (isLoading) return <LoadingSpinner text="Loading role performance metrics..." />;

  const formatCurrency = (amount: number = 0) => {
    return `SGD ${Number(amount).toLocaleString('en-SG', { maximumFractionDigits: 0 })}`;
  };

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="bg-gradient-to-r from-slate-900 to-slate-800 rounded-2xl p-6 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4 border border-slate-700 shadow-sm">
        <div>
          <span className="text-xs font-semibold uppercase tracking-wider text-emerald-400 bg-emerald-950/60 border border-emerald-800/60 px-2.5 py-1 rounded-md">
            {role.replace(/_/g, ' ')}
          </span>
          <h1 className="text-2xl font-bold mt-2">Welcome back, {user?.name}</h1>
          <p className="text-sm text-slate-300 mt-0.5">
            Hexachem Integrated Talent-to-Revenue Platform • Territory: {user?.territory || 'National'}
          </p>
        </div>

        <div className="flex items-center space-x-3">
          {role === 'SALES_EMPLOYEE' && (
            <Link
              to="/my-products"
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-semibold transition-colors flex items-center shadow-sm"
            >
              <span>Manage Products</span>
              <ArrowUpRight className="w-3.5 h-3.5 ml-1" />
            </Link>
          )}
          {role === 'SALES_OPERATIONS' && (
            <Link
              to="/approvals"
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-semibold transition-colors flex items-center shadow-sm"
            >
              <span>Review Approval Queue</span>
              <ArrowUpRight className="w-3.5 h-3.5 ml-1" />
            </Link>
          )}
          {role === 'FINANCE' && (
            <Link
              to="/finance/invoices"
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-semibold transition-colors flex items-center shadow-sm"
            >
              <span>Billing & Payments</span>
              <ArrowUpRight className="w-3.5 h-3.5 ml-1" />
            </Link>
          )}
          {role === 'LOGISTICS' && (
            <Link
              to="/logistics/shipments"
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-semibold transition-colors flex items-center shadow-sm"
            >
              <span>Fulfillment & Dispatch</span>
              <ArrowUpRight className="w-3.5 h-3.5 ml-1" />
            </Link>
          )}
        </div>
      </div>

      {/* SALES EMPLOYEE DASHBOARD */}
      {role === 'SALES_EMPLOYEE' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <KPICard
              title="Pipeline Leads"
              value={data?.leadsCount || 0}
              subtitle={`${data?.newLeads || 0} New • ${data?.qualifiedLeads || 0} Qualified`}
              icon={Target}
              color="emerald"
            />
            <KPICard
              title="Active Deals"
              value={data?.activeOpportunities || 0}
              subtitle={`Expected Value: ${formatCurrency(data?.expectedRevenue)}`}
              icon={Activity}
              color="blue"
            />
            <KPICard
              title="My Orders"
              value={data?.ordersCount || 0}
              subtitle={`${data?.closedOrders || 0} Closed • ${data?.pendingOrders || 0} In Flight`}
              icon={ShoppingCart}
              color="purple"
            />
            <KPICard
              title="Eligible Commission"
              value={formatCurrency(data?.eligibleCommission)}
              subtitle="Accrued from completed deliveries"
              icon={Award}
              color="amber"
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="bg-white rounded-xl border border-slate-200 p-5 lg:col-span-2 shadow-sm">
              <h2 className="text-base font-bold text-slate-800 mb-3 flex items-center">
                <TrendingUp className="w-4 h-4 text-emerald-600 mr-2" />
                Revenue Summary
              </h2>
              <div className="grid grid-cols-2 gap-4 mt-4">
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
                  <p className="text-xs text-slate-500 font-semibold uppercase">Total Won Revenue</p>
                  <p className="text-2xl font-bold text-emerald-700 mt-1">{formatCurrency(data?.wonRevenue)}</p>
                </div>
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
                  <p className="text-xs text-slate-500 font-semibold uppercase">Pipeline Value</p>
                  <p className="text-2xl font-bold text-blue-700 mt-1">{formatCurrency(data?.expectedRevenue)}</p>
                </div>
              </div>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
              <h2 className="text-base font-bold text-slate-800 mb-3">Product Assignment</h2>
              <p className="text-xs text-slate-500 leading-relaxed">
                You are currently assigned <strong>{data?.assignedProductsCount || 0}</strong> products (Max 3).
                Product selection authorizes you to prepare quotations and register orders.
              </p>
              <Link
                to="/my-products"
                className="mt-4 block text-center py-2 px-3 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
              >
                View Selected Products →
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* SUPER ADMIN & EXECUTIVE DASHBOARD */}
      {role === 'SUPER_ADMIN' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <KPICard
              title="Active Sales Staff"
              value={data?.totalEmployees || 0}
              subtitle="Provisioned from Application A"
              icon={Users}
              color="emerald"
            />
            <KPICard
              title="Total Billed Revenue"
              value={formatCurrency(data?.totalOrderValue)}
              subtitle={`${data?.totalOrders || 0} Total Orders processed`}
              icon={ShoppingCart}
              color="blue"
            />
            <KPICard
              title="Collections Received"
              value={formatCurrency(data?.revenueCollected)}
              subtitle={`Outstanding: ${formatCurrency(data?.outstandingPayments)}`}
              icon={Receipt}
              color="amber"
            />
            <KPICard
              title="Commission Accrued"
              value={formatCurrency(data?.totalCommissionAccrued)}
              subtitle="Ready for payroll export"
              icon={Award}
              color="purple"
            />
          </div>
        </div>
      )}

      {/* SALES OPS DASHBOARD */}
      {role === 'SALES_OPERATIONS' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <KPICard
              title="Pending Review Queue"
              value={data?.pendingApprovals || 0}
              subtitle="Orders awaiting operational review"
              icon={Clock}
              color="amber"
            />
            <KPICard
              title="Approved Orders"
              value={data?.approvedCount || 0}
              subtitle="Released to finance billing"
              icon={CheckCircle2}
              color="emerald"
            />
            <KPICard
              title="On-Hold Orders"
              value={data?.onHoldCount || 0}
              subtitle="Awaiting compliance or margin clarity"
              icon={Activity}
              color="rose"
            />
          </div>
        </div>
      )}

      {/* FINANCE DASHBOARD */}
      {role === 'FINANCE' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <KPICard
              title="Total Invoiced"
              value={formatCurrency(data?.totalBilled)}
              subtitle={`${data?.totalInvoices || 0} Invoices generated`}
              icon={Receipt}
              color="blue"
            />
            <KPICard
              title="Payments Received"
              value={formatCurrency(data?.totalReceived)}
              subtitle={`${data?.paidCount || 0} Fully Paid • ${data?.partialCount || 0} Partial`}
              icon={CheckCircle2}
              color="emerald"
            />
            <KPICard
              title="Outstanding Balance"
              value={formatCurrency(data?.totalOutstanding)}
              subtitle="Requires reconciliation"
              icon={Clock}
              color="amber"
            />
          </div>
        </div>
      )}

      {/* LOGISTICS DASHBOARD */}
      {role === 'LOGISTICS' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <KPICard
              title="Ready for Fulfillment"
              value={data?.readyForFulfillment || 0}
              subtitle="Payment / Credit verified"
              icon={CheckCircle2}
              color="emerald"
            />
            <KPICard
              title="In Transit Shipments"
              value={data?.shipmentsInTransit || 0}
              subtitle="Consignments out for delivery"
              icon={Boxes}
              color="blue"
            />
            <KPICard
              title="Delivered & Closed"
              value={data?.deliveredCount || 0}
              subtitle="POD and customer confirmation logged"
              icon={Award}
              color="purple"
            />
          </div>
        </div>
      )}
    </div>
  );
};
