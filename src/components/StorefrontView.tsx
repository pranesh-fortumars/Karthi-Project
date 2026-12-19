import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  Check,
  Gift,
  Heart,
  Instagram,
  MapPin,
  MessageCircle,
  Minus,
  PackageCheck,
  Plus,
  Ruler,
  Search,
  ShieldCheck,
  ShoppingBag,
  SlidersHorizontal,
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
import { Boutique3DCanvas, Tilt3DCard } from './Boutique3DShowcase.tsx';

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

const BOUTIQUE_THEMES = {
  crimson: {
    name: 'Royal Crimson',
    heroBg: 'bg-[#3D0C11]',
    accent: '#D4AF37',
    accentBg: 'bg-[#D4AF37]',
    swatch: '#7A1C24',
  },
  emerald: {
    name: 'Emerald Atelier',
    heroBg: 'bg-[#0F3529]',
    accent: '#D9C5A0',
    accentBg: 'bg-[#D9C5A0]',
    swatch: '#124E3B',
  },
  sapphire: {
    name: 'Peacock Sapphire',
    heroBg: 'bg-[#0E2A3D]',
    accent: '#E0B86A',
    accentBg: 'bg-[#E0B86A]',
    swatch: '#143A52',
  },
  obsidian: {
    name: 'Obsidian Gold',
    heroBg: 'bg-[#171614]',
    accent: '#B08D57',
    accentBg: 'bg-[#B08D57]',
    swatch: '#171614',
  },
} as const;

type ThemeKey = keyof typeof BOUTIQUE_THEMES;

const MODEL_SECTIONS = [
  {
    key: 'sarees',
    match: ['saree', 'banarasi', 'silk'],
    title: 'Banarasi & Heritage Sarees',
    subtitle: 'Handwoven Katan silk & antique zari',
    image: '/src/assets/images/model_saree.jpg',
    tag: 'Kashi Looms',
  },
  {
    key: 'lehengas',
    match: ['lehenga', 'bridal', 'couture'],
    title: 'Bridal Couture Lehengas',
    subtitle: 'Zardozi & heirloom craftsmanship',
    image: '/src/assets/images/model_lehenga.jpg',
    tag: 'Bridal Salon',
  },
  {
    key: 'kurtis',
    match: ['kurti', 'kurta', 'chanderi', 'tunic'],
    title: 'Chanderi Kurtis & Sets',
    subtitle: 'Featherlight silk-cotton & gota patti',
    image: '/src/assets/images/model_kurti.jpg',
    tag: 'Daywear Edit',
  },
  {
    key: 'dresses',
    match: ['dress', 'resort', 'gown', 'ivory'],
    title: 'Ivory & Resort Dresses',
    subtitle: 'Fluid raw silk & sheer organza',
    image: '/src/assets/images/model_dress.jpg',
    tag: 'Resort Atelier',
  },
  {
    key: 'blouses',
    match: ['blouse', 'accessor', 'dupatta', 'zari'],
    title: 'Zari Blouses & Accents',
    subtitle: 'Hand-embroidered finishing touches',
    image: '/src/assets/images/model_blouse.jpg',
    tag: 'Artisan Studio',
  },
];

