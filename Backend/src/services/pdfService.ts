import PDFDocument from 'pdfkit';
import fs from 'fs';
import path from 'path';

const UPLOAD_DIR = path.join(process.cwd(), 'uploads', 'pdf');
if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

export const generateQuotationPDF = async (quotation: any): Promise<string> => {
  const fileName = `Quotation_${quotation.quotationNumber}_Rev${quotation.revisionNumber || 1}.pdf`;
  const filePath = path.join(UPLOAD_DIR, fileName);

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 50 });
    const stream = fs.createWriteStream(filePath);
    doc.pipe(stream);

    // Header
    doc.fontSize(22).fillColor('#166534').text('HEXACHEM (SINGAPORE) PTE. LTD.', { align: 'left' });
    doc.fontSize(10).fillColor('#4b5563').text('High Purity Industrial Solvents, Polymers & Specialty Additives');
    doc.text('UEN: 201912345M | GST Reg No: M90371284X | sales@hexachem.com.sg | Singapore');
    doc.moveDown(1.5);

    doc.strokeColor('#e5e7eb').lineWidth(1).moveTo(50, doc.y).lineTo(550, doc.y).stroke();
    doc.moveDown(1);

    // Quotation Details
    doc.fontSize(16).fillColor('#111827').text(`COMMERCIAL QUOTATION: ${quotation.quotationNumber}`);
    doc.fontSize(10).fillColor('#374151');
    doc.text(`Date: ${new Date(quotation.createdAt).toLocaleDateString()}`);
    doc.text(`Valid Until: ${new Date(quotation.validUntil).toLocaleDateString()}`);
    doc.text(`Payment Terms: ${quotation.paymentTerms}`);
    doc.text(`Delivery Terms: ${quotation.deliveryTerms}`);
    doc.moveDown(1);

    // Customer Info
    doc.fontSize(12).fillColor('#1f2937').text('Customer Details:');
    doc.fontSize(10).fillColor('#4b5563');
    doc.text(`Company: ${quotation.customer?.companyName || 'N/A'}`);
    doc.text(`UEN / GST Reg: ${quotation.customer?.gstin || 'N/A'}`);
    doc.text(`Contact: ${quotation.contactPerson || quotation.customer?.primaryEmail}`);
    doc.text(`Address: ${quotation.customer?.billingAddress}`);
    doc.moveDown(1.5);

    // Items Table Header
    doc.fontSize(10).fillColor('#111827').text('Product / SKU', 50, doc.y, { width: 200 });
    doc.text('Qty / UOM', 250, doc.y - 12, { width: 80, align: 'right' });
    doc.text('Unit Price', 330, doc.y - 12, { width: 70, align: 'right' });
    doc.text('GST (9%)', 400, doc.y - 12, { width: 50, align: 'right' });
    doc.text('Total (SGD)', 450, doc.y - 12, { width: 100, align: 'right' });
    doc.moveDown(0.5);

    doc.strokeColor('#d1d5db').lineWidth(0.5).moveTo(50, doc.y).lineTo(550, doc.y).stroke();
    doc.moveDown(0.5);

    // Items
    for (const item of quotation.items || []) {
      const y = doc.y;
      doc.fillColor('#374151');
      doc.text(`${item.product?.name || item.sku}\nSKU: ${item.sku}`, 50, y, { width: 200 });
      doc.text(`${item.quantity} ${item.uom}`, 250, y, { width: 80, align: 'right' });
      doc.text(`SGD ${Number(item.unitPrice).toFixed(2)}`, 330, y, { width: 70, align: 'right' });
      doc.text(`${item.taxRate || 9}%`, 400, y, { width: 50, align: 'right' });
      doc.text(`SGD ${Number(item.lineTotal).toFixed(2)}`, 450, y, { width: 100, align: 'right' });
      doc.moveDown(1.5);
    }

    doc.strokeColor('#e5e7eb').lineWidth(1).moveTo(50, doc.y).lineTo(550, doc.y).stroke();
    doc.moveDown(1);

    // Summary Totals
    const rightY = doc.y;
    doc.fontSize(10).fillColor('#4b5563');
    doc.text(`Subtotal: SGD ${Number(quotation.subtotal).toFixed(2)}`, 350, rightY, { width: 200, align: 'right' });
    doc.text(`Discount: - SGD ${Number(quotation.discountAmount).toFixed(2)}`, 350, doc.y, { width: 200, align: 'right' });
    doc.text(`Singapore GST (9%): SGD ${Number(quotation.taxAmount).toFixed(2)}`, 350, doc.y, { width: 200, align: 'right' });
    doc.fontSize(12).fillColor('#166534').text(`Grand Total: SGD ${Number(quotation.totalAmount).toFixed(2)}`, 350, doc.y + 5, { width: 200, align: 'right' });

    doc.moveDown(2);
    doc.fontSize(9).fillColor('#6b7280').text('Standard Terms: Material supplied strictly against technical specifications and standard SDS conditions.', 50, doc.y);
    doc.text('Subject to Singapore jurisdiction (IRAS compliant). Authorized computer generated quotation.');

    doc.end();
    stream.on('finish', () => resolve(`/uploads/pdf/${fileName}`));
    stream.on('error', reject);
  });
};

