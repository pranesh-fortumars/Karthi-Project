import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  Gift,
  Heart,
  Instagram,
  MessageCircle,
  Minus,
  Plus,
  Search,
  ShoppingBag,
  Sparkles,
  Star,
  Truck,
  X,
} from 'lucide-react';
import type {
  CartItem,
  Category,
  Coupon,
  Order,
  Product,
  ProductVariant,
  StoreSettings,
  UserProfile,
} from '../types.ts';
import { formatDate, formatINR, INDIAN_STATES } from '../lib/format.ts';
import { authFetch, maybeAuthFetch } from '../lib/firebase.ts';

interface Props {
  settings: StoreSettings | null;
  categories: Category[];
  products: Product[];
  coupons: Coupon[];
  user: UserProfile | null;
  cart: CartItem[];
  wishlistIds: number[];
  onAddToCart: (item: CartItem) => void;
  onUpdateCartQty: (variantId: number, qty: number) => void;
  onClearCart: () => void;
  onToggleWishlist: (productId: number) => void;
  onOpenInvoice: (order: Order) => void;
  onRequireSignIn: () => void;
  onOpenCartSignal?: number;
  initialSection?: string;
}

const HERO_IMG = '/src/assets/images/hero_boutique_banner_1797614398831.jpg';
const LOOKBOOK_IMAGES = [
  { src: '/src/assets/images/hero_boutique_banner_1797614398831.jpg', label: 'Indiranagar Salon' },
  { src: '/src/assets/images/prod_banarasi_saree_1797614399750.jpg', label: 'Kashi Banarasi' },
  { src: '/src/assets/images/prod_chanderi_kurti_1797614398784.jpg', label: 'Chanderi Edit' },
  { src: '/src/assets/images/prod_bridal_lehenga_1797614399983.jpg', label: 'Bridal Couture' },
  { src: '/src/assets/images/prod_ivory_dress_1797614399945.jpg', label: 'Ivory Resort' },
  { src: '/src/assets/images/prod_blouse_accessories_1797614400936.jpg', label: 'Zari Finishing' },
];

interface BannerRow {
  slot: string;
  title: string;
  subtitle: string | null;
  ctaLabel: string | null;
  isActive: boolean;
}

const POLICY_COPY: Record<string, { title: string; body: string }> = {
  about: {
    title: 'Our Atelier',
    body: 'Founded in Bengaluru, Zari & Ivory works directly with master weaver clusters in Varanasi, Chanderi, and Kanchipuram. Every garment is cut in small batches using pure natural fibres, heirloom zari, and unbleached muslin packaging.',
  },
  contact: {
    title: 'Visit or Write to Us',
    body: 'Indiranagar Flagship Atelier: 42, 100 Feet Road, Bengaluru 560038. Jubilee Hills Salon: Plot 814, Road No. 36, Hyderabad. Store hours: Mon–Sun, 10:30 AM – 8:30 PM. Reach our stylists at concierge@zariandivory.in or +91 80 4123 8900.',
  },
  faq: {
    title: 'Frequently Asked Questions',
    body: 'Orders ship within 24–48 business hours across India. Complimentary shipping applies above ₹5,000. Silk and zari pieces carry a 7-day exchange window provided original tags and the tax invoice remain intact. Custom-tailored bridal lehengas are non-returnable.',
  },
  privacy: {
    title: 'Privacy Policy',
    body: 'We collect contact and shipping details solely to fulfill your orders, generate GST-compliant invoices, and manage loyalty rewards. Personal records are stored securely and never sold to third-party advertisers.',
  },
  terms: {
    title: 'Terms & Conditions',
    body: 'Prices are listed in Indian Rupees (INR). Applicable GST (CGST/SGST or IGST based on place of supply) is clearly itemized at checkout and on your downloadable PDF invoice. Minor weave variations celebrate the handloom origin of each piece.',
  },
  returns: {
    title: 'Return & Refund Policy',
    body: 'Eligible unworn pieces may be returned or exchanged within 7 days of delivery from your Customer Account portal. Approved refunds are processed back to the original payment method within 5–7 business days with a formal credit note.',
  },
};

