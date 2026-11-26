import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../../services/api';
import { Product } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { StatusBadge, LoadingSpinner, Modal } from '../../components/common';
import { Package, ShieldAlert, FileText, Check, Plus, AlertCircle, Info, CheckCircle2, X } from 'lucide-react';

export const ProductsPage: React.FC = () => {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const isEmployee = user?.role === 'SALES_EMPLOYEE';

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [isSelectModalOpen, setIsSelectModalOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'ALL' | 'MY_ASSIGNED'>(isEmployee ? 'MY_ASSIGNED' : 'ALL');
  const [toast, setToast] = useState<{ type: 'success' | 'error' | 'info'; message: string } | null>(null);

  const showToast = React.useCallback((type: 'success' | 'error' | 'info', message: string) => {
    setToast({ type, message });
    setTimeout(() => setToast(null), 4000);
  }, []);

  // Fetch full catalog
  const { data: allProducts, isLoading: loadingAll } = useQuery({
    queryKey: ['products'],
    queryFn: async () => {
      const res: any = await api.get('/products');
      return res.data as Product[];
    },
  });

  // Fetch assigned products for sales employee
  const { data: myAssigned, isLoading: loadingAssigned } = useQuery({
    queryKey: ['my-assigned-products'],
    queryFn: async () => {
      const res: any = await api.get('/products/my-assigned');
      return res.data as Product[];
    },
    enabled: isEmployee,
  });

  // Save product selection mutation
  const selectMutation = useMutation({
    mutationFn: async (productIds: string[]) => {
      const res: any = await api.post('/products/select', { productIds });
      return res;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['my-assigned-products'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-stats'] });
      setIsSelectModalOpen(false);
    },
  });

  const openSelectionModal = () => {
    if (myAssigned) {
      setSelectedIds(myAssigned.map((p) => p.id));
    }
    setIsSelectModalOpen(true);
  };

  const toggleSelectProduct = (id: string) => {
    if (selectedIds.includes(id)) {
      setSelectedIds(selectedIds.filter((pId) => pId !== id));
    } else {
      if (selectedIds.length >= 3) {
        showToast('error', 'You can select a maximum of 3 products according to company sales policy.');
        return;
      }
      setSelectedIds([...selectedIds, id]);
    }
  };

  const handleSaveSelection = () => {
    if (selectedIds.length === 0) {
      showToast('error', 'You must select at least 1 product.');
      return;
    }
    selectMutation.mutate(selectedIds);
  };

  const displayedProducts = isEmployee && activeTab === 'MY_ASSIGNED' ? myAssigned || [] : allProducts || [];
  const isLoading = loadingAll || (isEmployee && loadingAssigned);

  if (isLoading) return <LoadingSpinner text="Loading chemical product catalog..." />;

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Chemical Product Catalog & Assignments</h1>
          <p className="text-xs text-slate-500 mt-1">
            Browse technical specifications, minimum order quantities (MOQ), and safety compliance data.
          </p>
        </div>

        {isEmployee && (
          <div className="flex items-center space-x-3">
            <div className="flex bg-slate-200 p-1 rounded-lg text-xs font-semibold">
              <button
                onClick={() => setActiveTab('MY_ASSIGNED')}
                className={`px-3 py-1.5 rounded-md transition-all ${
                  activeTab === 'MY_ASSIGNED' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                My Selected Products ({myAssigned?.length || 0})
              </button>
              <button
                onClick={() => setActiveTab('ALL')}
                className={`px-3 py-1.5 rounded-md transition-all ${
                  activeTab === 'ALL' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Full Catalog ({allProducts?.length || 0})
              </button>
            </div>

            <button
              onClick={openSelectionModal}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold transition-colors flex items-center shadow-sm"
            >
              <Package className="w-4 h-4 mr-1.5" />
              <span>Select Products (1–3)</span>
            </button>
          </div>
        )}
      </div>

      {/* Product Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {displayedProducts.map((product) => (
          <div
            key={product.id}
            className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm hover:shadow-md transition-all flex flex-col justify-between"
          >
            <div>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                    {product.category?.name || 'Chemical'}
                  </span>
                  <h3 className="text-base font-bold text-slate-900 mt-0.5">{product.name}</h3>
                  <p className="text-xs font-mono font-semibold text-emerald-700 mt-0.5">SKU: {product.sku}</p>
                </div>
                <StatusBadge status={product.stockIndicator || 'IN_STOCK'} />
              </div>

              <p className="text-xs text-slate-600 mt-3 line-clamp-2 leading-relaxed">{product.description}</p>

              {/* Technical Specifications */}
              <div className="mt-3 p-3 rounded-lg bg-slate-50 border border-slate-100 text-[11px] text-slate-700 space-y-1">
                <p>
                  <strong>Specs:</strong> {product.technicalSpecs || 'Standard industrial purity'}
                </p>
                <p>
                  <strong>Packaging:</strong> {product.uom} • <strong>MOQ:</strong> {product.minOrderQty} units
                </p>
                <p>
                  <strong>Lead Time:</strong> {product.leadTimeDays} business days
                </p>
              </div>

              {/* Hazardous compliance flag */}
              {product.hazardousFlag && (
                <div className="mt-2.5 flex items-center space-x-1.5 text-[11px] text-amber-700 bg-amber-50 px-2.5 py-1.5 rounded-lg border border-amber-200 font-medium">
                  <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                  <span>Hazardous Class Material — Requires DG compliant transport</span>
                </div>
              )}
            </div>

            <div className="mt-5 pt-3 border-t border-slate-100 flex items-center justify-between">
              <div>
                <span className="text-[10px] text-slate-400 block font-medium">Base Unit Price</span>
                <span className="text-base font-bold text-slate-900">
                  SGD {Number(product.basePrice).toLocaleString()}
                </span>
                <span className="text-[10px] text-slate-500 ml-1">/ {product.uom}</span>
              </div>

              <button
                onClick={() => showToast('info', `Safety Data Sheet: ${product.sdsUrl || 'Standard SDS file available on request.'}`)}
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 transition-colors flex items-center"
              >
                <FileText className="w-3.5 h-3.5 mr-1 text-slate-400" />
                <span>SDS Sheet</span>
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Product Selection Modal */}
      <Modal
        isOpen={isSelectModalOpen}
        onClose={() => setIsSelectModalOpen(false)}
        title="Select Assigned Products (Minimum 1, Maximum 3)"
      >
        <div className="space-y-4">
          <p className="text-xs text-slate-600 leading-relaxed">
            Choose between 1 and 3 chemical products to sell. You are authorized to prepare quotations and register orders
            for your selected products. Multiple representatives may select the same products.
          </p>

          <div className="space-y-2.5 max-h-80 overflow-y-auto custom-scrollbar pr-1">
            {allProducts?.map((p) => {
              const isSelected = selectedIds.includes(p.id);
              return (
                <div
                  key={p.id}
                  onClick={() => toggleSelectProduct(p.id)}
                  className={`p-3.5 rounded-xl border cursor-pointer transition-all flex items-center justify-between ${
                    isSelected
                      ? 'border-emerald-600 bg-emerald-50/50 shadow-sm'
                      : 'border-slate-200 hover:border-slate-300 bg-white'
                  }`}
                >
                  <div>
                    <p className="text-xs font-bold text-slate-900">{p.name}</p>
                    <p className="text-[11px] text-slate-500 font-mono mt-0.5">
                      {p.sku} • Base: SGD {Number(p.basePrice).toLocaleString()} / {p.uom}
                    </p>
                  </div>
                  <div
                    className={`w-5 h-5 rounded-md flex items-center justify-center border ${
                      isSelected ? 'bg-emerald-600 border-emerald-600 text-white' : 'border-slate-300'
                    }`}
                  >
                    {isSelected && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
            <span className="text-xs font-bold text-slate-700">
              Selected: <strong className="text-emerald-600">{selectedIds.length}</strong> / 3
            </span>
            <div className="flex space-x-2">
              <button
                type="button"
                onClick={() => setIsSelectModalOpen(false)}
                className="px-4 py-2 border border-slate-200 text-xs font-semibold rounded-lg text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveSelection}
                disabled={selectedIds.length === 0 || selectMutation.isPending}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg transition-colors disabled:opacity-50"
              >
                {selectMutation.isPending ? 'Saving...' : 'Confirm Selection'}
              </button>
            </div>
          </div>
        </div>
      </Modal>

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 flex items-start gap-3 bg-white rounded-xl shadow-2xl border border-slate-200/80 p-4 min-w-[320px] max-w-sm animate-in slide-in-from-bottom-3 fade-in duration-200">
          <div className={`p-1.5 rounded-lg shrink-0 ${toast.type === 'success' ? 'bg-emerald-50 text-emerald-600' : toast.type === 'info' ? 'bg-blue-50 text-blue-600' : 'bg-rose-50 text-rose-600'}`}>
            {toast.type === 'success' ? <CheckCircle2 className="w-5 h-5" /> : toast.type === 'info' ? <Info className="w-5 h-5" /> : <AlertCircle className="w-5 h-5" />}
          </div>
          <div className="flex-1 pr-2">
            <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider">{toast.type === 'success' ? 'Success' : toast.type === 'info' ? 'Info' : 'Error'}</h4>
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
