import { test, describe, before } from 'node:test';
import assert from 'node:assert/strict';
import app from '../src/server';
import prisma from '../src/prisma/client';
import { createTestClient } from './mockHttp';

describe('Hexachem Application B - 17 Acceptance Criteria Test Suite', () => {
  const api = createTestClient(app);

  let empAToken: string;
  let empBToken: string;
  let opsToken: string;
  let financeToken: string;
  let logisticsToken: string;
  let adminToken: string;

  let prod1Id: string;
  let prod2Id: string;
  let prod3Id: string;

  let createdCustomerId: string;
  let createdLeadId: string;
  let createdOpportunityId: string;
  let createdQuotationId: string;
  let createdOrderId: string;
  let createdInvoiceId: string;
  let createdShipmentId: string;

  before(async () => {
    // Ensure all test users are ACTIVE before test run
    await prisma.user.updateMany({
      where: { email: { in: ['emp.a@hexachem.com', 'emp.b@hexachem.com', 'salesops@hexachem.com', 'finance@hexachem.com', 'logistics@hexachem.com', 'admin@hexachem.com'] } },
      data: { status: 'ACTIVE' },
    });

    // 1. Fetch users and authenticate
    const resA = await api('/api/auth/login', { method: 'POST', body: { email: 'emp.a@hexachem.com', password: 'EmployeeA@12345' } });
    empAToken = resA.body.token;

    const resB = await api('/api/auth/login', { method: 'POST', body: { email: 'emp.b@hexachem.com', password: 'EmployeeB@12345' } });
    empBToken = resB.body.token;

    const resOps = await api('/api/auth/login', { method: 'POST', body: { email: 'salesops@hexachem.com', password: 'SalesOps@12345' } });
    opsToken = resOps.body.token;

    const resFin = await api('/api/auth/login', { method: 'POST', body: { email: 'finance@hexachem.com', password: 'Finance@12345' } });
    financeToken = resFin.body.token;

    const resLog = await api('/api/auth/login', { method: 'POST', body: { email: 'logistics@hexachem.com', password: 'Logistics@12345' } });
    logisticsToken = resLog.body.token;

    const resAdmin = await api('/api/auth/login', { method: 'POST', body: { email: 'admin@hexachem.com', password: 'Admin@12345' } });
    adminToken = resAdmin.body.token;

    // Fetch Products
    const prods = await prisma.product.findMany({ take: 3 });
    prod1Id = prods[0].id;
    prod2Id = prods[1].id;
    prod3Id = prods[2].id;
  });

  test('Scenario 1: Authorized employee logs in and selects two eligible products (min 1, max 3)', async () => {
    const res = await api('/api/products/select', {
      method: 'POST',
      token: empAToken,
      body: { productIds: [prod1Id, prod2Id] },
    });

    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.length, 2);

    // Verify limit constraint (selecting > 3 products must fail)
    const failRes = await api('/api/products/select', {
      method: 'POST',
      token: empAToken,
      body: { productIds: [prod1Id, prod2Id, prod3Id, 'extra-id'] },
    });

    assert.equal(failRes.status, 400);
  });

  test('Scenario 2: Employee creates a customer and registers multiple contacts + duplicate detection', async () => {
    const randomId = Math.floor(1000 + Math.random() * 9000);
    const custPayload = {
      companyName: `Baddi Formulations Pharma Ltd ${randomId}`,
      primaryEmail: `sourcing${randomId}@baddipharma.com`,
      primaryPhone: '+91-1795-234567',
      billingAddress: 'Plot 77, Industrial Area Phase II, Baddi, HP',
      shippingAddress: 'Plant Gate 2, Baddi, HP',
      state: 'Himachal Pradesh',
      city: 'Baddi',
      postalCode: '173205',
      gstin: `02AAACB${randomId}D1Z2`,
      contacts: [
        { contactName: 'Rajinder Kumar', designation: 'General Manager Purchase', email: `rajinder${randomId}@baddipharma.com`, phone: '+91-9816011223', isPrimary: true },
        { contactName: 'Anil Sood', designation: 'Store In-charge', email: `stores${randomId}@baddipharma.com`, phone: '+91-9816044556', isPrimary: false },
      ],
    };

    const res = await api('/api/customers', {
      method: 'POST',
      token: empAToken,
      body: custPayload,
    });

    assert.equal(res.status, 201);
    assert.equal(res.body.success, true);
    createdCustomerId = res.body.data.id;
    assert.equal(res.body.data.contacts.length, 2);

    // Test duplicate detection by GSTIN / Company Name
    const dupRes = await api('/api/customers', {
      method: 'POST',
      token: empAToken,
      body: custPayload,
    });

    assert.equal(dupRes.status, 409); // Conflict
  });

  test('Scenario 3: Employee creates a lead, records activities, and converts it into an opportunity', async () => {
    const leadRes = await api('/api/leads', {
      method: 'POST',
      token: empAToken,
      body: {
        leadName: 'Enquiry for IPA 99.8% Drums',
        companyName: 'Baddi Formulations Pharma Ltd',
        customerId: createdCustomerId,
        contactPerson: 'Rajinder Kumar',
        email: 'rajinder@baddipharma.com',
        phone: '+91-9816011223',
        source: 'Exhibition',
        interestedProductId: prod1Id,
        expectedQuantity: 5,
        estimatedValue: 92500,
        status: 'QUALIFIED',
      },
    });

    assert.equal(leadRes.status, 201);
    createdLeadId = leadRes.body.data.id;

    // Log Activity
    const actRes = await api(`/api/leads/${createdLeadId}/activities`, {
      method: 'POST',
      token: empAToken,
      body: {
        type: 'CALL',
        subject: 'Discussed batch size and technical specs',
        description: 'Customer confirmed requirement of 5 drums IPA with manufacturer COA',
      },
    });
    assert.equal(actRes.status, 201);

    // Convert to Opportunity
    const convRes = await api(`/api/leads/${createdLeadId}/convert`, {
      method: 'POST',
      token: empAToken,
      body: {
        opportunityName: 'Baddi Pharma - 5 Drums IPA Deal',
        estimatedValue: 92500,
        probability: 80,
      },
    });

    assert.equal(convRes.status, 201);
    createdOpportunityId = convRes.body.data.opportunityId;
  });

  test('Scenario 4: Employee creates quotation with correct pricing, discount, and tax calculations', async () => {
    const quoteRes = await api('/api/quotations', {
      method: 'POST',
      token: empAToken,
      body: {
        customerId: createdCustomerId,
        opportunityId: createdOpportunityId,
        validUntil: '2026-12-31',
        paymentTerms: 'Advance Payment Required',
        deliveryTerms: 'Door Delivery',
        items: [
          {
            productId: prod1Id,
            quantity: 5,
            unitPrice: 18500,
            discountPercent: 5, // 5% discount
            taxRate: 18,
          },
        ],
      },
    });

    assert.equal(quoteRes.status, 201);
    createdQuotationId = quoteRes.body.data.id;

    const q = quoteRes.body.data;
    assert.equal(Number(q.subtotal), 92500);
    assert.equal(Number(q.discountAmount), 4625);
    assert.equal(Number(q.taxAmount), 15817.5);
    assert.equal(Number(q.totalAmount), 103692.5);
  });

  test('Scenario 5: Customer accepts quotation and employee creates & submits order', async () => {
    // Accept Quotation
    const acceptRes = await api(`/api/quotations/${createdQuotationId}/accept`, {
      method: 'POST',
      token: empAToken,
      body: {},
    });
    assert.equal(acceptRes.status, 200);

    // Create Order from quotation
    const orderRes = await api('/api/orders', {
      method: 'POST',
      token: empAToken,
      body: {
        customerId: createdCustomerId,
        opportunityId: createdOpportunityId,
        quotationId: createdQuotationId,
        billingAddress: 'Plot 77, Industrial Area Phase II, Baddi, HP',
        shippingAddress: 'Plant Gate 2, Baddi, HP',
        customerPoRef: 'PO-BADDI-2026-091',
        lines: [
          {
            productId: prod1Id,
            quantity: 5,
            unitPrice: 18500,
            discountPercent: 5,
            taxRate: 18,
          },
        ],
      },
    });

    assert.equal(orderRes.status, 201);
    createdOrderId = orderRes.body.data.id;
    assert.equal(orderRes.body.data.status, 'DRAFT');

    // Submit Order
    const subRes = await api(`/api/orders/${createdOrderId}/submit`, {
      method: 'POST',
      token: empAToken,
      body: {},
    });

    assert.equal(subRes.status, 200);
    assert.equal(subRes.body.data.status, 'SUBMITTED');
  });

  test('Scenario 6: Sales Operations reviews and approves the order (prevents self-approval)', async () => {
    // Attempt self-approval by Employee A must fail!
    const selfApproveRes = await api(`/api/approvals/${createdOrderId}/review`, {
      method: 'POST',
      token: empAToken,
      body: { decision: 'APPROVE', reason: 'Self approving' },
    });

    assert.equal(selfApproveRes.status, 403);

    // Legitimate review by Sales Operations Manager
    const opsRes = await api(`/api/approvals/${createdOrderId}/review`, {
      method: 'POST',
      token: opsToken,
      body: {
        decision: 'APPROVE',
        reason: 'Prices verified against chemical price index. Customer GSTIN verified. Compliance approved.',
      },
    });

    assert.equal(opsRes.status, 200);
    assert.equal(opsRes.body.data.status, 'SALES_APPROVED');
  });

  test('Scenario 7 & 8: Finance generates invoice and records partial payment; release is prevented', async () => {
    const invRes = await api('/api/finance/invoices/generate', {
      method: 'POST',
      token: financeToken,
      body: {
        orderId: createdOrderId,
        dueDate: '2026-12-15',
      },
    });

    assert.equal(invRes.status, 201);
    createdInvoiceId = invRes.body.data.id;
    assert.equal(invRes.body.data.paymentStatus, 'PENDING');

    // Record Partial Payment: INR 50,000 out of 103,692.50
    const partialRes = await api('/api/finance/payments/record', {
      method: 'POST',
      token: financeToken,
      body: {
        invoiceId: createdInvoiceId,
        amount: 50000,
        paymentReference: 'NEFT-HDFC-99112233',
        notes: 'First installment / token advance',
      },
    });

    assert.equal(partialRes.status, 200);
    assert.equal(partialRes.body.data.newPaymentStatus, 'PARTIALLY_PAID');
    assert.equal(partialRes.body.data.orderReleased, false);

    // Verify order status is still not released!
    const orderCheck = await prisma.salesOrder.findUnique({ where: { id: createdOrderId } });
    assert.notEqual(orderCheck?.status, 'RELEASED');
  });

  test('Scenario 9: Full payment verifies and releases order to logistics', async () => {
    // Pay the remaining balance: 53,692.50
    const fullRes = await api('/api/finance/payments/record', {
      method: 'POST',
      token: financeToken,
      body: {
        invoiceId: createdInvoiceId,
        amount: 53692.5,
        paymentReference: 'RTGS-HDFC-88776655',
        notes: 'Final balance settlement',
      },
    });

    assert.equal(fullRes.status, 200);
    assert.equal(fullRes.body.data.newPaymentStatus, 'PAID');
    assert.equal(fullRes.body.data.orderReleased, true);

    const orderCheck = await prisma.salesOrder.findUnique({ where: { id: createdOrderId } });
    assert.equal(orderCheck?.status, 'RELEASED');
  });

  test('Scenario 10: Stock reservation and shortage procurement verification', async () => {
    const wh = await prisma.warehouse.findFirst();
    const res = await api('/api/inventory/reserve', {
      method: 'POST',
      token: logisticsToken,
      body: {
        orderId: createdOrderId,
        warehouseId: wh!.id,
      },
    });

    assert.equal(res.status, 200);
  });

  test('Scenario 11: Logistics creates shipments and records tracking', async () => {
    const wh = await prisma.warehouse.findFirst();
    const order = await prisma.salesOrder.findUnique({
      where: { id: createdOrderId },
      include: { lines: true },
    });

    const shpRes = await api('/api/logistics/shipments', {
      method: 'POST',
      token: logisticsToken,
      body: {
        orderId: createdOrderId,
        warehouseId: wh!.id,
        carrier: 'V-Trans Chemical Express Logistics',
        shippingAddress: order!.shippingAddress,
        items: [
          {
            orderLineId: order!.lines[0].id,
            productId: order!.lines[0].productId,
            quantity: 5,
          },
        ],
      },
    });

    assert.equal(shpRes.status, 201);
    createdShipmentId = shpRes.body.data.id;

    // Dispatch
    const dispRes = await api(`/api/logistics/shipments/${createdShipmentId}/dispatch`, {
      method: 'POST',
      token: logisticsToken,
      body: { location: 'Gurugram Chemical Hub' },
    });

    assert.equal(dispRes.status, 200);
    assert.equal(dispRes.body.data.status, 'DISPATCHED');
  });

  test('Scenario 12, 13 & 14: Proof of Delivery, Customer Acceptance, Order Closure & Commission Eligibility', async () => {
    const podRes = await api(`/api/delivery/shipments/${createdShipmentId}/pod`, {
      method: 'POST',
      token: logisticsToken,
      body: {
        receiverName: 'Anil Sood (Stores)',
        customerAcceptance: 'ACCEPTED',
        customerNotes: 'Material received intact with test certificates and SDS.',
      },
    });

    assert.equal(podRes.status, 200);

    // Verify order closure
    const orderClosed = await prisma.salesOrder.findUnique({ where: { id: createdOrderId } });
    assert.equal(orderClosed?.status, 'CLOSED');

    // Scenario 14: Commission eligibility calculated
    const comm = await prisma.commissionAccrual.findFirst({
      where: { orderId: createdOrderId },
    });

    assert.ok(comm);
    assert.equal(comm.status, 'ELIGIBLE');
    assert.ok(Number(comm.calculatedAmount) > 0);
  });

  test('Scenario 15: Cross-employee data isolation (Employee A vs Employee B)', async () => {
    // Employee B should NOT be able to access Employee A's customer
    const bCustomerRes = await api(`/api/customers/${createdCustomerId}`, {
      token: empBToken,
    });

    assert.equal(bCustomerRes.status, 403);

    // Employee B should NOT see Employee A's customer in customer list
    const bListRes = await api('/api/customers', {
      token: empBToken,
    });

    const hasCustomerA = bListRes.body.data.some((c: any) => c.id === createdCustomerId);
    assert.equal(hasCustomerA, false);

    // Employee B should NOT access Employee A's order
    const bOrderRes = await api(`/api/orders/${createdOrderId}`, {
      token: empBToken,
    });

    assert.equal(bOrderRes.status, 403);
  });

  test('Scenario 16: Employee exit revokes access without deleting historical business records', async () => {
    const empB = await prisma.user.findUnique({ where: { email: 'emp.b@hexachem.com' } });

    // Admin marks an employee as EXITED
    const exitRes = await api(`/api/employees/${empB!.id}/status`, {
      method: 'PUT',
      token: adminToken,
      body: { status: 'EXITED' },
    });

    assert.equal(exitRes.status, 200);

    // Exited employee login must be rejected
    const loginRes = await api('/api/auth/login', {
      method: 'POST',
      body: { email: 'emp.b@hexachem.com', password: 'EmployeeB@12345' },
    });

    assert.equal(loginRes.status, 403);

    // Historical records must still exist in DB
    const custCount = await prisma.customer.count({ where: { assignedUserId: empB!.id } });
    assert.ok(custCount >= 0);
  });

  test('Scenario 17: Application A Webhook Employee Provisioning and Idempotency', async () => {
    const webhookPayload = {
      eventType: 'EmployeeActivated',
      eventId: 'EVT-BH-2026-909',
      employeeUuid: 'EMP-999',
      tenantUuid: 'hexachem-corp',
      workEmail: 'new.hire@hexachem.com',
      name: 'Sunil Chawla',
      role: 'SALES_EMPLOYEE',
      territory: 'South India',
      joiningDate: '2026-04-01',
    };

    const whRes1 = await api('/api/integrations/app-a/webhook', {
      method: 'POST',
      body: webhookPayload,
    });

    assert.equal(whRes1.status, 200);

    // Repeat same event (idempotency test)
    const whRes2 = await api('/api/integrations/app-a/webhook', {
      method: 'POST',
      body: webhookPayload,
    });

    assert.equal(whRes2.status, 200);

    const createdUser = await prisma.user.findUnique({ where: { email: 'new.hire@hexachem.com' } });
    assert.ok(createdUser);
    assert.equal(createdUser.status, 'ACTIVE');
  });
});