export default function StorefrontView({
  settings,
  categories,
  products,
  coupons,
  user,
  cart,
  wishlistIds,
  onAddToCart,
  onUpdateCartQty,
  onClearCart,
  onToggleWishlist,
  onOpenInvoice,
  onRequireSignIn,
  onOpenCartSignal,
}: Props) {
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [collectionFilter, setCollectionFilter] = useState<'all' | 'new' | 'best'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'newest' | 'price_asc' | 'price_desc'>('newest');

  const [activeProduct, setActiveProduct] = useState<Product | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [selectedImage, setSelectedImage] = useState('');
  const [selectedVariant, setSelectedVariant] = useState<ProductVariant | null>(null);
  const [showSizeGuide, setShowSizeGuide] = useState(false);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewTitle, setReviewTitle] = useState('');
  const [reviewComment, setReviewComment] = useState('');
  const [reviewMsg, setReviewMsg] = useState('');

  const [cartOpen, setCartOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [compareIds, setCompareIds] = useState<number[]>([]);
  const [showCompare, setShowCompare] = useState(false);

  const [trackOpen, setTrackOpen] = useState(false);
  const [trackCode, setTrackCode] = useState('');
  const [trackResult, setTrackResult] = useState<any>(null);
  const [trackError, setTrackError] = useState('');

  const [infoKey, setInfoKey] = useState<string | null>(null);
  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [newsletterMsg, setNewsletterMsg] = useState('');

  // Checkout state
  const [custName, setCustName] = useState(user?.fullName ?? '');
  const [custPhone, setCustPhone] = useState(user?.phone ?? '');
  const [custEmail, setCustEmail] = useState(user?.email ?? '');
  const [addrLine1, setAddrLine1] = useState('');
  const [addrCity, setAddrCity] = useState('Bengaluru');
  const [addrStateCode, setAddrStateCode] = useState('29');
  const [addrPincode, setAddrPincode] = useState('560038');
  const [payMethod, setPayMethod] = useState<'UPI' | 'CREDIT_CARD' | 'DEBIT_CARD' | 'BANK_TRANSFER' | 'CASH'>('UPI');
  const [banners, setBanners] = useState<BannerRow[]>([]);
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<{ code: string; discountAmount: number; description: string } | null>(null);
  const [couponError, setCouponError] = useState('');
  const [giftCardInput, setGiftCardInput] = useState('');
  const [appliedGiftCard, setAppliedGiftCard] = useState<{ code: string; balance: number } | null>(null);
  const [giftCardError, setGiftCardError] = useState('');
  const [checkoutBusy, setCheckoutBusy] = useState(false);
  const [checkoutError, setCheckoutError] = useState('');
  const [confirmedOrder, setConfirmedOrder] = useState<Order | null>(null);

  useEffect(() => {
    if (onOpenCartSignal && onOpenCartSignal > 0) setCartOpen(true);
  }, [onOpenCartSignal]);

  useEffect(() => {
    if (user) {
      if (!custName) setCustName(user.fullName);
      if (!custEmail) setCustEmail(user.email);
      if (!custPhone && user.phone) setCustPhone(user.phone);
    }
  }, [user]);

  useEffect(() => {
    fetch('/api/banners')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.banners) setBanners(d.banners);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    let key = '';
    try {
      key = sessionStorage.getItem('zi_cart_session') ?? '';
      if (!key) {
        key = `cart-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        sessionStorage.setItem('zi_cart_session', key);
      }
    } catch {
      return;
    }
    const timer = setTimeout(() => {
      maybeAuthFetch('/api/carts/heartbeat', {
        method: 'POST',
        body: JSON.stringify({
          sessionKey: key,
          items: cart.map((c) => ({ name: c.productName, qty: c.quantity, price: c.unitPrice })),
        }),
      }).catch(() => {});
    }, 900);
    return () => clearTimeout(timer);
  }, [cart]);

  const filteredProducts = useMemo(() => {
    let list = [...products];
    if (selectedCategory !== 'all') {
      list = list.filter((p) => p.categorySlug === selectedCategory);
    }
    if (collectionFilter === 'new') list = list.filter((p) => p.isNewArrival);
    if (collectionFilter === 'best') list = list.filter((p) => p.isBestSeller);
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.fabric.toLowerCase().includes(q) ||
          p.collectionName.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q)
      );
    }
    if (sortBy === 'price_asc') {
      list.sort((a, b) => Number(a.discountPrice ?? a.price) - Number(b.discountPrice ?? b.price));
    } else if (sortBy === 'price_desc') {
      list.sort((a, b) => Number(b.discountPrice ?? b.price) - Number(a.discountPrice ?? a.price));
    }
    return list;
  }, [products, selectedCategory, collectionFilter, searchQuery, sortBy]);

  const openProduct = async (p: Product) => {
    setActiveProduct(p);
    setSelectedImage(p.imageUrl ?? '');
    setSelectedVariant(p.variants[0] ?? null);
    setReviewMsg('');
    setDetailLoading(true);
    try {
      const res = await fetch(`/api/products/${p.slug}`);
      if (res.ok) {
        const data = await res.json();
        setActiveProduct(data.product);
        setSelectedImage(data.product.imageUrl ?? data.product.galleryUrls?.[0] ?? '');
        setSelectedVariant(data.product.variants?.[0] ?? null);
      }
    } finally {
      setDetailLoading(false);
    }
  };

  const cartSubtotal = useMemo(
    () => cart.reduce((acc, it) => acc + it.unitPrice * it.quantity, 0),
    [cart]
  );

  const shippingThreshold = Number(settings?.freeShippingAbove ?? 5000);
  const shippingFee = cartSubtotal === 0 || cartSubtotal - (appliedCoupon?.discountAmount ?? 0) >= shippingThreshold
    ? 0
    : Number(settings?.shippingCharge ?? 150);

  const estTax = useMemo(() => {
    const disc = appliedCoupon?.discountAmount ?? 0;
    return cart.reduce((acc, it) => {
      const gross = it.unitPrice * it.quantity;
      const share = cartSubtotal > 0 ? (gross / cartSubtotal) * disc : 0;
      const taxable = Math.max(0, gross - share);
      return acc + taxable * (it.taxRate / 100);
    }, 0);
  }, [cart, cartSubtotal, appliedCoupon]);

  const estGrandTotal = Math.round(cartSubtotal - (appliedCoupon?.discountAmount ?? 0) + estTax + shippingFee);
  const estGiftCardApplied = appliedGiftCard ? Math.min(appliedGiftCard.balance, Math.max(0, estGrandTotal)) : 0;
  const estPayable = Math.max(0, estGrandTotal - estGiftCardApplied);

  const handleApplyCoupon = async () => {
    setCouponError('');
    if (!couponInput.trim()) return;
    const res = await fetch('/api/coupons/validate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: couponInput.trim(), subtotal: cartSubtotal }),
    });
    const data = await res.json();
    if (!res.ok) {
      setAppliedCoupon(null);
      setCouponError(data.error ?? 'Invalid coupon');
      return;
    }
    setAppliedCoupon(data.coupon);
  };

  const handleApplyGiftCard = async () => {
    setGiftCardError('');
    if (!giftCardInput.trim()) return;
    const res = await fetch('/api/gift-cards/validate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: giftCardInput.trim() }),
    });
    const data = await res.json();
    if (!res.ok) {
      setAppliedGiftCard(null);
      setGiftCardError(data.error ?? 'Invalid gift card');
      return;
    }
    setAppliedGiftCard({ code: data.giftCard.code, balance: Number(data.giftCard.balance) });
  };

  const handleCheckoutSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCheckoutError('');
    setCheckoutBusy(true);
    try {
      const stateName = INDIAN_STATES.find((s) => s.code === addrStateCode)?.name ?? 'Karnataka';
      const res = await maybeAuthFetch('/api/orders/online-checkout', {
        method: 'POST',
        body: JSON.stringify({
          items: cart.map((c) => ({ variantId: c.variantId, quantity: c.quantity })),
          customer: { name: custName, phone: custPhone, email: custEmail },
          address: { line1: addrLine1, city: addrCity, state: stateName, stateCode: addrStateCode, pincode: addrPincode },
          paymentMethod: payMethod,
          couponCode: appliedCoupon?.code ?? '',
          giftCardCode: appliedGiftCard?.code ?? '',
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setCheckoutError(data.error ?? 'Unable to complete order.');
        return;
      }
      setConfirmedOrder(data.order);
      onClearCart();
      setAppliedCoupon(null);
      setAppliedGiftCard(null);
      setGiftCardInput('');
      setCheckoutOpen(false);
      setCartOpen(false);
    } catch {
      setCheckoutError('Network error. Please try again.');
    } finally {
      setCheckoutBusy(false);
    }
  };

  const handleTrackOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setTrackError('');
    setTrackResult(null);
    const res = await fetch(`/api/track-order?code=${encodeURIComponent(trackCode.trim())}`);
    const data = await res.json();
    if (!res.ok) {
      setTrackError(data.error ?? 'Order not found.');
      return;
    }
    setTrackResult(data.order);
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProduct) return;
    if (!user) {
      onRequireSignIn();
      return;
    }
    const res = await authFetch(`/api/products/${activeProduct.id}/reviews`, {
      method: 'POST',
      body: JSON.stringify({ rating: reviewRating, title: reviewTitle, comment: reviewComment }),
    });
    const data = await res.json();
    if (!res.ok) {
      setReviewMsg(data.error ?? 'Could not submit review.');
      return;
    }
    setActiveProduct((prev) =>
      prev ? { ...prev, reviews: [data.review, ...(prev.reviews ?? [])] } : prev
    );
    setReviewTitle('');
    setReviewComment('');
    setReviewMsg('Thank you — your review is live.');
  };

  const handleNewsletter = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/newsletter', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: newsletterEmail }),
    });
    const data = await res.json();
    setNewsletterMsg(data.message ?? data.error ?? '');
    if (res.ok) setNewsletterEmail('');
  };

  const quickAdd = (p: Product, e: React.MouseEvent) => {
    e.stopPropagation();
    const v = p.variants.find((x) => x.stockQty - x.reservedQty > 0) ?? p.variants[0];
    if (!v) return;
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
      maxStock: Math.max(1, v.stockQty - v.reservedQty),
    });
    setCartOpen(true);
  };

  const toggleCompare = (id: number, e: React.MouseEvent) => {
    e.stopPropagation();
    setCompareIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : prev.length < 3 ? [...prev, id] : prev));
  };

  const announcementBanner = banners.find((b) => b.slot === 'ANNOUNCEMENT' && b.isActive);
  const heroBanner = banners.find((b) => b.slot === 'HERO' && b.isActive);
  const whatsappDigits = (settings?.phone ?? '918041238900').replace(/\D/g, '') || '918041238900';
  const relatedProducts = activeProduct
    ? products.filter((p) => p.categoryId === activeProduct.categoryId && p.id !== activeProduct.id).slice(0, 3)
    : [];

  return (
    <div className="min-h-screen bg-[#FAF8F4] text-[#171614] dark:bg-[#11100E] dark:text-[#F4F1EB]">
      {/* Optional Slim Announcement Strip */}
      {announcementBanner && (
        <div className="bg-[#171614] px-4 py-1.5 text-center text-[11px] font-medium tracking-wide text-[#E6D5B8]">
          {announcementBanner.title}
          {announcementBanner.subtitle ? ` · ${announcementBanner.subtitle}` : ''}
        </div>
      )}

      {/* Section 1: Editorial Campaign Hero */}
      <section className="relative h-[540px] w-full overflow-hidden md:h-[620px]">
        <img
          src={HERO_IMG}
          alt="Zari & Ivory handwoven Banarasi silk saree draped in morning sunlight"
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover object-center"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-black/75 via-black/40 to-transparent" />
        <div className="absolute inset-0 mx-auto flex max-w-7xl flex-col justify-end px-6 pb-16 md:justify-center md:pb-0">
          <p className="text-xs font-medium tracking-[0.2em] text-[#E6D5B8]">
            Autumn–Winter Couture · Bengaluru &amp; Hyderabad
          </p>
          <h1
            className="mt-3 max-w-xl font-display text-5xl font-medium leading-[1.06] text-[#FAF8F4] md:text-6xl"
            style={{ textWrap: 'balance' }}
          >
            {heroBanner?.title ?? 'Handwoven silk, tailored for quiet permanence'}
          </h1>
          <p className="mt-4 max-w-md text-sm leading-relaxed text-[#EBE5DA]">
            {heroBanner?.subtitle ?? 'Small-batch Banarasi sarees, Chanderi kurtis, and bridal ensembles finished by master karigars—available online and in our flagship salons.'}
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-4">
            <a
              href="#catalog"
              className="flex items-center gap-2 bg-[#FAF8F4] px-6 py-3 text-xs font-semibold tracking-wider text-[#171614] transition-colors hover:bg-[#D9C5A0]"
            >
              {heroBanner?.ctaLabel ?? 'Explore Collection'}
              <ArrowRight className="h-3.5 w-3.5" />
            </a>
            <button
              onClick={() => setTrackOpen(true)}
              className="border border-[#FAF8F4]/50 px-5 py-3 text-xs font-medium tracking-wider text-[#FAF8F4] transition-colors hover:border-[#FAF8F4] hover:bg-white/10"
            >
              Track Order
            </button>
          </div>
        </div>
      </section>

      {/* Section 2: Curated Shop Catalog */}
      <section id="catalog" className="mx-auto max-w-7xl px-6 py-16">
        <div className="flex flex-col justify-between gap-6 border-b border-[#E6E0D6] pb-8 dark:border-[#2C2924] lg:flex-row lg:items-end">
          <div>
            <p className="text-xs text-[#656058] dark:text-[#ADA599]">
              Curated Wardrobe · {filteredProducts.length} Pieces
            </p>
            <h2 className="mt-1 font-display text-4xl font-medium">The Atelier Collection</h2>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#8E877B]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search sarees, fabric, SKU..."
                className="w-56 rounded-lg border border-[#DDD6C9] bg-white py-2 pl-9 pr-3 text-xs outline-none focus:border-[#B08D57] dark:border-[#34302A] dark:bg-[#191714]"
              />
            </div>

            <div className="flex items-center gap-1 rounded-lg bg-[#EDE8DE] p-1 dark:bg-[#1F1C18]">
              {([
                ['all', 'All'],
                ['new', 'New Arrivals'],
                ['best', 'Best Sellers'],
              ] as const).map(([key, label]) => (
                <button
                  key={key}
                  onClick={() => setCollectionFilter(key)}
                  className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                    collectionFilter === key
                      ? 'bg-white text-[#171614] shadow-xs dark:bg-[#11100E] dark:text-[#F4F1EB]'
                      : 'text-[#656058] hover:text-[#171614] dark:text-[#ADA599]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'newest' | 'price_asc' | 'price_desc')}
              className="rounded-lg border border-[#DDD6C9] bg-white px-3 py-2 text-xs outline-none focus:border-[#B08D57] dark:border-[#34302A] dark:bg-[#191714]"
            >
              <option value="newest">Sort: Featured</option>
              <option value="price_asc">Price: Low to High</option>
              <option value="price_desc">Price: High to Low</option>
            </select>
          </div>
        </div>

        {/* Category Tabs */}
        <div className="mt-5 flex gap-5 overflow-x-auto pb-2">
          <button
            onClick={() => setSelectedCategory('all')}
            className={`whitespace-nowrap border-b-2 pb-1.5 text-xs font-medium transition-colors ${
              selectedCategory === 'all'
                ? 'border-[#171614] text-[#171614] dark:border-[#D9C5A0] dark:text-[#F4F1EB]'
                : 'border-transparent text-[#656058] hover:text-[#171614] dark:text-[#ADA599]'
            }`}
          >
            All Categories
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              onClick={() => setSelectedCategory(cat.slug)}
              className={`whitespace-nowrap border-b-2 pb-1.5 text-xs font-medium transition-colors ${
                selectedCategory === cat.slug
                  ? 'border-[#171614] text-[#171614] dark:border-[#D9C5A0] dark:text-[#F4F1EB]'
                  : 'border-transparent text-[#656058] hover:text-[#171614] dark:text-[#ADA599]'
              }`}
            >
              {cat.name}
            </button>
          ))}
        </div>

        {/* 3-Column Luxury Product Grid */}
        {filteredProducts.length === 0 ? (
          <div className="mt-16 rounded-xl border border-[#E6E0D6] bg-white py-16 text-center dark:border-[#2C2924] dark:bg-[#191714]">
            <p className="font-display text-2xl">No pieces match this filter</p>
            <button
              onClick={() => {
                setSelectedCategory('all');
                setCollectionFilter('all');
                setSearchQuery('');
              }}
              className="mt-4 text-xs font-medium underline underline-offset-4"
            >
              Reset all filters
            </button>
          </div>
        ) : (
          <div className="mt-8 grid grid-cols-1 gap-x-7 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
            {filteredProducts.map((p) => {
              const displayPrice = Number(p.discountPrice ?? p.price);
              const hasDiscount = p.discountPrice && Number(p.discountPrice) < Number(p.price);
              const isWish = wishlistIds.includes(p.id);
              const inStock = (p.totalStock ?? 0) > 0;
              return (
                <article
                  key={p.id}
                  onClick={() => openProduct(p)}
                  className="group cursor-pointer"
                >
                  <div className="relative aspect-[3/4] w-full overflow-hidden bg-[#ECE7DD] dark:bg-[#1E1B17]">
                    {p.imageUrl ? (
                      <img
                        src={p.imageUrl}
                        alt={p.name}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center font-display text-xl text-[#8E877B]">
                        {p.name}
                      </div>
                    )}
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleWishlist(p.id);
                      }}
                      aria-label="Toggle wishlist"
                      className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-[#171614] transition-colors hover:bg-white dark:bg-[#171614]/85 dark:text-[#F4F1EB]"
                    >
                      <Heart className={`h-4 w-4 ${isWish ? 'fill-[#B67D7E] text-[#B67D7E]' : ''}`} />
                    </button>
                    <div className="absolute inset-x-3 bottom-3 flex translate-y-2 items-center gap-2 opacity-0 transition-all duration-200 group-hover:translate-y-0 group-hover:opacity-100">
                      <button
                        onClick={(e) => quickAdd(p, e)}
                        disabled={!inStock}
                        className="flex-1 bg-[#171614] py-2.5 text-xs font-medium text-[#FAF8F4] hover:bg-[#2F2B25] disabled:opacity-50"
                      >
                        {inStock ? 'Quick Add to Bag' : 'Out of Stock'}
                      </button>
                      <button
                        onClick={(e) => toggleCompare(p.id, e)}
                        className="bg-white/95 px-3 py-2.5 text-xs font-medium text-[#171614] hover:bg-white"
                      >
                        {compareIds.includes(p.id) ? 'Added' : 'Compare'}
                      </button>
                    </div>
                  </div>
                  <div className="mt-3.5 space-y-1">
                    <div className="flex items-center justify-between text-[11px] text-[#656058] dark:text-[#ADA599]">
                      <span>{p.categoryName} · {p.fabric}</span>
                      <span>{inStock ? `${p.totalStock} in stock` : 'Sold out'}</span>
                    </div>
                    <h3 className="text-[15px] font-medium leading-snug group-hover:text-[#B08D57] transition-colors">
                      {p.name}
                    </h3>
                    <div className="flex items-baseline gap-2.5 text-sm tabular-nums">
                      <span className="font-semibold">{formatINR(displayPrice)}</span>
                      {hasDiscount && (
                        <span className="text-xs text-[#8E877B] line-through">{formatINR(p.price)}</span>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Section 3: Craftsmanship Story & Offers */}
      <section className="border-y border-[#E6E0D6] bg-[#F3EFE8] py-16 dark:border-[#2C2924] dark:bg-[#171512]">
        <div className="mx-auto grid max-w-7xl grid-cols-1 gap-12 px-6 lg:grid-cols-2 lg:items-center">
          <div>
            <p className="text-xs text-[#656058] dark:text-[#ADA599]">Craft &amp; Provenance</p>
            <h2 className="mt-2 font-display text-4xl font-medium leading-tight">
              Direct from artisan looms to your wardrobe
            </h2>
            <p className="mt-4 max-w-lg text-sm leading-relaxed text-[#4A4640] dark:text-[#C8C0B4]">
              Every Zari &amp; Ivory garment carries an individual SKU, weave specification, and transparent GST billing—whether selected in person at our Indiranagar and Jubilee Hills ateliers or shipped nationwide in muslin garment bags.
            </p>
            <div className="mt-8 grid grid-cols-3 gap-6 border-t border-[#DCD4C6] pt-6 dark:border-[#2E2A25]">
              <div>
                <p className="font-display text-3xl font-medium tabular-nums">140+</p>
                <p className="mt-0.5 text-xs text-[#656058] dark:text-[#ADA599]">Weaving hours per saree</p>
              </div>
              <div>
                <p className="font-display text-3xl font-medium tabular-nums">2</p>
                <p className="mt-0.5 text-xs text-[#656058] dark:text-[#ADA599]">Flagship boutique salons</p>
              </div>
              <div>
                <p className="font-display text-3xl font-medium tabular-nums">7 Days</p>
                <p className="mt-0.5 text-xs text-[#656058] dark:text-[#ADA599]">Exchange assurance</p>
              </div>
            </div>
          </div>

          <div className="space-y-4">
            <p className="text-xs font-medium text-[#656058] dark:text-[#ADA599]">Active Privileges &amp; Testimonials</p>
            {coupons.slice(0, 2).map((c) => (
              <div
                key={c.id}
                className="flex items-center justify-between gap-4 border border-[#DCD4C6] bg-[#FAF8F4] p-5 dark:border-[#2E2A25] dark:bg-[#1E1B17]"
              >
                <div>
                  <p className="font-mono text-sm font-semibold tracking-wider text-[#B08D57]">{c.code}</p>
                  <p className="mt-1 text-xs text-[#4A4640] dark:text-[#C8C0B4]">{c.description}</p>
                </div>
                <button
                  onClick={() => {
                    setCouponInput(c.code);
                    setCartOpen(true);
                  }}
                  className="whitespace-nowrap border border-[#171614] px-3 py-1.5 text-xs font-medium hover:bg-[#171614] hover:text-[#FAF8F4] dark:border-[#D9C5A0] dark:hover:bg-[#D9C5A0] dark:hover:text-[#171614]"
                >
                  Use Code
                </button>
              </div>
            ))}
            <blockquote className="border border-[#DCD4C6] bg-[#FAF8F4] p-5 dark:border-[#2E2A25] dark:bg-[#1E1B17]">
              <p className="font-display text-xl italic leading-snug">
                “The Kashi Banarasi drape exceeded every expectation—lightweight, luminous, and packaged like an heirloom gift.”
              </p>
              <footer className="mt-2 text-xs text-[#656058] dark:text-[#ADA599]">
                Kavya Subramanian · Bengaluru · Verified Collector
              </footer>
            </blockquote>
          </div>
        </div>
      </section>

      {/* Section 4: Curated Atelier Lookbook & Social Journal */}
      <section className="mx-auto max-w-7xl px-6 py-16">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="flex items-center gap-1.5 text-xs text-[#656058] dark:text-[#ADA599]">
              <Instagram className="h-3.5 w-3.5 text-[#B08D57]" /> @zariandivory · Lookbook
            </p>
            <h2 className="mt-1 font-display text-3xl font-medium">Seen in the Salon</h2>
          </div>
          <a
            href={`https://wa.me/${whatsappDigits}?text=${encodeURIComponent('Hello Zari & Ivory! I would like styling assistance.')}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 border border-[#171614] px-4 py-2 text-xs font-medium transition-colors hover:bg-[#171614] hover:text-[#FAF8F4] dark:border-[#D9C5A0] dark:hover:bg-[#D9C5A0] dark:hover:text-[#171614]"
          >
            <MessageCircle className="h-3.5 w-3.5" />
            WhatsApp Stylist
          </a>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {LOOKBOOK_IMAGES.map((img) => (
            <div key={img.label} className="group relative aspect-[3/4] overflow-hidden bg-[#ECE7DD]">
              <img
                src={img.src}
                alt={img.label}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
              />
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/65 to-transparent px-3 py-2 text-[11px] font-medium text-[#FAF8F4]">
                {img.label}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-[#171614] text-[#EBE5DA]">
        <div className="mx-auto grid max-w-7xl grid-cols-1 gap-10 px-6 py-14 md:grid-cols-4">
          <div className="md:col-span-2">
            <p className="font-display text-3xl font-medium text-[#FAF8F4]">{settings?.boutiqueName ?? 'Zari & Ivory'}</p>
            <p className="mt-2 max-w-sm text-xs leading-relaxed text-[#ADA599]">
              {settings?.address}, {settings?.city}, {settings?.state} · {settings?.phone}
            </p>
            <a
              href={`https://wa.me/${whatsappDigits}`}
              target="_blank"
              rel="noreferrer"
              className="mt-3 inline-flex items-center gap-1.5 text-xs text-[#D9C5A0] hover:underline"
            >
              <MessageCircle className="h-3.5 w-3.5" /> Chat on WhatsApp
            </a>
            <form onSubmit={handleNewsletter} className="mt-5 flex max-w-sm gap-2">
              <input
                type="email"
                required
                value={newsletterEmail}
                onChange={(e) => setNewsletterEmail(e.target.value)}
                placeholder="Your email for private previews"
                className="flex-1 border border-[#3A352E] bg-[#221F1B] px-3 py-2 text-xs text-[#FAF8F4] outline-none focus:border-[#D9C5A0]"
              />
              <button
                type="submit"
                className="bg-[#D9C5A0] px-4 py-2 text-xs font-semibold text-[#171614] hover:bg-[#E7D8BA]"
              >
                Join
              </button>
            </form>
            {newsletterMsg && <p className="mt-2 text-xs text-[#D9C5A0]">{newsletterMsg}</p>}
          </div>

          <div className="space-y-2 text-xs">
            <p className="font-semibold text-[#FAF8F4]">Boutique</p>
            <button onClick={() => setInfoKey('about')} className="block text-[#ADA599] hover:text-[#FAF8F4]">About Us</button>
            <button onClick={() => setInfoKey('contact')} className="block text-[#ADA599] hover:text-[#FAF8F4]">Contact &amp; Salons</button>
            <button onClick={() => setTrackOpen(true)} className="block text-[#ADA599] hover:text-[#FAF8F4]">Track Order</button>
            <button onClick={() => setInfoKey('faq')} className="block text-[#ADA599] hover:text-[#FAF8F4]">FAQ</button>
          </div>

          <div className="space-y-2 text-xs">
            <p className="font-semibold text-[#FAF8F4]">Policies</p>
            <button onClick={() => setInfoKey('returns')} className="block text-[#ADA599] hover:text-[#FAF8F4]">Return &amp; Refund Policy</button>
            <button onClick={() => setInfoKey('privacy')} className="block text-[#ADA599] hover:text-[#FAF8F4]">Privacy Policy</button>
            <button onClick={() => setInfoKey('terms')} className="block text-[#ADA599] hover:text-[#FAF8F4]">Terms &amp; Conditions</button>
            <p className="pt-2 text-[11px] text-[#7D776C]">GSTIN: {settings?.gstin ?? '29AAACZ1234F1Z5'}</p>
          </div>
        </div>
        <div className="border-t border-[#2A2621] py-4 text-center text-[11px] text-[#8E877B]">
          © {new Date().getFullYear()} {settings?.boutiqueName ?? 'Zari & Ivory'}. All rights reserved.
        </div>
      </footer>

      {/* Compare Bar */}
      {compareIds.length > 0 && (
        <div className="fixed bottom-4 left-1/2 z-30 flex -translate-x-1/2 items-center gap-4 rounded-xl border border-[#2C2924] bg-[#171614] px-5 py-3 text-xs text-[#FAF8F4] shadow-xl">
          <span>{compareIds.length} selected to compare</span>
          <button onClick={() => setShowCompare(true)} className="font-semibold text-[#D9C5A0] underline underline-offset-4">
            Compare Pieces
          </button>
          <button onClick={() => setCompareIds([])} className="text-[#ADA599] hover:text-white">
            Clear
          </button>
        </div>
      )}

      {/* Compare Modal */}
      {showCompare && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-4xl overflow-x-auto rounded-xl border border-[#E6E0D6] bg-white p-6 dark:border-[#2C2924] dark:bg-[#171512]">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-display text-2xl font-medium">Piece Comparison</h3>
              <button onClick={() => setShowCompare(false)} className="p-1"><X className="h-4 w-4" /></button>
            </div>
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#E6E0D6] dark:border-[#2C2924]">
                  <th className="py-2 pr-4 text-[#656058]">Attribute</th>
                  {products.filter((p) => compareIds.includes(p.id)).map((p) => (
                    <th key={p.id} className="min-w-[160px] px-3 py-2 font-medium">{p.name}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EDE8DE] dark:divide-[#26231E]">
                <tr>
                  <td className="py-2.5 text-[#656058]">Price</td>
                  {products.filter((p) => compareIds.includes(p.id)).map((p) => (
                    <td key={p.id} className="px-3 py-2.5 font-semibold tabular-nums">{formatINR(p.discountPrice ?? p.price)}</td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2.5 text-[#656058]">Fabric</td>
                  {products.filter((p) => compareIds.includes(p.id)).map((p) => (
                    <td key={p.id} className="px-3 py-2.5">{p.fabric}</td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2.5 text-[#656058]">Collection</td>
                  {products.filter((p) => compareIds.includes(p.id)).map((p) => (
                    <td key={p.id} className="px-3 py-2.5">{p.collectionName}</td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2.5 text-[#656058]">Available Stock</td>
                  {products.filter((p) => compareIds.includes(p.id)).map((p) => (
                    <td key={p.id} className="px-3 py-2.5 tabular-nums">{p.totalStock ?? 0} units</td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Product Details Modal (PDP) */}
      {activeProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="grid max-h-[92vh] w-full max-w-5xl grid-cols-1 overflow-y-auto rounded-xl border border-[#E6E0D6] bg-[#FAF8F4] shadow-2xl dark:border-[#2C2924] dark:bg-[#171512] md:grid-cols-2">
            {/* Gallery */}
            <div className="bg-[#ECE7DD] p-5 dark:bg-[#1E1B17]">
              <div className="aspect-[3/4] w-full overflow-hidden">
                <img
                  src={selectedImage || activeProduct.imageUrl || HERO_IMG}
                  alt={activeProduct.name}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              </div>
              {activeProduct.galleryUrls?.length > 1 && (
                <div className="mt-3 flex gap-2">
                  {activeProduct.galleryUrls.map((img, i) => (
                    <button
                      key={i}
                      onClick={() => setSelectedImage(img)}
                      className={`h-16 w-12 overflow-hidden border-2 ${selectedImage === img ? 'border-[#171614]' : 'border-transparent'}`}
                    >
                      <img src={img} alt="Gallery thumb" className="h-full w-full object-cover" />
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Purchase Module */}
            <div className="relative flex flex-col p-6 md:p-8">
              <button
                onClick={() => setActiveProduct(null)}
                aria-label="Close product"
                className="absolute right-5 top-5 rounded-lg p-1.5 text-[#656058] hover:bg-[#EDE8DE] dark:hover:bg-[#2A2621]"
              >
                <X className="h-4 w-4" />
              </button>

              <p className="text-xs text-[#656058] dark:text-[#ADA599]">
                {activeProduct.categoryName} · {activeProduct.collectionName}
              </p>
              <h2 className="mt-1 pr-8 font-display text-3xl font-medium leading-tight">{activeProduct.name}</h2>

              <div className="mt-3 flex items-baseline gap-3 tabular-nums">
                <span className="text-2xl font-semibold">
                  {formatINR(selectedVariant?.priceOverride ?? activeProduct.discountPrice ?? activeProduct.price)}
                </span>
                {activeProduct.discountPrice && Number(activeProduct.discountPrice) < Number(activeProduct.price) && (
                  <span className="text-sm text-[#8E877B] line-through">{formatINR(activeProduct.price)}</span>
                )}
                <span className="text-xs text-[#656058]">+ {Number(activeProduct.taxRate ?? 12)}% GST</span>
              </div>

              <p className="mt-4 text-xs leading-relaxed text-[#4A4640] dark:text-[#C8C0B4]">{activeProduct.description}</p>

              {/* Variants */}
              <div className="mt-6">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium">Select Size &amp; Colour</span>
                  <button
                    onClick={() => setShowSizeGuide(!showSizeGuide)}
                    className="text-[#B08D57] underline underline-offset-2"
                  >
                    Size Guide
                  </button>
                </div>
                {showSizeGuide && (
                  <div className="mt-2 border border-[#DCD4C6] bg-white p-3 text-[11px] dark:border-[#2E2A25] dark:bg-[#1E1B17]">
                    <p className="font-semibold">Boutique Standard Fit (inches)</p>
                    <p className="mt-1 text-[#656058]">XS: Bust 32 · S: Bust 34 · M: Bust 36 · L: Bust 38 · XL: Bust 40 · Sarees: 5.5m + 0.8m blouse</p>
                  </div>
                )}
                <div className="mt-2 grid grid-cols-2 gap-2">
                  {activeProduct.variants.map((v) => {
                    const avail = Math.max(0, v.stockQty - v.reservedQty);
                    const active = selectedVariant?.id === v.id;
                    return (
                      <button
                        key={v.id}
                        onClick={() => setSelectedVariant(v)}
                        className={`flex items-center justify-between rounded-lg border px-3 py-2 text-left text-xs transition-colors ${
                          active
                            ? 'border-[#171614] bg-[#171614] text-[#FAF8F4] dark:border-[#D9C5A0] dark:bg-[#D9C5A0] dark:text-[#171614]'
                            : 'border-[#DDD6C9] bg-white hover:border-[#B08D57] dark:border-[#34302A] dark:bg-[#1F1C18]'
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          <span className="h-3 w-3 rounded-full border border-black/15" style={{ backgroundColor: v.colorHex }} />
                          <span>{v.size} · {v.color}</span>
                        </span>
                        <span className={`tabular-nums text-[10px] ${active ? 'opacity-80' : 'text-[#656058]'}`}>
                          {avail > 0 ? avail : 'Out'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="mt-6 flex flex-wrap gap-3">
                <button
                  disabled={!selectedVariant || selectedVariant.stockQty - selectedVariant.reservedQty <= 0}
                  onClick={() => {
                    if (!selectedVariant) return;
                    onAddToCart({
                      productId: activeProduct.id,
                      variantId: selectedVariant.id,
                      productName: activeProduct.name,
                      imageUrl: activeProduct.imageUrl,
                      sku: selectedVariant.sku,
                      hsnCode: activeProduct.hsnCode,
                      size: selectedVariant.size,
                      color: selectedVariant.color,
                      unitPrice: Number(selectedVariant.priceOverride ?? activeProduct.discountPrice ?? activeProduct.price),
                      taxRate: Number(activeProduct.taxRate ?? 12),
                      quantity: 1,
                      maxStock: Math.max(1, selectedVariant.stockQty - selectedVariant.reservedQty),
                    });
                    setActiveProduct(null);
                    setCartOpen(true);
                  }}
                  className="flex-1 bg-[#171614] py-3 text-xs font-semibold tracking-wider text-[#FAF8F4] transition-colors hover:bg-[#2F2B25] disabled:opacity-40 dark:bg-[#D9C5A0] dark:text-[#171614]"
                >
                  Add to Bag
                </button>
                <button
                  disabled={!selectedVariant || selectedVariant.stockQty - selectedVariant.reservedQty <= 0}
                  onClick={() => {
                    if (!selectedVariant) return;
                    onAddToCart({
                      productId: activeProduct.id,
                      variantId: selectedVariant.id,
                      productName: activeProduct.name,
                      imageUrl: activeProduct.imageUrl,
                      sku: selectedVariant.sku,
                      hsnCode: activeProduct.hsnCode,
                      size: selectedVariant.size,
                      color: selectedVariant.color,
                      unitPrice: Number(selectedVariant.priceOverride ?? activeProduct.discountPrice ?? activeProduct.price),
                      taxRate: Number(activeProduct.taxRate ?? 12),
                      quantity: 1,
                      maxStock: Math.max(1, selectedVariant.stockQty - selectedVariant.reservedQty),
                    });
                    setActiveProduct(null);
                    setCheckoutOpen(true);
                  }}
                  className="border border-[#171614] px-5 py-3 text-xs font-semibold tracking-wider transition-colors hover:bg-[#EDE8DE] disabled:opacity-40 dark:border-[#D9C5A0] dark:hover:bg-[#2A2621]"
                >
                  Buy Now
                </button>
                <button
                  onClick={() => onToggleWishlist(activeProduct.id)}
                  className="border border-[#171614] px-4 py-3 text-xs font-medium dark:border-[#D9C5A0]"
                >
                  <Heart className={`h-4 w-4 ${wishlistIds.includes(activeProduct.id) ? 'fill-[#B67D7E] text-[#B67D7E]' : ''}`} />
                </button>
              </div>

              {/* Specs */}
              <div className="mt-6 space-y-1.5 border-t border-[#E6E0D6] pt-4 text-xs text-[#4A4640] dark:border-[#2C2924] dark:text-[#C8C0B4]">
                <p><span className="font-medium text-[#171614] dark:text-[#F4F1EB]">Fabric:</span> {activeProduct.fabric}</p>
                <p><span className="font-medium text-[#171614] dark:text-[#F4F1EB]">Care:</span> {activeProduct.careInstructions}</p>
                <p><span className="font-medium text-[#171614] dark:text-[#F4F1EB]">SKU / HSN:</span> <span className="font-mono">{selectedVariant?.sku ?? activeProduct.sku}</span> / <span className="font-mono">{activeProduct.hsnCode}</span></p>
                <p className="flex items-center gap-1.5"><Truck className="h-3.5 w-3.5 text-[#B08D57]" /> Delivery: {activeProduct.deliveryEstimate} · {activeProduct.returnEligible ? '7-day exchange eligible' : 'Final sale'}</p>
              </div>

              {/* Reviews */}
              <div className="mt-6 border-t border-[#E6E0D6] pt-4 dark:border-[#2C2924]">
                <h4 className="text-xs font-semibold">Customer Reviews ({activeProduct.reviews?.length ?? 0})</h4>
                {detailLoading && <p className="mt-2 text-xs text-[#656058]">Loading reviews...</p>}
                <div className="mt-3 space-y-3">
                  {(activeProduct.reviews ?? []).slice(0, 3).map((r) => (
                    <div key={r.id} className="border-b border-[#EDE8DE] pb-2 text-xs dark:border-[#26231E]">
                      <div className="flex items-center justify-between">
                        <span className="font-medium">{r.customerName}</span>
                        <span className="flex items-center gap-0.5 text-[#B08D57]">
                          {Array.from({ length: r.rating }).map((_, i) => <Star key={i} className="h-3 w-3 fill-current" />)}
                        </span>
                      </div>
                      {r.title && <p className="mt-0.5 font-medium">{r.title}</p>}
                      <p className="mt-0.5 text-[#656058] dark:text-[#ADA599]">{r.comment}</p>
                    </div>
                  ))}
                </div>
                <form onSubmit={handleReviewSubmit} className="mt-3 space-y-2">
                  <div className="flex items-center gap-2 text-xs">
                    <span>Rate:</span>
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button type="button" key={n} onClick={() => setReviewRating(n)}>
                        <Star className={`h-3.5 w-3.5 ${n <= reviewRating ? 'fill-[#B08D57] text-[#B08D57]' : 'text-[#C5BEB2]'}`} />
                      </button>
                    ))}
                  </div>
                  <input
                    value={reviewTitle}
                    onChange={(e) => setReviewTitle(e.target.value)}
                    placeholder="Headline (optional)"
                    className="w-full rounded border border-[#DDD6C9] bg-white px-2.5 py-1.5 text-xs dark:border-[#34302A] dark:bg-[#1F1C18]"
                  />
                  <textarea
                    required
                    value={reviewComment}
                    onChange={(e) => setReviewComment(e.target.value)}
                    placeholder="Share your impression of fabric & fit"
                    rows={2}
                    className="w-full rounded border border-[#DDD6C9] bg-white px-2.5 py-1.5 text-xs dark:border-[#34302A] dark:bg-[#1F1C18]"
                  />
                  <button type="submit" className="border border-[#171614] px-3 py-1.5 text-xs font-medium hover:bg-[#171614] hover:text-white dark:border-[#D9C5A0]">
                    Submit Review
                  </button>
                  {reviewMsg && <p className="text-xs text-[#B08D57]">{reviewMsg}</p>}
                </form>
              </div>

              {/* Related Pieces */}
              {relatedProducts.length > 0 && (
                <div className="mt-6 border-t border-[#E6E0D6] pt-4 dark:border-[#2C2924]">
                  <h4 className="mb-3 text-xs font-semibold">You May Also Like</h4>
                  <div className="grid grid-cols-3 gap-2.5">
                    {relatedProducts.map((rp) => (
                      <button
                        key={rp.id}
                        type="button"
                        onClick={() => openProduct(rp)}
                        className="text-left group"
                      >
                        <div className="aspect-[3/4] overflow-hidden bg-[#ECE7DD]">
                          {rp.imageUrl && (
                            <img src={rp.imageUrl} alt={rp.name} referrerPolicy="no-referrer" className="h-full w-full object-cover group-hover:scale-105 transition-transform" />
                          )}
                        </div>
                        <p className="mt-1 truncate text-[11px] font-medium">{rp.name}</p>
                        <p className="text-[11px] text-[#656058] tabular-nums">{formatINR(rp.discountPrice ?? rp.price)}</p>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Shopping Bag Drawer */}
      {cartOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-xs">
          <div className="flex h-full w-full max-w-md flex-col bg-[#FAF8F4] shadow-2xl dark:bg-[#171512]">
            <div className="flex items-center justify-between border-b border-[#E6E0D6] px-6 py-4 dark:border-[#2C2924]">
              <div className="flex items-center gap-2">
                <ShoppingBag className="h-4 w-4" />
                <h3 className="font-display text-2xl font-medium">Shopping Bag ({cart.reduce((a, b) => a + b.quantity, 0)})</h3>
              </div>
              <button onClick={() => setCartOpen(false)} className="p-1"><X className="h-4 w-4" /></button>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-4">
              {cart.length === 0 ? (
                <div className="py-20 text-center">
                  <p className="font-display text-2xl text-[#656058]">Your bag is empty</p>
                  <button onClick={() => setCartOpen(false)} className="mt-4 text-xs underline underline-offset-4">
                    Continue browsing
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  {cart.map((item) => (
                    <div key={item.variantId} className="flex gap-3 border-b border-[#E6E0D6] pb-4 dark:border-[#2C2924]">
                      <div className="h-24 w-20 shrink-0 overflow-hidden bg-[#ECE7DD]">
                        {item.imageUrl && <img src={item.imageUrl} alt={item.productName} className="h-full w-full object-cover" />}
                      </div>
                      <div className="flex flex-1 flex-col justify-between">
                        <div>
                          <p className="text-xs font-medium leading-snug">{item.productName}</p>
                          <p className="mt-0.5 text-[11px] text-[#656058] dark:text-[#ADA599]">
                            {item.size} · {item.color} · GST {item.taxRate}%
                          </p>
                        </div>
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2 border border-[#DDD6C9] dark:border-[#34302A]">
                            <button onClick={() => onUpdateCartQty(item.variantId, item.quantity - 1)} className="px-2 py-1"><Minus className="h-3 w-3" /></button>
                            <span className="text-xs tabular-nums">{item.quantity}</span>
                            <button onClick={() => onUpdateCartQty(item.variantId, Math.min(item.maxStock, item.quantity + 1))} className="px-2 py-1"><Plus className="h-3 w-3" /></button>
                          </div>
                          <span className="text-xs font-semibold tabular-nums">{formatINR(item.unitPrice * item.quantity)}</span>
                        </div>
                      </div>
                    </div>
                  ))}

                  {/* Coupon Box */}
                  <div className="pt-2">
                    <div className="flex gap-2">
                      <input
                        value={couponInput}
                        onChange={(e) => setCouponInput(e.target.value)}
                        placeholder="Promo code (e.g. WELCOME10)"
                        className="flex-1 rounded border border-[#DDD6C9] bg-white px-3 py-2 text-xs uppercase outline-none dark:border-[#34302A] dark:bg-[#1F1C18]"
                      />
                      <button
                        onClick={handleApplyCoupon}
                        className="border border-[#171614] px-3 py-2 text-xs font-medium dark:border-[#D9C5A0]"
                      >
                        Apply
                      </button>
                    </div>
                    {couponError && <p className="mt-1 text-[11px] text-[#A13E3F]">{couponError}</p>}
                    {appliedCoupon && (
                      <p className="mt-1 flex items-center gap-1 text-[11px] text-[#2F6F4E]">
                        <Check className="h-3 w-3" /> {appliedCoupon.code} applied (−{formatINR(appliedCoupon.discountAmount)})
                      </p>
                    )}
                  </div>
                  {/* Gift Card Box */}
                  <div className="pt-1">
                    <div className="flex gap-2">
                      <div className="relative flex-1">
                        <Gift className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#B08D57]" />
                        <input
                          value={giftCardInput}
                          onChange={(e) => setGiftCardInput(e.target.value)}
                          placeholder="Gift card (e.g. GIFT5000)"
                          className="w-full rounded border border-[#DDD6C9] bg-white py-2 pl-8 pr-3 text-xs uppercase outline-none dark:border-[#34302A] dark:bg-[#1F1C18]"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={handleApplyGiftCard}
                        className="border border-[#171614] px-3 py-2 text-xs font-medium dark:border-[#D9C5A0]"
                      >
                        Check
                      </button>
                    </div>
                    {giftCardError && <p className="mt-1 text-[11px] text-[#A13E3F]">{giftCardError}</p>}
                    {appliedGiftCard && (
                      <p className="mt-1 flex items-center gap-1 text-[11px] text-[#2F6F4E]">
                        <Check className="h-3 w-3" /> {appliedGiftCard.code} applied (Balance {formatINR(appliedGiftCard.balance)})
                      </p>
                    )}
                  </div>
                </div>
              )}
            </div>

            {cart.length > 0 && (
              <div className="border-t border-[#E6E0D6] bg-white p-6 text-xs dark:border-[#2C2924] dark:bg-[#1C1A16]">
                <div className="space-y-1.5">
                  <div className="flex justify-between"><span className="text-[#656058]">Subtotal</span><span className="tabular-nums">{formatINR(cartSubtotal)}</span></div>
                  {appliedCoupon && (
                    <div className="flex justify-between text-[#2F6F4E]"><span>Coupon ({appliedCoupon.code})</span><span className="tabular-nums">− {formatINR(appliedCoupon.discountAmount)}</span></div>
                  )}
                  <div className="flex justify-between"><span className="text-[#656058]">Estimated GST</span><span className="tabular-nums">{formatINR(estTax)}</span></div>
                  <div className="flex justify-between"><span className="text-[#656058]">Shipping</span><span className="tabular-nums">{shippingFee === 0 ? 'Complimentary' : formatINR(shippingFee)}</span></div>
                  {estGiftCardApplied > 0 && (
                    <div className="flex justify-between text-[#2F6F4E]"><span>Gift Card ({appliedGiftCard?.code})</span><span className="tabular-nums">− {formatINR(estGiftCardApplied)}</span></div>
                  )}
                  <div className="flex justify-between border-t border-[#E6E0D6] pt-2 text-sm font-semibold dark:border-[#2C2924]">
                    <span>Estimated Payable</span>
                    <span className="tabular-nums">{formatINR(estPayable)}</span>
                  </div>
                </div>
                <button
                  onClick={() => setCheckoutOpen(true)}
                  className="mt-4 w-full bg-[#171614] py-3 text-xs font-semibold tracking-wider text-[#FAF8F4] hover:bg-[#2E2B26] dark:bg-[#D9C5A0] dark:text-[#171614]"
                >
                  Proceed to Checkout
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Checkout Modal */}
      {checkoutOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <form
            onSubmit={handleCheckoutSubmit}
            className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-xl border border-[#E6E0D6] bg-[#FAF8F4] p-6 shadow-2xl dark:border-[#2C2924] dark:bg-[#171512]"
          >
            <div className="mb-4 flex items-center justify-between border-b border-[#E6E0D6] pb-3 dark:border-[#2C2924]">
              <h3 className="font-display text-2xl font-medium">Secure Boutique Checkout</h3>
              <button type="button" onClick={() => setCheckoutOpen(false)} className="p-1"><X className="h-4 w-4" /></button>
            </div>
            {checkoutError && (
              <div className="mb-4 rounded-lg border border-[#A13E3F]/40 bg-[#A13E3F]/10 p-3 text-xs text-[#A13E3F]">
                {checkoutError}
              </div>
            )}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="text-[11px] font-medium text-[#656058]">Full Name</label>
                <input required value={custName} onChange={(e) => setCustName(e.target.value)} className="mt-1 w-full rounded border border-[#DDD6C9] bg-white px-3 py-2 text-xs dark:border-[#34302A] dark:bg-[#1F1C18]" />
              </div>
              <div>
                <label className="text-[11px] font-medium text-[#656058]">Mobile Number</label>
                <input required value={custPhone} onChange={(e) => setCustPhone(e.target.value)} placeholder="+91 98..." className="mt-1 w-full rounded border border-[#DDD6C9] bg-white px-3 py-2 text-xs dark:border-[#34302A] dark:bg-[#1F1C18]" />
              </div>
              <div>
                <label className="text-[11px] font-medium text-[#656058]">Email (for invoice)</label>
                <input type="email" value={custEmail} onChange={(e) => setCustEmail(e.target.value)} className="mt-1 w-full rounded border border-[#DDD6C9] bg-white px-3 py-2 text-xs dark:border-[#34302A] dark:bg-[#1F1C18]" />
              </div>
              <div className="sm:col-span-2">
                <label className="text-[11px] font-medium text-[#656058]">Delivery Address</label>
                <input required value={addrLine1} onChange={(e) => setAddrLine1(e.target.value)} placeholder="House / Flat, Street, Landmark" className="mt-1 w-full rounded border border-[#DDD6C9] bg-white px-3 py-2 text-xs dark:border-[#34302A] dark:bg-[#1F1C18]" />
              </div>
              <div>
                <label className="text-[11px] font-medium text-[#656058]">City</label>
                <input required value={addrCity} onChange={(e) => setAddrCity(e.target.value)} className="mt-1 w-full rounded border border-[#DDD6C9] bg-white px-3 py-2 text-xs dark:border-[#34302A] dark:bg-[#1F1C18]" />
              </div>
              <div>
                <label className="text-[11px] font-medium text-[#656058]">State (GST Place of Supply)</label>
                <select value={addrStateCode} onChange={(e) => setAddrStateCode(e.target.value)} className="mt-1 w-full rounded border border-[#DDD6C9] bg-white px-3 py-2 text-xs dark:border-[#34302A] dark:bg-[#1F1C18]">
                  {INDIAN_STATES.map((s) => (
                    <option key={s.code} value={s.code}>{s.name} ({s.code})</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-[11px] font-medium text-[#656058]">Pincode</label>
                <input required value={addrPincode} onChange={(e) => setAddrPincode(e.target.value)} className="mt-1 w-full rounded border border-[#DDD6C9] bg-white px-3 py-2 text-xs dark:border-[#34302A] dark:bg-[#1F1C18]" />
              </div>
              <div>
                <label className="text-[11px] font-medium text-[#656058]">Payment Mode</label>
                <select value={payMethod} onChange={(e) => setPayMethod(e.target.value as typeof payMethod)} className="mt-1 w-full rounded border border-[#DDD6C9] bg-white px-3 py-2 text-xs dark:border-[#34302A] dark:bg-[#1F1C18]">
                  <option value="UPI">UPI (Instant Confirmation)</option>
                  <option value="CREDIT_CARD">Credit Card</option>
                  <option value="DEBIT_CARD">Debit Card</option>
                  <option value="BANK_TRANSFER">Bank Transfer / NEFT</option>
                  <option value="CASH">Cash on Delivery (COD)</option>
                </select>
              </div>
            </div>
            <div className="mt-5 flex items-center justify-between border-t border-[#E6E0D6] pt-4 dark:border-[#2C2924]">
              <div>
                <p className="text-[11px] text-[#656058]">Total Payable{estGiftCardApplied > 0 ? ' (after gift card)' : ''}</p>
                <p className="text-xl font-semibold tabular-nums">{formatINR(estPayable)}</p>
              </div>
              <button
                type="submit"
                disabled={checkoutBusy}
                className="bg-[#171614] px-6 py-3 text-xs font-semibold text-[#FAF8F4] hover:bg-[#2E2B26] disabled:opacity-60 dark:bg-[#D9C5A0] dark:text-[#171614]"
              >
                {checkoutBusy ? 'Confirming Order...' : 'Place Order'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Order Confirmation Modal */}
      {confirmedOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-xl border border-[#E6E0D6] bg-white p-7 text-center shadow-2xl dark:border-[#2C2924] dark:bg-[#171512]">
            <Sparkles className="mx-auto h-7 w-7 text-[#B08D57]" />
            <h3 className="mt-3 font-display text-3xl font-medium">Order Confirmed</h3>
            <p className="mt-2 text-xs text-[#656058]">
              Order <span className="font-mono font-semibold text-[#171614] dark:text-[#F4F1EB]">{confirmedOrder.orderNumber}</span> · Invoice <span className="font-mono">{confirmedOrder.invoiceNumber}</span>
            </p>
            <p className="mt-3 text-lg font-semibold tabular-nums">{formatINR(confirmedOrder.grandTotal)}</p>
            <p className="mt-1 text-xs text-[#656058]">Stock has been reserved and your GST invoice is ready.</p>
            <div className="mt-6 flex gap-3">
              <button
                onClick={() => {
                  const ord = confirmedOrder;
                  setConfirmedOrder(null);
                  onOpenInvoice(ord);
                }}
                className="flex-1 bg-[#171614] py-2.5 text-xs font-semibold text-[#FAF8F4] dark:bg-[#D9C5A0] dark:text-[#171614]"
              >
                View / Download Invoice
              </button>
              <button
                onClick={() => setConfirmedOrder(null)}
                className="border border-[#DDD6C9] px-4 py-2.5 text-xs font-medium dark:border-[#34302A]"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Track Order Modal */}
      {trackOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-xl border border-[#E6E0D6] bg-white p-6 shadow-2xl dark:border-[#2C2924] dark:bg-[#171512]">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-display text-2xl font-medium">Track Your Order</h3>
              <button onClick={() => setTrackOpen(false)}><X className="h-4 w-4" /></button>
            </div>
            <form onSubmit={handleTrackOrder} className="flex gap-2">
              <input
                required
                value={trackCode}
                onChange={(e) => setTrackCode(e.target.value)}
                placeholder="Order or Invoice No. (e.g. ORD-5004)"
                className="flex-1 rounded border border-[#DDD6C9] px-3 py-2 text-xs uppercase outline-none dark:border-[#34302A] dark:bg-[#1F1C18]"
              />
              <button type="submit" className="bg-[#171614] px-4 py-2 text-xs font-medium text-[#FAF8F4] dark:bg-[#D9C5A0] dark:text-[#171614]">
                Track
              </button>
            </form>
            {trackError && <p className="mt-3 text-xs text-[#A13E3F]">{trackError}</p>}
            {trackResult && (
              <div className="mt-4 space-y-2 border-t border-[#E6E0D6] pt-4 text-xs dark:border-[#2C2924]">
                <div className="flex justify-between"><span className="text-[#656058]">Order</span><span className="font-mono font-semibold">{trackResult.orderNumber}</span></div>
                <div className="flex justify-between"><span className="text-[#656058]">Status</span><span className="font-semibold text-[#B08D57]">{trackResult.status}</span></div>
                <div className="flex justify-between"><span className="text-[#656058]">Payment</span><span>{trackResult.paymentStatus}</span></div>
                <div className="flex justify-between"><span className="text-[#656058]">Placed</span><span>{formatDate(trackResult.createdAt)}</span></div>
                <div className="flex justify-between"><span className="text-[#656058]">Total</span><span className="font-semibold tabular-nums">{formatINR(trackResult.grandTotal)}</span></div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Info / Policy Drawer Modal */}
      {infoKey && POLICY_COPY[infoKey] && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-xl border border-[#E6E0D6] bg-white p-6 shadow-2xl dark:border-[#2C2924] dark:bg-[#171512]">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="font-display text-2xl font-medium">{POLICY_COPY[infoKey].title}</h3>
              <button onClick={() => setInfoKey(null)}><X className="h-4 w-4" /></button>
            </div>
            <p className="text-xs leading-relaxed text-[#4A4640] dark:text-[#C8C0B4]">{POLICY_COPY[infoKey].body}</p>
          </div>
        </div>
      )}
    </div>
  );
}
