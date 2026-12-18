import { Router } from 'express';
import { and, asc, desc, eq, ilike, inArray, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.ts';
import {
  branches,
  categories,
  coupons,
  customerAddresses,
  customers,
  giftCards,
  loyaltyTransactions,
  newsletterSubscribers,
  notifications,
  orderItems,
  orders,
  payments,
  products,
  productVariants,
  returns,
  reviews,
  stockMovements,
  taxRates,
  users,
  wishlists,
} from '../db/schema.ts';
import { optionalAuth, requireAuth, type AuthRequest } from '../middleware/auth.ts';
import {
  computeLineTax,
  getSettingsRow,
  handleError,
  logAudit,
  reserveNamedSequence,
  reserveSequences,
  round2,
} from './helpers.ts';

export const commerceRouter = Router();

// Public Storefront Bootstrap (settings, categories, branches, active offers)
commerceRouter.get('/storefront/meta', async (_req, res) => {
  try {
    const [settings, catRows, branchRows, couponRows] = await Promise.all([
      getSettingsRow(),
      db.select().from(categories).where(eq(categories.isActive, true)).orderBy(asc(categories.displayOrder), asc(categories.name)),
      db.select().from(branches).where(eq(branches.isActive, true)).orderBy(desc(branches.isPrimary), asc(branches.id)),
      db.select({
        id: coupons.id,
        code: coupons.code,
        description: coupons.description,
        discountType: coupons.discountType,
        discountValue: coupons.discountValue,
        minOrderAmount: coupons.minOrderAmount,
        maxDiscount: coupons.maxDiscount,
        validUntil: coupons.validUntil,
      }).from(coupons).where(eq(coupons.isActive, true)),
    ]);

    res.json({ settings, categories: catRows, branches: branchRows, coupons: couponRows });
  } catch (err) {
    handleError(res, err, 'Failed to load store information.');
  }
});

// Public Products Catalog with variants & live filters
commerceRouter.get('/products', async (req, res) => {
  try {
    const categorySlug = typeof req.query['category'] === 'string' ? req.query['category'].trim() : '';
    const search = typeof req.query['q'] === 'string' ? req.query['q'].trim() : '';
    const filter = typeof req.query['filter'] === 'string' ? req.query['filter'].trim() : '';
    const sort = typeof req.query['sort'] === 'string' ? req.query['sort'].trim() : 'newest';
    const includeInactive = req.query['includeInactive'] === 'true';

    const catList = await db.select().from(categories);
    const catMap = new Map(catList.map((c) => [c.id, c]));
    const taxList = await db.select().from(taxRates);
    const taxMap = new Map(taxList.map((t) => [t.id, t]));

    const conditions = [];
    if (!includeInactive) {
      conditions.push(eq(products.isActive, true));
    }
    if (categorySlug && categorySlug !== 'all') {
      const matchCat = catList.find((c) => c.slug === categorySlug);
      if (matchCat) {
        conditions.push(eq(products.categoryId, matchCat.id));
      } else {
        res.json({ products: [] });
        return;
      }
    }
    if (filter === 'new') conditions.push(eq(products.isNewArrival, true));
    if (filter === 'best') conditions.push(eq(products.isBestSeller, true));
    if (filter === 'featured') conditions.push(eq(products.isFeatured, true));
    if (search) {
      const pattern = `%${search}%`;
      conditions.push(
        or(
          ilike(products.name, pattern),
          ilike(products.sku, pattern),
          ilike(products.barcode, pattern),
          ilike(products.fabric, pattern),
          ilike(products.collectionName, pattern)
        )
      );
    }

    const orderBy =
      sort === 'price_asc'
        ? asc(products.price)
        : sort === 'price_desc'
          ? desc(products.price)
          : desc(products.createdAt);

    const prodRows = await db
      .select()
      .from(products)
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(orderBy);

    const prodIds = prodRows.map((p) => p.id);
    const variantRows =
      prodIds.length > 0
        ? await db.select().from(productVariants).where(inArray(productVariants.productId, prodIds)).orderBy(asc(productVariants.id))
        : [];

    const variantsByProd = new Map<number, typeof variantRows>();
    for (const v of variantRows) {
      const list = variantsByProd.get(v.productId) ?? [];
      list.push(v);
      variantsByProd.set(v.productId, list);
    }

    const enriched = prodRows.map((p) => {
      const vs = variantsByProd.get(p.id) ?? [];
      const cat = catMap.get(p.categoryId);
      const tax = p.taxRateId ? taxMap.get(p.taxRateId) : undefined;
      return {
        ...p,
        categoryName: cat?.name ?? 'Boutique',
        categorySlug: cat?.slug ?? 'all',
        taxRate: tax?.rate ?? '12.00',
        variants: vs,
        totalStock: vs.reduce((acc, v) => acc + Math.max(0, v.stockQty - v.reservedQty), 0),
      };
    });

    res.json({ products: enriched });
  } catch (err) {
    handleError(res, err, 'Failed to load products.');
  }
});

// Single Product Details (by slug or id) with reviews and variants
commerceRouter.get('/products/:identifier', async (req, res) => {
  try {
    const raw = req.params['identifier'] ?? '';
    const isNum = /^\d+$/.test(raw);
    const prodRows = await db
      .select()
      .from(products)
      .where(isNum ? eq(products.id, Number(raw)) : eq(products.slug, raw))
      .limit(1);

    if (prodRows.length === 0) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }

    const p = prodRows[0];
    const [variantRows, reviewRows, catRows, taxRows] = await Promise.all([
      db.select().from(productVariants).where(eq(productVariants.productId, p.id)).orderBy(asc(productVariants.id)),
      db.select().from(reviews).where(eq(reviews.productId, p.id)).orderBy(desc(reviews.createdAt)),
      db.select().from(categories).where(eq(categories.id, p.categoryId)).limit(1),
      p.taxRateId ? db.select().from(taxRates).where(eq(taxRates.id, p.taxRateId)).limit(1) : Promise.resolve([]),
    ]);

    res.json({
      product: {
        ...p,
        categoryName: catRows[0]?.name ?? 'Boutique',
        categorySlug: catRows[0]?.slug ?? 'all',
        taxRate: taxRows[0]?.rate ?? '12.00',
        variants: variantRows,
        reviews: reviewRows,
        totalStock: variantRows.reduce((acc, v) => acc + Math.max(0, v.stockQty - v.reservedQty), 0),
      },
    });
  } catch (err) {
    handleError(res, err, 'Failed to load product details.');
  }
});

