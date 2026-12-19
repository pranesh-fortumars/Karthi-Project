import {
  boolean,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

// 1. Branches (Multi-branch store management)
export const branches = pgTable('branches', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
  address: text('address').notNull(),
  city: text('city').notNull(),
  state: text('state').notNull(),
  stateCode: text('state_code').notNull().default('29'),
  pincode: text('pincode').notNull().default('560038'),
  phone: text('phone').notNull(),
  email: text('email'),
  gstin: text('gstin'),
  isPrimary: boolean('is_primary').notNull().default(false),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 2. Users (Linked to Firebase Auth UID)
export const users = pgTable(
  'users',
  {
    id: serial('id').primaryKey(),
    uid: text('uid').notNull().unique(),
    email: text('email').notNull(),
    fullName: text('full_name').notNull().default('Guest'),
    phone: text('phone'),
    role: text('role').notNull().default('CUSTOMER'), // SUPER_ADMIN | STORE_ADMIN | MANAGER | CASHIER | INVENTORY_STAFF | ACCOUNTANT | CUSTOMER
    branchId: integer('branch_id').references(() => branches.id),
    loyaltyPoints: integer('loyalty_points').notNull().default(0),
    birthday: text('birthday'),
    anniversary: text('anniversary'),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [index('users_email_idx').on(t.email)]
);

// 3. Store Settings
export const storeSettings = pgTable('store_settings', {
  id: serial('id').primaryKey(),
  boutiqueName: text('boutique_name').notNull().default('Zari & Ivory'),
  tagline: text('tagline').notNull().default('Handwoven Heritage & Modern Couture'),
  address: text('address').notNull().default('42, 100 Feet Road, Indiranagar'),
  city: text('city').notNull().default('Bengaluru'),
  state: text('state').notNull().default('Karnataka'),
  stateCode: text('state_code').notNull().default('29'),
  pincode: text('pincode').notNull().default('560038'),
  phone: text('phone').notNull().default('+91 80 4123 8900'),
  email: text('email').notNull().default('concierge@zariandivory.in'),
  website: text('website').notNull().default('https://zariandivory.in'),
  gstin: text('gstin').notNull().default('29AAACZ1234F1Z5'),
  panNumber: text('pan_number').notNull().default('AAACZ1234F'),
  invoicePrefix: text('invoice_prefix').notNull().default('ZI'),
  nextInvoiceSeq: integer('next_invoice_seq').notNull().default(1001),
  nextOrderSeq: integer('next_order_seq').notNull().default(5001),
  nextPurchaseSeq: integer('next_purchase_seq').notNull().default(2001),
  nextReturnSeq: integer('next_return_seq').notNull().default(3001),
  currency: text('currency').notNull().default('INR'),
  enableGstBilling: boolean('enable_gst_billing').notNull().default(true),
  defaultTaxRate: numeric('default_tax_rate', { precision: 5, scale: 2 }).notNull().default('12.00'),
  shippingCharge: numeric('shipping_charge', { precision: 10, scale: 2 }).notNull().default('150.00'),
  freeShippingAbove: numeric('free_shipping_above', { precision: 10, scale: 2 }).notNull().default('5000.00'),
  returnWindowDays: integer('return_window_days').notNull().default(7),
  storeTimings: text('store_timings').notNull().default('Mon–Sun, 10:30 AM – 8:30 PM'),
  termsText: text('terms_text').notNull().default('Goods once sold can be exchanged within 7 days with original tags and invoice intact. Dry clean only for silk and zari garments.'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 4. Configurable Tax Rates (GST slabs)
export const taxRates = pgTable('tax_rates', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  rate: numeric('rate', { precision: 5, scale: 2 }).notNull(),
  hsnCode: text('hsn_code').notNull().default('6204'),
  description: text('description'),
  isDefault: boolean('is_default').notNull().default(false),
  isActive: boolean('is_active').notNull().default(true),
});

// 5. Categories
export const categories = pgTable('categories', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  description: text('description'),
  imageUrl: text('image_url'),
  displayOrder: integer('display_order').notNull().default(0),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 6. Products
export const products = pgTable(
  'products',
  {
    id: serial('id').primaryKey(),
    name: text('name').notNull(),
    slug: text('slug').notNull().unique(),
    description: text('description').notNull(),
    categoryId: integer('category_id')
      .references(() => categories.id)
      .notNull(),
    brand: text('brand').notNull().default('Zari & Ivory Atelier'),
    collectionName: text('collection_name').notNull().default('Timeless Heritage'),
    sku: text('sku').notNull().unique(),
    barcode: text('barcode').notNull().unique(),
    hsnCode: text('hsn_code').notNull().default('5007'),
    fabric: text('fabric').notNull().default('Pure Silk'),
    careInstructions: text('care_instructions').notNull().default('Dry clean only'),
    price: numeric('price', { precision: 12, scale: 2 }).notNull(),
    discountPrice: numeric('discount_price', { precision: 12, scale: 2 }),
    costPrice: numeric('cost_price', { precision: 12, scale: 2 }).notNull().default('0.00'),
    taxRateId: integer('tax_rate_id').references(() => taxRates.id),
    imageUrl: text('image_url'),
    galleryUrls: jsonb('gallery_urls').$type<string[]>().notNull().default([]),
    isFeatured: boolean('is_featured').notNull().default(false),
    isNewArrival: boolean('is_new_arrival').notNull().default(false),
    isBestSeller: boolean('is_best_seller').notNull().default(false),
    isActive: boolean('is_active').notNull().default(true),
    returnEligible: boolean('return_eligible').notNull().default(true),
    deliveryEstimate: text('delivery_estimate').notNull().default('3–5 business days'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [
    index('products_category_idx').on(t.categoryId),
    index('products_barcode_idx').on(t.barcode),
  ]
);

// 7. Product Variants (Size + Colour combinations)
export const productVariants = pgTable(
  'product_variants',
  {
    id: serial('id').primaryKey(),
    productId: integer('product_id')
      .references(() => products.id, { onDelete: 'cascade' })
      .notNull(),
    size: text('size').notNull(),
    color: text('color').notNull(),
    colorHex: text('color_hex').notNull().default('#D9C5A0'),
    sku: text('sku').notNull().unique(),
    barcode: text('barcode').notNull().unique(),
    priceOverride: numeric('price_override', { precision: 12, scale: 2 }),
    costPriceOverride: numeric('cost_price_override', { precision: 12, scale: 2 }),
    stockQty: integer('stock_qty').notNull().default(0),
    reservedQty: integer('reserved_qty').notNull().default(0),
    minStockLevel: integer('min_stock_level').notNull().default(3),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [
    index('variants_product_idx').on(t.productId),
    uniqueIndex('variants_prod_size_color_uidx').on(t.productId, t.size, t.color),
  ]
);

// 8. Branch Stock (per branch per variant)
export const branchStock = pgTable(
  'branch_stock',
  {
    id: serial('id').primaryKey(),
    branchId: integer('branch_id')
      .references(() => branches.id)
      .notNull(),
    variantId: integer('variant_id')
      .references(() => productVariants.id, { onDelete: 'cascade' })
      .notNull(),
    stockQty: integer('stock_qty').notNull().default(0),
    reservedQty: integer('reserved_qty').notNull().default(0),
    minStockLevel: integer('min_stock_level').notNull().default(2),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [uniqueIndex('branch_stock_branch_variant_uidx').on(t.branchId, t.variantId)]
);

// 9. Stock Movements (Audit Trail for Inventory)
export const stockMovements = pgTable(
  'stock_movements',
  {
    id: serial('id').primaryKey(),
    variantId: integer('variant_id')
      .references(() => productVariants.id)
      .notNull(),
    branchId: integer('branch_id').references(() => branches.id),
    movementType: text('movement_type').notNull(), // OPENING | SALE | ONLINE_ORDER | PURCHASE_IN | RETURN_RESTOCK | DAMAGED | ADJUSTMENT | TRANSFER_OUT | TRANSFER_IN
    qtyDelta: integer('qty_delta').notNull(),
    balanceAfter: integer('balance_after').notNull(),
    referenceType: text('reference_type'),
    referenceId: text('reference_id'),
    notes: text('notes'),
    createdByUserId: integer('created_by_user_id').references(() => users.id),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('stock_movements_variant_idx').on(t.variantId)]
);

// 10. Stock Transfers between branches
export const stockTransfers = pgTable('stock_transfers', {
  id: serial('id').primaryKey(),
  transferNumber: text('transfer_number').notNull().unique(),
  fromBranchId: integer('from_branch_id')
    .references(() => branches.id)
    .notNull(),
  toBranchId: integer('to_branch_id')
    .references(() => branches.id)
    .notNull(),
  variantId: integer('variant_id')
    .references(() => productVariants.id)
    .notNull(),
  quantity: integer('quantity').notNull(),
  status: text('status').notNull().default('COMPLETED'),
  notes: text('notes'),
  createdByUserId: integer('created_by_user_id').references(() => users.id),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 11. Suppliers
export const suppliers = pgTable('suppliers', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  contactPerson: text('contact_person'),
  phone: text('phone').notNull(),
  email: text('email'),
  gstin: text('gstin'),
  address: text('address'),
  stateCode: text('state_code').default('29'),
  openingBalance: numeric('opening_balance', { precision: 12, scale: 2 }).notNull().default('0.00'),
  currentBalance: numeric('current_balance', { precision: 12, scale: 2 }).notNull().default('0.00'),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 12. Purchases
export const purchases = pgTable('purchases', {
  id: serial('id').primaryKey(),
  purchaseNumber: text('purchase_number').notNull().unique(),
  supplierId: integer('supplier_id')
    .references(() => suppliers.id)
    .notNull(),
  branchId: integer('branch_id').references(() => branches.id),
  supplierInvoiceNo: text('supplier_invoice_no'),
  invoiceDate: text('invoice_date').notNull(),
  status: text('status').notNull().default('RECEIVED'), // ORDERED | RECEIVED | RETURNED
  subtotal: numeric('subtotal', { precision: 12, scale: 2 }).notNull(),
  taxAmount: numeric('tax_amount', { precision: 12, scale: 2 }).notNull().default('0.00'),
  totalAmount: numeric('total_amount', { precision: 12, scale: 2 }).notNull(),
  paidAmount: numeric('paid_amount', { precision: 12, scale: 2 }).notNull().default('0.00'),
  balanceDue: numeric('balance_due', { precision: 12, scale: 2 }).notNull().default('0.00'),
  notes: text('notes'),
  createdByUserId: integer('created_by_user_id').references(() => users.id),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 13. Purchase Items
export const purchaseItems = pgTable('purchase_items', {
  id: serial('id').primaryKey(),
  purchaseId: integer('purchase_id')
    .references(() => purchases.id, { onDelete: 'cascade' })
    .notNull(),
  productId: integer('product_id')
    .references(() => products.id)
    .notNull(),
  variantId: integer('variant_id')
    .references(() => productVariants.id)
    .notNull(),
  quantity: integer('quantity').notNull(),
  unitCost: numeric('unit_cost', { precision: 12, scale: 2 }).notNull(),
  taxRate: numeric('tax_rate', { precision: 5, scale: 2 }).notNull().default('5.00'),
  taxAmount: numeric('tax_amount', { precision: 12, scale: 2 }).notNull().default('0.00'),
  lineTotal: numeric('line_total', { precision: 12, scale: 2 }).notNull(),
});

// 14. Customers (CRM)
export const customers = pgTable(
  'customers',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id').references(() => users.id),
    name: text('name').notNull(),
    phone: text('phone').notNull(),
    email: text('email'),
    gstin: text('gstin'),
    address: text('address'),
    city: text('city'),
    state: text('state').default('Karnataka'),
    stateCode: text('state_code').default('29'),
    pincode: text('pincode'),
    segment: text('segment').notNull().default('NEW'), // NEW | RETURNING | VIP | INACTIVE
    birthday: text('birthday'),
    anniversary: text('anniversary'),
    loyaltyPoints: integer('loyalty_points').notNull().default(0),
    totalSpent: numeric('total_spent', { precision: 12, scale: 2 }).notNull().default('0.00'),
    totalOrders: integer('total_orders').notNull().default(0),
    lastPurchaseAt: timestamp('last_purchase_at'),
    notes: text('notes'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('customers_phone_idx').on(t.phone)]
);

// 15. Customer Addresses
export const customerAddresses = pgTable('customer_addresses', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  label: text('label').notNull().default('Home'),
  recipientName: text('recipient_name').notNull(),
  phone: text('phone').notNull(),
  line1: text('line1').notNull(),
  line2: text('line2'),
  city: text('city').notNull(),
  state: text('state').notNull(),
  stateCode: text('state_code').notNull().default('29'),
  pincode: text('pincode').notNull(),
  isDefault: boolean('is_default').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 16. Orders & Invoices (Unified Online + POS Sales Ledger)
export const orders = pgTable(
  'orders',
  {
    id: serial('id').primaryKey(),
    orderNumber: text('order_number').notNull().unique(),
    invoiceNumber: text('invoice_number').notNull().unique(),
    source: text('source').notNull().default('ONLINE'), // ONLINE | POS
    branchId: integer('branch_id').references(() => branches.id),
    customerId: integer('customer_id').references(() => customers.id),
    userId: integer('user_id').references(() => users.id),
    cashierUserId: integer('cashier_user_id').references(() => users.id),
    status: text('status').notNull().default('CONFIRMED'),
    paymentStatus: text('payment_status').notNull().default('PAID'), // PAID | PARTIAL | UNPAID | REFUNDED
    paymentMethod: text('payment_method').notNull().default('UPI'),
    isGstInvoice: boolean('is_gst_invoice').notNull().default(true),
    isInterstate: boolean('is_interstate').notNull().default(false),
    placeOfSupply: text('place_of_supply').notNull().default('Karnataka (29)'),
    couponCode: text('coupon_code'),
    subtotal: numeric('subtotal', { precision: 12, scale: 2 }).notNull(),
    itemDiscountTotal: numeric('item_discount_total', { precision: 12, scale: 2 }).notNull().default('0.00'),
    billDiscountAmount: numeric('bill_discount_amount', { precision: 12, scale: 2 }).notNull().default('0.00'),
    taxableAmount: numeric('taxable_amount', { precision: 12, scale: 2 }).notNull(),
    cgstAmount: numeric('cgst_amount', { precision: 12, scale: 2 }).notNull().default('0.00'),
    sgstAmount: numeric('sgst_amount', { precision: 12, scale: 2 }).notNull().default('0.00'),
    igstAmount: numeric('igst_amount', { precision: 12, scale: 2 }).notNull().default('0.00'),
    taxTotal: numeric('tax_total', { precision: 12, scale: 2 }).notNull().default('0.00'),
    shippingCharge: numeric('shipping_charge', { precision: 12, scale: 2 }).notNull().default('0.00'),
    roundOff: numeric('round_off', { precision: 6, scale: 2 }).notNull().default('0.00'),
    grandTotal: numeric('grand_total', { precision: 12, scale: 2 }).notNull(),
    amountPaid: numeric('amount_paid', { precision: 12, scale: 2 }).notNull().default('0.00'),
    balanceDue: numeric('balance_due', { precision: 12, scale: 2 }).notNull().default('0.00'),
    shippingAddressJson: jsonb('shipping_address_json').$type<Record<string, string>>(),
    customerNameSnapshot: text('customer_name_snapshot').notNull().default('Walk-in Customer'),
    customerPhoneSnapshot: text('customer_phone_snapshot'),
    customerEmailSnapshot: text('customer_email_snapshot'),
    customerGstinSnapshot: text('customer_gstin_snapshot'),
    notes: text('notes'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [
    index('orders_created_idx').on(t.createdAt),
    index('orders_source_idx').on(t.source),
    index('orders_user_idx').on(t.userId),
  ]
);

// 17. Order Items
export const orderItems = pgTable(
  'order_items',
  {
    id: serial('id').primaryKey(),
    orderId: integer('order_id')
      .references(() => orders.id, { onDelete: 'cascade' })
      .notNull(),
    productId: integer('product_id')
      .references(() => products.id)
      .notNull(),
    variantId: integer('variant_id')
      .references(() => productVariants.id)
      .notNull(),
    productName: text('product_name').notNull(),
    sku: text('sku').notNull(),
    hsnCode: text('hsn_code').notNull().default('5007'),
    size: text('size').notNull(),
    color: text('color').notNull(),
    quantity: integer('quantity').notNull(),
    unitPrice: numeric('unit_price', { precision: 12, scale: 2 }).notNull(),
    costPrice: numeric('cost_price', { precision: 12, scale: 2 }).notNull().default('0.00'),
    discountAmount: numeric('discount_amount', { precision: 12, scale: 2 }).notNull().default('0.00'),
    taxRate: numeric('tax_rate', { precision: 5, scale: 2 }).notNull().default('0.00'),
    taxableValue: numeric('taxable_value', { precision: 12, scale: 2 }).notNull(),
    cgstAmount: numeric('cgst_amount', { precision: 12, scale: 2 }).notNull().default('0.00'),
    sgstAmount: numeric('sgst_amount', { precision: 12, scale: 2 }).notNull().default('0.00'),
    igstAmount: numeric('igst_amount', { precision: 12, scale: 2 }).notNull().default('0.00'),
    lineTotal: numeric('line_total', { precision: 12, scale: 2 }).notNull(),
  },
  (t) => [index('order_items_order_idx').on(t.orderId)]
);

// 18. Payments (supports split & partial payments)
export const payments = pgTable('payments', {
  id: serial('id').primaryKey(),
  orderId: integer('order_id')
    .references(() => orders.id, { onDelete: 'cascade' })
    .notNull(),
  customerId: integer('customer_id').references(() => customers.id),
  method: text('method').notNull(), // CASH | UPI | CREDIT_CARD | DEBIT_CARD | BANK_TRANSFER | GATEWAY
  amount: numeric('amount', { precision: 12, scale: 2 }).notNull(),
  referenceNo: text('reference_no'),
  status: text('status').notNull().default('COMPLETED'), // COMPLETED | REFUNDED
  notes: text('notes'),
  receivedByUserId: integer('received_by_user_id').references(() => users.id),
  paidAt: timestamp('paid_at').defaultNow().notNull(),
});

// 19. Returns, Exchanges & Credit Notes
export const returns = pgTable('returns', {
  id: serial('id').primaryKey(),
  returnNumber: text('return_number').notNull().unique(),
  creditNoteNumber: text('credit_note_number'),
  orderId: integer('order_id')
    .references(() => orders.id)
    .notNull(),
  orderItemId: integer('order_item_id').references(() => orderItems.id),
  customerId: integer('customer_id').references(() => customers.id),
  userId: integer('user_id').references(() => users.id),
  type: text('type').notNull().default('RETURN'), // RETURN | EXCHANGE | REFUND
  reason: text('reason').notNull(),
  status: text('status').notNull().default('REQUESTED'), // REQUESTED | APPROVED | REJECTED | COMPLETED
  restockAction: text('restock_action').notNull().default('PENDING'), // PENDING | RESTOCK | DAMAGED
  quantity: integer('quantity').notNull().default(1),
  refundAmount: numeric('refund_amount', { precision: 12, scale: 2 }).notNull().default('0.00'),
  refundMethod: text('refund_method').default('UPI'),
  notes: text('notes'),
  processedByUserId: integer('processed_by_user_id').references(() => users.id),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 20. Expenses
export const expenses = pgTable('expenses', {
  id: serial('id').primaryKey(),
  branchId: integer('branch_id').references(() => branches.id),
  category: text('category').notNull(), // RENT | ELECTRICITY | SALARIES | TRANSPORTATION | PACKAGING | MARKETING | INTERNET | MAINTENANCE | MISCELLANEOUS
  title: text('title').notNull(),
  amount: numeric('amount', { precision: 12, scale: 2 }).notNull(),
  expenseDate: text('expense_date').notNull(), // YYYY-MM-DD
  paymentMethod: text('payment_method').notNull().default('BANK_TRANSFER'),
  vendorName: text('vendor_name'),
  isRecurring: boolean('is_recurring').notNull().default(false),
  notes: text('notes'),
  createdByUserId: integer('created_by_user_id').references(() => users.id),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 21. Coupons & Campaigns
export const coupons = pgTable('coupons', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  description: text('description').notNull(),
  discountType: text('discount_type').notNull().default('PERCENT'), // PERCENT | FLAT
  discountValue: numeric('discount_value', { precision: 10, scale: 2 }).notNull(),
  minOrderAmount: numeric('min_order_amount', { precision: 10, scale: 2 }).notNull().default('0.00'),
  maxDiscount: numeric('max_discount', { precision: 10, scale: 2 }),
  usageLimit: integer('usage_limit').notNull().default(500),
  usedCount: integer('used_count').notNull().default(0),
  validFrom: text('valid_from').notNull(),
  validUntil: text('valid_until').notNull(),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 22. Product Reviews
export const reviews = pgTable('reviews', {
  id: serial('id').primaryKey(),
  productId: integer('product_id')
    .references(() => products.id, { onDelete: 'cascade' })
    .notNull(),
  userId: integer('user_id').references(() => users.id),
  customerName: text('customer_name').notNull(),
  rating: integer('rating').notNull(),
  title: text('title'),
  comment: text('comment').notNull(),
  isVerified: boolean('is_verified').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 23. Wishlist
export const wishlists = pgTable(
  'wishlists',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    productId: integer('product_id')
      .references(() => products.id, { onDelete: 'cascade' })
      .notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [uniqueIndex('wishlist_user_product_uidx').on(t.userId, t.productId)]
);

// 24. Employees
export const employees = pgTable('employees', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').references(() => users.id),
  branchId: integer('branch_id').references(() => branches.id),
  employeeCode: text('employee_code').notNull().unique(),
  fullName: text('full_name').notNull(),
  phone: text('phone').notNull(),
  email: text('email'),
  roleTitle: text('role_title').notNull().default('Sales Associate'),
  salaryMonthly: numeric('salary_monthly', { precision: 12, scale: 2 }).notNull().default('0.00'),
  shiftStart: text('shift_start').notNull().default('10:30'),
  shiftEnd: text('shift_end').notNull().default('20:00'),
  joiningDate: text('joining_date').notNull(),
  attendanceStatus: text('attendance_status').notNull().default('PRESENT'), // PRESENT | ABSENT | ON_LEAVE
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 25. Loyalty Transactions
export const loyaltyTransactions = pgTable('loyalty_transactions', {
  id: serial('id').primaryKey(),
  customerId: integer('customer_id')
    .references(() => customers.id, { onDelete: 'cascade' })
    .notNull(),
  orderId: integer('order_id').references(() => orders.id),
  pointsDelta: integer('points_delta').notNull(),
  reason: text('reason').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 26. Newsletter Subscribers
export const newsletterSubscribers = pgTable('newsletter_subscribers', {
  id: serial('id').primaryKey(),
  email: text('email').notNull().unique(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 27. Notifications
export const notifications = pgTable('notifications', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').references(() => users.id),
  title: text('title').notNull(),
  message: text('message').notNull(),
  type: text('type').notNull().default('INFO'), // ORDER | STOCK | PAYMENT | INFO
  isRead: boolean('is_read').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 28. Audit Logs
export const auditLogs = pgTable(
  'audit_logs',
  {
    id: serial('id').primaryKey(),
    actorUserId: integer('actor_user_id').references(() => users.id),
    actorEmail: text('actor_email'),
    action: text('action').notNull(),
    entityType: text('entity_type').notNull(),
    entityId: text('entity_id'),
    detailsJson: jsonb('details_json').$type<Record<string, unknown>>(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('audit_logs_created_idx').on(t.createdAt)]
);

// 29. Gift Cards
export const giftCards = pgTable('gift_cards', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  initialBalance: numeric('initial_balance', { precision: 12, scale: 2 }).notNull(),
  balance: numeric('balance', { precision: 12, scale: 2 }).notNull(),
  issuedToName: text('issued_to_name'),
  issuedToEmail: text('issued_to_email'),
  expiresOn: text('expires_on'),
  isActive: boolean('is_active').notNull().default(true),
  createdByUserId: integer('created_by_user_id').references(() => users.id),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 30. Supplier Payments
export const supplierPayments = pgTable('supplier_payments', {
  id: serial('id').primaryKey(),
  supplierId: integer('supplier_id')
    .references(() => suppliers.id, { onDelete: 'cascade' })
    .notNull(),
  purchaseId: integer('purchase_id').references(() => purchases.id),
  method: text('method').notNull().default('BANK_TRANSFER'),
  amount: numeric('amount', { precision: 12, scale: 2 }).notNull(),
  referenceNo: text('reference_no'),
  notes: text('notes'),
  paidByUserId: integer('paid_by_user_id').references(() => users.id),
  paidAt: timestamp('paid_at').defaultNow().notNull(),
});

// 31. Customer Support Tickets
export const supportTickets = pgTable('support_tickets', {
  id: serial('id').primaryKey(),
  ticketNumber: text('ticket_number').notNull().unique(),
  userId: integer('user_id').references(() => users.id),
  customerEmail: text('customer_email').notNull(),
  customerName: text('customer_name').notNull(),
  subject: text('subject').notNull(),
  message: text('message').notNull(),
  status: text('status').notNull().default('OPEN'), // OPEN | IN_PROGRESS | RESOLVED
  adminReply: text('admin_reply'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 32. CRM Customer Notes & Communication History
export const customerNotes = pgTable('customer_notes', {
  id: serial('id').primaryKey(),
  customerId: integer('customer_id')
    .references(() => customers.id, { onDelete: 'cascade' })
    .notNull(),
  channel: text('channel').notNull().default('NOTE'), // NOTE | CALL | EMAIL | WHATSAPP | IN_STORE
  note: text('note').notNull(),
  createdByUserId: integer('created_by_user_id').references(() => users.id),
  createdByEmail: text('created_by_email'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 33. Website Management Banners & Hero Copy
export const websiteBanners = pgTable('website_banners', {
  id: serial('id').primaryKey(),
  slot: text('slot').notNull().unique(), // ANNOUNCEMENT | HERO | PROMO
  title: text('title').notNull(),
  subtitle: text('subtitle'),
  ctaLabel: text('cta_label'),
  isActive: boolean('is_active').notNull().default(true),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 34. Abandoned Carts (Re-engagement tracking)
export const abandonedCarts = pgTable('abandoned_carts', {
  id: serial('id').primaryKey(),
  sessionKey: text('session_key').notNull().unique(),
  userId: integer('user_id').references(() => users.id),
  customerEmail: text('customer_email'),
  itemCount: integer('item_count').notNull().default(0),
  cartValue: numeric('cart_value', { precision: 12, scale: 2 }).notNull().default('0.00'),
  itemsJson: jsonb('items_json').$type<Array<{ name: string; qty: number; price: number }>>().default([]),
  recovered: boolean('recovered').notNull().default(false),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

