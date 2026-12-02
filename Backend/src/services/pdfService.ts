import PDFDocument from 'pdfkit';
import fs from 'fs';
import path from 'path';
import { getCompanyConfig } from './companyConfigService';
import { calculateDocumentFinancials } from './financialCalculationService';

const UPLOAD_DIR = path.join(process.cwd(), 'uploads', 'pdf');
if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

/**
 * Normalize text for PDFKit rendering:
 * removes tabs, carriage returns, and control characters that render as broken glyphs or shift layout.
 */
export const cleanPdfText = (value: unknown, fallback = 'N/A'): string => {
  if (value === null || value === undefined) return fallback;
  const cleaned = String(value)
    .replace(/[\t\r\n\v\f\u0000-\u001F\u007F]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
  return cleaned.length > 0 ? cleaned : fallback;
};

export const generateQuotationPDF = async (quotation: any): Promise<string> => {
  const fileName = `Quotation_${quotation.quotationNumber}_Rev${quotation.revisionNumber || 1}.pdf`;
  const filePath = path.join(UPLOAD_DIR, fileName);
  const company = await getCompanyConfig();
  const currency = cleanPdfText(quotation.currency || company.defaultCurrency, 'SGD');
  const displayGstRate =
    quotation.items && quotation.items.length > 0 && quotation.items[0].taxRate !== undefined
      ? Number(quotation.items[0].taxRate)
      : Number(company.gstRate ?? 9);

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 50, size: 'A4' });
    const stream = fs.createWriteStream(filePath);
    doc.pipe(stream);

    const pageWidth = doc.page.width - 100; // 495.28pt printable width

    // Header (dynamically populated from centralized Company & Tax Information)
    doc.fontSize(20).fillColor('#166534').text(cleanPdfText(company.legalCompanyName), 50, 50, { width: pageWidth });
    if (company.companyDescription) {
      doc.fontSize(10).fillColor('#4b5563').text(cleanPdfText(company.companyDescription), { width: pageWidth });
    }
    doc.fontSize(10).fillColor('#4b5563').text(
      `UEN: ${cleanPdfText(company.uen)} | GST Reg No: ${cleanPdfText(company.gstRegistrationNumber)} | ${cleanPdfText(company.salesEmail)} | ${cleanPdfText(company.country)}`,
      { width: pageWidth }
    );
    if (company.registeredAddress && company.registeredAddress.trim().length > 0) {
      doc.fontSize(9).fillColor('#6b7280').text(`Registered Address: ${cleanPdfText(company.registeredAddress)}`, { width: pageWidth });
    }
    doc.moveDown(1.2);

    doc.strokeColor('#e5e7eb').lineWidth(1).moveTo(50, doc.y).lineTo(50 + pageWidth, doc.y).stroke();
    doc.moveDown(1);

    // Quotation Details
    doc.fontSize(15).fillColor('#111827').text(`COMMERCIAL QUOTATION: ${cleanPdfText(quotation.quotationNumber)}`, { width: pageWidth });
    doc.fontSize(10).fillColor('#374151');
    doc.text(`Date: ${new Date(quotation.createdAt).toLocaleDateString('en-SG')}`, { width: pageWidth });
    doc.text(`Valid Until: ${new Date(quotation.validUntil).toLocaleDateString('en-SG')}`, { width: pageWidth });
    doc.text(`Payment Terms: ${cleanPdfText(quotation.paymentTerms)}`, { width: pageWidth });
    doc.text(`Delivery Terms: ${cleanPdfText(quotation.deliveryTerms)}`, { width: pageWidth });
    doc.moveDown(1);

    // Customer Info
    doc.fontSize(12).fillColor('#1f2937').text('Customer Details:', { width: pageWidth });
    doc.fontSize(10).fillColor('#374151');
    doc.text(`Customer Name: ${cleanPdfText(quotation.customer?.companyName)}`, { width: pageWidth });
    doc.text(`UEN / GST Registration Number: ${cleanPdfText(quotation.customer?.gstin)}`, { width: pageWidth });
    doc.text(`Contact: ${cleanPdfText(quotation.contactPerson || quotation.customer?.primaryEmail)}`, { width: pageWidth });
    doc.text(`Billing Address: ${cleanPdfText(quotation.customer?.billingAddress)}`, { width: pageWidth });
    doc.moveDown(1.2);

    // Items Table Header
    const headerY = doc.y;
    doc.fontSize(10).fillColor('#111827');
    doc.text('Product / SKU', 50, headerY, { width: 195 });
    doc.text('Qty / UOM', 245, headerY, { width: 75, align: 'right' });
    doc.text('Unit Price', 320, headerY, { width: 75, align: 'right' });
    doc.text('GST (%)', 395, headerY, { width: 50, align: 'right' });
    doc.text(`Total (${currency})`, 445, headerY, { width: 100, align: 'right' });
    doc.y = headerY + 18;

    doc.strokeColor('#d1d5db').lineWidth(0.5).moveTo(50, doc.y).lineTo(50 + pageWidth, doc.y).stroke();
    doc.moveDown(0.5);

    // Items
    for (const item of quotation.items || []) {
      const y = doc.y;
      const desc = `${cleanPdfText(item.product?.name || item.sku)}\nSKU: ${cleanPdfText(item.sku)}`;
      const descHeight = doc.heightOfString(desc, { width: 195 });

      doc.fillColor('#374151');
      doc.text(desc, 50, y, { width: 195 });
      doc.text(`${Number(item.quantity)} ${cleanPdfText(item.uom, '')}`, 245, y, { width: 75, align: 'right' });
      doc.text(`${currency} ${Number(item.unitPrice).toFixed(2)}`, 320, y, { width: 75, align: 'right' });
      doc.text(`${Number(item.taxRate ?? displayGstRate)}%`, 395, y, { width: 50, align: 'right' });
      doc.text(`${currency} ${Number(item.lineTotal).toFixed(2)}`, 445, y, { width: 100, align: 'right' });
      doc.y = y + Math.max(descHeight, 16) + 8;
    }

    doc.strokeColor('#e5e7eb').lineWidth(1).moveTo(50, doc.y).lineTo(50 + pageWidth, doc.y).stroke();
    doc.moveDown(1);

    // Summary Totals
    const subtotalVal = Number(quotation.subtotal || 0);
    const discountVal = Number(quotation.discountAmount || 0);
    const taxableVal = Number((subtotalVal - discountVal).toFixed(2));
    doc.fontSize(10).fillColor('#4b5563');
    doc.text(`Subtotal: ${currency} ${subtotalVal.toFixed(2)}`, 345, doc.y, { width: 200, align: 'right' });
    doc.text(`Total Discount: - ${currency} ${discountVal.toFixed(2)}`, 345, doc.y, { width: 200, align: 'right' });
    doc.text(`Taxable Amount: ${currency} ${taxableVal.toFixed(2)}`, 345, doc.y, { width: 200, align: 'right' });
    doc.text(`GST (${displayGstRate}%): ${currency} ${Number(quotation.taxAmount).toFixed(2)}`, 345, doc.y, { width: 200, align: 'right' });
    doc.fontSize(12).fillColor('#166534').text(`Grand Total: ${currency} ${Number(quotation.totalAmount).toFixed(2)}`, 345, doc.y + 5, { width: 200, align: 'right' });

    doc.moveDown(2);
    doc.fontSize(9).fillColor('#6b7280').text('Standard Terms: Material supplied strictly against technical specifications and standard SDS conditions.', 50, doc.y, { width: pageWidth });
    doc.text('Subject to Singapore jurisdiction (IRAS compliant). Authorized computer generated quotation.', { width: pageWidth });

    doc.end();
    stream.on('finish', () => resolve(`/uploads/pdf/${fileName}`));
    stream.on('error', reject);
  });
};