// Public Coupon Validation
commerceRouter.post('/coupons/validate', async (req, res) => {
  try {
    const parsed = z.object({
      code: z.string().trim().min(2).max(40),
      subtotal: z.number().nonnegative(),
    }).safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({ error: 'Enter a valid coupon code.' });
      return;
    }

    const code = parsed.data.code.toUpperCase();
    const rows = await db.select().from(coupons).where(eq(coupons.code, code)).limit(1);
    if (rows.length === 0 || !rows[0].isActive) {
      res.status(404).json({ error: 'Coupon code is invalid or expired.' });
      return;
    }
    const c = rows[0];
    const today = new Date().toISOString().slice(0, 10);
    if (today < c.validFrom || today > c.validUntil) {
      res.status(400).json({ error: 'This coupon is not active for today.' });
      return;
    }
    if (c.usedCount >= c.usageLimit) {
      res.status(400).json({ error: 'This coupon has reached its usage limit.' });
      return;
    }
    if (parsed.data.subtotal < Number(c.minOrderAmount)) {
      res.status(400).json({ error: `Minimum order value of ₹${Number(c.minOrderAmount).toLocaleString('en-IN')} required.` });
      return;
    }

    let discount =
      c.discountType === 'PERCENT'
        ? round2((parsed.data.subtotal * Number(c.discountValue)) / 100)
        : Number(c.discountValue);
    if (c.maxDiscount && discount > Number(c.maxDiscount)) {
      discount = Number(c.maxDiscount);
    }
    discount = round2(Math.min(discount, parsed.data.subtotal));

    res.json({ coupon: { code: c.code, description: c.description, discountAmount: discount } });
  } catch (err) {
    handleError(res, err, 'Unable to validate coupon.');
  }
});

