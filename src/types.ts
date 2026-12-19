export type AppRole =
  | 'SUPER_ADMIN'
  | 'STORE_ADMIN'
  | 'MANAGER'
  | 'CASHIER'
  | 'INVENTORY_STAFF'
  | 'ACCOUNTANT'
  | 'CUSTOMER';

export interface UserProfile {
  id: number;
  uid: string;
  email: string;
  fullName: string;
  phone: string | null;
  role: AppRole;
  branchId: number | null;
  loyaltyPoints: number;
  birthday: string | null;
  anniversary: string | null;
  isActive: boolean;
}

export interface Branch {
  id: number;
  code: string;
  name: string;
  address: string;
  city: string;
  state: string;
  stateCode: string;
  pincode: string;
  phone: string;
  email: string | null;
  gstin: string | null;
  isPrimary: boolean;
  isActive: boolean;
}

export interface TaxRate {
  id: number;
  name: string;
  rate: string;
  hsnCode: string;
  description: string | null;
  isDefault: boolean;
  isActive: boolean;
}

export interface StoreSettings {
  id: number;
  boutiqueName: string;
  tagline: string;
  address: string;
  city: string;
  state: string;
  stateCode: string;
  pincode: string;
  phone: string;
  email: string;
  website: string;
  gstin: string;
  panNumber: string;
  invoicePrefix: string;
  nextInvoiceSeq: number;
  currency: string;
  enableGstBilling: boolean;
  defaultTaxRate: string;
  shippingCharge: string;
  freeShippingAbove: string;
  returnWindowDays: number;
  storeTimings: string;
  termsText: string;
}

export interface Category {
  id: number;
  name: string;
  slug: string;
  description: string | null;
  imageUrl: string | null;
  displayOrder: number;
  isActive: boolean;
  productCount?: number;
}

export interface ProductVariant {
  id: number;
  productId: number;
  size: string;
  color: string;
  colorHex: string;
  sku: string;
  barcode: string;
  priceOverride: string | null;
  costPriceOverride: string | null;
  stockQty: number;
  reservedQty: number;
  minStockLevel: number;
  isActive: boolean;
}

export interface ProductReview {
  id: number;
  productId: number;
  customerName: string;
  rating: number;
  title: string | null;
  comment: string;
  isVerified: boolean;
  createdAt: string;
}

export interface Product {
  id: number;
  name: string;
  slug: string;
  description: string;
  categoryId: number;
  categoryName?: string;
  categorySlug?: string;
  brand: string;
  collectionName: string;
  sku: string;
  barcode: string;
  hsnCode: string;
  fabric: string;
  careInstructions: string;
  price: string;
  discountPrice: string | null;
  costPrice: string;
  taxRateId: number | null;
  taxRate?: string;
  imageUrl: string | null;
  galleryUrls: string[];
  isFeatured: boolean;
  isNewArrival: boolean;
  isBestSeller: boolean;
  isActive: boolean;
  returnEligible: boolean;
  deliveryEstimate: string;
  variants: ProductVariant[];
  reviews?: ProductReview[];
  totalStock?: number;
}

export interface CartItem {
  productId: number;
  variantId: number;
  productName: string;
  imageUrl: string | null;
  sku: string;
  hsnCode: string;
  size: string;
  color: string;
  unitPrice: number;
  taxRate: number;
  quantity: number;
  maxStock: number;
  itemDiscount?: number;
}

export interface OrderItem {
  id: number;
  orderId: number;
  productId: number;
  variantId: number;
  productName: string;
  sku: string;
  hsnCode: string;
  size: string;
  color: string;
  quantity: number;
  unitPrice: string;
  costPrice: string;
  discountAmount: string;
  taxRate: string;
  taxableValue: string;
  cgstAmount: string;
  sgstAmount: string;
  igstAmount: string;
  lineTotal: string;
}

export interface PaymentRecord {
  id: number;
  orderId: number;
  customerId: number | null;
  method: string;
  amount: string;
  referenceNo: string | null;
  status: string;
  notes: string | null;
  paidAt: string;
}

export interface Order {
  id: number;
  orderNumber: string;
  invoiceNumber: string;
  source: 'ONLINE' | 'POS';
  branchId: number | null;
  customerId: number | null;
  userId: number | null;
  status: string;
  paymentStatus: 'PAID' | 'PARTIAL' | 'UNPAID' | 'REFUNDED';
  paymentMethod: string;
  isGstInvoice: boolean;
  isInterstate: boolean;
  placeOfSupply: string;
  couponCode: string | null;
  subtotal: string;
  itemDiscountTotal: string;
  billDiscountAmount: string;
  taxableAmount: string;
  cgstAmount: string;
  sgstAmount: string;
  igstAmount: string;
  taxTotal: string;
  shippingCharge: string;
  roundOff: string;
  grandTotal: string;
  amountPaid: string;
  balanceDue: string;
  shippingAddressJson: Record<string, string> | null;
  customerNameSnapshot: string;
  customerPhoneSnapshot: string | null;
  customerEmailSnapshot: string | null;
  customerGstinSnapshot: string | null;
  notes: string | null;
  createdAt: string;
  items?: OrderItem[];
  payments?: PaymentRecord[];
}

export interface Customer {
  id: number;
  userId: number | null;
  name: string;
  phone: string;
  email: string | null;
  gstin: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  stateCode: string | null;
  pincode: string | null;
  segment: string;
  birthday: string | null;
  anniversary: string | null;
  loyaltyPoints: number;
  totalSpent: string;
  totalOrders: number;
  lastPurchaseAt: string | null;
  notes: string | null;
  createdAt: string;
}

export interface Supplier {
  id: number;
  name: string;
  contactPerson: string | null;
  phone: string;
  email: string | null;
  gstin: string | null;
  address: string | null;
  stateCode: string | null;
  openingBalance: string;
  currentBalance: string;
  isActive: boolean;
}

export interface Expense {
  id: number;
  branchId: number | null;
  category: string;
  title: string;
  amount: string;
  expenseDate: string;
  paymentMethod: string;
  vendorName: string | null;
  isRecurring: boolean;
  notes: string | null;
  createdAt: string;
}

export interface Coupon {
  id: number;
  code: string;
  description: string;
  discountType: 'PERCENT' | 'FLAT';
  discountValue: string;
  minOrderAmount: string;
  maxDiscount: string | null;
  usageLimit: number;
  usedCount: number;
  validFrom: string;
  validUntil: string;
  isActive: boolean;
}

export interface ReturnRecord {
  id: number;
  returnNumber: string;
  creditNoteNumber: string | null;
  orderId: number;
  orderNumber?: string;
  invoiceNumber?: string;
  customerName?: string;
  orderItemId: number | null;
  type: string;
  reason: string;
  status: string;
  restockAction: string;
  quantity: number;
  refundAmount: string;
  refundMethod: string | null;
  notes: string | null;
  createdAt: string;
}

export interface Employee {
  id: number;
  branchId: number | null;
  employeeCode: string;
  fullName: string;
  phone: string;
  email: string | null;
  roleTitle: string;
  salaryMonthly: string;
  shiftStart: string;
  shiftEnd: string;
  joiningDate: string;
  attendanceStatus: string;
  isActive: boolean;
}
