import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../../services/api';
import { Opportunity } from '../../types';
import { StatusBadge, LoadingSpinner, Modal } from '../../components/common';

const STAGES = [
  { id: 'QUALIFICATION', name: 'Qualification', color: 'border-blue-400' },
  { id: 'NEEDS_ANALYSIS', name: 'Needs Analysis', color: 'border-amber-400' },
  { id: 'QUOTATION', name: 'Quotation', color: 'border-purple-400' },
  { id: 'NEGOTIATION', name: 'Negotiation', color: 'border-orange-400' },
  { id: 'WON', name: 'Won (Closed)', color: 'border-emerald-500' },
  { id: 'LOST', name: 'Lost', color: 'border-rose-400' },
];

export const OpportunitiesPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [selectedOppForStage, setSelectedOppForStage] = useState<Opportunity | null>(null);
  const [targetStage, setTargetStage] = useState('QUOTATION');
  const [transitionReason, setTransitionReason] = useState('');

  // Fetch opportunities
  const { data: opportunities, isLoading } = useQuery({
    queryKey: ['opportunities'],
    queryFn: async () => {
      const res: any = await api.get('/opportunities');
      return res.data as Opportunity[];
    },
  });

  // Stage transition mutation
  const stageMutation = useMutation({
    mutationFn: async ({ id, stage, reason }: { id: string; stage: string; reason: string }) => {
      const res: any = await api.post(`/opportunities/${id}/stage`, { stage, reason });
      return res;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['opportunities'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-stats'] });
      setSelectedOppForStage(null);
      setTransitionReason('');
    },
  });

  const handleStageSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOppForStage) return;
    stageMutation.mutate({
      id: selectedOppForStage.id,
      stage: targetStage,
      reason: transitionReason,
    });
  };

  if (isLoading) return <LoadingSpinner text="Loading opportunities pipeline..." />;

  const totalPipelineValue = (opportunities || [])
    .filter((o) => o.stage !== 'LOST')
    .reduce((acc, curr) => acc + Number(curr.estimatedValue), 0);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Opportunities & Sales Pipeline</h1>
          <p className="text-xs text-slate-500 mt-1">
            Active deal pipeline: <strong>SGD {totalPipelineValue.toLocaleString()}</strong> across{' '}
            {opportunities?.length || 0} commercial negotiations.
          </p>
        </div>
      </div>

      {/* TABLE VIEW */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase font-semibold">
            <tr>
              <th className="py-3 px-4">Deal / Opportunity</th>
              <th className="py-3 px-4">Customer</th>
              <th className="py-3 px-4">Estimated Value</th>
              <th className="py-3 px-4">Win Prob</th>
              <th className="py-3 px-4">Current Stage</th>
              <th className="py-3 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {opportunities?.map((deal) => (
              <tr key={deal.id} className="hover:bg-slate-50/50 transition-colors">
                <td className="py-3 px-4 font-bold text-slate-900">
                  <p>{deal.opportunityName}</p>
                  <p className="text-[10px] font-mono text-slate-400 font-normal">{deal.opportunityNumber}</p>
                </td>
                <td className="py-3 px-4 text-slate-700 font-medium">{deal.customer?.companyName}</td>
                <td className="py-3 px-4 font-bold text-slate-900">
                  SGD {Number(deal.estimatedValue).toLocaleString()}
                </td>
                <td className="py-3 px-4 text-emerald-600 font-semibold">{deal.probability}%</td>
                <td className="py-3 px-4">
                  <StatusBadge status={deal.stage} />
                </td>
                <td className="py-3 px-4 text-right">
                  <button
                    onClick={() => {
                      setSelectedOppForStage(deal);
                      setTargetStage('QUOTATION');
                    }}
                    className="px-2.5 py-1 rounded border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-100"
                  >
                    Update Stage
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Stage Transition Modal */}
      <Modal
        isOpen={!!selectedOppForStage}
        onClose={() => setSelectedOppForStage(null)}
        title={`Advance Deal Stage: ${selectedOppForStage?.opportunityNumber}`}
      >
        <form onSubmit={handleStageSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700">Target Stage *</label>
            <select
              value={targetStage}
              onChange={(e) => setTargetStage(e.target.value)}
              className="mt-1 w-full text-xs p-2.5 rounded-lg border border-slate-300 focus:outline-none focus:border-emerald-500"
            >
              {STAGES.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">Transition Reason / Notes</label>
            <textarea
              rows={3}
              value={transitionReason}
              onChange={(e) => setTransitionReason(e.target.value)}
              className="mt-1 w-full text-xs p-2.5 rounded-lg border border-slate-300 focus:outline-none focus:border-emerald-500"
              placeholder="e.g. Chemical testing samples approved by client QA. Moving to commercial quotation."
            />
          </div>

          <div className="pt-3 border-t border-slate-100 flex justify-end space-x-2">
            <button
              type="button"
              onClick={() => setSelectedOppForStage(null)}
              className="px-4 py-2 border border-slate-200 text-xs font-semibold rounded-lg text-slate-600 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={stageMutation.isPending}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg transition-colors"
            >
              {stageMutation.isPending ? 'Updating...' : 'Save Stage Change'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
