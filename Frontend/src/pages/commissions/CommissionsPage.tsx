import React from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../../services/api';
import { CommissionAccrual } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { StatusBadge, LoadingSpinner, EmptyState } from '../../components/common';
import { Award, Download, CheckCircle2, ShieldAlert, AlertCircle, X } from 'lucide-react';

export const CommissionsPage: React.FC = () => {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const isAdmin = user?.role === 'SUPER_ADMIN';
  const [toast, setToast] = React.useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const showToast = React.useCallback((type: 'success' | 'error', message: string) => {
    setToast({ type, message });
    setTimeout(() => setToast(null), 4000);
  }, []);

  // Fetch commissions
  const { data: commissions, isLoading } = useQuery({
    queryKey: ['commissions'],
    queryFn: async () => {
      const res: any = await api.get('/commissions');
      return res.data as CommissionAccrual[];
    },
  });

  // Approve commission mutation
  const approveMutation = useMutation({
    mutationFn: async (id: string) => {
      const res: any = await api.post(`/commissions/${id}/approve`, {});
      return res;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['commissions'] });
    },
  });

  // Export batch to Application A mutation
  const exportMutation = useMutation({
    mutationFn: async () => {
      const res: any = await api.post('/commissions/export', {});
      return res;
    },
    onSuccess: (data: any) => {
      queryClient.invalidateQueries({ queryKey: ['commissions'] });
      showToast('success', `Export Successful! Batch: ${data.data?.batchNumber}. Total: SGD ${Number(data.data?.totalAmount || 0).toLocaleString()} exported to Application A for payroll integration.`);
    },
    onError: (err: any) => {
      showToast('error', err.message || 'No approved commissions ready for export.');
    },
  });

  if (isLoading) return <LoadingSpinner text="Loading commission accruals..." />;

  const totalEligible = (commissions || [])
    .filter((c) => c.status === 'ELIGIBLE' || c.status === 'APPROVED' || c.status === 'EXPORTED')
    .reduce((acc, curr) => acc + Number(curr.calculatedAmount), 0);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Commission Eligibility Management</h1>
          <p className="text-xs text-slate-500 mt-1">
            Calculated strictly upon verified payment, confirmed delivery, and customer acceptance. Payroll processing
            remains in Application A.
          </p>
        </div>

        {isAdmin && (
          <button
            onClick={() => exportMutation.mutate()}
            disabled={exportMutation.isPending}
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold transition-colors flex items-center shadow-sm disabled:opacity-50"
          >
            <Download className="w-4 h-4 mr-1.5" />
            <span>Export Batch to Application A</span>
          </button>
        )}
      </div>

      {/* Summary Card */}
      <div className="bg-gradient-to-r from-emerald-800 to-teal-700 rounded-xl p-5 text-white shadow-sm flex items-center justify-between">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-200">Total Accrued Commission</span>
          <p className="text-2xl font-black mt-1">SGD {totalEligible.toLocaleString()}</p>
          <p className="text-xs text-emerald-100 mt-1">
            {commissions?.length || 0} commercial transactions verified against policy rules
          </p>
        </div>
        <div className="p-3 bg-white/10 rounded-xl backdrop-blur-sm border border-white/20">
          <Award className="w-8 h-8 text-emerald-100" />
        </div>
      </div>

      {/* Commissions Table */}
      {commissions?.length === 0 ? (
        <EmptyState
          title="No Commission Accruals"
          description="Commissions are automatically accrued when sales orders satisfy closure conditions (payment cleared and delivery accepted)."
        />
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase font-semibold">
              <tr>
                <th className="py-3 px-4">Order Ref</th>
                <th className="py-3 px-4">Sales Representative</th>
                <th className="py-3 px-4">Order Value</th>
                <th className="py-3 px-4">Rate</th>
                <th className="py-3 px-4">Calculated Amount</th>
                <th className="py-3 px-4">Eligibility Status</th>
                {isAdmin && <th className="py-3 px-4 text-right">Admin Approval</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {commissions?.map((comm) => (
                <tr key={comm.id} className="hover:bg-slate-50/50 transition-colors">
                  <td className="py-3 px-4 font-mono font-bold text-slate-900">
                    <p>{comm.order?.orderNumber}</p>
                    <span className="text-[10px] text-slate-400 font-normal">
                      {comm.order?.customer?.companyName}
                    </span>
                  </td>

                  <td className="py-3 px-4 font-semibold text-slate-800">
                    <p>{comm.employee?.name}</p>
                    <p className="text-[10px] text-slate-400">{comm.employee?.email}</p>
                  </td>

                  <td className="py-3 px-4 font-medium text-slate-700">
                    SGD {Number(comm.orderValue).toLocaleString()}
                  </td>

                  <td className="py-3 px-4 font-bold text-emerald-700">{comm.commissionRate}%</td>

                  <td className="py-3 px-4 font-bold text-slate-900 text-sm">
                    SGD {Number(comm.calculatedAmount).toLocaleString()}
                  </td>

                  <td className="py-3 px-4">
                    <StatusBadge status={comm.status} />
                  </td>

                  {isAdmin && (
                    <td className="py-3 px-4 text-right">
                      {comm.status === 'ELIGIBLE' && (
                        <button
                          onClick={() => approveMutation.mutate(comm.id)}
                          disabled={approveMutation.isPending}
                          className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                        >
                          Approve Payout
                        </button>
                      )}
                      {comm.status === 'APPROVED' && (
                        <span className="text-[11px] font-bold text-blue-600">Queued for Export</span>
                      )}
                      {comm.status === 'EXPORTED' && (
                        <span className="text-[11px] font-bold text-emerald-700">✓ Exported to App A</span>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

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
