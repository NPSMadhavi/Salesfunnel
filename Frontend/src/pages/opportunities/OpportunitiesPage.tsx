import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../../services/api';
import { Opportunity, Customer, Product } from '../../types';
import { StatusBadge, LoadingSpinner, EmptyState, Modal } from '../../components/common';
import { Activity, Plus, TrendingUp, CheckCircle, ChevronRight, LayoutGrid, List } from 'lucide-react';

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
  const [viewMode, setViewMode] = useState<'KANBAN' | 'TABLE'>('KANBAN');
  const [isCreateOpen, setIsCreateOpen] = useState(false);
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

        <div className="flex items-center space-x-2">
          <div className="bg-slate-200 p-1 rounded-lg flex text-xs">
            <button
              onClick={() => setViewMode('KANBAN')}
              className={`p-1.5 rounded-md ${
                viewMode === 'KANBAN' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
            <button
              onClick={() => setViewMode('TABLE')}
              className={`p-1.5 rounded-md ${
                viewMode === 'TABLE' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              <List className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* KANBAN BOARD VIEW */}
      {viewMode === 'KANBAN' ? (
        <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-6 gap-3 min-h-[500px]">
          {STAGES.map((stage) => {
            const stageDeals = opportunities?.filter((o) => o.stage === stage.id) || [];
            const stageTotal = stageDeals.reduce((acc, d) => acc + Number(d.estimatedValue), 0);

            return (
              <div
                key={stage.id}
                className={`bg-slate-100/70 rounded-xl p-3 border-t-4 ${stage.color} flex flex-col justify-between`}
              >
                <div>
                  <div className="flex items-center justify-between pb-2 border-b border-slate-200 mb-3">
                    <span className="text-xs font-bold text-slate-800">{stage.name}</span>
                    <span className="text-[11px] font-bold px-1.5 py-0.5 rounded-full bg-white text-slate-600 shadow-sm">
                      {stageDeals.length}
                    </span>
                  </div>

                  <div className="space-y-2.5">
                    {stageDeals.map((deal) => (
                      <div
                        key={deal.id}
                        className="bg-white rounded-lg p-3 border border-slate-200 shadow-sm hover:shadow transition-all"
                      >
                        <span className="text-[10px] font-mono font-bold text-slate-400">{deal.opportunityNumber}</span>
                        <h4 className="text-xs font-bold text-slate-900 mt-0.5">{deal.opportunityName}</h4>
                        <p className="text-[11px] text-slate-500 truncate">{deal.customer?.companyName}</p>

                        <div className="mt-2.5 pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
                          <span className="font-bold text-slate-800">
                            SGD {Number(deal.estimatedValue).toLocaleString()}
                          </span>
                          <span className="text-[10px] font-semibold text-emerald-600">{deal.probability}% Prob</span>
                        </div>

                        <button
                          onClick={() => {
                            setSelectedOppForStage(deal);
                            setTargetStage(deal.stage === 'QUALIFICATION' ? 'NEEDS_ANALYSIS' : 'WON');
                          }}
                          className="mt-2.5 w-full py-1 text-[10px] font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-50 border border-slate-200 rounded transition-colors flex items-center justify-center"
                        >
                          <span>Move Stage</span>
                          <ChevronRight className="w-3 h-3 ml-0.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-200/60 mt-3 text-[10px] font-bold text-slate-500 text-center">
                  Total: SGD {stageTotal.toLocaleString()}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* TABLE VIEW */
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
      )}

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
