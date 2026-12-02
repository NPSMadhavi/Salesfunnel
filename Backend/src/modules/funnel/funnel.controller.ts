import { Request, Response, NextFunction } from 'express';
import prisma from '../../prisma/client';

const WORKFLOW_STAGES = [
  { key: 'PRODUCT_SELECTION', name: 'Product Selection', role: 'SALES_EMPLOYEE' },
  { key: 'CUSTOMER_CREATION', name: 'Customer Management', role: 'SALES_EMPLOYEE' },
  { key: 'LEAD', name: 'Lead Management', role: 'SALES_EMPLOYEE' },
  { key: 'OPPORTUNITY', name: 'Opportunity Management', role: 'SALES_EMPLOYEE' },
  { key: 'QUOTATION', name: 'Quotation Management', role: 'SALES_EMPLOYEE' },
  { key: 'SALES_ORDER', name: 'Sales Order Creation', role: 'SALES_EMPLOYEE' },
  { key: 'VALIDATION', name: 'Product, Pricing & Compliance Validation', role: 'SALES_OPERATIONS' },
  { key: 'SALES_APPROVAL', name: 'Sales Operations Review & Approval', role: 'SALES_OPERATIONS' },
  { key: 'INVOICE', name: 'Finance – Invoice Generation', role: 'FINANCE' },
  { key: 'PAYMENT_VERIFICATION', name: 'Finance – Payment Verification', role: 'FINANCE' },
  { key: 'INVENTORY_PROCUREMENT', name: 'Inventory & Internal Replenishment / Transfer', role: 'LOGISTICS' },
  { key: 'SHIPMENT', name: 'Logistics & Shipment', role: 'LOGISTICS' },
  { key: 'DELIVERY', name: 'Delivery & Proof of Delivery', role: 'LOGISTICS' },
  { key: 'ORDER_CLOSURE', name: 'Order Closure', role: 'LOGISTICS' },
  { key: 'COMMISSION_ELIGIBILITY', name: 'Commission Eligibility', role: 'FINANCE' },
];

