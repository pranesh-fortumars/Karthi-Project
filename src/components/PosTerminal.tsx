import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Barcode,
  CreditCard,
  Minus,
  Plus,
  Search,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import type {
  Branch,
  Category,
  Customer,
  Order,
  Product,
  ProductVariant,
  StoreSettings,
} from '../types.ts';
import { formatINR, INDIAN_STATES, round2 } from '../lib/format.ts';
import { authFetch } from '../lib/firebase.ts';

interface PosLine {
  productId: number;
  variantId: number;
  productName: string;
  sku: string;
  barcode: string;
  hsnCode: string;
  size: string;
  color: string;
  unitPrice: number;
  taxRate: number;
  quantity: number;
  discountAmount: number;
  maxStock: number;
}

interface PaymentLine {
  method: 'CASH' | 'UPI' | 'CREDIT_CARD' | 'DEBIT_CARD' | 'BANK_TRANSFER';
  amount: string;
  referenceNo: string;
}

interface Props {
  products: Product[];
  categories: Category[];
  settings: StoreSettings | null;
  branches: Branch[];
  onBillCompleted: (order: Order) => void;
  onRefreshData: () => void;
}

export default function PosTerminal({
  products,
  categories,
  settings,
  branches,
  onBillCompleted,
  onRefreshData,
}: Props) {
  const [search, setSearch] = useState('');
  const [barcodeInput, setBarcodeInput] = useState('');
  const [catFilter, setCatFilter] = useState('all');
  const [lines, setLines] = useState<PosLine[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState<number | ''>('');
  const [walkInName, setWalkInName] = useState('Walk-in Customer');
  const [walkInPhone, setWalkInPhone] = useState('');
  const [custGstin, setCustGstin] = useState('');
  const [branchId, setBranchId] = useState<number>(branches[0]?.id ?? 0);
  const [isGst, setIsGst] = useState(settings?.enableGstBilling ?? true);
  const [stateCode, setStateCode] = useState(settings?.stateCode ?? '29');
  const [billDiscount, setBillDiscount] = useState('0');
  const [notes, setNotes] = useState('');
  const [payLines, setPayLines] = useState<PaymentLine[]>([
    { method: 'UPI', amount: '', referenceNo: '' },
  ]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [showNewCust, setShowNewCust] = useState(false);
  const [newCust, setNewCust] = useState({ name: '', phone: '', email: '', gstin: '' });
  const [variantPicker, setVariantPicker] = useState<Product | null>(null);
  const barcodeRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    authFetch('/api/admin/customers')
      .then((r) => r.json())
      .then((d) => setCustomers(d.customers ?? []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!branchId && branches[0]) setBranchId(branches[0].id);
  }, [branches, branchId]);

  // Flat barcode map for instant scanner lookup
  const variantLookup = useMemo(() => {
    const map = new Map<string, { product: Product; variant: ProductVariant }>();
    for (const p of products) {
      for (const v of p.variants) {
        map.set(v.barcode.toUpperCase(), { product: p, variant: v });
        map.set(v.sku.toUpperCase(), { product: p, variant: v });
      }
    }
    return map;
  }, [products]);

  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      if (catFilter !== 'all' && p.categorySlug !== catFilter) return false;
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.barcode.toLowerCase().includes(q) ||
        p.variants.some((v) => v.sku.toLowerCase().includes(q) || v.barcode.toLowerCase().includes(q))
      );
    });
  }, [products, catFilter, search]);

  const addVariant = (p: Product, v: ProductVariant) => {
    setError('');
    if (v.stockQty <= 0) {
      setError(`${p.name} (${v.size} / ${v.color}) is out of stock.`);
      return;
    }
    setLines((prev) => {
      const idx = prev.findIndex((l) => l.variantId === v.id);
      if (idx >= 0) {
        const next = [...prev];
        if (next[idx].quantity >= v.stockQty) {
          setError(`Maximum available stock (${v.stockQty}) reached for ${v.sku}.`);
          return prev;
        }
        next[idx] = { ...next[idx], quantity: next[idx].quantity + 1 };
        return next;
      }
      return [
        ...prev,
        {
          productId: p.id,
          variantId: v.id,
          productName: p.name,
          sku: v.sku,
          barcode: v.barcode,
          hsnCode: p.hsnCode,
          size: v.size,
          color: v.color,
          unitPrice: Number(v.priceOverride ?? p.discountPrice ?? p.price),
          taxRate: Number(p.taxRate ?? 12),
          quantity: 1,
          discountAmount: 0,
          maxStock: v.stockQty,
        },
      ];
    });
  };

  const handleBarcodeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const code = barcodeInput.trim().toUpperCase();
    if (!code) return;
    const hit = variantLookup.get(code);
    if (!hit) {
      setError(`No product found for barcode or SKU "${code}".`);
    } else {
      addVariant(hit.product, hit.variant);
      setBarcodeInput('');
    }
    barcodeRef.current?.focus();
  };

  // Calculations
  const storeStateCode = settings?.stateCode ?? '29';
  const isInterstate = isGst && stateCode !== storeStateCode;

  const totals = useMemo(() => {
    const subtotal = round2(lines.reduce((acc, l) => acc + l.unitPrice * l.quantity, 0));
    const itemDisc = round2(lines.reduce((acc, l) => acc + Math.min(l.discountAmount, l.unitPrice * l.quantity), 0));
    const afterItem = Math.max(0, round2(subtotal - itemDisc));
    const billDisc = round2(Math.min(Number(billDiscount || 0), afterItem));

    let taxable = 0;
    let cgst = 0;
    let sgst = 0;
    let igst = 0;
    let taxTotal = 0;

    for (const l of lines) {
      const gross = round2(l.unitPrice * l.quantity);
      const netBeforeBill = Math.max(0, gross - Math.min(l.discountAmount, gross));
      const billShare = afterItem > 0 ? round2((netBeforeBill / afterItem) * billDisc) : 0;
      const lineTaxable = Math.max(0, round2(netBeforeBill - billShare));
      const rate = isGst ? l.taxRate : 0;
      const lineTax = round2(lineTaxable * (rate / 100));
      taxable = round2(taxable + lineTaxable);
      if (isInterstate) {
        igst = round2(igst + lineTax);
      } else {
        const c = round2(lineTax / 2);
        cgst = round2(cgst + c);
        sgst = round2(sgst + round2(lineTax - c));
      }
      taxTotal = round2(taxTotal + lineTax);
    }

    const raw = round2(taxable + taxTotal);
    const grandTotal = Math.round(raw);
    const roundOff = round2(grandTotal - raw);
    return { subtotal, itemDisc, billDisc, taxable, cgst, sgst, igst, taxTotal, roundOff, grandTotal };
  }, [lines, billDiscount, isGst, isInterstate]);

  const enteredPaymentTotal = round2(
    payLines.reduce((acc, p) => acc + (p.amount === '' ? 0 : Number(p.amount) || 0), 0)
  );

  const selectedCustomer = customers.find((c) => c.id === selectedCustomerId);

  const handleQuickAddCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await authFetch('/api/admin/customers', {
      method: 'POST',
      body: JSON.stringify(newCust),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error ?? 'Could not add customer.');
      return;
    }
    setCustomers((prev) => [data.customer, ...prev]);
    setSelectedCustomerId(data.customer.id);
    setWalkInName(data.customer.name);
    setWalkInPhone(data.customer.phone);
    setCustGstin(data.customer.gstin ?? '');
    setShowNewCust(false);
    setNewCust({ name: '', phone: '', email: '', gstin: '' });
  };

  const handleGenerateBill = async () => {
    if (lines.length === 0) {
      setError('Add at least one item to generate an invoice.');
      return;
    }
    setError('');
    setBusy(true);
    try {
      const stateName = INDIAN_STATES.find((s) => s.code === stateCode)?.name ?? 'Karnataka';
      // If first payment amount blank, assume full payment via that method
      const finalPayments =
        payLines.length === 1 && payLines[0].amount === ''
          ? [{ method: payLines[0].method, amount: totals.grandTotal, referenceNo: payLines[0].referenceNo }]
          : payLines
              .filter((p) => Number(p.amount) > 0)
              .map((p) => ({ method: p.method, amount: Number(p.amount), referenceNo: p.referenceNo }));

      const res = await authFetch('/api/admin/pos/bills', {
        method: 'POST',
        body: JSON.stringify({
          branchId: branchId || null,
          customerId: selectedCustomerId || null,
          customerName: selectedCustomer?.name ?? (walkInName.trim() || 'Walk-in Customer'),
          customerPhone: selectedCustomer?.phone ?? (walkInPhone.trim() || null),
          customerEmail: selectedCustomer?.email ?? null,
          customerGstin: selectedCustomer?.gstin ?? (custGstin.trim() || null),
          placeOfSupplyStateCode: stateCode,
          placeOfSupplyStateName: stateName,
          isGstInvoice: isGst,
          billDiscountAmount: totals.billDisc,
          items: lines.map((l) => ({
            variantId: l.variantId,
            quantity: l.quantity,
            unitPrice: l.unitPrice,
            discountAmount: l.discountAmount,
            taxRate: l.taxRate,
          })),
          payments: finalPayments,
          notes: notes || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? 'Failed to create bill.');
        return;
      }
      setLines([]);
      setBillDiscount('0');
      setNotes('');
      setPayLines([{ method: 'UPI', amount: '', referenceNo: '' }]);
      onRefreshData();
      onBillCompleted(data.order);
    } catch {
      setError('Network error while creating bill.');
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'F2') {
        e.preventDefault();
        barcodeRef.current?.focus();
      } else if (e.key === 'F8') {
        e.preventDefault();
        if (!busy && lines.length > 0) {
          void handleGenerateBill();
        }
      } else if (e.key === 'Escape') {
        setVariantPicker(null);
        setShowNewCust(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  return (
    <div className="grid min-h-[calc(100vh-110px)] grid-cols-1 gap-5 lg:grid-cols-12">
      {/* Left: Catalog & Barcode Scanner */}
      <div className="flex flex-col rounded-xl border border-[#E6E0D6] bg-white p-4 dark:border-[#2C2924] dark:bg-[#171512] lg:col-span-7">
        <div className="flex flex-wrap items-center gap-3 pb-3">
          <form onSubmit={handleBarcodeSubmit} className="relative flex-1 min-w-[200px]">
            <Barcode className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#B08D57]" />
            <input
              ref={barcodeRef}
              value={barcodeInput}
              onChange={(e) => setBarcodeInput(e.target.value)}
              placeholder="Scan barcode or type SKU + Enter"
              className="w-full rounded-lg border border-[#D7CFC1] bg-[#FAF8F4] py-2.5 pl-9 pr-3 font-mono text-xs outline-none focus:border-[#B08D57] dark:border-[#34302A] dark:bg-[#11100E]"
            />
          </form>
          <div className="relative flex-1 min-w-[180px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#8E877B]" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search garment name..."
              className="w-full rounded-lg border border-[#D7CFC1] bg-white py-2.5 pl-9 pr-3 text-xs outline-none focus:border-[#B08D57] dark:border-[#34302A] dark:bg-[#1F1C18]"
            />
          </div>
          {branches.length > 0 && (
            <select
              value={branchId}
              onChange={(e) => setBranchId(Number(e.target.value))}
              className="rounded-lg border border-[#D7CFC1] bg-white px-2.5 py-2.5 text-xs dark:border-[#34302A] dark:bg-[#1F1C18]"
            >
              {branches.map((b) => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
            </select>
          )}
        </div>

        <div className="flex gap-2 overflow-x-auto pb-3">
          <button
            onClick={() => setCatFilter('all')}
            className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium ${
              catFilter === 'all'
                ? 'bg-[#171614] text-[#FAF8F4] dark:bg-[#D9C5A0] dark:text-[#171614]'
                : 'bg-[#F3EFE8] text-[#656058] dark:bg-[#221F1B] dark:text-[#ADA599]'
            }`}
          >
            All
          </button>
          {categories.map((c) => (
            <button
              key={c.id}
              onClick={() => setCatFilter(c.slug)}
              className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium ${
                catFilter === c.slug
                  ? 'bg-[#171614] text-[#FAF8F4] dark:bg-[#D9C5A0] dark:text-[#171614]'
                  : 'bg-[#F3EFE8] text-[#656058] dark:bg-[#221F1B] dark:text-[#ADA599]'
              }`}
            >
              {c.name}
            </button>
          ))}
        </div>

        <div className="grid flex-1 grid-cols-2 gap-3 overflow-y-auto pr-1 sm:grid-cols-3">
          {filteredProducts.map((p) => {
            const totalStock = p.variants.reduce((a, v) => a + Math.max(0, v.stockQty), 0);
            const price = Number(p.discountPrice ?? p.price);
            return (
              <button
                key={p.id}
                onClick={() => {
                  if (p.variants.length === 1) addVariant(p, p.variants[0]);
                  else setVariantPicker(p);
                }}
                className="group flex flex-col overflow-hidden rounded-lg border border-[#E6E0D6] bg-[#FAF8F4] text-left transition-colors hover:border-[#B08D57] dark:border-[#2C2924] dark:bg-[#1E1B17]"
              >
                <div className="aspect-[4/3] w-full overflow-hidden bg-[#ECE7DD]">
                  {p.imageUrl && (
                    <img
                      src={p.imageUrl}
                      alt={p.name}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover transition-transform group-hover:scale-105"
                    />
                  )}
                </div>
                <div className="flex flex-1 flex-col justify-between p-2.5">
                  <div>
                    <p className="line-clamp-2 text-xs font-medium leading-snug">{p.name}</p>
                    <p className="mt-0.5 font-mono text-[10px] text-[#656058]">{p.sku}</p>
                  </div>
                  <div className="mt-2 flex items-center justify-between text-xs tabular-nums">
                    <span className="font-semibold">{formatINR(price)}</span>
                    <span className={`text-[10px] ${totalStock <= 3 ? 'text-[#A13E3F]' : 'text-[#656058]'}`}>
                      {totalStock} qty
                    </span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Right: Current Bill Cart & Checkout */}
      <div className="flex flex-col rounded-xl border border-[#E6E0D6] bg-white p-4 dark:border-[#2C2924] dark:bg-[#171512] lg:col-span-5">
        <div className="flex items-center justify-between border-b border-[#E6E0D6] pb-3 dark:border-[#2C2924]">
          <div>
            <h3 className="text-sm font-semibold">POS Billing Counter</h3>
            <p className="text-[11px] text-[#656058]">Next Invoice · {settings?.invoicePrefix ?? 'ZI'}-{settings?.nextInvoiceSeq ?? '—'} · F2 Scan · F8 Bill</p>
          </div>
          <label className="flex cursor-pointer items-center gap-2 text-xs font-medium">
            <input
              type="checkbox"
              checked={isGst}
              onChange={(e) => setIsGst(e.target.checked)}
              className="accent-[#171614]"
            />
            GST Bill
          </label>
        </div>

        {/* Customer Selector */}
        <div className="mt-3 space-y-2 border-b border-[#E6E0D6] pb-3 dark:border-[#2C2924]">
          <div className="flex items-center gap-2">
            <select
              value={selectedCustomerId}
              onChange={(e) => {
                const id = e.target.value ? Number(e.target.value) : '';
                setSelectedCustomerId(id);
                const c = customers.find((x) => x.id === id);
                if (c) {
                  setWalkInName(c.name);
                  setWalkInPhone(c.phone);
                  setCustGstin(c.gstin ?? '');
                  if (c.stateCode) setStateCode(c.stateCode);
                }
              }}
              className="flex-1 rounded-lg border border-[#D7CFC1] bg-[#FAF8F4] px-2.5 py-2 text-xs dark:border-[#34302A] dark:bg-[#11100E]"
            >
              <option value="">Walk-in Customer</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.phone})
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setShowNewCust(true)}
              className="flex items-center gap-1 rounded-lg border border-[#D7CFC1] px-2.5 py-2 text-xs font-medium hover:bg-[#F3EFE8] dark:border-[#34302A]"
            >
              <UserPlus className="h-3.5 w-3.5" />
              New
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input
              value={walkInName}
              onChange={(e) => setWalkInName(e.target.value)}
              placeholder="Customer name"
              className="rounded border border-[#E6E0D6] bg-white px-2.5 py-1.5 text-xs dark:border-[#34302A] dark:bg-[#1F1C18]"
            />
            <select
              value={stateCode}
              onChange={(e) => setStateCode(e.target.value)}
              className="rounded border border-[#E6E0D6] bg-white px-2 py-1.5 text-xs dark:border-[#34302A] dark:bg-[#1F1C18]"
            >
              {INDIAN_STATES.map((s) => (
                <option key={s.code} value={s.code}>
                  {s.name} ({s.code})
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Cart Lines */}
        <div className="my-3 flex-1 space-y-2 overflow-y-auto pr-1 min-h-[160px] max-h-[260px]">
          {lines.length === 0 ? (
            <div className="flex h-full items-center justify-center rounded-lg border border-dashed border-[#DCD4C6] py-10 text-xs text-[#8E877B] dark:border-[#2E2A25]">
              Scan barcode or tap a garment to begin billing
            </div>
          ) : (
            lines.map((l) => (
              <div key={l.variantId} className="rounded-lg border border-[#E6E0D6] bg-[#FAF8F4] p-2.5 text-xs dark:border-[#2C2924] dark:bg-[#1E1B17]">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-medium leading-tight">{l.productName}</p>
                    <p className="font-mono text-[10px] text-[#656058]">
                      {l.size} · {l.color} · {l.sku} · GST {isGst ? l.taxRate : 0}%
                    </p>
                  </div>
                  <button
                    onClick={() => setLines((prev) => prev.filter((x) => x.variantId !== l.variantId))}
                    className="text-[#8E877B] hover:text-[#A13E3F]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="mt-2 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1 rounded border border-[#D7CFC1] bg-white dark:border-[#34302A] dark:bg-[#171512]">
                    <button
                      onClick={() =>
                        setLines((prev) =>
                          prev
                            .map((x) => (x.variantId === l.variantId ? { ...x, quantity: x.quantity - 1 } : x))
                            .filter((x) => x.quantity > 0)
                        )
                      }
                      className="px-1.5 py-1"
                    >
                      <Minus className="h-3 w-3" />
                    </button>
                    <span className="w-6 text-center tabular-nums">{l.quantity}</span>
                    <button
                      onClick={() =>
                        setLines((prev) =>
                          prev.map((x) =>
                            x.variantId === l.variantId
                              ? { ...x, quantity: Math.min(x.maxStock, x.quantity + 1) }
                              : x
                          )
                        )
                      }
                      className="px-1.5 py-1"
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                  </div>
                  <input
                    type="number"
                    min={0}
                    value={l.discountAmount || ''}
                    onChange={(e) => {
                      const val = Math.max(0, Number(e.target.value) || 0);
                      setLines((prev) =>
                        prev.map((x) => (x.variantId === l.variantId ? { ...x, discountAmount: val } : x))
                      );
                    }}
                    placeholder="Disc ₹"
                    className="w-20 rounded border border-[#D7CFC1] bg-white px-2 py-1 text-right text-[11px] tabular-nums dark:border-[#34302A] dark:bg-[#171512]"
                  />
                  <span className="w-20 text-right font-semibold tabular-nums">
                    {formatINR(l.unitPrice * l.quantity - l.discountAmount)}
                  </span>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Bill Summary */}
        <div className="space-y-1.5 border-t border-[#E6E0D6] pt-3 text-xs dark:border-[#2C2924]">
          <div className="flex items-center justify-between">
            <span className="text-[#656058]">Bill Discount (₹)</span>
            <input
              type="number"
              min={0}
              value={billDiscount}
              onChange={(e) => setBillDiscount(e.target.value)}
              className="w-24 rounded border border-[#D7CFC1] bg-white px-2 py-1 text-right text-xs tabular-nums dark:border-[#34302A] dark:bg-[#1F1C18]"
            />
          </div>
          <div className="flex justify-between"><span className="text-[#656058]">Taxable Value</span><span className="tabular-nums">{formatINR(totals.taxable)}</span></div>
          {isGst && !isInterstate && (
            <div className="flex justify-between text-[#656058]">
              <span>CGST + SGST</span>
              <span className="tabular-nums">{formatINR(totals.cgst)} + {formatINR(totals.sgst)}</span>
            </div>
          )}
          {isGst && isInterstate && (
            <div className="flex justify-between text-[#656058]">
              <span>IGST</span>
              <span className="tabular-nums">{formatINR(totals.igst)}</span>
            </div>
          )}
          <div className="flex justify-between border-t border-[#171614] pt-2 text-base font-semibold dark:border-[#D9C5A0]">
            <span>Grand Total</span>
            <span className="tabular-nums">{formatINR(totals.grandTotal)}</span>
          </div>
        </div>

        {/* Payment Split */}
        <div className="mt-3 space-y-2 border-t border-[#E6E0D6] pt-3 dark:border-[#2C2924]">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium flex items-center gap-1.5"><CreditCard className="h-3.5 w-3.5" /> Payment Mode</span>
            <button
              type="button"
              onClick={() => setPayLines((prev) => [...prev, { method: 'CASH', amount: '', referenceNo: '' }])}
              className="text-[11px] font-medium text-[#B08D57] underline"
            >
              + Split Payment
            </button>
          </div>
          {payLines.map((pl, idx) => (
            <div key={idx} className="flex items-center gap-2">
              <select
                value={pl.method}
                onChange={(e) => {
                  const val = e.target.value as PaymentLine['method'];
                  setPayLines((prev) => prev.map((x, i) => (i === idx ? { ...x, method: val } : x)));
                }}
                className="rounded border border-[#D7CFC1] bg-white px-2 py-1.5 text-xs dark:border-[#34302A] dark:bg-[#1F1C18]"
              >
                <option value="UPI">UPI</option>
                <option value="CASH">Cash</option>
                <option value="CREDIT_CARD">Credit Card</option>
                <option value="DEBIT_CARD">Debit Card</option>
                <option value="BANK_TRANSFER">Bank Transfer</option>
              </select>
              <input
                type="number"
                min={0}
                value={pl.amount}
                onChange={(e) =>
                  setPayLines((prev) => prev.map((x, i) => (i === idx ? { ...x, amount: e.target.value } : x)))
                }
                placeholder={payLines.length === 1 ? `${totals.grandTotal} (Full)` : 'Amount ₹'}
                className="flex-1 rounded border border-[#D7CFC1] bg-white px-2 py-1.5 text-right text-xs tabular-nums dark:border-[#34302A] dark:bg-[#1F1C18]"
              />
              {payLines.length > 1 && (
                <button
                  onClick={() => setPayLines((prev) => prev.filter((_, i) => i !== idx))}
                  className="text-[#8E877B] hover:text-[#A13E3F]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          ))}
          {payLines.length > 1 && (
            <p className="text-[11px] text-[#656058] tabular-nums">
              Entered: {formatINR(enteredPaymentTotal)} · Balance Due: {formatINR(Math.max(0, totals.grandTotal - enteredPaymentTotal))}
            </p>
          )}
        </div>

        {error && (
          <div className="mt-3 rounded-lg border border-[#A13E3F]/40 bg-[#A13E3F]/10 p-2.5 text-xs text-[#A13E3F]">
            {error}
          </div>
        )}

        <button
          onClick={handleGenerateBill}
          disabled={busy || lines.length === 0}
          className="mt-4 w-full rounded-lg bg-[#171614] py-3.5 text-xs font-semibold tracking-wider text-[#FAF8F4] transition-colors hover:bg-[#2E2B26] disabled:opacity-50 dark:bg-[#D9C5A0] dark:text-[#171614]"
        >
          {busy ? 'Generating Invoice...' : `Generate Invoice · ${formatINR(totals.grandTotal)}`}
        </button>
      </div>

      {/* Variant Picker Modal */}
      {variantPicker && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-xl border border-[#E6E0D6] bg-white p-5 shadow-2xl dark:border-[#2C2924] dark:bg-[#171512]">
            <div className="mb-3 flex items-center justify-between">
              <h4 className="font-semibold text-sm">{variantPicker.name}</h4>
              <button onClick={() => setVariantPicker(null)}><X className="h-4 w-4" /></button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {variantPicker.variants.map((v) => (
                <button
                  key={v.id}
                  disabled={v.stockQty <= 0}
                  onClick={() => {
                    addVariant(variantPicker, v);
                    setVariantPicker(null);
                  }}
                  className="flex flex-col rounded-lg border border-[#DDD6C9] p-3 text-left text-xs hover:border-[#B08D57] disabled:opacity-40 dark:border-[#34302A]"
                >
                  <span className="font-medium">{v.size} · {v.color}</span>
                  <span className="font-mono text-[10px] text-[#656058]">{v.sku}</span>
                  <span className="mt-1 tabular-nums text-[11px] font-semibold">
                    Stock: {v.stockQty}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Quick Add Customer Modal */}
      {showNewCust && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <form
            onSubmit={handleQuickAddCustomer}
            className="w-full max-w-sm space-y-3 rounded-xl border border-[#E6E0D6] bg-white p-5 shadow-2xl dark:border-[#2C2924] dark:bg-[#171512]"
          >
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-semibold">Quick Register Customer</h4>
              <button type="button" onClick={() => setShowNewCust(false)}><X className="h-4 w-4" /></button>
            </div>
            <input required value={newCust.name} onChange={(e) => setNewCust({ ...newCust, name: e.target.value })} placeholder="Full name" className="w-full rounded border border-[#D7CFC1] px-3 py-2 text-xs dark:border-[#34302A] dark:bg-[#1F1C18]" />
            <input required value={newCust.phone} onChange={(e) => setNewCust({ ...newCust, phone: e.target.value })} placeholder="Mobile number" className="w-full rounded border border-[#D7CFC1] px-3 py-2 text-xs dark:border-[#34302A] dark:bg-[#1F1C18]" />
            <input type="email" value={newCust.email} onChange={(e) => setNewCust({ ...newCust, email: e.target.value })} placeholder="Email (optional)" className="w-full rounded border border-[#D7CFC1] px-3 py-2 text-xs dark:border-[#34302A] dark:bg-[#1F1C18]" />
            <input value={newCust.gstin} onChange={(e) => setNewCust({ ...newCust, gstin: e.target.value })} placeholder="GSTIN (optional)" className="w-full rounded border border-[#D7CFC1] px-3 py-2 text-xs uppercase dark:border-[#34302A] dark:bg-[#1F1C18]" />
            <button type="submit" className="w-full rounded-lg bg-[#171614] py-2.5 text-xs font-medium text-[#FAF8F4] dark:bg-[#D9C5A0] dark:text-[#171614]">
              Save &amp; Select Customer
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