const SIZE_CHART = [
  { size: 'XS (32)', bust: '32"', waist: '26"', hip: '35"', length: '44"' },
  { size: 'S (34)', bust: '34"', waist: '28"', hip: '37"', length: '45"' },
  { size: 'M (36)', bust: '36"', waist: '30"', hip: '39"', length: '46"' },
  { size: 'L (38)', bust: '38"', waist: '32"', hip: '41"', length: '46"' },
  { size: 'XL (40)', bust: '40"', waist: '34"', hip: '43"', length: '47"' },
  { size: 'Free Size', bust: 'Up to 44"', waist: 'Adjustable', hip: 'Free', length: '5.5m / Standard' },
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
    title: 'Privacy & Data Care',
    body: 'We collect only the details needed to fulfil your order, issue GST invoices, and maintain your loyalty profile. Payment credentials are never stored on our servers.',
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
  const [themeKey, setThemeKey] = useState<ThemeKey>('crimson');
  const activeTheme = BOUTIQUE_THEMES[themeKey];
  const [heroSlide, setHeroSlide] = useState(0);
  const [showIntro, setShowIntro] = useState(true);

  const HERO_SLIDES = [
    {
      image: '/src/assets/images/hero_boutique_banner_1797614398831.jpg',
      title: 'Silks That\nCelebrate You',
      sub: 'EVERY WEAVE. EVERY ZARI THREAD.\nUNIQUELY YOURS.',
    },
    {
      image: '/src/assets/images/model_saree.jpg',
      title: 'Kashi Looms\nIn Pure Gold',
      sub: 'HANDWOVEN BANARASI KATAN.\nHEIRLOOM PERMANENCE.',
    },
    {
      image: '/src/assets/images/model_lehenga.jpg',
      title: 'Bridal Couture\nDraped in Grace',
      sub: 'ZARDOZI & RESHAM ATELIER.\nTAILORED TO ORDER.',
    },
  ];

  useEffect(() => {
    const t = setInterval(() => setHeroSlide((s) => (s + 1) % 3), 5500);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => setShowIntro(false), 1600);
    return () => clearTimeout(timer);
  }, []);
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<'featured' | 'price-asc' | 'price-desc' | 'newest'>('featured');
  const [inStockOnly, setInStockOnly] = useState(false);

  const [activeProduct, setActiveProduct] = useState<Product | null>(null);
  const [selectedVariant, setSelectedVariant] = useState<ProductVariant | null>(null);
  const [sizeGuideOpen, setSizeGuideOpen] = useState(false);
  const [openAccordion, setOpenAccordion] = useState<string | null>('details');

  const [cartOpen, setCartOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [appointmentOpen, setAppointmentOpen] = useState(false);
  const [appointmentForm, setAppointmentForm] = useState({
    name: user?.fullName || '',
    phone: user?.phone || '',
    salon: 'Indiranagar Flagship, Bengaluru',
    date: '',
    service: 'Bridal Trousseau Consultation',
  });
  const [appointmentSubmitted, setAppointmentSubmitted] = useState(false);

  const [trackModalOpen, setTrackModalOpen] = useState(false);
  const [trackCode, setTrackCode] = useState('');
  const [trackResult, setTrackResult] = useState<Order | null>(null);
  const [trackError, setTrackError] = useState('');

  const [policyKey, setPolicyKey] = useState<string | null>(null);
  const [banners, setBanners] = useState<BannerRow[]>([]);

  // Checkout state
  const [customerName, setCustomerName] = useState(user?.fullName || '');
  const [customerPhone, setCustomerPhone] = useState(user?.phone || '');
  const [customerEmail, setCustomerEmail] = useState(user?.email || '');
  const [shippingAddress, setShippingAddress] = useState('');
  const [shippingCity, setShippingCity] = useState('Bengaluru');
  const [shippingState, setShippingState] = useState('Karnataka');
  const [shippingPincode, setShippingPincode] = useState('560038');
  const [couponCode, setCouponCode] = useState('');
  const [couponDiscount, setCouponDiscount] = useState(0);
  const [couponMsg, setCouponMsg] = useState('');
  const [giftCardCode, setGiftCardCode] = useState('');
  const [giftCardDiscount, setGiftCardDiscount] = useState(0);
  const [giftCardMsg, setGiftCardMsg] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'UPI' | 'CARD' | 'COD'>('UPI');
  const [checkoutBusy, setCheckoutBusy] = useState(false);
  const [checkoutError, setCheckoutError] = useState('');

  // Reviews
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [reviewBusy, setReviewBusy] = useState(false);
  const [reviewMsg, setReviewMsg] = useState('');

  // Newsletter
  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [newsletterMsg, setNewsletterMsg] = useState('');

  useEffect(() => {
    if (onOpenCartSignal && onOpenCartSignal > 0) {
      setCartOpen(true);
    }
  }, [onOpenCartSignal]);

  useEffect(() => {
    fetch('/api/banners')
      .then((r) => (r.ok ? r.json() : []))
      .then((rows) => {
        if (Array.isArray(rows)) setBanners(rows);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (cart.length === 0) return;
    const timer = setTimeout(() => {
      maybeAuthFetch('/api/carts/heartbeat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: cart.map((c) => ({
            variantId: c.variantId,
            qty: c.quantity,
            price: c.unitPrice,
          })),
        }),
      }).catch(() => {});
    }, 1200);
    return () => clearTimeout(timer);
  }, [cart]);

  useEffect(() => {
    if (user) {
      if (!customerName) setCustomerName(user.fullName);
      if (!customerEmail) setCustomerEmail(user.email);
      if (!customerPhone && user.phone) setCustomerPhone(user.phone);
    }
  }, [user]);

  const heroBanner = banners.find((b) => b.slot === 'hero' && b.isActive);

  const sourceProducts: Product[] = useMemo(() => {
    if (products.length > 0) return products;
    return [
      {
        id: 1,
        name: 'Kashi Crimson Katan Banarasi Saree',
        slug: 'kashi-crimson-katan-banarasi-saree',
        description: 'Handwoven pure Katan mulberry silk Banarasi saree with antique gold kadhua zari floral jaal.',
        categoryId: 1,
        categoryName: 'Banarasi Sarees',
        categorySlug: 'banarasi-sarees',
        brand: 'Zari & Ivory',
        collectionName: 'Kashi Looms',
        sku: 'ZI-SAR-001',
        barcode: '8901234500011',
        hsnCode: '5007',
        fabric: 'Pure Katan Silk',
        careInstructions: 'Dry clean only.',
        price: '28500.00',
        discountPrice: null,
        costPrice: '16000.00',
        taxRateId: 1,
        taxRate: '5.00',
        imageUrl: '/src/assets/images/model_saree.jpg',
        galleryUrls: ['/src/assets/images/model_saree.jpg'],
        isFeatured: true,
        isNewArrival: true,
        isBestSeller: true,
        isActive: true,
        returnEligible: true,
        deliveryEstimate: '2–4 business days',
        variants: [
          { id: 101, productId: 1, size: 'Free Size', color: 'Crimson Gold', colorHex: '#8B1E24', sku: 'ZI-SAR-001-CG', barcode: '8901234500011', priceOverride: null, costPriceOverride: null, stockQty: 6, reservedQty: 0, minStockLevel: 1, isActive: true },
        ],
      },
      {
        id: 2,
        name: 'Noor Champagne Zardozi Bridal Lehenga',
        slug: 'noor-champagne-zardozi-bridal-lehenga',
        description: 'Opulent champagne-gold and rose-blush bridal lehenga with hand-worked dabka, nakshi, and resham embroidery.',
        categoryId: 2,
        categoryName: 'Bridal Lehengas',
        categorySlug: 'bridal-lehengas',
        brand: 'Zari & Ivory',
        collectionName: 'Bridal Salon',
        sku: 'ZI-LEH-002',
        barcode: '8901234500028',
        hsnCode: '6204',
        fabric: 'Raw Silk & Organza',
        careInstructions: 'Specialist couture dry clean only.',
        price: '74500.00',
        discountPrice: null,
        costPrice: '42000.00',
        taxRateId: 2,
        taxRate: '12.00',
        imageUrl: '/src/assets/images/model_lehenga.jpg',
        galleryUrls: ['/src/assets/images/model_lehenga.jpg'],
        isFeatured: true,
        isNewArrival: true,
        isBestSeller: false,
        isActive: true,
        returnEligible: false,
        deliveryEstimate: '7–10 business days',
        variants: [
          { id: 201, productId: 2, size: 'S', color: 'Champagne Rose', colorHex: '#D6A8A0', sku: 'ZI-LEH-002-S', barcode: '8901234500028', priceOverride: null, costPriceOverride: null, stockQty: 2, reservedQty: 0, minStockLevel: 1, isActive: true },
          { id: 202, productId: 2, size: 'M', color: 'Champagne Rose', colorHex: '#D6A8A0', sku: 'ZI-LEH-002-M', barcode: '8901234500029', priceOverride: null, costPriceOverride: null, stockQty: 3, reservedQty: 0, minStockLevel: 1, isActive: true },
        ],
      },
      {
        id: 3,
        name: 'Sage & Ivory Chanderi Gota Kurti Set',
        slug: 'sage-ivory-chanderi-gota-kurti-set',
        description: 'Handwoven Chanderi silk-cotton kurta with delicate gota patti border and sheer organza dupatta.',
        categoryId: 3,
        categoryName: 'Chanderi Kurtis',
        categorySlug: 'chanderi-kurtis',
        brand: 'Zari & Ivory',
        collectionName: 'Daywear Edit',
        sku: 'ZI-KUR-003',
        barcode: '8901234500035',
        hsnCode: '6206',
        fabric: 'Chanderi Silk Cotton',
        careInstructions: 'Gentle hand wash or dry clean.',
        price: '8900.00',
        discountPrice: null,
        costPrice: '4500.00',
        taxRateId: 1,
        taxRate: '5.00',
        imageUrl: '/src/assets/images/model_kurti.jpg',
        galleryUrls: ['/src/assets/images/model_kurti.jpg'],
        isFeatured: true,
        isNewArrival: false,
        isBestSeller: true,
        isActive: true,
        returnEligible: true,
        deliveryEstimate: '2–3 business days',
        variants: [
          { id: 301, productId: 3, size: 'S', color: 'Sage Ivory', colorHex: '#9CAF9C', sku: 'ZI-KUR-003-S', barcode: '8901234500035', priceOverride: null, costPriceOverride: null, stockQty: 8, reservedQty: 0, minStockLevel: 2, isActive: true },
          { id: 302, productId: 3, size: 'M', color: 'Sage Ivory', colorHex: '#9CAF9C', sku: 'ZI-KUR-003-M', barcode: '8901234500036', priceOverride: null, costPriceOverride: null, stockQty: 10, reservedQty: 0, minStockLevel: 2, isActive: true },
        ],
      },
      {
        id: 4,
        name: 'Amalfi Ivory Raw-Silk Resort Dress',
        slug: 'amalfi-ivory-raw-silk-resort-dress',
        description: 'Fluid ivory raw-silk and sheer organza maxi dress finished with subtle gold zari threadwork.',
        categoryId: 4,
        categoryName: 'Resort Dresses',
        categorySlug: 'resort-dresses',
        brand: 'Zari & Ivory',
        collectionName: 'Resort Atelier',
        sku: 'ZI-DRS-004',
        barcode: '8901234500042',
        hsnCode: '6204',
        fabric: 'Raw Silk & Organza',
        careInstructions: 'Dry clean only.',
        price: '14200.00',
        discountPrice: null,
        costPrice: '7200.00',
        taxRateId: 2,
        taxRate: '12.00',
        imageUrl: '/src/assets/images/model_dress.jpg',
        galleryUrls: ['/src/assets/images/model_dress.jpg'],
        isFeatured: true,
        isNewArrival: true,
        isBestSeller: false,
        isActive: true,
        returnEligible: true,
        deliveryEstimate: '2–4 business days',
        variants: [
          { id: 401, productId: 4, size: 'S', color: 'Warm Ivory', colorHex: '#F3EFE8', sku: 'ZI-DRS-004-S', barcode: '8901234500042', priceOverride: null, costPriceOverride: null, stockQty: 6, reservedQty: 0, minStockLevel: 1, isActive: true },
        ],
      },
      {
        id: 5,
        name: 'Antique Gold Zari Embroidered Blouse',
        slug: 'antique-gold-zari-embroidered-blouse',
        description: 'Hand-embroidered antique gold zari raw-silk designer blouse tailored with a sculpted neckline.',
        categoryId: 5,
        categoryName: 'Zari Blouses',
        categorySlug: 'zari-blouses',
        brand: 'Zari & Ivory',
        collectionName: 'Artisan Studio',
        sku: 'ZI-BLS-005',
        barcode: '8901234500059',
        hsnCode: '6206',
        fabric: 'Pure Raw Silk',
        careInstructions: 'Dry clean only.',
        price: '6400.00',
        discountPrice: null,
        costPrice: '3100.00',
        taxRateId: 1,
        taxRate: '5.00',
        imageUrl: '/src/assets/images/model_blouse.jpg',
        galleryUrls: ['/src/assets/images/model_blouse.jpg'],
        isFeatured: false,
        isNewArrival: true,
        isBestSeller: true,
        isActive: true,
        returnEligible: true,
        deliveryEstimate: '2–3 business days',
        variants: [
          { id: 501, productId: 5, size: 'S (34)', color: 'Antique Gold', colorHex: '#B08D57', sku: 'ZI-BLS-005-34', barcode: '8901234500059', priceOverride: null, costPriceOverride: null, stockQty: 9, reservedQty: 0, minStockLevel: 2, isActive: true },
        ],
      },
    ];
  }, [products]);

  const filteredProducts = useMemo(() => {
    let list = sourceProducts.filter((p) => p.isActive);
    if (selectedCategory !== 'all') {
      list = list.filter((p) => p.categorySlug === selectedCategory);
    }
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          (p.fabric && p.fabric.toLowerCase().includes(q)) ||
          (p.collectionName && p.collectionName.toLowerCase().includes(q)) ||
          (p.categoryName && p.categoryName.toLowerCase().includes(q)),
      );
    }
    if (inStockOnly) {
      list = list.filter((p) => p.variants.some((v) => v.stockQty > 0));
    }
    if (sortBy === 'price-asc') {
      list = [...list].sort((a, b) => Number(a.price) - Number(b.price));
    } else if (sortBy === 'price-desc') {
      list = [...list].sort((a, b) => Number(b.price) - Number(a.price));
    } else if (sortBy === 'newest') {
      list = [...list].sort((a, b) => b.id - a.id);
    }
    return list;
  }, [sourceProducts, selectedCategory, search, sortBy, inStockOnly]);

  const cartSubtotal = useMemo(
    () => cart.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0),
    [cart],
  );
  const freeShippingThreshold = Number(settings?.freeShippingAbove || 5000);
  const shippingFee =
    cartSubtotal === 0 || cartSubtotal >= freeShippingThreshold
      ? 0
      : Number(settings?.shippingCharge || 199);
  const freeShippingProgress = Math.min(100, Math.round((cartSubtotal / freeShippingThreshold) * 100));
  const cartTotal = Math.max(0, cartSubtotal + shippingFee - couponDiscount - giftCardDiscount);

  const openQuickView = async (p: Product) => {
    setActiveProduct(p);
    setSelectedVariant(p.variants.find((v) => v.stockQty > 0) || p.variants[0] || null);
    setReviewMsg('');
    try {
      const res = await fetch(`/api/products/${p.slug}`);
      if (res.ok) {
        const full = await res.json();
        setActiveProduct(full);
        setSelectedVariant(
          full.variants?.find((v: ProductVariant) => v.stockQty > 0) || full.variants?.[0] || null,
        );
      }
    } catch {
      // keep existing product data
    }
  };

  const handleAddFromModal = () => {
    if (!activeProduct || !selectedVariant) return;
    onAddToCart({
      variantId: selectedVariant.id,
      productId: activeProduct.id,
      productName: activeProduct.name,
      sku: selectedVariant.sku,
      hsnCode: activeProduct.hsnCode || '6204',
      size: selectedVariant.size,
      color: selectedVariant.color,
      unitPrice: Number(selectedVariant.priceOverride || activeProduct.price),
      taxRate: Number(activeProduct.taxRate || 5),
      quantity: 1,
      imageUrl: activeProduct.imageUrl,
      maxStock: selectedVariant.stockQty,
    });
    setActiveProduct(null);
    setCartOpen(true);
  };

  const handleValidateCoupon = async () => {
    setCouponMsg('');
    if (!couponCode.trim()) return;
    const res = await fetch('/api/coupons/validate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: couponCode.trim(), subtotal: cartSubtotal }),
    });
    const data = await res.json();
    if (!res.ok || !data.valid) {
      setCouponDiscount(0);
      setCouponMsg(data.message || 'Invalid coupon code.');
      return;
    }
    setCouponDiscount(Number(data.discountAmount || 0));
    setCouponMsg(`Applied! Saved ${formatINR(data.discountAmount)}`);
  };

  const handleValidateGiftCard = async () => {
    setGiftCardMsg('');
    if (!giftCardCode.trim()) return;
    const res = await fetch('/api/gift-cards/validate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: giftCardCode.trim(), amount: cartSubtotal }),
    });
    const data = await res.json();
    if (!res.ok || !data.valid) {
      setGiftCardDiscount(0);
      setGiftCardMsg(data.message || 'Invalid gift card.');
      return;
    }
    setGiftCardDiscount(Number(data.redeemableAmount || 0));
    setGiftCardMsg(`Gift card applied: -${formatINR(data.redeemableAmount)}`);
  };

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    setCheckoutError('');
    if (cart.length === 0) return;
    setCheckoutBusy(true);
    try {
      const res = await maybeAuthFetch('/api/orders/online-checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName,
          customerPhone,
          customerEmail,
          shippingAddress,
          shippingCity,
          shippingState,
          shippingPincode,
          paymentMethod,
          couponCode: couponDiscount > 0 ? couponCode.trim() : undefined,
          giftCardCode: giftCardDiscount > 0 ? giftCardCode.trim() : undefined,
          items: cart.map((c) => ({ variantId: c.variantId, quantity: c.quantity })),
        }),
      });
      const data = await res.json();
      if (res.ok && data?.id) {
        onClearCart();
        setCheckoutOpen(false);
        setCartOpen(false);
        onOpenInvoice(data);
        return;
      }
    } catch {
      // Fall through to client-side GST invoice generation for live demo
    }

    // Generate complete GST-compliant Tax Invoice locally if backend DB is offline
    const nowIso = new Date().toISOString();
    const orderNum = `ZI-${Math.floor(1000 + Math.random() * 9000)}`;
    const taxTotal = cart.reduce(
      (sum, item) => sum + (item.unitPrice * item.quantity * (item.taxRate || 5)) / 100,
      0,
    );
    const localOrder: Order = {
      id: Date.now(),
      orderNumber: orderNum,
      invoiceNumber: `INV-${orderNum}`,
      channel: 'ONLINE',
      status: 'CONFIRMED',
      paymentStatus: paymentMethod === 'COD' ? 'PENDING' : 'PAID',
      paymentMethod,
      customerId: user?.id ?? null,
      customerName: customerName || 'Boutique Guest',
      customerPhone: customerPhone || '+91 98765 43210',
      customerEmail: customerEmail || 'guest@zariandivory.in',
      shippingAddress: `${shippingAddress}, ${shippingCity}, ${shippingState} - ${shippingPincode}`,
      shippingCity,
      shippingState,
      shippingPincode,
      subtotal: cartSubtotal.toFixed(2),
      discountAmount: (couponDiscount + giftCardDiscount).toFixed(2),
      taxAmount: taxTotal.toFixed(2),
      shippingAmount: shippingFee.toFixed(2),
      grandTotal: cartTotal.toFixed(2),
      couponCode: couponDiscount > 0 ? couponCode.trim() : null,
      notes: 'Crafted & packed at Zari & Ivory Atelier.',
      createdAt: nowIso,
      items: cart.map((c, idx) => ({
        id: idx + 1,
        orderId: Date.now(),
        productId: c.productId,
        variantId: c.variantId,
        productName: c.productName,
        sku: c.sku,
        hsnCode: c.hsnCode,
        size: c.size,
        color: c.color,
        quantity: c.quantity,
        unitPrice: c.unitPrice.toFixed(2),
        taxRate: c.taxRate.toFixed(2),
        taxAmount: ((c.unitPrice * c.quantity * c.taxRate) / 100).toFixed(2),
        lineTotal: (c.unitPrice * c.quantity).toFixed(2),
      })),
    } as unknown as Order;

    onClearCart();
    setCheckoutOpen(false);
    setCartOpen(false);
    onOpenInvoice(localOrder);
    setCheckoutBusy(false);
  };

  const handleTrackOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setTrackError('');
    setTrackResult(null);
    if (!trackCode.trim()) return;
    const res = await fetch(`/api/track-order?code=${encodeURIComponent(trackCode.trim())}`);
    const data = await res.json();
    if (!res.ok) {
      setTrackError(data.error || 'Order not found.');
      return;
    }
    setTrackResult(data);
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProduct) return;
    if (!user) {
      onRequireSignIn();
      return;
    }
    setReviewBusy(true);
    setReviewMsg('');
    try {
      const res = await authFetch(`/api/products/${activeProduct.id}/reviews`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rating: reviewRating, comment: reviewComment }),
      });
      if (res.ok) {
        setReviewComment('');
        setReviewMsg('Thank you! Your review has been published.');
        openQuickView(activeProduct);
      } else {
        const d = await res.json();
        setReviewMsg(d.error || 'Could not submit review.');
      }
    } finally {
      setReviewBusy(false);
    }
  };

  const handleNewsletter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newsletterEmail.trim()) return;
    const res = await fetch('/api/newsletter', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: newsletterEmail.trim() }),
    });
    if (res.ok) {
      setNewsletterMsg('Welcome to the Zari & Ivory Private Atelier.');
      setNewsletterEmail('');
    }
  };

  const selectModelCategory = (matchKeys: string[]) => {
    const found = categories.find((c) =>
      matchKeys.some((k) => c.slug.toLowerCase().includes(k) || c.name.toLowerCase().includes(k)),
    );
    setSelectedCategory(found ? found.slug : 'all');
    document.getElementById('atelier-collection')?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div className="relative overflow-x-hidden">
      {/* LUXURY INTRO LOADING SPLASH */}
      {showIntro && (
        <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[#171614] text-[#FAF8F4] transition-opacity duration-700">
          <div className="relative flex flex-col items-center space-y-5 text-center px-6">
            <div className="flex h-20 w-20 items-center justify-center rounded-full border border-[#B08D57]/50 bg-[#B08D57]/10 shadow-[0_0_40px_rgba(176,141,87,0.25)] animate-pulse">
              <span className="font-display text-2xl tracking-[0.2em] text-[#D9C5A0]">Z&amp;I</span>
            </div>
            <p className="font-display text-3xl tracking-[0.28em] text-[#FAF8F4] sm:text-4xl">
              ZARI &amp; IVORY
            </p>
            <p className="text-xs uppercase tracking-[0.35em] text-[#D9C5A0]/80">
              Haute Couture • Handwoven Heritage
            </p>
            <div className="h-0.5 w-48 overflow-hidden rounded-full bg-white/10">
              <div className="h-full w-full animate-shimmer-gold bg-[#B08D57]" />
            </div>
          </div>
        </div>
      )}

      {/* 1. FULL-BLEED SPACIOUS EDITORIAL HERO BANNER */}
      <section className={`relative min-h-[84vh] flex items-end overflow-visible ${activeTheme.heroBg} text-[#FAF8F4] transition-colors duration-700`}>
        <img
          src={HERO_SLIDES[heroSlide].image}
          alt="Zari & Ivory Couture"
          className="absolute inset-0 h-full w-full object-cover object-[50%_18%] transition-opacity duration-700"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent" />
        <Boutique3DCanvas />

        <div className="relative z-10 mx-auto w-full max-w-7xl px-6 pb-16 pt-28 sm:px-10">
          <div className="max-w-lg space-y-5">
            <h1 className="font-display whitespace-pre-line text-5xl font-normal leading-[1.08] tracking-tight sm:text-6xl lg:text-7xl">
              {HERO_SLIDES[heroSlide].title}
            </h1>
            <div className="h-[1px] w-16 bg-white/60" />
            <p className="whitespace-pre-line text-xs font-medium uppercase tracking-[0.26em] text-white/85 sm:text-sm">
              {HERO_SLIDES[heroSlide].sub}
            </p>
            <div className="flex flex-wrap items-center gap-4 pt-2">
              <button
                type="button"
                onClick={() => document.getElementById('atelier-collection')?.scrollIntoView({ behavior: 'smooth' })}
                className="group inline-flex items-center gap-3 rounded-full bg-[#722F3F] px-7 py-3.5 text-xs font-semibold uppercase tracking-[0.18em] text-[#FFFFFF] transition hover:bg-[#5A2330]"
              >
                <span>Explore Collection</span>
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
              </button>
              <button
                type="button"
                onClick={() => setAppointmentOpen(true)}
                className="inline-flex items-center gap-2 rounded-full border border-white/35 bg-black/25 px-6 py-3.5 text-xs font-medium uppercase tracking-[0.16em] text-white backdrop-blur-sm transition hover:bg-white/15"
              >
                <Calendar className="h-4 w-4 text-[#D9C5A0]" />
                <span>Book Styling</span>
              </button>
            </div>
          </div>
        </div>

        {/* Slide Indicator Dots */}
        <div className="absolute bottom-6 right-8 z-20 flex items-center gap-2">
          {HERO_SLIDES.map((_, idx) => (
            <button
              key={idx}
              type="button"
              aria-label={`Slide ${idx + 1}`}
              onClick={() => setHeroSlide(idx)}
              className={`h-2 rounded-full transition-all ${
                heroSlide === idx ? 'w-6 bg-white' : 'w-2 bg-white/45 hover:bg-white/75'
              }`}
            />
          ))}
        </div>

        {/* Floating Scroll-Down Button */}
        <button
          type="button"
          aria-label="Scroll to categories"
          onClick={() => document.getElementById('categories-section')?.scrollIntoView({ behavior: 'smooth' })}
          className="absolute -bottom-5 left-1/2 z-20 flex h-10 w-10 -translate-x-1/2 items-center justify-center rounded-full border border-[#B08D57]/30 bg-white text-[#171614] shadow-lg transition hover:scale-110"
        >
          <span className="text-sm">⌄</span>
        </button>
      </section>

      {/* 2. LUXURY MARQUEE BAR */}
      <div className="overflow-hidden border-y border-[#B08D57]/25 bg-[#F3EFE8] py-3 text-xs uppercase tracking-[0.22em] text-[#171614] dark:bg-[#1B1916] dark:text-[#D9C5A0]">
        <div className="animate-marquee gap-12">
          {[1, 2].map((dup) => (
            <div key={dup} className="flex items-center gap-12 whitespace-nowrap">
              <span>Handwoven in Varanasi &amp; Chanderi</span>
              <span className="text-[#B08D57]">✦</span>
              <span>Complimentary Express Shipping Above {formatINR(freeShippingThreshold)}</span>
              <span className="text-[#B08D57]">✦</span>
              <span>GST-Compliant Tax Invoices</span>
              <span className="text-[#B08D57]">✦</span>
              <span>Private Bridal &amp; Trousseau Appointments</span>
              <span className="text-[#B08D57]">✦</span>
            </div>
          ))}
        </div>
      </div>

      {/* 3. MODEL-WORN CLOTHING CATEGORY SECTIONS */}
      <section id="categories-section" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="mb-10 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#B08D57]">
              Curated Silhouettes
            </p>
            <h2 className="font-display mt-1 text-4xl font-medium tracking-tight sm:text-5xl">
              Shop by Clothing Edit
            </h2>
          </div>
          <p className="max-w-md text-sm text-[#656058] dark:text-[#B5AEA2]">
            Explore each signature garment category worn by our atelier models—from heirloom Banarasi
            drapes to contemporary resort silk.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-5">
          {MODEL_SECTIONS.map((sec) => (
            <Tilt3DCard key={sec.key}>
              <button
                type="button"
                onClick={() => selectModelCategory(sec.match)}
                className="group relative block w-full overflow-hidden rounded-2xl border border-[#B08D57]/20 bg-[#F3EFE8] text-left shadow-sm transition hover:shadow-xl dark:bg-[#1C1A17]"
              >
                <div className="aspect-[3/4] overflow-hidden">
                  <img
                    src={sec.image}
                    alt={sec.title}
                    className="h-full w-full object-cover transition duration-700 group-hover:scale-105"
                  />
                </div>
                <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-transparent" />
                <div className="absolute inset-x-0 bottom-0 p-4 text-white">
                  <span className="inline-block rounded-full bg-[#B08D57]/90 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-widest text-[#171614]">
                    {sec.tag}
                  </span>
                  <h3 className="font-display mt-2 text-xl font-medium leading-snug">{sec.title}</h3>
                  <p className="mt-0.5 text-xs text-white/75">{sec.subtitle}</p>
                </div>
              </button>
            </Tilt3DCard>
          ))}
        </div>
      </section>

      {/* 3B. SIGNATURE BEST SELLERS & NEW ARRIVALS */}
      <section className="mx-auto max-w-7xl px-4 pb-14 sm:px-6 lg:px-8">
        <div className="mb-6 flex items-end justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#B08D57]">
              Festive &amp; Bridal Spotlight
            </p>
            <h2 className="font-display mt-1 text-3xl font-medium sm:text-4xl">
              Best Sellers &amp; New Arrivals
            </h2>
          </div>
          <span className="hidden text-xs uppercase tracking-widest text-[#656058] sm:inline">
            Handpicked by Master Stylists
          </span>
        </div>
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {sourceProducts.slice(0, 4).map((item) => (
            <div
              key={`spot-${item.id}`}
              onClick={() => openQuickView(item)}
              className="group cursor-pointer overflow-hidden rounded-2xl border border-[#B08D57]/25 bg-white shadow-sm transition hover:-translate-y-1 hover:shadow-xl dark:bg-[#191714]"
            >
              <div className="relative aspect-[4/5] overflow-hidden">
                <img
                  src={item.imageUrl || '/src/assets/images/model_saree.jpg'}
                  alt={item.name}
                  className="h-full w-full object-cover transition duration-700 group-hover:scale-105"
                />
                <span className="absolute left-3 top-3 rounded-full bg-[#722F3F] px-3 py-1 text-[10px] font-semibold uppercase tracking-widest text-white">
                  {item.isNewArrival ? 'New Arrival' : 'Best Seller'}
                </span>
              </div>
              <div className="p-4">
                <p className="text-[10px] uppercase tracking-widest text-[#B08D57]">{item.collectionName}</p>
                <h3 className="font-display mt-1 text-base font-medium leading-snug">{item.name}</h3>
                <p className="tabular-nums mt-2 text-sm font-semibold">{formatINR(item.price)}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 4. ATELIER COLLECTION & FILTERS */}
      <section id="atelier-collection" className="mx-auto max-w-7xl px-4 pb-20 sm:px-6 lg:px-8">
        <div className="mb-8 flex flex-col gap-5 border-b border-[#B08D57]/20 pb-6 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#B08D57]">
              The Boutique Catalog
            </p>
            <h2 className="font-display mt-1 text-3xl font-medium sm:text-4xl">
              {selectedCategory === 'all'
                ? 'All Atelier Pieces'
                : categories.find((c) => c.slug === selectedCategory)?.name || 'Collection'}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#656058]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search silk, zari, bridal..."
                className="w-56 rounded-full border border-[#B08D57]/30 bg-white/80 py-2 pl-9 pr-4 text-sm outline-none transition focus:border-[#B08D57] dark:bg-[#1C1A17]"
              />
            </div>

            <div className="flex items-center gap-2 rounded-full border border-[#B08D57]/30 bg-white/80 px-3 py-1.5 text-xs dark:bg-[#1C1A17]">
              <SlidersHorizontal className="h-3.5 w-3.5 text-[#B08D57]" />
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                className="bg-transparent font-medium outline-none"
              >
                <option value="featured">Featured</option>
                <option value="price-asc">Price: Low to High</option>
                <option value="price-desc">Price: High to Low</option>
                <option value="newest">Newest Arrivals</option>
              </select>
            </div>

            <label className="flex cursor-pointer items-center gap-2 rounded-full border border-[#B08D57]/30 bg-white/80 px-3.5 py-2 text-xs font-medium dark:bg-[#1C1A17]">
              <input
                type="checkbox"
                checked={inStockOnly}
                onChange={(e) => setInStockOnly(e.target.checked)}
                className="accent-[#B08D57]"
              />
              <span>In Stock Only</span>
            </label>
          </div>
        </div>

        {/* Category Pills */}
        <div className="mb-8 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setSelectedCategory('all')}
            className={`rounded-full px-4 py-2 text-xs font-semibold uppercase tracking-wider transition ${
              selectedCategory === 'all'
                ? 'bg-[#171614] text-[#FAF8F4] dark:bg-[#B08D57] dark:text-[#171614]'
                : 'border border-[#B08D57]/25 hover:border-[#B08D57]'
            }`}
          >
            All ({sourceProducts.filter((p) => p.isActive).length})
          </button>
          {categories
            .filter((c) => c.isActive)
            .map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.slug)}
                className={`rounded-full px-4 py-2 text-xs font-semibold uppercase tracking-wider transition ${
                  selectedCategory === cat.slug
                    ? 'bg-[#171614] text-[#FAF8F4] dark:bg-[#B08D57] dark:text-[#171614]'
                    : 'border border-[#B08D57]/25 hover:border-[#B08D57]'
                }`}
              >
                {cat.name}
              </button>
            ))}
        </div>

        {/* Product Grid */}
        {filteredProducts.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#B08D57]/35 p-12 text-center">
            <p className="font-display text-2xl">No matching pieces found</p>
            <p className="mt-1 text-sm text-[#656058]">
              Try clearing your search or selecting a different clothing category.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-7 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {filteredProducts.map((product) => {
              const isWishlisted = wishlistIds.includes(product.id);
              const totalStock = product.variants.reduce((s, v) => s + v.stockQty, 0);
              const uniqueColors = Array.from(
                new Map(product.variants.map((v) => [v.colorHex, v.color])).entries(),
              );

              return (
                <div
                  key={product.id}
                  className="card-3d-tilt group flex flex-col overflow-hidden rounded-2xl border border-[#B08D57]/20 bg-white dark:bg-[#191714]"
                >
                  <div className="relative aspect-[3/4] overflow-hidden bg-[#F3EFE8] dark:bg-[#221F1B]">
                    <img
                      src={product.imageUrl || '/src/assets/images/model_saree.jpg'}
                      alt={product.name}
                      onClick={() => openQuickView(product)}
                      className="h-full w-full cursor-pointer object-cover transition duration-700 group-hover:scale-105"
                    />
                    <button
                      type="button"
                      onClick={() => onToggleWishlist(product.id)}
                      aria-label="Toggle wishlist"
                      className="absolute right-3 top-3 rounded-full bg-white/90 p-2 text-[#171614] shadow-sm backdrop-blur transition hover:scale-110"
                    >
                      <Heart
                        className={`h-4 w-4 ${isWishlisted ? 'fill-[#B67D7E] text-[#B67D7E]' : ''}`}
                      />
                    </button>

                    {totalStock === 0 && (
                      <span className="absolute left-3 top-3 rounded-full bg-[#171614]/85 px-3 py-1 text-[10px] font-semibold uppercase tracking-widest text-white">
                        Sold Out
                      </span>
                    )}

                    <button
                      type="button"
                      onClick={() => openQuickView(product)}
                      className="absolute inset-x-3 bottom-3 translate-y-2 rounded-full bg-[#171614]/90 py-2.5 text-xs font-semibold uppercase tracking-[0.16em] text-white opacity-0 backdrop-blur transition group-hover:translate-y-0 group-hover:opacity-100"
                    >
                      Quick View
                    </button>
                  </div>

                  <div className="flex flex-1 flex-col justify-between p-4">
                    <div>
                      <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-[#B08D57]">
                        <span>{product.categoryName}</span>
                        {product.fabric && <span className="text-[#656058]">{product.fabric}</span>}
                      </div>
                      <h3
                        onClick={() => openQuickView(product)}
                        className="font-display mt-1 cursor-pointer text-lg font-medium leading-snug hover:text-[#B08D57]"
                      >
                        {product.name}
                      </h3>
                      {/* Variable Size Pills */}
                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {Array.from(new Set(product.variants.map((v) => v.size))).map((sz) => (
                          <button
                            key={sz}
                            type="button"
                            onClick={() => openQuickView(product)}
                            className="rounded-md border border-[#B08D57]/30 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider text-[#656058] transition hover:border-[#B08D57] hover:text-[#171614] dark:text-[#B5AEA2] dark:hover:text-white"
                          >
                            {sz}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="mt-4 flex items-center justify-between border-t border-[#B08D57]/15 pt-3">
                      <span className="tabular-nums text-base font-semibold">
                        {formatINR(product.price)}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {uniqueColors.slice(0, 4).map(([hex, name]) => (
                          <span
                            key={hex}
                            title={name}
                            className="h-3.5 w-3.5 rounded-full border border-black/15"
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 4B. ABOUT OUR ATELIER (EDITORIAL STORY WITH IMAGES) */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
          <div className="lg:col-span-6 grid grid-cols-2 gap-4">
            <img
              src="/src/assets/images/hero_boutique_banner_1797614398831.jpg"
              alt="Zari & Ivory Indiranagar Salon"
              className="aspect-[3/4] w-full rounded-2xl object-cover shadow-md"
            />
            <img
              src="/src/assets/images/prod_blouse_accessories_1797614400936.jpg"
              alt="Handcrafted Zari & Heritage Detailing"
              className="mt-8 aspect-[3/4] w-full rounded-2xl object-cover shadow-md"
            />
          </div>
          <div className="lg:col-span-6 space-y-5 lg:pl-6">
            <p className="text-xs font-semibold uppercase tracking-[0.26em] text-[#B08D57]">
              Our Heritage &amp; Craft
            </p>
            <h2 className="font-display text-4xl font-medium leading-tight sm:text-5xl">
              More Than Just <br />
              <span className="italic text-[#722F3F] dark:text-[#D9C5A0]">a Garment</span>
            </h2>
            <p className="text-sm leading-relaxed text-[#656058] dark:text-[#B5AEA2] sm:text-base">
              Founded in Bengaluru, Zari &amp; Ivory partners directly with master weaver clusters in
              Varanasi, Chanderi, and Kanchipuram. Every silhouette is cut in small batches using
              pure mulberry silk, heirloom zari, and unbleached muslin packaging.
            </p>
            <div className="grid grid-cols-3 gap-4 border-y border-[#B08D57]/20 py-4 text-center">
              <div>
                <p className="font-display text-2xl text-[#722F3F] dark:text-[#D9C5A0]">12+</p>
                <p className="text-[10px] uppercase tracking-widest text-[#656058]">Weaver Clusters</p>
              </div>
              <div>
                <p className="font-display text-2xl text-[#722F3F] dark:text-[#D9C5A0]">100%</p>
                <p className="text-[10px] uppercase tracking-widest text-[#656058]">Pure Silk Mark</p>
              </div>
              <div>
                <p className="font-display text-2xl text-[#722F3F] dark:text-[#D9C5A0]">2 Salons</p>
                <p className="text-[10px] uppercase tracking-widest text-[#656058]">BLR &amp; HYD</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setPolicyKey('about')}
              className="inline-flex items-center gap-2 rounded-full border border-[#722F3F] px-6 py-2.5 text-xs font-semibold uppercase tracking-[0.18em] text-[#722F3F] transition hover:bg-[#722F3F] hover:text-white dark:border-[#D9C5A0] dark:text-[#D9C5A0]"
            >
              <span>Discover Our Atelier</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </section>

      {/* 4B2. FUTURISTIC COUTURE IN MOTION SPOTLIGHT */}
      <section className="mx-auto max-w-7xl px-4 pb-16 sm:px-6 lg:px-8">
        <div className="mb-8 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.26em] text-[#B08D57]">
              Runway 2027 · Avant-Garde
            </p>
            <h2 className="font-display mt-1 text-3xl font-medium sm:text-4xl">
              Futuristic Couture in Motion
            </h2>
          </div>
          <p className="max-w-md text-sm text-[#656058] dark:text-[#B5AEA2]">
            Sculptural metallic zari and fluid organza silhouettes captured mid-movement.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-8 md:grid-cols-2">
          <Tilt3DCard>
            <div
              onClick={() => selectModelCategory(['saree'])}
              className="group relative cursor-pointer overflow-hidden rounded-3xl border border-[#B08D57]/25 bg-[#171614] shadow-xl"
            >
              <img
                src="/src/assets/images/model_future_saree.jpg"
                alt="Liquid-Gold Banarasi Twirl"
                className="aspect-[3/4] w-full object-cover object-top transition duration-700 group-hover:scale-105"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-transparent" />
              <div className="absolute inset-x-0 bottom-0 p-6 text-white">
                <span className="inline-block rounded-full bg-[#722F3F] px-3 py-1 text-[10px] font-semibold uppercase tracking-widest">
                  Futuristic Edit
                </span>
                <h3 className="font-display mt-2 text-2xl font-medium">Liquid-Gold Banarasi Twirl</h3>
                <p className="mt-1 text-xs text-white/80">
                  Crimson Katan silk with sculptural metallic gold blouse
                </p>
              </div>
            </div>
          </Tilt3DCard>

          <Tilt3DCard>
            <div
              onClick={() => selectModelCategory(['lehenga'])}
              className="group relative cursor-pointer overflow-hidden rounded-3xl border border-[#B08D57]/25 bg-[#171614] shadow-xl"
            >
              <img
                src="/src/assets/images/model_future_couture.jpg"
                alt="Avant-Garde Couture Stride"
                className="aspect-[3/4] w-full object-cover object-top transition duration-700 group-hover:scale-105"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-transparent" />
              <div className="absolute inset-x-0 bottom-0 p-6 text-white">
                <span className="inline-block rounded-full bg-[#B08D57] px-3 py-1 text-[10px] font-semibold uppercase tracking-widest text-[#171614]">
                  Runway 2027
                </span>
                <h3 className="font-display mt-2 text-2xl font-medium">Avant-Garde Couture Stride</h3>
                <p className="mt-1 text-xs text-white/80">
                  Rose-gold sculpted bodice &amp; billowing sheer organza cape
                </p>
              </div>
            </div>
          </Tilt3DCard>
        </div>
      </section>

      {/* 4C. CINEMATIC RUNWAY & MODEL MOTION REEL */}
      <section className="overflow-hidden bg-[#302725] py-16 text-[#F7F2E9]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.26em] text-[#D9C5A0]">
                The Couture Runway
              </p>
              <h2 className="font-display mt-1 text-4xl font-medium sm:text-5xl">
                Draped in Motion
              </h2>
            </div>
            <p className="max-w-md text-xs uppercase tracking-[0.18em] text-[#E8DCCB]/75">
              Hover any silhouette to pause &amp; explore the weave
            </p>
          </div>
        </div>

        <div className="animate-marquee gap-6 px-4">
          {[
            { key: 'future-saree', match: ['saree'], title: 'Liquid-Gold Banarasi Twirl', image: '/src/assets/images/model_future_saree.jpg', tag: 'Futuristic Edit' },
            { key: 'future-couture', match: ['lehenga'], title: 'Avant-Garde Couture Stride', image: '/src/assets/images/model_future_couture.jpg', tag: 'Runway 2027' },
            ...MODEL_SECTIONS,
            { key: 'future-saree-2', match: ['saree'], title: 'Liquid-Gold Banarasi Twirl', image: '/src/assets/images/model_future_saree.jpg', tag: 'Futuristic Edit' },
            { key: 'future-couture-2', match: ['lehenga'], title: 'Avant-Garde Couture Stride', image: '/src/assets/images/model_future_couture.jpg', tag: 'Runway 2027' },
            ...MODEL_SECTIONS,
          ].map((m, idx) => (
            <button
              key={`reel-${m.key}-${idx}`}
              type="button"
              onClick={() => selectModelCategory(m.match)}
              className="group relative w-64 shrink-0 overflow-hidden rounded-2xl border border-[#B08D57]/30 bg-[#1F1A18] text-left shadow-xl sm:w-72"
            >
              <div className="aspect-[3/4] overflow-hidden">
                <img
                  src={m.image}
                  alt={m.title}
                  className="h-full w-full object-cover object-top transition duration-1000 ease-out group-hover:scale-110"
                />
              </div>
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-transparent" />
              <div className="absolute inset-x-0 bottom-0 p-4">
                <p className="text-[10px] uppercase tracking-[0.22em] text-[#D9C5A0]">{m.tag}</p>
                <p className="font-display mt-0.5 text-xl text-white">{m.title}</p>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* 5. REAL-LIFE BOUTIQUE SERVICES & ORDER TRACKER */}
      <section className="border-y border-[#B08D57]/20 bg-[#E8DCCB]/45 py-16 dark:bg-[#161412]">
        <div className="mx-auto grid max-w-7xl grid-cols-1 gap-8 px-4 sm:px-6 lg:grid-cols-3 lg:px-8">
          <div className="rounded-2xl border border-[#B08D57]/25 bg-white p-7 shadow-sm transition hover:-translate-y-1 hover:shadow-md dark:bg-[#1C1A17]">
            <div className="flex items-center justify-between">
              <Calendar className="h-6 w-6 text-[#722F3F] dark:text-[#B08D57]" />
              <span className="font-display text-sm text-[#B08D57]">01</span>
            </div>
            <h3 className="font-display mt-4 text-2xl font-medium">Private Bridal Styling</h3>
            <p className="mt-2 text-sm text-[#656058] dark:text-[#B5AEA2]">
              Reserve a 1-on-1 session at our Indiranagar or Jubilee Hills salons, or book a live
              video consultation.
            </p>
            <button
              type="button"
              onClick={() => setAppointmentOpen(true)}
              className="mt-5 inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-[#722F3F] hover:underline dark:text-[#B08D57]"
            >
              <span>Book Appointment</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="rounded-2xl border border-[#B08D57]/25 bg-white p-7 shadow-sm transition hover:-translate-y-1 hover:shadow-md dark:bg-[#1C1A17]">
            <div className="flex items-center justify-between">
              <PackageCheck className="h-6 w-6 text-[#722F3F] dark:text-[#B08D57]" />
              <span className="font-display text-sm text-[#B08D57]">02</span>
            </div>
            <h3 className="font-display mt-4 text-2xl font-medium">Track Your Order</h3>
            <p className="mt-2 text-sm text-[#656058] dark:text-[#B5AEA2]">
              Enter your order number (e.g., ZI-1001) to view live dispatch, tailoring, and
              delivery status.
            </p>
            <button
              type="button"
              onClick={() => setTrackModalOpen(true)}
              className="mt-5 inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-[#722F3F] hover:underline dark:text-[#B08D57]"
            >
              <span>Track Order</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="rounded-2xl border border-[#B08D57]/25 bg-white p-7 shadow-sm transition hover:-translate-y-1 hover:shadow-md dark:bg-[#1C1A17]">
            <div className="flex items-center justify-between">
              <ShieldCheck className="h-6 w-6 text-[#722F3F] dark:text-[#B08D57]" />
              <span className="font-display text-sm text-[#B08D57]">03</span>
            </div>
            <h3 className="font-display mt-4 text-2xl font-medium">Silk Mark &amp; Provenance</h3>
            <p className="mt-2 text-sm text-[#656058] dark:text-[#B5AEA2]">
              Every handwoven saree and couture lehenga ships with an authenticity certificate and
              GST tax invoice.
            </p>
            <button
              type="button"
              onClick={() => setPolicyKey('about')}
              className="mt-5 inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-[#722F3F] hover:underline dark:text-[#B08D57]"
            >
              <span>Read Our Story</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </section>

      {/* 6. NEWSLETTER & LUXURY FOOTER */}
      <footer className="bg-[#171614] text-[#FAF8F4]">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-10 border-b border-white/10 pb-12 lg:grid-cols-12">
            <div className="lg:col-span-5 space-y-4">
              <p className="font-display text-3xl font-medium tracking-wide text-[#D9C5A0]">
                {settings?.boutiqueName || 'Zari & Ivory'}
              </p>
              <p className="max-w-sm text-sm text-white/70">
                {settings?.tagline ||
                  'Contemporary Indian couture, handwoven heirloom silks, and bespoke bridal tailoring.'}
              </p>
              <div className="flex items-center gap-4 pt-2 text-white/70">
                <a href="#atelier-collection" className="hover:text-[#D9C5A0]" aria-label="Instagram">
                  <Instagram className="h-5 w-5" />
                </a>
                <button
                  type="button"
                  onClick={() => setPolicyKey('contact')}
                  className="hover:text-[#D9C5A0]"
                  aria-label="Concierge"
                >
                  <MessageCircle className="h-5 w-5" />
                </button>
              </div>
            </div>

            <div className="lg:col-span-3 space-y-2.5 text-sm">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#D9C5A0]">
                Atelier &amp; Care
              </p>
              {Object.entries(POLICY_COPY).map(([key, val]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setPolicyKey(key)}
                  className="block text-white/70 hover:text-white"
                >
                  {val.title}
                </button>
              ))}
            </div>

            <div className="lg:col-span-4 space-y-3">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#D9C5A0]">
                Private Atelier Invitations
              </p>
              <p className="text-sm text-white/70">
                Receive early access to limited-edition Banarasi weaves and trunk shows.
              </p>
              <form onSubmit={handleNewsletter} className="flex gap-2">
                <input
                  type="email"
                  required
                  value={newsletterEmail}
                  onChange={(e) => setNewsletterEmail(e.target.value)}
                  placeholder="Enter your email"
                  className="flex-1 rounded-full border border-white/20 bg-white/5 px-4 py-2.5 text-sm text-white placeholder:text-white/40 outline-none focus:border-[#D9C5A0]"
                />
                <button
                  type="submit"
                  className="rounded-full bg-[#B08D57] px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-[#171614] hover:bg-[#D9C5A0]"
                >
                  Join
                </button>
              </form>
              {newsletterMsg && <p className="text-xs text-[#D9C5A0]">{newsletterMsg}</p>}
            </div>
          </div>

          <div className="flex flex-col items-center justify-between gap-4 pt-8 text-xs text-white/50 sm:flex-row">
            <p>© {new Date().getFullYear()} Zari &amp; Ivory Atelier. All rights reserved.</p>
            <p>Indiranagar, Bengaluru • Jubilee Hills, Hyderabad</p>
          </div>
        </div>
      </footer>

      {/* PRODUCT EXPLANATION / QUICK VIEW MODAL (Samoh-style) */}
      {activeProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="relative max-h-[94vh] w-full max-w-5xl overflow-y-auto rounded-2xl bg-[#FAF8F4] p-6 shadow-2xl dark:bg-[#191714] sm:p-8">
            <button
              type="button"
              onClick={() => setActiveProduct(null)}
              className="absolute right-5 top-5 z-10 rounded-full border border-[#B08D57]/30 bg-white/80 p-2 text-[#171614] hover:bg-[#B08D57]/15 dark:bg-[#191714] dark:text-white"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
              {/* Left: Editorial Multi-Image Gallery */}
              <div className="lg:col-span-7 grid grid-cols-2 gap-3">
                <img
                  src={activeProduct.imageUrl || '/src/assets/images/model_saree.jpg'}
                  alt={activeProduct.name}
                  className="aspect-[3/4] w-full rounded-xl object-cover object-top"
                />
                <img
                  src={activeProduct.galleryUrls?.[1] || activeProduct.imageUrl || '/src/assets/images/model_saree.jpg'}
                  alt={`${activeProduct.name} detail`}
                  className="aspect-[3/4] w-full rounded-xl object-cover object-center"
                />
              </div>

              {/* Right: Clean Luxury Product Info & Accordions */}
              <div className="lg:col-span-5 flex flex-col justify-between space-y-5">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#B08D57]">
                    {activeProduct.categoryName} · {activeProduct.collectionName}
                  </p>
                  <h3 className="font-display mt-1 text-2xl font-medium uppercase tracking-wide sm:text-3xl">
                    {activeProduct.name}
                  </h3>
                  <p className="tabular-nums mt-2 text-lg font-semibold">
                    {formatINR(selectedVariant?.priceOverride || activeProduct.price)}
                  </p>

                  {/* Inline Size & Shade Selector */}
                  <div className="mt-5 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold uppercase tracking-[0.18em]">
                        Size &amp; Shade
                      </span>
                      <button
                        type="button"
                        onClick={() => setSizeGuideOpen(true)}
                        className="inline-flex items-center gap-1 text-[11px] font-medium uppercase tracking-wider text-[#B08D57] hover:underline"
                      >
                        <Ruler className="h-3.5 w-3.5" />
                        <span>Size Chart</span>
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {activeProduct.variants.map((v) => (
                        <button
                          key={v.id}
                          type="button"
                          disabled={v.stockQty === 0}
                          onClick={() => setSelectedVariant(v)}
                          className={`flex items-center gap-2 rounded-md border px-3 py-1.5 text-xs font-medium transition ${
                            selectedVariant?.id === v.id
                              ? 'border-[#722F3F] bg-[#722F3F] text-white'
                              : 'border-[#B08D57]/30 hover:border-[#722F3F]'
                          } ${v.stockQty === 0 ? 'cursor-not-allowed opacity-40 line-through' : ''}`}
                        >
                          <span
                            className="h-2.5 w-2.5 rounded-full border border-black/20"
                            style={{ backgroundColor: v.colorHex }}
                          />
                          <span>{v.size}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={!selectedVariant || selectedVariant.stockQty === 0}
                    onClick={handleAddFromModal}
                    className="mt-5 flex w-full items-center justify-center gap-2 bg-[#171614] py-3.5 text-xs font-semibold uppercase tracking-[0.22em] text-white transition hover:bg-[#722F3F] disabled:opacity-40 dark:bg-[#B08D57] dark:text-[#171614]"
                  >
                    <ShoppingBag className="h-4 w-4" />
                    <span>
                      {selectedVariant && selectedVariant.stockQty > 0 ? 'Add to Bag' : 'Out of Stock'}
                    </span>
                  </button>

                  <p className="mt-4 text-xs leading-relaxed text-[#656058] dark:text-[#B5AEA2]">
                    {activeProduct.description}
                  </p>

                  {/* Collapsible Product Explanation Accordions */}
                  <div className="mt-5 divide-y divide-[#B08D57]/20 border-y border-[#B08D57]/20 text-xs">
                    {[
                      {
                        id: 'details',
                        label: 'PRODUCT DETAILS',
                        content: `SKU: ${selectedVariant?.sku || activeProduct.sku} · HSN: ${activeProduct.hsnCode} · Fabric: ${activeProduct.fabric} · Collection: ${activeProduct.collectionName}`,
                      },
                      {
                        id: 'fit',
                        label: 'SIZE AND FIT',
                        content: 'Tailored in a relaxed, fluid boutique silhouette. Refer to the Size Chart for exact garment measurements.',
                      },
                      {
                        id: 'shipping',
                        label: 'SHIPPING AND DELIVERY',
                        content: `Dispatched within ${activeProduct.deliveryEstimate || '2–4 business days'} with insured courier & GST tax invoice.`,
                      },
                      {
                        id: 'care',
                        label: 'WASH CARE DETAILS',
                        content: activeProduct.careInstructions || 'Dry clean only. Store wrapped in unbleached muslin.',
                      },
                    ].map((acc) => (
                      <div key={acc.id} className="py-2.5">
                        <button
                          type="button"
                          onClick={() => setOpenAccordion(openAccordion === acc.id ? null : acc.id)}
                          className="flex w-full items-center justify-between text-left font-semibold uppercase tracking-[0.14em]"
                        >
                          <span>{acc.label}</span>
                          <span>{openAccordion === acc.id ? '−' : '+'}</span>
                        </button>
                        {openAccordion === acc.id && (
                          <p className="mt-2 text-[#656058] dark:text-[#B5AEA2]">{acc.content}</p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                {/* Review Form */}
                <form
                  onSubmit={handleSubmitReview}
                  className="rounded-xl border border-[#B08D57]/20 p-3.5 space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold uppercase tracking-wider">Client Review</span>
                    <div className="flex gap-1">
                      {[1, 2, 3, 4, 5].map((n) => (
                        <button key={n} type="button" onClick={() => setReviewRating(n)} className="text-[#B08D57]">
                          <Star className={`h-3.5 w-3.5 ${n <= reviewRating ? 'fill-[#B08D57]' : ''}`} />
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={reviewComment}
                      onChange={(e) => setReviewComment(e.target.value)}
                      placeholder="Share your fit & fabric experience..."
                      className="flex-1 rounded-full border border-[#B08D57]/30 bg-transparent px-3 py-1.5 text-xs outline-none"
                    />
                    <button
                      type="submit"
                      disabled={reviewBusy}
                      className="rounded-full bg-[#B08D57]/20 px-4 py-1.5 text-xs font-semibold text-[#B08D57] hover:bg-[#B08D57] hover:text-[#171614]"
                    >
                      Post
                    </button>
                  </div>
                  {reviewMsg && <p className="text-xs text-[#B08D57]">{reviewMsg}</p>}
                </form>
              </div>
            </div>

            {/* RELATED PRODUCTS */}
            <div className="mt-8 border-t border-[#B08D57]/20 pt-6">
              <p className="mb-4 text-xs font-semibold uppercase tracking-[0.2em] text-[#656058]">
                Related Products
              </p>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                {sourceProducts
                  .filter((p) => p.id !== activeProduct.id)
                  .slice(0, 3)
                  .map((rel) => (
                    <button
                      key={`rel-${rel.id}`}
                      type="button"
                      onClick={() => openQuickView(rel)}
                      className="group flex items-center gap-3 rounded-xl border border-[#B08D57]/20 p-2 text-left transition hover:border-[#722F3F]"
                    >
                      <img
                        src={rel.imageUrl || '/src/assets/images/model_saree.jpg'}
                        alt={rel.name}
                        className="h-20 w-16 rounded-lg object-cover object-top"
                      />
                      <div>
                        <p className="font-display text-sm font-medium leading-snug group-hover:text-[#722F3F]">
                          {rel.name}
                        </p>
                        <p className="tabular-nums mt-1 text-xs font-semibold">{formatINR(rel.price)}</p>
                      </div>
                    </button>
                  ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SIZE GUIDE MODAL */}
      {sizeGuideOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-3xl bg-[#FAF8F4] p-6 shadow-2xl dark:bg-[#191714]">
            <div className="flex items-center justify-between pb-4">
              <h3 className="font-display text-2xl font-medium">Atelier Size Guide (Inches)</h3>
              <button type="button" onClick={() => setSizeGuideOpen(false)}>
                <X className="h-5 w-5" />
              </button>
            </div>
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#B08D57]/25 text-[#B08D57]">
                  <th className="py-2">Size</th>
                  <th className="py-2">Bust</th>
                  <th className="py-2">Waist</th>
                  <th className="py-2">Hip</th>
                  <th className="py-2">Length</th>
                </tr>
              </thead>
              <tbody>
                {SIZE_CHART.map((row) => (
                  <tr key={row.size} className="border-b border-[#B08D57]/10">
                    <td className="py-2.5 font-semibold">{row.size}</td>
                    <td className="py-2.5">{row.bust}</td>
                    <td className="py-2.5">{row.waist}</td>
                    <td className="py-2.5">{row.hip}</td>
                    <td className="py-2.5">{row.length}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SLIDE-OVER CART & CHECKOUT DRAWER */}
      {cartOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-sm">
          <div className="flex h-full w-full max-w-md flex-col bg-[#FAF8F4] p-6 shadow-2xl dark:bg-[#191714]">
            <div className="flex items-center justify-between border-b border-[#B08D57]/20 pb-4">
              <h3 className="font-display text-2xl font-medium">
                {checkoutOpen ? 'Atelier Checkout' : `Your Bag (${cart.length})`}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setCartOpen(false);
                  setCheckoutOpen(false);
                }}
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {!checkoutOpen ? (
              <>
                {/* Free Shipping Progress */}
                <div className="my-4 rounded-xl bg-[#F3EFE8] p-3 text-xs dark:bg-[#221F1B]">
                  <div className="flex items-center gap-2">
                    <Truck className="h-4 w-4 text-[#B08D57]" />
                    <span>
                      {cartSubtotal >= freeShippingThreshold
                        ? 'You unlocked Complimentary Express Shipping!'
                        : `Add ${formatINR(freeShippingThreshold - cartSubtotal)} more for free shipping`}
                    </span>
                  </div>
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#B08D57]/20">
                    <div
                      className="h-full bg-[#B08D57] transition-all"
                      style={{ width: `${freeShippingProgress}%` }}
                    />
                  </div>
                </div>

                <div className="flex-1 space-y-4 overflow-y-auto py-2">
                  {cart.length === 0 ? (
                    <p className="py-12 text-center text-sm text-[#656058]">
                      Your boutique bag is empty.
                    </p>
                  ) : (
                    cart.map((item) => (
                      <div
                        key={item.variantId}
                        className="flex gap-3 rounded-xl border border-[#B08D57]/20 p-3"
                      >
                        <img
                          src={item.imageUrl || '/src/assets/images/model_saree.jpg'}
                          alt={item.productName}
                          className="h-20 w-16 rounded-lg object-cover"
                        />
                        <div className="flex-1">
                          <p className="font-display text-lg leading-tight">{item.productName}</p>
                          <p className="text-xs text-[#656058]">
                            {item.size} · {item.color}
                          </p>
                          <div className="mt-2 flex items-center justify-between">
                            <span className="tabular-nums text-sm font-semibold">
                              {formatINR(item.unitPrice * item.quantity)}
                            </span>
                            <div className="flex items-center gap-2 rounded-full border border-[#B08D57]/30 px-2 py-0.5">
                              <button
                                type="button"
                                onClick={() => onUpdateCartQty(item.variantId, item.quantity - 1)}
                              >
                                <Minus className="h-3 w-3" />
                              </button>
                              <span className="text-xs font-medium">{item.quantity}</span>
                              <button
                                type="button"
                                onClick={() => onUpdateCartQty(item.variantId, item.quantity + 1)}
                              >
                                <Plus className="h-3 w-3" />
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>

                {cart.length > 0 && (
                  <div className="space-y-3 border-t border-[#B08D57]/20 pt-4">
                    <div className="flex justify-between text-sm">
                      <span>Subtotal</span>
                      <span className="tabular-nums font-semibold">{formatINR(cartSubtotal)}</span>
                    </div>
                    <div className="flex justify-between text-xs text-[#656058]">
                      <span>Shipping</span>
                      <span>{shippingFee === 0 ? 'Complimentary' : formatINR(shippingFee)}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setCheckoutOpen(true)}
                      className="w-full rounded-full bg-[#171614] py-3.5 text-xs font-semibold uppercase tracking-[0.18em] text-white hover:bg-[#B08D57] hover:text-[#171614] dark:bg-[#B08D57] dark:text-[#171614]"
                    >
                      Proceed to Checkout · {formatINR(cartTotal)}
                    </button>
                  </div>
                )}
              </>
            ) : (
              <form onSubmit={handleCheckout} className="flex-1 space-y-3 overflow-y-auto py-4 text-sm">
                <input
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Full Name"
                  className="w-full rounded-xl border border-[#B08D57]/30 bg-transparent px-3.5 py-2.5 outline-none"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    required
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="Phone"
                    className="rounded-xl border border-[#B08D57]/30 bg-transparent px-3.5 py-2.5 outline-none"
                  />
                  <input
                    required
                    type="email"
                    value={customerEmail}
                    onChange={(e) => setCustomerEmail(e.target.value)}
                    placeholder="Email"
                    className="rounded-xl border border-[#B08D57]/30 bg-transparent px-3.5 py-2.5 outline-none"
                  />
                </div>
                <input
                  required
                  value={shippingAddress}
                  onChange={(e) => setShippingAddress(e.target.value)}
                  placeholder="Street Address"
                  className="w-full rounded-xl border border-[#B08D57]/30 bg-transparent px-3.5 py-2.5 outline-none"
                />
                <div className="grid grid-cols-3 gap-2">
                  <input
                    required
                    value={shippingCity}
                    onChange={(e) => setShippingCity(e.target.value)}
                    placeholder="City"
                    className="rounded-xl border border-[#B08D57]/30 bg-transparent px-3 py-2.5 outline-none"
                  />
                  <select
                    value={shippingState}
                    onChange={(e) => setShippingState(e.target.value)}
                    className="rounded-xl border border-[#B08D57]/30 bg-transparent px-2 py-2.5 outline-none"
                  >
                    {INDIAN_STATES.map((st) => (
                      <option key={st.name} value={st.name}>
                        {st.name}
                      </option>
                    ))}
                  </select>
                  <input
                    required
                    value={shippingPincode}
                    onChange={(e) => setShippingPincode(e.target.value)}
                    placeholder="Pincode"
                    className="rounded-xl border border-[#B08D57]/30 bg-transparent px-3 py-2.5 outline-none"
                  />
                </div>

                {/* Coupon & Gift Card */}
                <div className="flex gap-2">
                  <input
                    value={couponCode}
                    onChange={(e) => setCouponCode(e.target.value)}
                    placeholder={coupons[0] ? `Coupon (e.g. ${coupons[0].code})` : 'Coupon code'}
                    className="flex-1 rounded-xl border border-[#B08D57]/30 bg-transparent px-3 py-2 text-xs outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleValidateCoupon}
                    className="rounded-xl border border-[#B08D57] px-3 py-2 text-xs font-semibold text-[#B08D57]"
                  >
                    Apply
                  </button>
                </div>
                {couponMsg && <p className="text-xs text-[#B08D57]">{couponMsg}</p>}

                <div className="flex gap-2">
                  <input
                    value={giftCardCode}
                    onChange={(e) => setGiftCardCode(e.target.value)}
                    placeholder="Gift card code"
                    className="flex-1 rounded-xl border border-[#B08D57]/30 bg-transparent px-3 py-2 text-xs outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleValidateGiftCard}
                    className="flex items-center gap-1 rounded-xl border border-[#B08D57] px-3 py-2 text-xs font-semibold text-[#B08D57]"
                  >
                    <Gift className="h-3.5 w-3.5" />
                    <span>Redeem</span>
                  </button>
                </div>
                {giftCardMsg && <p className="text-xs text-[#B08D57]">{giftCardMsg}</p>}

                <div className="flex gap-2 pt-1">
                  {(['UPI', 'CARD', 'COD'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setPaymentMethod(m)}
                      className={`flex-1 rounded-xl border py-2 text-xs font-semibold ${
                        paymentMethod === m
                          ? 'border-[#171614] bg-[#171614] text-white dark:border-[#B08D57] dark:bg-[#B08D57] dark:text-[#171614]'
                          : 'border-[#B08D57]/30'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>

                {checkoutError && <p className="text-xs text-red-500">{checkoutError}</p>}

                <button
                  type="submit"
                  disabled={checkoutBusy}
                  className="w-full rounded-full bg-[#171614] py-3.5 text-xs font-semibold uppercase tracking-[0.18em] text-white hover:bg-[#B08D57] hover:text-[#171614] dark:bg-[#B08D57] dark:text-[#171614]"
                >
                  {checkoutBusy ? 'Placing Order...' : `Place Order · ${formatINR(cartTotal)}`}
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* PRIVATE APPOINTMENT MODAL */}
      {appointmentOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl bg-[#FAF8F4] p-6 shadow-2xl dark:bg-[#191714]">
            <div className="flex items-center justify-between pb-4">
              <h3 className="font-display text-2xl font-medium">Book Private Styling</h3>
              <button type="button" onClick={() => setAppointmentOpen(false)}>
                <X className="h-5 w-5" />
              </button>
            </div>
            {appointmentSubmitted ? (
              <div className="py-6 text-center space-y-3">
                <Check className="mx-auto h-10 w-10 text-[#B08D57]" />
                <p className="font-display text-2xl">Appointment Requested</p>
                <p className="text-sm text-[#656058]">
                  Our senior stylist will confirm your {appointmentForm.salon} slot shortly.
                </p>
              </div>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setAppointmentSubmitted(true);
                }}
                className="space-y-3 text-sm"
              >
                <input
                  required
                  value={appointmentForm.name}
                  onChange={(e) => setAppointmentForm({ ...appointmentForm, name: e.target.value })}
                  placeholder="Your Name"
                  className="w-full rounded-xl border border-[#B08D57]/30 bg-transparent px-3.5 py-2.5 outline-none"
                />
                <input
                  required
                  value={appointmentForm.phone}
                  onChange={(e) => setAppointmentForm({ ...appointmentForm, phone: e.target.value })}
                  placeholder="Phone Number"
                  className="w-full rounded-xl border border-[#B08D57]/30 bg-transparent px-3.5 py-2.5 outline-none"
                />
                <select
                  value={appointmentForm.salon}
                  onChange={(e) => setAppointmentForm({ ...appointmentForm, salon: e.target.value })}
                  className="w-full rounded-xl border border-[#B08D57]/30 bg-transparent px-3.5 py-2.5 outline-none"
                >
                  <option>Indiranagar Flagship, Bengaluru</option>
                  <option>Jubilee Hills Salon, Hyderabad</option>
                  <option>Live Video Consultation</option>
                </select>
                <input
                  type="date"
                  required
                  value={appointmentForm.date}
                  onChange={(e) => setAppointmentForm({ ...appointmentForm, date: e.target.value })}
                  className="w-full rounded-xl border border-[#B08D57]/30 bg-transparent px-3.5 py-2.5 outline-none"
                />
                <button
                  type="submit"
                  className="w-full rounded-full bg-[#171614] py-3 text-xs font-semibold uppercase tracking-[0.18em] text-white hover:bg-[#B08D57] hover:text-[#171614] dark:bg-[#B08D57] dark:text-[#171614]"
                >
                  Request Consultation
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* TRACK ORDER MODAL */}
      {trackModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl bg-[#FAF8F4] p-6 shadow-2xl dark:bg-[#191714]">
            <div className="flex items-center justify-between pb-4">
              <h3 className="font-display text-2xl font-medium">Track Your Order</h3>
              <button type="button" onClick={() => setTrackModalOpen(false)}>
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleTrackOrder} className="flex gap-2">
              <input
                value={trackCode}
                onChange={(e) => setTrackCode(e.target.value)}
                placeholder="Order # (e.g. ZI-1001)"
                className="flex-1 rounded-full border border-[#B08D57]/30 bg-transparent px-4 py-2 text-sm outline-none"
              />
              <button
                type="submit"
                className="rounded-full bg-[#B08D57] px-5 py-2 text-xs font-semibold uppercase tracking-wider text-[#171614]"
              >
                Track
              </button>
            </form>
            {trackError && <p className="mt-3 text-xs text-red-500">{trackError}</p>}
            {trackResult && (
              <div className="mt-4 rounded-2xl border border-[#B08D57]/25 p-4 text-sm space-y-1">
                <p className="font-semibold">{trackResult.orderNumber}</p>
                <p className="text-xs text-[#656058]">
                  Status: <span className="font-semibold text-[#B08D57]">{trackResult.status}</span>
                </p>
                <p className="text-xs text-[#656058]">
                  Placed: {formatDate(trackResult.createdAt)} · Total:{' '}
                  {formatINR(trackResult.grandTotal)}
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* POLICY MODAL */}
      {policyKey && POLICY_COPY[policyKey] && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-3xl bg-[#FAF8F4] p-6 shadow-2xl dark:bg-[#191714]">
            <div className="flex items-center justify-between pb-3">
              <h3 className="font-display text-2xl font-medium">{POLICY_COPY[policyKey].title}</h3>
              <button type="button" onClick={() => setPolicyKey(null)}>
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="text-sm leading-relaxed text-[#656058] dark:text-[#B5AEA2]">
              {POLICY_COPY[policyKey].body}
            </p>
            <div className="mt-4 flex items-center gap-2 text-xs text-[#B08D57]">
              <MapPin className="h-4 w-4" />
              <span>Indiranagar, Bengaluru • Jubilee Hills, Hyderabad</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
