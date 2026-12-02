import { PaymentStatus } from '@prisma/client';

export interface FinancialLineInput {
  quantity: number;
  unitPrice: number;
  discountPercent?: number;
  discountAmount?: number;
  taxRate?: number;
}

export interface CalculatedLineResult {
  quantity: number;
  unitPrice: number;
  discountPercent: number;
  grossAmount: number;
  discountAmount: number;
  taxableAmount: number;
  taxRate: number;
  taxAmount: number;
  lineTotal: number;
}

export interface CalculatedDocumentResult {
  subtotal: number;
  totalDiscount: number;
  taxableAmount: number;
  taxAmount: number;
  grandTotal: number;
  lines: CalculatedLineResult[];
}

export const toCents = (value: number | string | { toString(): string }): number => {
  const num = Number(value || 0);
  if (!Number.isFinite(num)) return 0;
  return Math.round((num + Number.EPSILON) * 100);
};

export const fromCents = (cents: number): number => {
  return Number((cents / 100).toFixed(2));
};

export const roundCurrency = (value: number): number => {
  return fromCents(toCents(value));
};

/**
 * Centralized, decimal-safe financial calculation for Quotations, Sales Orders, and Tax Invoices.
 * Guarantees:
 * - Sum(line.taxableAmount) === document.taxableAmount
 * - Sum(line.taxAmount) === document.taxAmount
 * - document.taxableAmount + document.taxAmount === document.grandTotal
 */
export const calculateDocumentFinancials = (
  inputs: FinancialLineInput[],
  options?: {
    defaultTaxRate?: number;
    fixedDiscountAmount?: number;
  }
): CalculatedDocumentResult => {
  const defaultTaxRate = Number(options?.defaultTaxRate ?? 9);

  const grossCentsList = inputs.map((item) => {
    const qty = Math.max(0, Number(item.quantity || 0));
    const price = Math.max(0, Number(item.unitPrice || 0));
    return Math.round((qty * price + Number.EPSILON) * 100);
  });

  const subtotalCents = grossCentsList.reduce((acc, c) => acc + c, 0);

  // Determine per-line discounts in cents
  let lineDiscountCentsList = inputs.map((item, idx) => {
    const grossCents = grossCentsList[idx];
    const discPct = Math.min(100, Math.max(0, Number(item.discountPercent || 0)));
    if (discPct > 0) {
      return Math.min(grossCents, Math.round((grossCents * (discPct / 100)) + Number.EPSILON));
    }
    const lineFixedDisc = Math.max(0, Number(item.discountAmount || 0));
    if (lineFixedDisc > 0) {
      return Math.min(grossCents, toCents(lineFixedDisc));
    }
    return 0;
  });

  // Allocate document-level fixed discount proportionally across lines if no line-level discounts exist
  const docFixedDiscountCents = Math.min(
    subtotalCents,
    Math.max(0, toCents(options?.fixedDiscountAmount || 0))
  );
  const currentLineDiscSum = lineDiscountCentsList.reduce((acc, c) => acc + c, 0);

  if (docFixedDiscountCents > 0 && currentLineDiscSum === 0 && subtotalCents > 0) {
    let allocated = 0;
    lineDiscountCentsList = grossCentsList.map((grossCents) => {
      const share = Math.floor((docFixedDiscountCents * grossCents) / subtotalCents);
      allocated += share;
      return share;
    });
    // Distribute rounding remainder cents to lines with largest gross amounts
    let remainder = docFixedDiscountCents - allocated;
    if (remainder > 0) {
      const sortedIndices = grossCentsList
        .map((g, i) => ({ g, i }))
        .sort((a, b) => b.g - a.g)
        .map((x) => x.i);
      for (const idx of sortedIndices) {
        if (remainder <= 0) break;
        if (lineDiscountCentsList[idx] < grossCentsList[idx]) {
          lineDiscountCentsList[idx] += 1;
          remainder -= 1;
        }
      }
    }
  }

  let totalDiscountCents = 0;
  let taxableAmountCents = 0;
  let taxAmountCents = 0;

  const lines: CalculatedLineResult[] = inputs.map((item, idx) => {
    const grossCents = grossCentsList[idx];
    const discCents = lineDiscountCentsList[idx];
    const taxableCents = Math.max(0, grossCents - discCents);
    const appliedTaxRate = item.taxRate !== undefined ? Math.max(0, Number(item.taxRate)) : defaultTaxRate;
    const taxCents = Math.round((taxableCents * (appliedTaxRate / 100)) + Number.EPSILON);
    const lineTotalCents = taxableCents + taxCents;

    totalDiscountCents += discCents;
    taxableAmountCents += taxableCents;
    taxAmountCents += taxCents;

    const effectiveDiscPct =
      item.discountPercent !== undefined && Number(item.discountPercent) > 0
        ? Number(Number(item.discountPercent).toFixed(2))
        : grossCents > 0
        ? Number(((discCents / grossCents) * 100).toFixed(2))
        : 0;

    return {
      quantity: Number(item.quantity),
      unitPrice: roundCurrency(Number(item.unitPrice)),
      discountPercent: effectiveDiscPct,
      grossAmount: fromCents(grossCents),
      discountAmount: fromCents(discCents),
      taxableAmount: fromCents(taxableCents),
      taxRate: appliedTaxRate,
      taxAmount: fromCents(taxCents),
      lineTotal: fromCents(lineTotalCents),
    };
  });

  const grandTotalCents = taxableAmountCents + taxAmountCents;

  return {
    subtotal: fromCents(subtotalCents),
    totalDiscount: fromCents(totalDiscountCents),
    taxableAmount: fromCents(taxableAmountCents),
    taxAmount: fromCents(taxAmountCents),
    grandTotal: fromCents(grandTotalCents),
    lines,
  };
};

export const calculatePaymentSummary = (
  grandTotal: number,
  payments: { amount: any; status?: PaymentStatus | string }[],
  dueDate?: Date | string | null
) => {
  const totalCents = toCents(grandTotal);
  const verifiedPaidCents = payments
    .filter((p) => p.status === PaymentStatus.PAID)
    .reduce((acc, p) => acc + toCents(p.amount), 0);

  const clampedPaidCents = Math.min(totalCents, Math.max(0, verifiedPaidCents));
  const balanceDueCents = Math.max(0, totalCents - clampedPaidCents);

  let paymentStatus: PaymentStatus = PaymentStatus.PENDING;
  if (balanceDueCents <= 0) {
    paymentStatus = PaymentStatus.PAID;
  } else if (clampedPaidCents > 0) {
    paymentStatus = PaymentStatus.PARTIALLY_PAID;
  } else if (dueDate && new Date(dueDate).getTime() < Date.now()) {
    paymentStatus = PaymentStatus.OVERDUE;
  }

  return {
    amountPaid: fromCents(clampedPaidCents),
    balanceDue: fromCents(balanceDueCents),
    paymentStatus,
  };
};
