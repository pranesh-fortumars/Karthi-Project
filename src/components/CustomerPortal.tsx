import { useEffect, useState } from 'react';
import { Bell, CreditCard, FileText, Heart, LifeBuoy, MapPin, Package, RotateCcw, ShoppingBag, Star, Trash2, User } from 'lucide-react';
import type { CartItem, Order, Product, ReturnRecord, UserProfile } from '../types.ts';
import { formatDate, formatDateTime, formatINR } from '../lib/format.ts';
import { authFetch } from '../lib/firebase.ts';

interface Props {
  user: UserProfile;
  products: Product[];
  wishlistIds: number[];
  onToggleWishlist: (productId: number) => void;
  onAddToCart: (item: CartItem) => void;
  onOpenInvoice: (order: Order) => void;
  onUserUpdated: (user: UserProfile) => void;
  onBackToShop: () => void;
}

type Tab = 'profile' | 'orders' | 'payments' | 'addresses' | 'wishlist' | 'returns' | 'loyalty' | 'notifications' | 'support';

export default function CustomerPortal({
  user,
  products,
  wishlistIds,
  onToggleWishlist,
  onAddToCart,
  onOpenInvoice,
  onUserUpdated,
  onBackToShop,
}: Props) {
  const [tab, setTab] = useState<Tab>('profile');
  const [orders, setOrders] = useState<Order[]>([]);
  const [payments, setPayments] = useState<any[]>([]);
  const [returnsList, setReturnsList] = useState<ReturnRecord[]>([]);
  const [addresses, setAddresses] = useState<any[]>([]);
  const [notifs, setNotifs] = useState<any[]>([]);
  const [loyaltyTx, setLoyaltyTx] = useState<any[]>([]);
  const [tickets, setTickets] = useState<any[]>([]);
  const [msg, setMsg] = useState('');

  const [fullName, setFullName] = useState(user.fullName);
  const [phone, setPhone] = useState(user.phone ?? '');
  const [birthday, setBirthday] = useState(user.birthday ?? '');
  const [anniversary, setAnniversary] = useState(user.anniversary ?? '');

  const [newAddr, setNewAddr] = useState({ label: 'Home', recipientName: user.fullName, phone: user.phone ?? '', line1: '', city: 'Bengaluru', state: 'Karnataka', stateCode: '29', pincode: '' });
  const [retOrderId, setRetOrderId] = useState<number | null>(null);
  const [retReason, setRetReason] = useState('');
  const [retType, setRetType] = useState<'RETURN' | 'EXCHANGE' | 'REFUND'>('EXCHANGE');
  const [ticketSubj, setTicketSubj] = useState('');
  const [ticketMsg, setTicketMsg] = useState('');

  const loadAll = async () => {
    try {
      const [oRes, pRes, rRes, aRes, nRes, lRes, tRes] = await Promise.all([
        authFetch('/api/customer/orders'),
        authFetch('/api/customer/payments'),
        authFetch('/api/customer/returns'),
        authFetch('/api/customer/addresses'),
        authFetch('/api/customer/notifications'),
        authFetch('/api/customer/loyalty'),
        authFetch('/api/customer/support'),
      ]);
      const isJson = (r: Response) => r.ok && (r.headers.get('content-type') || '').includes('application/json');
      if (isJson(oRes)) setOrders((await oRes.json()).orders ?? []);
      if (isJson(pRes)) setPayments((await pRes.json()).payments ?? []);
      if (isJson(rRes)) setReturnsList((await rRes.json()).returns ?? []);
      if (isJson(aRes)) setAddresses((await aRes.json()).addresses ?? []);
      if (isJson(nRes)) setNotifs((await nRes.json()).notifications ?? []);
      if (isJson(lRes)) setLoyaltyTx((await lRes.json()).transactions ?? []);
      if (isJson(tRes)) setTickets((await tRes.json()).tickets ?? []);
      if (isJson(oRes)) return;
    } catch {
      // Fall through to demo data when offline or using demo login
    }

    setOrders([
      {
        id: 1001,
        orderNumber: 'ZI-1042',
        invoiceNumber: 'INV-ZI-1042',
        channel: 'ONLINE',
        status: 'DELIVERED',
        paymentStatus: 'PAID',
        paymentMethod: 'UPI',
        customerId: user.id,
        customerName: user.fullName,
        customerPhone: user.phone || '+91 98765 43210',
        customerEmail: user.email,
        shippingAddress: '14, 12th Main, Indiranagar, Bengaluru, Karnataka - 560038',
        shippingCity: 'Bengaluru',
        shippingState: 'Karnataka',
        shippingPincode: '560038',
        subtotal: '28500.00',
        discountAmount: '0.00',
        taxAmount: '1425.00',
        shippingAmount: '0.00',
        grandTotal: '29925.00',
        couponCode: null,
        notes: 'Wrapped in unbleached muslin.',
        createdAt: new Date(Date.now() - 86400000 * 4).toISOString(),
        items: [
          {
            id: 1,
            orderId: 1001,
            productId: 1,
            variantId: 101,
            productName: 'Kashi Crimson Katan Banarasi Saree',
            sku: 'ZI-SAR-001-CG',
            hsnCode: '5007',
            size: 'Free Size',
            color: 'Crimson Gold',
            quantity: 1,
            unitPrice: '28500.00',
            taxRate: '5.00',
            taxAmount: '1425.00',
            lineTotal: '28500.00',
          },
        ],
      } as unknown as Order,
    ]);
    setPayments([
      { id: 1, orderNumber: 'ZI-1042', method: 'UPI', amount: '29925.00', status: 'PAID', paidAt: new Date(Date.now() - 86400000 * 4).toISOString() },
    ]);
    setAddresses([
      { id: 1, label: 'Home', recipientName: user.fullName, phone: user.phone || '+91 98765 43210', line1: '14, 12th Main, Indiranagar', city: 'Bengaluru', state: 'Karnataka', pincode: '560038' },
    ]);
    setNotifs([
      { id: 1, title: 'Order ZI-1042 Delivered', message: 'Your Kashi Crimson Katan Banarasi Saree has been delivered.', createdAt: new Date(Date.now() - 86400000 * 2).toISOString() },
    ]);
    setLoyaltyTx([
      { id: 1, points: 1250, reason: 'Welcome & Silk Purchase Bonus', createdAt: new Date(Date.now() - 86400000 * 4).toISOString() },
    ]);
  };

  useEffect(() => {
    loadAll().catch(() => {});
  }, []);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await authFetch('/api/auth/profile', {
      method: 'PATCH',
      body: JSON.stringify({ fullName, phone, birthday, anniversary }),
    });
    const data = await res.json();
    if (res.ok) {
      onUserUpdated(data.user);
      setMsg('Profile updated.');
    }
  };

  const handleSaveAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await authFetch('/api/customer/addresses', {
      method: 'POST',
      body: JSON.stringify(newAddr),
    });
    if (res.ok) {
      setNewAddr({ label: 'Home', recipientName: user.fullName, phone: user.phone ?? '', line1: '', city: 'Bengaluru', state: 'Karnataka', stateCode: '29', pincode: '' });
      loadAll();
    }
  };

  const handleDeleteAddress = async (id: number) => {
    const res = await authFetch(`/api/customer/addresses/${id}`, { method: 'DELETE' });
    if (res.ok) loadAll();
  };

  const handleCancelOrder = async (id: number) => {
    const res = await authFetch(`/api/customer/orders/${id}/cancel`, { method: 'POST' });
    if (res.ok) loadAll();
  };

  const handleSubmitReturn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!retOrderId) return;
    const res = await authFetch('/api/customer/returns', {
      method: 'POST',
      body: JSON.stringify({ orderId: retOrderId, type: retType, reason: retReason }),
    });
    if (res.ok) {
      setRetOrderId(null);
      setRetReason('');
      loadAll();
    }
  };

  const handleSubmitTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await authFetch('/api/customer/support', {
      method: 'POST',
      body: JSON.stringify({ subject: ticketSubj, message: ticketMsg }),
    });
    if (res.ok) {
      setTicketSubj('');
      setTicketMsg('');
      setMsg('Support request submitted.');
      loadAll();
    }
  };

  const wishProducts = products.filter((p) => wishlistIds.includes(p.id));

  const navItems: Array<{ key: Tab; label: string; icon: any }> = [
    { key: 'orders', label: 'My Orders & Invoices', icon: Package },
    { key: 'payments', label: 'My Payments', icon: CreditCard },
    { key: 'profile', label: 'My Profile', icon: User },
    { key: 'addresses', label: 'Saved Addresses', icon: MapPin },
    { key: 'wishlist', label: `Wishlist (${wishProducts.length})`, icon: Heart },
    { key: 'returns', label: 'Returns & Exchanges', icon: RotateCcw },
    { key: 'loyalty', label: 'Rewards & Loyalty', icon: Star },
    { key: 'notifications', label: 'Notifications', icon: Bell },
    { key: 'support', label: 'Support Centre', icon: LifeBuoy },
  ];

  return (
    <div className="mx-auto max-w-7xl px-6 py-12 text-base">
      <div className="mb-10 flex flex-wrap items-end justify-between gap-4 rounded-2xl border border-[#E8DCCB] bg-[#F7F2E9] p-6 dark:border-[#2C2924] dark:bg-[#191714]">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#B08D57]">
            My Atelier Account
          </p>
          <h1 className="font-display mt-1 text-4xl font-medium text-[#302725] dark:text-[#F7F2E9]">
            Welcome, {user.fullName}
          </h1>
        </div>
        <div className="flex items-center gap-3">
          <span className="rounded-full bg-[#722F3F] px-4 py-1.5 text-xs font-semibold uppercase tracking-wider text-white">
            {user.loyaltyPoints} Loyalty Points
          </span>
          <button
            type="button"
            onClick={onBackToShop}
            className="rounded-full border border-[#302725] px-5 py-2 text-xs font-semibold uppercase tracking-wider text-[#302725] transition hover:bg-[#302725] hover:text-white dark:border-[#D9C5A0] dark:text-[#D9C5A0]"
          >
            Back to Boutique
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-8 md:grid-cols-4">
        <aside className="space-y-1">
          {navItems.map((it) => {
            const Icon = it.icon;
            return (
              <button
                key={it.key}
                onClick={() => setTab(it.key)}
                className={`flex w-full items-center gap-3 rounded-xl px-4 py-3 text-left text-sm font-medium transition-colors ${
                  tab === it.key
                    ? 'bg-[#722F3F] text-white shadow-sm dark:bg-[#D9C5A0] dark:text-[#171614]'
                    : 'text-[#5A554D] hover:bg-[#E8DCCB]/50 dark:text-[#ADA599] dark:hover:bg-[#1E1B17]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {it.label}
              </button>
            );
          })}
        </aside>

        <div className="md:col-span-3">
          {tab === 'orders' && (
            <div className="space-y-4">
              {orders.length === 0 ? (
                <div className="rounded-xl border border-[#E6E0D6] bg-white py-14 text-center text-xs text-[#656058] dark:border-[#2C2924] dark:bg-[#171512]">
                  You have not placed any orders yet.
                </div>
              ) : (
                orders.map((o) => (
                  <div key={o.id} className="rounded-xl border border-[#E6E0D6] bg-white p-5 dark:border-[#2C2924] dark:bg-[#171512]">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EDE8DE] pb-3 text-xs dark:border-[#26231E]">
                      <div>
                        <span className="font-mono font-semibold">{o.orderNumber}</span>
                        <span className="mx-2 text-[#8E877B]">·</span>
                        <span className="font-mono text-[#656058]">{o.invoiceNumber}</span>
                        <span className="mx-2 text-[#8E877B]">·</span>
                        <span className="text-[#656058]">{formatDate(o.createdAt)}</span>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="font-semibold text-[#B08D57]">{o.status}</span>
                        <span className="font-semibold tabular-nums">{formatINR(o.grandTotal)}</span>
                      </div>
                    </div>
                    <div className="mt-3 space-y-1 text-xs text-[#4A4640] dark:text-[#C8C0B4]">
                      {(o.items ?? []).map((it) => (
                        <div key={it.id} className="flex justify-between">
                          <span>{it.productName} ({it.size} / {it.color}) × {it.quantity}</span>
                          <span className="tabular-nums">{formatINR(it.lineTotal)}</span>
                        </div>
                      ))}
                    </div>
                    <div className="mt-4 flex flex-wrap gap-2">
                      <button
                        onClick={() => onOpenInvoice(o)}
                        className="flex items-center gap-1.5 rounded border border-[#171614] px-3 py-1.5 text-xs font-medium dark:border-[#D9C5A0]"
                      >
                        <FileText className="h-3.5 w-3.5" />
                        Invoice / PDF
                      </button>
                      {['PENDING', 'CONFIRMED', 'PROCESSING'].includes(o.status) && (
                        <button
                          onClick={() => handleCancelOrder(o.id)}
                          className="rounded border border-[#A13E3F]/40 px-3 py-1.5 text-xs text-[#A13E3F]"
                        >
                          Cancel Order
                        </button>
                      )}
                      {['DELIVERED', 'SHIPPED', 'CONFIRMED'].includes(o.status) && (
                        <button
                          onClick={() => setRetOrderId(o.id)}
                          className="rounded border border-[#D7CFC1] px-3 py-1.5 text-xs dark:border-[#34302A]"
                        >
                          Request Return / Exchange
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}

              {retOrderId && (
                <form onSubmit={handleSubmitReturn} className="rounded-xl border border-[#B08D57] bg-[#FAF8F4] p-5 space-y-3 dark:bg-[#1E1B17]">
                  <h4 className="text-sm font-semibold">Return / Exchange Request</h4>
                  <select value={retType} onChange={(e) => setRetType(e.target.value as any)} className="rounded border border-[#D7CFC1] bg-white px-3 py-2 text-xs dark:border-[#34302A] dark:bg-[#171512]">
                    <option value="EXCHANGE">Size / Colour Exchange</option>
                    <option value="RETURN">Return &amp; Credit Note</option>
                    <option value="REFUND">Refund Request</option>
                  </select>
                  <textarea required value={retReason} onChange={(e) => setRetReason(e.target.value)} placeholder="Describe reason for return or exchange" className="w-full rounded border border-[#D7CFC1] bg-white px-3 py-2 text-xs dark:border-[#34302A] dark:bg-[#171512]" rows={2} />
                  <div className="flex gap-2">
                    <button type="submit" className="rounded bg-[#171614] px-4 py-2 text-xs text-[#FAF8F4] dark:bg-[#D9C5A0] dark:text-[#171614]">Submit Request</button>
                    <button type="button" onClick={() => setRetOrderId(null)} className="rounded border border-[#D7CFC1] px-4 py-2 text-xs">Cancel</button>
                  </div>
                </form>
              )}
            </div>
          )}

          {tab === 'payments' && (
            <div className="overflow-x-auto rounded-xl border border-[#E6E0D6] bg-white dark:border-[#2C2924] dark:bg-[#171512]">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#FAF8F4] dark:bg-[#1E1B17]">
                  <tr><th className="px-4 py-3">Invoice</th><th className="px-4 py-3">Date</th><th className="px-4 py-3">Method</th><th className="px-4 py-3">Status</th><th className="px-4 py-3 text-right">Amount</th></tr>
                </thead>
                <tbody className="divide-y divide-[#EDE8DE] dark:divide-[#26231E]">
                  {payments.length === 0 ? (
                    <tr><td colSpan={5} className="px-4 py-10 text-center text-[#656058]">No payment records yet.</td></tr>
                  ) : (
                    payments.map((p) => (
                      <tr key={p.id}>
                        <td className="px-4 py-3 font-mono font-semibold">{p.invoiceNumber}</td>
                        <td className="px-4 py-3 text-[#656058]">{formatDateTime(p.paidAt)}</td>
                        <td className="px-4 py-3">{p.method}</td>
                        <td className="px-4 py-3 text-[#2F6F4E] font-medium">{p.status}</td>
                        <td className="px-4 py-3 text-right font-semibold tabular-nums">{formatINR(p.amount)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}

          {tab === 'profile' && (
            <div className="space-y-6">
              {/* 3 KPI Summary Cards */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="rounded-2xl border border-[#E8DCCB] bg-white p-5 dark:border-[#2C2924] dark:bg-[#171512]">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#B08D57]">Atelier Tier</p>
                  <p className="font-display mt-1 text-2xl font-medium text-[#722F3F] dark:text-[#D9C5A0]">Gold Patron</p>
                  <p className="mt-1 text-xs text-[#656058]">Complimentary express tailoring</p>
                </div>
                <div className="rounded-2xl border border-[#E8DCCB] bg-white p-5 dark:border-[#2C2924] dark:bg-[#171512]">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#B08D57]">Loyalty Balance</p>
                  <p className="font-display mt-1 text-2xl font-medium">{user.loyaltyPoints} pts</p>
                  <p className="mt-1 text-xs text-[#656058]">Redeemable at checkout</p>
                </div>
                <div className="rounded-2xl border border-[#E8DCCB] bg-white p-5 dark:border-[#2C2924] dark:bg-[#171512]">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#B08D57]">Saved Wishlist</p>
                  <p className="font-display mt-1 text-2xl font-medium">{wishProducts.length} Pieces</p>
                  <button type="button" onClick={() => setTab('wishlist')} className="mt-1 text-xs font-semibold text-[#722F3F] hover:underline dark:text-[#D9C5A0]">
                    View Wishlist →
                  </button>
                </div>
              </div>

              {/* Full-Width 2-Column Profile & Concierge */}
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                <form onSubmit={handleSaveProfile} className="lg:col-span-7 space-y-4 rounded-2xl border border-[#E8DCCB] bg-white p-6 dark:border-[#2C2924] dark:bg-[#171512]">
                  <h3 className="font-display text-xl font-medium">Personal Details</h3>
                  <div>
                    <label className="text-xs font-medium text-[#656058]">Full Name</label>
                    <input required value={fullName} onChange={(e) => setFullName(e.target.value)} className="mt-1 w-full rounded-xl border border-[#D7CFC1] px-4 py-2.5 text-sm dark:border-[#34302A] dark:bg-[#1F1C18]" />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-[#656058]">Mobile Number</label>
                    <input value={phone} onChange={(e) => setPhone(e.target.value)} className="mt-1 w-full rounded-xl border border-[#D7CFC1] px-4 py-2.5 text-sm dark:border-[#34302A] dark:bg-[#1F1C18]" />
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="text-xs font-medium text-[#656058]">Birthday</label>
                      <input type="date" value={birthday} onChange={(e) => setBirthday(e.target.value)} className="mt-1 w-full rounded-xl border border-[#D7CFC1] px-4 py-2.5 text-sm dark:border-[#34302A] dark:bg-[#1F1C18]" />
                    </div>
                    <div>
                      <label className="text-xs font-medium text-[#656058]">Anniversary</label>
                      <input type="date" value={anniversary} onChange={(e) => setAnniversary(e.target.value)} className="mt-1 w-full rounded-xl border border-[#D7CFC1] px-4 py-2.5 text-sm dark:border-[#34302A] dark:bg-[#1F1C18]" />
                    </div>
                  </div>
                  <button type="submit" className="rounded-full bg-[#722F3F] px-6 py-2.5 text-xs font-semibold uppercase tracking-[0.16em] text-white transition hover:bg-[#5A2330]">
                    Save Profile
                  </button>
                  {msg && <p className="text-xs text-[#2F6F4E]">{msg}</p>}
                </form>

                <div className="lg:col-span-5 flex flex-col justify-between rounded-2xl border border-[#E8DCCB] bg-[#F7F2E9] p-6 dark:border-[#2C2924] dark:bg-[#1B1916]">
                  <div className="space-y-3">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#B08D57]">Atelier Concierge</p>
                    <h3 className="font-display text-2xl font-medium">Private Styling &amp; Care</h3>
                    <p className="text-sm leading-relaxed text-[#656058] dark:text-[#B5AEA2]">
                      Your dedicated stylist at our Indiranagar Flagship is available for bespoke blouse tailoring, bridal trousseau curation, and order assistance.
                    </p>
                  </div>
                  <div className="mt-6 space-y-2.5">
                    <button type="button" onClick={() => setTab('orders')} className="w-full rounded-full border border-[#302725] py-2.5 text-xs font-semibold uppercase tracking-wider text-[#302725] transition hover:bg-[#302725] hover:text-white dark:border-[#D9C5A0] dark:text-[#D9C5A0]">
                      View My Orders &amp; Invoices
                    </button>
                    <button type="button" onClick={() => setTab('support')} className="w-full rounded-full bg-[#302725] py-2.5 text-xs font-semibold uppercase tracking-wider text-white transition hover:bg-[#722F3F] dark:bg-[#D9C5A0] dark:text-[#171614]">
                      Contact Stylist Support
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {tab === 'addresses' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {addresses.map((a) => (
                  <div key={a.id} className="flex items-start justify-between rounded-xl border border-[#E6E0D6] bg-white p-4 text-xs dark:border-[#2C2924] dark:bg-[#171512]">
                    <div>
                      <p className="font-semibold">{a.label} · {a.recipientName}</p>
                      <p className="mt-1 text-[#656058]">{a.line1}, {a.city}, {a.state} - {a.pincode}</p>
                      <p className="mt-0.5 text-[#656058]">{a.phone}</p>
                    </div>
                    <button onClick={() => handleDeleteAddress(a.id)} aria-label="Remove address" className="text-[#8E877B] hover:text-[#A13E3F]">
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
              <form onSubmit={handleSaveAddress} className="grid grid-cols-2 gap-3 rounded-xl border border-[#E6E0D6] bg-white p-5 dark:border-[#2C2924] dark:bg-[#171512]">
                <input required value={newAddr.label} onChange={(e) => setNewAddr({ ...newAddr, label: e.target.value })} placeholder="Label (Home / Office)" className="rounded border border-[#D7CFC1] px-3 py-2 text-xs dark:border-[#34302A] dark:bg-[#1F1C18]" />
                <input required value={newAddr.phone} onChange={(e) => setNewAddr({ ...newAddr, phone: e.target.value })} placeholder="Phone" className="rounded border border-[#D7CFC1] px-3 py-2 text-xs dark:border-[#34302A] dark:bg-[#1F1C18]" />
                <input required value={newAddr.line1} onChange={(e) => setNewAddr({ ...newAddr, line1: e.target.value })} placeholder="Street Address" className="col-span-2 rounded border border-[#D7CFC1] px-3 py-2 text-xs dark:border-[#34302A] dark:bg-[#1F1C18]" />
                <input required value={newAddr.city} onChange={(e) => setNewAddr({ ...newAddr, city: e.target.value })} placeholder="City" className="rounded border border-[#D7CFC1] px-3 py-2 text-xs dark:border-[#34302A] dark:bg-[#1F1C18]" />
                <input required value={newAddr.pincode} onChange={(e) => setNewAddr({ ...newAddr, pincode: e.target.value })} placeholder="Pincode" className="rounded border border-[#D7CFC1] px-3 py-2 text-xs dark:border-[#34302A] dark:bg-[#1F1C18]" />
                <button type="submit" className="col-span-2 rounded bg-[#171614] py-2 text-xs font-medium text-[#FAF8F4] dark:bg-[#D9C5A0] dark:text-[#171614]">Add Delivery Address</button>
              </form>
            </div>
          )}

          {tab === 'wishlist' && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {wishProducts.length === 0 ? (
                <p className="col-span-full py-12 text-center text-xs text-[#656058]">Your wishlist is empty.</p>
              ) : (
                wishProducts.map((p) => {
                  const v = p.variants[0];
                  return (
                    <div key={p.id} className="overflow-hidden rounded-xl border border-[#E6E0D6] bg-white dark:border-[#2C2924] dark:bg-[#171512]">
                      {p.imageUrl && <img src={p.imageUrl} alt={p.name} className="aspect-[3/4] w-full object-cover" />}
                      <div className="space-y-2 p-3 text-xs">
                        <p className="font-medium">{p.name}</p>
                        <p className="font-semibold tabular-nums">{formatINR(p.discountPrice ?? p.price)}</p>
                        <div className="flex gap-2">
                          {v && v.stockQty > 0 && (
                            <button
                              onClick={() => {
                                onAddToCart({
                                  productId: p.id,
                                  variantId: v.id,
                                  productName: p.name,
                                  imageUrl: p.imageUrl,
                                  sku: v.sku,
                                  hsnCode: p.hsnCode,
                                  size: v.size,
                                  color: v.color,
                                  unitPrice: Number(v.priceOverride ?? p.discountPrice ?? p.price),
                                  taxRate: Number(p.taxRate ?? 12),
                                  quantity: 1,
                                  maxStock: v.stockQty,
                                });
                                onBackToShop();
                              }}
                              className="flex flex-1 items-center justify-center gap-1 rounded bg-[#171614] py-1.5 text-[11px] text-[#FAF8F4] dark:bg-[#D9C5A0] dark:text-[#171614]"
                            >
                              <ShoppingBag className="h-3 w-3" /> Move to Bag
                            </button>
                          )}
                          <button onClick={() => onToggleWishlist(p.id)} className="px-2 text-[11px] text-[#A13E3F]">Remove</button>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {tab === 'returns' && (
            <div className="space-y-3">
              {returnsList.length === 0 ? (
                <p className="py-12 text-center text-xs text-[#656058]">No return or exchange requests found.</p>
              ) : (
                returnsList.map((r) => (
                  <div key={r.id} className="flex items-center justify-between rounded-xl border border-[#E6E0D6] bg-white p-4 text-xs dark:border-[#2C2924] dark:bg-[#171512]">
                    <div>
                      <p className="font-mono font-semibold">{r.returnNumber} · {r.type}</p>
                      <p className="mt-0.5 text-[#656058]">{r.reason}</p>
                    </div>
                    <span className="font-semibold text-[#B08D57]">{r.status}</span>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'loyalty' && (
            <div className="space-y-4">
              <div className="rounded-xl border border-[#E6E0D6] bg-white p-8 text-center dark:border-[#2C2924] dark:bg-[#171512]">
                <p className="text-xs text-[#656058]">Atelier Loyalty Balance</p>
                <p className="mt-2 font-display text-6xl font-medium text-[#B08D57] tabular-nums">{user.loyaltyPoints}</p>
                <p className="mt-1 text-xs text-[#656058]">Points · Tier: {user.loyaltyPoints >= 800 ? 'Gold Collector' : user.loyaltyPoints >= 300 ? 'Silver Patron' : 'Atelier Member'}</p>
              </div>
              {loyaltyTx.length > 0 && (
                <div className="rounded-xl border border-[#E6E0D6] bg-white p-4 text-xs dark:border-[#2C2924] dark:bg-[#171512]">
                  <p className="mb-2 font-semibold">Points Activity</p>
                  <div className="divide-y divide-[#EDE8DE] dark:divide-[#26231E]">
                    {loyaltyTx.map((t) => (
                      <div key={t.id} className="flex justify-between py-2">
                        <span>{t.reason}</span>
                        <span className="font-semibold text-[#2F6F4E] tabular-nums">+{t.pointsDelta}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {tab === 'notifications' && (
            <div className="space-y-2">
              {notifs.length === 0 ? (
                <p className="py-12 text-center text-xs text-[#656058]">No notifications yet.</p>
              ) : (
                notifs.map((n) => (
                  <div key={n.id} className="rounded-xl border border-[#E6E0D6] bg-white p-4 text-xs dark:border-[#2C2924] dark:bg-[#171512]">
                    <p className="font-semibold">{n.title}</p>
                    <p className="mt-1 text-[#656058]">{n.message}</p>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'support' && (
            <div className="space-y-5">
              <form onSubmit={handleSubmitTicket} className="space-y-3 rounded-xl border border-[#E6E0D6] bg-white p-5 dark:border-[#2C2924] dark:bg-[#171512]">
                <h3 className="text-sm font-semibold">Contact Concierge / Support Centre</h3>
                <input required value={ticketSubj} onChange={(e) => setTicketSubj(e.target.value)} placeholder="Subject (e.g. Sizing question, order update)" className="w-full rounded border border-[#D7CFC1] px-3 py-2 text-xs dark:border-[#34302A] dark:bg-[#1F1C18]" />
                <textarea required rows={3} value={ticketMsg} onChange={(e) => setTicketMsg(e.target.value)} placeholder="How can our boutique stylists assist you?" className="w-full rounded border border-[#D7CFC1] px-3 py-2 text-xs dark:border-[#34302A] dark:bg-[#1F1C18]" />
                <button type="submit" className="rounded bg-[#171614] px-5 py-2 text-xs font-medium text-[#FAF8F4] dark:bg-[#D9C5A0] dark:text-[#171614]">Submit Support Ticket</button>
              </form>
              <div className="space-y-3">
                {tickets.map((t) => (
                  <div key={t.id} className="rounded-xl border border-[#E6E0D6] bg-white p-4 text-xs dark:border-[#2C2924] dark:bg-[#171512]">
                    <div className="flex justify-between">
                      <span className="font-mono font-semibold">{t.ticketNumber} · {t.subject}</span>
                      <span className="font-semibold text-[#B08D57]">{t.status}</span>
                    </div>
                    <p className="mt-1 text-[#656058]">{t.message}</p>
                    {t.adminReply && (
                      <div className="mt-2 rounded bg-[#FAF8F4] p-2.5 text-[#171614] dark:bg-[#1E1B17] dark:text-[#F4F1EB]">
                        <span className="font-semibold">Atelier Reply:</span> {t.adminReply}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
