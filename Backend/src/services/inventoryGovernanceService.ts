import prisma from '../prisma/client';
import { notifyRole, pushRealtimeNotification } from './notificationService';

export const PRIMARY_DISPATCH_WAREHOUSE_CODE = 'WH-DEL-01';

export type WarehouseStockStatus = 'HEALTHY' | 'LOW_STOCK' | 'OUT_OF_STOCK' | 'NOT_CONFIGURED';

export const calculateWarehouseStockStatus = (
  availableQty: number,
  minStockLevel?: number | null
): WarehouseStockStatus => {
  const avail = Number(availableQty || 0);
  if (avail <= 0) return 'OUT_OF_STOCK';
  const threshold = minStockLevel !== null && minStockLevel !== undefined ? Number(minStockLevel) : 0;
  if (!Number.isFinite(threshold) || threshold <= 0) return 'NOT_CONFIGURED';
  if (avail <= threshold) return 'LOW_STOCK';
  return 'HEALTHY';
};

export interface InventoryPolicyDTO {
  id: string;
  requirePoApproval: boolean;
  poApprovalThreshold: number;
  requireGrnApproval: boolean;
  requireAdjustmentApproval: boolean;
  requireTransferApproval: boolean;
  allowNegativeInventory: boolean;
  requireAllocationBeforeShipment: boolean;
  enableLowStockAlerts: boolean;
  enableDiscrepancyAlerts: boolean;
  defaultReorderLevel: number;
  defaultMinStockLevel: number;
  approverRoles: string;
  updatedBy: string | null;
}

export const getInventoryPolicy = async (): Promise<InventoryPolicyDTO> => {
  let policy = await prisma.inventoryPolicy.findUnique({ where: { id: 'default' } });
  if (!policy) {
    policy = await prisma.inventoryPolicy.create({
      data: {
        id: 'default',
        requirePoApproval: true,
        poApprovalThreshold: 0,
        requireGrnApproval: true,
        requireAdjustmentApproval: true,
        requireTransferApproval: true,
        allowNegativeInventory: false,
        requireAllocationBeforeShipment: true,
        enableLowStockAlerts: true,
        enableDiscrepancyAlerts: true,
        defaultReorderLevel: 100,
        defaultMinStockLevel: 25,
        approverRoles: 'SUPER_ADMIN',
      },
    });
  }
  return {
    ...policy,
    poApprovalThreshold: Number(policy.poApprovalThreshold),
    defaultReorderLevel: Number(policy.defaultReorderLevel),
    defaultMinStockLevel: Number(policy.defaultMinStockLevel),
  };
};

export interface LiveStockSummary {
  totalPhysicalStock: number;
  availableQuantity: number;
  reservedQuantity: number;
  allocatedQuantity: number;
  incomingQuantity: number;
  dispatchedQuantity: number;
  lowStockThreshold: number | null;
  stockIndicator: 'IN_STOCK' | 'LOW_STOCK' | 'OUT_OF_STOCK';
  warehouseStockStatus: WarehouseStockStatus;
  warehouseBreakdown: {
    warehouseId: string;
    warehouseCode: string;
    warehouseName: string;
    availableQuantity: number;
    reservedQuantity: number;
    allocatedQuantity: number;
    incomingQuantity: number;
    dispatchedQuantity: number;
  }[];
}