// Public Newsletter Subscription
commerceRouter.post('/newsletter', async (req, res) => {
  try {
    const parsed = z.object({ email: z.string().trim().email() }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    await db
      .insert(newsletterSubscribers)
      .values({ email: parsed.data.email.toLowerCase() })
      .onConflictDoNothing();
    res.json({ message: 'Thank you for joining the Zari & Ivory journal.' });
  } catch (err) {
    handleError(res, err, 'Subscription failed.');
  }
});

// Public Order Tracking (by Order Number / Invoice Number + Phone/Email verification)
commerceRouter.get('/track-order', async (req, res) => {
  try {
    const code = typeof req.query['code'] === 'string' ? req.query['code'].trim().toUpperCase() : '';
    if (!code) {
      res.status(400).json({ error: 'Enter your order number or invoice number.' });
      return;
    }
    const found = await db
      .select()
      .from(orders)
      .where(or(eq(orders.orderNumber, code), eq(orders.invoiceNumber, code)))
      .limit(1);

    if (found.length === 0) {
      res.status(404).json({ error: 'No order found matching that number.' });
      return;
    }
    const ord = found[0];
    const items = await db.select().from(orderItems).where(eq(orderItems.orderId, ord.id));
    res.json({
      order: {
        orderNumber: ord.orderNumber,
        invoiceNumber: ord.invoiceNumber,
        status: ord.status,
        paymentStatus: ord.paymentStatus,
        grandTotal: ord.grandTotal,
        createdAt: ord.createdAt,
        updatedAt: ord.updatedAt,
        placeOfSupply: ord.placeOfSupply,
        items: items.map((i) => ({
          productName: i.productName,
          size: i.size,
          color: i.color,
          quantity: i.quantity,
          lineTotal: i.lineTotal,
        })),
      },
    });
  } catch (err) {
    handleError(res, err, 'Unable to track order.');
  }
});

// Online Storefront Checkout (Guest or Signed-In Customer)
const onlineCheckoutSchema = z.object({
  items: z.array(
    z.object({
      variantId: z.number().int().positive(),
      quantity: z.number().int().positive().max(25),
    })
  ).min(1),
  customer: z.object({
    name: z.string().trim().min(2).max(120),
    phone: z.string().trim().min(8).max(20),
    email: z.string().trim().email().optional().or(z.literal('')),
    gstin: z.string().trim().max(20).optional().or(z.literal('')),
  }),
  address: z.object({
    line1: z.string().trim().min(3).max(200),
    line2: z.string().trim().max(200).optional().or(z.literal('')),
    city: z.string().trim().min(2).max(100),
    state: z.string().trim().min(2).max(100),
    stateCode: z.string().trim().min(1).max(4).default('29'),
    pincode: z.string().trim().min(4).max(12),
  }),
  paymentMethod: z.enum(['UPI', 'CREDIT_CARD', 'DEBIT_CARD', 'BANK_TRANSFER', 'CASH']),
  couponCode: z.string().trim().max(40).optional().or(z.literal('')),
  giftCardCode: z.string().trim().max(40).optional().or(z.literal('')),
  notes: z.string().trim().max(500).optional().or(z.literal('')),
});

commerceRouter.post('/orders/online-checkout', optionalAuth, async (req: AuthRequest, res) => {
  const parsed = onlineCheckoutSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid checkout details.' });
    return;
  }

  const data = parsed.data;
  try {
    const result = await db.transaction(async (tx) => {
      const seq = await reserveSequences(tx);
      const primaryBranches = await tx.select().from(branches).orderBy(desc(branches.isPrimary)).limit(1);
      const primaryBranchId = primaryBranches[0]?.id ?? null;

      const isInterstate = data.address.stateCode !== seq.storeStateCode;
      const taxList = await tx.select().from(taxRates);
      const taxMap = new Map(taxList.map((t) => [t.id, Number(t.rate)]));

      // Load variants & products inside transaction
      const lineItems: Array<{
        productId: number;
        variantId: number;
        productName: string;
        sku: string;
        hsnCode: string;
        size: string;
        color: string;
        quantity: number;
        unitPrice: number;
        costPrice: number;
        taxRate: number;
        stockAfter: number;
      }> = [];

      let subtotal = 0;

      for (const reqItem of data.items) {
        const vRows = await tx
          .select()
          .from(productVariants)
          .where(eq(productVariants.id, reqItem.variantId))
          .limit(1);
        if (vRows.length === 0) throw new Error('APP:Selected product variant was not found.');
        const variant = vRows[0];

        const pRows = await tx.select().from(products).where(eq(products.id, variant.productId)).limit(1);
        if (pRows.length === 0 || !pRows[0].isActive) throw new Error('APP:Product is currently unavailable.');
        const prod = pRows[0];

        if (variant.stockQty - variant.reservedQty < reqItem.quantity) {
          throw new Error(`APP:Insufficient stock for ${prod.name} (${variant.size} / ${variant.color}).`);
        }

        const unitPrice = Number(variant.priceOverride ?? prod.discountPrice ?? prod.price);
        const costPrice = Number(variant.costPriceOverride ?? prod.costPrice ?? 0);
        const taxRate = prod.taxRateId ? (taxMap.get(prod.taxRateId) ?? 12) : 12;

        subtotal = round2(subtotal + unitPrice * reqItem.quantity);

        // Deduct stock atomically
        const [updatedVar] = await tx
          .update(productVariants)
          .set({ stockQty: sql`${productVariants.stockQty} - ${reqItem.quantity}` })
          .where(and(eq(productVariants.id, variant.id), sql`${productVariants.stockQty} >= ${reqItem.quantity}`))
          .returning();

        if (!updatedVar) {
          throw new Error(`APP:Stock changed for ${prod.name}. Please retry.`);
        }

        lineItems.push({
          productId: prod.id,
          variantId: variant.id,
          productName: prod.name,
          sku: variant.sku,
          hsnCode: prod.hsnCode,
          size: variant.size,
          color: variant.color,
          quantity: reqItem.quantity,
          unitPrice,
          costPrice,
          taxRate,
          stockAfter: updatedVar.stockQty,
        });
      }

      // Coupon discount
      let billDiscount = 0;
      let appliedCoupon: string | null = null;
      if (data.couponCode) {
        const code = data.couponCode.toUpperCase();
        const cRows = await tx.select().from(coupons).where(eq(coupons.code, code)).limit(1);
        if (cRows.length > 0 && cRows[0].isActive && subtotal >= Number(cRows[0].minOrderAmount) && cRows[0].usedCount < cRows[0].usageLimit) {
          const c = cRows[0];
          billDiscount =
            c.discountType === 'PERCENT'
              ? round2((subtotal * Number(c.discountValue)) / 100)
              : Number(c.discountValue);
          if (c.maxDiscount && billDiscount > Number(c.maxDiscount)) {
            billDiscount = Number(c.maxDiscount);
          }
          billDiscount = round2(Math.min(billDiscount, subtotal));
          appliedCoupon = c.code;
          await tx.update(coupons).set({ usedCount: sql`${coupons.usedCount} + 1` }).where(eq(coupons.id, c.id));
        }
      }

      // Calculate item taxes proportionally after bill discount
      let taxableTotal = 0;
      let cgstTotal = 0;
      let sgstTotal = 0;
      let igstTotal = 0;
      let taxTotal = 0;

      const computedItems = lineItems.map((li) => {
        const gross = round2(li.unitPrice * li.quantity);
        const shareDiscount = subtotal > 0 ? round2((gross / subtotal) * billDiscount) : 0;
        const t = computeLineTax({
          unitPrice: li.unitPrice,
          quantity: li.quantity,
          discountAmount: shareDiscount,
          taxRate: li.taxRate,
          isGstInvoice: true,
          isInterstate,
        });
        taxableTotal = round2(taxableTotal + t.taxableValue);
        cgstTotal = round2(cgstTotal + t.cgstAmount);
        sgstTotal = round2(sgstTotal + t.sgstAmount);
        igstTotal = round2(igstTotal + t.igstAmount);
        taxTotal = round2(taxTotal + t.taxTotal);
        return { ...li, ...t };
      });

      const shippingCharge = subtotal - billDiscount >= seq.freeShippingAbove ? 0 : seq.shippingCharge;
      const rawTotal = round2(taxableTotal + taxTotal + shippingCharge);
      const grandTotal = Math.round(rawTotal);
      const roundOff = round2(grandTotal - rawTotal);
      const isCOD = data.paymentMethod === 'CASH';
      let giftCardUsed = 0;
      let giftCardAppliedCode: string | null = null;
      if (data.giftCardCode) {
        const gcCode = data.giftCardCode.toUpperCase();
        const [card] = await tx
          .select()
          .from(giftCards)
          .where(eq(giftCards.code, gcCode))
          .limit(1);
        const todayStr = new Date().toISOString().slice(0, 10);
        if (card && card.isActive && (!card.expiresOn || todayStr <= card.expiresOn) && Number(card.balance) > 0) {
          const deduct = round2(Math.min(Number(card.balance), grandTotal));
          const [updatedCard] = await tx
            .update(giftCards)
            .set({ balance: sql`${giftCards.balance} - ${deduct}` })
            .where(and(eq(giftCards.id, card.id), sql`${giftCards.balance} >= ${deduct}`))
            .returning();
          if (updatedCard) {
            giftCardUsed = deduct;
            giftCardAppliedCode = gcCode;
          }
        }
      }

      const remainingAfterCard = round2(Math.max(0, grandTotal - giftCardUsed));
      const onlinePaid = isCOD ? 0 : remainingAfterCard;
      const amountPaid = round2(giftCardUsed + onlinePaid);
      const balanceDue = round2(Math.max(0, grandTotal - amountPaid));
      const paymentStatus = balanceDue <= 0 ? 'PAID' : amountPaid > 0 ? 'PARTIAL' : 'UNPAID';

      // Upsert customer CRM profile
      let customerRow;
      const existingCust = await tx
        .select()
        .from(customers)
        .where(eq(customers.phone, data.customer.phone))
        .limit(1);

      if (existingCust.length > 0) {
        const [upd] = await tx
          .update(customers)
          .set({
            name: data.customer.name,
            email: data.customer.email || existingCust[0].email,
            userId: req.dbUser?.id ?? existingCust[0].userId,
            city: data.address.city,
            state: data.address.state,
            stateCode: data.address.stateCode,
            pincode: data.address.pincode,
            totalSpent: sql`${customers.totalSpent} + ${grandTotal}`,
            totalOrders: sql`${customers.totalOrders} + 1`,
            loyaltyPoints: sql`${customers.loyaltyPoints} + ${Math.floor(grandTotal / 100)}`,
            lastPurchaseAt: new Date(),
          })
          .where(eq(customers.id, existingCust[0].id))
          .returning();
        customerRow = upd;
      } else {
        const [ins] = await tx
          .insert(customers)
          .values({
            userId: req.dbUser?.id ?? null,
            name: data.customer.name,
            phone: data.customer.phone,
            email: data.customer.email || null,
            gstin: data.customer.gstin || null,
            address: `${data.address.line1}${data.address.line2 ? ', ' + data.address.line2 : ''}`,
            city: data.address.city,
            state: data.address.state,
            stateCode: data.address.stateCode,
            pincode: data.address.pincode,
            segment: grandTotal >= 50000 ? 'VIP' : 'NEW',
            loyaltyPoints: Math.floor(grandTotal / 100),
            totalSpent: grandTotal.toFixed(2),
            totalOrders: 1,
            lastPurchaseAt: new Date(),
          })
          .returning();
        customerRow = ins;
      }

      const [order] = await tx
        .insert(orders)
        .values({
          orderNumber: seq.orderNumber,
          invoiceNumber: seq.invoiceNumber,
          source: 'ONLINE',
          branchId: primaryBranchId,
          customerId: customerRow.id,
          userId: req.dbUser?.id ?? null,
          status: 'CONFIRMED',
          paymentStatus,
          paymentMethod: giftCardAppliedCode && onlinePaid > 0 ? 'SPLIT' : giftCardAppliedCode ? 'GIFT_CARD' : data.paymentMethod,
          isGstInvoice: true,
          isInterstate,
          placeOfSupply: `${data.address.state} (${data.address.stateCode})`,
          couponCode: appliedCoupon,
          subtotal: subtotal.toFixed(2),
          itemDiscountTotal: '0.00',
          billDiscountAmount: billDiscount.toFixed(2),
          taxableAmount: taxableTotal.toFixed(2),
          cgstAmount: cgstTotal.toFixed(2),
          sgstAmount: sgstTotal.toFixed(2),
          igstAmount: igstTotal.toFixed(2),
          taxTotal: taxTotal.toFixed(2),
          shippingCharge: shippingCharge.toFixed(2),
          roundOff: roundOff.toFixed(2),
          grandTotal: grandTotal.toFixed(2),
          amountPaid: amountPaid.toFixed(2),
          balanceDue: balanceDue.toFixed(2),
          shippingAddressJson: data.address,
          customerNameSnapshot: data.customer.name,
          customerPhoneSnapshot: data.customer.phone,
          customerEmailSnapshot: data.customer.email || null,
          customerGstinSnapshot: data.customer.gstin || null,
          notes: data.notes || null,
        })
        .returning();

      for (const li of computedItems) {
        await tx.insert(orderItems).values({
          orderId: order.id,
          productId: li.productId,
          variantId: li.variantId,
          productName: li.productName,
          sku: li.sku,
          hsnCode: li.hsnCode,
          size: li.size,
          color: li.color,
          quantity: li.quantity,
          unitPrice: li.unitPrice.toFixed(2),
          costPrice: li.costPrice.toFixed(2),
          discountAmount: li.discountAmount.toFixed(2),
          taxRate: li.effectiveRate.toFixed(2),
          taxableValue: li.taxableValue.toFixed(2),
          cgstAmount: li.cgstAmount.toFixed(2),
          sgstAmount: li.sgstAmount.toFixed(2),
          igstAmount: li.igstAmount.toFixed(2),
          lineTotal: li.lineTotal.toFixed(2),
        });

        await tx.insert(stockMovements).values({
          variantId: li.variantId,
          branchId: primaryBranchId,
          movementType: 'ONLINE_ORDER',
          qtyDelta: -li.quantity,
          balanceAfter: li.stockAfter,
          referenceType: 'ORDER',
          referenceId: order.orderNumber,
          notes: `Online order by ${data.customer.name}`,
          createdByUserId: req.dbUser?.id ?? null,
        });
      }

      if (giftCardUsed > 0 && giftCardAppliedCode) {
        await tx.insert(payments).values({
          orderId: order.id,
          customerId: customerRow.id,
          method: 'GIFT_CARD',
          amount: giftCardUsed.toFixed(2),
          referenceNo: giftCardAppliedCode,
          status: 'COMPLETED',
          notes: `Gift card ${giftCardAppliedCode} redeemed`,
          receivedByUserId: req.dbUser?.id ?? null,
        });
      }

      if (!isCOD && onlinePaid > 0) {
        await tx.insert(payments).values({
          orderId: order.id,
          customerId: customerRow.id,
          method: data.paymentMethod,
          amount: onlinePaid.toFixed(2),
          referenceNo: `WEB-${order.orderNumber}`,
          status: 'COMPLETED',
          notes: 'Online checkout payment',
          receivedByUserId: req.dbUser?.id ?? null,
        });
      }

      const earnedPts = Math.floor(grandTotal / 100);
      if (earnedPts > 0) {
        await tx.insert(loyaltyTransactions).values({
          customerId: customerRow.id,
          orderId: order.id,
          pointsDelta: earnedPts,
          reason: `Earned on order ${order.orderNumber}`,
        });
        if (req.dbUser) {
          await tx
            .update(users)
            .set({ loyaltyPoints: sql`${users.loyaltyPoints} + ${earnedPts}` })
            .where(eq(users.id, req.dbUser.id));
        }
      }

      await tx.insert(notifications).values({
        userId: req.dbUser?.id ?? null,
        title: `Order ${order.orderNumber} confirmed`,
        message: `Thank you for your order of ₹${grandTotal.toLocaleString('en-IN')}. Invoice ${order.invoiceNumber} is ready.`,
        type: 'ORDER',
      });

      const finalItems = await tx.select().from(orderItems).where(eq(orderItems.orderId, order.id));
      return { order: { ...order, items: finalItems } };
    });

    await logAudit({
      actorUserId: req.dbUser?.id ?? null,
      actorEmail: req.dbUser?.email ?? data.customer.email ?? 'guest',
      action: 'ONLINE_ORDER_CREATED',
      entityType: 'ORDER',
      entityId: result.order.id,
      details: { orderNumber: result.order.orderNumber, grandTotal: result.order.grandTotal },
    });

    res.status(201).json(result);
  } catch (err) {
    handleError(res, err, 'Could not complete checkout. Please verify your cart and try again.');
  }
});