export const getFunnelOverview = async (req: any, res: Response, next: NextFunction) => {
  try {
    const isSalesEmp = req.user?.role === 'SALES_EMPLOYEE';
    const orderWhere = isSalesEmp ? { createdById: req.user.id } : undefined;

    const [
      productsCount,
      customersCount,
      leadsCount,
      opportunitiesCount,
      quotationsCount,
      orders,
      approvalsPending,
      invoicesCount,
      inventoryCount,
      procurementCount,
      shipmentsCount,
      commissionsCount,
    ] = await Promise.all([
      prisma.product.count({ where: { status: 'ACTIVE' } }),
      prisma.customer.count(),
      prisma.lead.count(isSalesEmp ? { where: { assignedUserId: req.user.id } } : undefined),
      prisma.opportunity.count(isSalesEmp ? { where: { assignedUserId: req.user.id } } : undefined),
      prisma.quotation.count(isSalesEmp ? { where: { createdById: req.user.id } } : undefined),
      prisma.salesOrder.findMany({
        where: orderWhere,
        include: {
          customer: { select: { id: true, companyName: true, customerNumber: true } },
          createdBy: { select: { id: true, name: true, email: true } },
          lines: { include: { product: { select: { id: true, sku: true, name: true } } } },
          invoices: true,
          shipments: true,
          approvals: true,
          commissions: true,
        },
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
      prisma.salesApproval.count(),
      prisma.invoice.count(),
      prisma.inventory.count(),
      prisma.purchaseOrder.count(),
      prisma.shipment.count(),
      prisma.commissionAccrual.count(),
    ]);

    // Format orders so salesRep alias is also available
    const formattedOrders = orders.map((ord: any) => ({
      ...ord,
      salesRep: ord.createdBy,
    }));

    res.json({
      success: true,
      data: {
        role: req.user?.role,
        stages: WORKFLOW_STAGES,
        counts: {
          products: productsCount,
          customers: customersCount,
          leads: leadsCount,
          opportunities: opportunitiesCount,
          quotations: quotationsCount,
          orders: orders.length,
          approvalsPending,
          invoices: invoicesCount,
          inventory: inventoryCount,
          procurement: procurementCount,
          shipments: shipmentsCount,
          commissions: commissionsCount,
        },
        orders: formattedOrders,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const getOrderWorkflowTimeline = async (req: any, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    const order = await prisma.salesOrder.findUnique({
      where: { id },
      include: {
        customer: true,
        createdBy: { select: { id: true, name: true, email: true, role: true } },
        quotation: { include: { opportunity: { include: { sourceLead: true } } } },
        lines: { include: { product: true } },
        approvals: {
          include: { approver: { select: { id: true, name: true, role: true } } },
          orderBy: { createdAt: 'asc' },
        },
        invoices: {
          include: { payments: true },
          orderBy: { createdAt: 'desc' },
        },
        shipments: {
          orderBy: { createdAt: 'desc' },
        },
        commissions: true,
        statusHistory: { orderBy: { createdAt: 'asc' } },
      },
    });

    if (!order) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }

    const userRole = req.user?.role || 'SALES_EMPLOYEE';
    const statusOrder = [
      'DRAFT',
      'SUBMITTED',
      'SALES_APPROVED',
      'INVOICE_ISSUED',
      'PAYMENT_VERIFIED',
      'RELEASED',
      'FULFILLMENT',
      'DELIVERED',
      'CLOSED',
    ];
    const currentIdx = statusOrder.indexOf(order.status);
    const isException = ['ON_HOLD', 'REJECTED', 'RETURNED', 'CANCELLED', 'DISPUTED', 'MANUAL_REVIEW'].includes(
      order.status
    );

    const stageStatus = (minIdx: number, doneIdx: number) => {
      if (isException && currentIdx < minIdx) return 'BLOCKED';
      if (currentIdx >= doneIdx) return 'COMPLETED';
      if (currentIdx === minIdx) return 'IN_PROGRESS';
      return 'PENDING';
    };

    const latestApproval = order.approvals[order.approvals.length - 1];
    const latestInvoice = order.invoices[0];
    const latestPayment = latestInvoice?.payments?.[0];
    const latestShipment = order.shipments[0];
    const latestCommission = order.commissions[0];
    const findStatusTime = (st: string) =>
      order.statusHistory.find((h: any) => h.newStatus === st)?.createdAt || null;

    const stageTimestamp = (idx: number, status: string) => {
      if (status !== 'COMPLETED') return null;
      if (idx <= 3) return order.quotation?.opportunity?.createdAt || order.createdAt;
      if (idx === 4) return order.quotation?.createdAt || order.createdAt;
      if (idx === 5) return findStatusTime('SUBMITTED') || order.createdAt;
      if (idx === 6 || idx === 7) return latestApproval?.createdAt || findStatusTime('SALES_APPROVED');
      if (idx === 8) return latestInvoice?.createdAt || findStatusTime('INVOICE_ISSUED');
      if (idx === 9) return latestPayment?.paymentDate || findStatusTime('PAYMENT_VERIFIED');
      if (idx === 10) return findStatusTime('RELEASED') || latestShipment?.createdAt;
      if (idx === 11) return latestShipment?.dispatchDate || latestShipment?.createdAt || findStatusTime('FULFILLMENT');
      if (idx === 12) return latestShipment?.actualDeliveryDate || findStatusTime('DELIVERED');
      if (idx === 13) return findStatusTime('CLOSED') || order.updatedAt;
      if (idx === 14) return latestCommission?.createdAt || findStatusTime('CLOSED');
      return order.updatedAt;
    };

    const timeline = WORKFLOW_STAGES.map((stage, idx) => {
      // Map 15 stages onto order lifecycle
      let status: 'COMPLETED' | 'IN_PROGRESS' | 'PENDING' | 'BLOCKED' | 'EXCEPTION' = 'PENDING';
      if (idx <= 5) {
        status = order.status === 'DRAFT' && idx === 5 ? 'IN_PROGRESS' : 'COMPLETED';
      } else if (idx === 6 || idx === 7) {
        status = stageStatus(1, 2);
      } else if (idx === 8) {
        status = stageStatus(2, 3);
      } else if (idx === 9) {
        status = stageStatus(3, 4);
      } else if (idx === 10) {
        status = stageStatus(4, 6);
      } else if (idx === 11) {
        status = stageStatus(5, 7);
      } else if (idx === 12) {
        status = stageStatus(6, 7);
      } else if (idx === 13) {
        status = stageStatus(7, 8);
      } else if (idx === 14) {
        status = order.status === 'CLOSED' ? 'COMPLETED' : 'PENDING';
      }

      if (isException && status === 'IN_PROGRESS') {
        status = 'EXCEPTION';
      }

      const canAct = userRole === 'SUPER_ADMIN' || userRole === stage.role;
      let pendingAction = 'No action required';
      if (status === 'IN_PROGRESS' || (idx === 5 && order.status === 'DRAFT')) {
        pendingAction = `Awaiting ${stage.role.replace('_', ' ')} action`;
      } else if (status === 'EXCEPTION' || status === 'BLOCKED') {
        pendingAction = latestApproval?.reason || `Order in ${order.status} exception state`;
      }

      return {
        ...stage,
        status,
        assignedRole: stage.role,
        assignedUser: stage.role === 'SALES_EMPLOYEE' ? order.createdBy?.name : stage.role,
        completedAt: stageTimestamp(idx, status),
        pendingAction,
        canAct,
      };
    });

    const formattedOrder = {
      ...order,
      salesRep: order.createdBy,
      items: order.lines,
    };

    res.json({
      success: true,
      data: {
        order: formattedOrder,
        timeline,
        isException,
        approvalHistory: order.approvals,
        paymentInfo: order.invoices,
        shipmentInfo: order.shipments,
        activityTimeline: order.statusHistory,
        commissionInfo: order.commissions,
      },
    });
  } catch (error) {
    next(error);
  }
};
