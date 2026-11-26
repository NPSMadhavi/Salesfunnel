import bcrypt from 'bcryptjs';
import prisma from './client';

async function seed() {
  console.log('🌱 Seeding Hexachem database...');

  // Hash passwords
  const adminPassword = await bcrypt.hash('Admin@12345', 10);
  const empAPassword = await bcrypt.hash('EmployeeA@12345', 10);
  const empBPassword = await bcrypt.hash('EmployeeB@12345', 10);
  const opsPassword = await bcrypt.hash('SalesOps@12345', 10);
  const finPassword = await bcrypt.hash('Finance@12345', 10);
  const logPassword = await bcrypt.hash('Logistics@12345', 10);
  const custPassword = await bcrypt.hash('Customer@12345', 10);

  // Clear existing if any
  try {
    await prisma.notification.deleteMany();
    await prisma.auditLog.deleteMany();
    await prisma.workflowTransition.deleteMany();
    await prisma.commissionAccrual.deleteMany();
    await prisma.commissionRule.deleteMany();
    await prisma.returnRequest.deleteMany();
    await prisma.deliveryProof.deleteMany();
    await prisma.shipmentTracking.deleteMany();
    await prisma.shipmentItem.deleteMany();
    await prisma.shipment.deleteMany();
    await prisma.fulfillmentTask.deleteMany();
    await prisma.goodsReceipt.deleteMany();
    await prisma.purchaseOrderLine.deleteMany();
    await prisma.purchaseOrder.deleteMany();
    await prisma.purchaseRequest.deleteMany();
    await prisma.supplier.deleteMany();
    await prisma.stockReservation.deleteMany();
    await prisma.inventoryMovement.deleteMany();
    await prisma.inventory.deleteMany();
    await prisma.warehouse.deleteMany();
    await prisma.creditNote.deleteMany();
    await prisma.payment.deleteMany();
    await prisma.invoiceLine.deleteMany();
    await prisma.invoice.deleteMany();
    await prisma.salesApproval.deleteMany();
    await prisma.orderStatusHistory.deleteMany();
    await prisma.orderDocument.deleteMany();
    await prisma.salesOrderLine.deleteMany();
    await prisma.salesOrder.deleteMany();
    await prisma.quotationRevision.deleteMany();
    await prisma.quotationItem.deleteMany();
    await prisma.quotation.deleteMany();
    await prisma.opportunityStageHistory.deleteMany();
    await prisma.opportunity.deleteMany();
    await prisma.leadActivity.deleteMany();
    await prisma.lead.deleteMany();
    await prisma.customerActivity.deleteMany();
    await prisma.customerContact.deleteMany();
    await prisma.customer.deleteMany();
    await prisma.productAssignment.deleteMany();
    await prisma.product.deleteMany();
    await prisma.productCategory.deleteMany();
    await prisma.employeeProvisioningLog.deleteMany();
    await prisma.user.deleteMany();
  } catch (err) {
    console.log('First-time seeding (no tables to clear).');
  }

  // 1. Create Users
  const admin = await prisma.user.create({
    data: {
      employeeId: 'EMP-001',
      email: 'admin@hexachem.com',
      passwordHash: adminPassword,
      name: 'Super Administrator',
      role: 'SUPER_ADMIN',
      status: 'ACTIVE',
      territory: 'Global',
      joiningDate: new Date('2024-01-01'),
    },
  });

  const empA = await prisma.user.create({
    data: {
      employeeId: 'EMP-101',
      email: 'emp.a@hexachem.com',
      passwordHash: empAPassword,
      name: 'Rajesh Sharma',
      role: 'SALES_EMPLOYEE',
      status: 'ACTIVE',
      territory: 'North India',
      joiningDate: new Date('2024-02-15'),
    },
  });

  const empB = await prisma.user.create({
    data: {
      employeeId: 'EMP-102',
      email: 'emp.b@hexachem.com',
      passwordHash: empBPassword,
      name: 'Ananya Patel',
      role: 'SALES_EMPLOYEE',
      status: 'ACTIVE',
      territory: 'West India',
      joiningDate: new Date('2024-03-01'),
    },
  });

  const salesOps = await prisma.user.create({
    data: {
      employeeId: 'EMP-201',
      email: 'salesops@hexachem.com',
      passwordHash: opsPassword,
      name: 'Vikram Malhotra',
      role: 'SALES_OPERATIONS',
      status: 'ACTIVE',
      territory: 'National',
      joiningDate: new Date('2024-01-10'),
    },
  });

  const finance = await prisma.user.create({
    data: {
      employeeId: 'EMP-301',
      email: 'finance@hexachem.com',
      passwordHash: finPassword,
      name: 'Pooja Mehta',
      role: 'FINANCE',
      status: 'ACTIVE',
      joiningDate: new Date('2024-01-15'),
    },
  });

  const logistics = await prisma.user.create({
    data: {
      employeeId: 'EMP-401',
      email: 'logistics@hexachem.com',
      passwordHash: logPassword,
      name: 'Amit Verma',
      role: 'LOGISTICS',
      status: 'ACTIVE',
      joiningDate: new Date('2024-01-20'),
    },
  });

  const customerUser = await prisma.user.create({
    data: {
      email: 'client@acmechemicals.com',
      passwordHash: custPassword,
      name: 'Acme Chemical Operations',
      role: 'CUSTOMER',
      status: 'ACTIVE',
    },
  });

  console.log('✅ Created users for all roles.');

  // 2. Product Categories
  const catSolvents = await prisma.productCategory.create({
    data: {
      code: 'SOLV',
      name: 'Industrial Solvents',
      description: 'High purity chemical solvents for industrial, pharmaceutical, and coatings use.',
    },
  });

  const catPolymers = await prisma.productCategory.create({
    data: {
      code: 'POLY',
      name: 'Polymers & Resins',
      description: 'Specialty synthetic polymers, plasticizers, and thermosetting resins.',
    },
  });

  const catSpecialty = await prisma.productCategory.create({
    data: {
      code: 'SPEC',
      name: 'Specialty Additives',
      description: 'Catalysts, anti-oxidants, UV stabilizers, and chemical intermediates.',
    },
  });

  // 3. Products
  const prod1 = await prisma.product.create({
    data: {
      sku: 'HEX-IPA-99',
      name: 'HexaSolv Isopropyl Alcohol 99.8%',
      categoryId: catSolvents.id,
      description: 'Ultra-pure USP/EP grade isopropanol for pharmaceutical and chemical formulation.',
      uom: 'DRUM (200L)',
      technicalSpecs: 'Purity: >= 99.85%, Water: <= 0.1%, Density: 0.785 g/cm3, Acidity: <= 0.002%',
      basePrice: 18500.0,
      currency: 'SGD',
      taxRate: 9.0,
      minOrderQty: 2.0,
      region: 'North India',
      availability: true,
      stockIndicator: 'IN_STOCK',
      leadTimeDays: 2,
      sdsUrl: '/documents/sds/HEX-IPA-99-SDS.pdf',
      hazardousFlag: true,
      storageConditions: 'Store in cool, well-ventilated area away from direct sunlight and sparks.',
      transportConditions: 'UN 1219, Class 3 Flammable Liquid, PG II.',
      status: 'ACTIVE',
    },
  });

  const prod2 = await prisma.product.create({
    data: {
      sku: 'HEX-EPX-828',
      name: 'HexaResin Epoxy Oligomer 828',
      categoryId: catPolymers.id,
      description: 'Liquid bisphenol-A based epoxy resin for heavy-duty protective coatings and composites.',
      uom: 'BARREL (220KG)',
      technicalSpecs: 'Epoxide Eq. Weight: 185-192 g/eq, Viscosity (25C): 11000-14000 mPa.s, Color: <= 1 Gardner',
      basePrice: 42000.0,
      currency: 'SGD',
      taxRate: 9.0,
      minOrderQty: 1.0,
      region: 'West India',
      availability: true,
      stockIndicator: 'IN_STOCK',
      leadTimeDays: 3,
      sdsUrl: '/documents/sds/HEX-EPX-828-SDS.pdf',
      hazardousFlag: false,
      storageConditions: 'Keep sealed tightly in dry storage at 15-25 deg C.',
      transportConditions: 'Non-regulated for domestic transport under normal conditions.',
      status: 'ACTIVE',
    },
  });

  const prod3 = await prisma.product.create({
    data: {
      sku: 'HEX-TIO2-R902',
      name: 'HexaPigment Titanium Dioxide R-902',
      categoryId: catSpecialty.id,
      description: 'Multi-purpose rutile TiO2 pigment for superior opacity, brightness, and durability.',
      uom: 'BAG (25KG)',
      technicalSpecs: 'TiO2 content: >= 93%, Specific gravity: 4.0, Oil absorption: 16 g/100g, Rutile content: >= 99%',
      basePrice: 6500.0,
      currency: 'SGD',
      taxRate: 9.0,
      minOrderQty: 10.0,
      region: 'National',
      availability: true,
      stockIndicator: 'LOW_STOCK',
      leadTimeDays: 7,
      sdsUrl: '/documents/sds/HEX-TIO2-R902-SDS.pdf',
      hazardousFlag: false,
      storageConditions: 'Dry indoor storage on pallets, avoid humidity.',
      transportConditions: 'General dry cargo.',
      status: 'ACTIVE',
    },
  });

  const prod4 = await prisma.product.create({
    data: {
      sku: 'HEX-MEK-100',
      name: 'HexaSolv Methyl Ethyl Ketone Pure',
      categoryId: catSolvents.id,
      description: 'Fast evaporating industrial solvent for synthetic resins, adhesives, and inks.',
      uom: 'DRUM (165KG)',
      technicalSpecs: 'Purity: >= 99.5%, Boiling Range: 79-80.5 deg C, Water: <= 0.05%',
      basePrice: 22000.0,
      currency: 'SGD',
      taxRate: 9.0,
      minOrderQty: 2.0,
      region: 'National',
      availability: true,
      stockIndicator: 'IN_STOCK',
      leadTimeDays: 2,
      sdsUrl: '/documents/sds/HEX-MEK-100-SDS.pdf',
      hazardousFlag: true,
      storageConditions: 'Flame-proof warehouse storage, earthing required during transfer.',
      transportConditions: 'UN 1193, Class 3, PG II.',
      status: 'ACTIVE',
    },
  });

  console.log('✅ Created product catalog.');

  // 4. Product Assignments (Employee A selects prod1 & prod2; Employee B selects prod3)
  await prisma.productAssignment.create({
    data: {
      userId: empA.id,
      productId: prod1.id,
      territory: 'North India',
      status: 'ACTIVE',
      approvedBy: admin.id,
    },
  });

  await prisma.productAssignment.create({
    data: {
      userId: empA.id,
      productId: prod2.id,
      territory: 'North India',
      status: 'ACTIVE',
      approvedBy: admin.id,
    },
  });

  await prisma.productAssignment.create({
    data: {
      userId: empB.id,
      productId: prod3.id,
      territory: 'West India',
      status: 'ACTIVE',
      approvedBy: admin.id,
    },
  });

  console.log('✅ Created product assignments.');

  // 5. Warehouses & Initial Stock
  const whNorth = await prisma.warehouse.create({
    data: {
      code: 'WH-DEL-01',
      name: 'Northern Regional Distribution Center',
      location: 'Gurugram Industrial Area, Haryana',
      address: 'Plot 42, Sector 18, Gurugram, Haryana - 122015',
      contactPerson: 'Suresh Rana',
      contactPhone: '+91-9811223344',
      isActive: true,
    },
  });

  const whWest = await prisma.warehouse.create({
    data: {
      code: 'WH-MUM-01',
      name: 'Western Gateway Chemical Logistics Hub',
      location: 'Bhiwandi Logistics Park, Maharashtra',
      address: 'Godown 12, Kalher, Bhiwandi, Thane, Maharashtra - 421302',
      contactPerson: 'Kailash Joshi',
      contactPhone: '+91-9822334455',
      isActive: true,
    },
  });

  // Inventory records
  await prisma.inventory.create({
    data: {
      warehouseId: whNorth.id,
      productId: prod1.id,
      availableQuantity: 150.0,
      reservedQuantity: 0.0,
      allocatedQuantity: 0.0,
      incomingQuantity: 50.0,
      reorderLevel: 20.0,
    },
  });

  await prisma.inventory.create({
    data: {
      warehouseId: whNorth.id,
      productId: prod2.id,
      availableQuantity: 80.0,
      reservedQuantity: 0.0,
      allocatedQuantity: 0.0,
      incomingQuantity: 0.0,
      reorderLevel: 15.0,
    },
  });

  await prisma.inventory.create({
    data: {
      warehouseId: whWest.id,
      productId: prod3.id,
      availableQuantity: 15.0, // Low stock to demonstrate procurement trigger!
      reservedQuantity: 0.0,
      allocatedQuantity: 0.0,
      incomingQuantity: 0.0,
      reorderLevel: 50.0,
    },
  });

  console.log('✅ Created warehouses and inventory.');

  // 6. Suppliers
  const supplier1 = await prisma.supplier.create({
    data: {
      supplierCode: 'SUP-001',
      supplierName: 'Bharat Petrochem Feedstocks Ltd',
      contactPerson: 'Dinesh Singhal',
      email: 'procurement@bharatpetrochem.in',
      phone: '+91-22-67891234',
      address: 'Petrochemical Complex, Dahej, Gujarat - 392130',
      gstin: '24AAACB1234F1Z8',
      status: 'ACTIVE',
      suppliedProducts: 'Isopropyl Alcohol, MEK, Acetone',
    },
  });

  const supplier2 = await prisma.supplier.create({
    data: {
      supplierCode: 'SUP-002',
      supplierName: 'Asian Mineral Pigments Corp',
      contactPerson: 'Mehul Trivedi',
      email: 'sales@asianminerals.co.in',
      phone: '+91-79-45678901',
      address: 'GIDC Industrial Estate, Ankleshwar, Gujarat - 393002',
      gstin: '24BBBCD5678G2Z1',
      status: 'ACTIVE',
      suppliedProducts: 'Titanium Dioxide R-902, Iron Oxide',
    },
  });

  console.log('✅ Created suppliers.');

  // 7. Customers & Contacts
  const custA = await prisma.customer.create({
    data: {
      customerNumber: 'CUST-2024-001',
      companyName: 'Apex Pharmaceuticals & Formulations Pvt Ltd',
      customerType: 'Enterprise',
      industry: 'Pharmaceuticals',
      gstin: '07AAACA1234A1Z5',
      companyRegNumber: 'U24230DL2015PTC280123',
      website: 'https://apexpharma.in',
      primaryEmail: 'purchase@apexpharma.in',
      primaryPhone: '+91-11-23456789',
      billingAddress: 'Unit 5B, Okhla Industrial Area Phase III, New Delhi - 110020',
      shippingAddress: 'Plant 1, Plot 14, EPIP Industrial Area, Baddi, Himachal Pradesh - 173205',
      country: 'India',
      state: 'Delhi',
      city: 'New Delhi',
      postalCode: '110020',
      customerStatus: 'ACTIVE',
      assignedUserId: empA.id,
      notes: 'Key pharma account. Requires high-purity IPA with COA and SDS with each delivery.',
    },
  });

  await prisma.customerContact.create({
    data: {
      customerId: custA.id,
      contactName: 'Dr. Vivek Saxena',
      designation: 'Head of Sourcing & Supply Chain',
      email: 'v.saxena@apexpharma.in',
      phone: '+91-9810012345',
      department: 'Procurement',
      isPrimary: true,
    },
  });

  await prisma.customerContact.create({
    data: {
      customerId: custA.id,
      contactName: 'Neha Kapoor',
      designation: 'Quality Assurance Manager',
      email: 'qa@apexpharma.in',
      phone: '+91-9810054321',
      department: 'Quality Control',
      isPrimary: false,
    },
  });

  const custB = await prisma.customer.create({
    data: {
      customerNumber: 'CUST-2024-002',
      companyName: 'Surya Polychem & Coatings LLP',
      customerType: 'Mid-Market',
      industry: 'Paints & Coatings',
      gstin: '27AABCS9876C1Z9',
      website: 'https://suryapolychem.com',
      primaryEmail: 'info@suryapolychem.com',
      primaryPhone: '+91-22-28765432',
      billingAddress: '402 Sunrise Chambers, Andheri East, Mumbai - 400069',
      shippingAddress: 'Factory: Plot 88, MIDC Tarapur, Palghar, Maharashtra - 401506',
      country: 'India',
      state: 'Maharashtra',
      city: 'Mumbai',
      postalCode: '400069',
      customerStatus: 'ACTIVE',
      assignedUserId: empB.id,
      notes: 'Coatings manufacturer. Regular consumer of TiO2 pigments.',
    },
  });

  console.log('✅ Created customers and contacts.');

  // 8. Commission Rules
  await prisma.commissionRule.create({
    data: {
      ruleName: 'Standard B2B Chemical Sales Commission',
      ruleType: 'PERCENTAGE',
      commissionRate: 3.5, // 3.5%
      minOrderValue: 50000.0,
      effectiveFrom: new Date('2024-01-01'),
      eligibilityCriteria: 'Full payment verified + delivery confirmed + customer acceptance without pending disputes.',
      isActive: true,
    },
  });

  console.log('✅ Seed completed successfully! 🎉');
}

seed()
  .catch((e) => {
    console.error('Seed error:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