// ================= AUTHENTICATED USER & CUSTOMER PORTAL =================

commerceRouter.get('/auth/me', requireAuth, async (req: AuthRequest, res) => {
  res.json({ user: req.dbUser });
});

commerceRouter.patch('/auth/profile', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = z.object({
      fullName: z.string().trim().min(2).max(120),
      phone: z.string().trim().max(20).optional().nullable(),
      birthday: z.string().trim().max(20).optional().nullable(),
      anniversary: z.string().trim().max(20).optional().nullable(),
    }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid profile details.' });
      return;
    }
    const [updated] = await db
      .update(users)
      .set({
        fullName: parsed.data.fullName,
        phone: parsed.data.phone ?? null,
        birthday: parsed.data.birthday ?? null,
        anniversary: parsed.data.anniversary ?? null,
        updatedAt: new Date(),
      })
      .where(eq(users.id, req.dbUser!.id))
      .returning();
    res.json({ user: updated });
  } catch (err) {
    handleError(res, err, 'Failed to update profile.');
  }
});

commerceRouter.get('/customer/orders', requireAuth, async (req: AuthRequest, res) => {
  try {
    const userOrders = await db
      .select()
      .from(orders)
      .where(eq(orders.userId, req.dbUser!.id))
      .orderBy(desc(orders.createdAt));
    const ids = userOrders.map((o) => o.id);
    const items = ids.length > 0 ? await db.select().from(orderItems).where(inArray(orderItems.orderId, ids)) : [];
    const payRows = ids.length > 0 ? await db.select().from(payments).where(inArray(payments.orderId, ids)) : [];
    res.json({
      orders: userOrders.map((o) => ({
        ...o,
        items: items.filter((i) => i.orderId === o.id),
        payments: payRows.filter((p) => p.orderId === o.id),
      })),
    });
  } catch (err) {
    handleError(res, err, 'Failed to load your orders.');
  }
});

