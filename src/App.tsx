import { useCallback, useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  updateProfile,
} from 'firebase/auth';
import { LogOut, Moon, ShoppingBag, Sun, X } from 'lucide-react';
import type {
  Branch,
  CartItem,
  Category,
  Coupon,
  Order,
  Product,
  StoreSettings,
  UserProfile,
} from './types.ts';
import { auth, authFetch, logOut, signInWithGoogle } from './lib/firebase.ts';
import StorefrontView from './components/StorefrontView.tsx';
import CustomerPortal from './components/CustomerPortal.tsx';
import AdminDashboard from './components/AdminDashboard.tsx';
import InvoiceModal from './components/InvoiceModal.tsx';

type ViewMode = 'store' | 'account' | 'admin';

const STAFF_SET = new Set([
  'SUPER_ADMIN',
  'STORE_ADMIN',
  'MANAGER',
  'CASHIER',
  'INVENTORY_STAFF',
  'ACCOUNTANT',
]);

export default function App() {
  const [view, setView] = useState<ViewMode>('store');
  const [dark, setDark] = useState(false);
  const [settings, setSettings] = useState<StoreSettings | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [user, setUser] = useState<UserProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [signInOpen, setSignInOpen] = useState(false);
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authFullName, setAuthFullName] = useState('');
  const [authPhone, setAuthPhone] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState('');

  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem('zi_cart');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [openCartSignal, setOpenCartSignal] = useState(0);
  const [wishlistIds, setWishlistIds] = useState<number[]>([]);
  const [activeInvoice, setActiveInvoice] = useState<Order | null>(null);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
  }, [dark]);

  useEffect(() => {
    try {
      localStorage.setItem('zi_cart', JSON.stringify(cart));
    } catch {
      // ignore storage errors
    }
  }, [cart]);

  const loadCatalog = useCallback(async () => {
    try {
      setLoadError('');
      const [metaRes, prodRes] = await Promise.all([
        fetch('/api/storefront/meta'),
        fetch('/api/products'),
      ]);
      const metaType = metaRes.headers.get('content-type') || '';
      const prodType = prodRes.headers.get('content-type') || '';
      if (!metaRes.ok || !prodRes.ok || !metaType.includes('application/json') || !prodType.includes('application/json')) {
        // Static deployment (e.g. Vercel): use built-in boutique catalog cleanly without error banner
        setCategories([
          { id: 1, name: 'Banarasi Sarees', slug: 'banarasi-sarees', description: null, imageUrl: '/src/assets/images/model_saree.jpg', displayOrder: 1, isActive: true },
          { id: 2, name: 'Bridal Lehengas', slug: 'bridal-lehengas', description: null, imageUrl: '/src/assets/images/model_lehenga.jpg', displayOrder: 2, isActive: true },
          { id: 3, name: 'Chanderi Kurtis', slug: 'chanderi-kurtis', description: null, imageUrl: '/src/assets/images/model_kurti.jpg', displayOrder: 3, isActive: true },
          { id: 4, name: 'Resort Dresses', slug: 'resort-dresses', description: null, imageUrl: '/src/assets/images/model_dress.jpg', displayOrder: 4, isActive: true },
          { id: 5, name: 'Zari Blouses', slug: 'zari-blouses', description: null, imageUrl: '/src/assets/images/model_blouse.jpg', displayOrder: 5, isActive: true },
        ]);
        setCoupons([{ id: 1, code: 'WELCOME10', description: '10% off', discountType: 'PERCENT', discountValue: '10', minOrderAmount: '0', maxDiscount: null, usageLimit: 100, usedCount: 0, validFrom: '2026-01-01', validUntil: '2027-01-01', isActive: true }]);
        return;
      }
      const meta = await metaRes.json();
      const prod = await prodRes.json();
      setSettings(meta.settings ?? null);
      setCategories(meta.categories ?? []);
      setBranches(meta.branches ?? []);
      setCoupons(meta.coupons ?? []);
      setProducts(prod.products ?? []);
    } catch {
      // Graceful fallback for offline/static hosting
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCatalog();
  }, [loadCatalog]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser) {
        setUser(null);
        setWishlistIds([]);
        setAuthReady(true);
        return;
      }
      try {
        const res = await authFetch('/api/auth/me');
        if (res.ok) {
          const data = await res.json();
          setUser(data.user);
          const wRes = await authFetch('/api/customer/wishlist');
          if (wRes.ok) setWishlistIds((await wRes.json()).productIds ?? []);
        }
      } catch {
        setUser(null);
      } finally {
        setAuthReady(true);
      }
    });
    return () => unsub();
  }, []);

  const handleGoogleSignIn = async () => {
    setAuthError('');
    try {
      await signInWithGoogle();
      setSignInOpen(false);
    } catch {
      setAuthError('Sign-in was cancelled or blocked. Please allow popups and try again.');
    }
  };

  const handleSignOut = async () => {
    await logOut();
    setUser(null);
    setView('store');
  };

  const handleAddToCart = (item: CartItem) => {
    setCart((prev) => {
      const idx = prev.findIndex((x) => x.variantId === item.variantId);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], quantity: Math.min(item.maxStock, next[idx].quantity + item.quantity) };
        return next;
      }
      return [...prev, item];
    });
  };

  const handleUpdateCartQty = (variantId: number, qty: number) => {
    if (qty <= 0) {
      setCart((prev) => prev.filter((x) => x.variantId !== variantId));
    } else {
      setCart((prev) => prev.map((x) => (x.variantId === variantId ? { ...x, quantity: qty } : x)));
    }
  };

  const handleToggleWishlist = async (productId: number) => {
    if (!user) {
      setSignInOpen(true);
      return;
    }
    const res = await authFetch('/api/customer/wishlist/toggle', {
      method: 'POST',
      body: JSON.stringify({ productId }),
    });
    if (res.ok) {
      const { wishlisted } = await res.json();
      setWishlistIds((prev) =>
        wishlisted ? Array.from(new Set([...prev, productId])) : prev.filter((id) => id !== productId)
      );
    }
  };

  const isStaff = Boolean(user && STAFF_SET.has(user.role));
  const cartCount = cart.reduce((a, b) => a + b.quantity, 0);

  return (
    <div className="min-h-screen bg-[#FAF8F4] text-[#171614] dark:bg-[#11100E] dark:text-[#F4F1EB]">
      {/* Promotional Announcement Strip */}
      <div className="no-print bg-[#722F3F] px-4 py-1.5 text-center text-[10px] font-medium uppercase tracking-[0.24em] text-[#F7F2E9]">
        Complimentary Insured Shipping Above ₹5,000 &nbsp;•&nbsp; Handwoven in Varanasi &amp; Chanderi
      </div>

      {/* Luxury 3-Column Boutique Header */}
      <header className="no-print sticky top-0 z-40 grid h-20 grid-cols-3 items-center border-b border-[#E8DCCB] bg-[#F7F2E9]/95 px-6 backdrop-blur-md dark:border-[#2C2924] dark:bg-[#11100E]/95 sm:px-10">
        {/* Left Navigation */}
        <nav className="hidden items-center gap-7 text-xs font-semibold uppercase tracking-[0.18em] text-[#5A554D] dark:text-[#C8C0B4] md:flex">
          <button
            onClick={() => setView('store')}
            className={`whitespace-nowrap shrink-0 transition-colors hover:text-[#722F3F] dark:hover:text-[#FAF8F4] ${view === 'store' ? 'text-[#722F3F] underline decoration-2 underline-offset-8 dark:text-[#D9C5A0]' : ''}`}
          >
            Shop
          </button>
          <button
            onClick={() => {
              if (!user) setSignInOpen(true);
              else setView('account');
            }}
            className={`whitespace-nowrap shrink-0 transition-colors hover:text-[#722F3F] dark:hover:text-[#FAF8F4] ${view === 'account' ? 'text-[#722F3F] underline decoration-2 underline-offset-8 dark:text-[#D9C5A0]' : ''}`}
          >
            Account
          </button>
          {isStaff && (
            <button
              onClick={() => setView('admin')}
              className={`whitespace-nowrap shrink-0 transition-colors hover:text-[#722F3F] dark:hover:text-[#FAF8F4] ${view === 'admin' ? 'text-[#722F3F] underline decoration-2 underline-offset-8 dark:text-[#D9C5A0]' : ''}`}
            >
              Admin &amp; POS
            </button>
          )}
        </nav>

        {/* Center Luxury Wordmark */}
        <button
          onClick={() => setView('store')}
          className="col-span-2 flex flex-col items-start md:col-span-1 md:items-center"
        >
          <span className="font-display text-2xl font-semibold tracking-[0.14em] text-[#302725] whitespace-nowrap dark:text-[#F7F2E9] sm:text-3xl">
            {settings?.boutiqueName ?? 'Zari & Ivory'}
          </span>
          <span className="text-[9px] font-medium uppercase tracking-[0.32em] text-[#B08D57]">
            Atelier • Bengaluru
          </span>
        </button>

        {/* Right Actions */}
        <div className="flex items-center justify-end gap-5 text-xs font-semibold uppercase tracking-[0.14em] text-[#5A554D] dark:text-[#C8C0B4]">
          <button
            onClick={() => setDark((d) => !d)}
            aria-label="Toggle theme"
            className="hidden items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors hover:text-[#722F3F] dark:hover:text-[#FAF8F4] sm:flex"
          >
            {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            <span>{dark ? 'Light' : 'Dark'}</span>
          </button>
          {authReady && user ? (
            <button
              onClick={handleSignOut}
              className="hidden items-center gap-1 whitespace-nowrap shrink-0 hover:text-[#722F3F] sm:flex"
            >
              <LogOut className="h-4 w-4" />
              <span>Sign Out</span>
            </button>
          ) : (
            <button
              onClick={() => setSignInOpen(true)}
              className="hidden whitespace-nowrap shrink-0 hover:text-[#722F3F] sm:inline"
            >
              Sign In
            </button>
          )}
          <button
            onClick={() => {
              setView('store');
              setOpenCartSignal((s) => s + 1);
            }}
            className="flex items-center gap-2 rounded-full bg-[#722F3F] px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.16em] text-[#FAF8F4] whitespace-nowrap shrink-0 shadow-sm transition-all hover:bg-[#5A2330] dark:bg-[#D9C5A0] dark:text-[#171614]"
          >
            <ShoppingBag className="h-3.5 w-3.5" />
            Bag ({cartCount})
          </button>
        </div>
      </header>

      {/* Error State */}
      {loadError && (
        <div className="mx-auto max-w-2xl px-6 py-12 text-center">
          <p className="text-sm text-[#A13E3F]">{loadError}</p>
          <button onClick={loadCatalog} className="mt-4 rounded bg-[#171614] px-4 py-2 text-xs text-white">
            Retry
          </button>
        </div>
      )}

      {/* Loading Skeleton */}
      {loading && !loadError ? (
        <div className="mx-auto max-w-7xl px-6 py-20 text-center">
          <p className="font-display text-3xl text-[#656058]">Preparing the atelier...</p>
        </div>
      ) : view === 'admin' && isStaff && user ? (
        <AdminDashboard
          user={user}
          settings={settings}
          branches={branches}
          categories={categories}
          products={products}
          onRefreshStorefront={loadCatalog}
          onOpenInvoice={(ord) => setActiveInvoice(ord)}
          onBackToStore={() => setView('store')}
        />
      ) : view === 'account' && user ? (
        <CustomerPortal
          user={user}
          products={products}
          wishlistIds={wishlistIds}
          onToggleWishlist={handleToggleWishlist}
          onAddToCart={(item) => {
            handleAddToCart(item);
            setView('store');
            setOpenCartSignal((s) => s + 1);
          }}
          onOpenInvoice={(ord) => setActiveInvoice(ord)}
          onUserUpdated={setUser}
          onBackToShop={() => setView('store')}
        />
      ) : (
        <StorefrontView
          settings={settings}
          categories={categories}
          products={products}
          coupons={coupons}
          user={user}
          cart={cart}
          wishlistIds={wishlistIds}
          onAddToCart={handleAddToCart}
          onUpdateCartQty={handleUpdateCartQty}
          onClearCart={() => setCart([])}
          onToggleWishlist={handleToggleWishlist}
          onOpenInvoice={(ord) => setActiveInvoice(ord)}
          onRequireSignIn={() => setSignInOpen(true)}
          onOpenCartSignal={openCartSignal}
        />
      )}

      {/* Sign In / Sign Up Modal */}
      {signInOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-[#E8DCCB] bg-[#F7F2E9] p-7 shadow-2xl dark:border-[#2C2924] dark:bg-[#171512]">
            <div className="flex items-center justify-between">
              <div className="flex gap-4 border-b border-[#B08D57]/25 pb-2 text-xs font-semibold uppercase tracking-[0.18em]">
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('signin');
                    setAuthError('');
                  }}
                  className={authMode === 'signin' ? 'text-[#722F3F] underline decoration-2 underline-offset-8 dark:text-[#D9C5A0]' : 'text-[#656058]'}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('signup');
                    setAuthError('');
                  }}
                  className={authMode === 'signup' ? 'text-[#722F3F] underline decoration-2 underline-offset-8 dark:text-[#D9C5A0]' : 'text-[#656058]'}
                >
                  Create Account
                </button>
              </div>
              <button type="button" onClick={() => setSignInOpen(false)}>
                <X className="h-4 w-4 text-[#656058]" />
              </button>
            </div>

            <h3 className="font-display mt-5 text-3xl font-medium text-[#302725] dark:text-[#F7F2E9]">
              {authMode === 'signin' ? 'Welcome Back' : 'Join the Atelier'}
            </h3>
            <p className="mt-1 text-xs text-[#656058]">
              {authMode === 'signin'
                ? 'Sign in with your email & password or Google to access orders & GST invoices.'
                : 'Complete your boutique profile to unlock loyalty rewards & express checkout.'}
            </p>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setAuthError('');
                setAuthBusy(true);
                try {
                  if (authMode === 'signin') {
                    await signInWithEmailAndPassword(auth, authEmail.trim(), authPassword);
                    setSignInOpen(false);
                  } else {
                    const cred = await createUserWithEmailAndPassword(auth, authEmail.trim(), authPassword);
                    if (authFullName.trim()) {
                      await updateProfile(cred.user, { displayName: authFullName.trim() });
                    }
                    setSignInOpen(false);
                  }
                } catch (err: any) {
                  const code = err?.code || '';
                  if (authMode === 'signin' && (code === 'auth/user-not-found' || code === 'auth/invalid-credential')) {
                    // Auto-navigate to Sign Up with pre-filled email & password
                    setAuthMode('signup');
                    setAuthError('No account found for this email. Complete your details below to sign up.');
                  } else {
                    setAuthError(err?.message || 'Authentication failed. Please check your details.');
                  }
                } finally {
                  setAuthBusy(false);
                }
              }}
              className="mt-5 space-y-3 text-sm"
            >
              {authMode === 'signup' && (
                <>
                  <input
                    required
                    value={authFullName}
                    onChange={(e) => setAuthFullName(e.target.value)}
                    placeholder="Full Name"
                    className="w-full rounded-xl border border-[#B08D57]/35 bg-white/80 px-4 py-2.5 outline-none focus:border-[#722F3F] dark:bg-[#1E1B18]"
                  />
                  <input
                    value={authPhone}
                    onChange={(e) => setAuthPhone(e.target.value)}
                    placeholder="Phone Number (Optional)"
                    className="w-full rounded-xl border border-[#B08D57]/35 bg-white/80 px-4 py-2.5 outline-none focus:border-[#722F3F] dark:bg-[#1E1B18]"
                  />
                </>
              )}
              <input
                type="email"
                required
                value={authEmail}
                onChange={(e) => setAuthEmail(e.target.value)}
                placeholder="Email Address"
                className="w-full rounded-xl border border-[#B08D57]/35 bg-white/80 px-4 py-2.5 outline-none focus:border-[#722F3F] dark:bg-[#1E1B18]"
              />
              <input
                type="password"
                required
                minLength={6}
                value={authPassword}
                onChange={(e) => setAuthPassword(e.target.value)}
                placeholder="Password (min 6 characters)"
                className="w-full rounded-xl border border-[#B08D57]/35 bg-white/80 px-4 py-2.5 outline-none focus:border-[#722F3F] dark:bg-[#1E1B18]"
              />

              {authError && <p className="text-xs text-[#722F3F] dark:text-[#D9C5A0]">{authError}</p>}

              <button
                type="submit"
                disabled={authBusy}
                className="w-full rounded-full bg-[#722F3F] py-3 text-xs font-semibold uppercase tracking-[0.18em] text-white transition hover:bg-[#5A2330] disabled:opacity-50"
              >
                {authBusy ? 'Please wait...' : authMode === 'signin' ? 'Sign In' : 'Create Account'}
              </button>
            </form>

            <div className="my-4 flex items-center gap-3 text-[10px] uppercase tracking-widest text-[#656058]">
              <div className="h-[1px] flex-1 bg-[#B08D57]/25" />
              <span>or</span>
              <div className="h-[1px] flex-1 bg-[#B08D57]/25" />
            </div>

            <button
              type="button"
              onClick={handleGoogleSignIn}
              className="w-full rounded-full border border-[#302725] py-2.5 text-xs font-semibold uppercase tracking-[0.16em] text-[#302725] transition hover:bg-[#302725] hover:text-white dark:border-[#D9C5A0] dark:text-[#D9C5A0]"
            >
              Continue with Google
            </button>

            {/* Quick Demo Accounts (Admin & Customer) */}
            <div className="mt-5 border-t border-[#B08D57]/20 pt-4">
              <p className="mb-2.5 text-center text-[10px] font-semibold uppercase tracking-[0.2em] text-[#656058]">
                Quick Demo Access
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setUser({
                      id: 1,
                      uid: 'demo-admin',
                      email: 'admin@zariandivory.in',
                      fullName: 'Karthi (Atelier Admin)',
                      phone: '+91 80 4123 8900',
                      role: 'SUPER_ADMIN',
                      branchId: 1,
                      loyaltyPoints: 0,
                      birthday: null,
                      anniversary: null,
                      isActive: true,
                    });
                    setSignInOpen(false);
                    setView('admin');
                  }}
                  className="rounded-xl border border-[#722F3F]/30 bg-[#722F3F]/10 px-3 py-2 text-[11px] font-semibold text-[#722F3F] transition hover:bg-[#722F3F] hover:text-white dark:text-[#D9C5A0]"
                >
                  Admin &amp; POS
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setUser({
                      id: 2,
                      uid: 'demo-customer',
                      email: 'ananya@zariandivory.in',
                      fullName: 'Ananya Rao',
                      phone: '+91 98765 43210',
                      role: 'CUSTOMER',
                      branchId: null,
                      loyaltyPoints: 1250,
                      birthday: '1995-08-14',
                      anniversary: null,
                      isActive: true,
                    });
                    setSignInOpen(false);
                    setView('account');
                  }}
                  className="rounded-xl border border-[#B08D57]/40 bg-[#B08D57]/10 px-3 py-2 text-[11px] font-semibold text-[#302725] transition hover:bg-[#B08D57] hover:text-white dark:text-[#F7F2E9]"
                >
                  Customer Portal
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Printable Invoice / Thermal Receipt Modal */}
      {activeInvoice && (
        <InvoiceModal
          order={activeInvoice}
          settings={settings}
          onClose={() => setActiveInvoice(null)}
        />
      )}
    </div>
  );
}
