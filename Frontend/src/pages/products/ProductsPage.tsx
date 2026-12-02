import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../../services/api';
import { Product } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { StatusBadge, LoadingSpinner, Modal } from '../../components/common';
import { Package, ShieldAlert, Check, Plus, AlertCircle, Info, CheckCircle2, X } from 'lucide-react';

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

  // Fetch product selection policy (min/max/approval)
  const { data: selectionPolicy } = useQuery({
    queryKey: ['product-selection-policy'],
    queryFn: async () => {
      const res: any = await api.get('/products/policy');
      return res.data as {
        minProductSelections: number;
        maxProductSelections: number;
        requireApprovalForProductSelection: boolean;
        displayOnlyEligibleProducts: boolean;
      };
    },
  });

  const minSelections = selectionPolicy?.minProductSelections ?? 1;
  const maxSelections = selectionPolicy?.maxProductSelections ?? 3;

  // Fetch eligible catalog for sales employees, or full catalog for other roles
  const { data: allProducts, isLoading: loadingAll } = useQuery({
    queryKey: ['products', isEmployee ? 'eligible' : 'all'],
    queryFn: async () => {
      const res: any = await api.get(isEmployee ? '/products/eligible' : '/products');
      return res.data as Product[];
    },
  });

  // Fetch assigned products for sales employee
  const { data: myAssigned, isLoading: loadingAssigned } = useQuery({
    queryKey: ['my-assigned-products'],
    queryFn: async () => {
      const res: any = await api.get('/products/my-assigned');
      return res.data as (Product & { assignmentStatus?: string; approvalStatus?: string })[];
    },
    enabled: isEmployee,
  });

  // Save product selection mutation
  const selectMutation = useMutation({
    mutationFn: async (productIds: string[]) => {
      const res: any = await api.post('/products/select', { productIds });
      return res;
    },
    onSuccess: (res: any) => {
      queryClient.invalidateQueries({ queryKey: ['my-assigned-products'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-stats'] });
      setIsSelectModalOpen(false);
      showToast('success', res?.message || 'Product selection saved successfully.');
    },
    onError: (err: any) => {
      showToast('error', err?.response?.data?.message || 'Failed to save product selection.');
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
      if (selectedIds.length >= maxSelections) {
        showToast('error', `You can select a maximum of ${maxSelections} product(s) according to company sales policy.`);
        return;
      }
      setSelectedIds([...selectedIds, id]);
    }
  };

  const handleSaveSelection = () => {
    if (selectedIds.length < minSelections) {
      showToast('error', `You must select at least ${minSelections} product(s).`);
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
              <span>Select Products ({minSelections}–{maxSelections})</span>
            </button>
          </div>
        )}
      </div>

      {/* Products List Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase font-semibold">
            <tr>
              <th className="py-3 px-4">Product & SKU</th>
              <th className="py-3 px-4">Category</th>
              <th className="py-3 px-4">Specifications & MOQ</th>
              <th className="py-3 px-4">Base Unit Price</th>
              <th className="py-3 px-4">Stock Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {displayedProducts.map((product) => {
              const availableQty = Number(product.totalAvailableStock ?? product.availableQuantity ?? 0);
              const liveStatus =
                availableQty <= 0
                  ? 'OUT_OF_STOCK'
                  : product.stockIndicator || 'IN_STOCK';
              const stockTone =
                liveStatus === 'OUT_OF_STOCK'
                  ? 'text-rose-700 bg-rose-50 border-rose-200'
                  : liveStatus === 'LOW_STOCK'
                  ? 'text-amber-700 bg-amber-50 border-amber-200'
                  : 'text-emerald-700 bg-emerald-50 border-emerald-200';

              return (
              <tr key={product.id} className="hover:bg-slate-50/70 transition-colors">
                <td className="py-3 px-4">
                  <p className="font-bold text-slate-900 text-sm">{product.name}</p>
                  <div className="flex flex-wrap items-center gap-2 mt-1">
                    <span className="text-[11px] font-mono font-semibold text-emerald-700">SKU: {product.sku}</span>
                    <span className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded border ${stockTone}`}>
                      Available Stock: <strong className="font-bold">{availableQty} {product.uom}</strong>
                    </span>
                    {product.hazardousFlag && (
                      <span className="inline-flex items-center gap-1 text-[10px] text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200 font-semibold">
                        <ShieldAlert className="w-3 h-3 shrink-0" />
                        Hazchem
                      </span>
                    )}
                  </div>
                </td>

                <td className="py-3 px-4 text-slate-600 font-medium">
                  {product.category?.name || 'Chemical'}
                </td>

                <td className="py-3 px-4 text-slate-600">
                  <p>{product.technicalSpecs || 'Standard industrial purity'}</p>
                  <p className="text-[10px] text-slate-400 mt-0.5">
                    Pack: {product.uom} • MOQ: {product.minOrderQty} • Lead: {product.leadTimeDays} days
                  </p>
                </td>

                <td className="py-3 px-4 font-bold text-slate-900 whitespace-nowrap">
                  SGD {Number(product.basePrice).toLocaleString()}{' '}
                  <span className="text-[10px] text-slate-500 font-normal">/ {product.uom}</span>
                </td>

                <td className="py-3 px-4">
                  <div className="flex flex-col items-start gap-1">
                    <StatusBadge status={liveStatus} />
                    <span className="text-[11px] font-semibold text-slate-700">
                      {availableQty} {product.uom}
                    </span>
                  </div>
                </td>
              </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Product Selection Modal */}
      <Modal
        isOpen={isSelectModalOpen}
        onClose={() => setIsSelectModalOpen(false)}
        title={`Select Assigned Products (Minimum ${minSelections}, Maximum ${maxSelections})`}
      >
        <div className="space-y-4">
          <p className="text-xs text-slate-600 leading-relaxed">
            Choose between {minSelections} and {maxSelections} eligible chemical products to sell in your territory. You are authorized to prepare quotations and register orders
            for your selected products. Multiple representatives may select the same products.
            {selectionPolicy?.requireApprovalForProductSelection && (
              <span className="block mt-1 text-amber-700 font-semibold">
                Note: Super Admin approval is required before new product selections become active.
              </span>
            )}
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
                      {p.sku} • Base: SGD {Number(p.basePrice).toLocaleString()} / {p.uom} • Available: {Number(p.totalAvailableStock ?? p.availableQuantity ?? 0)} {p.uom}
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
              Selected: <strong className="text-emerald-600">{selectedIds.length}</strong> / {maxSelections}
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
