import { adminDb } from '../lib/firebase-admin.ts';

export const DEFAULT_SETTINGS = {
  id: 1,
  boutiqueName: 'Zari & Ivory',
  tagline: 'Handwoven silk, tailored for quiet permanence',
  address: '42, 100 Feet Road, Indiranagar',
  city: 'Bengaluru',
  state: 'Karnataka',
  stateCode: '29',
  pincode: '560038',
  phone: '+91 80 4123 8900',
  email: 'concierge@zariandivory.in',
  website: 'https://zariandivory.in',
  gstin: '29AAACZ1234F1Z5',
  panNumber: 'AAACZ1234F',
  invoicePrefix: 'ZI',
  nextInvoiceSeq: 1001,
  currency: 'INR',
  enableGstBilling: true,
  defaultTaxRate: '5.00',
  shippingCharge: '199.00',
  freeShippingAbove: '5000.00',
  returnWindowDays: 7,
  storeTimings: 'Mon–Sun, 10:30 AM – 8:30 PM',
  termsText: 'Exchange within 7 days with original tags and tax invoice.',
};

export const DEFAULT_CATEGORIES = [
  { id: 1, name: 'Banarasi Sarees', slug: 'banarasi-sarees', description: 'Handwoven Katan silk & antique zari', imageUrl: '/src/assets/images/model_saree.jpg', displayOrder: 1, isActive: true },
  { id: 2, name: 'Bridal Lehengas', slug: 'bridal-lehengas', description: 'Zardozi & heirloom couture', imageUrl: '/src/assets/images/model_lehenga.jpg', displayOrder: 2, isActive: true },
  { id: 3, name: 'Chanderi Kurtis', slug: 'chanderi-kurtis', description: 'Featherlight silk-cotton & gota patti', imageUrl: '/src/assets/images/model_kurti.jpg', displayOrder: 3, isActive: true },
  { id: 4, name: 'Resort Dresses', slug: 'resort-dresses', description: 'Fluid raw silk & sheer organza', imageUrl: '/src/assets/images/model_dress.jpg', displayOrder: 4, isActive: true },
  { id: 5, name: 'Zari Blouses', slug: 'zari-blouses', description: 'Hand-embroidered finishing touches', imageUrl: '/src/assets/images/model_blouse.jpg', displayOrder: 5, isActive: true },
];

