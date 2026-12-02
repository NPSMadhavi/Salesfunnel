export type UserRole =
  | 'SUPER_ADMIN'
  | 'SALES_OPERATIONS'
  | 'SALES_EMPLOYEE'
  | 'FINANCE'
  | 'LOGISTICS'
  | 'CUSTOMER';

export interface User {
  id: string;
  employeeId?: string;
  email: string;
  name: string;
  role: UserRole;
  status: 'ACTIVE' | 'SUSPENDED' | 'EXITED';
  territory?: string;
  joiningDate?: string;
  permissions?: string[];
  modules?: string[];
}

export interface ProductCategory {
  id: string;
  code: string;
  name: string;
  description?: string;
}

export interface Product {
  id: string;
  sku: string;
  name: string;
  categoryId: string;
  category?: ProductCategory;
  description?: string;
  imageUrl?: string;
  uom: string;
  technicalSpecs?: string;
  basePrice: number;
  currency: string;
  taxRate: number;
  minOrderQty: number;
  region?: string;
  availability: boolean;
  stockIndicator: string;
  totalAvailableStock?: number;
  availableQuantity?: number;
  reservedQuantity?: number;
  allocatedQuantity?: number;
  incomingQuantity?: number;
  dispatchedQuantity?: number;
  totalPhysicalStock?: number;
  lowStockThreshold?: number;
  leadTimeDays: number;
  sdsUrl?: string;
  hazardousFlag: boolean;
  storageConditions?: string;
  transportConditions?: string;
  status: string;
  assignmentId?: string;
  assignedAt?: string;
}

export interface CustomerContact {
  id: string;
  customerId: string;
  contactName: string;
  designation?: string;
  email: string;
  phone: string;
  department?: string;
  isPrimary: boolean;
}

export interface Customer {
  id: string;
  customerNumber: string;
  companyName: string;
  customerType: string;
  industry?: string;
  gstin?: string;
  companyRegNumber?: string;
  website?: string;
  primaryEmail: string;
  primaryPhone: string;
  billingAddress: string;
  shippingAddress: string;
  country: string;
  state: string;
  city: string;
  postalCode: string;
  customerStatus: string;
  assignedUserId: string;
  assignedUser?: { id: string; name: string; email: string; role?: string; employeeId?: string };
  assignedProducts?: Array<{
    id: string;
    sku: string;
    name: string;
    category?: any;
    basePrice?: number;
    uom?: string;
    source?: string;
  }>;
  contacts?: CustomerContact[];
  _count?: { leads: number; opportunities: number; quotations: number; orders: number };
}

export interface LeadActivity {
  id: string;
  leadId: string;
  type: 'CALL' | 'EMAIL' | 'MEETING' | 'NOTE';
  subject: string;
  description?: string;
  followUpDate?: string;
  scheduledAt: string;
  completedAt?: string;
  user?: { name: string };
}

export interface Lead {
  id: string;
  leadNumber: string;
  leadName: string;
  companyName: string;
  customerId?: string;
  customer?: Customer;
  contactPerson: string;
  email: string;
  phone: string;
  source: string;
  interestedProductId?: string;
  interestedProduct?: Product;
  expectedQuantity?: number;
  estimatedValue?: number;
  territory?: string;
  description?: string;
  followUpDate?: string;
  assignedUserId: string;
  assignedUser?: { name: string; email: string };
  status: 'NEW' | 'CONTACTED' | 'QUALIFIED' | 'CONVERTED' | 'LOST' | 'DISQUALIFIED' | 'ON_HOLD';
  convertedAt?: string;
  convertedToOppId?: string;
  activities?: LeadActivity[];
}

export interface OpportunityStageHistory {
  id: string;
  opportunityId: string;
  fromStage: string;
  toStage: string;
  changedBy: string;
  reason?: string;
  createdAt: string;
}

export interface Opportunity {
  id: string;
  opportunityNumber: string;
  opportunityName: string;
  customerId: string;
  customer: Customer;
  sourceLeadId?: string;
  productId?: string;
  product?: Product;
  expectedQuantity?: number;
  estimatedValue: number;
  currency: string;
  probability: number;
  expectedClosingDate?: string;
  stage: 'QUALIFICATION' | 'NEEDS_ANALYSIS' | 'QUOTATION' | 'NEGOTIATION' | 'WON' | 'LOST';
  competitor?: string;
  description?: string;
  assignedUserId: string;
  assignedUser?: { name: string; email: string };
  stageHistory?: OpportunityStageHistory[];
}

export interface QuotationItem {
  id?: string;
  productId: string;
  sku: string;
  product?: Product;
  quantity: number;
  uom: string;
  unitPrice: number;
  discountPercent: number;
  discountAmount: number;
  taxRate: number;
  taxAmount: number;
  lineTotal: number;
}

export interface Quotation {
  id: string;
  quotationNumber: string;
  customerId: string;
  customer: Customer;
  contactPerson?: string;
  opportunityId?: string;
  validUntil: string;
  paymentTerms: string;
  deliveryTerms: string;
  subtotal: number;
  discountAmount: number;
  taxAmount: number;
  totalAmount: number;
  currency: string;
  notes?: string;
  status: string;
  revisionNumber: number;
  createdById: string;
  createdBy?: { name: string; email: string };
  pdfUrl?: string;
  items: QuotationItem[];
}