commerceRouter.post('/customer/orders/:id/cancel', requireAuth, async (req: AuthRequest, res) => {
  try {
    const orderId = Number(req.params['id']);
    const [ord] = await db
      .select()
      .from(orders)
      .where(and(eq(orders.id, orderId), eq(orders.userId, req.dbUser!.id)))
      .limit(1);
    if (!ord) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    if (!['PENDING', 'CONFIRMED', 'PROCESSING'].includes(ord.status)) {
      res.status(400).json({ error: 'This order can no longer be cancelled online.' });
      return;
    }
    const [updated] = await db
      .update(orders)
      .set({ status: 'CANCELLED', updatedAt: new Date() })
      .where(eq(orders.id, ord.id))
      .returning();
    await logAudit({
      actorUserId: req.dbUser!.id,
      actorEmail: req.dbUser!.email,
      action: 'CUSTOMER_ORDER_CANCELLED',
      entityType: 'ORDER',
      entityId: ord.id,
    });
    res.json({ order: updated });
  } catch (err) {
    handleError(res, err, 'Failed to cancel order.');
  }
});

commerceRouter.get('/customer/returns', requireAuth, async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(returns)
      .where(eq(returns.userId, req.dbUser!.id))
      .orderBy(desc(returns.createdAt));
    res.json({ returns: rows });
  } catch (err) {
    handleError(res, err, 'Failed to load return requests.');
  }
});