export const DEFAULT_PRODUCTS = [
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
    careInstructions: 'Dry clean only. Store wrapped in unbleached muslin.',
    price: '28500.00',
    discountPrice: null,
    costPrice: '16000.00',
    taxRateId: 1,
    taxRate: '5.00',
    imageUrl: '/src/assets/images/model_saree.jpg',
    galleryUrls: ['/src/assets/images/model_saree.jpg', '/src/assets/images/prod_banarasi_saree_1797614399750.jpg'],
    isFeatured: true,
    isNewArrival: true,
    isBestSeller: true,
    isActive: true,
    returnEligible: true,
    deliveryEstimate: '2–4 business days',
    variants: [
      { id: 101, productId: 1, size: 'Free Size', color: 'Crimson Gold', colorHex: '#8B1E24', sku: 'ZI-SAR-001-CG', barcode: '8901234500011', priceOverride: null, costPriceOverride: null, stockQty: 6, reservedQty: 0, minStockLevel: 1, isActive: true },
      { id: 102, productId: 1, size: 'Free Size', color: 'Champagne Ivory', colorHex: '#D9C5A0', sku: 'ZI-SAR-001-CI', barcode: '8901234500012', priceOverride: null, costPriceOverride: null, stockQty: 4, reservedQty: 0, minStockLevel: 1, isActive: true },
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
    galleryUrls: ['/src/assets/images/model_lehenga.jpg', '/src/assets/images/prod_bridal_lehenga_1797614399983.jpg'],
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
    galleryUrls: ['/src/assets/images/model_kurti.jpg', '/src/assets/images/prod_chanderi_kurti_1797614398784.jpg'],
    isFeatured: true,
    isNewArrival: false,
    isBestSeller: true,
    isActive: true,
    returnEligible: true,
    deliveryEstimate: '2–3 business days',
    variants: [
      { id: 301, productId: 3, size: 'S', color: 'Sage Ivory', colorHex: '#9CAF9C', sku: 'ZI-KUR-003-S', barcode: '8901234500035', priceOverride: null, costPriceOverride: null, stockQty: 8, reservedQty: 0, minStockLevel: 2, isActive: true },
      { id: 302, productId: 3, size: 'M', color: 'Sage Ivory', colorHex: '#9CAF9C', sku: 'ZI-KUR-003-M', barcode: '8901234500036', priceOverride: null, costPriceOverride: null, stockQty: 10, reservedQty: 0, minStockLevel: 2, isActive: true },
      { id: 303, productId: 3, size: 'L', color: 'Sage Ivory', colorHex: '#9CAF9C', sku: 'ZI-KUR-003-L', barcode: '8901234500037', priceOverride: null, costPriceOverride: null, stockQty: 5, reservedQty: 0, minStockLevel: 2, isActive: true },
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
    galleryUrls: ['/src/assets/images/model_dress.jpg', '/src/assets/images/prod_ivory_dress_1797614399945.jpg'],
    isFeatured: true,
    isNewArrival: true,
    isBestSeller: false,
    isActive: true,
    returnEligible: true,
    deliveryEstimate: '2–4 business days',
    variants: [
      { id: 401, productId: 4, size: 'S', color: 'Warm Ivory', colorHex: '#F3EFE8', sku: 'ZI-DRS-004-S', barcode: '8901234500042', priceOverride: null, costPriceOverride: null, stockQty: 6, reservedQty: 0, minStockLevel: 1, isActive: true },
      { id: 402, productId: 4, size: 'M', color: 'Warm Ivory', colorHex: '#F3EFE8', sku: 'ZI-DRS-004-M', barcode: '8901234500043', priceOverride: null, costPriceOverride: null, stockQty: 7, reservedQty: 0, minStockLevel: 1, isActive: true },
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
    galleryUrls: ['/src/assets/images/model_blouse.jpg', '/src/assets/images/prod_blouse_accessories_1797614400936.jpg'],
    isFeatured: false,
    isNewArrival: true,
    isBestSeller: true,
    isActive: true,
    returnEligible: true,
    deliveryEstimate: '2–3 business days',
    variants: [
      { id: 501, productId: 5, size: 'S (34)', color: 'Antique Gold', colorHex: '#B08D57', sku: 'ZI-BLS-005-34', barcode: '8901234500059', priceOverride: null, costPriceOverride: null, stockQty: 9, reservedQty: 0, minStockLevel: 2, isActive: true },
      { id: 502, productId: 5, size: 'M (36)', color: 'Antique Gold', colorHex: '#B08D57', sku: 'ZI-BLS-005-36', barcode: '8901234500060', priceOverride: null, costPriceOverride: null, stockQty: 11, reservedQty: 0, minStockLevel: 2, isActive: true },
    ],
  },
];

export const DEFAULT_BANNERS = [
  {
    slot: 'hero',
    title: 'Woven in Gold. Draped in Grace.',
    subtitle: 'Small-batch Banarasi sarees, Chanderi kurtis, and bridal ensembles finished by master karigars.',
    ctaLabel: 'Explore Collection',
    isActive: true,
  },
];

const hasGoogleCreds = Boolean(process.env['GOOGLE_APPLICATION_CREDENTIALS']);

export async function getFirestoreStorefrontMeta() {
  if (!hasGoogleCreds) {
    return {
      settings: DEFAULT_SETTINGS,
      categories: DEFAULT_CATEGORIES,
      branches: [],
      coupons: [{ code: 'WELCOME10', discountType: 'PERCENT', discountValue: '10' }],
    };
  }
  try {
    const [settingsSnap, catsSnap] = await Promise.all([
      adminDb.collection('store_settings').doc('default').get(),
      adminDb.collection('categories').get(),
    ]);
    const settings = settingsSnap.exists ? settingsSnap.data() : DEFAULT_SETTINGS;
    const categories = catsSnap.empty
      ? DEFAULT_CATEGORIES
      : catsSnap.docs.map((d: any) => d.data());
    return { settings, categories, branches: [], coupons: [{ code: 'WELCOME10', discountType: 'PERCENT', discountValue: '10' }] };
  } catch {
    return {
      settings: DEFAULT_SETTINGS,
      categories: DEFAULT_CATEGORIES,
      branches: [],
      coupons: [{ code: 'WELCOME10', discountType: 'PERCENT', discountValue: '10' }],
    };
  }
}

export async function getFirestoreProducts() {
  if (!hasGoogleCreds) return DEFAULT_PRODUCTS;
  try {
    const snap = await adminDb.collection('products').get();
    if (snap.empty) return DEFAULT_PRODUCTS;
    return snap.docs.map((d: any) => d.data());
  } catch {
    return DEFAULT_PRODUCTS;
  }
}

export async function getFirestoreBanners() {
  if (!hasGoogleCreds) return DEFAULT_BANNERS;
  try {
    const snap = await adminDb.collection('website_banners').get();
    if (snap.empty) return DEFAULT_BANNERS;
    return snap.docs.map((d: any) => d.data());
  } catch {
    return DEFAULT_BANNERS;
  }
}
