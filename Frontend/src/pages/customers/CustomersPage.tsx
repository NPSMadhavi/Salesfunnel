import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../../services/api';
import { Customer } from '../../types';
import { StatusBadge, LoadingSpinner, EmptyState, Modal } from '../../components/common';
import { Users, Plus, Phone, Mail, MapPin, Building, AlertCircle, Search, ExternalLink } from 'lucide-react';

export const CustomersPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  // Form State
  const [formData, setFormData] = useState({
    companyName: '',
    customerType: 'Commercial',
    industry: 'Pharmaceuticals',
    gstin: '',
    primaryEmail: '',
    primaryPhone: '',
    billingAddress: '',
    shippingAddress: '',
    state: 'Delhi',
    city: 'New Delhi',
    postalCode: '110020',
    contactName: '',
    contactEmail: '',
    contactPhone: '',
    designation: 'Purchasing Manager',
  });

  const { data: customers, isLoading } = useQuery({
    queryKey: ['customers', search],
    queryFn: async () => {
      const res: any = await api.get(`/customers?search=${search}`);
      return res.data as Customer[];
    },
  });

  const createMutation = useMutation({
    mutationFn: async (payload: any) => {
      const res: any = await api.post('/customers', payload);
      return res;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['customers'] });
      setIsCreateOpen(false);
      setErrorMessage('');
      setFormData({
        companyName: '',
        customerType: 'Commercial',
        industry: 'Pharmaceuticals',
        gstin: '',
        primaryEmail: '',
        primaryPhone: '',
        billingAddress: '',
        shippingAddress: '',
        state: 'Delhi',
        city: 'New Delhi',
        postalCode: '110020',
        contactName: '',
        contactEmail: '',
        contactPhone: '',
        designation: 'Purchasing Manager',
      });
    },
    onError: (err: any) => {
      setErrorMessage(err.message || 'Duplicate registration error');
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');

    const payload = {
      companyName: formData.companyName,
      customerType: formData.customerType,
      industry: formData.industry,
      gstin: formData.gstin || undefined,
      primaryEmail: formData.primaryEmail,
      primaryPhone: formData.primaryPhone,
      billingAddress: formData.billingAddress,
      shippingAddress: formData.shippingAddress || formData.billingAddress,
      country: 'India',
      state: formData.state,
      city: formData.city,
      postalCode: formData.postalCode,
      contacts: formData.contactName
        ? [
            {
              contactName: formData.contactName,
              email: formData.contactEmail || formData.primaryEmail,
              phone: formData.contactPhone || formData.primaryPhone,
              designation: formData.designation,
              isPrimary: true,
            },
          ]
        : [],
    };

    createMutation.mutate(payload);
  };

  if (isLoading) return <LoadingSpinner text="Loading authorized customers..." />;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Customer Master Directory</h1>
          <p className="text-xs text-slate-500 mt-1">
            Registered commercial accounts, Singapore UEN / GST registration validation, and primary contact details.
          </p>
        </div>

        <button
          onClick={() => {
            setErrorMessage('');
            setIsCreateOpen(true);
          }}
          className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold transition-colors flex items-center shadow-sm"
        >
          <Plus className="w-4 h-4 mr-1.5" />
          <span>Register New Customer</span>
        </button>
      </div>

      {/* Search Bar */}
      <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-sm flex items-center space-x-3">
        <Search className="w-4 h-4 text-slate-400 ml-1" />
        <input
          type="text"
          placeholder="Search by company name, UEN, GST Reg No, customer ID, or email..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full text-xs text-slate-900 placeholder-slate-400 focus:outline-none"
        />
      </div>

      {/* Customer Cards Grid */}
      {customers?.length === 0 ? (
        <EmptyState
          title="No Customers Found"
          description="Register your first customer account to begin generating leads and quotations."
          action={{ label: 'Register Customer', onClick: () => setIsCreateOpen(true) }}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {customers?.map((cust) => (
            <div
              key={cust.id}
              className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm hover:shadow-md transition-all flex flex-col justify-between"
            >
              <div>
                <div className="flex items-start justify-between">
                  <div>
                    <span className="text-[10px] font-bold text-slate-400 font-mono">{cust.customerNumber}</span>
                    <h3 className="text-base font-bold text-slate-900 mt-0.5">{cust.companyName}</h3>
                    <p className="text-xs text-slate-500">{cust.industry || 'Chemical Formulation'}</p>
                  </div>
                  <StatusBadge status={cust.customerStatus || 'ACTIVE'} />
                </div>

                {cust.gstin && (
                  <div className="mt-3 text-[11px] font-mono text-emerald-800 bg-emerald-50 px-2 py-1 rounded border border-emerald-200 inline-block font-semibold">
                    UEN / GST: {cust.gstin}
                  </div>
                )}

                <div className="mt-4 space-y-1.5 text-xs text-slate-600">
                  <div className="flex items-center space-x-2">
                    <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span className="truncate">{cust.primaryEmail}</span>
                  </div>
                  <div className="flex items-center space-x-2">
                    <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span>{cust.primaryPhone}</span>
                  </div>
                  <div className="flex items-start space-x-2">
                    <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                    <span className="line-clamp-2">
                      {cust.city}, {cust.state} - {cust.postalCode}
                    </span>
                  </div>
                </div>

                {/* Primary Contact Person */}
                {cust.contacts && cust.contacts.length > 0 && (
                  <div className="mt-3 pt-3 border-t border-slate-100 text-[11px] text-slate-700">
                    <p className="font-semibold text-slate-800">
                      Contact: {cust.contacts[0].contactName} ({cust.contacts[0].designation || 'Lead'})
                    </p>
                    <p className="text-slate-500">{cust.contacts[0].email}</p>
                  </div>
                )}
              </div>

              <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-400">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-slate-500 font-medium">Created By:</span>
                  <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                    cust.assignedUser?.role === 'SUPER_ADMIN'
                      ? 'bg-purple-100 text-purple-800'
                      : 'bg-emerald-100 text-emerald-800'
                  }`}>
                    {cust.assignedUser?.role === 'SUPER_ADMIN' ? 'Super Admin' : 'Sales Employee'}
                  </span>
                  <span className="text-slate-800 font-medium">{cust.assignedUser?.name || 'Assigned Rep'}</span>
                </div>
                <span className="shrink-0">
                  {cust._count?.orders || 0} Orders • {cust._count?.leads || 0} Leads
                </span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create Customer Modal */}
      <Modal isOpen={isCreateOpen} onClose={() => setIsCreateOpen(false)} title="Register Commercial Customer">
        {errorMessage && (
          <div className="mb-4 p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center space-x-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2">
              <label className="block text-xs font-semibold text-slate-700">Company Legal Name *</label>
              <input
                type="text"
                required
                value={formData.companyName}
                onChange={(e) => setFormData({ ...formData, companyName: e.target.value })}
                className="mt-1 w-full text-xs p-2.5 rounded-lg border border-slate-300 focus:outline-none focus:border-emerald-500"
                placeholder="e.g. Acme Industrial Solvents Pvt Ltd"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">Singapore UEN / GST Reg No</label>
              <input
                type="text"
                value={formData.gstin}
                onChange={(e) => setFormData({ ...formData, gstin: e.target.value })}
                className="mt-1 w-full text-xs p-2.5 rounded-lg border border-slate-300 focus:outline-none focus:border-emerald-500 font-mono uppercase"
                placeholder="e.g. 201912345M / M90371284X"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">Industry</label>
              <input
                type="text"
                value={formData.industry}
                onChange={(e) => setFormData({ ...formData, industry: e.target.value })}
                className="mt-1 w-full text-xs p-2.5 rounded-lg border border-slate-300 focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">Primary Email *</label>
              <input
                type="email"
                required
                value={formData.primaryEmail}
                onChange={(e) => setFormData({ ...formData, primaryEmail: e.target.value })}
                className="mt-1 w-full text-xs p-2.5 rounded-lg border border-slate-300 focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">Primary Phone *</label>
              <input
                type="tel"
                required
                value={formData.primaryPhone}
                onChange={(e) => setFormData({ ...formData, primaryPhone: e.target.value })}
                className="mt-1 w-full text-xs p-2.5 rounded-lg border border-slate-300 focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div className="col-span-2">
              <label className="block text-xs font-semibold text-slate-700">Billing Address *</label>
              <input
                type="text"
                required
                value={formData.billingAddress}
                onChange={(e) => setFormData({ ...formData, billingAddress: e.target.value })}
                className="mt-1 w-full text-xs p-2.5 rounded-lg border border-slate-300 focus:outline-none focus:border-emerald-500"
                placeholder="Unit, Industrial Area, Street"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">City & State *</label>
              <div className="grid grid-cols-2 gap-2 mt-1">
                <input
                  type="text"
                  required
                  value={formData.city}
                  onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                  className="w-full text-xs p-2.5 rounded-lg border border-slate-300"
                  placeholder="City"
                />
                <input
                  type="text"
                  required
                  value={formData.state}
                  onChange={(e) => setFormData({ ...formData, state: e.target.value })}
                  className="w-full text-xs p-2.5 rounded-lg border border-slate-300"
                  placeholder="State"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">Postal Code *</label>
              <input
                type="text"
                required
                value={formData.postalCode}
                onChange={(e) => setFormData({ ...formData, postalCode: e.target.value })}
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
              {createMutation.isPending ? 'Verifying...' : 'Save & Register'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