commerceRouter.post('/customer/returns', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = z.object({
      orderId: z.number().int().positive(),
      type: z.enum(['RETURN', 'EXCHANGE', 'REFUND']).default('RETURN'),
      reason: z.string().trim().min(4).max(400),
      quantity: z.number().int().positive().default(1),
    }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Provide a valid reason for your request.' });
      return;
    }
    const [ord] = await db
      .select()
      .from(orders)
      .where(and(eq(orders.id, parsed.data.orderId), eq(orders.userId, req.dbUser!.id)))
      .limit(1);
    if (!ord) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    const created = await db.transaction(async (tx) => {
      const seqNum = await reserveNamedSequence(tx, 'nextReturnSeq');
      const [ret] = await tx
        .insert(returns)
        .values({
          returnNumber: `RET-${seqNum}`,
          orderId: ord.id,
          customerId: ord.customerId,
          userId: req.dbUser!.id,
          type: parsed.data.type,
          reason: parsed.data.reason,
          status: 'REQUESTED',
          quantity: parsed.data.quantity,
          refundAmount: ord.grandTotal,
        })
        .returning();
      await tx.update(orders).set({ status: 'RETURN_REQUESTED', updatedAt: new Date() }).where(eq(orders.id, ord.id));
      return ret;
    });
    res.status(201).json({ returnRequest: created });
  } catch (err) {
    handleError(res, err, 'Could not submit return request.');
  }
});

