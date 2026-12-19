import { eq, sql } from 'drizzle-orm';
import { db } from './index.ts';
import {
  branches,
  branchStock,
  categories,
  coupons,
  customers,
  employees,
  expenses,
  giftCards,
  orderItems,
  orders,
  payments,
  products,
  productVariants,
  purchases,
  purchaseItems,
  reviews,
  stockMovements,
  storeSettings,
  suppliers,
  taxRates,
  auditLogs,
  websiteBanners,
} from './schema.ts';

const IMG = {
  hero: '/src/assets/images/hero_boutique_banner_1797614398831.jpg',
  saree: '/src/assets/images/prod_banarasi_saree_1797614399750.jpg',
  kurti: '/src/assets/images/prod_chanderi_kurti_1797614398784.jpg',
  lehenga: '/src/assets/images/prod_bridal_lehenga_1797614399983.jpg',
  dress: '/src/assets/images/prod_ivory_dress_1797614399945.jpg',
  blouse: '/src/assets/images/prod_blouse_accessories_1797614400936.jpg',
};

let seedPromise: Promise<void> | null = null;

export async function ensureSeeded(): Promise<void> {
  if (!seedPromise) {
    seedPromise = runSeed().catch((err) => {
      seedPromise = null;
      throw err;
    });
  }
  return seedPromise;
}

async function seedExtras(): Promise<void> {
  await db
    .insert(websiteBanners)
    .values([
      {
        slot: 'ANNOUNCEMENT',
        title: 'Complimentary insured shipping across India on orders above ₹5,000',
        subtitle: 'Use WELCOME10 for 10% off your first boutique order',
        ctaLabel: 'Shop New Arrivals',
        isActive: true,
      },
      {
        slot: 'HERO',
        title: 'Handwoven silk, tailored for quiet permanence',
        subtitle: 'Small-batch Banarasi sarees, Chanderi kurtis, and bridal ensembles finished by master karigars—available online and in our flagship salons.',
        ctaLabel: 'Explore Collection',
        isActive: true,
      },
    ])
    .onConflictDoNothing();

  await db
    .insert(giftCards)
    .values({
      code: 'GIFT5000',
      initialBalance: '5000.00',
      balance: '5000.00',
      issuedToName: 'Boutique Privilege Card',
      issuedToEmail: 'concierge@zariandivory.in',
      expiresOn: '2027-12-31',
      isActive: true,
    })
    .onConflictDoNothing();
}