export const isWarehouseEligibleForTerritory = (
  warehouse: { code?: string | null; name?: string | null; location?: string | null; city?: string | null; state?: string | null; country?: string | null; isActive?: boolean },
  territory?: string | null
): boolean => {
  if (warehouse.isActive === false) return false;
  const terr = (territory || '').trim().toLowerCase();
  if (!terr || ['global', 'all', 'national'].includes(terr)) return true;

  const haystack = [
    warehouse.code,
    warehouse.name,
    warehouse.location,
    warehouse.city,
    warehouse.state,
    warehouse.country,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  return haystack.includes(terr);
};

export const calculateLiveProductStock = (
  inventoryItems: any[] = [],
  options?: {
    territory?: string | null;
    enforceTerritories?: boolean;
    defaultReorderLevel?: number;
    productMinStockLevel?: number | null;
    productReorderLevel?: number | null;
  }
): LiveStockSummary => {
  const activeInvs = (inventoryItems || []).filter(
    (i: any) =>
      (!i.warehouse || (i.warehouse.isActive !== false && i.warehouse.code === PRIMARY_DISPATCH_WAREHOUSE_CODE))
  );

  const scopedInvs = activeInvs;

  let availableQuantity = 0;
  let reservedQuantity = 0;
  let allocatedQuantity = 0;
  let incomingQuantity = 0;
  let dispatchedQuantity = 0;

  const warehouseBreakdown = scopedInvs.map((i: any) => {
    const avail = Math.max(0, Number(i.availableQuantity || 0));
    const res = Math.max(0, Number(i.reservedQuantity || 0));
    const alloc = Math.max(0, Number(i.allocatedQuantity || 0));
    const inc = Math.max(0, Number(i.incomingQuantity || 0));
    const disp = Math.max(0, Number(i.dispatchedQuantity || 0));

    availableQuantity += avail;
    reservedQuantity += res;
    allocatedQuantity += alloc;
    incomingQuantity += inc;
    dispatchedQuantity += disp;

    return {
      warehouseId: i.warehouseId,
      warehouseCode: i.warehouse?.code || '',
      warehouseName: i.warehouse?.name || '',
      availableQuantity: avail,
      reservedQuantity: res,
      allocatedQuantity: alloc,
      incomingQuantity: inc,
      dispatchedQuantity: disp,
    };
  });

  availableQuantity = Math.max(0, Number(availableQuantity.toFixed(2)));
  reservedQuantity = Math.max(0, Number(reservedQuantity.toFixed(2)));
  allocatedQuantity = Math.max(0, Number(allocatedQuantity.toFixed(2)));
  incomingQuantity = Math.max(0, Number(incomingQuantity.toFixed(2)));
  dispatchedQuantity = Math.max(0, Number(dispatchedQuantity.toFixed(2)));
  const totalPhysicalStock = Number((availableQuantity + reservedQuantity + allocatedQuantity).toFixed(2));

  const explicitProductThreshold =
    options?.productMinStockLevel !== null && options?.productMinStockLevel !== undefined && Number(options.productMinStockLevel) > 0
      ? Number(options.productMinStockLevel)
      : options?.productReorderLevel !== null && options?.productReorderLevel !== undefined && Number(options.productReorderLevel) > 0
        ? Number(options.productReorderLevel)
        : null;

  const lowStockThreshold = explicitProductThreshold;
  const warehouseStockStatus = calculateWarehouseStockStatus(availableQuantity, lowStockThreshold);

  let stockIndicator: 'IN_STOCK' | 'LOW_STOCK' | 'OUT_OF_STOCK' = 'OUT_OF_STOCK';
  if (availableQuantity <= 0) {
    stockIndicator = 'OUT_OF_STOCK';
  } else if (lowStockThreshold !== null && availableQuantity <= lowStockThreshold) {
    stockIndicator = 'LOW_STOCK';
  } else {
    stockIndicator = 'IN_STOCK';
  }

  return {
    totalPhysicalStock,
    availableQuantity,
    reservedQuantity,
    allocatedQuantity,
    incomingQuantity,
    dispatchedQuantity,
    lowStockThreshold,
    stockIndicator,
    warehouseStockStatus,
    warehouseBreakdown,
  };
};

export const notifyAdminsOnStockTransition = async (
  tx: any,
  params: {
    product: { id: string; name: string; sku: string; uom: string };
    warehouse: { id: string; code: string; name: string };
    previousStatus: WarehouseStockStatus;
    newStatus: WarehouseStockStatus;
    availableQuantity: number;
  }
) => {
  const { product, warehouse, previousStatus, newStatus, availableQuantity } = params;
  if (previousStatus === newStatus) return [];
  if (newStatus !== 'LOW_STOCK' && newStatus !== 'OUT_OF_STOCK') return [];

  const isOut = newStatus === 'OUT_OF_STOCK';
  const title = isOut
    ? `Out of Stock Alert: ${product.name}`
    : `Low Stock Alert: ${product.name}`;
  const message = isOut
    ? `${product.name} (${product.sku}) is now OUT OF STOCK in Warehouse (Available: ${availableQuantity} ${product.uom}).`
    : `${product.name} (${product.sku}) has dropped to LOW STOCK in Warehouse (Available: ${availableQuantity} ${product.uom}).`;

  return notifyRole(
    'SUPER_ADMIN',
    title,
    message,
    'WAREHOUSE_STOCK_ALERT',
    `${warehouse.id}:${product.id}:${newStatus}`,
    'LOGISTICS',
    tx,
    '/admin?tab=warehouse-stock'
  );
};

export const emitRealtimeNotifications = (notifications: any[] = []) => {
  for (const n of notifications) {
    if (n && n.userId) {
      pushRealtimeNotification(n.userId, n);
    }
  }
};

export const syncProductStockIndicator = async (tx: any, productId: string): Promise<{ totalAvailable: number; indicator: string }> => {
  const [product, inventories] = await Promise.all([
    tx.product.findUnique({
      where: { id: productId },
      select: { minStockLevel: true, reorderLevel: true },
    }),
    tx.inventory.findMany({
      where: { productId, warehouse: { isActive: true, code: PRIMARY_DISPATCH_WAREHOUSE_CODE } },
      include: { warehouse: true },
    }),
  ]);

  const summary = calculateLiveProductStock(inventories, {
    productMinStockLevel: product?.minStockLevel !== null && product?.minStockLevel !== undefined ? Number(product.minStockLevel) : null,
    productReorderLevel: product?.reorderLevel !== null && product?.reorderLevel !== undefined ? Number(product.reorderLevel) : null,
  });

  await tx.product.update({
    where: { id: productId },
    data: { stockIndicator: summary.stockIndicator },
  });

  return { totalAvailable: summary.availableQuantity, indicator: summary.stockIndicator };
};

export const applyGrnToInventory = async (
  tx: any,
  params: {
    grnId: string;
    grnNumber: string;
    po: any;
    warehouseId: string;
    warehouseName: string;
    actorId: string;
    receivedQuantity?: number;
  }
) => {
  const { grnNumber, po, warehouseId, warehouseName, actorId } = params;

  for (const line of po.lines) {
    const qtyToAdd = params.receivedQuantity !== undefined && po.lines.length === 1
      ? Number(params.receivedQuantity)
      : Number(line.quantity);

    const existing = await tx.inventory.findUnique({
      where: { warehouseId_productId: { warehouseId, productId: line.productId } },
    });

    if (existing) {
      await tx.inventory.update({
        where: { warehouseId_productId: { warehouseId, productId: line.productId } },
        data: {
          availableQuantity: Number(existing.availableQuantity) + qtyToAdd,
        },
      });
    } else {
      await tx.inventory.create({
        data: {
          warehouseId,
          productId: line.productId,
          availableQuantity: qtyToAdd,
          reservedQuantity: 0,
          allocatedQuantity: 0,
          incomingQuantity: 0,
        },
      });
    }

    await tx.purchaseOrderLine.update({
      where: { id: line.id },
      data: { receivedQuantity: qtyToAdd },
    });

    await tx.inventoryMovement.create({
      data: {
        warehouseId,
        productId: line.productId,
        movementType: 'INWARD',
        quantity: qtyToAdd,
        referenceType: 'PURCHASE_ORDER',
        referenceId: po.id,
        performedBy: actorId || 'SYSTEM',
        notes: `Goods received via ${grnNumber} for PO ${po.poNumber} at ${warehouseName}`,
      },
    });

    await syncProductStockIndicator(tx, line.productId);
  }

  await tx.purchaseOrder.update({
    where: { id: po.id },
    data: { status: 'FULLY_RECEIVED' },
  });

  if (po.purchaseRequestId) {
    await tx.purchaseRequest.update({
      where: { id: po.purchaseRequestId },
      data: { status: 'FULFILLED' },
    });
  }
};
