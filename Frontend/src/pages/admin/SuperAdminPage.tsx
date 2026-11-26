import React from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../../services/api';
import { DashboardPage } from '../reports/DashboardPage';
import {
  LayoutDashboard,
  Users,
  Package,
  Link2,
  Shield,
  Settings,
  Percent,
  CheckSquare,
  CreditCard,
  Award,
  FileText,
  Plus,
  KeyRound,
  Activity,
  Power,
  Trash2,
  Pencil,
  Eye,
  CheckCircle2,
  AlertTriangle,
  X,
  Building2,
  Search,
  Filter,
  Mail,
  Phone,
  MapPin,
  Building,
  Globe,
  UserCheck,
  Target,
  TrendingUp,
  Check,
  Clock,
  Compass,
} from 'lucide-react';

type AdminTab =
  | 'dashboard'
  | 'employees'
  | 'customers'
  | 'products'
  | 'assignments'
  | 'roles'
  | 'system'
  | 'pricing'
  | 'approvals'
  | 'finance'
  | 'payments'
  | 'commissions'
  | 'audit';

const TABS: { id: AdminTab; label: string; icon: React.ElementType }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'employees', label: 'Employee Management', icon: Users },
  { id: 'customers', label: 'Customer Management', icon: Building2 },
  { id: 'products', label: 'Product Management', icon: Package },
  { id: 'assignments', label: 'Product Assignment', icon: Link2 },
  { id: 'roles', label: 'Role & Permissions', icon: Shield },
  { id: 'system', label: 'System Config', icon: Settings },
  { id: 'pricing', label: 'Pricing & Discount', icon: Percent },
  { id: 'approvals', label: 'Approval Rules', icon: CheckSquare },
  { id: 'payments', label: 'Payment Policies', icon: CreditCard },
  { id: 'commissions', label: 'Commission Config', icon: Award },
  { id: 'audit', label: 'Reports & Audit Logs', icon: FileText },
];

const renderCategory = (cat: any, fallback = 'Chemical') => {
  if (!cat) return fallback;
  if (typeof cat === 'object') return cat.name || cat.code || fallback;
  return String(cat);
};

