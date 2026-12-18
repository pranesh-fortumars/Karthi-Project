import { useEffect, useState } from 'react';
import { Bell, Gift, Megaphone, MessageSquare, Send, X } from 'lucide-react';
import { formatDateTime, formatINR } from '../lib/format.ts';
import { authFetch } from '../lib/firebase.ts';

interface NotifyProps {
  notify: (msg: string) => void;
}

export function PaymentsLedgerPanel() {
  const [payments, setPayments] = useState<any[]>([]);
  const [filter, setFilter] = useState('ALL');

  useEffect(() => {
    authFetch('/api/admin/payments')
      .then((r) => (r.ok ? r.json() : { payments: [] }))
      .then((d) => setPayments(d.payments ?? []))
      .catch(() => {});
  }, []);

  const rows = filter === 'ALL' ? payments : payments.filter((p) => p.method === filter);
  const total = rows.reduce((a, p) => a + Number(p.amount || 0), 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-medium">Payments Ledger</h1>
          <p className="text-xs text-[#656058]">
            {rows.length} transactions · Collected {formatINR(total)}
          </p>
        </div>
        <select
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          className="rounded-lg border border-[#D7CFC1] bg-white px-3 py-2 text-xs dark:border-[#34302A] dark:bg-[#191714]"
        >
          <option value="ALL">All Payment Modes</option>
          <option value="UPI">UPI</option>
          <option value="CASH">Cash</option>
          <option value="CREDIT_CARD">Credit Card</option>
          <option value="DEBIT_CARD">Debit Card</option>
          <option value="BANK_TRANSFER">Bank Transfer</option>
          <option value="GIFT_CARD">Gift Card</option>
        </select>
      </div>
      <div className="overflow-x-auto rounded-xl border border-[#E6E0D6] bg-white dark:border-[#2C2924] dark:bg-[#171512]">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-[#E6E0D6] bg-[#FAF8F4] dark:border-[#2C2924] dark:bg-[#1E1B17]">
            <tr>
              <th className="px-4 py-3 font-semibold">Date</th>
              <th className="px-4 py-3 font-semibold">Invoice / Order</th>
              <th className="px-4 py-3 font-semibold">Customer</th>
              <th className="px-4 py-3 font-semibold">Mode</th>
              <th className="px-4 py-3 font-semibold">Reference</th>
              <th className="px-4 py-3 font-semibold">Status</th>
              <th className="px-4 py-3 text-right font-semibold">Amount</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EDE8DE] dark:divide-[#26231E]">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-[#656058]">
                  No payment records match this filter.
                </td>
              </tr>
            ) : (
              rows.map((p) => (
                <tr key={p.id}>
                  <td className="px-4 py-2.5 text-[#656058]">{formatDateTime(p.paidAt)}</td>
                  <td className="px-4 py-2.5 font-mono font-semibold">{p.invoiceNumber}</td>
                  <td className="px-4 py-2.5">{p.customerName}</td>
                  <td className="px-4 py-2.5">{p.method}</td>
                  <td className="px-4 py-2.5 font-mono text-[11px] text-[#656058]">{p.referenceNo ?? '—'}</td>
                  <td className="px-4 py-2.5 font-medium text-[#2F6F4E]">{p.status}</td>
                  <td className="px-4 py-2.5 text-right font-semibold tabular-nums">{formatINR(p.amount)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function MarketingCmsPanel({ notify }: NotifyProps) {
  const [banners, setBanners] = useState<any[]>([]);
  const [subscribers, setSubscribers] = useState<any[]>([]);
  const [abandoned, setAbandoned] = useState<any[]>([]);
  const [giftCards, setGiftCards] = useState<any[]>([]);
  const [bannerForm, setBannerForm] = useState({
    slot: 'ANNOUNCEMENT' as 'ANNOUNCEMENT' | 'HERO' | 'PROMO',
    title: '',
    subtitle: '',
    ctaLabel: '',
    isActive: true,
  });
  const [cardForm, setCardForm] = useState({
    code: '',
    amount: '2500',
    issuedToName: '',
    issuedToEmail: '',
    expiresOn: '2027-12-31',
  });

  const loadAll = async () => {
    const [bRes, mRes] = await Promise.all([
      authFetch('/api/admin/website-banners'),
      authFetch('/api/admin/marketing/overview'),
    ]);
    if (bRes.ok) {
      const bd = await bRes.json();
      const rows = bd.banners ?? [];
      setBanners(rows);
      const current = rows.find((r: any) => r.slot === bannerForm.slot);
      if (current) {
        setBannerForm({
          slot: current.slot,
          title: current.title,
          subtitle: current.subtitle ?? '',
          ctaLabel: current.ctaLabel ?? '',
          isActive: current.isActive,
        });
      }
    }
    if (mRes.ok) {
      const md = await mRes.json();
      setSubscribers(md.subscribers ?? []);
      setAbandoned(md.abandonedCarts ?? []);
      setGiftCards(md.giftCards ?? []);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleSaveBanner = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await authFetch('/api/admin/website-banners', {
      method: 'PATCH',
      body: JSON.stringify(bannerForm),
    });
    if (res.ok) {
      notify(`Updated ${bannerForm.slot} banner live on storefront.`);
      loadAll();
    }
  };

  const handleIssueCard = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await authFetch('/api/admin/gift-cards', {
      method: 'POST',
      body: JSON.stringify({
        code: cardForm.code.toUpperCase(),
        amount: Number(cardForm.amount),
        issuedToName: cardForm.issuedToName || undefined,
        issuedToEmail: cardForm.issuedToEmail || '',
        expiresOn: cardForm.expiresOn || undefined,
      }),
    });
    const d = await res.json();
    if (!res.ok) return notify(d.error ?? 'Could not issue gift card.');
    setCardForm({ code: '', amount: '2500', issuedToName: '', issuedToEmail: '', expiresOn: '2027-12-31' });
    notify('Gift card issued.');
    loadAll();
  };

  return (
    <div className="space-y-6">
      <h1 className="font-display text-3xl font-medium">Website CMS, Gift Cards &amp; Marketing</h1>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Website Banner CMS */}
        <form onSubmit={handleSaveBanner} className="space-y-3 rounded-xl border border-[#E6E0D6] bg-white p-5 dark:border-[#2C2924] dark:bg-[#171512]">
          <h3 className="flex items-center gap-1.5 text-sm font-semibold">
            <Megaphone className="h-4 w-4 text-[#B08D57]" /> Storefront Banner CMS
          </h3>
          <div className="flex items-center gap-2">
            {(['ANNOUNCEMENT', 'HERO', 'PROMO'] as const).map((slot) => (
              <button
                type="button"
                key={slot}
                onClick={() => {
                  const found = banners.find((b) => b.slot === slot);
                  setBannerForm({
                    slot,
                    title: found?.title ?? '',
                    subtitle: found?.subtitle ?? '',
                    ctaLabel: found?.ctaLabel ?? '',
                    isActive: found?.isActive ?? true,
                  });
                }}
                className={`rounded px-3 py-1.5 text-[11px] font-medium ${
                  bannerForm.slot === slot
                    ? 'bg-[#171614] text-[#FAF8F4] dark:bg-[#D9C5A0] dark:text-[#171614]'
                    : 'bg-[#F3EFE8] text-[#656058] dark:bg-[#221F1B] dark:text-[#ADA599]'
                }`}
              >
                {slot}
              </button>
            ))}
          </div>
          <input required value={bannerForm.title} onChange={(e) => setBannerForm({ ...bannerForm, title: e.target.value })} placeholder="Headline text" className="w-full rounded border border-[#D7CFC1] px-3 py-2 text-xs dark:border-[#34302A] dark:bg-[#1F1C18]" />
          <input value={bannerForm.subtitle} onChange={(e) => setBannerForm({ ...bannerForm, subtitle: e.target.value })} placeholder="Subtitle (optional)" className="w-full rounded border border-[#D7CFC1] px-3 py-2 text-xs dark:border-[#34302A] dark:bg-[#1F1C18]" />
          <div className="flex items-center gap-3">
            <input value={bannerForm.ctaLabel} onChange={(e) => setBannerForm({ ...bannerForm, ctaLabel: e.target.value })} placeholder="Button label (optional)" className="flex-1 rounded border border-[#D7CFC1] px-3 py-2 text-xs dark:border-[#34302A] dark:bg-[#1F1C18]" />
            <label className="flex items-center gap-1.5 text-xs">
              <input type="checkbox" checked={bannerForm.isActive} onChange={(e) => setBannerForm({ ...bannerForm, isActive: e.target.checked })} />
              Active
            </label>
          </div>
          <button type="submit" className="rounded bg-[#171614] px-4 py-2 text-xs font-medium text-[#FAF8F4] dark:bg-[#D9C5A0] dark:text-[#171614]">
            Publish Banner
          </button>
        </form>

        {/* Gift Card Issuer */}
        <div className="space-y-4 rounded-xl border border-[#E6E0D6] bg-white p-5 dark:border-[#2C2924] dark:bg-[#171512]">
          <h3 className="flex items-center gap-1.5 text-sm font-semibold">
            <Gift className="h-4 w-4 text-[#B08D57]" /> Gift Cards ({giftCards.length})
          </h3>
          <form onSubmit={handleIssueCard} className="grid grid-cols-2 gap-2">
            <input required value={cardForm.code} onChange={(e) => setCardForm({ ...cardForm, code: e.target.value.toUpperCase() })} placeholder="CODE (ZI-GIFT1000)" className="rounded border border-[#D7CFC1] px-2.5 py-1.5 font-mono text-xs uppercase dark:border-[#34302A] dark:bg-[#1F1C18]" />
            <input required type="number" min={100} value={cardForm.amount} onChange={(e) => setCardForm({ ...cardForm, amount: e.target.value })} placeholder="Value ₹" className="rounded border border-[#D7CFC1] px-2.5 py-1.5 text-xs dark:border-[#34302A] dark:bg-[#1F1C18]" />
            <input value={cardForm.issuedToName} onChange={(e) => setCardForm({ ...cardForm, issuedToName: e.target.value })} placeholder="Recipient name" className="rounded border border-[#D7CFC1] px-2.5 py-1.5 text-xs dark:border-[#34302A] dark:bg-[#1F1C18]" />
            <button type="submit" className="rounded bg-[#171614] px-3 py-1.5 text-xs font-medium text-[#FAF8F4] dark:bg-[#D9C5A0] dark:text-[#171614]">Issue Card</button>
          </form>
          <div className="max-h-40 divide-y divide-[#EDE8DE] overflow-y-auto text-xs dark:divide-[#26231E]">
            {giftCards.map((gc) => (
              <div key={gc.id} className="flex items-center justify-between py-2">
                <div>
                  <p className="font-mono font-semibold text-[#B08D57]">{gc.code}</p>
                  <p className="text-[10px] text-[#656058]">{gc.issuedToName ?? 'Unassigned'} · Exp {gc.expiresOn ?? 'None'}</p>
                </div>
                <span className="font-semibold tabular-nums">{formatINR(gc.balance)}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-[#E6E0D6] bg-white p-5 dark:border-[#2C2924] dark:bg-[#171512]">
          <h3 className="mb-3 text-sm font-semibold">Abandoned Carts ({abandoned.length})</h3>
          <div className="max-h-56 divide-y divide-[#EDE8DE] overflow-y-auto text-xs dark:divide-[#26231E]">
            {abandoned.length === 0 ? (
              <p className="py-6 text-center text-[#656058]">No active abandoned carts right now.</p>
            ) : (
              abandoned.map((c) => (
                <div key={c.id} className="flex items-center justify-between py-2.5">
                  <div>
                    <p className="font-medium">{c.customerEmail ?? 'Guest shopper'}</p>
                    <p className="text-[10px] text-[#656058]">{c.itemCount} items · Updated {formatDateTime(c.updatedAt)}</p>
                  </div>
                  <span className="font-semibold tabular-nums">{formatINR(c.cartValue)}</span>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="rounded-xl border border-[#E6E0D6] bg-white p-5 dark:border-[#2C2924] dark:bg-[#171512]">
          <h3 className="mb-3 text-sm font-semibold">Newsletter Subscribers ({subscribers.length})</h3>
          <div className="max-h-56 divide-y divide-[#EDE8DE] overflow-y-auto text-xs dark:divide-[#26231E]">
            {subscribers.length === 0 ? (
              <p className="py-6 text-center text-[#656058]">No newsletter subscribers yet.</p>
            ) : (
              subscribers.map((s) => (
                <div key={s.id} className="flex items-center justify-between py-2">
                  <span>{s.email}</span>
                  <span className="text-[10px] text-[#656058]">{formatDateTime(s.createdAt)}</span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export function SupportNotificationsPanel({ notify }: NotifyProps) {
  const [tickets, setTickets] = useState<any[]>([]);
  const [notifs, setNotifs] = useState<any[]>([]);
  const [replyDrafts, setReplyDrafts] = useState<Record<number, string>>({});

  const loadAll = async () => {
    const [tRes, nRes] = await Promise.all([
      authFetch('/api/admin/support-tickets'),
      authFetch('/api/admin/notifications'),
    ]);
    if (tRes.ok) setTickets((await tRes.json()).tickets ?? []);
    if (nRes.ok) setNotifs((await nRes.json()).notifications ?? []);
  };

  useEffect(() => {
    loadAll();
  }, []);

  const updateTicket = async (id: number, status: 'OPEN' | 'IN_PROGRESS' | 'RESOLVED') => {
    const res = await authFetch(`/api/admin/support-tickets/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status, adminReply: replyDrafts[id] || undefined }),
    });
    if (res.ok) {
      notify('Ticket updated.');
      loadAll();
    }
  };

  return (
    <div className="space-y-6">
      <h1 className="font-display text-3xl font-medium">Support Tickets &amp; Store Notifications</h1>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-3 rounded-xl border border-[#E6E0D6] bg-white p-5 dark:border-[#2C2924] dark:bg-[#171512] lg:col-span-2">
          <h3 className="flex items-center gap-1.5 text-sm font-semibold">
            <MessageSquare className="h-4 w-4 text-[#B08D57]" /> Customer Requests ({tickets.length})
          </h3>
          {tickets.length === 0 ? (
            <p className="py-10 text-center text-xs text-[#656058]">No open support requests.</p>
          ) : (
            <div className="space-y-3">
              {tickets.map((t) => (
                <div key={t.id} className="rounded-lg border border-[#E6E0D6] bg-[#FAF8F4] p-4 text-xs dark:border-[#2C2924] dark:bg-[#1E1B17]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-semibold">{t.ticketNumber} · {t.subject}</p>
                    <span className="font-semibold text-[#B08D57]">{t.status}</span>
                  </div>
                  <p className="mt-1 text-[11px] text-[#656058]">{t.customerName} ({t.customerEmail}) · {formatDateTime(t.createdAt)}</p>
                  <p className="mt-2 leading-relaxed">{t.message}</p>
                  <div className="mt-3 flex gap-2">
                    <input
                      value={replyDrafts[t.id] ?? t.adminReply ?? ''}
                      onChange={(e) => setReplyDrafts({ ...replyDrafts, [t.id]: e.target.value })}
                      placeholder="Write staff response..."
                      className="flex-1 rounded border border-[#D7CFC1] bg-white px-2.5 py-1.5 text-xs dark:border-[#34302A] dark:bg-[#171512]"
                    />
                    <button onClick={() => updateTicket(t.id, 'RESOLVED')} className="flex items-center gap-1 rounded bg-[#171614] px-3 py-1.5 text-xs text-[#FAF8F4] dark:bg-[#D9C5A0] dark:text-[#171614]">
                      <Send className="h-3 w-3" /> Resolve
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-[#E6E0D6] bg-white p-5 dark:border-[#2C2924] dark:bg-[#171512]">
          <h3 className="mb-3 flex items-center gap-1.5 text-sm font-semibold">
            <Bell className="h-4 w-4 text-[#B08D57]" /> Recent Alerts ({notifs.length})
          </h3>
          <div className="max-h-96 divide-y divide-[#EDE8DE] overflow-y-auto text-xs dark:divide-[#26231E]">
            {notifs.length === 0 ? (
              <p className="py-8 text-center text-[#656058]">No notifications yet.</p>
            ) : (
              notifs.map((n) => (
                <div key={n.id} className="py-2.5">
                  <p className="font-medium">{n.title}</p>
                  <p className="mt-0.5 text-[11px] text-[#656058]">{n.message}</p>
                  <p className="mt-0.5 text-[10px] text-[#8E877B]">{formatDateTime(n.createdAt)}</p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export function CustomerCrmDrawer({
  customerId,
  onClose,
  notify,
}: {
  customerId: number;
  onClose: () => void;
  notify: (msg: string) => void;
}) {
  const [data, setData] = useState<any>(null);
  const [channel, setChannel] = useState<'NOTE' | 'CALL' | 'EMAIL' | 'WHATSAPP' | 'IN_STORE'>('NOTE');
  const [note, setNote] = useState('');

  const loadDetails = async () => {
    const res = await authFetch(`/api/admin/customers/${customerId}/details`);
    if (res.ok) setData(await res.json());
  };

  useEffect(() => {
    loadDetails();
  }, [customerId]);

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!note.trim()) return;
    const res = await authFetch(`/api/admin/customers/${customerId}/notes`, {
      method: 'POST',
      body: JSON.stringify({ channel, note }),
    });
    if (res.ok) {
      setNote('');
      notify('CRM note saved.');
      loadDetails();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-xs">
      <div className="flex h-full w-full max-w-lg flex-col bg-[#FAF8F4] p-6 shadow-2xl dark:bg-[#171512]">
        <div className="flex items-center justify-between border-b border-[#E6E0D6] pb-3 dark:border-[#2C2924]">
          <h3 className="font-display text-2xl font-medium">Customer CRM Profile</h3>
          <button onClick={onClose} className="p-1"><X className="h-4 w-4" /></button>
        </div>
        {!data ? (
          <p className="py-10 text-center text-xs text-[#656058]">Loading profile...</p>
        ) : (
          <div className="mt-4 flex-1 space-y-5 overflow-y-auto text-xs">
            <div className="rounded-lg border border-[#E6E0D6] bg-white p-4 dark:border-[#2C2924] dark:bg-[#1E1B17]">
              <p className="text-base font-semibold">{data.customer.name}</p>
              <p className="text-[#656058]">{data.customer.phone} · {data.customer.email ?? 'No email'} · {data.customer.segment}</p>
              <div className="mt-3 grid grid-cols-3 gap-2 border-t border-[#EDE8DE] pt-3 tabular-nums dark:border-[#26231E]">
                <div><p className="text-[10px] text-[#656058]">LTV</p><p className="font-semibold">{formatINR(data.customer.totalSpent)}</p></div>
                <div><p className="text-[10px] text-[#656058]">Avg Order</p><p className="font-semibold">{formatINR(data.avgOrderValue)}</p></div>
                <div><p className="text-[10px] text-[#656058]">Loyalty Pts</p><p className="font-semibold">{data.customer.loyaltyPoints}</p></div>
              </div>
            </div>

            <form onSubmit={handleAddNote} className="space-y-2 rounded-lg border border-[#E6E0D6] bg-white p-4 dark:border-[#2C2924] dark:bg-[#1E1B17]">
              <p className="font-semibold">Log Communication / Styling Note</p>
              <div className="flex gap-2">
                <select value={channel} onChange={(e) => setChannel(e.target.value as any)} className="rounded border border-[#D7CFC1] px-2 py-1.5 text-xs dark:border-[#34302A] dark:bg-[#171512]">
                  <option value="NOTE">Note</option>
                  <option value="CALL">Call</option>
                  <option value="WHATSAPP">WhatsApp</option>
                  <option value="EMAIL">Email</option>
                  <option value="IN_STORE">In-Store</option>
                </select>
                <input required value={note} onChange={(e) => setNote(e.target.value)} placeholder="Preferences, blouse size, follow-up..." className="flex-1 rounded border border-[#D7CFC1] px-2.5 py-1.5 text-xs dark:border-[#34302A] dark:bg-[#171512]" />
                <button type="submit" className="rounded bg-[#171614] px-3 py-1.5 text-xs text-[#FAF8F4] dark:bg-[#D9C5A0] dark:text-[#171614]">Add</button>
              </div>
              <div className="mt-2 space-y-2">
                {(data.notes ?? []).map((n: any) => (
                  <div key={n.id} className="border-t border-[#EDE8DE] pt-2 dark:border-[#26231E]">
                    <p className="text-[10px] text-[#B08D57]">{n.channel} · {formatDateTime(n.createdAt)} · {n.createdByEmail}</p>
                    <p className="mt-0.5">{n.note}</p>
                  </div>
                ))}
              </div>
            </form>

            <div className="rounded-lg border border-[#E6E0D6] bg-white p-4 dark:border-[#2C2924] dark:bg-[#1E1B17]">
              <p className="mb-2 font-semibold">Recent Orders ({data.orders?.length ?? 0})</p>
              {(data.orders ?? []).slice(0, 8).map((o: any) => (
                <div key={o.id} className="flex justify-between border-t border-[#EDE8DE] py-2 dark:border-[#26231E]">
                  <span className="font-mono">{o.invoiceNumber} · {o.status}</span>
                  <span className="font-semibold tabular-nums">{formatINR(o.grandTotal)}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