commerceRouter.get('/customer/addresses', requireAuth, async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(customerAddresses)
      .where(eq(customerAddresses.userId, req.dbUser!.id))
      .orderBy(desc(customerAddresses.isDefault), desc(customerAddresses.createdAt));
    res.json({ addresses: rows });
  } catch (err) {
    handleError(res, err, 'Failed to load addresses.');
  }
});

commerceRouter.post('/customer/addresses', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = z.object({
      label: z.string().trim().min(1).max(40).default('Home'),
      recipientName: z.string().trim().min(2).max(120),
      phone: z.string().trim().min(8).max(20),
      line1: z.string().trim().min(3).max(200),
      line2: z.string().trim().max(200).optional(),
      city: z.string().trim().min(2).max(100),
      state: z.string().trim().min(2).max(100),
      stateCode: z.string().trim().min(1).max(4).default('29'),
      pincode: z.string().trim().min(4).max(12),
      isDefault: z.boolean().optional(),
    }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please complete all required address fields.' });
      return;
    }
    const [created] = await db
      .insert(customerAddresses)
      .values({ ...parsed.data, line2: parsed.data.line2 ?? null, userId: req.dbUser!.id, isDefault: parsed.data.isDefault ?? false })
      .returning();
    res.status(201).json({ address: created });
  } catch (err) {
    handleError(res, err, 'Failed to save address.');
  }
});