export const generateInvoicePDF = async (invoice: any): Promise<string> => {
  const fileName = `Tax_Invoice_${invoice.invoiceNumber}.pdf`;
  const filePath = path.join(UPLOAD_DIR, fileName);
  const company = await getCompanyConfig();
  const currency = cleanPdfText(invoice.currency || company.defaultCurrency, 'SGD');
  const displayGstRate =
    invoice.lines && invoice.lines.length > 0 && invoice.lines[0].taxRate !== undefined
      ? Number(invoice.lines[0].taxRate)
      : Number(company.gstRate ?? 9);

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 50, size: 'A4' });
    const stream = fs.createWriteStream(filePath);
    doc.pipe(stream);

    const pageWidth = doc.page.width - 100; // 495.28pt printable width

    // Header (dynamically populated from centralized Company & Tax Information)
    doc.fontSize(20).fillColor('#1e3a8a').text(cleanPdfText(company.legalCompanyName), 50, 50, { width: pageWidth });
    doc.fontSize(10).fillColor('#4b5563').text('TAX INVOICE (IRAS / Singapore GST Act Compliant)', { width: pageWidth });
    doc.text(
      `UEN: ${cleanPdfText(company.uen)} | GST Reg No: ${cleanPdfText(company.gstRegistrationNumber)} | ${cleanPdfText(company.financeEmail)} | ${cleanPdfText(company.country)}`,
      { width: pageWidth }
    );
    if (company.registeredAddress && company.registeredAddress.trim().length > 0) {
      doc.fontSize(9).fillColor('#6b7280').text(`Registered Address: ${cleanPdfText(company.registeredAddress)}`, { width: pageWidth });
    }
    doc.moveDown(1);

    doc.strokeColor('#e5e7eb').lineWidth(1).moveTo(50, doc.y).lineTo(50 + pageWidth, doc.y).stroke();
    doc.moveDown(1);

    // Invoice Meta
    doc.fontSize(14).fillColor('#111827').text(`TAX INVOICE NO: ${cleanPdfText(invoice.invoiceNumber)}`, { width: pageWidth });
    doc.fontSize(10).fillColor('#374151');
    doc.text(`Invoice Date: ${new Date(invoice.invoiceDate).toLocaleDateString('en-SG')}`, { width: pageWidth });
    doc.text(`Due Date: ${new Date(invoice.dueDate).toLocaleDateString('en-SG')}`, { width: pageWidth });
    doc.text(`Sales Order Ref: ${cleanPdfText(invoice.order?.orderNumber)}`, { width: pageWidth });
    doc.text(`Payment Status: ${cleanPdfText(invoice.paymentStatus)}`, { width: pageWidth });
    doc.moveDown(1);

    // Billed To (with sanitized strings & full printable width wrapping)
    const customerName = cleanPdfText(invoice.customer?.companyName);
    const uenGst = cleanPdfText(invoice.customer?.gstin || invoice.customer?.companyRegNumber);
    const billingAddr = cleanPdfText(invoice.billingAddress || invoice.customer?.billingAddress);

    doc.fontSize(12).fillColor('#1f2937').text('Billed To:', { width: pageWidth });
    doc.moveDown(0.25);
    doc.fontSize(10).fillColor('#111827');
    doc.text(`Customer Name: ${customerName}`, 50, doc.y, { width: pageWidth });
    doc.fillColor('#374151');
    doc.text(`UEN / GST Registration Number: ${uenGst}`, 50, doc.y, { width: pageWidth });
    doc.text(`Billing Address: ${billingAddr}`, 50, doc.y, { width: pageWidth });
    doc.moveDown(1.2);

    // Line items header
    const headerY = doc.y;
    doc.fontSize(9).fillColor('#111827');
    doc.text('Description / SKU', 50, headerY, { width: 155 });
    doc.text('Qty / UOM', 205, headerY, { width: 55, align: 'right' });
    doc.text('Unit Price', 260, headerY, { width: 65, align: 'right' });
    doc.text('Discount', 325, headerY, { width: 55, align: 'right' });
    doc.text('Taxable', 380, headerY, { width: 60, align: 'right' });
    doc.text('GST', 440, headerY, { width: 35, align: 'right' });
    doc.text(`Total (${currency})`, 475, headerY, { width: 70, align: 'right' });
    doc.y = headerY + 18;

    doc.strokeColor('#d1d5db').lineWidth(0.5).moveTo(50, doc.y).lineTo(50 + pageWidth, doc.y).stroke();
    doc.moveDown(0.5);

    const rawLines = invoice.lines || [];
    const orderLines = invoice.order?.lines || [];
    const invCalc = calculateDocumentFinancials(
      rawLines.map((line: any) => {
        const ordLine = orderLines.find((ol: any) => ol.productId === line.productId);
        return {
          quantity: Number(line.quantity),
          unitPrice: Number(line.unitPrice),
          discountPercent: ordLine ? Number(ordLine.discountPercent || 0) : 0,
          taxRate: Number(line.taxRate ?? displayGstRate),
        };
      }),
      {
        defaultTaxRate: displayGstRate,
        fixedDiscountAmount: Number(invoice.discountAmount || 0),
      }
    );

    rawLines.forEach((line: any, idx: number) => {
      const y = doc.y;
      const ordLine = orderLines.find((ol: any) => ol.productId === line.productId);
      const uom = cleanPdfText(ordLine?.uom || ordLine?.product?.uom || '', '');
      const calcLine = invCalc.lines[idx];
      const desc = cleanPdfText(line.description, 'Chemical Item');
      const descHeight = doc.heightOfString(desc, { width: 155 });

      doc.fontSize(9).fillColor('#374151');
      doc.text(desc, 50, y, { width: 155 });
      doc.text(`${Number(line.quantity)}${uom ? ` ${uom}` : ''}`, 205, y, { width: 55, align: 'right' });
      doc.text(`${currency} ${Number(line.unitPrice).toFixed(2)}`, 260, y, { width: 65, align: 'right' });
      doc.text(`${currency} ${calcLine.discountAmount.toFixed(2)}`, 325, y, { width: 55, align: 'right' });
      doc.text(`${currency} ${calcLine.taxableAmount.toFixed(2)}`, 380, y, { width: 60, align: 'right' });
      doc.text(`${Number(line.taxRate ?? displayGstRate)}%`, 440, y, { width: 35, align: 'right' });
      doc.text(`${currency} ${calcLine.lineTotal.toFixed(2)}`, 475, y, { width: 70, align: 'right' });
      doc.y = y + Math.max(descHeight, 16) + 8;
    });

    doc.strokeColor('#e5e7eb').lineWidth(1).moveTo(50, doc.y).lineTo(50 + pageWidth, doc.y).stroke();
    doc.moveDown(1);

    // Totals
    const invSubtotal = Number(invoice.subtotal || 0);
    const invDiscount = Number(invoice.discountAmount || 0);
    const invTaxable = Number((invSubtotal - invDiscount).toFixed(2));
    doc.fontSize(10).fillColor('#4b5563');
    doc.text(`Subtotal: ${currency} ${invSubtotal.toFixed(2)}`, 345, doc.y, { width: 200, align: 'right' });
    doc.text(`Discount: - ${currency} ${invDiscount.toFixed(2)}`, 345, doc.y, { width: 200, align: 'right' });
    doc.text(`Taxable Amount: ${currency} ${invTaxable.toFixed(2)}`, 345, doc.y, { width: 200, align: 'right' });
    doc.text(`GST (${displayGstRate}%): ${currency} ${Number(invoice.taxAmount).toFixed(2)}`, 345, doc.y, { width: 200, align: 'right' });
    doc.fontSize(12).fillColor('#1e3a8a').text(`Total Invoice: ${currency} ${Number(invoice.totalAmount).toFixed(2)}`, 345, doc.y + 4, { width: 200, align: 'right' });
    doc.fontSize(10).fillColor('#059669').text(`Amount Paid: ${currency} ${Number(invoice.paidAmount).toFixed(2)}`, 345, doc.y + 4, { width: 200, align: 'right' });
    doc.fontSize(11).fillColor('#dc2626').text(`Balance Due: ${currency} ${Number(invoice.outstandingAmount).toFixed(2)}`, 345, doc.y + 4, { width: 200, align: 'right' });

    doc.moveDown(2);
    doc.fontSize(9).fillColor('#6b7280');
    doc.text(`Bank Transfer Details: DBS Bank ${cleanPdfText(company.country)} | A/C: 012-987654-3 | Swift: DBSSSGSG | ${cleanPdfText(company.legalCompanyName)}`, 50, doc.y, { width: pageWidth });
    doc.text('This is an IRAS-compliant digitally verified invoice generated by Hexachem ERP.', { width: pageWidth });

    doc.end();
    stream.on('finish', () => resolve(`/uploads/pdf/${fileName}`));
    stream.on('error', reject);
  });
};