export interface SalesOrderLine {
  id: string;
  productId: string;
  sku: string;
  product?: Product;
  quantity: number;
  uom: string;
  unitPrice: number;
  discountPercent: number;
  taxRate: number;
  lineTotal: number;
  shippedQuantity: number;
  remainingQuantity: number;
}

export interface SalesApproval {
  id: string;
  orderId: string;
  approverId: string;
  approver?: { name: string; role: string };
  decision: string;
  reason?: string;
  previousStatus: string;
  newStatus: string;
  approvalLevel: number;
  createdAt: string;
}

export interface SalesOrder {
  id: string;
  orderNumber: string;
  customerId: string;
  customer: Customer;
  contactPerson?: string;
  opportunityId?: string;
  quotationId?: string;
  subtotal: number;
  discountAmount: number;
  taxAmount: number;
  totalAmount: number;
  currency: string;
  paymentTerms: string;
  expectedDeliveryDate?: string;
  billingAddress: string;
  shippingAddress: string;
  customerPoRef?: string;
  notes?: string;
  status: string;
  createdById: string;
  createdBy?: { name: string; email: string; territory?: string };
  approvedById?: string;
  approvedBy?: { name: string };
  approvedAt?: string;
  lines: SalesOrderLine[];
  approvals?: SalesApproval[];
  invoices?: Invoice[];
  shipments?: Shipment[];
}

export interface InvoiceLine {
  id: string;
  productId: string;
  description: string;
  quantity: number;
  unitPrice: number;
  taxRate: number;
  taxAmount: number;
  totalAmount: number;
}

export interface Payment {
  id: string;
  paymentNumber: string;
  invoiceId: string;
  orderId: string;
  amount: number;
  paymentDate: string;
  paymentMethod: string;
  paymentReference: string;
  status: string;
  notes?: string;
}

export interface Invoice {
  id: string;
  invoiceNumber: string;
  orderId: string;
  order?: SalesOrder;
  customerId: string;
  customer: Customer;
  billingAddress: string;
  invoiceDate: string;
  dueDate: string;
  subtotal: number;
  taxAmount: number;
  discountAmount: number;
  totalAmount: number;
  paidAmount: number;
  outstandingAmount: number;
  currency: string;
  paymentStatus: string;
  pdfUrl?: string;
  lines: InvoiceLine[];
  payments: Payment[];
}

export interface Warehouse {
  id: string;
  code: string;
  name: string;
  location: string;
  address: string;
  contactPerson?: string;
  contactPhone?: string;
  isActive: boolean;
}

export interface InventoryItem {
  id: string;
  warehouseId: string;
  warehouse: Warehouse;
  productId: string;
  product: Product;
  availableQuantity: number;
  reservedQuantity: number;
  allocatedQuantity: number;
  incomingQuantity?: number;
  reorderLevel: number;
}

export interface Supplier {
  id: string;
  supplierCode: string;
  supplierName: string;
  contactPerson: string;
  email: string;
  phone: string;
  address: string;
  gstin?: string;
  status: string;
  suppliedProducts?: string;
}

export interface PurchaseRequest {
  id: string;
  requestNumber: string;
  orderId?: string;
  order?: SalesOrder;
  productId: string;
  product: Product;
  requiredQuantity: number;
  reason: string;
  priority: string;
  status: string;
  requestedBy: string;
  createdAt: string;
  orderNumber?: string;
  customerName?: string;
  productName?: string;
  sku?: string;
  uom?: string;
  orderQuantity?: number;
  availableQuantity?: number;
  shortageQuantity?: number;
  warehouseName?: string;
  warehouseCode?: string;
  warehouseId?: string;
}

export interface PurchaseOrder {
  id: string;
  poNumber: string;
  supplierId: string;
  supplier: Supplier;
  totalAmount: number;
  status: string;
  lines: any[];
}

export interface ShipmentTracking {
  id: string;
  shipmentId: string;
  status: string;
  location?: string;
  notes?: string;
  timestamp: string;
}

export interface DeliveryProof {
  id: string;
  shipmentId: string;
  receiverName: string;
  deliveryDate: string;
  deliveryLocation?: string;
  customerAcceptance: 'PENDING' | 'ACCEPTED' | 'REJECTED' | 'DISPUTED';
  customerNotes?: string;
}

export interface Shipment {
  id: string;
  shipmentNumber: string;
  orderId: string;
  order?: SalesOrder;
  customerId: string;
  customer: Customer;
  warehouseId: string;
  warehouse?: Warehouse;
  carrier: string;
  trackingNumber?: string;
  dispatchDate?: string;
  expectedDeliveryDate?: string;
  status: string;
  items: any[];
  trackingEvents?: ShipmentTracking[];
  proofOfDelivery?: DeliveryProof;
}

export interface CommissionAccrual {
  id: string;
  orderId: string;
  order: {
    id: string;
    orderNumber: string;
    totalAmount: number;
    status: string;
    customer: { companyName: string };
  };
  employeeId: string;
  employee: {
    name: string;
    email: string;
    employeeId?: string;
  };
  orderValue: number;
  commissionRate: number;
  calculatedAmount: number;
  status: string;
  remarks?: string;
  createdAt: string;
}

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  category: string;
  referenceType?: string;
  referenceId?: string;
  isRead: boolean;
  createdAt: string;
}
