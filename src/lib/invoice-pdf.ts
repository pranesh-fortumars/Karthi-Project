import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import QRCode from 'qrcode';
import type { Order, StoreSettings } from '../types.ts';
import { formatDateTime } from './format.ts';

function inrPlain(val: number | string | null | undefined): string {
  const n = Number(val ?? 0);
  if (!Number.isFinite(n)) return 'INR 0.00';
  return `INR ${n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export async function generateInvoicePDF(order: Order, settings: StoreSettings | null): Promise<void> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const name = settings?.boutiqueName ?? 'Zari & Ivory';
  const addr = `${settings?.address ?? '42, 100 Feet Road, Indiranagar'}, ${settings?.city ?? 'Bengaluru'}, ${settings?.state ?? 'Karnataka'} - ${settings?.pincode ?? '560038'}`;
  const gstin = settings?.gstin ?? '29AAACZ1234F1Z5';

  // Header band
  doc.setFillColor(23, 22, 20);
  doc.rect(0, 0, 210, 32, 'F');
  doc.setTextColor(250, 248, 244);
  doc.setFont('times', 'bold');
  doc.setFontSize(22);
  doc.text(name, 14, 15);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(settings?.tagline ?? 'Handwoven Heritage & Modern Couture', 14, 21);
  doc.text(addr, 14, 26);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text(order.isGstInvoice ? 'TAX INVOICE' : 'RETAIL INVOICE', 196, 15, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(`GSTIN: ${gstin}`, 196, 21, { align: 'right' });
  doc.text(`Ph: ${settings?.phone ?? '+91 80 4123 8900'}`, 196, 26, { align: 'right' });

  // Meta & Customer block
  doc.setTextColor(23, 22, 20);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.text('BILL TO', 14, 42);
  doc.setFont('helvetica', 'normal');
  doc.text(order.customerNameSnapshot, 14, 48);
  let yCust = 53;
  if (order.customerPhoneSnapshot) {
    doc.text(`Phone: ${order.customerPhoneSnapshot}`, 14, yCust);
    yCust += 5;
  }
  if (order.customerEmailSnapshot) {
    doc.text(`Email: ${order.customerEmailSnapshot}`, 14, yCust);
    yCust += 5;
  }
  if (order.customerGstinSnapshot) {
    doc.text(`GSTIN: ${order.customerGstinSnapshot}`, 14, yCust);
    yCust += 5;
  }
  if (order.shippingAddressJson) {
    const sa = order.shippingAddressJson;
    doc.text(`${sa.line1 ?? ''}, ${sa.city ?? ''}, ${sa.state ?? ''} ${sa.pincode ?? ''}`, 14, yCust);
  }

  doc.setFont('helvetica', 'bold');
  doc.text('INVOICE DETAILS', 132, 42);
  doc.setFont('helvetica', 'normal');
  doc.text(`Invoice No: ${order.invoiceNumber}`, 132, 48);
  doc.text(`Order No: ${order.orderNumber}`, 132, 53);
  doc.text(`Date: ${formatDateTime(order.createdAt)}`, 132, 58);
  doc.text(`Place of Supply: ${order.placeOfSupply}`, 132, 63);
  doc.text(`Channel: ${order.source}  |  Mode: ${order.paymentMethod}`, 132, 68);

  // Items table
  const tableRows = (order.items ?? []).map((it, idx) => [
    String(idx + 1),
    `${it.productName}\nSKU: ${it.sku}  |  ${it.size} / ${it.color}`,
    it.hsnCode,
    String(it.quantity),
    inrPlain(it.unitPrice),
    inrPlain(it.discountAmount),
    order.isGstInvoice ? `${Number(it.taxRate)}%` : '0%',
    inrPlain(it.lineTotal),
  ]);

  autoTable(doc, {
    startY: 76,
    head: [['#', 'Item Description', 'HSN', 'Qty', 'Rate', 'Disc', 'GST', 'Amount']],
    body: tableRows,
    theme: 'grid',
    headStyles: { fillColor: [23, 22, 20], textColor: [250, 248, 244], fontSize: 8 },
    bodyStyles: { fontSize: 7.8, textColor: [23, 22, 20] },
    columnStyles: {
      0: { cellWidth: 8, halign: 'center' },
      1: { cellWidth: 66 },
      2: { cellWidth: 16, halign: 'center' },
      3: { cellWidth: 10, halign: 'center' },
      4: { cellWidth: 23, halign: 'right' },
      5: { cellWidth: 20, halign: 'right' },
      6: { cellWidth: 13, halign: 'center' },
      7: { cellWidth: 26, halign: 'right' },
    },
  });

  const finalY = (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 140;

  // Totals box
  const rx = 128;
  let ry = finalY + 8;
  doc.setFontSize(8.5);
  const line = (label: string, value: string, bold = false) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.text(label, rx, ry);
    doc.text(value, 196, ry, { align: 'right' });
    ry += 5.5;
  };
  line('Subtotal', inrPlain(order.subtotal));
  if (Number(order.itemDiscountTotal) + Number(order.billDiscountAmount) > 0) {
    line('Total Discount', `- ${inrPlain(Number(order.itemDiscountTotal) + Number(order.billDiscountAmount))}`);
  }
  line('Taxable Value', inrPlain(order.taxableAmount));
  if (order.isGstInvoice) {
    if (order.isInterstate) {
      line('IGST', inrPlain(order.igstAmount));
    } else {
      line('CGST', inrPlain(order.cgstAmount));
      line('SGST', inrPlain(order.sgstAmount));
    }
  }
  if (Number(order.shippingCharge) > 0) {
    line('Shipping', inrPlain(order.shippingCharge));
  }
  if (Number(order.roundOff) !== 0) {
    line('Round Off', inrPlain(order.roundOff));
  }
  doc.setDrawColor(176, 141, 87);
  doc.line(rx, ry - 2.5, 196, ry - 2.5);
  ry += 2;
  line('Grand Total', inrPlain(order.grandTotal), true);
  line('Amount Paid', inrPlain(order.amountPaid));
  line('Balance Due', inrPlain(order.balanceDue), Number(order.balanceDue) > 0);

  // QR Code for verification
  try {
    const qrDataUrl = await QRCode.toDataURL(
      `INVOICE:${order.invoiceNumber}|TOTAL:${order.grandTotal}|DATE:${order.createdAt}`,
      { margin: 1, width: 120 }
    );
    doc.addImage(qrDataUrl, 'PNG', 14, finalY + 6, 28, 28);
    doc.setFontSize(7);
    doc.setTextColor(101, 96, 88);
    doc.text('Scan to verify invoice', 14, finalY + 38);
  } catch {
    // ignore QR errors
  }

  // Terms & Signature
  doc.setTextColor(23, 22, 20);
  doc.setFontSize(7.5);
  doc.setFont('helvetica', 'bold');
  doc.text('Terms & Conditions', 14, finalY + 50);
  doc.setFont('helvetica', 'normal');
  const termsLines = doc.splitTextToSize(settings?.termsText ?? 'Goods once sold can be exchanged within 7 days.', 105);
  doc.text(termsLines, 14, finalY + 55);

  doc.line(145, finalY + 62, 196, finalY + 62);
  doc.setFontSize(8);
  doc.text(`For ${name}`, 170.5, finalY + 67, { align: 'center' });
  doc.setFontSize(7);
  doc.text('Authorized Signatory', 170.5, finalY + 71, { align: 'center' });

  doc.save(`${order.invoiceNumber}.pdf`);
}
