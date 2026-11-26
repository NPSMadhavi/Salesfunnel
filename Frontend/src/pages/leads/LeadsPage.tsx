import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../../services/api';
import { Lead, Product, Customer } from '../../types';
import { StatusBadge, LoadingSpinner, EmptyState, Modal } from '../../components/common';
import { Target, Plus, Phone, Mail, Calendar, ArrowRight, Activity, Clock, CheckCircle2, AlertTriangle, X } from 'lucide-react';

export const LeadsPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [selectedLeadForConvert, setSelectedLeadForConvert] = useState<Lead | null>(null);
  const [selectedLeadForActivity, setSelectedLeadForActivity] = useState<Lead | null>(null);
  const [selectedLeadForHistory, setSelectedLeadForHistory] = useState<Lead | null>(null);
  const [statusChangeModal, setStatusChangeModal] = useState<{ lead: Lead; targetStatus: string; reason: string } | null>(null);
  const [toast, setToast] = useState<{ id: number; type: 'success' | 'error'; message: string } | null>(null);

  const showToast = (type: 'success' | 'error', message: string) => {
    const id = Date.now();
    setToast({ id, type, message });
  };

  React.useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => {
      setToast((curr) => (curr?.id === toast.id ? null : curr));
    }, 3500);
    return () => clearTimeout(timer);
  }, [toast]);

  // Form states
  const [leadForm, setLeadForm] = useState({
    leadName: '',
    companyName: '',
    contactPerson: '',
    email: '',
    phone: '',
    source: 'Website',
    interestedProductId: '',
    expectedQuantity: 5,
    estimatedValue: 100000,
    description: '',
    followUpDate: '',
  });

  const [convertForm, setConvertForm] = useState({
    opportunityName: '',
    estimatedValue: 100000,
    probability: 60,
  });

  const [activityForm, setActivityForm] = useState({
    type: 'CALL',
    subject: '',
    description: '',
    followUpDate: '',
  });

  // Fetch leads
  const { data: leads, isLoading } = useQuery({
    queryKey: ['leads'],
    queryFn: async () => {
      const res: any = await api.get('/leads');
      return res.data as Lead[];
    },
  });

  // Fetch products for dropdown
  const { data: products } = useQuery({
    queryKey: ['products'],
    queryFn: async () => {
      const res: any = await api.get('/products');
      return res.data as Product[];
    },
  });

  // Fetch status history for selected lead
  const { data: statusHistory, isLoading: isLoadingHistory } = useQuery({
    queryKey: ['lead-history', selectedLeadForHistory?.id],
    queryFn: async () => {
      if (!selectedLeadForHistory) return [];
      const res: any = await api.get(`/leads/${selectedLeadForHistory.id}/history`);
      return res.data;
    },
    enabled: !!selectedLeadForHistory,
  });

  // Create lead mutation
  const createMutation = useMutation({
    mutationFn: async (payload: any) => {
      const res: any = await api.post('/leads', payload);
      return res;
    },
    onSuccess: (res: any) => {
      queryClient.invalidateQueries({ queryKey: ['leads'] });
      setIsCreateOpen(false);
      showToast('success', res?.message || 'Lead inquiry created successfully with status NEW.');
    },
    onError: (err: any) => {
      showToast('error', err?.message || 'Failed to create lead inquiry');
    },
  });

  // Manual status update mutation
  const updateStatusMutation = useMutation({
    mutationFn: async ({ id, status, reason }: { id: string; status: string; reason?: string }) => {
      const res: any = await api.put(`/leads/${id}/status`, { status, reason });
      return res;
    },
    onSuccess: (res: any, variables) => {
      queryClient.setQueryData(['leads'], (old: any) => {
        if (!old) return old;
        return old.map((l: Lead) => (l.id === variables.id ? { ...l, status: variables.status as any } : l));
      });
      queryClient.invalidateQueries({ queryKey: ['leads'] });
      queryClient.invalidateQueries({ queryKey: ['lead-history', variables.id] });
      setStatusChangeModal(null);
      showToast('success', res?.message || `Lead status updated to ${variables.status} successfully.`);
    },
    onError: (err: any) => {
      showToast('error', err?.message || 'Failed to update lead status');
    },
  });

  // Convert lead mutation
  const convertMutation = useMutation({
    mutationFn: async ({ id, payload }: { id: string; payload: any }) => {
      const res: any = await api.post(`/leads/${id}/convert`, payload);
      return res;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['leads'] });
      queryClient.invalidateQueries({ queryKey: ['opportunities'] });
      setSelectedLeadForConvert(null);
      showToast('success', 'Lead successfully converted to Opportunity! Status set to CONVERTED.');
    },
    onError: (err: any) => {
      showToast('error', err?.message || 'Failed to convert lead to opportunity');
    },
  });

  // Activity mutation
  const activityMutation = useMutation({
    mutationFn: async ({ id, payload }: { id: string; payload: any }) => {
      const res: any = await api.post(`/leads/${id}/activities`, payload);
      return res;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['leads'] });
      setSelectedLeadForActivity(null);
      showToast('success', 'Customer activity logged without altering lead status.');
    },
    onError: (err: any) => {
      showToast('error', err?.message || 'Failed to log activity');
    },
  });

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    createMutation.mutate(leadForm);
  };

  const handleConvertSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedLeadForConvert) return;
    convertMutation.mutate({
      id: selectedLeadForConvert.id,
      payload: convertForm,
    });
  };

  const handleActivitySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedLeadForActivity) return;
    activityMutation.mutate({
      id: selectedLeadForActivity.id,
      payload: activityForm,
    });
  };

  if (isLoading) return <LoadingSpinner text="Loading leads..." />;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Lead Inquiries & Qualification</h1>
          <p className="text-xs text-slate-500 mt-1">
            Capture commercial inquiries, log call activities, and convert qualified leads to opportunities.
          </p>
        </div>

        <button
          onClick={() => setIsCreateOpen(true)}
          className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold transition-colors flex items-center shadow-sm"
        >
          <Plus className="w-4 h-4 mr-1.5" />
          <span>New Lead Inquiry</span>
        </button>
      </div>

      {/* Leads Table */}
      {leads?.length === 0 ? (
        <EmptyState
          title="No Leads Found"
          description="Register a new lead inquiry from an exhibition, email, or customer call."
          action={{ label: 'Create Lead', onClick: () => setIsCreateOpen(true) }}
        />
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase font-semibold">
                <tr>
                  <th className="py-3 px-4">Lead / Reference</th>
                  <th className="py-3 px-4">Company & Contact</th>
                  <th className="py-3 px-4">Product Interest</th>
                  <th className="py-3 px-4">Estimated Value</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {leads?.map((lead) => (
                  <tr key={lead.id} className="hover:bg-slate-50/50 transition-colors">
                    <td className="py-3 px-4">
                      <p className="font-bold text-slate-900">{lead.leadName}</p>
                      <p className="text-[10px] text-slate-400 font-mono mt-0.5">{lead.leadNumber} • {lead.source}</p>
                    </td>

                    <td className="py-3 px-4">
                      <p className="font-semibold text-slate-800">{lead.companyName}</p>
                      <p className="text-[11px] text-slate-500">{lead.contactPerson} • {lead.phone}</p>
                    </td>

                    <td className="py-3 px-4">
                      <span className="font-medium text-slate-700">
                        {lead.interestedProduct?.name || 'Chemical Solvent / Polymer'}
                      </span>
                      {lead.expectedQuantity && (
                        <p className="text-[10px] text-slate-400">Qty: {lead.expectedQuantity} units</p>
                      )}
                    </td>

                    <td className="py-3 px-4 font-bold text-slate-900">
                      SGD {Number(lead.estimatedValue || 0).toLocaleString()}
                    </td>

                    <td className="py-3 px-4">
                      {lead.status === 'CONVERTED' ? (
                        <StatusBadge status="CONVERTED" />
                      ) : (
                        <div className="flex items-center gap-1.5">
                          <select
                            value={lead.status}
                            disabled={updateStatusMutation.isPending}
                            onChange={(e) => {
                              const newStatus = e.target.value;
                              if (newStatus === lead.status) return;
                              if (newStatus === 'LOST' || newStatus === 'DISQUALIFIED') {
                                setStatusChangeModal({
                                  lead,
                                  targetStatus: newStatus,
                                  reason: '',
                                });
                              } else {
                                updateStatusMutation.mutate({
                                  id: lead.id,
                                  status: newStatus,
                                });
                              }
                            }}
                            className={`text-[11px] font-semibold rounded-lg px-2 py-1 border shadow-2xs focus:outline-none focus:ring-1 cursor-pointer transition-colors ${
                              lead.status === 'QUALIFIED'
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-300 focus:ring-emerald-500'
                                : lead.status === 'CONTACTED'
                                ? 'bg-blue-50 text-blue-800 border-blue-300 focus:ring-blue-500'
                                : lead.status === 'LOST'
                                ? 'bg-amber-50 text-amber-800 border-amber-300 focus:ring-amber-500'
                                : lead.status === 'DISQUALIFIED'
                                ? 'bg-rose-50 text-rose-800 border-rose-300 focus:ring-rose-500'
                                : 'bg-slate-50 text-slate-700 border-slate-300 focus:ring-slate-500'
                            }`}
                          >
                            <option value="NEW">NEW</option>
                            <option value="CONTACTED">CONTACTED</option>
                            <option value="QUALIFIED">QUALIFIED</option>
                            <option value="LOST">LOST</option>
                            <option value="DISQUALIFIED">DISQUALIFIED</option>
                          </select>
                        </div>
                      )}
                    </td>

                    <td className="py-3 px-4 text-right space-x-1.5">
                      <button
                        type="button"
                        title="View Status History & Timeline"
                        onClick={() => setSelectedLeadForHistory(lead)}
                        className="px-2 py-1 rounded border border-slate-200 text-[11px] font-semibold text-slate-600 hover:bg-slate-100 transition-colors inline-flex items-center gap-1"
                      >
                        <Clock className="w-3 h-3 text-indigo-500" />
                        <span>History</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setSelectedLeadForActivity(lead);
                          setActivityForm({ type: 'CALL', subject: '', description: '', followUpDate: '' });
                        }}
                        className="px-2 py-1 rounded border border-slate-200 text-[11px] font-semibold text-slate-600 hover:bg-slate-100 transition-colors"
                      >
                        + Activity
                      </button>

                      {lead.status === 'CONVERTED' ? (
                        <span className="px-2 py-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 rounded border border-emerald-200 inline-block">
                          Converted ✓
                        </span>
                      ) : lead.status === 'QUALIFIED' ? (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedLeadForConvert(lead);
                            setConvertForm({
                              opportunityName: `${lead.companyName} - Deal`,
                              estimatedValue: Number(lead.estimatedValue || 100000),
                              probability: 70,
                            });
                          }}
                          className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold transition-colors shadow-2xs"
                        >
                          Convert →
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled
                          title="Lead must be in QUALIFIED status before converting to Opportunity"
                          className="px-2.5 py-1 rounded bg-slate-100 border border-slate-200 text-slate-400 text-[11px] font-medium cursor-not-allowed"
                        >
                          Convert →
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Create Lead Modal */}
      <Modal isOpen={isCreateOpen} onClose={() => setIsCreateOpen(false)} title="Create New Lead Inquiry">
        <form onSubmit={handleCreateSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2">
              <label className="block text-xs font-semibold text-slate-700">Lead Inquiry Title *</label>
              <input
                type="text"
                required
                value={leadForm.leadName}
                onChange={(e) => setLeadForm({ ...leadForm, leadName: e.target.value })}
                className="mt-1 w-full text-xs p-2.5 rounded-lg border border-slate-300 focus:outline-none focus:border-emerald-500"
                placeholder="e.g. Bulk requirement of Isopropyl Alcohol 99.8%"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">Company Name *</label>
              <input
                type="text"
                required
                value={leadForm.companyName}
                onChange={(e) => setLeadForm({ ...leadForm, companyName: e.target.value })}
                className="mt-1 w-full text-xs p-2.5 rounded-lg border border-slate-300 focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">Contact Person *</label>
              <input
                type="text"
                required
                value={leadForm.contactPerson}
                onChange={(e) => setLeadForm({ ...leadForm, contactPerson: e.target.value })}
                className="mt-1 w-full text-xs p-2.5 rounded-lg border border-slate-300 focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">Email Address *</label>
              <input
                type="email"
                required
                value={leadForm.email}
                onChange={(e) => setLeadForm({ ...leadForm, email: e.target.value })}
                className="mt-1 w-full text-xs p-2.5 rounded-lg border border-slate-300 focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">Phone Number *</label>
              <input
                type="tel"
                required
                value={leadForm.phone}
                onChange={(e) => setLeadForm({ ...leadForm, phone: e.target.value })}
                className="mt-1 w-full text-xs p-2.5 rounded-lg border border-slate-300 focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">Interested Product</label>
              <select
                value={leadForm.interestedProductId}
                onChange={(e) => setLeadForm({ ...leadForm, interestedProductId: e.target.value })}
                className="mt-1 w-full text-xs p-2.5 rounded-lg border border-slate-300 focus:outline-none focus:border-emerald-500"
              >
                <option value="">-- Select Product --</option>
                {products?.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.sku})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">Lead Source</label>
              <select
                value={leadForm.source}
                onChange={(e) => setLeadForm({ ...leadForm, source: e.target.value })}
                className="mt-1 w-full text-xs p-2.5 rounded-lg border border-slate-300 focus:outline-none focus:border-emerald-500"
              >
                <option value="Website">Website</option>
                <option value="Email">Email</option>
                <option value="WhatsApp">WhatsApp</option>
                <option value="Phone Call">Phone Call</option>
                <option value="Exhibition">Exhibition / Trade Fair</option>
                <option value="Referral">Referral</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">Expected Quantity (Units)</label>
              <input
                type="number"
                value={leadForm.expectedQuantity}
                onChange={(e) => setLeadForm({ ...leadForm, expectedQuantity: Number(e.target.value) })}
                className="mt-1 w-full text-xs p-2.5 rounded-lg border border-slate-300"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">Estimated Deal Value (SGD)</label>
              <input
                type="number"
                value={leadForm.estimatedValue}
                onChange={(e) => setLeadForm({ ...leadForm, estimatedValue: Number(e.target.value) })}
                className="mt-1 w-full text-xs p-2.5 rounded-lg border border-slate-300"
              />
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
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg transition-colors disabled:opacity-50"
            >
              {createMutation.isPending ? 'Saving...' : 'Create Lead'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Convert Lead to Opportunity Modal */}
      <Modal
        isOpen={!!selectedLeadForConvert}
        onClose={() => setSelectedLeadForConvert(null)}
        title={`Convert Lead: ${selectedLeadForConvert?.leadNumber}`}
      >
        <form onSubmit={handleConvertSubmit} className="space-y-4">
          <p className="text-xs text-slate-600">
            Converting will associate or create the Customer record, open a qualified Opportunity deal, and preserve all
            prior activity logs.
          </p>

          <div>
            <label className="block text-xs font-semibold text-slate-700">Opportunity Deal Name *</label>
            <input
              type="text"
              required
              value={convertForm.opportunityName}
              onChange={(e) => setConvertForm({ ...convertForm, opportunityName: e.target.value })}
              className="mt-1 w-full text-xs p-2.5 rounded-lg border border-slate-300 focus:outline-none focus:border-emerald-500"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Deal Value (SGD) *</label>
              <input
                type="number"
                required
                value={convertForm.estimatedValue}
                onChange={(e) => setConvertForm({ ...convertForm, estimatedValue: Number(e.target.value) })}
                className="mt-1 w-full text-xs p-2.5 rounded-lg border border-slate-300 focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">Win Probability (%)</label>
              <input
                type="number"
                min="0"
                max="100"
                value={convertForm.probability}
                onChange={(e) => setConvertForm({ ...convertForm, probability: Number(e.target.value) })}
                className="mt-1 w-full text-xs p-2.5 rounded-lg border border-slate-300 focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 flex justify-end space-x-2">
            <button
              type="button"
              onClick={() => setSelectedLeadForConvert(null)}
              className="px-4 py-2 border border-slate-200 text-xs font-semibold rounded-lg text-slate-600 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={convertMutation.isPending}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg transition-colors disabled:opacity-50"
            >
              {convertMutation.isPending ? 'Converting...' : 'Convert to Opportunity'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Log Activity Modal */}
      <Modal
        isOpen={!!selectedLeadForActivity}
        onClose={() => setSelectedLeadForActivity(null)}
        title={`Log Follow-up Activity for ${selectedLeadForActivity?.leadName}`}
      >
        <form onSubmit={handleActivitySubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Activity Type</label>
              <select
                value={activityForm.type}
                onChange={(e) => setActivityForm({ ...activityForm, type: e.target.value })}
                className="mt-1 w-full text-xs p-2.5 rounded-lg border border-slate-300"
              >
                <option value="CALL">Phone Call</option>
                <option value="EMAIL">Email Sent</option>
                <option value="MEETING">Client Meeting</option>
                <option value="NOTE">General Note</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">Subject *</label>
              <input
                type="text"
                required
                value={activityForm.subject}
                onChange={(e) => setActivityForm({ ...activityForm, subject: e.target.value })}
                className="mt-1 w-full text-xs p-2.5 rounded-lg border border-slate-300"
                placeholder="e.g. Call regarding delivery timeline"
              />
            </div>

            <div className="col-span-2">
              <label className="block text-xs font-semibold text-slate-700">Notes / Discussion Summary</label>
              <textarea
                rows={3}
                value={activityForm.description}
                onChange={(e) => setActivityForm({ ...activityForm, description: e.target.value })}
                className="mt-1 w-full text-xs p-2.5 rounded-lg border border-slate-300"
              />
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 flex justify-end space-x-2">
            <button
              type="button"
              onClick={() => setSelectedLeadForActivity(null)}
              className="px-4 py-2 border border-slate-200 text-xs font-semibold rounded-lg text-slate-600 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={activityMutation.isPending}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg transition-colors"
            >
              Log Activity
            </button>
          </div>
        </form>
      </Modal>

      {/* Reason Modal for LOST or DISQUALIFIED Status */}
      {statusChangeModal && (
        <Modal
          isOpen={!!statusChangeModal}
          onClose={() => setStatusChangeModal(null)}
          title={`Mark Lead as ${statusChangeModal.targetStatus}`}
        >
          <div className="space-y-4">
            <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-800">
              Please specify the mandatory reason for marking lead{' '}
              <span className="font-bold">{statusChangeModal.lead.leadNumber}</span> ({statusChangeModal.lead.companyName}) as{' '}
              <span className="font-bold">{statusChangeModal.targetStatus}</span>. This reason will be recorded in the status audit history.
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {statusChangeModal.targetStatus === 'LOST' ? 'Loss Reason *' : 'Disqualification Reason *'}
              </label>
              <textarea
                required
                rows={3}
                value={statusChangeModal.reason}
                onChange={(e) => setStatusChangeModal({ ...statusChangeModal, reason: e.target.value })}
                placeholder={
                  statusChangeModal.targetStatus === 'LOST'
                    ? 'e.g. Customer purchased from competitor / budget constraints / project delayed'
                    : 'e.g. Invalid contact info / does not meet minimum quantity / outside serviceable territory'
                }
                className="w-full text-xs p-2.5 rounded-lg border border-slate-300 focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setStatusChangeModal(null)}
                className="px-4 py-2 border rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={updateStatusMutation.isPending || !statusChangeModal.reason.trim()}
                onClick={() => {
                  updateStatusMutation.mutate({
                    id: statusChangeModal.lead.id,
                    status: statusChangeModal.targetStatus,
                    reason: statusChangeModal.reason.trim(),
                  });
                }}
                className={`px-4 py-2 text-white rounded-lg text-xs font-semibold disabled:opacity-50 ${
                  statusChangeModal.targetStatus === 'LOST'
                    ? 'bg-amber-600 hover:bg-amber-700'
                    : 'bg-rose-600 hover:bg-rose-700'
                }`}
              >
                {updateStatusMutation.isPending ? 'Updating...' : `Confirm ${statusChangeModal.targetStatus}`}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Lead Status History & Audit Timeline Modal */}
      {selectedLeadForHistory && (
        <Modal
          isOpen={!!selectedLeadForHistory}
          onClose={() => setSelectedLeadForHistory(null)}
          title={`Status History & Timeline: ${selectedLeadForHistory.leadNumber}`}
        >
          <div className="space-y-4">
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-between text-xs">
              <div>
                <span className="font-bold text-slate-900">{selectedLeadForHistory.companyName}</span>
                <span className="text-slate-500 ml-2">({selectedLeadForHistory.contactPerson})</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-slate-500">Current Status:</span>
                <StatusBadge status={selectedLeadForHistory.status} />
              </div>
            </div>

            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 mb-2">
                Status Transition Audit Trail
              </h4>
              {isLoadingHistory ? (
                <div className="text-xs text-slate-500 py-4 text-center">Loading status history...</div>
              ) : !statusHistory || statusHistory.length === 0 ? (
                <div className="text-xs text-slate-400 py-3 text-center bg-slate-50 rounded-lg">
                  No previous status transitions recorded. Lead is currently in its initial status.
                </div>
              ) : (
                <div className="space-y-2 max-h-56 overflow-y-auto">
                  {statusHistory.map((item: any) => (
                    <div
                      key={item.id}
                      className="p-2.5 rounded-lg border border-slate-200 bg-white text-xs flex flex-col gap-1 shadow-2xs"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span className="px-1.5 py-0.5 rounded bg-slate-100 font-semibold text-slate-700 text-[10px]">
                            {item.fromStatus}
                          </span>
                          <span className="text-slate-400">→</span>
                          <span className="px-1.5 py-0.5 rounded bg-indigo-50 font-semibold text-indigo-700 text-[10px]">
                            {item.toStatus}
                          </span>
                        </div>
                        <span className="text-[10px] text-slate-400">
                          {new Date(item.createdAt).toLocaleString()}
                        </span>
                      </div>
                      <p className="text-slate-700 font-medium mt-0.5">{item.reason}</p>
                      <p className="text-[10px] text-slate-400">
                        Updated by: {item.actor?.name || item.actor?.email || 'Sales Employee'}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex justify-end pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setSelectedLeadForHistory(null)}
                className="px-4 py-2 bg-slate-900 text-white rounded-lg text-xs font-semibold hover:bg-slate-800"
              >
                Close
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Floating Bottom Toastify Notification */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 flex items-start gap-3 bg-white rounded-xl shadow-2xl border border-slate-200/80 p-4 min-w-[320px] max-w-sm transition-all transform animate-in slide-in-from-bottom-3 fade-in duration-200">
          <div
            className={`p-1.5 rounded-lg shrink-0 ${
              toast.type === 'success' ? 'bg-emerald-50 text-emerald-600' : 'bg-rose-50 text-rose-600'
            }`}
          >
            {toast.type === 'success' ? (
              <CheckCircle2 className="w-5 h-5" />
            ) : (
              <AlertTriangle className="w-5 h-5" />
            )}
          </div>
          <div className="flex-1 pr-2">
            <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
              {toast.type === 'success' ? 'Success' : 'Notice'}
            </h4>
            <p className="text-sm font-medium text-slate-600 mt-0.5">{toast.message}</p>
          </div>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="text-slate-400 hover:text-slate-600 p-1 rounded-md hover:bg-slate-100 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
};
