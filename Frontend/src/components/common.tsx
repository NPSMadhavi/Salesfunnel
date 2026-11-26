import React from 'react';
import { LucideIcon } from 'lucide-react';

export const KPICard: React.FC<{
  title: string;
  value: string | number;
  subtitle?: string;
  icon: LucideIcon;
  trend?: string;
  color?: 'emerald' | 'blue' | 'amber' | 'purple' | 'rose' | 'slate';
}> = ({ title, value, subtitle, icon: Icon, trend, color = 'emerald' }) => {
  const colorStyles = {
    emerald: 'bg-emerald-50 text-emerald-600 border-emerald-200',
    blue: 'bg-blue-50 text-blue-600 border-blue-200',
    amber: 'bg-amber-50 text-amber-600 border-amber-200',
    purple: 'bg-purple-50 text-purple-600 border-purple-200',
    rose: 'bg-rose-50 text-rose-600 border-rose-200',
    slate: 'bg-slate-100 text-slate-600 border-slate-200',
  }[color];

  return (
    <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm hover:shadow transition-shadow">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">{title}</p>
          <p className="text-2xl font-bold text-slate-900 mt-1">{value}</p>
        </div>
        <div className={`p-3 rounded-lg border ${colorStyles}`}>
          <Icon className="w-5 h-5" />
        </div>
      </div>
      {(subtitle || trend) && (
        <div className="mt-3 flex items-center text-xs text-slate-500">
          {trend && <span className="font-medium text-emerald-600 mr-1.5">{trend}</span>}
          <span>{subtitle}</span>
        </div>
      )}
    </div>
  );
};

export const StatusBadge: React.FC<{ status: string }> = ({ status }) => {
  const normalized = status.toUpperCase();

  const getStyle = () => {
    switch (normalized) {
      case 'ACTIVE':
      case 'WON':
      case 'ACCEPTED':
      case 'SALES_APPROVED':
      case 'PAID':
      case 'DELIVERED':
      case 'CLOSED':
      case 'ELIGIBLE':
      case 'APPROVED':
        return 'bg-emerald-50 text-emerald-700 border-emerald-200';
      case 'SUBMITTED':
      case 'INVOICE_ISSUED':
      case 'PAYMENT_VERIFIED':
      case 'RELEASED':
      case 'FULFILLMENT':
      case 'DISPATCHED':
      case 'IN_TRANSIT':
      case 'QUALIFIED':
        return 'bg-blue-50 text-blue-700 border-blue-200';
      case 'NEW':
      case 'CONTACTED':
      case 'DRAFT':
      case 'PENDING':
      case 'PENDING_APPROVAL':
      case 'PARTIALLY_PAID':
      case 'PROCESSING':
      case 'PACKED':
      case 'REQUESTED':
        return 'bg-amber-50 text-amber-700 border-amber-200';
      case 'RETURNED':
      case 'ON_HOLD':
      case 'MANUAL_REVIEW':
        return 'bg-orange-50 text-orange-700 border-orange-200';
      case 'LOST':
      case 'REJECTED':
      case 'DISQUALIFIED':
      case 'CANCELLED':
      case 'OVERDUE':
      case 'DISPUTED':
      case 'SUSPENDED':
      case 'EXITED':
      case 'REVERSED':
        return 'bg-rose-50 text-rose-700 border-rose-200';
      default:
        return 'bg-slate-100 text-slate-700 border-slate-200';
    }
  };

  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${getStyle()}`}>
      {status.replace(/_/g, ' ')}
    </span>
  );
};

export const LoadingSpinner: React.FC<{ text?: string }> = ({ text = 'Loading data...' }) => (
  <div className="flex flex-col items-center justify-center p-12">
    <div className="w-8 h-8 border-3 border-emerald-600 border-t-transparent rounded-full animate-spin"></div>
    <p className="mt-3 text-sm text-slate-500 font-medium">{text}</p>
  </div>
);

export const EmptyState: React.FC<{
  title: string;
  description: string;
  action?: { label: string; onClick: () => void };
}> = ({ title, description, action }) => (
  <div className="text-center py-12 px-4 rounded-xl border-2 border-dashed border-slate-200 bg-white">
    <h3 className="text-base font-semibold text-slate-800">{title}</h3>
    <p className="mt-1 text-sm text-slate-500 max-w-sm mx-auto">{description}</p>
    {action && (
      <button
        onClick={action.onClick}
        className="mt-4 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-medium rounded-lg transition-colors shadow-sm"
      >
        {action.label}
      </button>
    )}
  </div>
);

export const Modal: React.FC<{
  isOpen: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
}> = ({ isOpen, onClose, title, children }) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-xl border border-slate-200 max-w-2xl w-full p-6 relative animate-in fade-in zoom-in-95">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4 mb-5">
          <h2 className="text-lg font-bold text-slate-900">{title}</h2>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100 transition-colors"
          >
            ✕
          </button>
        </div>
        {children}
      </div>
    </div>
  );
};