commerceRouter.delete('/customer/addresses/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    await db
      .delete(customerAddresses)
      .where(and(eq(customerAddresses.id, Number(req.params['id'])), eq(customerAddresses.userId, req.dbUser!.id)));
    res.json({ ok: true });
  } catch (err) {
    handleError(res, err, 'Failed to delete address.');
  }
});

commerceRouter.get('/customer/wishlist', requireAuth, async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select({ productId: wishlists.productId })
      .from(wishlists)
      .where(eq(wishlists.userId, req.dbUser!.id));
    res.json({ productIds: rows.map((r) => r.productId) });
  } catch (err) {
    handleError(res, err, 'Failed to load wishlist.');
  }
});

commerceRouter.post('/customer/wishlist/toggle', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = z.object({ productId: z.number().int().positive() }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid product.' });
      return;
    }
    const existing = await db
      .select()
      .from(wishlists)
      .where(and(eq(wishlists.userId, req.dbUser!.id), eq(wishlists.productId, parsed.data.productId)))
      .limit(1);
    if (existing.length > 0) {
      await db.delete(wishlists).where(eq(wishlists.id, existing[0].id));
      res.json({ wishlisted: false });
    } else {
      await db.insert(wishlists).values({ userId: req.dbUser!.id, productId: parsed.data.productId });
      res.json({ wishlisted: true });
    }
  } catch (err) {
    handleError(res, err, 'Could not update wishlist.');
  }
});

commerceRouter.post('/products/:id/reviews', requireAuth, async (req: AuthRequest, res) => {
  try {
    const productId = Number(req.params['id']);
    const parsed = z.object({
      rating: z.number().int().min(1).max(5),
      title: z.string().trim().max(120).optional(),
      comment: z.string().trim().min(5).max(800),
    }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please write a short review with a 1–5 star rating.' });
      return;
    }
    const [created] = await db
      .insert(reviews)
      .values({
        productId,
        userId: req.dbUser!.id,
        customerName: req.dbUser!.fullName,
        rating: parsed.data.rating,
        title: parsed.data.title ?? null,
        comment: parsed.data.comment,
        isVerified: true,
      })
      .returning();
    res.status(201).json({ review: created });
  } catch (err) {
    handleError(res, err, 'Failed to submit review.');
  }
});

commerceRouter.get('/customer/notifications', requireAuth, async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(notifications)
      .where(eq(notifications.userId, req.dbUser!.id))
      .orderBy(desc(notifications.createdAt))
      .limit(30);
    res.json({ notifications: rows });
  } catch (err) {
    handleError(res, err, 'Failed to load notifications.');
  }
});
