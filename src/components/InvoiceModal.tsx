import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Download, Printer, Share2, X } from 'lucide-react';
import type { Order, StoreSettings } from '../types.ts';
import { formatDateTime, formatINR } from '../lib/format.ts';
import { generateInvoicePDF } from '../lib/invoice-pdf.ts';

interface Props {
  order: Order;
  settings: StoreSettings | null;
  onClose: () => void;
}

type FormatMode = 'A4' | '80MM' | '58MM';

export default function InvoiceModal({ order, settings, onClose }: Props) {
  const [mode, setMode] = useState<FormatMode>('A4');
  const [qrUrl, setQrUrl] = useState<string>('');
  const [downloading, setDownloading] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    QRCode.toDataURL(
      `INV:${order.invoiceNumber}|ORD:${order.orderNumber}|AMT:${order.grandTotal}`,
      { margin: 1, width: 120 }
    )
      .then(setQrUrl)
      .catch(() => setQrUrl(''));
  }, [order.invoiceNumber, order.orderNumber, order.grandTotal]);

  const handleDownload = async () => {
    setDownloading(true);
    try {
      await generateInvoicePDF(order, settings);
    } finally {
      setDownloading(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  const handleShare = async () => {
    const storeName = settings?.boutiqueName ?? 'Zari & Ivory';
    const summary = [
      `${storeName} — ${order.isGstInvoice ? 'Tax Invoice' : 'Retail Receipt'}`,
      `Invoice: ${order.invoiceNumber} · Order: ${order.orderNumber}`,
      `Customer: ${order.customerNameSnapshot}`,
      `Date: ${formatDateTime(order.createdAt)}`,
      `Total: ${formatINR(order.grandTotal)} · Paid: ${formatINR(order.amountPaid)}${Number(order.balanceDue) > 0 ? ` · Balance Due: ${formatINR(order.balanceDue)}` : ''}`,
    ].join('\n');
    try {
      await navigator.clipboard.writeText(summary);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      // clipboard blocked in restricted iframes
    }
  };

  const name = settings?.boutiqueName ?? 'Zari & Ivory';
  const addressLine = `${settings?.address ?? '42, 100 Feet Road, Indiranagar'}, ${settings?.city ?? 'Bengaluru'}, ${settings?.state ?? 'Karnataka'} - ${settings?.pincode ?? '560038'}`;
  const isThermal = mode !== 'A4';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-[#E6E0D6] bg-white text-[#171614] shadow-2xl dark:border-[#2C2924] dark:bg-[#171512] dark:text-[#F4F1EB]">
        {/* Toolbar */}
        <div className="no-print flex flex-wrap items-center justify-between gap-3 border-b border-[#E6E0D6] bg-[#FAF8F4] px-5 py-3 dark:border-[#2C2924] dark:bg-[#1F1C18]">
          <div className="flex items-center gap-3">
            <span className="font-mono text-sm font-medium">{order.invoiceNumber}</span>
            <span className="text-[#8E877B]">·</span>
            <div className="flex items-center gap-1 rounded-lg bg-[#EDE8DE] p-1 dark:bg-[#2A2621]">
              {(['A4', '80MM', '58MM'] as FormatMode[]).map((m) => (
                <button
                  key={m}
                  onClick={() => setMode(m)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                    mode === m
                      ? 'bg-white text-[#171614] shadow-xs dark:bg-[#171512] dark:text-[#F4F1EB]'
                      : 'text-[#656058] hover:text-[#171614] dark:text-[#ADA599]'
                  }`}
                >
                  {m === 'A4' ? 'A4 Tax Invoice' : m === '80MM' ? '80mm Thermal' : '58mm Thermal'}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleShare}
              className="flex items-center gap-1.5 rounded-lg border border-[#D7CFC1] bg-white px-3 py-1.5 text-xs font-medium text-[#171614] transition-colors hover:bg-[#F3EFE8] dark:border-[#3A352E] dark:bg-[#25221D] dark:text-[#F4F1EB]"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-[#2F6F4E]" /> : <Share2 className="h-3.5 w-3.5" />}
              {copied ? 'Copied!' : 'Share'}
            </button>
            <button
              onClick={handlePrint}
              className="flex items-center gap-1.5 rounded-lg border border-[#D7CFC1] bg-white px-3 py-1.5 text-xs font-medium text-[#171614] transition-colors hover:bg-[#F3EFE8] dark:border-[#3A352E] dark:bg-[#25221D] dark:text-[#F4F1EB]"
            >
              <Printer className="h-3.5 w-3.5" />
              Print
            </button>
            <button
              onClick={handleDownload}
              disabled={downloading}
              className="flex items-center gap-1.5 rounded-lg bg-[#171614] px-3.5 py-1.5 text-xs font-medium text-[#FAF8F4] transition-colors hover:bg-[#2E2B26] disabled:opacity-60 dark:bg-[#D9C5A0] dark:text-[#171614]"
            >
              <Download className="h-3.5 w-3.5" />
              {downloading ? 'Preparing...' : 'Download PDF'}
            </button>
            <button
              onClick={onClose}
              aria-label="Close invoice"
              className="rounded-lg p-1.5 text-[#656058] hover:bg-[#EDE8DE] dark:text-[#ADA599] dark:hover:bg-[#2A2621]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Printable Document */}
        <div className="overflow-y-auto bg-[#EDE8DE]/40 p-6 dark:bg-[#11100E]">
          {isThermal ? (
            <div
              className={`mx-auto bg-white p-4 font-mono text-[11px] leading-snug text-black shadow-sm ${
                mode === '80MM' ? 'print-receipt-80 max-w-[302px]' : 'print-receipt-58 max-w-[220px]'
              }`}
            >
              <div className="border-b border-dashed border-neutral-400 pb-2 text-center">
                <p className="font-display text-xl font-semibold tracking-tight">{name}</p>
                <p className="text-[10px]">{settings?.city ?? 'Bengaluru'} · {settings?.phone ?? '+91 80 4123 8900'}</p>
                {order.isGstInvoice && <p className="text-[10px]">GSTIN: {settings?.gstin ?? '29AAACZ1234F1Z5'}</p>}
                <p className="mt-1 text-[10px] font-semibold">
                  {order.isGstInvoice ? 'TAX INVOICE' : 'RETAIL RECEIPT'}
                </p>
              </div>
              <div className="border-b border-dashed border-neutral-400 py-2 text-[10px]">
                <div className="flex justify-between">
                  <span>Inv: {order.invoiceNumber}</span>
                  <span>{order.source}</span>
                </div>
                <div>{formatDateTime(order.createdAt)}</div>
                <div>Cust: {order.customerNameSnapshot}</div>
              </div>
              <div className="border-b border-dashed border-neutral-400 py-2">
                {(order.items ?? []).map((it) => (
                  <div key={it.id} className="mb-1.5">
                    <div className="font-semibold">{it.productName}</div>
                    <div className="flex justify-between text-[10px]">
                      <span>{it.size}/{it.color} × {it.quantity}</span>
                      <span className="tabular-nums">{formatINR(it.lineTotal)}</span>
                    </div>
                  </div>
                ))}
              </div>
              <div className="space-y-0.5 border-b border-dashed border-neutral-400 py-2 text-[10px]">
                <div className="flex justify-between"><span>Taxable</span><span>{formatINR(order.taxableAmount)}</span></div>
                {order.isGstInvoice && !order.isInterstate && (
                  <>
                    <div className="flex justify-between"><span>CGST</span><span>{formatINR(order.cgstAmount)}</span></div>
                    <div className="flex justify-between"><span>SGST</span><span>{formatINR(order.sgstAmount)}</span></div>
                  </>
                )}
                {order.isGstInvoice && order.isInterstate && (
                  <div className="flex justify-between"><span>IGST</span><span>{formatINR(order.igstAmount)}</span></div>
                )}
                <div className="flex justify-between pt-1 text-xs font-bold">
                  <span>TOTAL</span>
                  <span>{formatINR(order.grandTotal)}</span>
                </div>
                <div className="flex justify-between"><span>Paid ({order.paymentMethod})</span><span>{formatINR(order.amountPaid)}</span></div>
                {Number(order.balanceDue) > 0 && (
                  <div className="flex justify-between font-bold"><span>Balance Due</span><span>{formatINR(order.balanceDue)}</span></div>
                )}
              </div>
              {qrUrl && (
                <div className="mt-3 flex flex-col items-center">
                  <img src={qrUrl} alt="Invoice verification QR" className="h-20 w-20" />
                  <span className="mt-1 text-[9px] text-neutral-600">Thank you for visiting {name}</span>
                </div>
              )}
            </div>
          ) : (
            <div className="print-invoice-a4 mx-auto max-w-[794px] rounded-sm border border-[#E6E0D6] bg-white p-8 text-[#171614] shadow-sm">
              {/* A4 Header */}
              <div className="flex items-start justify-between border-b border-[#171614] pb-6">
                <div>
                  <h2 className="font-display text-4xl font-semibold tracking-tight">{name}</h2>
                  <p className="mt-1 text-xs text-[#656058]">{settings?.tagline}</p>
                  <p className="mt-2 max-w-sm text-xs text-[#4A4640]">{addressLine}</p>
                  <p className="mt-0.5 text-xs text-[#4A4640]">
                    {settings?.phone} · {settings?.email}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-lg font-semibold tracking-wide">
                    {order.isGstInvoice ? 'Tax Invoice' : 'Retail Invoice'}
                  </p>
                  <p className="mt-1 font-mono text-sm font-medium">{order.invoiceNumber}</p>
                  <p className="mt-2 text-xs text-[#4A4640]">GSTIN: {settings?.gstin ?? '29AAACZ1234F1Z5'}</p>
                  <p className="text-xs text-[#4A4640]">PAN: {settings?.panNumber ?? 'AAACZ1234F'}</p>
                </div>
              </div>

              {/* Meta */}
              <div className="grid grid-cols-2 gap-6 py-6 text-xs">
                <div>
                  <p className="font-semibold text-[#656058]">Billed To</p>
                  <p className="mt-1 text-sm font-semibold">{order.customerNameSnapshot}</p>
                  {order.customerPhoneSnapshot && <p className="mt-0.5">{order.customerPhoneSnapshot}</p>}
                  {order.customerEmailSnapshot && <p>{order.customerEmailSnapshot}</p>}
                  {order.customerGstinSnapshot && <p className="font-mono">GSTIN: {order.customerGstinSnapshot}</p>}
                  {order.shippingAddressJson && (
                    <p className="mt-1 text-[#4A4640]">
                      {order.shippingAddressJson['line1']}, {order.shippingAddressJson['city']}, {order.shippingAddressJson['state']} {order.shippingAddressJson['pincode']}
                    </p>
                  )}
                </div>
                <div className="space-y-1 text-right">
                  <p><span className="text-[#656058]">Order No:</span> <span className="font-mono">{order.orderNumber}</span></p>
                  <p><span className="text-[#656058]">Date:</span> {formatDateTime(order.createdAt)}</p>
                  <p><span className="text-[#656058]">Place of Supply:</span> {order.placeOfSupply}</p>
                  <p><span className="text-[#656058]">Channel:</span> {order.source} · {order.paymentMethod}</p>
                  <p><span className="text-[#656058]">Payment Status:</span> <span className="font-semibold">{order.paymentStatus}</span></p>
                </div>
              </div>

              {/* Table */}
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="border-y border-[#171614] bg-[#FAF8F4] text-left">
                    <th className="px-2 py-2.5 font-semibold">#</th>
                    <th className="px-2 py-2.5 font-semibold">Item &amp; Variant</th>
                    <th className="px-2 py-2.5 text-center font-semibold">HSN</th>
                    <th className="px-2 py-2.5 text-center font-semibold">Qty</th>
                    <th className="px-2 py-2.5 text-right font-semibold">Rate</th>
                    <th className="px-2 py-2.5 text-right font-semibold">Discount</th>
                    <th className="px-2 py-2.5 text-center font-semibold">GST</th>
                    <th className="px-2 py-2.5 text-right font-semibold">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6E0D6]">
                  {(order.items ?? []).map((it, idx) => (
                    <tr key={it.id}>
                      <td className="px-2 py-3 tabular-nums text-[#656058]">{idx + 1}</td>
                      <td className="px-2 py-3">
                        <p className="font-medium">{it.productName}</p>
                        <p className="font-mono text-[10px] text-[#656058]">
                          {it.sku} · {it.size} · {it.color}
                        </p>
                      </td>
                      <td className="px-2 py-3 text-center font-mono text-[11px]">{it.hsnCode}</td>
                      <td className="px-2 py-3 text-center tabular-nums">{it.quantity}</td>
                      <td className="px-2 py-3 text-right tabular-nums">{formatINR(it.unitPrice)}</td>
                      <td className="px-2 py-3 text-right tabular-nums text-[#656058]">{formatINR(it.discountAmount)}</td>
                      <td className="px-2 py-3 text-center tabular-nums">{order.isGstInvoice ? `${Number(it.taxRate)}%` : '0%'}</td>
                      <td className="px-2 py-3 text-right font-medium tabular-nums">{formatINR(it.lineTotal)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {/* Summary & QR */}
              <div className="mt-6 flex items-end justify-between gap-8 border-t border-[#E6E0D6] pt-6">
                <div className="flex items-end gap-4">
                  {qrUrl && (
                    <div className="text-center">
                      <img src={qrUrl} alt="Verify invoice QR" className="h-24 w-24 border border-[#E6E0D6] p-1" />
                      <p className="mt-1 text-[10px] text-[#656058]">Scan to verify</p>
                    </div>
                  )}
                  <div className="max-w-xs text-[11px] text-[#4A4640]">
                    <p className="font-semibold text-[#171614]">Terms &amp; Conditions</p>
                    <p className="mt-1 leading-relaxed">{settings?.termsText}</p>
                  </div>
                </div>

                <div className="w-64 space-y-1.5 text-xs">
                  <div className="flex justify-between">
                    <span className="text-[#656058]">Subtotal</span>
                    <span className="tabular-nums">{formatINR(order.subtotal)}</span>
                  </div>
                  {Number(order.itemDiscountTotal) + Number(order.billDiscountAmount) > 0 && (
                    <div className="flex justify-between text-[#8C4A4B]">
                      <span>Discounts</span>
                      <span className="tabular-nums">− {formatINR(Number(order.itemDiscountTotal) + Number(order.billDiscountAmount))}</span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span className="text-[#656058]">Taxable Value</span>
                    <span className="tabular-nums">{formatINR(order.taxableAmount)}</span>
                  </div>
                  {order.isGstInvoice && !order.isInterstate && (
                    <>
                      <div className="flex justify-between"><span className="text-[#656058]">CGST</span><span className="tabular-nums">{formatINR(order.cgstAmount)}</span></div>
                      <div className="flex justify-between"><span className="text-[#656058]">SGST</span><span className="tabular-nums">{formatINR(order.sgstAmount)}</span></div>
                    </>
                  )}
                  {order.isGstInvoice && order.isInterstate && (
                    <div className="flex justify-between"><span className="text-[#656058]">IGST</span><span className="tabular-nums">{formatINR(order.igstAmount)}</span></div>
                  )}
                  {Number(order.shippingCharge) > 0 && (
                    <div className="flex justify-between"><span className="text-[#656058]">Shipping</span><span className="tabular-nums">{formatINR(order.shippingCharge)}</span></div>
                  )}
                  {Number(order.roundOff) !== 0 && (
                    <div className="flex justify-between"><span className="text-[#656058]">Round Off</span><span className="tabular-nums">{formatINR(order.roundOff)}</span></div>
                  )}
                  <div className="flex justify-between border-t border-[#171614] pt-2 text-sm font-semibold">
                    <span>Grand Total</span>
                    <span className="tabular-nums">{formatINR(order.grandTotal)}</span>
                  </div>
                  <div className="flex justify-between text-[#4A4640]">
                    <span>Amount Paid</span>
                    <span className="tabular-nums">{formatINR(order.amountPaid)}</span>
                  </div>
                  {Number(order.balanceDue) > 0 && (
                    <div className="flex justify-between font-semibold text-[#A13E3F]">
                      <span>Balance Due</span>
                      <span className="tabular-nums">{formatINR(order.balanceDue)}</span>
                    </div>
                  )}
                </div>
              </div>

              <div className="mt-10 flex justify-end">
                <div className="w-48 border-t border-[#171614] pt-2 text-center text-xs">
                  <p className="font-medium">For {name}</p>
                  <p className="text-[10px] text-[#656058]">Authorized Signatory</p>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