async function runSeed(): Promise<void> {
  await seedExtras();
  // Check if settings & categories already exist
  const catCount = await db.select({ count: sql<number>`count(*)::int` }).from(categories);
  if ((catCount[0]?.count ?? 0) > 0) {
    return;
  }

  console.log('Seeding Zari & Ivory boutique database...');

  // 1. Store Settings
  await db.insert(storeSettings).values({
    boutiqueName: 'Zari & Ivory',
    tagline: 'Handwoven Heritage & Modern Couture',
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
    nextInvoiceSeq: 1009,
    nextOrderSeq: 5009,
    nextPurchaseSeq: 2003,
    nextReturnSeq: 3001,
    currency: 'INR',
    enableGstBilling: true,
    defaultTaxRate: '12.00',
    shippingCharge: '150.00',
    freeShippingAbove: '5000.00',
    returnWindowDays: 7,
    storeTimings: 'Mon–Sun, 10:30 AM – 8:30 PM',
    termsText:
      'Goods once sold can be exchanged within 7 days with original tags and invoice intact. Dry clean only for handwoven silk, organza, and zari garments.',
  });

  // 2. Branches
  const [b1, b2] = await db
    .insert(branches)
    .values([
      {
        code: 'BLR-IND',
        name: 'Indiranagar Flagship Atelier',
        address: '42, 100 Feet Road, Indiranagar',
        city: 'Bengaluru',
        state: 'Karnataka',
        stateCode: '29',
        pincode: '560038',
        phone: '+91 80 4123 8900',
        email: 'blr@zariandivory.in',
        gstin: '29AAACZ1234F1Z5',
        isPrimary: true,
      },
      {
        code: 'HYD-JUB',
        name: 'Jubilee Hills Salon',
        address: 'Plot 814, Road No. 36, Jubilee Hills',
        city: 'Hyderabad',
        state: 'Telangana',
        stateCode: '36',
        pincode: '500033',
        phone: '+91 40 2355 7200',
        email: 'hyd@zariandivory.in',
        gstin: '36AAACZ1234F1Z8',
        isPrimary: false,
      },
    ])
    .returning();

  // 3. Tax Rates (Configurable Indian GST slabs)
  const [gst5, gst12, gst18, gst0] = await db
    .insert(taxRates)
    .values([
      {
        name: 'GST 5% (Apparel / Silk)',
        rate: '5.00',
        hsnCode: '5007',
        description: 'Handwoven sarees and apparel under ₹1,000',
        isDefault: false,
      },
      {
        name: 'GST 12% (Designer Apparel)',
        rate: '12.00',
        hsnCode: '6204',
        description: 'Standard GST for designer ethnic & western garments above ₹1,000',
        isDefault: true,
      },
      {
        name: 'GST 18% (Accessories & Potlis)',
        rate: '18.00',
        hsnCode: '4202',
        description: 'Fashion accessories, clutches, and embellished jewellery',
        isDefault: false,
      },
      {
        name: 'Exempt (0%)',
        rate: '0.00',
        hsnCode: '9999',
        description: 'Non-GST / exempt items',
        isDefault: false,
      },
    ])
    .returning();

  // 4. Categories (All boutique categories)
  const catRows = await db
    .insert(categories)
    .values([
      { name: 'Sarees', slug: 'sarees', description: 'Handwoven Banarasi, Kanjivaram, and organza drapes', imageUrl: IMG.saree, displayOrder: 1 },
      { name: 'Kurtis', slug: 'kurtis', description: 'Chanderi, Mulmul, and embroidered everyday silhouettes', imageUrl: IMG.kurti, displayOrder: 2 },
      { name: 'Kurtas and Sets', slug: 'kurtas-and-sets', description: 'Coordinated festive kurta sets with hand-finished dupattas', imageUrl: IMG.kurti, displayOrder: 3 },
      { name: 'Dresses', slug: 'dresses', description: 'Fluid silk-linen midi dresses for resort and daywear', imageUrl: IMG.dress, displayOrder: 4 },
      { name: 'Lehengas', slug: 'lehengas', description: 'Bridal and celebratory zardozi couture ensembles', imageUrl: IMG.lehenga, displayOrder: 5 },
      { name: 'Blouses', slug: 'blouses', description: 'Sculpted raw silk blouses with antique zari craft', imageUrl: IMG.blouse, displayOrder: 6 },
      { name: 'Western Wear', slug: 'western-wear', description: 'Tailored contemporary silhouettes in natural weaves', imageUrl: IMG.dress, displayOrder: 7 },
      { name: 'Accessories', slug: 'accessories', description: 'Kundan jewellery, pearl potlis, and heirloom wraps', imageUrl: IMG.blouse, displayOrder: 8 },
    ])
    .returning();

  const catBySlug = Object.fromEntries(catRows.map((c) => [c.slug, c.id]));

  // 5. Products + Variants
  const productSeeds = [
    {
      name: 'Kashi Ivory Banarasi Katan Saree',
      slug: 'kashi-ivory-banarasi-katan-saree',
      description: 'Handwoven in Varanasi over 140 hours by master karigars, this pure Katan silk saree features antique champagne gold zari floral jaal motifs and a heirloom pallu. Includes an unstitched pure silk blouse piece.',
      categoryId: catBySlug['sarees'],
      collectionName: 'Heirloom Loom',
      sku: 'ZI-SR-101',
      barcode: '8901234001011',
      hsnCode: '5007',
      fabric: 'Pure Katan Mulberry Silk',
      careInstructions: 'Dry clean only. Store wrapped in unbleached muslin cloth.',
      price: '18500.00',
      discountPrice: '16900.00',
      costPrice: '9800.00',
      taxRateId: gst5.id,
      imageUrl: IMG.saree,
      galleryUrls: [IMG.saree, IMG.hero, IMG.blouse],
      isFeatured: true,
      isNewArrival: true,
      isBestSeller: true,
      variants: [
        { size: 'Free Size', color: 'Ivory Gold', colorHex: '#E9DFC9', sku: 'ZI-SR-101-FS-IVG', barcode: '8901234101012', stock: 9 },
        { size: 'Free Size', color: 'Champagne Blush', colorHex: '#DFC5B4', sku: 'ZI-SR-101-FS-CHB', barcode: '8901234101029', stock: 5 },
      ],
    },
    {
      name: 'Gulab Rose Chanderi Gota Kurti',
      slug: 'gulab-rose-chanderi-gota-kurti',
      description: 'Airy rose-pink Chanderi silk-cotton straight kurti finished with delicate silver-gold gota patti neckline embroidery, hand-covered potli buttons, and breathable cotton mulmul lining.',
      categoryId: catBySlug['kurtis'],
      collectionName: 'Morning Atelier',
      sku: 'ZI-KU-201',
      barcode: '8901234002018',
      hsnCode: '6204',
      fabric: 'Chanderi Silk Cotton',
      careInstructions: 'Gentle dry clean recommended.',
      price: '3850.00',
      discountPrice: '3450.00',
      costPrice: '1750.00',
      taxRateId: gst12.id,
      imageUrl: IMG.kurti,
      galleryUrls: [IMG.kurti, IMG.dress],
      isFeatured: true,
      isNewArrival: true,
      isBestSeller: true,
      variants: [
        { size: 'S', color: 'Dusty Rose', colorHex: '#D19393', sku: 'ZI-KU-201-S-DRS', barcode: '8901234201019', stock: 5 },
        { size: 'M', color: 'Dusty Rose', colorHex: '#D19393', sku: 'ZI-KU-201-M-DRS', barcode: '8901234201026', stock: 10 },
        { size: 'L', color: 'Dusty Rose', colorHex: '#D19393', sku: 'ZI-KU-201-L-DRS', barcode: '8901234201033', stock: 8 },
        { size: 'S', color: 'Ivory', colorHex: '#F3EFE6', sku: 'ZI-KU-201-S-IVR', barcode: '8901234201040', stock: 2 },
        { size: 'M', color: 'Ivory', colorHex: '#F3EFE6', sku: 'ZI-KU-201-M-IVR', barcode: '8901234201057', stock: 6 },
        { size: 'L', color: 'Ivory', colorHex: '#F3EFE6', sku: 'ZI-KU-201-L-IVR', barcode: '8901234201064', stock: 3 },
      ],
    },
    {
      name: 'Noor Champagne Bridal Lehenga',
      slug: 'noor-champagne-bridal-lehenga',
      description: 'A luminous champagne-blush couture lehenga exquisitely hand-embroidered with antique dabka, zari, and tonal sequins. Paired with a sweetheart-neck blouse and scalloped sheer organza dupatta.',
      categoryId: catBySlug['lehengas'],
      collectionName: 'Royal Bridal Edit',
      sku: 'ZI-LH-301',
      barcode: '8901234003015',
      hsnCode: '6204',
      fabric: 'Raw Silk & Pure Organza',
      careInstructions: 'Specialist couture dry clean only.',
      price: '48500.00',
      discountPrice: null,
      costPrice: '26500.00',
      taxRateId: gst12.id,
      imageUrl: IMG.lehenga,
      galleryUrls: [IMG.lehenga, IMG.hero],
      isFeatured: true,
      isNewArrival: false,
      isBestSeller: true,
      variants: [
        { size: 'S', color: 'Champagne Blush', colorHex: '#D8BCA4', sku: 'ZI-LH-301-S-CHB', barcode: '8901234301016', stock: 2 },
        { size: 'M', color: 'Champagne Blush', colorHex: '#D8BCA4', sku: 'ZI-LH-301-M-CHB', barcode: '8901234301023', stock: 3 },
        { size: 'L', color: 'Champagne Blush', colorHex: '#D8BCA4', sku: 'ZI-LH-301-L-CHB', barcode: '8901234301030', stock: 2 },
      ],
    },
    {
      name: 'Aurelia Ivory Pleated Midi Dress',
      slug: 'aurelia-ivory-pleated-midi-dress',
      description: 'Minimalist architectural tailoring meets breathable Indian silk-linen. Featuring a sculpted bodice, freshwater pearl front buttons, and fluid knife-pleated midi skirt suited for gallery evenings and travel.',
      categoryId: catBySlug['dresses'],
      collectionName: 'Quiet Resort',
      sku: 'ZI-DR-401',
      barcode: '8901234004012',
      hsnCode: '6204',
      fabric: 'Pure Silk Linen Blend',
      careInstructions: 'Dry clean or cold gentle hand wash.',
      price: '6900.00',
      discountPrice: '6200.00',
      costPrice: '3100.00',
      taxRateId: gst12.id,
      imageUrl: IMG.dress,
      galleryUrls: [IMG.dress, IMG.hero],
      isFeatured: true,
      isNewArrival: true,
      isBestSeller: false,
      variants: [
        { size: 'XS', color: 'Warm Ivory', colorHex: '#EFEBE2', sku: 'ZI-DR-401-XS-WIV', barcode: '8901234401013', stock: 4 },
        { size: 'S', color: 'Warm Ivory', colorHex: '#EFEBE2', sku: 'ZI-DR-401-S-WIV', barcode: '8901234401020', stock: 7 },
        { size: 'M', color: 'Warm Ivory', colorHex: '#EFEBE2', sku: 'ZI-DR-401-M-WIV', barcode: '8901234401037', stock: 9 },
        { size: 'L', color: 'Warm Ivory', colorHex: '#EFEBE2', sku: 'ZI-DR-401-L-WIV', barcode: '8901234401044', stock: 4 },
      ],
    },
    {
      name: 'Raat Obsidian Zardozi Blouse',
      slug: 'raat-obsidian-zardozi-blouse',
      description: 'Deep obsidian black raw silk blouse richly embroidered along the sweetheart neckline and elbow sleeves with antique gold zardozi vine work. Padded and fully lined for effortless saree pairing.',
      categoryId: catBySlug['blouses'],
      collectionName: 'Evening Couture',
      sku: 'ZI-BL-501',
      barcode: '8901234005019',
      hsnCode: '6206',
      fabric: 'Mulberry Raw Silk',
      careInstructions: 'Dry clean only. Steam from reverse.',
      price: '5400.00',
      discountPrice: '4950.00',
      costPrice: '2350.00',
      taxRateId: gst12.id,
      imageUrl: IMG.blouse,
      galleryUrls: [IMG.blouse, IMG.saree],
      isFeatured: true,
      isNewArrival: true,
      isBestSeller: true,
      variants: [
        { size: '32', color: 'Obsidian Black', colorHex: '#1F1E1C', sku: 'ZI-BL-501-32-OBS', barcode: '8901234501010', stock: 4 },
        { size: '34', color: 'Obsidian Black', colorHex: '#1F1E1C', sku: 'ZI-BL-501-34-OBS', barcode: '8901234501027', stock: 8 },
        { size: '36', color: 'Obsidian Black', colorHex: '#1F1E1C', sku: 'ZI-BL-501-36-OBS', barcode: '8901234501034', stock: 6 },
        { size: '38', color: 'Obsidian Black', colorHex: '#1F1E1C', sku: 'ZI-BL-501-38-OBS', barcode: '8901234501041', stock: 2 },
      ],
    },
    {
      name: 'Zara Pearl Potli & Kundan Set',
      slug: 'zara-pearl-potli-kundan-set',
      description: 'Curated gifting duo featuring an ivory raw-silk hand-embroidered drawstring potli finished with beaded tassels and a pair of antique gold-plated kundan drop chandbalis.',
      categoryId: catBySlug['accessories'],
      collectionName: 'Evening Couture',
      sku: 'ZI-AC-601',
      barcode: '8901234006016',
      hsnCode: '4202',
      fabric: 'Raw Silk, Glass Kundan & Brass',
      careInstructions: 'Keep away from perfume and moisture.',
      price: '4200.00',
      discountPrice: '3750.00',
      costPrice: '1650.00',
      taxRateId: gst18.id,
      imageUrl: IMG.blouse,
      galleryUrls: [IMG.blouse, IMG.lehenga],
      isFeatured: true,
      isNewArrival: false,
      isBestSeller: true,
      variants: [
        { size: 'One Size', color: 'Ivory & Antique Gold', colorHex: '#D9C5A0', sku: 'ZI-AC-601-OS-IAG', barcode: '8901234601017', stock: 14 },
        { size: 'One Size', color: 'Blush Rose', colorHex: '#CFA3A0', sku: 'ZI-AC-601-OS-BLR', barcode: '8901234601024', stock: 1 },
      ],
    },
    {
      name: 'Meera Festive Chanderi Kurta Set',
      slug: 'meera-festive-chanderi-kurta-set',
      description: 'Three-piece celebratory ensemble comprising a hand-embroidered Chanderi kurta, tailored tapered silk trousers, and a sheer zari-edged organza dupatta.',
      categoryId: catBySlug['kurtas-and-sets'],
      collectionName: 'Festive Edit',
      sku: 'ZI-KS-701',
      barcode: '8901234007013',
      hsnCode: '6204',
      fabric: 'Chanderi Silk & Organza',
      careInstructions: 'Dry clean only.',
      price: '8900.00',
      discountPrice: '7950.00',
      costPrice: '4100.00',
      taxRateId: gst12.id,
      imageUrl: IMG.kurti,
      galleryUrls: [IMG.kurti, IMG.saree],
      isFeatured: false,
      isNewArrival: true,
      isBestSeller: false,
      variants: [
        { size: 'S', color: 'Rose Pink', colorHex: '#C98A8B', sku: 'ZI-KS-701-S-RPK', barcode: '8901234701014', stock: 5 },
        { size: 'M', color: 'Rose Pink', colorHex: '#C98A8B', sku: 'ZI-KS-701-M-RPK', barcode: '8901234701021', stock: 6 },
        { size: 'L', color: 'Rose Pink', colorHex: '#C98A8B', sku: 'ZI-KS-701-L-RPK', barcode: '8901234701038', stock: 4 },
      ],
    },
    {
      name: 'Sora Linen-Silk Column Tunic',
      slug: 'sora-linen-silk-column-tunic',
      description: 'Architectural modern western silhouette crafted from hand-loomed natural linen-silk. Clean Mandarin collar, French seams, and concealed mother-of-pearl placket.',
      categoryId: catBySlug['western-wear'],
      collectionName: 'Quiet Resort',
      sku: 'ZI-WW-801',
      barcode: '8901234008010',
      hsnCode: '6206',
      fabric: 'Handloom Linen Silk',
      careInstructions: 'Dry clean or delicate cold wash.',
      price: '5200.00',
      discountPrice: null,
      costPrice: '2200.00',
      taxRateId: gst12.id,
      imageUrl: IMG.dress,
      galleryUrls: [IMG.dress],
      isFeatured: false,
      isNewArrival: true,
      isBestSeller: false,
      variants: [
        { size: 'S', color: 'Sand Beige', colorHex: '#D8CCBA', sku: 'ZI-WW-801-S-SND', barcode: '8901234801011', stock: 7 },
        { size: 'M', color: 'Sand Beige', colorHex: '#D8CCBA', sku: 'ZI-WW-801-M-SND', barcode: '8901234801028', stock: 9 },
        { size: 'L', color: 'Sand Beige', colorHex: '#D8CCBA', sku: 'ZI-WW-801-L-SND', barcode: '8901234801035', stock: 2 },
      ],
    },
  ];

  const createdVariants: Array<{
    id: number;
    productId: number;
    productName: string;
    sku: string;
    hsnCode: string;
    size: string;
    color: string;
    price: number;
    costPrice: number;
    taxRate: number;
    stock: number;
  }> = [];

  for (const p of productSeeds) {
    const [prod] = await db
      .insert(products)
      .values({
        name: p.name,
        slug: p.slug,
        description: p.description,
        categoryId: p.categoryId,
        collectionName: p.collectionName,
        sku: p.sku,
        barcode: p.barcode,
        hsnCode: p.hsnCode,
        fabric: p.fabric,
        careInstructions: p.careInstructions,
        price: p.price,
        discountPrice: p.discountPrice,
        costPrice: p.costPrice,
        taxRateId: p.taxRateId,
        imageUrl: p.imageUrl,
        galleryUrls: p.galleryUrls,
        isFeatured: p.isFeatured,
        isNewArrival: p.isNewArrival,
        isBestSeller: p.isBestSeller,
      })
      .returning();

    const taxRateNum =
      p.taxRateId === gst5.id ? 5 : p.taxRateId === gst18.id ? 18 : p.taxRateId === gst0.id ? 0 : 12;

    for (const v of p.variants) {
      const [varRow] = await db
        .insert(productVariants)
        .values({
          productId: prod.id,
          size: v.size,
          color: v.color,
          colorHex: v.colorHex,
          sku: v.sku,
          barcode: v.barcode,
          stockQty: v.stock,
          minStockLevel: 3,
        })
        .returning();

      const primaryQty = Math.ceil(v.stock * 0.65);
      const secondQty = Math.max(0, v.stock - primaryQty);
      await db.insert(branchStock).values([
        { branchId: b1.id, variantId: varRow.id, stockQty: primaryQty, minStockLevel: 2 },
        { branchId: b2.id, variantId: varRow.id, stockQty: secondQty, minStockLevel: 1 },
      ]);
      await db.insert(stockMovements).values({
        variantId: varRow.id,
        branchId: b1.id,
        movementType: 'OPENING',
        qtyDelta: v.stock,
        balanceAfter: v.stock,
        referenceType: 'SEED',
        referenceId: prod.sku,
        notes: 'Initial atelier opening stock',
      });

      createdVariants.push({
        id: varRow.id,
        productId: prod.id,
        productName: prod.name,
        sku: v.sku,
        hsnCode: p.hsnCode,
        size: v.size,
        color: v.color,
        price: Number(p.discountPrice ?? p.price),
        costPrice: Number(p.costPrice),
        taxRate: taxRateNum,
        stock: v.stock,
      });
    }

    // Seed verified reviews for featured products
    if (p.isFeatured) {
      await db.insert(reviews).values([
        {
          productId: prod.id,
          customerName: 'Ananya Deshmukh',
          rating: 5,
          title: 'Exquisite drape & craftsmanship',
          comment: 'The zari detailing catches the light beautifully without feeling heavy. Arrived neatly boxed in unbleached muslin.',
          isVerified: true,
        },
        {
          productId: prod.id,
          customerName: 'Meera Nair',
          rating: 5,
          title: 'True boutique quality',
          comment: 'Finishing and stitching exceeded expectations. Will certainly visit the Indiranagar salon again for festive shopping.',
          isVerified: true,
        },
      ]);
    }
  }

  // 6. Suppliers
  const [sup1, sup2] = await db
    .insert(suppliers)
    .values([
      {
        name: 'Varanasi Loom Collective',
        contactPerson: 'Rajesh Maurya',
        phone: '+91 98390 11220',
        email: 'orders@varanasilooms.in',
        gstin: '09AABCV4567D1Z2',
        address: 'Chowk Weaver Lane, Varanasi, UP',
        stateCode: '09',
        openingBalance: '0.00',
        currentBalance: '42000.00',
      },
      {
        name: 'Chanderi Heritage Guild',
        contactPerson: 'Farhan Ansari',
        phone: '+91 94251 88901',
        email: 'guild@chanderihandloom.in',
        gstin: '23AAACC9981E1Z7',
        address: 'Sadar Bazar, Chanderi, MP',
        stateCode: '23',
        openingBalance: '0.00',
        currentBalance: '18500.00',
      },
    ])
    .returning();

  // 7. Purchases
  const [po1] = await db
    .insert(purchases)
    .values({
      purchaseNumber: 'PO-2001',
      supplierId: sup1.id,
      branchId: b1.id,
      supplierInvoiceNo: 'VLC/26-27/188',
      invoiceDate: daysAgo(12),
      status: 'RECEIVED',
      subtotal: '98000.00',
      taxAmount: '4900.00',
      totalAmount: '102900.00',
      paidAmount: '60900.00',
      balanceDue: '42000.00',
      notes: 'Festive Katan silk batch',
    })
    .returning();

  await db.insert(purchaseItems).values({
    purchaseId: po1.id,
    productId: createdVariants[0].productId,
    variantId: createdVariants[0].id,
    quantity: 10,
    unitCost: '9800.00',
    taxRate: '5.00',
    taxAmount: '4900.00',
    lineTotal: '102900.00',
  });

  // 8. Customers (CRM)
  const [c1, c2, c3, c4, c5] = await db
    .insert(customers)
    .values([
      {
        name: 'Kavya Subramanian',
        phone: '+91 98450 22190',
        email: 'kavya.s@example.in',
        city: 'Bengaluru',
        state: 'Karnataka',
        stateCode: '29',
        pincode: '560038',
        segment: 'VIP',
        birthday: '1991-04-18',
        loyaltyPoints: 840,
        totalSpent: '65400.00',
        totalOrders: 3,
        lastPurchaseAt: new Date(Date.now() - 2 * 86400000),
        notes: 'Prefers handwoven ivory and antique gold palettes.',
      },
      {
        name: 'Priya Menon',
        phone: '+91 98801 55412',
        email: 'priya.menon@example.in',
        city: 'Bengaluru',
        state: 'Karnataka',
        stateCode: '29',
        pincode: '560071',
        segment: 'RETURNING',
        birthday: '1988-12-24',
        loyaltyPoints: 320,
        totalSpent: '24850.00',
        totalOrders: 2,
        lastPurchaseAt: new Date(Date.now() - 4 * 86400000),
      },
      {
        name: 'Rhea Reddy',
        phone: '+91 97011 88300',
        email: 'rhea.reddy@example.in',
        city: 'Hyderabad',
        state: 'Telangana',
        stateCode: '36',
        pincode: '500033',
        segment: 'VIP',
        anniversary: '2020-02-14',
        loyaltyPoints: 960,
        totalSpent: '72100.00',
        totalOrders: 2,
        lastPurchaseAt: new Date(Date.now() - 1 * 86400000),
      },
      {
        name: 'Nandini Kulkarni',
        phone: '+91 99002 44110',
        email: 'nandini.k@example.in',
        city: 'Mumbai',
        state: 'Maharashtra',
        stateCode: '27',
        pincode: '400050',
        segment: 'NEW',
        loyaltyPoints: 140,
        totalSpent: '11200.00',
        totalOrders: 1,
        lastPurchaseAt: new Date(Date.now() - 6 * 86400000),
      },
      {
        name: 'Deepika Sharma',
        phone: '+91 98111 77621',
        email: 'deepika.sharma@example.in',
        city: 'Bengaluru',
        state: 'Karnataka',
        stateCode: '29',
        pincode: '560001',
        segment: 'RETURNING',
        loyaltyPoints: 210,
        totalSpent: '14950.00',
        totalOrders: 1,
        lastPurchaseAt: new Date(),
      },
    ])
    .returning();

  // 9. Historical Orders & Invoices (Real DB records for analytics, POS & order screens)
  const orderSeeds = [
    { num: '5001', inv: 'ZI-1001', src: 'POS', branch: b1.id, cust: c1, days: 18, method: 'CREDIT_CARD', status: 'DELIVERED', payStatus: 'PAID', vIdx: 0, qty: 1, interstate: false },
    { num: '5002', inv: 'ZI-1002', src: 'ONLINE', branch: b1.id, cust: c2, days: 14, method: 'UPI', status: 'DELIVERED', payStatus: 'PAID', vIdx: 2, qty: 2, interstate: false },
    { num: '5003', inv: 'ZI-1003', src: 'POS', branch: b2.id, cust: c3, days: 10, method: 'BANK_TRANSFER', status: 'DELIVERED', payStatus: 'PAID', vIdx: 8, qty: 1, interstate: false },
    { num: '5004', inv: 'ZI-1004', src: 'ONLINE', branch: b1.id, cust: c4, days: 6, method: 'GATEWAY', status: 'SHIPPED', payStatus: 'PAID', vIdx: 11, qty: 1, interstate: true },
    { num: '5005', inv: 'ZI-1005', src: 'POS', branch: b1.id, cust: c1, days: 4, method: 'UPI', status: 'DELIVERED', payStatus: 'PAID', vIdx: 15, qty: 2, interstate: false },
    { num: '5006', inv: 'ZI-1006', src: 'POS', branch: b1.id, cust: c2, days: 2, method: 'CASH', status: 'CONFIRMED', payStatus: 'PARTIAL', vIdx: 0, qty: 1, interstate: false },
    { num: '5007', inv: 'ZI-1007', src: 'ONLINE', branch: b2.id, cust: c3, days: 1, method: 'UPI', status: 'PACKED', payStatus: 'PAID', vIdx: 19, qty: 1, interstate: false },
    { num: '5008', inv: 'ZI-1008', src: 'POS', branch: b1.id, cust: c5, days: 0, method: 'CREDIT_CARD', status: 'DELIVERED', payStatus: 'PAID', vIdx: 12, qty: 1, interstate: false },
  ];

  for (const s of orderSeeds) {
    const v = createdVariants[Math.min(s.vIdx, createdVariants.length - 1)];
    const subtotal = v.price * s.qty;
    const taxRate = v.taxRate;
    const taxTotal = Math.round(subtotal * (taxRate / 100) * 100) / 100;
    const cgst = s.interstate ? 0 : Math.round((taxTotal / 2) * 100) / 100;
    const sgst = s.interstate ? 0 : Math.round((taxTotal - cgst) * 100) / 100;
    const igst = s.interstate ? taxTotal : 0;
    const rawTotal = subtotal + taxTotal;
    const grandTotal = Math.round(rawTotal);
    const roundOff = Math.round((grandTotal - rawTotal) * 100) / 100;
    const amountPaid = s.payStatus === 'PARTIAL' ? Math.round(grandTotal * 0.6) : grandTotal;
    const balanceDue = grandTotal - amountPaid;
    const createdAt = new Date(Date.now() - s.days * 86400000);

    const [ord] = await db
      .insert(orders)
      .values({
        orderNumber: `ORD-${s.num}`,
        invoiceNumber: s.inv,
        source: s.src,
        branchId: s.branch,
        customerId: s.cust.id,
        status: s.status,
        paymentStatus: s.payStatus,
        paymentMethod: s.method,
        isGstInvoice: true,
        isInterstate: s.interstate,
        placeOfSupply: `${s.cust.state ?? 'Karnataka'} (${s.cust.stateCode ?? '29'})`,
        subtotal: subtotal.toFixed(2),
        itemDiscountTotal: '0.00',
        billDiscountAmount: '0.00',
        taxableAmount: subtotal.toFixed(2),
        cgstAmount: cgst.toFixed(2),
        sgstAmount: sgst.toFixed(2),
        igstAmount: igst.toFixed(2),
        taxTotal: taxTotal.toFixed(2),
        shippingCharge: '0.00',
        roundOff: roundOff.toFixed(2),
        grandTotal: grandTotal.toFixed(2),
        amountPaid: amountPaid.toFixed(2),
        balanceDue: balanceDue.toFixed(2),
        customerNameSnapshot: s.cust.name,
        customerPhoneSnapshot: s.cust.phone,
        customerEmailSnapshot: s.cust.email,
        createdAt,
        updatedAt: createdAt,
      })
      .returning();

    await db.insert(orderItems).values({
      orderId: ord.id,
      productId: v.productId,
      variantId: v.id,
      productName: v.productName,
      sku: v.sku,
      hsnCode: v.hsnCode,
      size: v.size,
      color: v.color,
      quantity: s.qty,
      unitPrice: v.price.toFixed(2),
      costPrice: v.costPrice.toFixed(2),
      discountAmount: '0.00',
      taxRate: taxRate.toFixed(2),
      taxableValue: subtotal.toFixed(2),
      cgstAmount: cgst.toFixed(2),
      sgstAmount: sgst.toFixed(2),
      igstAmount: igst.toFixed(2),
      lineTotal: rawTotal.toFixed(2),
    });

    await db.insert(payments).values({
      orderId: ord.id,
      customerId: s.cust.id,
      method: s.method,
      amount: amountPaid.toFixed(2),
      referenceNo: `${s.method}-${s.num}`,
      status: 'COMPLETED',
      notes: s.payStatus === 'PARTIAL' ? 'Booking advance payment' : 'Full invoice settlement',
      paidAt: createdAt,
    });
  }

  // 10. Expenses
  await db.insert(expenses).values([
    { branchId: b1.id, category: 'RENT', title: 'Indiranagar Atelier Monthly Lease', amount: '95000.00', expenseDate: daysAgo(15), paymentMethod: 'BANK_TRANSFER', vendorName: 'Prestige Spaces', isRecurring: true },
    { branchId: b1.id, category: 'ELECTRICITY', title: 'Showroom Power & Lighting Bill', amount: '12450.00', expenseDate: daysAgo(8), paymentMethod: 'UPI', vendorName: 'BESCOM', isRecurring: true },
    { branchId: b1.id, category: 'PACKAGING', title: 'Unbleached Muslin Bags & Rigid Boxes', amount: '8600.00', expenseDate: daysAgo(5), paymentMethod: 'UPI', vendorName: 'CraftPack Studio', isRecurring: false },
    { branchId: b2.id, category: 'MARKETING', title: 'Festive Lookbook Shoot & Print', amount: '14500.00', expenseDate: daysAgo(3), paymentMethod: 'CREDIT_CARD', vendorName: 'Frame & Thread', isRecurring: false },
    { branchId: b1.id, category: 'INTERNET', title: 'Fiber Broadband & POS Connectivity', amount: '2400.00', expenseDate: daysAgo(1), paymentMethod: 'UPI', vendorName: 'ACT Fibernet', isRecurring: true },
  ]);

  // 11. Coupons
  await db.insert(coupons).values([
    {
      code: 'WELCOME10',
      description: '10% off your first boutique order above ₹3,000',
      discountType: 'PERCENT',
      discountValue: '10.00',
      minOrderAmount: '3000.00',
      maxDiscount: '2500.00',
      usageLimit: 500,
      usedCount: 14,
      validFrom: '2026-01-01',
      validUntil: '2027-12-31',
      isActive: true,
    },
    {
      code: 'ATELIER1500',
      description: 'Flat ₹1,500 off heirloom sarees & lehengas above ₹12,000',
      discountType: 'FLAT',
      discountValue: '1500.00',
      minOrderAmount: '12000.00',
      maxDiscount: '1500.00',
      usageLimit: 200,
      usedCount: 6,
      validFrom: '2026-01-01',
      validUntil: '2027-12-31',
      isActive: true,
    },
  ]);

  // 12. Employees
  await db.insert(employees).values([
    {
      branchId: b1.id,
      employeeCode: 'EMP-001',
      fullName: 'Shruti Rao',
      phone: '+91 98455 11002',
      email: 'shruti@zariandivory.in',
      roleTitle: 'Store Manager',
      salaryMonthly: '48000.00',
      shiftStart: '10:00',
      shiftEnd: '19:30',
      joiningDate: '2024-03-10',
      attendanceStatus: 'PRESENT',
    },
    {
      branchId: b1.id,
      employeeCode: 'EMP-002',
      fullName: 'Divya Krishnan',
      phone: '+91 98455 11008',
      email: 'divya@zariandivory.in',
      roleTitle: 'Senior Cashier & Stylist',
      salaryMonthly: '32000.00',
      shiftStart: '11:00',
      shiftEnd: '20:30',
      joiningDate: '2024-08-01',
      attendanceStatus: 'PRESENT',
    },
    {
      branchId: b2.id,
      employeeCode: 'EMP-003',
      fullName: 'Aarav Verma',
      phone: '+91 97012 44019',
      email: 'aarav@zariandivory.in',
      roleTitle: 'Inventory Specialist',
      salaryMonthly: '28000.00',
      shiftStart: '10:30',
      shiftEnd: '20:00',
      joiningDate: '2025-01-15',
      attendanceStatus: 'ON_LEAVE',
    },
  ]);

  // 13. Initial Audit Log
  await db.insert(auditLogs).values({
    actorEmail: 'system@zariandivory.in',
    action: 'DATABASE_INITIALIZED',
    entityType: 'SYSTEM',
    entityId: '1',
    detailsJson: { note: 'Seeded initial branches, tax slabs, products, variants, suppliers, customers, and sample sales.' },
  });

  // Update supplier ref silence
  void sup2;
  console.log('Database seeding completed.');
}

function daysAgo(n: number): string {
  const d = new Date(Date.now() - n * 86400000);
  return d.toISOString().slice(0, 10);
}