export const generateInvoicePDF = async (invoice: any): Promise<string> => {
  const fileName = `Tax_Invoice_${invoice.invoiceNumber}.pdf`;
  const filePath = path.join(UPLOAD_DIR, fileName);

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 50 });
    const stream = fs.createWriteStream(filePath);
    doc.pipe(stream);

    // Header
    doc.fontSize(22).fillColor('#1e3a8a').text('HEXACHEM (SINGAPORE) PTE. LTD.', { align: 'left' });
    doc.fontSize(10).fillColor('#4b5563').text('TAX INVOICE (IRAS / Singapore GST Act Compliant)');
    doc.text('UEN: 201912345M | GST Reg No: M90371284X | finance@hexachem.com.sg | Singapore');
    doc.moveDown(1);

    doc.strokeColor('#e5e7eb').lineWidth(1).moveTo(50, doc.y).lineTo(550, doc.y).stroke();
    doc.moveDown(1);

    // Invoice Meta
    doc.fontSize(14).fillColor('#111827').text(`TAX INVOICE NO: ${invoice.invoiceNumber}`);
    doc.fontSize(10).fillColor('#374151');
    doc.text(`Invoice Date: ${new Date(invoice.invoiceDate).toLocaleDateString()}`);
    doc.text(`Due Date: ${new Date(invoice.dueDate).toLocaleDateString()}`);
    doc.text(`Sales Order Ref: ${invoice.order?.orderNumber || 'N/A'}`);
    doc.text(`Payment Status: ${invoice.paymentStatus}`);
    doc.moveDown(1);

    // Bill To
    doc.fontSize(12).fillColor('#1f2937').text('Billed To:');
    doc.fontSize(10).fillColor('#4b5563');
    doc.text(`Client: ${invoice.customer?.companyName || 'N/A'}`);
    doc.text(`UEN / GST Reg: ${invoice.customer?.gstin || 'N/A'}`);
    doc.text(`Billing Address: ${invoice.billingAddress}`);
    doc.moveDown(1.5);

    // Line items
    doc.fontSize(10).fillColor('#111827').text('Description', 50, doc.y, { width: 220 });
    doc.text('Qty', 270, doc.y - 12, { width: 50, align: 'right' });
    doc.text('Rate', 320, doc.y - 12, { width: 70, align: 'right' });
    doc.text('GST Rate', 390, doc.y - 12, { width: 60, align: 'right' });
    doc.text('Amount (SGD)', 450, doc.y - 12, { width: 100, align: 'right' });
    doc.moveDown(0.5);

    doc.strokeColor('#d1d5db').lineWidth(0.5).moveTo(50, doc.y).lineTo(550, doc.y).stroke();
    doc.moveDown(0.5);

    for (const line of invoice.lines || []) {
      const y = doc.y;
      doc.fillColor('#374151');
      doc.text(line.description, 50, y, { width: 220 });
      doc.text(`${line.quantity}`, 270, y, { width: 50, align: 'right' });
      doc.text(`SGD ${Number(line.unitPrice).toFixed(2)}`, 320, y, { width: 70, align: 'right' });
      doc.text(`${line.taxRate || 9}%`, 390, y, { width: 60, align: 'right' });
      doc.text(`SGD ${Number(line.totalAmount).toFixed(2)}`, 450, y, { width: 100, align: 'right' });
      doc.moveDown(1.2);
    }

    doc.strokeColor('#e5e7eb').lineWidth(1).moveTo(50, doc.y).lineTo(550, doc.y).stroke();
    doc.moveDown(1);

    // Totals
    const rightY = doc.y;
    doc.fontSize(10).fillColor('#4b5563');
    doc.text(`Subtotal: SGD ${Number(invoice.subtotal).toFixed(2)}`, 350, rightY, { width: 200, align: 'right' });
    doc.text(`Singapore GST (9%): SGD ${Number(invoice.taxAmount).toFixed(2)}`, 350, doc.y, { width: 200, align: 'right' });
    doc.fontSize(12).fillColor('#1e3a8a').text(`Total Invoice: SGD ${Number(invoice.totalAmount).toFixed(2)}`, 350, doc.y + 4, { width: 200, align: 'right' });
    doc.fontSize(10).fillColor('#059669').text(`Amount Paid: SGD ${Number(invoice.paidAmount).toFixed(2)}`, 350, doc.y + 4, { width: 200, align: 'right' });
    doc.fontSize(11).fillColor('#dc2626').text(`Balance Due: SGD ${Number(invoice.outstandingAmount).toFixed(2)}`, 350, doc.y + 4, { width: 200, align: 'right' });

    doc.moveDown(2);
    doc.fontSize(9).fillColor('#6b7280');
    doc.text('Bank Transfer Details: DBS Bank Singapore | A/C: 012-987654-3 | Swift: DBSSSGSG | Hexachem (Singapore) Pte. Ltd.');
    doc.text('This is an IRAS-compliant digitally verified invoice generated by Hexachem ERP.');

    doc.end();
    stream.on('finish', () => resolve(`/uploads/pdf/${fileName}`));
    stream.on('error', reject);
  });
};
