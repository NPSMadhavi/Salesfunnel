import { Request, Response } from 'express';
import prisma from '../../prisma/client';

export const getRoleDashboard = async (req: Request, res: Response): Promise<any> => {
  if (!req.user) return res.status(401).json({ success: false, message: 'Unauthorized' });

  const role = req.user.role;
  const userId = req.user.id;

  if (role === 'SALES_EMPLOYEE') {
    // Sales Employee KPIs (strictly isolated to employee's own records!)
    const [
      leadsCount,
      newLeads,
      qualifiedLeads,
      activeOpportunities,
      quotationsCount,
      ordersCount,
      pendingOrders,
      closedOrders,
      myOrders,
      myOpps,
      myCommissions,
      assignedProducts,
    ] = await Promise.all([
      prisma.lead.count({ where: { assignedUserId: userId } }),
      prisma.lead.count({ where: { assignedUserId: userId, status: 'NEW' } }),
      prisma.lead.count({ where: { assignedUserId: userId, status: 'QUALIFIED' } }),
      prisma.opportunity.count({ where: { assignedUserId: userId, stage: { notIn: ['WON', 'LOST'] } } }),
      prisma.quotation.count({ where: { createdById: userId } }),
      prisma.salesOrder.count({ where: { createdById: userId } }),
      prisma.salesOrder.count({ where: { createdById: userId, status: { in: ['DRAFT', 'SUBMITTED', 'SALES_APPROVED'] } } }),
      prisma.salesOrder.count({ where: { createdById: userId, status: 'CLOSED' } }),
      prisma.salesOrder.findMany({ where: { createdById: userId }, select: { totalAmount: true, status: true } }),
      prisma.opportunity.findMany({ where: { assignedUserId: userId }, select: { estimatedValue: true, stage: true } }),
      prisma.commissionAccrual.findMany({ where: { employeeId: userId }, select: { calculatedAmount: true, status: true } }),
      prisma.productAssignment.count({ where: { userId, status: 'ACTIVE' } }),
    ]);

    const expectedRevenue = myOpps
      .filter((o: any) => o.stage !== 'LOST')
      .reduce((acc: number, curr: any) => acc + Number(curr.estimatedValue), 0);

    const wonRevenue = myOrders
      .filter((o: any) => o.status !== 'CANCELLED' && o.status !== 'REJECTED')
      .reduce((acc: number, curr: any) => acc + Number(curr.totalAmount), 0);

    const eligibleCommission = myCommissions
      .filter((c: any) => c.status === 'ELIGIBLE' || c.status === 'APPROVED' || c.status === 'EXPORTED')
      .reduce((acc: number, curr: any) => acc + Number(curr.calculatedAmount), 0);

    return res.json({
      success: true,
      role,
      data: {
        leadsCount,
        newLeads,
        qualifiedLeads,
        activeOpportunities,
        quotationsCount,
        ordersCount,
        pendingOrders,
        closedOrders,
        expectedRevenue,
        wonRevenue,
        eligibleCommission,
        assignedProductsCount: assignedProducts,
      },
    });
  }

  // Admin / Departmental role-specific KPI dashboards
  const [
    totalEmployees,
    totalProducts,
    totalCustomers,
    totalLeads,
    totalOpportunities,
    totalOrders,
    totalInvoices,
    ordersList,
    invoicesList,
    paymentsList,
    commissionsList,
    pendingApprovals,
    approvedOrders,
    rejectedOrders,
    awaitingFulfillment,
    shipmentsProcessing,
    shipmentsDispatched,
    shipmentsDelivered,
    warehousesTotal,
    warehousesActive,
    auditEventsCount,
  ] = await Promise.all([
    prisma.user.count({ where: { role: 'SALES_EMPLOYEE', status: 'ACTIVE' } }),
    prisma.product.count({ where: { status: 'ACTIVE' } }),
    prisma.customer.count(),
    prisma.lead.count(),
    prisma.opportunity.count(),
    prisma.salesOrder.count(),
    prisma.invoice.count(),
    prisma.salesOrder.findMany({ select: { totalAmount: true, status: true } }),
    prisma.invoice.findMany({ select: { totalAmount: true, paidAmount: true, outstandingAmount: true, paymentStatus: true } }),
    prisma.payment.findMany({ select: { amount: true } }),
    prisma.commissionAccrual.findMany({ select: { calculatedAmount: true, status: true } }),
    prisma.salesOrder.count({ where: { status: 'SUBMITTED' } }),
    prisma.salesOrder.count({ where: { status: { in: ['SALES_APPROVED', 'INVOICE_ISSUED', 'PAYMENT_VERIFIED', 'RELEASED', 'FULFILLMENT', 'DELIVERED', 'CLOSED'] } } }),
    prisma.salesOrder.count({ where: { status: 'REJECTED' } }),
    prisma.salesOrder.count({ where: { status: { in: ['RELEASED', 'FULFILLMENT'] } } }),
    prisma.shipment.count({ where: { status: 'PROCESSING' } }),
    prisma.shipment.count({ where: { status: 'DISPATCHED' } }),
    prisma.shipment.count({ where: { status: 'DELIVERED' } }),
    prisma.warehouse.count(),
    prisma.warehouse.count({ where: { isActive: true } }),
    prisma.auditLog.count(),
  ]);

  const totalOrderValue = ordersList.reduce((acc: number, curr: any) => acc + Number(curr.totalAmount), 0);
  const revenueCollected = paymentsList.reduce((acc: number, curr: any) => acc + Number(curr.amount), 0);
  const outstandingPayments = invoicesList.reduce((acc: number, curr: any) => acc + Number(curr.outstandingAmount), 0);
  const totalCommissionAccrued = commissionsList.reduce((acc: number, curr: any) => acc + Number(curr.calculatedAmount), 0);

  return res.json({
    success: true,
    role,
    data: {
      currency: 'SGD',
      totalEmployees,
      totalProducts,
      totalCustomers,
      totalLeads,
      totalOpportunities,
      totalOrders,
      totalInvoices,
      totalOrderValue,
      revenueCollected,
      outstandingPayments,
      totalCommissionAccrued,
      auditEventsCount,
      salesOpsSummary: { pendingApprovals, approvedOrders, rejectedOrders },
      logisticsSummary: {
        awaitingFulfillment,
        shipmentsProcessing,
        shipmentsDispatched,
        shipmentsDelivered,
        pendingPod: shipmentsDispatched + shipmentsProcessing,
      },
      warehouseSummary: { total: warehousesTotal, active: warehousesActive, inactive: warehousesTotal - warehousesActive },
    },
  });
};