export const SuperAdminPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = (searchParams.get('tab') as AdminTab) || 'employees';
  const setActiveTab = (tab: AdminTab) => setSearchParams({ tab });
  const [showCreateEmp, setShowCreateEmp] = React.useState(false);
  const [newEmp, setNewEmp] = React.useState({
    email: '',
    password: '',
    name: '',
    role: 'SALES_EMPLOYEE',
    territory: 'North America',
    department: 'Sales',
  });
  const [deleteTarget, setDeleteTarget] = React.useState<any | null>(null);
  const [editTarget, setEditTarget] = React.useState<any | null>(null);
  const [editForm, setEditForm] = React.useState({
    name: '',
    role: 'SALES_EMPLOYEE',
    territory: 'Global',
    status: 'ACTIVE',
    password: '',
  });

  // Product Management States
  const [showCreateProduct, setShowCreateProduct] = React.useState(false);
  const [newProduct, setNewProduct] = React.useState({
    sku: '',
    name: '',
    categoryName: 'Industrial Solvents',
    basePrice: '',
    uom: 'KG',
    status: 'ACTIVE',
  });
  const [viewProductTarget, setViewProductTarget] = React.useState<any | null>(null);
  const [editProductTarget, setEditProductTarget] = React.useState<any | null>(null);
  const [editProductForm, setEditProductForm] = React.useState({
    name: '',
    categoryName: '',
    basePrice: '',
    uom: 'KG',
    status: 'ACTIVE',
  });
  const [deleteProductTarget, setDeleteProductTarget] = React.useState<any | null>(null);

  // Customer Management States
  const [customerSearch, setCustomerSearch] = React.useState('');
  const [customerCreatorFilter, setCustomerCreatorFilter] = React.useState<'ALL' | 'SUPER_ADMIN' | 'EMPLOYEE'>('ALL');
  const [customerEmployeeFilter, setCustomerEmployeeFilter] = React.useState<string>('ALL');
  const [customerProductFilter, setCustomerProductFilter] = React.useState<string>('ALL');
  const [showCreateCustomer, setShowCreateCustomer] = React.useState(false);
  const [viewCustomerTarget, setViewCustomerTarget] = React.useState<any | null>(null);
  const [deleteCustomerTarget, setDeleteCustomerTarget] = React.useState<any | null>(null);
  const [assignProductTarget, setAssignProductTarget] = React.useState<any | null>(null);
  const [selectedProductIds, setSelectedProductIds] = React.useState<string[]>([]);
  const [selectedEmployeeId, setSelectedEmployeeId] = React.useState<string>('');
  const [customerErrorMessage, setCustomerErrorMessage] = React.useState('');
  const [newCustomer, setNewCustomer] = React.useState({
    companyName: '',
    customerType: 'Commercial',
    industry: 'Pharmaceuticals',
    gstin: '',
    companyRegNumber: '',
    website: '',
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
    assignedUserId: '',
    assignedProductIds: [] as string[],
  });

  const [toast, setToast] = React.useState<{ id: number; type: 'success' | 'error'; message: string } | null>(null);

  const showToast = React.useCallback((type: 'success' | 'error', message: string) => {
    const id = Date.now();
    setToast({ id, type, message });
  }, []);

  React.useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => {
      setToast((curr) => (curr?.id === toast.id ? null : curr));
    }, 3500);
    return () => clearTimeout(timer);
  }, [toast]);

  const [assignForm, setAssignForm] = React.useState({ employeeId: '', productId: '' });

  // Approval Rules, Territory & Quota Governance State
  const [approvalEmployeeSearch, setApprovalEmployeeSearch] = React.useState('');
  const [approvalTerritoryFilter, setApprovalTerritoryFilter] = React.useState('ALL');
  const [quotaConfigTarget, setQuotaConfigTarget] = React.useState<any | null>(null);
  const [quotaEditForm, setQuotaEditForm] = React.useState({
    territory: 'India',
    monthlyQuota: 50000,
    currency: 'SGD',
    isApproved: true,
  });
  const [employeeProductModalTarget, setEmployeeProductModalTarget] = React.useState<any | null>(null);
  const [selectedProductIdsForEmp, setSelectedProductIdsForEmp] = React.useState<string[]>([]);
  const [productSearchTerm, setProductSearchTerm] = React.useState('');

  const updateEmployeeProductsMutation = useMutation({
    mutationFn: async ({ employeeId, productIds }: { employeeId: string; productIds: string[] }) =>
      api.post(`/admin/employees/${employeeId}/products`, { productIds }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-employees'] });
      queryClient.invalidateQueries({ queryKey: ['admin-assignments'] });
      setEmployeeProductModalTarget(null);
      showToast('success', 'Employee product selections updated successfully.');
    },
    onError: (err: any) => {
      showToast('error', err?.message || 'Failed to update employee products');
    },
  });

  const queryClient = useQueryClient();

  const { data: overviewData } = useQuery({
    queryKey: ['admin-overview'],
    queryFn: async () => (await api.get('/admin/overview')) as any,
  });

  const { data: employeesData } = useQuery({
    queryKey: ['admin-employees'],
    queryFn: async () => (await api.get('/admin/employees')) as any,
  });

  const { data: productsData } = useQuery({
    queryKey: ['admin-products'],
    queryFn: async () => (await api.get('/products')) as any,
  });

  const { data: assignmentsData } = useQuery({
    queryKey: ['admin-assignments'],
    queryFn: async () => (await api.get('/admin/product-assignments')) as any,
  });

  const { data: rolesData } = useQuery({
    queryKey: ['admin-roles'],
    queryFn: async () => (await api.get('/admin/roles')) as any,
  });

  const { data: configsData } = useQuery({
    queryKey: ['admin-configs'],
    queryFn: async () => (await api.get('/admin/configs')) as any,
  });

  const { data: auditData } = useQuery({
    queryKey: ['admin-audit'],
    queryFn: async () => (await api.get('/admin/audit-logs')) as any,
  });

  const { data: customersData, isLoading: isCustomersLoading } = useQuery({
    queryKey: ['admin-customers'],
    queryFn: async () => (await api.get('/customers')) as any,
  });

  const { data: approvalQueueData, refetch: refetchApprovalQueue } = useQuery({
    queryKey: ['admin-approval-queue'],
    queryFn: async () => (await api.get('/approvals/queue?status=ALL')) as any,
  });
  const approvalQueue: any[] = approvalQueueData?.data || [];

  const reviewApprovalMutation = useMutation({
    mutationFn: async ({ orderId, decision, reason }: { orderId: string; decision: string; reason: string }) =>
      api.post(`/approvals/${orderId}/review`, { decision, reason }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-approval-queue'] });
      queryClient.invalidateQueries({ queryKey: ['admin-overview'] });
      queryClient.invalidateQueries({ queryKey: ['admin-employees'] });
      showToast('success', 'Approval decision recorded successfully.');
    },
    onError: (err: any) => {
      showToast('error', err?.message || 'Failed to record approval decision');
    },
  });



  const createEmployeeMutation = useMutation({
    mutationFn: async (payload: any) => api.post('/admin/employees', payload),
    onSuccess: (res: any) => {
      if (res?.data) {
        queryClient.setQueryData(['admin-employees'], (old: any) => {
          if (!old?.data) return { data: [res.data] };
          return { ...old, data: [res.data, ...old.data.filter((e: any) => e.id !== res.data.id)] };
        });
      }
      queryClient.invalidateQueries({ queryKey: ['admin-employees'] });
      queryClient.invalidateQueries({ queryKey: ['admin-overview'] });
      setShowCreateEmp(false);
      setNewEmp({ email: '', password: '', name: '', role: 'SALES_EMPLOYEE', territory: 'North America', department: 'Sales' });
      showToast('success', 'Employee created successfully.');
    },
    onError: (err: any) => {
      showToast('error', err?.message || 'Failed to create employee');
    },
  });

  const toggleStatusMutation = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) =>
      api.put(`/admin/employees/${id}`, { status }),
    onSuccess: (_res: any, variables) => {
      queryClient.setQueryData(['admin-employees'], (old: any) => {
        if (!old?.data) return old;
        return {
          ...old,
          data: old.data.map((e: any) => (e.id === variables.id ? { ...e, status: variables.status } : e)),
        };
      });
      queryClient.invalidateQueries({ queryKey: ['admin-employees'] });
      queryClient.invalidateQueries({ queryKey: ['admin-overview'] });
      showToast('success', 'Employee status updated.');
    },
    onError: (err: any) =>
      showToast('error', err?.message || 'Failed to update employee status'),
  });

  const deleteEmployeeMutation = useMutation({
    mutationFn: async (id: string) => api.delete(`/admin/employees/${id}`),
    onSuccess: (_res: any, deletedId) => {
      queryClient.setQueryData(['admin-employees'], (old: any) => {
        if (!old?.data) return old;
        return { ...old, data: old.data.filter((e: any) => e.id !== deletedId) };
      });
      queryClient.invalidateQueries({ queryKey: ['admin-employees'] });
      queryClient.invalidateQueries({ queryKey: ['admin-overview'] });
      setDeleteTarget(null);
      showToast('success', 'Employee deleted successfully.');
    },
    onError: (err: any) => {
      setDeleteTarget(null);
      showToast('error', err?.message || 'Failed to delete employee');
    },
  });

  const createProductMutation = useMutation({
    mutationFn: async (payload: any) => api.post('/products', payload),
    onSuccess: (res: any) => {
      queryClient.setQueryData(['admin-products'], (old: any) => {
        if (!old?.data || !res?.data) return old;
        return { ...old, data: [res.data, ...old.data] };
      });
      queryClient.invalidateQueries({ queryKey: ['admin-products'] });
      queryClient.invalidateQueries({ queryKey: ['admin-overview'] });
      setShowCreateProduct(false);
      setNewProduct({ sku: '', name: '', categoryName: 'Industrial Solvents', basePrice: '', uom: 'KG', status: 'ACTIVE' });
      showToast('success', 'Product created successfully.');
    },
    onError: (err: any) => {
      showToast('error', err?.message || 'Failed to create product');
    },
  });

  const updateProductMutation = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: any }) => api.put(`/products/${id}`, data),
    onSuccess: (res: any, variables) => {
      queryClient.setQueryData(['admin-products'], (old: any) => {
        if (!old?.data) return old;
        return {
          ...old,
          data: old.data.map((p: any) => (p.id === variables.id ? { ...p, ...variables.data, category: variables.data.categoryName || p.category } : p)),
        };
      });
      queryClient.invalidateQueries({ queryKey: ['admin-products'] });
      setEditProductTarget(null);
      showToast('success', 'Product updated successfully.');
    },
    onError: (err: any) => {
      showToast('error', err?.message || 'Failed to update product');
    },
  });

  const deleteProductMutation = useMutation({
    mutationFn: async (id: string) => api.delete(`/products/${id}`),
    onSuccess: (_res: any, deletedId) => {
      queryClient.setQueryData(['admin-products'], (old: any) => {
        if (!old?.data) return old;
        return { ...old, data: old.data.filter((p: any) => p.id !== deletedId) };
      });
      queryClient.invalidateQueries({ queryKey: ['admin-products'] });
      queryClient.invalidateQueries({ queryKey: ['admin-overview'] });
      setDeleteProductTarget(null);
      showToast('success', 'Product deleted successfully.');
    },
    onError: (err: any) => {
      setDeleteProductTarget(null);
      showToast('error', err?.message || 'Failed to delete product');
    },
  });

  const updateEmployeeMutation = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: any }) => api.put(`/admin/employees/${id}`, data),
    onSuccess: (_res: any, variables) => {
      queryClient.setQueryData(['admin-employees'], (old: any) => {
        if (!old?.data) return old;
        return {
          ...old,
          data: old.data.map((e: any) => (e.id === variables.id ? { ...e, ...variables.data } : e)),
        };
      });
      queryClient.invalidateQueries({ queryKey: ['admin-employees'] });
      queryClient.invalidateQueries({ queryKey: ['admin-overview'] });
      setEditTarget(null);
      showToast('success', 'Employee updated successfully.');
    },
    onError: (err: any) => {
      showToast('error', err?.message || 'Failed to update employee');
    },
  });

  const assignProductMutation = useMutation({
    mutationFn: async (payload: { employeeId: string; productId: string }) =>
      api.post('/admin/product-assignments', payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-assignments'] });
      setAssignForm({ employeeId: '', productId: '' });
    },
  });

  const removeAssignmentMutation = useMutation({
    mutationFn: async (id: string) => api.delete(`/admin/product-assignments/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['admin-assignments'] }),
  });

  const updateConfigMutation = useMutation({
    mutationFn: async ({ section, payload }: { section: string; payload: any }) =>
      api.put(`/admin/configs/${section}`, payload),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['admin-configs'] }),
  });

  const createCustomerMutation = useMutation({
    mutationFn: async (payload: any) => api.post('/customers', payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-customers'] });
      queryClient.invalidateQueries({ queryKey: ['customers'] });
      queryClient.invalidateQueries({ queryKey: ['admin-overview'] });
      setShowCreateCustomer(false);
      setCustomerErrorMessage('');
      setNewCustomer({
        companyName: '',
        customerType: 'Commercial',
        industry: 'Pharmaceuticals',
        gstin: '',
        companyRegNumber: '',
        website: '',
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
        assignedUserId: '',
        assignedProductIds: [],
      });
      showToast('success', 'Customer registered successfully.');
    },
    onError: (err: any) => {
      setCustomerErrorMessage(err?.message || 'Failed to register customer');
      showToast('error', err?.message || 'Failed to register customer');
    },
  });

  const deleteCustomerMutation = useMutation({
    mutationFn: async (id: string) => api.delete(`/customers/${id}`),
    onSuccess: (_res: any, deletedId: string) => {
      queryClient.setQueryData(['admin-customers'], (old: any) => {
        if (!old?.data) return old;
        return { ...old, data: old.data.filter((c: any) => c.id !== deletedId) };
      });
      queryClient.invalidateQueries({ queryKey: ['admin-customers'] });
      queryClient.invalidateQueries({ queryKey: ['customers'] });
      queryClient.invalidateQueries({ queryKey: ['admin-overview'] });
      setDeleteCustomerTarget(null);
      showToast('success', 'Customer deleted successfully.');
    },
    onError: (err: any) => {
      setDeleteCustomerTarget(null);
      showToast('error', err?.message || 'Failed to delete customer');
    },
  });

  const assignProductsMutation = useMutation({
    mutationFn: async ({
      customerId,
      productIds,
      assignedUserId,
    }: {
      customerId: string;
      productIds: string[];
      assignedUserId: string;
    }) =>
      api.put(`/customers/${customerId}/assign-products`, { productIds, assignedUserId }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-customers'] });
      queryClient.invalidateQueries({ queryKey: ['customers'] });
      setAssignProductTarget(null);
      showToast('success', 'Product allocation updated successfully.');
    },
    onError: (err: any) => {
      showToast('error', err?.message || 'Failed to assign products');
    },
  });

  const openAssignModal = (cust: any) => {
    setAssignProductTarget(cust);
    setSelectedEmployeeId(cust.assignedUserId || '');
    const currentProductIds = (cust.assignedProducts || []).map((p: any) => p.id);
    setSelectedProductIds(currentProductIds);
  };

  const employees = employeesData?.data || [];
  const products = productsData?.data || [];
  const customers = customersData?.data || [];
  const assignments = assignmentsData?.data || [];
  const roles = rolesData?.data || {};
  const configs = configsData?.data || {};
  const auditLogs = auditData?.data || [];
  const overview = overviewData?.data || {};

  const renderConfigEditor = (sectionKey: string, title: string) => {
    const sectionData = configs[sectionKey] || {};
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold text-slate-900">{title}</h3>
          <span className="text-xs px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-700 font-medium">
            Centralized Policy
          </span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {Object.entries(sectionData).map(([k, v]) => (
            <div key={k} className="p-3 bg-slate-50 rounded-lg border border-slate-200 flex items-center justify-between">
              <div>
                <div className="text-xs font-medium text-slate-500 uppercase tracking-wider">{k}</div>
                <div className="text-sm font-semibold text-slate-900 mt-0.5">{String(v)}</div>
              </div>
              {typeof v === 'boolean' ? (
                <button
                  onClick={() => updateConfigMutation.mutate({ section: sectionKey, payload: { [k]: !v } })}
                  className={`px-3 py-1 rounded text-xs font-medium ${v ? 'bg-emerald-600 text-white' : 'bg-slate-300 text-slate-700'
                    }`}
                >
                  {v ? 'Enabled' : 'Disabled'}
                </button>
              ) : (
                <button
                  onClick={() => {
                    const nextVal = window.prompt(`Update ${k}:`, String(v));
                    if (nextVal !== null) {
                      const parsed = typeof v === 'number' ? Number(nextVal) : nextVal;
                      updateConfigMutation.mutate({ section: sectionKey, payload: { [k]: parsed } });
                    }
                  }}
                  className="text-xs text-indigo-600 hover:underline font-medium"
                >
                  Edit
                </button>
              )}
            </div>
          ))}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-slate-900 text-white rounded-xl p-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <span className="text-xs font-semibold uppercase tracking-wider text-amber-400">
            Super Admin Administration Area
          </span>
          <h1 className="text-2xl font-bold mt-1">Enterprise Governance & Configuration</h1>
          <p className="text-sm text-slate-300 mt-1">
            Centralized control for employees, product assignments, roles, policies, and audit logs.
          </p>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
          <div className="bg-slate-800 px-4 py-2 rounded-lg">
            <div className="text-lg font-bold">{overview.activeEmployees ?? employees.length}</div>
            <div className="text-xs text-slate-400">Active Employees</div>
          </div>
          <div className="bg-slate-800 px-4 py-2 rounded-lg">
            <div className="text-lg font-bold">{overview.productCount ?? products.length}</div>
            <div className="text-xs text-slate-400">Catalog Products</div>
          </div>
          <div className="bg-slate-800 px-4 py-2 rounded-lg">
            <div className="text-lg font-bold">{overview.customerCount ?? customers.length}</div>
            <div className="text-xs text-slate-400">Total Customers</div>
          </div>
          <div className="bg-slate-800 px-4 py-2 rounded-lg">
            <div className="text-lg font-bold">{overview.auditCount ?? auditLogs.length}</div>
            <div className="text-xs text-slate-400">Audit Events</div>
          </div>
        </div>
      </div>



      {/* Floating Toast Notification (Toastify style at bottom-right) */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 flex items-start gap-3 bg-white rounded-xl shadow-2xl border border-slate-200/80 p-4 min-w-[320px] max-w-sm transition-all transform animate-in slide-in-from-bottom-3 fade-in duration-200">
          <div
            className={`p-1.5 rounded-lg shrink-0 ${toast.type === 'success' ? 'bg-emerald-50 text-emerald-600' : 'bg-rose-50 text-rose-600'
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

      {/* 0. Executive Dashboard */}
      {activeTab === 'dashboard' && <DashboardPage />}

      {/* 1. Employee Management */}
      {activeTab === 'employees' && (
        <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">Employee Management</h2>
              <p className="text-xs text-slate-500">
                The only place where employees are created, assigned roles/territories, and managed.
              </p>
            </div>
            <button
              onClick={() => setShowCreateEmp(!showCreateEmp)}
              className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm font-medium hover:bg-indigo-700"
            >
              <Plus className="w-4 h-4" />
              Create Employee
            </button>
          </div>

          {showCreateEmp && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
              <div className="bg-white rounded-xl border border-slate-200 shadow-xl w-full max-w-md p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-lg font-semibold text-slate-900">Create Employee</h3>
                  <button
                    type="button"
                    onClick={() => setShowCreateEmp(false)}
                    className="text-slate-400 hover:text-slate-600 text-sm font-medium"
                  >
                    ✕
                  </button>
                </div>
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Full Name</label>
                    <input
                      placeholder="Full Name"
                      value={newEmp.name}
                      onChange={(e) => setNewEmp({ ...newEmp, name: e.target.value })}
                      className="w-full px-3 py-2 border rounded-lg text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Email</label>
                    <input
                      placeholder="Email"
                      value={newEmp.email}
                      onChange={(e) => setNewEmp({ ...newEmp, email: e.target.value })}
                      className="w-full px-3 py-2 border rounded-lg text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Password</label>
                    <input
                      type="password"
                      placeholder="Login Password (e.g. Pass@123)"
                      value={newEmp.password}
                      onChange={(e) => setNewEmp({ ...newEmp, password: e.target.value })}
                      className="w-full px-3 py-2 border rounded-lg text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Role</label>
                    <select
                      value={newEmp.role}
                      onChange={(e) => setNewEmp({ ...newEmp, role: e.target.value })}
                      className="w-full px-3 py-2 border rounded-lg text-sm"
                    >
                      <option value="SALES_EMPLOYEE">Sales Representative</option>
                      <option value="SALES_OPERATIONS">Sales Operations</option>
                      <option value="FINANCE">Finance</option>
                      <option value="LOGISTICS">Logistics</option>
                      <option value="SUPER_ADMIN">Super Admin</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Territory</label>
                    <input
                      placeholder="Territory"
                      value={newEmp.territory}
                      onChange={(e) => setNewEmp({ ...newEmp, territory: e.target.value })}
                      className="w-full px-3 py-2 border rounded-lg text-sm"
                    />
                  </div>
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowCreateEmp(false)}
                    className="px-4 py-2 border rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={createEmployeeMutation.isPending || !newEmp.email.trim() || !newEmp.password.trim()}
                    onClick={() => createEmployeeMutation.mutate(newEmp)}
                    className="px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm font-medium hover:bg-indigo-700 disabled:opacity-50"
                  >
                    {createEmployeeMutation.isPending ? 'Saving...' : 'Save Employee'}
                  </button>
                </div>
              </div>
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-slate-600 uppercase text-xs">
                <tr>
                  <th className="px-4 py-3">Employee</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Territory</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {employees.map((emp: any) => (
                  <tr key={emp.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900">{emp.name || emp.email}</div>
                      <div className="text-xs text-slate-500">{emp.email}</div>
                    </td>
                    <td className="px-4 py-3">
                      <span className="px-2 py-1 rounded bg-slate-100 text-slate-800 text-xs font-medium">
                        {emp.role}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-600">{emp.territory || 'Global'}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`px-2 py-1 rounded-full text-xs font-medium ${emp.status === 'ACTIVE'
                            ? 'bg-emerald-100 text-emerald-700'
                            : 'bg-rose-100 text-rose-700'
                          }`}
                      >
                        {emp.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right space-x-2">
                      <button
                        type="button"
                        title="Edit Employee"
                        onClick={() => {
                          setEditTarget(emp);
                          setEditForm({
                            name: emp.name || '',
                            role: emp.role || 'SALES_EMPLOYEE',
                            territory: emp.territory || 'Global',
                            status: emp.status || 'ACTIVE',
                            password: '',
                          });
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 text-slate-700 text-xs hover:bg-slate-100"
                      >
                        <Pencil className="w-3 h-3" />
                        Edit
                      </button>
                      <button
                        type="button"
                        disabled={toggleStatusMutation.isPending}
                        onClick={() =>
                          toggleStatusMutation.mutate({
                            id: emp.id,
                            status: emp.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE',
                          })
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded border text-xs hover:bg-slate-100 disabled:opacity-50"
                      >
                        <Power className="w-3 h-3" />
                        {emp.status === 'ACTIVE' ? 'Deactivate' : 'Activate'}
                      </button>
                      <button
                        type="button"
                        title="Delete Employee"
                        onClick={() => setDeleteTarget(emp)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded border border-rose-200 text-rose-600 text-xs hover:bg-rose-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Edit Employee Modal */}
          {editTarget && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
              <div className="bg-white rounded-xl border border-slate-200 shadow-xl w-full max-w-md p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-lg font-semibold text-slate-900">Edit Employee</h3>
                    <p className="text-xs text-slate-500">{editTarget.email}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setEditTarget(null)}
                    className="text-slate-400 hover:text-slate-600 text-sm font-medium"
                  >
                    ✕
                  </button>
                </div>
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Full Name</label>
                    <input
                      placeholder="Full Name"
                      value={editForm.name}
                      onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                      className="w-full px-3 py-2 border rounded-lg text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Role</label>
                    <select
                      value={editForm.role}
                      onChange={(e) => setEditForm({ ...editForm, role: e.target.value })}
                      className="w-full px-3 py-2 border rounded-lg text-sm"
                    >
                      <option value="SALES_EMPLOYEE">Sales Representative</option>
                      <option value="SALES_OPERATIONS">Sales Operations</option>
                      <option value="FINANCE">Finance</option>
                      <option value="LOGISTICS">Logistics</option>
                      <option value="SUPER_ADMIN">Super Admin</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Territory</label>
                    <input
                      placeholder="Territory"
                      value={editForm.territory}
                      onChange={(e) => setEditForm({ ...editForm, territory: e.target.value })}
                      className="w-full px-3 py-2 border rounded-lg text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Status</label>
                    <select
                      value={editForm.status}
                      onChange={(e) => setEditForm({ ...editForm, status: e.target.value })}
                      className="w-full px-3 py-2 border rounded-lg text-sm"
                    >
                      <option value="ACTIVE">ACTIVE</option>
                      <option value="SUSPENDED">SUSPENDED</option>
                      <option value="EXITED">EXITED</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      New Password (leave blank to keep current)
                    </label>
                    <input
                      type="password"
                      placeholder="Optional new password"
                      value={editForm.password}
                      onChange={(e) => setEditForm({ ...editForm, password: e.target.value })}
                      className="w-full px-3 py-2 border rounded-lg text-sm"
                    />
                  </div>
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setEditTarget(null)}
                    className="px-4 py-2 border rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={updateEmployeeMutation.isPending}
                    onClick={() => {
                      const payload: any = {
                        name: editForm.name,
                        role: editForm.role,
                        territory: editForm.territory,
                        status: editForm.status,
                      };
                      if (editForm.password && editForm.password.trim()) {
                        payload.password = editForm.password.trim();
                      }
                      updateEmployeeMutation.mutate({ id: editTarget.id, data: payload });
                    }}
                    className="px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm font-medium hover:bg-indigo-700 disabled:opacity-50"
                  >
                    {updateEmployeeMutation.isPending ? 'Saving...' : 'Save Changes'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {deleteTarget && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
              <div className="bg-white rounded-xl border border-slate-200 shadow-xl w-full max-w-sm p-6 space-y-4">
                <h3 className="text-lg font-semibold text-slate-900">Confirm Delete</h3>
                <p className="text-sm text-slate-600">
                  Are you sure you want to delete{' '}
                  <span className="font-semibold text-slate-900">
                    {deleteTarget.name || deleteTarget.email}
                  </span>
                  ? This action cannot be undone.
                </p>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(null)}
                    className="px-4 py-2 border rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={deleteEmployeeMutation.isPending}
                    onClick={() => deleteEmployeeMutation.mutate(deleteTarget.id)}
                    className="px-4 py-2 bg-rose-600 text-white rounded-lg text-sm font-medium hover:bg-rose-700 disabled:opacity-50"
                  >
                    {deleteEmployeeMutation.isPending ? 'Deleting...' : 'Delete'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Customer Management */}
      {activeTab === 'customers' && (
        <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-5">
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">Customer Management</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Centralized commercial account master directory. View and manage all customers created by Super Admins and Employees.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setCustomerErrorMessage('');
                setShowCreateCustomer(true);
              }}
              className="flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-sm font-medium transition-colors shadow-sm self-start sm:self-auto"
            >
              <Plus className="w-4 h-4" />
              <span>Create Customer</span>
            </button>
          </div>

          {/* Quick Filters & Search Bar */}
          <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3 pt-1">
            {/* Filter Pills */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setCustomerCreatorFilter('ALL')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 ${customerCreatorFilter === 'ALL'
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
              >
                <span>All Customers</span>
                <span className={`px-1.5 py-0.2 rounded-full text-[10px] ${customerCreatorFilter === 'ALL' ? 'bg-slate-700 text-slate-200' : 'bg-slate-200 text-slate-700'}`}>
                  {customers.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setCustomerCreatorFilter('SUPER_ADMIN')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 ${customerCreatorFilter === 'SUPER_ADMIN'
                    ? 'bg-purple-700 text-white'
                    : 'bg-purple-50 text-purple-700 hover:bg-purple-100 border border-purple-200'
                  }`}
              >
                <Shield className="w-3.5 h-3.5" />
                <span>Created by Super Admin</span>
                <span className={`px-1.5 py-0.2 rounded-full text-[10px] ${customerCreatorFilter === 'SUPER_ADMIN' ? 'bg-purple-900 text-purple-200' : 'bg-purple-200 text-purple-800'}`}>
                  {customers.filter((c: any) => c.assignedUser?.role === 'SUPER_ADMIN').length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setCustomerCreatorFilter('EMPLOYEE')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 ${customerCreatorFilter === 'EMPLOYEE'
                    ? 'bg-emerald-700 text-white'
                    : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200'
                  }`}
              >
                <UserCheck className="w-3.5 h-3.5" />
                <span>Created by Employees</span>
                <span className={`px-1.5 py-0.2 rounded-full text-[10px] ${customerCreatorFilter === 'EMPLOYEE' ? 'bg-emerald-900 text-emerald-200' : 'bg-emerald-200 text-emerald-800'}`}>
                  {customers.filter((c: any) => c.assignedUser?.role !== 'SUPER_ADMIN').length}
                </span>
              </button>
            </div>

            {/* Search Input */}
            <div className="relative min-w-[280px] lg:w-80">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={customerSearch}
                onChange={(e) => setCustomerSearch(e.target.value)}
                placeholder="Search company, product, SKU, employee, email..."
                className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-emerald-500 focus:bg-white"
              />
            </div>
          </div>

          {/* Secondary Dropdown Filters for Employee & Product */}
          <div className="flex flex-wrap items-center gap-3 pt-1 text-xs">
            <div className="flex items-center gap-1.5">
              <span className="text-slate-500 font-medium">Filter by Employee:</span>
              <select
                value={customerEmployeeFilter}
                onChange={(e) => setCustomerEmployeeFilter(e.target.value)}
                className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800 font-medium focus:outline-none focus:ring-1 focus:ring-emerald-500"
              >
                <option value="ALL">All Employees & Admins</option>
                {employees.map((emp: any) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.name} ({emp.role})
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-1.5">
              <span className="text-slate-500 font-medium">Filter by Product:</span>
              <select
                value={customerProductFilter}
                onChange={(e) => setCustomerProductFilter(e.target.value)}
                className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800 font-medium focus:outline-none focus:ring-1 focus:ring-emerald-500"
              >
                <option value="ALL">All Products</option>
                {products.map((prod: any) => (
                  <option key={prod.id} value={prod.id}>
                    {prod.name} ({prod.sku})
                  </option>
                ))}
              </select>
            </div>

            {(customerEmployeeFilter !== 'ALL' || customerProductFilter !== 'ALL' || customerCreatorFilter !== 'ALL' || customerSearch) && (
              <button
                type="button"
                onClick={() => {
                  setCustomerSearch('');
                  setCustomerCreatorFilter('ALL');
                  setCustomerEmployeeFilter('ALL');
                  setCustomerProductFilter('ALL');
                }}
                className="text-xs text-slate-500 hover:text-rose-600 underline"
              >
                Clear all filters
              </button>
            )}
          </div>

          {/* Customers Table */}
          {(() => {
            const filtered = customers.filter((cust: any) => {
              const searchLower = customerSearch.toLowerCase();
              const matchesSearch =
                !customerSearch ||
                cust.companyName?.toLowerCase().includes(searchLower) ||
                cust.customerNumber?.toLowerCase().includes(searchLower) ||
                cust.gstin?.toLowerCase().includes(searchLower) ||
                cust.primaryEmail?.toLowerCase().includes(searchLower) ||
                cust.assignedUser?.name?.toLowerCase().includes(searchLower) ||
                cust.city?.toLowerCase().includes(searchLower) ||
                cust.assignedProducts?.some((p: any) =>
                  p.name?.toLowerCase().includes(searchLower) ||
                  p.sku?.toLowerCase().includes(searchLower)
                );

              const isSuperAdmin = cust.assignedUser?.role === 'SUPER_ADMIN';
              const matchesCreator =
                customerCreatorFilter === 'ALL'
                  ? true
                  : customerCreatorFilter === 'SUPER_ADMIN'
                    ? isSuperAdmin
                    : !isSuperAdmin;

              const matchesEmployee =
                customerEmployeeFilter === 'ALL' || cust.assignedUserId === customerEmployeeFilter;

              const matchesProduct =
                customerProductFilter === 'ALL' ||
                cust.assignedProducts?.some((p: any) => p.id === customerProductFilter);

              return matchesSearch && matchesCreator && matchesEmployee && matchesProduct;
            });

            if (isCustomersLoading) {
              return (
                <div className="py-12 text-center text-xs text-slate-500">
                  Loading authorized customer records...
                </div>
              );
            }

            if (filtered.length === 0) {
              return (
                <div className="py-12 text-center border-2 border-dashed border-slate-200 rounded-xl space-y-2">
                  <Building2 className="w-8 h-8 text-slate-400 mx-auto" />
                  <p className="text-sm font-semibold text-slate-700">No Customers Match Filter</p>
                  <p className="text-xs text-slate-500">
                    {customerSearch || customerCreatorFilter !== 'ALL'
                      ? 'Try clearing the search query or changing the creator filter.'
                      : 'Register your first customer to get started.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setCustomerSearch('');
                      setCustomerCreatorFilter('ALL');
                    }}
                    className="mt-2 text-xs text-emerald-600 font-semibold hover:underline"
                  >
                    Reset Filters
                  </button>
                </div>
              );
            }

            return (
              <div className="overflow-x-auto border border-slate-200 rounded-lg">
                <table className="w-full text-sm text-left">
                  <thead className="bg-slate-50 text-slate-600 uppercase text-[11px] font-semibold border-b border-slate-200">
                    <tr>
                      <th className="px-4 py-3">Customer #</th>
                      <th className="px-4 py-3">Company & Industry</th>
                      <th className="px-4 py-3">Primary Contact</th>
                      <th className="px-4 py-3">Location & UEN / GST Reg No</th>
                      <th className="px-4 py-3">Assigned Employee</th>
                      <th className="px-4 py-3">Assigned Products</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filtered.map((cust: any) => {
                      const isSuperAdmin = cust.assignedUser?.role === 'SUPER_ADMIN';
                      const primaryContact = cust.contacts?.[0];

                      return (
                        <tr key={cust.id} className="hover:bg-slate-50 transition-colors">
                          {/* Customer Number */}
                          <td className="px-4 py-3">
                            <span className="font-mono text-xs font-bold text-slate-800">
                              {cust.customerNumber}
                            </span>
                          </td>

                          {/* Company Name & Industry */}
                          <td className="px-4 py-3">
                            <div className="font-semibold text-slate-900 leading-tight">
                              {cust.companyName}
                            </div>
                            <div className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-1.5">
                              <span>{cust.customerType || 'Commercial'}</span>
                              <span>•</span>
                              <span>{cust.industry || 'Formulation'}</span>
                            </div>
                          </td>

                          {/* Primary Contact */}
                          <td className="px-4 py-3 text-xs">
                            <div className="font-medium text-slate-800">
                              {primaryContact?.contactName || cust.primaryEmail}
                            </div>
                            <div className="text-[11px] text-slate-500 mt-0.5 space-y-0.5">
                              <div className="flex items-center gap-1">
                                <Mail className="w-3 h-3 text-slate-400" />
                                <span className="truncate max-w-[160px]">{cust.primaryEmail}</span>
                              </div>
                              {cust.primaryPhone && (
                                <div className="flex items-center gap-1">
                                  <Phone className="w-3 h-3 text-slate-400" />
                                  <span>{cust.primaryPhone}</span>
                                </div>
                              )}
                            </div>
                          </td>

                          {/* Location & Tax ID */}
                          <td className="px-4 py-3 text-xs">
                            <div className="text-slate-700 flex items-center gap-1">
                              <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                              <span>{cust.city}, {cust.state}</span>
                            </div>
                            {cust.gstin ? (
                              <div className="mt-1 font-mono text-[10px] bg-slate-100 text-slate-700 px-1.5 py-0.5 rounded border border-slate-200 inline-block">
                                UEN / GST: {cust.gstin}
                              </div>
                            ) : (
                              <span className="text-[11px] text-slate-400 italic">No UEN / GST Reg No</span>
                            )}
                          </td>

                          {/* Assigned Employee & Creator Role */}
                          <td className="px-4 py-3">
                            {isSuperAdmin ? (
                              <div className="flex flex-col items-start gap-1">
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-purple-100 text-purple-800 border border-purple-200">
                                  <Shield className="w-3 h-3 text-purple-600" />
                                  Super Admin
                                </span>
                                <span className="text-xs font-semibold text-slate-800 pl-0.5">
                                  {cust.assignedUser?.name || 'Super Administrator'}
                                </span>
                                {cust.assignedUser?.email && (
                                  <span className="text-[10px] text-slate-500 pl-0.5 truncate max-w-[140px]">
                                    {cust.assignedUser.email}
                                  </span>
                                )}
                              </div>
                            ) : (
                              <div className="flex flex-col items-start gap-1">
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200">
                                  <UserCheck className="w-3 h-3 text-emerald-600" />
                                  Sales Employee
                                </span>
                                <span className="text-xs font-semibold text-slate-800 pl-0.5">
                                  {cust.assignedUser?.name || 'Unassigned Representative'}
                                </span>
                                {cust.assignedUser?.email && (
                                  <span className="text-[10px] text-slate-500 pl-0.5 truncate max-w-[140px]">
                                    {cust.assignedUser.email}
                                  </span>
                                )}
                              </div>
                            )}
                          </td>

                          {/* Assigned Products */}
                          <td className="px-4 py-3">
                            {cust.assignedProducts && cust.assignedProducts.length > 0 ? (
                              <div className="space-y-1.5 max-w-[260px]">
                                <div className="flex flex-wrap gap-1 max-h-20 overflow-y-auto pr-1">
                                  {cust.assignedProducts.map((p: any) => (
                                    <span
                                      key={p.id}
                                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200"
                                      title={`${p.name} (${p.sku}) - ${renderCategory(p.category, 'Chemical')}`}
                                    >
                                      <Package className="w-2.5 h-2.5 text-emerald-600 shrink-0" />
                                      <span className="truncate max-w-[120px]">{p.name}</span>
                                      <span className="text-[9px] text-emerald-600 font-mono">({p.sku})</span>
                                    </span>
                                  ))}
                                </div>
                                <button
                                  type="button"
                                  onClick={() => openAssignModal(cust)}
                                  className="text-[11px] font-semibold text-emerald-700 hover:text-emerald-900 hover:underline flex items-center gap-1 mt-0.5"
                                >
                                  <Package className="w-3 h-3 text-emerald-600" />
                                  <span>Manage Allocation ({cust.assignedProducts.length})</span>
                                </button>
                              </div>
                            ) : (
                              <div className="flex flex-col items-start gap-1">
                                <span className="text-[11px] text-slate-400 italic">No products assigned</span>
                                <button
                                  type="button"
                                  onClick={() => openAssignModal(cust)}
                                  className="px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-700 hover:bg-emerald-50 hover:text-emerald-700 hover:border-emerald-200 border border-slate-200 transition-colors flex items-center gap-1"
                                >
                                  <Plus className="w-2.5 h-2.5" />
                                  <span>Assign Products</span>
                                </button>
                              </div>
                            )}
                          </td>

                          {/* Status */}
                          <td className="px-4 py-3">
                            <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-xs font-semibold">
                              {cust.customerStatus || 'ACTIVE'}
                            </span>
                          </td>

                          {/* Actions */}
                          <td className="px-4 py-3 text-right space-x-1.5 whitespace-nowrap">
                            <button
                              type="button"
                              title="Manage Assigned Employee & Products"
                              onClick={() => openAssignModal(cust)}
                              className="inline-flex items-center justify-center p-1.5 rounded border border-emerald-200 text-emerald-700 hover:bg-emerald-50 transition-colors"
                            >
                              <Package className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              title="View Customer Details"
                              onClick={() => setViewCustomerTarget(cust)}
                              className="inline-flex items-center justify-center p-1.5 rounded border border-slate-300 text-slate-700 hover:bg-slate-100 transition-colors"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              title="Delete Customer"
                              onClick={() => setDeleteCustomerTarget(cust)}
                              className="inline-flex items-center justify-center p-1.5 rounded border border-rose-200 text-rose-600 hover:bg-rose-50 transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            );
          })()}

          {/* View Customer Details Modal */}
          {viewCustomerTarget && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4 overflow-y-auto">
              <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-2xl my-8 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
                {/* Modal Header */}
                <div className="bg-slate-900 text-white px-6 py-4 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-emerald-600 flex items-center justify-center text-white font-bold">
                      <Building2 className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-base font-bold text-white">{viewCustomerTarget.companyName}</h3>
                        <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                          {viewCustomerTarget.customerStatus || 'ACTIVE'}
                        </span>
                      </div>
                      <p className="text-xs text-slate-400 font-mono mt-0.5">{viewCustomerTarget.customerNumber}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setViewCustomerTarget(null)}
                    className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800 transition-colors"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {/* Modal Body */}
                <div className="p-6 space-y-5 max-h-[75vh] overflow-y-auto text-xs text-slate-700">
                  {/* Creator / Owner Banner */}
                  <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-between">
                    <div>
                      <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                        Registered / Managed By
                      </div>
                      <div className="text-sm font-bold text-slate-900 mt-0.5 flex items-center gap-2">
                        <span>{viewCustomerTarget.assignedUser?.name || 'Unassigned'}</span>
                        {viewCustomerTarget.assignedUser?.email && (
                          <span className="text-xs font-normal text-slate-500">
                            ({viewCustomerTarget.assignedUser.email})
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 mt-1">
                        {viewCustomerTarget.assignedUser?.role === 'SUPER_ADMIN'
                          ? 'Created directly by Super Administrator with full organization-wide visibility.'
                          : `Created by Sales Employee ${viewCustomerTarget.assignedUser?.name || ''} and synchronized to Super Admin.`}
                      </p>
                    </div>

                    <div>
                      {viewCustomerTarget.assignedUser?.role === 'SUPER_ADMIN' ? (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-purple-100 text-purple-800 border border-purple-200 shadow-sm">
                          <Shield className="w-3.5 h-3.5 text-purple-600" />
                          Super Admin
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200 shadow-sm">
                          <UserCheck className="w-3.5 h-3.5 text-emerald-600" />
                          Sales Employee
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Customer, Assigned Employee & Products Matrix */}
                  <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/50 space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Package className="w-4 h-4 text-emerald-700" />
                        <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                          Assigned Employee & Products Allocation
                        </h4>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const target = viewCustomerTarget;
                          setViewCustomerTarget(null);
                          openAssignModal(target);
                        }}
                        className="px-3 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 shadow-sm"
                      >
                        <Package className="w-3.5 h-3.5" />
                        <span>Manage Products</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="p-3 bg-white rounded-lg border border-emerald-200">
                        <div className="text-[10px] uppercase font-bold text-slate-400">Assigned Employee</div>
                        <div className="text-sm font-bold text-slate-900 mt-1 flex items-center gap-1.5">
                          <UserCheck className="w-4 h-4 text-emerald-600" />
                          <span>{viewCustomerTarget.assignedUser?.name || 'Unassigned'}</span>
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          Role: <span className="font-semibold text-slate-700">{viewCustomerTarget.assignedUser?.role || 'N/A'}</span>
                          {viewCustomerTarget.assignedUser?.email && ` • ${viewCustomerTarget.assignedUser.email}`}
                        </div>
                      </div>

                      <div className="p-3 bg-white rounded-lg border border-emerald-200">
                        <div className="text-[10px] uppercase font-bold text-slate-400">Total Products Assigned</div>
                        <div className="text-base font-bold text-emerald-700 mt-1">
                          {viewCustomerTarget.assignedProducts?.length || 0} Products
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          Allocated to this customer & synchronized with employee
                        </div>
                      </div>
                    </div>

                    <div>
                      <div className="text-[11px] font-bold text-slate-700 mb-1.5">Assigned Products List:</div>
                      {viewCustomerTarget.assignedProducts && viewCustomerTarget.assignedProducts.length > 0 ? (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {viewCustomerTarget.assignedProducts.map((p: any) => (
                            <div key={p.id} className="p-2.5 bg-white rounded-lg border border-slate-200 flex items-center justify-between">
                              <div>
                                <div className="font-semibold text-slate-900 text-xs">{p.name}</div>
                                <div className="text-[10px] text-slate-500 font-mono mt-0.5">
                                  SKU: {p.sku} • {renderCategory(p.category, 'Chemical')}
                                </div>
                              </div>
                              <div className="text-right">
                                {p.basePrice && (
                                  <div className="font-semibold text-slate-800 text-xs">${Number(p.basePrice).toFixed(2)}</div>
                                )}
                                <span className="inline-block px-1.5 py-0.2 rounded text-[9px] font-semibold bg-emerald-100 text-emerald-800">
                                  {p.source === 'assignment' ? 'Assigned' : p.source || 'Authorized'}
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="p-3 bg-white rounded-lg border border-dashed border-slate-300 text-center text-slate-400 text-xs">
                          No products assigned to this customer yet. Click "Manage Products" above to allocate products.
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Company & Tax Details */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    <div className="p-3 bg-white rounded-lg border border-slate-200">
                      <div className="text-slate-400 font-medium text-[10px] uppercase">Account Type</div>
                      <div className="font-semibold text-slate-900 mt-0.5">{viewCustomerTarget.customerType || 'Commercial'}</div>
                    </div>
                    <div className="p-3 bg-white rounded-lg border border-slate-200">
                      <div className="text-slate-400 font-medium text-[10px] uppercase">Industry</div>
                      <div className="font-semibold text-slate-900 mt-0.5">{viewCustomerTarget.industry || 'Chemical'}</div>
                    </div>
                    <div className="p-3 bg-white rounded-lg border border-slate-200">
                      <div className="text-slate-400 font-medium text-[10px] uppercase">UEN / GST Reg No</div>
                      <div className="font-mono font-bold text-emerald-700 mt-0.5">{viewCustomerTarget.gstin || 'N/A'}</div>
                    </div>
                    <div className="p-3 bg-white rounded-lg border border-slate-200">
                      <div className="text-slate-400 font-medium text-[10px] uppercase">Company Reg. #</div>
                      <div className="font-mono text-slate-800 mt-0.5">{viewCustomerTarget.companyRegNumber || 'N/A'}</div>
                    </div>
                    <div className="p-3 bg-white rounded-lg border border-slate-200">
                      <div className="text-slate-400 font-medium text-[10px] uppercase">Primary Email</div>
                      <div className="text-slate-900 font-medium mt-0.5 truncate">{viewCustomerTarget.primaryEmail}</div>
                    </div>
                    <div className="p-3 bg-white rounded-lg border border-slate-200">
                      <div className="text-slate-400 font-medium text-[10px] uppercase">Primary Phone</div>
                      <div className="text-slate-900 font-medium mt-0.5">{viewCustomerTarget.primaryPhone}</div>
                    </div>
                  </div>

                  {/* Addresses */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="p-3 bg-white rounded-lg border border-slate-200 space-y-1">
                      <div className="text-slate-400 font-medium text-[10px] uppercase flex items-center gap-1">
                        <MapPin className="w-3 h-3 text-slate-400" />
                        Billing Address
                      </div>
                      <p className="text-slate-800 font-medium leading-relaxed">{viewCustomerTarget.billingAddress}</p>
                      <p className="text-slate-500 text-[11px]">{viewCustomerTarget.city}, {viewCustomerTarget.state} - {viewCustomerTarget.postalCode}</p>
                    </div>

                    <div className="p-3 bg-white rounded-lg border border-slate-200 space-y-1">
                      <div className="text-slate-400 font-medium text-[10px] uppercase flex items-center gap-1">
                        <MapPin className="w-3 h-3 text-slate-400" />
                        Shipping Address
                      </div>
                      <p className="text-slate-800 font-medium leading-relaxed">{viewCustomerTarget.shippingAddress || viewCustomerTarget.billingAddress}</p>
                      <p className="text-slate-500 text-[11px]">{viewCustomerTarget.city}, {viewCustomerTarget.state} - {viewCustomerTarget.postalCode}</p>
                    </div>
                  </div>

                  {/* Contact Persons */}
                  <div>
                    <div className="text-xs font-bold text-slate-800 mb-2">Primary Contacts</div>
                    {viewCustomerTarget.contacts?.length > 0 ? (
                      <div className="space-y-2">
                        {viewCustomerTarget.contacts.map((c: any) => (
                          <div key={c.id || c.email} className="p-3 rounded-lg border border-slate-200 bg-slate-50 flex items-center justify-between">
                            <div>
                              <div className="font-semibold text-slate-900 flex items-center gap-2">
                                <span>{c.contactName}</span>
                                {c.designation && <span className="text-[11px] font-normal text-slate-500">({c.designation})</span>}
                                {c.isPrimary && (
                                  <span className="px-1.5 py-0.2 rounded text-[10px] font-semibold bg-emerald-100 text-emerald-800">
                                    Primary
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-slate-500 mt-0.5">{c.email} • {c.phone}</div>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-slate-400 text-xs italic">No individual contact persons recorded.</p>
                    )}
                  </div>

                  {/* Order-to-Cash Summary */}
                  <div className="p-4 rounded-xl bg-slate-900 text-white">
                    <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider mb-2">
                      Sales Funnel Engagement
                    </div>
                    <div className="grid grid-cols-4 gap-2 text-center">
                      <div className="bg-slate-800 p-2 rounded-lg">
                        <div className="text-base font-bold text-emerald-400">{viewCustomerTarget._count?.leads || 0}</div>
                        <div className="text-[10px] text-slate-400">Leads</div>
                      </div>
                      <div className="bg-slate-800 p-2 rounded-lg">
                        <div className="text-base font-bold text-teal-400">{viewCustomerTarget._count?.opportunities || 0}</div>
                        <div className="text-[10px] text-slate-400">Opportunities</div>
                      </div>
                      <div className="bg-slate-800 p-2 rounded-lg">
                        <div className="text-base font-bold text-indigo-400">{viewCustomerTarget._count?.quotations || 0}</div>
                        <div className="text-[10px] text-slate-400">Quotations</div>
                      </div>
                      <div className="bg-slate-800 p-2 rounded-lg">
                        <div className="text-base font-bold text-amber-400">{viewCustomerTarget._count?.orders || 0}</div>
                        <div className="text-[10px] text-slate-400">Sales Orders</div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Modal Footer */}
                <div className="bg-slate-50 px-6 py-3 border-t border-slate-200 flex justify-end">
                  <button
                    type="button"
                    onClick={() => setViewCustomerTarget(null)}
                    className="px-4 py-2 bg-slate-900 text-white rounded-lg text-xs font-semibold hover:bg-slate-800 transition-colors"
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Create Customer Modal */}
          {showCreateCustomer && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4 overflow-y-auto">
              <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-2xl my-8 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
                {/* Modal Header */}
                <div className="bg-slate-900 text-white px-6 py-4 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Building2 className="w-5 h-5 text-emerald-400" />
                    <div>
                      <h3 className="text-base font-bold text-white">Register Commercial Customer</h3>
                      <p className="text-xs text-slate-400">Create a new customer account as Super Admin or assign to an Employee</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowCreateCustomer(false)}
                    className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800 transition-colors"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {/* Error Banner */}
                {customerErrorMessage && (
                  <div className="mx-6 mt-4 p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
                    <span>{customerErrorMessage}</span>
                  </div>
                )}

                {/* Modal Form */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    setCustomerErrorMessage('');

                    const payload: any = {
                      companyName: newCustomer.companyName,
                      customerType: newCustomer.customerType,
                      industry: newCustomer.industry,
                      gstin: newCustomer.gstin ? newCustomer.gstin.trim().toUpperCase() : undefined,
                      companyRegNumber: newCustomer.companyRegNumber || undefined,
                      website: newCustomer.website || undefined,
                      primaryEmail: newCustomer.primaryEmail,
                      primaryPhone: newCustomer.primaryPhone,
                      billingAddress: newCustomer.billingAddress,
                      shippingAddress: newCustomer.shippingAddress || newCustomer.billingAddress,
                      country: 'India',
                      state: newCustomer.state,
                      city: newCustomer.city,
                      postalCode: newCustomer.postalCode,
                      contacts: newCustomer.contactName
                        ? [
                          {
                            contactName: newCustomer.contactName,
                            email: newCustomer.contactEmail || newCustomer.primaryEmail,
                            phone: newCustomer.contactPhone || newCustomer.primaryPhone,
                            designation: newCustomer.designation,
                            isPrimary: true,
                          },
                        ]
                        : [],
                    };

                    if (newCustomer.assignedUserId) {
                      payload.assignedUserId = newCustomer.assignedUserId;
                    }

                    if (newCustomer.assignedProductIds && newCustomer.assignedProductIds.length > 0) {
                      payload.assignedProductIds = newCustomer.assignedProductIds;
                    }

                    createCustomerMutation.mutate(payload);
                  }}
                  className="p-6 space-y-4 max-h-[75vh] overflow-y-auto text-xs"
                >
                  {/* Account Creator / Assignee Field */}
                  <div className="p-3.5 rounded-xl border border-emerald-200 bg-emerald-50/60 space-y-1.5">
                    <label className="block text-xs font-bold text-emerald-950 flex items-center gap-1.5">
                      <UserCheck className="w-4 h-4 text-emerald-700" />
                      <span>Account Creator / Assignee</span>
                    </label>
                    <select
                      value={newCustomer.assignedUserId}
                      onChange={(e) => setNewCustomer({ ...newCustomer, assignedUserId: e.target.value })}
                      className="w-full px-3 py-2 bg-white border border-emerald-300 rounded-lg text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    >
                      <option value="">Super Admin (Direct Administration)</option>
                      {employees
                        .filter((emp: any) => emp.status === 'ACTIVE')
                        .map((emp: any) => (
                          <option key={emp.id} value={emp.id}>
                            Employee: {emp.name} ({emp.role} - {emp.email})
                          </option>
                        ))}
                    </select>
                    <p className="text-[11px] text-emerald-800">
                      If left as Super Admin, the customer will be clearly marked as created by Super Admin. If assigned to an employee, that employee will own the customer record.
                    </p>
                  </div>

                  {/* Company Information */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Company Name *</label>
                      <input
                        type="text"
                        required
                        value={newCustomer.companyName}
                        onChange={(e) => setNewCustomer({ ...newCustomer, companyName: e.target.value })}
                        placeholder="e.g. Acme Chemical Formulations Ltd."
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-900 focus:outline-none focus:ring-1 focus:ring-emerald-500 focus:bg-white"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Customer Type</label>
                      <select
                        value={newCustomer.customerType}
                        onChange={(e) => setNewCustomer({ ...newCustomer, customerType: e.target.value })}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-900 focus:outline-none focus:ring-1 focus:ring-emerald-500 focus:bg-white"
                      >
                        <option value="Commercial">Commercial</option>
                        <option value="Enterprise">Enterprise</option>
                        <option value="Distributor">Distributor</option>
                        <option value="Institutional">Institutional</option>
                        <option value="Government">Government</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Industry</label>
                      <select
                        value={newCustomer.industry}
                        onChange={(e) => setNewCustomer({ ...newCustomer, industry: e.target.value })}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-900 focus:outline-none focus:ring-1 focus:ring-emerald-500 focus:bg-white"
                      >
                        <option value="Pharmaceuticals">Pharmaceuticals</option>
                        <option value="Agrochemicals">Agrochemicals</option>
                        <option value="Specialty Coatings">Specialty Coatings</option>
                        <option value="Petrochemicals">Petrochemicals</option>
                        <option value="Polymers">Polymers</option>
                        <option value="Food Grade">Food Grade</option>
                        <option value="Research & Development">Research & Development</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Singapore UEN / GST Reg No (Optional)</label>
                      <input
                        type="text"
                        value={newCustomer.gstin}
                        onChange={(e) => setNewCustomer({ ...newCustomer, gstin: e.target.value })}
                        placeholder="e.g. 07AAAAA0000A1Z5"
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono text-slate-900 focus:outline-none focus:ring-1 focus:ring-emerald-500 focus:bg-white"
                      />
                    </div>
                  </div>

                  {/* Contact Info */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Primary Email *</label>
                      <input
                        type="email"
                        required
                        value={newCustomer.primaryEmail}
                        onChange={(e) => setNewCustomer({ ...newCustomer, primaryEmail: e.target.value })}
                        placeholder="purchasing@company.com"
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-900 focus:outline-none focus:ring-1 focus:ring-emerald-500 focus:bg-white"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Primary Phone *</label>
                      <input
                        type="tel"
                        required
                        value={newCustomer.primaryPhone}
                        onChange={(e) => setNewCustomer({ ...newCustomer, primaryPhone: e.target.value })}
                        placeholder="+91 98765 43210"
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-900 focus:outline-none focus:ring-1 focus:ring-emerald-500 focus:bg-white"
                      />
                    </div>
                  </div>

                  {/* Address */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">City *</label>
                      <input
                        type="text"
                        required
                        value={newCustomer.city}
                        onChange={(e) => setNewCustomer({ ...newCustomer, city: e.target.value })}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-900 focus:outline-none focus:ring-1 focus:ring-emerald-500 focus:bg-white"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">State *</label>
                      <input
                        type="text"
                        required
                        value={newCustomer.state}
                        onChange={(e) => setNewCustomer({ ...newCustomer, state: e.target.value })}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-900 focus:outline-none focus:ring-1 focus:ring-emerald-500 focus:bg-white"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Postal Code *</label>
                      <input
                        type="text"
                        required
                        value={newCustomer.postalCode}
                        onChange={(e) => setNewCustomer({ ...newCustomer, postalCode: e.target.value })}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-900 focus:outline-none focus:ring-1 focus:ring-emerald-500 focus:bg-white"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Billing Address *</label>
                    <textarea
                      required
                      rows={2}
                      value={newCustomer.billingAddress}
                      onChange={(e) => setNewCustomer({ ...newCustomer, billingAddress: e.target.value })}
                      placeholder="Plot No. / Industrial Area / Street"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-900 focus:outline-none focus:ring-1 focus:ring-emerald-500 focus:bg-white"
                    />
                  </div>

                  {/* Primary Contact Details */}
                  <div className="pt-2 border-t border-slate-100">
                    <span className="font-semibold text-slate-800 text-xs">Primary Contact Person (Optional)</span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-2">
                      <div>
                        <label className="block text-[11px] text-slate-600 mb-1">Contact Name</label>
                        <input
                          type="text"
                          value={newCustomer.contactName}
                          onChange={(e) => setNewCustomer({ ...newCustomer, contactName: e.target.value })}
                          placeholder="e.g. Ramesh Patel"
                          className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-900 focus:outline-none focus:ring-1 focus:ring-emerald-500 focus:bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-slate-600 mb-1">Designation</label>
                        <input
                          type="text"
                          value={newCustomer.designation}
                          onChange={(e) => setNewCustomer({ ...newCustomer, designation: e.target.value })}
                          placeholder="e.g. VP Procurement"
                          className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-900 focus:outline-none focus:ring-1 focus:ring-emerald-500 focus:bg-white"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Product Assignment (Allocate Products to Customer & Employee) */}
                  <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/80 space-y-2">
                    <label className="block text-xs font-bold text-slate-800 flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        <Package className="w-4 h-4 text-emerald-600" />
                        <span>Assign Products to Customer</span>
                      </div>
                      <span className="text-[11px] font-normal text-slate-500">
                        {newCustomer.assignedProductIds.length} selected
                      </span>
                    </label>
                    <p className="text-[11px] text-slate-500">
                      Select which products are allocated to this customer. These will also be authorized for the assigned employee.
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-40 overflow-y-auto pt-1">
                      {products.map((prod: any) => {
                        const isChecked = newCustomer.assignedProductIds.includes(prod.id);
                        return (
                          <label
                            key={prod.id}
                            className={`flex items-start gap-2 p-2 rounded-lg border text-xs cursor-pointer transition-colors ${isChecked
                                ? 'bg-emerald-50 border-emerald-300 text-emerald-950 font-medium'
                                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                              }`}
                          >
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={(e) => {
                                if (e.target.checked) {
                                  setNewCustomer({
                                    ...newCustomer,
                                    assignedProductIds: [...newCustomer.assignedProductIds, prod.id],
                                  });
                                } else {
                                  setNewCustomer({
                                    ...newCustomer,
                                    assignedProductIds: newCustomer.assignedProductIds.filter((id: string) => id !== prod.id),
                                  });
                                }
                              }}
                              className="mt-0.5 rounded text-emerald-600 focus:ring-emerald-500"
                            />
                            <div className="leading-tight">
                              <div>{prod.name}</div>
                              <div className="text-[10px] text-slate-500 font-mono">
                                {prod.sku} • ${Number(prod.basePrice || 0).toFixed(2)}
                              </div>
                            </div>
                          </label>
                        );
                      })}
                    </div>
                  </div>

                  {/* Modal Action Buttons */}
                  <div className="pt-4 border-t border-slate-100 flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowCreateCustomer(false)}
                      className="px-4 py-2 border rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={createCustomerMutation.isPending}
                      className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold transition-colors disabled:opacity-50 flex items-center gap-1.5 shadow-sm"
                    >
                      {createCustomerMutation.isPending ? 'Registering...' : 'Register Customer'}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {/* Delete Customer Modal */}
          {deleteCustomerTarget && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
              <div className="bg-white rounded-xl border border-slate-200 shadow-xl w-full max-w-sm p-6 space-y-4 animate-in fade-in zoom-in-95 duration-150">
                <h3 className="text-base font-bold text-slate-900">Delete Customer Account</h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Are you sure you want to permanently delete{' '}
                  <span className="font-semibold text-slate-900">{deleteCustomerTarget.companyName}</span>{' '}
                  ({deleteCustomerTarget.customerNumber})? This will also remove linked contacts and activities.
                </p>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setDeleteCustomerTarget(null)}
                    className="px-4 py-2 border rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={deleteCustomerMutation.isPending}
                    onClick={() => deleteCustomerMutation.mutate(deleteCustomerTarget.id)}
                    className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-semibold transition-colors disabled:opacity-50"
                  >
                    {deleteCustomerMutation.isPending ? 'Deleting...' : 'Delete Customer'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Manage Customer & Products Allocation Modal */}
          {assignProductTarget && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4 overflow-y-auto">
              <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-xl my-8 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
                {/* Modal Header */}
                <div className="bg-slate-900 text-white px-6 py-4 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-emerald-600 flex items-center justify-center text-white font-bold">
                      <Package className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-white">Manage Customer & Product Allocations</h3>
                      <p className="text-xs text-slate-400 font-mono mt-0.5">
                        {assignProductTarget.companyName} ({assignProductTarget.customerNumber})
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAssignProductTarget(null)}
                    className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800 transition-colors"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {/* Modal Body */}
                <div className="p-6 space-y-4 max-h-[75vh] overflow-y-auto text-xs">
                  {/* Assigned Employee Selector */}
                  <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 space-y-1.5">
                    <label className="block text-xs font-bold text-slate-800 flex items-center gap-1.5">
                      <UserCheck className="w-4 h-4 text-emerald-600" />
                      <span>Assigned Employee</span>
                    </label>
                    <select
                      value={selectedEmployeeId}
                      onChange={(e) => setSelectedEmployeeId(e.target.value)}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    >
                      <option value="">Super Admin (Direct Administration)</option>
                      {employees
                        .filter((emp: any) => emp.status === 'ACTIVE')
                        .map((emp: any) => (
                          <option key={emp.id} value={emp.id}>
                            Employee: {emp.name} ({emp.role} - {emp.email})
                          </option>
                        ))}
                    </select>
                    <p className="text-[11px] text-slate-500">
                      Changes here will reassign this customer and allocate the selected products to this employee.
                    </p>
                  </div>

                  {/* Product Checkboxes */}
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <label className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                        <Package className="w-4 h-4 text-emerald-600" />
                        <span>Allocated Products ({selectedProductIds.length} selected)</span>
                      </label>
                      <div className="space-x-2">
                        <button
                          type="button"
                          onClick={() => setSelectedProductIds(products.map((p: any) => p.id))}
                          className="text-[11px] text-emerald-600 hover:underline font-semibold"
                        >
                          Select All
                        </button>
                        <span className="text-slate-300">|</span>
                        <button
                          type="button"
                          onClick={() => setSelectedProductIds([])}
                          className="text-[11px] text-slate-500 hover:underline"
                        >
                          Clear
                        </button>
                      </div>
                    </div>

                    <div className="space-y-2 max-h-64 overflow-y-auto border border-slate-200 rounded-xl p-3 bg-slate-50/50">
                      {products.map((prod: any) => {
                        const isChecked = selectedProductIds.includes(prod.id);
                        return (
                          <label
                            key={prod.id}
                            className={`flex items-center justify-between p-2.5 rounded-lg border text-xs cursor-pointer transition-colors ${isChecked
                                ? 'bg-emerald-50 border-emerald-300 text-emerald-950 font-medium'
                                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                              }`}
                          >
                            <div className="flex items-center gap-2.5">
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={(e) => {
                                  if (e.target.checked) {
                                    setSelectedProductIds([...selectedProductIds, prod.id]);
                                  } else {
                                    setSelectedProductIds(selectedProductIds.filter((id) => id !== prod.id));
                                  }
                                }}
                                className="rounded text-emerald-600 focus:ring-emerald-500"
                              />
                              <div>
                                <div className="font-semibold">{prod.name}</div>
                                <div className="text-[10px] text-slate-500 font-mono">
                                  SKU: {prod.sku} • Category: {renderCategory(prod.category, 'Solvents')}
                                </div>
                              </div>
                            </div>
                            <div className="text-right font-mono text-xs text-slate-800">
                              ${Number(prod.basePrice || 0).toFixed(2)}
                            </div>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Modal Footer */}
                <div className="bg-slate-50 px-6 py-3 border-t border-slate-200 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setAssignProductTarget(null)}
                    className="px-4 py-2 border rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={assignProductsMutation.isPending}
                    onClick={() => {
                      assignProductsMutation.mutate({
                        customerId: assignProductTarget.id,
                        assignedUserId: selectedEmployeeId,
                        productIds: selectedProductIds,
                      });
                    }}
                    className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold transition-colors disabled:opacity-50 flex items-center gap-1.5 shadow-sm"
                  >
                    {assignProductsMutation.isPending ? 'Saving...' : 'Save Allocation'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 2. Product Management */}
      {activeTab === 'products' && (
        <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">Shared Product Catalog</h2>
              <p className="text-xs text-slate-500">
                Manage all chemical products, base pricing, specifications, and availability.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowCreateProduct(true)}
              className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm font-medium hover:bg-indigo-700"
            >
              <Plus className="w-4 h-4" />
              Create Product
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-slate-600 uppercase text-xs">
                <tr>
                  <th className="px-4 py-3">SKU</th>
                  <th className="px-4 py-3">Product Name</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Base Price</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {products.map((p: any) => (
                  <tr key={p.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono text-xs">{p.sku}</td>
                    <td className="px-4 py-3 font-medium text-slate-900">{p.name}</td>
                    <td className="px-4 py-3 text-slate-600">{renderCategory(p.category, 'N/A')}</td>
                    <td className="px-4 py-3 font-semibold text-slate-900">${Number(p.basePrice || 0).toFixed(2)}</td>
                    <td className="px-4 py-3">
                      <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-xs font-medium">
                        {p.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right space-x-1.5">
                      <button
                        type="button"
                        title="View Details"
                        onClick={() => setViewProductTarget(p)}
                        className="inline-flex items-center justify-center p-1.5 rounded border border-slate-300 text-slate-700 hover:bg-slate-100 transition-colors"
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        title="Edit Product"
                        onClick={() => {
                          setEditProductTarget(p);
                          setEditProductForm({
                            name: p.name || '',
                            categoryName: typeof p.category === 'object' ? p.category?.name || '' : p.category || '',
                            basePrice: String(p.basePrice || ''),
                            uom: p.uom || 'KG',
                            status: p.status || 'ACTIVE',
                          });
                        }}
                        className="inline-flex items-center justify-center p-1.5 rounded border border-slate-300 text-slate-700 hover:bg-slate-100 transition-colors"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        title="Delete Product"
                        onClick={() => setDeleteProductTarget(p)}
                        className="inline-flex items-center justify-center p-1.5 rounded border border-rose-200 text-rose-600 hover:bg-rose-50 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Create Product Modal */}
          {showCreateProduct && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
              <div className="bg-white rounded-xl border border-slate-200 shadow-xl w-full max-w-md p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-lg font-semibold text-slate-900">Create Product</h3>
                  <button
                    type="button"
                    onClick={() => setShowCreateProduct(false)}
                    className="text-slate-400 hover:text-slate-600 text-sm font-medium"
                  >
                    ✕
                  </button>
                </div>
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">SKU</label>
                    <input
                      placeholder="e.g. HEX-NEW-01"
                      value={newProduct.sku}
                      onChange={(e) => setNewProduct({ ...newProduct, sku: e.target.value })}
                      className="w-full px-3 py-2 border rounded-lg text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Product Name</label>
                    <input
                      placeholder="e.g. HexaPure Pure Acetone"
                      value={newProduct.name}
                      onChange={(e) => setNewProduct({ ...newProduct, name: e.target.value })}
                      className="w-full px-3 py-2 border rounded-lg text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Category</label>
                    <input
                      placeholder="e.g. Industrial Solvents"
                      value={newProduct.categoryName}
                      onChange={(e) => setNewProduct({ ...newProduct, categoryName: e.target.value })}
                      className="w-full px-3 py-2 border rounded-lg text-sm"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">Base Price ($)</label>
                      <input
                        type="number"
                        placeholder="100.00"
                        value={newProduct.basePrice}
                        onChange={(e) => setNewProduct({ ...newProduct, basePrice: e.target.value })}
                        className="w-full px-3 py-2 border rounded-lg text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">UOM</label>
                      <select
                        value={newProduct.uom}
                        onChange={(e) => setNewProduct({ ...newProduct, uom: e.target.value })}
                        className="w-full px-3 py-2 border rounded-lg text-sm"
                      >
                        <option value="KG">KG</option>
                        <option value="LTR">LTR</option>
                        <option value="DRUM">DRUM</option>
                        <option value="MT">MT</option>
                      </select>
                    </div>
                  </div>
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowCreateProduct(false)}
                    className="px-4 py-2 border rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={createProductMutation.isPending || !newProduct.sku.trim() || !newProduct.name.trim() || !newProduct.basePrice.trim()}
                    onClick={() => createProductMutation.mutate(newProduct)}
                    className="px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm font-medium hover:bg-indigo-700 disabled:opacity-50"
                  >
                    {createProductMutation.isPending ? 'Saving...' : 'Save Product'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* View Product Modal */}
          {viewProductTarget && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
              <div className="bg-white rounded-xl border border-slate-200 shadow-xl w-full max-w-lg p-6 space-y-4">
                <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                  <div>
                    <h3 className="text-lg font-bold text-slate-900">{viewProductTarget.name}</h3>
                    <p className="text-xs font-mono text-indigo-600 mt-0.5">{viewProductTarget.sku}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setViewProductTarget(null)}
                    className="text-slate-400 hover:text-slate-600 text-sm font-medium"
                  >
                    ✕
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div className="p-3 bg-slate-50 rounded-lg">
                    <span className="text-xs font-medium text-slate-500 uppercase">Category</span>
                    <p className="font-semibold text-slate-900 mt-0.5">
                      {renderCategory(viewProductTarget.category, 'N/A')}
                    </p>
                  </div>
                  <div className="p-3 bg-slate-50 rounded-lg">
                    <span className="text-xs font-medium text-slate-500 uppercase">Base Price</span>
                    <p className="font-semibold text-slate-900 mt-0.5">
                      ${Number(viewProductTarget.basePrice || 0).toFixed(2)} / {viewProductTarget.uom || 'KG'}
                    </p>
                  </div>
                  <div className="p-3 bg-slate-50 rounded-lg">
                    <span className="text-xs font-medium text-slate-500 uppercase">Status</span>
                    <p className="font-semibold text-emerald-600 mt-0.5">{viewProductTarget.status}</p>
                  </div>
                  <div className="p-3 bg-slate-50 rounded-lg">
                    <span className="text-xs font-medium text-slate-500 uppercase">Stock Indicator</span>
                    <p className="font-semibold text-slate-900 mt-0.5">{viewProductTarget.stockIndicator || 'IN_STOCK'}</p>
                  </div>
                  <div className="p-3 bg-slate-50 rounded-lg col-span-2">
                    <span className="text-xs font-medium text-slate-500 uppercase">Description / Specs</span>
                    <p className="text-slate-700 mt-0.5 text-xs">
                      {viewProductTarget.description || viewProductTarget.technicalSpecs || 'Industrial grade chemical compliant with standard safety regulations.'}
                    </p>
                  </div>
                </div>
                <div className="flex justify-end pt-2">
                  <button
                    type="button"
                    onClick={() => setViewProductTarget(null)}
                    className="px-4 py-2 bg-slate-900 text-white rounded-lg text-sm font-medium hover:bg-slate-800"
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Edit Product Modal */}
          {editProductTarget && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
              <div className="bg-white rounded-xl border border-slate-200 shadow-xl w-full max-w-md p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-lg font-semibold text-slate-900">Edit Product</h3>
                    <p className="text-xs font-mono text-slate-500">{editProductTarget.sku}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setEditProductTarget(null)}
                    className="text-slate-400 hover:text-slate-600 text-sm font-medium"
                  >
                    ✕
                  </button>
                </div>
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Product Name</label>
                    <input
                      placeholder="Product Name"
                      value={editProductForm.name}
                      onChange={(e) => setEditProductForm({ ...editProductForm, name: e.target.value })}
                      className="w-full px-3 py-2 border rounded-lg text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Category</label>
                    <input
                      placeholder="Category"
                      value={editProductForm.categoryName}
                      onChange={(e) => setEditProductForm({ ...editProductForm, categoryName: e.target.value })}
                      className="w-full px-3 py-2 border rounded-lg text-sm"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">Base Price ($)</label>
                      <input
                        type="number"
                        placeholder="100.00"
                        value={editProductForm.basePrice}
                        onChange={(e) => setEditProductForm({ ...editProductForm, basePrice: e.target.value })}
                        className="w-full px-3 py-2 border rounded-lg text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">UOM</label>
                      <select
                        value={editProductForm.uom}
                        onChange={(e) => setEditProductForm({ ...editProductForm, uom: e.target.value })}
                        className="w-full px-3 py-2 border rounded-lg text-sm"
                      >
                        <option value="KG">KG</option>
                        <option value="LTR">LTR</option>
                        <option value="DRUM">DRUM</option>
                        <option value="MT">MT</option>
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Status</label>
                    <select
                      value={editProductForm.status}
                      onChange={(e) => setEditProductForm({ ...editProductForm, status: e.target.value })}
                      className="w-full px-3 py-2 border rounded-lg text-sm"
                    >
                      <option value="ACTIVE">ACTIVE</option>
                      <option value="INACTIVE">INACTIVE</option>
                      <option value="ARCHIVED">ARCHIVED</option>
                    </select>
                  </div>
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setEditProductTarget(null)}
                    className="px-4 py-2 border rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={updateProductMutation.isPending}
                    onClick={() => {
                      updateProductMutation.mutate({
                        id: editProductTarget.id,
                        data: {
                          name: editProductForm.name,
                          categoryName: editProductForm.categoryName,
                          basePrice: Number(editProductForm.basePrice),
                          uom: editProductForm.uom,
                          status: editProductForm.status,
                        },
                      });
                    }}
                    className="px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm font-medium hover:bg-indigo-700 disabled:opacity-50"
                  >
                    {updateProductMutation.isPending ? 'Saving...' : 'Save Changes'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Delete Product Modal */}
          {deleteProductTarget && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
              <div className="bg-white rounded-xl border border-slate-200 shadow-xl w-full max-w-sm p-6 space-y-4">
                <h3 className="text-lg font-semibold text-slate-900">Confirm Delete</h3>
                <p className="text-sm text-slate-600">
                  Are you sure you want to delete product{' '}
                  <span className="font-semibold text-slate-900">
                    {deleteProductTarget.name} ({deleteProductTarget.sku})
                  </span>
                  ? This will remove or archive it from the catalog.
                </p>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setDeleteProductTarget(null)}
                    className="px-4 py-2 border rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={deleteProductMutation.isPending}
                    onClick={() => deleteProductMutation.mutate(deleteProductTarget.id)}
                    className="px-4 py-2 bg-rose-600 text-white rounded-lg text-sm font-medium hover:bg-rose-700 disabled:opacity-50"
                  >
                    {deleteProductMutation.isPending ? 'Deleting...' : 'Delete'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 3. Product Assignment */}
      {activeTab === 'assignments' && (
        <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-4">
          <h2 className="text-lg font-semibold text-slate-900">Product Assignment</h2>
          <div className="flex flex-wrap gap-3">
            <select
              value={assignForm.employeeId}
              onChange={(e) => setAssignForm({ ...assignForm, employeeId: e.target.value })}
              className="px-3 py-2 border rounded-lg text-sm"
            >
              <option value="">Select Employee...</option>
              {employees.map((e: any) => (
                <option key={e.id} value={e.id}>
                  {e.name || e.email} ({e.role})
                </option>
              ))}
            </select>
            <select
              value={assignForm.productId}
              onChange={(e) => setAssignForm({ ...assignForm, productId: e.target.value })}
              className="px-3 py-2 border rounded-lg text-sm"
            >
              <option value="">Select Product...</option>
              {products.map((p: any) => (
                <option key={p.id} value={p.id}>
                  {p.sku} - {p.name}
                </option>
              ))}
            </select>
            <button
              onClick={() =>
                assignForm.employeeId &&
                assignForm.productId &&
                assignProductMutation.mutate(assignForm)
              }
              className="px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm font-medium"
            >
              Assign Eligible Product
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {assignments.map((a: any) => (
              <div key={a.id} className="py-2.5 flex items-center justify-between text-sm">
                <div>
                  <span className="font-medium">{a.employee?.name || a.employee?.email}</span>
                  <span className="mx-2 text-slate-400">→</span>
                  <span className="text-indigo-700 font-medium">
                    {a.product?.sku} ({a.product?.name})
                  </span>
                </div>
                <button
                  onClick={() => removeAssignmentMutation.mutate(a.id)}
                  className="text-xs text-rose-600 hover:underline"
                >
                  Remove
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 4. Role & Permission Management */}
      {activeTab === 'roles' && (
        <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-4">
          <h2 className="text-lg font-semibold text-slate-900">Role & Permission Management</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {Object.entries(roles).map(([roleName, perms]: [string, any]) => (
              <div key={roleName} className="p-4 rounded-lg border border-slate-200 bg-slate-50">
                <div className="font-semibold text-slate-900 mb-2">{roleName}</div>
                <div className="flex flex-wrap gap-1.5">
                  {(perms || []).map((perm: string) => (
                    <span
                      key={perm}
                      className="px-2 py-0.5 rounded bg-white border border-slate-200 text-xs text-slate-700"
                    >
                      {perm}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 5-9. Configurations */}
      {activeTab === 'system' && renderConfigEditor('system', 'System Configuration')}
      {activeTab === 'pricing' && renderConfigEditor('pricing', 'Pricing & Discount Configuration')}
      {/* 5. Approval Rules, Territory & Quota Governance */}
      {activeTab === 'approvals' && (() => {
        const approvalConfig = configs.approvalRules || {};
        const territoryMap = new Map<string, any[]>();
        employees.forEach((emp: any) => {
          const terr = emp.territory || 'Global';
          if (!territoryMap.has(terr)) territoryMap.set(terr, []);
          territoryMap.get(terr)!.push(emp);
        });

        const territoriesList = Array.from(territoryMap.keys());
        let totalOverlappingTerritories = 0;
        territoryMap.forEach((reps) => {
          if (reps.length > 1) totalOverlappingTerritories++;
        });

        const pendingOrders = approvalQueue.filter(
          (o: any) => o.status === 'SUBMITTED' || o.status === 'MANUAL_REVIEW' || o.status === 'ON_HOLD'
        );

        const filteredEmployees = employees.filter((emp: any) => {
          const searchLower = approvalEmployeeSearch.toLowerCase();
          const matchesSearch =
            !approvalEmployeeSearch ||
            emp.name?.toLowerCase().includes(searchLower) ||
            emp.email?.toLowerCase().includes(searchLower) ||
            emp.territory?.toLowerCase().includes(searchLower) ||
            emp.employeeId?.toLowerCase().includes(searchLower) ||
            emp.assignedProducts?.some((ap: any) =>
              ap.product?.name?.toLowerCase().includes(searchLower) ||
              ap.product?.sku?.toLowerCase().includes(searchLower)
            );

          const matchesTerritory =
            approvalTerritoryFilter === 'ALL' || emp.territory === approvalTerritoryFilter;

          return matchesSearch && matchesTerritory;
        });

        return (
          <div className="space-y-6">
            {/* 1. Header & Summary Cards */}
            <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-100 pb-5">
                <div>
                  <div className="flex items-center gap-2">
                    <div className="p-2 rounded-lg bg-emerald-50 text-emerald-700">
                      <Shield className="w-5 h-5" />
                    </div>
                    <div>
                      <h2 className="text-lg font-bold text-slate-900">Approval Rules, Territory & Quota Governance</h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Centralized Super Admin control for multi-rep territory conflicts, cross-territory permissions, product assignments, and sales quota enforcement.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span className="px-3 py-1 rounded-full bg-purple-50 text-purple-700 text-xs font-semibold border border-purple-200 flex items-center gap-1.5">
                    <Shield className="w-3.5 h-3.5" />
                    Super Admin Permission Gate
                  </span>
                </div>
              </div>

              {/* 4 Metric KPI Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-5">
                <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/60">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-slate-500 uppercase tracking-wider">Active Sales Reps</span>
                    <Users className="w-4 h-4 text-slate-400" />
                  </div>
                  <div className="text-2xl font-bold text-slate-900 mt-2">{employees.length}</div>
                  <div className="text-[11px] text-slate-500 mt-1">Across {territoriesList.length} global territories</div>
                </div>

                <div className="p-4 rounded-xl border border-amber-200 bg-amber-50/40">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-amber-800 uppercase tracking-wider">Same-Territory Overlaps</span>
                    <AlertTriangle className="w-4 h-4 text-amber-600" />
                  </div>
                  <div className="text-2xl font-bold text-amber-900 mt-2">{totalOverlappingTerritories} Territories</div>
                  <div className="text-[11px] text-amber-700 font-medium mt-1">
                    Super Admin approval required on deals
                  </div>
                </div>

                <div className="p-4 rounded-xl border border-indigo-200 bg-indigo-50/40">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-indigo-800 uppercase tracking-wider">Cross-Territory Gate</span>
                    <Globe className="w-4 h-4 text-indigo-600" />
                  </div>
                  <div className="text-2xl font-bold text-indigo-900 mt-2">Active</div>
                  <div className="text-[11px] text-indigo-700 font-medium mt-1">
                    Different territory sales need Super Admin sign-off
                  </div>
                </div>

                <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/40">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-emerald-800 uppercase tracking-wider">Pending Approvals</span>
                    <Clock className="w-4 h-4 text-emerald-600" />
                  </div>
                  <div className="text-2xl font-bold text-emerald-900 mt-2">{pendingOrders.length} Orders</div>
                  <div className="text-[11px] text-emerald-700 font-medium mt-1">
                    Awaiting Super Admin decision in queue
                  </div>
                </div>
              </div>
            </div>



            {/* 3. Employees, Products, Territory, Quota & Approval Matrix Table */}
            <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-4">
              <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                    <Users className="w-5 h-5 text-indigo-600" />
                    <span>Employees Territory, Product, Quota & Approval Matrix</span>
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Field-level governance: provisioned employees, selected products (min 1, max 3, non-exclusive), assigned territories, sales quota targets, and Super Admin approval.
                  </p>
                </div>

                {/* Filters */}
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <div className="relative min-w-[220px]">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="text"
                      value={approvalEmployeeSearch}
                      onChange={(e) => setApprovalEmployeeSearch(e.target.value)}
                      placeholder="Search employee, product, territory..."
                      className="w-full pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-900 focus:outline-none focus:ring-1 focus:ring-emerald-500 focus:bg-white"
                    />
                  </div>

                  <select
                    value={approvalTerritoryFilter}
                    onChange={(e) => setApprovalTerritoryFilter(e.target.value)}
                    className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800 font-medium focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  >
                    <option value="ALL">All Territories</option>
                    {territoriesList.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Employees Table */}
              <div className="overflow-x-auto border border-slate-200 rounded-lg">
                <table className="w-full text-sm text-left">
                  <thead className="bg-slate-50 text-slate-600 uppercase text-[11px] font-semibold border-b border-slate-200">
                    <tr>
                      <th className="px-4 py-3">Salesperson (Employee Info)</th>
                      <th className="px-4 py-3">Selected Products (Product Info)</th>
                      <th className="px-4 py-3">Territory</th>
                      <th className="px-4 py-3">Quota (Sales Target)</th>
                      <th className="px-4 py-3">Approved</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredEmployees.map((emp: any) => {
                      const repsInSameTerritory = territoryMap.get(emp.territory || 'Global') || [];
                      const hasTerritoryOverlap = repsInSameTerritory.length > 1;
                      const monthlyQuota = emp.monthlyQuota || approvalConfig.defaultMonthlyQuota || 50000;
                      const currency = emp.quotaCurrency || approvalConfig.defaultCurrency || 'SGD';
                      const totalSales = emp.totalSales || 0;
                      const progress = Math.min(100, Math.round((totalSales / monthlyQuota) * 100));
                      const isApproved = emp.isApproved !== undefined ? emp.isApproved : !hasTerritoryOverlap;
                      const assignedProductsList = emp.assignedProducts || [];

                      return (
                        <tr key={emp.id} className="hover:bg-slate-50 transition-colors">
                          {/* 1. Employee Info */}
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-2.5">
                              <div className="w-9 h-9 rounded-full bg-emerald-100 text-emerald-800 font-bold flex items-center justify-center text-xs shrink-0">
                                {emp.name?.slice(0, 2).toUpperCase() || 'EM'}
                              </div>
                              <div>
                                <div className="font-semibold text-slate-900 leading-tight">{emp.name}</div>
                                <div className="text-[11px] text-slate-500 mt-0.5">{emp.email}</div>
                                <div className="flex items-center gap-1.5 mt-1">
                                  <span className="px-1.5 py-0.2 rounded text-[9px] font-mono font-medium bg-slate-100 text-slate-600 border border-slate-200">
                                    {emp.employeeId || 'EMP'}
                                  </span>
                                  <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded text-[9px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                    <CheckCircle2 className="w-2.5 h-2.5 text-emerald-600" />
                                    Provisioned
                                  </span>
                                </div>
                              </div>
                            </div>
                          </td>

                          {/* 2. Selected Products (Product Info) */}
                          <td className="px-4 py-3">
                            <div className="space-y-1.5 max-w-[260px]">
                              {assignedProductsList.length > 0 ? (
                                <div className="flex flex-wrap gap-1 max-h-20 overflow-y-auto pr-1">
                                  {assignedProductsList.map((ap: any) => {
                                    const prod = ap.product || ap;
                                    // Count how many employees selected this product
                                    const coSelectedReps = employees.filter((e: any) =>
                                      e.assignedProducts?.some((p: any) => (p.product?.id || p.productId || p.id) === prod.id)
                                    );
                                    const isCoSelected = coSelectedReps.length > 1;

                                    return (
                                      <div
                                        key={prod.id}
                                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-indigo-50 text-indigo-900 border border-indigo-200"
                                        title={`${prod.name} (${prod.sku}) - Non-exclusive interest`}
                                      >
                                        <Package className="w-2.5 h-2.5 text-indigo-600 shrink-0" />
                                        <span className="truncate max-w-[90px]">{prod.name}</span>
                                        {isCoSelected && (
                                          <span className="px-1 rounded text-[8px] font-bold bg-purple-100 text-purple-700" title={`Selected by ${coSelectedReps.length} salespeople`}>
                                            {coSelectedReps.length} reps
                                          </span>
                                        )}
                                      </div>
                                    );
                                  })}
                                </div>
                              ) : (
                                <div className="text-[11px] text-amber-600 font-medium italic flex items-center gap-1">
                                  <AlertTriangle className="w-3 h-3 text-amber-500 shrink-0" />
                                  <span>No active product selection (Min 1 required)</span>
                                </div>
                              )}

                              <div className="flex items-center justify-between text-[10px] text-slate-500 pt-0.5">
                                <span className="font-medium text-slate-600">
                                  Active: <strong>{assignedProductsList.length}</strong> / 3 (Non-Exclusive)
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEmployeeProductModalTarget(emp);
                                    setSelectedProductIdsForEmp(
                                      assignedProductsList.map((ap: any) => ap.product?.id || ap.productId || ap.id)
                                    );
                                    setProductSearchTerm('');
                                  }}
                                  className="text-indigo-600 hover:text-indigo-800 font-semibold underline"
                                >
                                  Manage Products
                                </button>
                              </div>
                            </div>
                          </td>

                          {/* 3. Territory */}
                          <td className="px-4 py-3 text-xs">
                            <div className="space-y-1.5 max-w-[200px]">
                              <div className="inline-flex items-center gap-1.5 font-bold text-slate-900 px-2 py-0.5 rounded-lg bg-slate-100 border border-slate-200">
                                <Globe className="w-3.5 h-3.5 text-slate-600" />
                                <span>{emp.territory || 'Global'}</span>
                              </div>

                              {hasTerritoryOverlap ? (
                                <div className="p-1.5 rounded-md bg-amber-50 border border-amber-200 text-[10px] text-amber-900 leading-tight">
                                  <div className="font-bold flex items-center gap-1">
                                    <AlertTriangle className="w-3 h-3 text-amber-600" />
                                    <span>Same-Territory Overlap ({repsInSameTerritory.length} Reps)</span>
                                  </div>
                                  <div className="text-[9px] text-amber-700 mt-0.5">
                                    Super Admin approval mandatory for all orders in {emp.territory}.
                                  </div>
                                </div>
                              ) : (
                                <div className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                                  <Check className="w-3 h-3 text-emerald-600" />
                                  <span>Exclusive Territory</span>
                                </div>
                              )}

                              <div className="text-[10px] text-slate-500">
                                Conflict Rule: Gate Active
                              </div>
                            </div>
                          </td>

                          {/* 4. Quota (Sales Target) */}
                          <td className="px-4 py-3 text-xs">
                            <div className="space-y-1.5 min-w-[150px]">
                              <div className="flex items-center justify-between text-xs">
                                <span className="font-bold text-slate-900">
                                  {currency} {Number(monthlyQuota).toLocaleString()}
                                </span>
                                <span className="text-[10px] text-slate-500">Target / Mo</span>
                              </div>

                              <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden border border-slate-200">
                                <div
                                  className={`h-full rounded-full transition-all ${
                                    progress >= 100 ? 'bg-emerald-500' : progress >= 50 ? 'bg-teal-500' : 'bg-amber-500'
                                  }`}
                                  style={{ width: `${progress}%` }}
                                />
                              </div>

                              <div className="flex items-center justify-between text-[10px] text-slate-500">
                                <span>Sales: {currency} {Number(totalSales).toLocaleString()}</span>
                                <span className="font-bold text-slate-800">{progress}%</span>
                              </div>
                            </div>
                          </td>

                          {/* 5. Approved (Super Admin Approval) */}
                          <td className="px-4 py-3 text-xs">
                            <div className="space-y-1.5">
                              {isApproved ? (
                                <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                  <span>Approved</span>
                                </div>
                              ) : (
                                <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-800 border border-amber-200">
                                  <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                                  <span>Approval Required</span>
                                </div>
                              )}

                              <div className="flex items-center gap-1.5 pt-0.5">
                                <button
                                  type="button"
                                  disabled={updateEmployeeMutation.isPending}
                                  onClick={() =>
                                    updateEmployeeMutation.mutate({
                                      id: emp.id,
                                      data: { isApproved: !isApproved, approved: !isApproved },
                                    })
                                  }
                                  className={`px-2 py-0.5 rounded text-[10px] font-bold transition-colors ${
                                    isApproved
                                      ? 'bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200'
                                      : 'bg-emerald-600 text-white hover:bg-emerald-700'
                                  }`}
                                >
                                  {isApproved ? 'Revoke Approval' : 'Approve Now'}
                                </button>
                              </div>

                              <div className="text-[9px] text-slate-400">
                                {isApproved ? 'Super Admin sign-off active' : 'Awaiting Super Admin authorization'}
                              </div>
                            </div>
                          </td>

                          {/* 6. Actions */}
                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setQuotaConfigTarget(emp);
                                  setQuotaEditForm({
                                    territory: emp.territory || 'India',
                                    monthlyQuota: monthlyQuota,
                                    currency: currency,
                                    isApproved: isApproved,
                                  });
                                }}
                                className="px-2.5 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded-lg text-xs font-semibold transition-colors border border-indigo-200 flex items-center gap-1"
                                title="Configure Quota, Territory & Approval"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                                <span>Configure</span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* 5. Live Super Admin Approval Action Center (Orders Queue) */}
            <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div>
                  <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                    <CheckSquare className="w-5 h-5 text-emerald-600" />
                    <span>Super Admin Approval Action Center</span>
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Review and authorize pending sales orders, same-territory collision requests, and cross-territory exceptions.
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-xs font-bold">
                    {pendingOrders.length} Pending Actions
                  </span>
                  <button
                    type="button"
                    onClick={() => refetchApprovalQueue()}
                    className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 text-xs font-medium"
                    title="Refresh approval queue"
                  >
                    Refresh
                  </button>
                </div>
              </div>

              {pendingOrders.length === 0 ? (
                <div className="py-12 text-center border-2 border-dashed border-slate-200 rounded-xl space-y-2">
                  <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto" />
                  <p className="text-sm font-semibold text-slate-800">All Approvals Cleared</p>
                  <p className="text-xs text-slate-500">
                    There are no orders or territory exception requests currently awaiting Super Admin decision.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto border border-slate-200 rounded-lg">
                  <table className="w-full text-sm text-left">
                    <thead className="bg-slate-50 text-slate-600 uppercase text-[11px] font-semibold border-b border-slate-200">
                      <tr>
                        <th className="px-4 py-3">Order # & Status</th>
                        <th className="px-4 py-3">Sales Rep & Territory</th>
                        <th className="px-4 py-3">Customer & Destination</th>
                        <th className="px-4 py-3">Products & Value</th>
                        <th className="px-4 py-3">Territory Approval Trigger</th>
                        <th className="px-4 py-3 text-right">Super Admin Decision</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {pendingOrders.map((ord: any) => {
                        const repTerritory = ord.createdBy?.territory || 'Global';
                        const custTerritory = ord.customer?.state || ord.customer?.city || 'India';
                        const repsInTerritory = territoryMap.get(repTerritory) || [];
                        const isSameTerritoryOverlap = repsInTerritory.length > 1;
                        const isCrossTerritory =
                          custTerritory &&
                          !custTerritory.toLowerCase().includes(repTerritory.toLowerCase()) &&
                          !repTerritory.toLowerCase().includes(custTerritory.toLowerCase());

                        return (
                          <tr key={ord.id} className="hover:bg-slate-50 transition-colors">
                            {/* Order # */}
                            <td className="px-4 py-3">
                              <span className="font-mono text-xs font-bold text-slate-900 block">{ord.orderNumber}</span>
                              <span className="inline-block mt-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-amber-100 text-amber-800">
                                {ord.status}
                              </span>
                              <div className="text-[10px] text-slate-400 mt-1">
                                {new Date(ord.createdAt).toLocaleDateString()}
                              </div>
                            </td>

                            {/* Rep & Territory */}
                            <td className="px-4 py-3 text-xs">
                              <div className="font-semibold text-slate-900">{ord.createdBy?.name || 'Sales Rep'}</div>
                              <div className="text-[11px] text-slate-500">{ord.createdBy?.email}</div>
                              <div className="mt-1 flex items-center gap-1 text-[11px] font-medium text-slate-700">
                                <Globe className="w-3 h-3 text-slate-400" />
                                <span>Rep Territory: {repTerritory}</span>
                              </div>
                            </td>

                            {/* Customer */}
                            <td className="px-4 py-3 text-xs">
                              <div className="font-semibold text-slate-900">{ord.customer?.companyName || 'Customer'}</div>
                              <div className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5">
                                <MapPin className="w-3 h-3 text-slate-400" />
                                <span>{ord.customer?.city}, {ord.customer?.state}</span>
                              </div>
                            </td>

                            {/* Products & Value */}
                            <td className="px-4 py-3 text-xs">
                              <div className="font-bold text-slate-900 text-sm">
                                ${Number(ord.totalAmount || 0).toLocaleString()}
                              </div>
                              <div className="text-[11px] text-slate-500 mt-0.5">
                                {ord.lines?.length || 0} line item(s)
                              </div>
                              <div className="flex flex-wrap gap-1 mt-1 max-w-[180px]">
                                {ord.lines?.map((l: any) => (
                                  <span
                                    key={l.id}
                                    className="px-1.5 py-0.2 rounded text-[9px] font-mono bg-slate-100 text-slate-700 border border-slate-200"
                                  >
                                    {l.product?.sku || 'CHEM'} ({l.quantity} {l.uom || 'KG'})
                                  </span>
                                ))}
                              </div>
                            </td>

                            {/* Approval Trigger Tag */}
                            <td className="px-4 py-3 text-xs">
                              <div className="space-y-1 max-w-[220px]">
                                {isCrossTerritory && (
                                  <div className="p-1.5 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-950 text-[10px] leading-tight">
                                    <div className="font-bold flex items-center gap-1 text-indigo-800">
                                      <Globe className="w-3 h-3 text-indigo-600" />
                                      <span>Cross-Territory Order</span>
                                    </div>
                                    <div className="text-[9px] text-indigo-700 mt-0.5">
                                      Rep ({repTerritory}) selling to Customer in ({custTerritory}). Super Admin permission required.
                                    </div>
                                  </div>
                                )}

                                {isSameTerritoryOverlap && (
                                  <div className="p-1.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-950 text-[10px] leading-tight">
                                    <div className="font-bold flex items-center gap-1 text-amber-800">
                                      <AlertTriangle className="w-3 h-3 text-amber-600" />
                                      <span>Same-Territory Overlap</span>
                                    </div>
                                    <div className="text-[9px] text-amber-700 mt-0.5">
                                      {repTerritory} is shared by {repsInTerritory.length} reps. Super Admin approval mandatory.
                                    </div>
                                  </div>
                                )}

                                {Number(ord.totalAmount) >= (approvalConfig.autoApproveUnderAmount || 5000) && (
                                  <div className="text-[10px] text-slate-600 font-medium">
                                    • Order value (${Number(ord.totalAmount).toLocaleString()}) exceeds auto-approval floor ($5,000)
                                  </div>
                                )}
                              </div>
                            </td>

                            {/* Action Buttons */}
                            <td className="px-4 py-3 text-right space-x-1.5 whitespace-nowrap">
                              <button
                                type="button"
                                disabled={reviewApprovalMutation.isPending}
                                onClick={() =>
                                  reviewApprovalMutation.mutate({
                                    orderId: ord.id,
                                    decision: 'APPROVE',
                                    reason: 'Super Admin territory & quota approval granted',
                                  })
                                }
                                className="px-3 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold transition-colors disabled:opacity-50 shadow-sm"
                              >
                                Approve
                              </button>
                              <button
                                type="button"
                                disabled={reviewApprovalMutation.isPending}
                                onClick={() => {
                                  const reason = window.prompt('Reason for rejection:');
                                  if (reason) {
                                    reviewApprovalMutation.mutate({
                                      orderId: ord.id,
                                      decision: 'REJECT',
                                      reason,
                                    });
                                  }
                                }}
                                className="px-2.5 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 rounded-lg text-xs font-semibold transition-colors border border-rose-200"
                              >
                                Reject
                              </button>
                              <button
                                type="button"
                                disabled={reviewApprovalMutation.isPending}
                                onClick={() =>
                                  reviewApprovalMutation.mutate({
                                    orderId: ord.id,
                                    decision: 'HOLD',
                                    reason: 'Placed on hold by Super Admin for territory verification',
                                  })
                                }
                                className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold transition-colors"
                              >
                                Hold
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Modal: Select Eligible Products for Employee (Image 2 Rules) */}
            {employeeProductModalTarget && (
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4 overflow-y-auto">
                <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-lg my-8 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
                  <div className="bg-slate-900 text-white px-6 py-4 flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-lg bg-indigo-600 flex items-center justify-center text-white font-bold">
                        <Package className="w-4 h-4" />
                      </div>
                      <div>
                        <h3 className="text-base font-bold text-white">Select Eligible Products</h3>
                        <p className="text-xs text-slate-400">{employeeProductModalTarget.name} ({employeeProductModalTarget.email})</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setEmployeeProductModalTarget(null)}
                      className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800 transition-colors"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>

                  <div className="p-6 space-y-4 text-xs">
                    {/* Policy Notice Box */}
                    <div className="p-3 bg-indigo-50 border border-indigo-200 rounded-xl text-indigo-900 space-y-1">
                      <div className="font-bold flex items-center gap-1 text-indigo-800">
                        <Shield className="w-3.5 h-3.5 text-indigo-600" />
                        <span>Corporate Product Selection Policy (Image 2)</span>
                      </div>
                      <p className="text-[11px] leading-relaxed text-indigo-800">
                        Displaying only currently eligible active catalog products. Enforces <strong>minimum 1</strong> and <strong>maximum 3</strong> active selections per employee. Product selection represents assignment/interest, not exclusive ownership (multiple salespeople may select the same product).
                      </p>
                    </div>

                    {/* Counter & Search */}
                    <div className="flex items-center justify-between gap-2">
                      <div className="relative flex-1">
                        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                        <input
                          type="text"
                          value={productSearchTerm}
                          onChange={(e) => setProductSearchTerm(e.target.value)}
                          placeholder="Search eligible products by name or SKU..."
                          className="w-full pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-900 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                        />
                      </div>
                      <span className={`px-2.5 py-1 rounded-lg font-bold text-xs ${
                        selectedProductIdsForEmp.length >= 1 && selectedProductIdsForEmp.length <= 3
                          ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                          : 'bg-rose-100 text-rose-800 border border-rose-200'
                      }`}>
                        {selectedProductIdsForEmp.length} of 3 Selected
                      </span>
                    </div>

                    {/* Product List */}
                    <div className="max-h-60 overflow-y-auto border border-slate-200 rounded-xl divide-y divide-slate-100">
                      {products
                        .filter((p: any) =>
                          !productSearchTerm ||
                          p.name?.toLowerCase().includes(productSearchTerm.toLowerCase()) ||
                          p.sku?.toLowerCase().includes(productSearchTerm.toLowerCase())
                        )
                        .map((prod: any) => {
                          const isSelected = selectedProductIdsForEmp.includes(prod.id);
                          const coSelectedReps = employees.filter((e: any) =>
                            e.id !== employeeProductModalTarget.id &&
                            e.assignedProducts?.some((ap: any) => (ap.product?.id || ap.productId || ap.id) === prod.id)
                          );

                          return (
                            <div
                              key={prod.id}
                              onClick={() => {
                                if (isSelected) {
                                  setSelectedProductIdsForEmp(selectedProductIdsForEmp.filter((id) => id !== prod.id));
                                } else {
                                  if (selectedProductIdsForEmp.length >= 3) {
                                    showToast('error', 'Maximum 3 active product selections allowed by policy.');
                                    return;
                                  }
                                  setSelectedProductIdsForEmp([...selectedProductIdsForEmp, prod.id]);
                                }
                              }}
                              className={`p-3 flex items-center justify-between cursor-pointer transition-colors ${
                                isSelected ? 'bg-indigo-50/70' : 'hover:bg-slate-50'
                              }`}
                            >
                              <div className="flex items-center gap-3">
                                <input
                                  type="checkbox"
                                  checked={isSelected}
                                  onChange={() => {}}
                                  className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500 border-slate-300"
                                />
                                <div>
                                  <div className="font-semibold text-slate-900">{prod.name}</div>
                                  <div className="text-[11px] text-slate-500 flex items-center gap-1.5 mt-0.5">
                                    <span className="font-mono">{prod.sku}</span>
                                    <span>•</span>
                                    <span>{prod.category?.name || prod.category || 'General'}</span>
                                    {prod.basePrice && (
                                      <>
                                        <span>•</span>
                                        <span>${Number(prod.basePrice).toLocaleString()}</span>
                                      </>
                                    )}
                                  </div>
                                </div>
                              </div>

                              <div>
                                {coSelectedReps.length > 0 && (
                                  <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-purple-100 text-purple-800" title={`Also selected by ${coSelectedReps.map((r: any) => r.name).join(', ')}`}>
                                    Shared ({coSelectedReps.length} other rep{coSelectedReps.length > 1 ? 's' : ''})
                                  </span>
                                )}
                              </div>
                            </div>
                          );
                        })}
                    </div>

                    <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                      <span className="text-[11px] text-slate-500">
                        {selectedProductIdsForEmp.length === 0
                          ? 'Select at least 1 product to proceed.'
                          : `${selectedProductIdsForEmp.length} product(s) selected.`}
                      </span>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => setEmployeeProductModalTarget(null)}
                          className="px-4 py-2 border rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={
                            selectedProductIdsForEmp.length < 1 ||
                            selectedProductIdsForEmp.length > 3 ||
                            updateEmployeeProductsMutation.isPending
                          }
                          onClick={() => {
                            updateEmployeeProductsMutation.mutate({
                              employeeId: employeeProductModalTarget.id,
                              productIds: selectedProductIdsForEmp,
                            });
                          }}
                          className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold transition-colors disabled:opacity-50 shadow-sm"
                        >
                          {updateEmployeeProductsMutation.isPending ? 'Saving...' : 'Save Selection'}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Modal: Configure Employee Quota, Territory & Approval */}
            {quotaConfigTarget && (
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4 overflow-y-auto">
                <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-md my-8 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
                  <div className="bg-slate-900 text-white px-6 py-4 flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-lg bg-emerald-600 flex items-center justify-center text-white font-bold">
                        <Target className="w-4 h-4" />
                      </div>
                      <div>
                        <h3 className="text-base font-bold text-white">Configure Quota, Territory & Approval</h3>
                        <p className="text-xs text-slate-400">{quotaConfigTarget.name} ({quotaConfigTarget.email})</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setQuotaConfigTarget(null)}
                      className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800 transition-colors"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      updateEmployeeMutation.mutate({
                        id: quotaConfigTarget.id,
                        data: {
                          territory: quotaEditForm.territory,
                          monthlyQuota: Number(quotaEditForm.monthlyQuota),
                          currency: quotaEditForm.currency,
                          isApproved: quotaEditForm.isApproved,
                          approved: quotaEditForm.isApproved,
                        },
                      });
                      setQuotaConfigTarget(null);
                    }}
                    className="p-6 space-y-4 text-xs"
                  >
                    <div>
                      <label className="block text-xs font-semibold text-slate-800 mb-1">
                        Assigned Territory *
                      </label>
                      <input
                        type="text"
                        required
                        value={quotaEditForm.territory}
                        onChange={(e) => setQuotaEditForm({ ...quotaEditForm, territory: e.target.value })}
                        placeholder="e.g. Vizag, Hyderabad, Bangalore, India..."
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-slate-900 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                        list="territory-presets"
                      />
                      <datalist id="territory-presets">
                        <option value="Vizag" />
                        <option value="Hyderabad" />
                        <option value="Bangalore" />
                        <option value="India" />
                        <option value="North America" />
                        <option value="Europe" />
                        <option value="Asia-Pacific" />
                        <option value="Middle East" />
                        <option value="Global" />
                      </datalist>

                      {/* Live overlap detection */}
                      {(() => {
                        const existingInTerr = (territoryMap.get(quotaEditForm.territory) || []).filter(
                          (r: any) => r.id !== quotaConfigTarget.id
                        );
                        if (existingInTerr.length > 0) {
                          return (
                            <div className="mt-2 p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-[11px] leading-tight">
                              <span className="font-bold">⚠️ Same-Territory Notice:</span> {quotaEditForm.territory} already has{' '}
                              <span className="font-semibold">{existingInTerr.map((r: any) => r.name).join(', ')}</span>.{' '}
                              Super Admin approval will be mandatory for all orders created by reps in this territory.
                            </div>
                          );
                        }
                        return (
                          <div className="mt-2 text-[11px] text-emerald-700 font-medium flex items-center gap-1">
                            <Check className="w-3 h-3 text-emerald-600" />
                            <span>This territory is exclusive to this sales rep.</span>
                          </div>
                        );
                      })()}
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-800 mb-1">
                          Monthly Sales Target Quota *
                        </label>
                        <input
                          type="number"
                          required
                          min="1000"
                          step="1000"
                          value={quotaEditForm.monthlyQuota}
                          onChange={(e) => setQuotaEditForm({ ...quotaEditForm, monthlyQuota: Number(e.target.value) })}
                          className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono text-slate-900 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-800 mb-1">
                          Quota Currency *
                        </label>
                        <select
                          value={quotaEditForm.currency}
                          onChange={(e) => setQuotaEditForm({ ...quotaEditForm, currency: e.target.value })}
                          className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-slate-900 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                        >
                          <option value="SGD">SGD (S$ - Singapore Dollar)</option>
                          <option value="USD">USD ($ - US Dollar)</option>
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-800 mb-1">
                        Super Admin Approval Status
                      </label>
                      <select
                        value={quotaEditForm.isApproved ? 'APPROVED' : 'PENDING'}
                        onChange={(e) => setQuotaEditForm({ ...quotaEditForm, isApproved: e.target.value === 'APPROVED' })}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-slate-900 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                      >
                        <option value="APPROVED">Approved (Authorized by Super Admin)</option>
                        <option value="PENDING">Approval Required / Under Review</option>
                      </select>
                    </div>

                    <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-slate-700 space-y-1">
                      <div className="text-[11px] font-bold uppercase text-slate-500">Currently Assigned Products:</div>
                      <div className="font-semibold text-slate-900 text-xs">
                        {quotaConfigTarget.assignedProducts?.length || 0} Products authorized (Min 1, Max 3)
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Use "Manage Products" in the table to assign or select eligible catalog items.
                      </div>
                    </div>

                    <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setQuotaConfigTarget(null)}
                        className="px-4 py-2 border rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={updateEmployeeMutation.isPending}
                        className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold transition-colors disabled:opacity-50 shadow-sm"
                      >
                        {updateEmployeeMutation.isPending ? 'Saving...' : 'Save Configuration'}
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            )}
          </div>
        );
      })()}
      {/* Finance Module container grouping Payment Policies, Commission Config, and Reports & Audit Logs */}
      {(['finance', 'payments', 'commissions', 'audit'].includes(activeTab)) && (
        <div className="space-y-4">
          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800 uppercase tracking-wide">
                  Finance Module
                </span>
                <h2 className="text-base font-bold text-slate-900">Finance & Corporate Governance</h2>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Financial governance sub-modules: Payment Policies, Commission Configuration, and Reports & Audit Logs.
              </p>
            </div>

            <div className="flex items-center bg-slate-100 p-1 rounded-lg border border-slate-200 text-xs">
              <button
                type="button"
                onClick={() => setActiveTab('payments')}
                className={`px-3 py-1.5 rounded-md font-semibold transition-all ${
                  activeTab === 'payments' || activeTab === 'finance'
                    ? 'bg-white text-emerald-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Payment Policies
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('commissions')}
                className={`px-3 py-1.5 rounded-md font-semibold transition-all ${
                  activeTab === 'commissions'
                    ? 'bg-white text-emerald-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Commission Config
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('audit')}
                className={`px-3 py-1.5 rounded-md font-semibold transition-all ${
                  activeTab === 'audit'
                    ? 'bg-white text-emerald-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Reports & Audit Logs
              </button>
            </div>
          </div>

          {(activeTab === 'payments' || activeTab === 'finance') && renderConfigEditor('paymentPolicies', 'Payment Policies')}
          {activeTab === 'commissions' && renderConfigEditor('commission', 'Commission Configuration')}
          {activeTab === 'audit' && (
            <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
              <h2 className="text-lg font-semibold text-slate-900 mb-4">Reports & Audit Logs</h2>
              <div className="space-y-2 max-h-96 overflow-y-auto">
                {auditLogs.map((log: any) => (
                  <div
                    key={log.id}
                    className="p-3 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between text-xs"
                  >
                    <div>
                      <span className="font-semibold text-slate-900">{log.action}</span>
                      <span className="mx-2 text-slate-400">•</span>
                      <span className="text-slate-600">
                        {log.entityType} ({log.entityId})
                      </span>
                    </div>
                    <div className="text-slate-500">
                      {log.user?.email || 'System'} • {new Date(log.createdAt).toLocaleString()}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
