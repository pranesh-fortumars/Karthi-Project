import { Router } from 'express';
import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.ts';
import {
  auditLogs,
  branches,
  branchStock,
  categories,
  coupons,
  customers,
  employees,
  expenses,
  loyaltyTransactions,
  orderItems,
  orders,
  payments,
  products,
  productVariants,
  purchases,
  purchaseItems,
  returns,
  stockMovements,
  stockTransfers,
  storeSettings,
  suppliers,
  taxRates,
  users,
} from '../db/schema.ts';
import {
  ADMIN_ROLES,
  requireAuth,
  requireRole,
  STAFF_ROLES,
  type AuthRequest,
} from '../middleware/auth.ts';
import {
  computeLineTax,
  getSettingsRow,
  handleError,
  logAudit,
  reserveNamedSequence,
  reserveSequences,
  round2,
} from './helpers.ts';

export const adminRouter = Router();

// All admin routes require authentication + staff role
adminRouter.use(requireAuth, requireRole(STAFF_ROLES));

// ================= 1. DASHBOARD ANALYTICS (REAL DB) =================
adminRouter.get('/dashboard', async (_req, res) => {
  try {
    const [allOrders, allItems, allVariants, allProducts, allCustomers, allExpenses, allCats] =
      await Promise.all([
        db.select().from(orders).orderBy(desc(orders.createdAt)),
        db.select().from(orderItems),
        db.select().from(productVariants),
        db.select().from(products),
        db.select().from(customers),
        db.select().from(expenses),
        db.select().from(categories),
      ]);

    const activeOrders = allOrders.filter((o) => o.status !== 'CANCELLED' && o.status !== 'REFUNDED');
    const todayStr = new Date().toISOString().slice(0, 10);

    let todaySales = 0;
    let totalSales = 0;
    let pendingPayments = 0;
    let onlineSales = 0;
    let posSales = 0;
    let taxCollected = 0;

    const paymentBreakdownMap = new Map<string, number>();
    const dailyMap = new Map<string, { date: string; sales: number; online: number; pos: number; orders: number }>();

    for (const o of activeOrders) {
      const gt = Number(o.grandTotal);
      const due = Number(o.balanceDue);
      const dStr = new Date(o.createdAt).toISOString().slice(0, 10);

      totalSales += gt;
      pendingPayments += due;
      taxCollected += Number(o.taxTotal);
      if (dStr === todayStr) todaySales += gt;
      if (o.source === 'ONLINE') onlineSales += gt;
      else posSales += gt;

      paymentBreakdownMap.set(o.paymentMethod, round2((paymentBreakdownMap.get(o.paymentMethod) ?? 0) + gt));

      const dayRow = dailyMap.get(dStr) ?? { date: dStr, sales: 0, online: 0, pos: 0, orders: 0 };
      dayRow.sales = round2(dayRow.sales + gt);
      if (o.source === 'ONLINE') dayRow.online = round2(dayRow.online + gt);
      else dayRow.pos = round2(dayRow.pos + gt);
      dayRow.orders += 1;
      dailyMap.set(dStr, dayRow);
    }

    const activeOrderIds = new Set(activeOrders.map((o) => o.id));
    const catMap = new Map(allCats.map((c) => [c.id, c.name]));
    const prodMap = new Map(allProducts.map((p) => [p.id, p]));

    let totalCogs = 0;
    const productSalesMap = new Map<string, { name: string; sku: string; qty: number; revenue: number }>();
    const categorySalesMap = new Map<string, number>();

    for (const item of allItems) {
      if (!activeOrderIds.has(item.orderId)) continue;
      const rev = Number(item.taxableValue);
      const cost = Number(item.costPrice) * item.quantity;
      totalCogs += cost;

      const ps = productSalesMap.get(item.productName) ?? { name: item.productName, sku: item.sku, qty: 0, revenue: 0 };
      ps.qty += item.quantity;
      ps.revenue = round2(ps.revenue + rev);
      productSalesMap.set(item.productName, ps);

      const prod = prodMap.get(item.productId);
      const catName = prod ? (catMap.get(prod.categoryId) ?? 'Other') : 'Other';
      categorySalesMap.set(catName, round2((categorySalesMap.get(catName) ?? 0) + rev));
    }

    const totalExpenses = allExpenses.reduce((acc, e) => acc + Number(e.amount), 0);
    const totalRevenueNetTax = activeOrders.reduce((acc, o) => acc + Number(o.taxableAmount), 0);
    const grossProfit = round2(totalRevenueNetTax - totalCogs);
    const netProfit = round2(grossProfit - totalExpenses);

    let inventoryValue = 0;
    let lowStockCount = 0;
    let outOfStockCount = 0;
    for (const v of allVariants) {
      const prod = prodMap.get(v.productId);
      const unitCost = Number(v.costPriceOverride ?? prod?.costPrice ?? 0);
      inventoryValue += Math.max(0, v.stockQty) * unitCost;
      if (v.stockQty <= 0) outOfStockCount += 1;
      else if (v.stockQty <= v.minStockLevel) lowStockCount += 1;
    }

    const salesTrend = Array.from(dailyMap.values()).sort((a, b) => a.date.localeCompare(b.date)).slice(-14);
    const bestSellers = Array.from(productSalesMap.values()).sort((a, b) => b.revenue - a.revenue).slice(0, 6);
    const categorySales = Array.from(categorySalesMap.entries()).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);
    const paymentBreakdown = Array.from(paymentBreakdownMap.entries()).map(([method, amount]) => ({ method, amount }));

    res.json({
      kpis: {
        todaySales: round2(todaySales),
        totalSales: round2(totalSales),
        totalOrders: activeOrders.length,
        totalCustomers: allCustomers.length,
        totalProducts: allProducts.filter((p) => p.isActive).length,
        inventoryValue: round2(inventoryValue),
        lowStockCount,
        outOfStockCount,
        pendingPayments: round2(pendingPayments),
        totalExpenses: round2(totalExpenses),
        taxCollected: round2(taxCollected),
        grossProfit,
        netProfit,
        onlineSales: round2(onlineSales),
        posSales: round2(posSales),
      },
      charts: {
        salesTrend,
        categorySales,
        paymentBreakdown,
        channelSplit: [
          { name: 'In-Store POS', value: round2(posSales) },
          { name: 'Online Store', value: round2(onlineSales) },
        ],
      },
      bestSellers,
      recentOrders: allOrders.slice(0, 8),
      lowStockVariants: allVariants
        .filter((v) => v.stockQty <= v.minStockLevel)
        .slice(0, 8)
        .map((v) => ({
          ...v,
          productName: prodMap.get(v.productId)?.name ?? 'Item',
        })),
    });
  } catch (err) {
    handleError(res, err, 'Failed to load dashboard analytics.');
  }
});

// ================= 2. POS BILLING (ATOMIC TRANSACTION) =================
const posBillSchema = z.object({
  branchId: z.number().int().positive().optional().nullable(),
  customerId: z.number().int().positive().optional().nullable(),
  customerName: z.string().trim().min(1).max(120).default('Walk-in Customer'),
  customerPhone: z.string().trim().max(25).optional().nullable(),
  customerEmail: z.string().trim().max(120).optional().nullable(),
  customerGstin: z.string().trim().max(20).optional().nullable(),
  placeOfSupplyStateCode: z.string().trim().max(4).default('29'),
  placeOfSupplyStateName: z.string().trim().max(80).default('Karnataka'),
  isGstInvoice: z.boolean().default(true),
  billDiscountAmount: z.number().nonnegative().default(0),
  items: z.array(
    z.object({
      variantId: z.number().int().positive(),
      quantity: z.number().int().positive().max(100),
      unitPrice: z.number().positive(),
      discountAmount: z.number().nonnegative().default(0),
      taxRate: z.number().nonnegative().max(40).optional(),
    })
  ).min(1),
  payments: z.array(
    z.object({
      method: z.enum(['CASH', 'UPI', 'CREDIT_CARD', 'DEBIT_CARD', 'BANK_TRANSFER']),
      amount: z.number().positive(),
      referenceNo: z.string().trim().max(80).optional(),
    })
  ).default([]),
  notes: z.string().trim().max(500).optional().nullable(),
});

adminRouter.post(
  '/pos/bills',
  requireRole(['SUPER_ADMIN', 'STORE_ADMIN', 'MANAGER', 'CASHIER']),
  async (req: AuthRequest, res) => {
    const parsed = posBillSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid bill details.' });
      return;
    }
    const data = parsed.data;

    try {
      const created = await db.transaction(async (tx) => {
        const seq = await reserveSequences(tx);
        const taxList = await tx.select().from(taxRates);
        const taxMap = new Map(taxList.map((t) => [t.id, Number(t.rate)]));
        const isInterstate = data.isGstInvoice && data.placeOfSupplyStateCode !== seq.storeStateCode;

        let branchId = data.branchId ?? req.dbUser?.branchId ?? null;
        if (!branchId) {
          const b = await tx.select().from(branches).orderBy(desc(branches.isPrimary)).limit(1);
          branchId = b[0]?.id ?? null;
        }

        const prepared: Array<{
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
          discountAmount: number;
          taxRate: number;
          stockAfter: number;
        }> = [];

        let subtotal = 0;
        let itemDiscountTotal = 0;

        for (const reqItem of data.items) {
          const [variant] = await tx
            .select()
            .from(productVariants)
            .where(eq(productVariants.id, reqItem.variantId))
            .limit(1);
          if (!variant) throw new Error('APP:Product variant not found.');
          const [prod] = await tx
            .select()
            .from(products)
            .where(eq(products.id, variant.productId))
            .limit(1);
          if (!prod) throw new Error('APP:Product not found.');

          if (variant.stockQty < reqItem.quantity) {
            throw new Error(`APP:Only ${variant.stockQty} left for ${prod.name} (${variant.size} / ${variant.color}).`);
          }

          const [updVar] = await tx
            .update(productVariants)
            .set({ stockQty: sql`${productVariants.stockQty} - ${reqItem.quantity}` })
            .where(and(eq(productVariants.id, variant.id), sql`${productVariants.stockQty} >= ${reqItem.quantity}`))
            .returning();
          if (!updVar) throw new Error(`APP:Stock changed for ${prod.name}. Please retry.`);

          if (branchId) {
            await tx
              .update(branchStock)
              .set({ stockQty: sql`GREATEST(0, ${branchStock.stockQty} - ${reqItem.quantity})`, updatedAt: new Date() })
              .where(and(eq(branchStock.branchId, branchId), eq(branchStock.variantId, variant.id)));
          }

          const taxRate = reqItem.taxRate ?? (prod.taxRateId ? (taxMap.get(prod.taxRateId) ?? 12) : 12);
          const costPrice = Number(variant.costPriceOverride ?? prod.costPrice ?? 0);
          subtotal = round2(subtotal + reqItem.unitPrice * reqItem.quantity);
          itemDiscountTotal = round2(itemDiscountTotal + reqItem.discountAmount);

          prepared.push({
            productId: prod.id,
            variantId: variant.id,
            productName: prod.name,
            sku: variant.sku,
            hsnCode: prod.hsnCode,
            size: variant.size,
            color: variant.color,
            quantity: reqItem.quantity,
            unitPrice: reqItem.unitPrice,
            costPrice,
            discountAmount: reqItem.discountAmount,
            taxRate,
            stockAfter: updVar.stockQty,
          });
        }

        const afterItemDisc = round2(Math.max(0, subtotal - itemDiscountTotal));
        const billDiscount = round2(Math.min(data.billDiscountAmount, afterItemDisc));

        let taxableAmount = 0;
        let cgstAmount = 0;
        let sgstAmount = 0;
        let igstAmount = 0;
        let taxTotal = 0;

        const computed = prepared.map((item) => {
          const itemNetBeforeBill = Math.max(0, round2(item.unitPrice * item.quantity - item.discountAmount));
          const billShare = afterItemDisc > 0 ? round2((itemNetBeforeBill / afterItemDisc) * billDiscount) : 0;
          const tax = computeLineTax({
            unitPrice: item.unitPrice,
            quantity: item.quantity,
            discountAmount: round2(item.discountAmount + billShare),
            taxRate: item.taxRate,
            isGstInvoice: data.isGstInvoice,
            isInterstate,
          });
          taxableAmount = round2(taxableAmount + tax.taxableValue);
          cgstAmount = round2(cgstAmount + tax.cgstAmount);
          sgstAmount = round2(sgstAmount + tax.sgstAmount);
          igstAmount = round2(igstAmount + tax.igstAmount);
          taxTotal = round2(taxTotal + tax.taxTotal);
          return { ...item, ...tax };
        });

        const rawTotal = round2(taxableAmount + taxTotal);
        const grandTotal = Math.round(rawTotal);
        const roundOff = round2(grandTotal - rawTotal);

        const totalPaid = round2(data.payments.reduce((acc, p) => acc + p.amount, 0));
        const cappedPaid = round2(Math.min(totalPaid, grandTotal));
        const balanceDue = round2(Math.max(0, grandTotal - cappedPaid));
        const paymentStatus = balanceDue === 0 ? 'PAID' : cappedPaid > 0 ? 'PARTIAL' : 'UNPAID';
        const paymentMethod =
          data.payments.length === 0
            ? 'CREDIT'
            : data.payments.length > 1
              ? 'SPLIT'
              : data.payments[0].method;

        let customerId = data.customerId ?? null;
        if (customerId) {
          await tx
            .update(customers)
            .set({
              totalSpent: sql`${customers.totalSpent} + ${grandTotal}`,
              totalOrders: sql`${customers.totalOrders} + 1`,
              loyaltyPoints: sql`${customers.loyaltyPoints} + ${Math.floor(grandTotal / 100)}`,
              lastPurchaseAt: new Date(),
            })
            .where(eq(customers.id, customerId));
        }

        const [order] = await tx
          .insert(orders)
          .values({
            orderNumber: seq.orderNumber,
            invoiceNumber: seq.invoiceNumber,
            source: 'POS',
            branchId,
            customerId,
            cashierUserId: req.dbUser!.id,
            status: 'DELIVERED',
            paymentStatus,
            paymentMethod,
            isGstInvoice: data.isGstInvoice,
            isInterstate,
            placeOfSupply: `${data.placeOfSupplyStateName} (${data.placeOfSupplyStateCode})`,
            subtotal: subtotal.toFixed(2),
            itemDiscountTotal: itemDiscountTotal.toFixed(2),
            billDiscountAmount: billDiscount.toFixed(2),
            taxableAmount: taxableAmount.toFixed(2),
            cgstAmount: cgstAmount.toFixed(2),
            sgstAmount: sgstAmount.toFixed(2),
            igstAmount: igstAmount.toFixed(2),
            taxTotal: taxTotal.toFixed(2),
            shippingCharge: '0.00',
            roundOff: roundOff.toFixed(2),
            grandTotal: grandTotal.toFixed(2),
            amountPaid: cappedPaid.toFixed(2),
            balanceDue: balanceDue.toFixed(2),
            customerNameSnapshot: data.customerName,
            customerPhoneSnapshot: data.customerPhone ?? null,
            customerEmailSnapshot: data.customerEmail ?? null,
            customerGstinSnapshot: data.customerGstin ?? null,
            notes: data.notes ?? null,
          })
          .returning();

        for (const li of computed) {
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
            branchId,
            movementType: 'SALE',
            qtyDelta: -li.quantity,
            balanceAfter: li.stockAfter,
            referenceType: 'INVOICE',
            referenceId: order.invoiceNumber,
            notes: `POS bill for ${data.customerName}`,
            createdByUserId: req.dbUser!.id,
          });
        }

        for (const p of data.payments) {
          await tx.insert(payments).values({
            orderId: order.id,
            customerId,
            method: p.method,
            amount: p.amount.toFixed(2),
            referenceNo: p.referenceNo ?? null,
            status: 'COMPLETED',
            receivedByUserId: req.dbUser!.id,
          });
        }

        if (customerId) {
          const pts = Math.floor(grandTotal / 100);
          if (pts > 0) {
            await tx.insert(loyaltyTransactions).values({
              customerId,
              orderId: order.id,
              pointsDelta: pts,
              reason: `Earned on invoice ${order.invoiceNumber}`,
            });
          }
        }

        const itemsOut = await tx.select().from(orderItems).where(eq(orderItems.orderId, order.id));
        const paysOut = await tx.select().from(payments).where(eq(payments.orderId, order.id));
        return { order: { ...order, items: itemsOut, payments: paysOut } };
      });

      await logAudit({
        actorUserId: req.dbUser!.id,
        actorEmail: req.dbUser!.email,
        action: 'POS_INVOICE_CREATED',
        entityType: 'ORDER',
        entityId: created.order.id,
        details: { invoiceNumber: created.order.invoiceNumber, grandTotal: created.order.grandTotal, isGst: data.isGstInvoice },
      });

      res.status(201).json(created);
    } catch (err) {
      handleError(res, err, 'Failed to generate POS bill.');
    }
  }
);

// ================= 3. ORDERS, INVOICES & PAYMENTS =================
adminRouter.get('/orders', async (req, res) => {
  try {
    const source = typeof req.query['source'] === 'string' ? req.query['source'] : '';
    const status = typeof req.query['status'] === 'string' ? req.query['status'] : '';
    const paymentStatus = typeof req.query['paymentStatus'] === 'string' ? req.query['paymentStatus'] : '';

    const conds = [];
    if (source === 'ONLINE' || source === 'POS') conds.push(eq(orders.source, source));
    if (status && status !== 'ALL') conds.push(eq(orders.status, status));
    if (paymentStatus && paymentStatus !== 'ALL') conds.push(eq(orders.paymentStatus, paymentStatus));

    const orderRows = await db
      .select()
      .from(orders)
      .where(conds.length ? and(...conds) : undefined)
      .orderBy(desc(orders.createdAt));

    const ids = orderRows.map((o) => o.id);
    const [items, pays] = await Promise.all([
      ids.length ? db.select().from(orderItems).where(inArray(orderItems.orderId, ids)) : Promise.resolve([]),
      ids.length ? db.select().from(payments).where(inArray(payments.orderId, ids)) : Promise.resolve([]),
    ]);

    res.json({
      orders: orderRows.map((o) => ({
        ...o,
        items: items.filter((i) => i.orderId === o.id),
        payments: pays.filter((p) => p.orderId === o.id),
      })),
    });
  } catch (err) {
    handleError(res, err, 'Failed to load orders.');
  }
});

adminRouter.patch('/orders/:id/status', requireRole(ADMIN_ROLES), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params['id']);
    const parsed = z.object({
      status: z.enum([
        'PENDING',
        'CONFIRMED',
        'PROCESSING',
        'PACKED',
        'SHIPPED',
        'OUT_FOR_DELIVERY',
        'DELIVERED',
        'CANCELLED',
        'RETURN_REQUESTED',
        'RETURNED',
        'REFUNDED',
      ]),
      notes: z.string().max(400).optional(),
    }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid status value.' });
      return;
    }

    const updated = await db.transaction(async (tx) => {
      const [existing] = await tx.select().from(orders).where(eq(orders.id, id)).limit(1);
      if (!existing) throw new Error('APP:Order not found.');

      const [row] = await tx
        .update(orders)
        .set({
          status: parsed.data.status,
          notes: parsed.data.notes ?? existing.notes,
          updatedAt: new Date(),
        })
        .where(eq(orders.id, id))
        .returning();

      // If cancelling an active order, restore stock with audit log
      if (parsed.data.status === 'CANCELLED' && existing.status !== 'CANCELLED') {
        const items = await tx.select().from(orderItems).where(eq(orderItems.orderId, id));
        for (const it of items) {
          const [updV] = await tx
            .update(productVariants)
            .set({ stockQty: sql`${productVariants.stockQty} + ${it.quantity}` })
            .where(eq(productVariants.id, it.variantId))
            .returning();
          if (updV) {
            await tx.insert(stockMovements).values({
              variantId: it.variantId,
              branchId: existing.branchId,
              movementType: 'RETURN_RESTOCK',
              qtyDelta: it.quantity,
              balanceAfter: updV.stockQty,
              referenceType: 'CANCELLED_INVOICE',
              referenceId: existing.invoiceNumber,
              notes: `Restocked from cancelled invoice ${existing.invoiceNumber}`,
              createdByUserId: req.dbUser!.id,
            });
          }
        }
      }
      return row;
    });

    await logAudit({
      actorUserId: req.dbUser!.id,
      actorEmail: req.dbUser!.email,
      action: 'ORDER_STATUS_UPDATED',
      entityType: 'ORDER',
      entityId: id,
      details: { status: parsed.data.status },
    });

    res.json({ order: updated });
  } catch (err) {
    handleError(res, err, 'Failed to update order status.');
  }
});

// Record Additional Payment against Partial / Unpaid Invoice
adminRouter.post(
  '/orders/:id/payments',
  requireRole(['SUPER_ADMIN', 'STORE_ADMIN', 'MANAGER', 'CASHIER', 'ACCOUNTANT']),
  async (req: AuthRequest, res) => {
    try {
      const orderId = Number(req.params['id']);
      const parsed = z.object({
        method: z.enum(['CASH', 'UPI', 'CREDIT_CARD', 'DEBIT_CARD', 'BANK_TRANSFER']),
        amount: z.number().positive(),
        referenceNo: z.string().max(80).optional(),
        notes: z.string().max(200).optional(),
      }).safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Enter a valid payment amount and method.' });
        return;
      }

      const result = await db.transaction(async (tx) => {
        const [ord] = await tx.select().from(orders).where(eq(orders.id, orderId)).limit(1);
        if (!ord) throw new Error('APP:Invoice not found.');
        const currentDue = Number(ord.balanceDue);
        if (currentDue <= 0) throw new Error('APP:This invoice is already fully paid.');
        const applyAmt = round2(Math.min(parsed.data.amount, currentDue));
        const newPaid = round2(Number(ord.amountPaid) + applyAmt);
        const newDue = round2(Math.max(0, Number(ord.grandTotal) - newPaid));
        const newPayStatus = newDue === 0 ? 'PAID' : 'PARTIAL';

        const [pay] = await tx
          .insert(payments)
          .values({
            orderId,
            customerId: ord.customerId,
            method: parsed.data.method,
            amount: applyAmt.toFixed(2),
            referenceNo: parsed.data.referenceNo ?? null,
            notes: parsed.data.notes ?? 'Balance payment',
            status: 'COMPLETED',
            receivedByUserId: req.dbUser!.id,
          })
          .returning();

        const [updOrd] = await tx
          .update(orders)
          .set({
            amountPaid: newPaid.toFixed(2),
            balanceDue: newDue.toFixed(2),
            paymentStatus: newPayStatus,
            updatedAt: new Date(),
          })
          .where(eq(orders.id, orderId))
          .returning();

        return { payment: pay, order: updOrd };
      });

      await logAudit({
        actorUserId: req.dbUser!.id,
        actorEmail: req.dbUser!.email,
        action: 'PAYMENT_RECORDED',
        entityType: 'ORDER',
        entityId: orderId,
        details: { amount: result.payment.amount, method: result.payment.method },
      });

      res.status(201).json(result);
    } catch (err) {
      handleError(res, err, 'Could not record payment.');
    }
  }
);

adminRouter.get('/payments', async (_req, res) => {
  try {
    const rows = await db
      .select({
        id: payments.id,
        orderId: payments.orderId,
        orderNumber: orders.orderNumber,
        invoiceNumber: orders.invoiceNumber,
        customerName: orders.customerNameSnapshot,
        method: payments.method,
        amount: payments.amount,
        referenceNo: payments.referenceNo,
        status: payments.status,
        notes: payments.notes,
        paidAt: payments.paidAt,
      })
      .from(payments)
      .innerJoin(orders, eq(payments.orderId, orders.id))
      .orderBy(desc(payments.paidAt));
    res.json({ payments: rows });
  } catch (err) {
    handleError(res, err, 'Failed to load payment ledger.');
  }
});

// ================= 4. PRODUCTS & CATEGORIES =================
adminRouter.post('/categories', requireRole(ADMIN_ROLES), async (req: AuthRequest, res) => {
  try {
    const parsed = z.object({
      name: z.string().trim().min(2).max(80),
      slug: z.string().trim().min(2).max(80),
      description: z.string().trim().max(300).optional(),
      imageUrl: z.string().trim().max(300).optional(),
      displayOrder: z.number().int().optional(),
    }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid category details.' });
      return;
    }
    const [created] = await db.insert(categories).values(parsed.data).returning();
    res.status(201).json({ category: created });
  } catch (err) {
    handleError(res, err, 'Failed to create category.');
  }
});

adminRouter.delete('/categories/:id', requireRole(ADMIN_ROLES), async (req, res) => {
  try {
    await db.update(categories).set({ isActive: false }).where(eq(categories.id, Number(req.params['id'])));
    res.json({ ok: true });
  } catch (err) {
    handleError(res, err, 'Failed to archive category.');
  }
});

adminRouter.post(
  '/products',
  requireRole(['SUPER_ADMIN', 'STORE_ADMIN', 'MANAGER', 'INVENTORY_STAFF']),
  async (req: AuthRequest, res) => {
    try {
      const parsed = z.object({
        name: z.string().trim().min(2).max(160),
        slug: z.string().trim().min(2).max(180),
        description: z.string().trim().min(5).max(2000),
        categoryId: z.number().int().positive(),
        collectionName: z.string().trim().max(100).default('Signature Edit'),
        sku: z.string().trim().min(2).max(60),
        barcode: z.string().trim().min(3).max(60),
        hsnCode: z.string().trim().max(12).default('6204'),
        fabric: z.string().trim().max(100).default('Pure Silk'),
        price: z.number().positive(),
        discountPrice: z.number().positive().nullable().optional(),
        costPrice: z.number().nonnegative().default(0),
        taxRateId: z.number().int().positive().nullable().optional(),
        imageUrl: z.string().trim().max(400).optional(),
        isFeatured: z.boolean().optional(),
        isNewArrival: z.boolean().optional(),
        isBestSeller: z.boolean().optional(),
        variants: z.array(
          z.object({
            size: z.string().trim().min(1).max(20),
            color: z.string().trim().min(1).max(40),
            colorHex: z.string().trim().max(16).default('#D9C5A0'),
            stockQty: z.number().int().nonnegative().default(0),
            minStockLevel: z.number().int().nonnegative().default(3),
          })
        ).min(1),
      }).safeParse(req.body);

      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid product data.' });
        return;
      }

      const d = parsed.data;
      const created = await db.transaction(async (tx) => {
        const [prod] = await tx
          .insert(products)
          .values({
            name: d.name,
            slug: d.slug,
            description: d.description,
            categoryId: d.categoryId,
            collectionName: d.collectionName,
            sku: d.sku,
            barcode: d.barcode,
            hsnCode: d.hsnCode,
            fabric: d.fabric,
            price: d.price.toFixed(2),
            discountPrice: d.discountPrice ? d.discountPrice.toFixed(2) : null,
            costPrice: d.costPrice.toFixed(2),
            taxRateId: d.taxRateId ?? null,
            imageUrl: d.imageUrl || '/src/assets/images/prod_banarasi_saree_1797614399750.jpg',
            galleryUrls: d.imageUrl ? [d.imageUrl] : [],
            isFeatured: d.isFeatured ?? false,
            isNewArrival: d.isNewArrival ?? true,
            isBestSeller: d.isBestSeller ?? false,
          })
          .returning();

        const primaryB = await tx.select().from(branches).orderBy(desc(branches.isPrimary)).limit(1);
        const branchId = primaryB[0]?.id ?? null;

        for (let idx = 0; idx < d.variants.length; idx++) {
          const v = d.variants[idx];
          const vSku = `${d.sku}-${v.size.toUpperCase().replace(/\s+/g, '')}-${idx + 1}`;
          const vBarcode = `${d.barcode.slice(0, 9)}${String(Date.now()).slice(-3)}${idx}`;
          const [vRow] = await tx
            .insert(productVariants)
            .values({
              productId: prod.id,
              size: v.size,
              color: v.color,
              colorHex: v.colorHex,
              sku: vSku,
              barcode: vBarcode,
              stockQty: v.stockQty,
              minStockLevel: v.minStockLevel,
            })
            .returning();
          if (branchId) {
            await tx.insert(branchStock).values({
              branchId,
              variantId: vRow.id,
              stockQty: v.stockQty,
              minStockLevel: v.minStockLevel,
            });
          }
          if (v.stockQty > 0) {
            await tx.insert(stockMovements).values({
              variantId: vRow.id,
              branchId,
              movementType: 'OPENING',
              qtyDelta: v.stockQty,
              balanceAfter: v.stockQty,
              referenceType: 'PRODUCT_CREATE',
              referenceId: prod.sku,
              notes: 'Opening stock upon product creation',
              createdByUserId: req.dbUser!.id,
            });
          }
        }
        return prod;
      });

      await logAudit({
        actorUserId: req.dbUser!.id,
        actorEmail: req.dbUser!.email,
        action: 'PRODUCT_CREATED',
        entityType: 'PRODUCT',
        entityId: created.id,
        details: { name: created.name, sku: created.sku },
      });

      res.status(201).json({ product: created });
    } catch (err) {
      handleError(res, err, 'Failed to create product.');
    }
  }
);

adminRouter.patch('/products/:id', requireRole(ADMIN_ROLES), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params['id']);
    const parsed = z.object({
      name: z.string().trim().min(2).max(160).optional(),
      price: z.number().positive().optional(),
      discountPrice: z.number().positive().nullable().optional(),
      costPrice: z.number().nonnegative().optional(),
      isFeatured: z.boolean().optional(),
      isNewArrival: z.boolean().optional(),
      isBestSeller: z.boolean().optional(),
      isActive: z.boolean().optional(),
    }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid product update.' });
      return;
    }
    const patch: Record<string, unknown> = { updatedAt: new Date() };
    if (parsed.data.name !== undefined) patch['name'] = parsed.data.name;
    if (parsed.data.price !== undefined) patch['price'] = parsed.data.price.toFixed(2);
    if (parsed.data.discountPrice !== undefined) patch['discountPrice'] = parsed.data.discountPrice ? parsed.data.discountPrice.toFixed(2) : null;
    if (parsed.data.costPrice !== undefined) patch['costPrice'] = parsed.data.costPrice.toFixed(2);
    if (parsed.data.isFeatured !== undefined) patch['isFeatured'] = parsed.data.isFeatured;
    if (parsed.data.isNewArrival !== undefined) patch['isNewArrival'] = parsed.data.isNewArrival;
    if (parsed.data.isBestSeller !== undefined) patch['isBestSeller'] = parsed.data.isBestSeller;
    if (parsed.data.isActive !== undefined) patch['isActive'] = parsed.data.isActive;

    const [updated] = await db.update(products).set(patch).where(eq(products.id, id)).returning();
    res.json({ product: updated });
  } catch (err) {
    handleError(res, err, 'Failed to update product.');
  }
});

// ================= 5. INVENTORY, STOCK ADJUSTMENTS & TRANSFERS =================
adminRouter.get('/inventory/movements', async (_req, res) => {
  try {
    const rows = await db
      .select({
        id: stockMovements.id,
        variantId: stockMovements.variantId,
        sku: productVariants.sku,
        size: productVariants.size,
        color: productVariants.color,
        productName: products.name,
        movementType: stockMovements.movementType,
        qtyDelta: stockMovements.qtyDelta,
        balanceAfter: stockMovements.balanceAfter,
        referenceType: stockMovements.referenceType,
        referenceId: stockMovements.referenceId,
        notes: stockMovements.notes,
        createdAt: stockMovements.createdAt,
      })
      .from(stockMovements)
      .innerJoin(productVariants, eq(stockMovements.variantId, productVariants.id))
      .innerJoin(products, eq(productVariants.productId, products.id))
      .orderBy(desc(stockMovements.createdAt))
      .limit(120);
    res.json({ movements: rows });
  } catch (err) {
    handleError(res, err, 'Failed to load stock movements.');
  }
});

adminRouter.post(
  '/inventory/adjust',
  requireRole(['SUPER_ADMIN', 'STORE_ADMIN', 'MANAGER', 'INVENTORY_STAFF']),
  async (req: AuthRequest, res) => {
    try {
      const parsed = z.object({
        variantId: z.number().int().positive(),
        qtyDelta: z.number().int().refine((v) => v !== 0, 'Adjustment cannot be zero.'),
        movementType: z.enum(['ADJUSTMENT', 'DAMAGED', 'PURCHASE_IN', 'RETURN_RESTOCK']).default('ADJUSTMENT'),
        notes: z.string().trim().min(2).max(300),
      }).safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid stock adjustment.' });
        return;
      }

      const result = await db.transaction(async (tx) => {
        const [v] = await tx.select().from(productVariants).where(eq(productVariants.id, parsed.data.variantId)).limit(1);
        if (!v) throw new Error('APP:Variant not found.');
        const nextQty = Math.max(0, v.stockQty + parsed.data.qtyDelta);
        const [upd] = await tx
          .update(productVariants)
          .set({ stockQty: nextQty })
          .where(eq(productVariants.id, v.id))
          .returning();
        await tx.insert(stockMovements).values({
          variantId: v.id,
          movementType: parsed.data.movementType,
          qtyDelta: nextQty - v.stockQty,
          balanceAfter: nextQty,
          referenceType: 'MANUAL_ADJUST',
          notes: parsed.data.notes,
          createdByUserId: req.dbUser!.id,
        });
        return upd;
      });

      await logAudit({
        actorUserId: req.dbUser!.id,
        actorEmail: req.dbUser!.email,
        action: 'STOCK_ADJUSTED',
        entityType: 'VARIANT',
        entityId: result.id,
        details: parsed.data,
      });
      res.json({ variant: result });
    } catch (err) {
      handleError(res, err, 'Failed to adjust stock.');
    }
  }
);

adminRouter.post(
  '/inventory/transfer',
  requireRole(['SUPER_ADMIN', 'STORE_ADMIN', 'MANAGER', 'INVENTORY_STAFF']),
  async (req: AuthRequest, res) => {
    try {
      const parsed = z.object({
        fromBranchId: z.number().int().positive(),
        toBranchId: z.number().int().positive(),
        variantId: z.number().int().positive(),
        quantity: z.number().int().positive(),
        notes: z.string().max(250).optional(),
      }).safeParse(req.body);
      if (!parsed.success || parsed.data.fromBranchId === parsed.data.toBranchId) {
        res.status(400).json({ error: 'Select two distinct branches and a valid quantity.' });
        return;
      }

      const d = parsed.data;
      const transfer = await db.transaction(async (tx) => {
        const [fromRow] = await tx
          .select()
          .from(branchStock)
          .where(and(eq(branchStock.branchId, d.fromBranchId), eq(branchStock.variantId, d.variantId)))
          .limit(1);
        if (!fromRow || fromRow.stockQty < d.quantity) {
          throw new Error('APP:Insufficient stock at source branch.');
        }

        await tx
          .update(branchStock)
          .set({ stockQty: sql`${branchStock.stockQty} - ${d.quantity}`, updatedAt: new Date() })
          .where(eq(branchStock.id, fromRow.id));

        await tx
          .insert(branchStock)
          .values({ branchId: d.toBranchId, variantId: d.variantId, stockQty: d.quantity })
          .onConflictDoUpdate({
            target: [branchStock.branchId, branchStock.variantId],
            set: { stockQty: sql`${branchStock.stockQty} + ${d.quantity}`, updatedAt: new Date() },
          });

        const [tr] = await tx
          .insert(stockTransfers)
          .values({
            transferNumber: `TR-${Date.now().toString().slice(-6)}`,
            fromBranchId: d.fromBranchId,
            toBranchId: d.toBranchId,
            variantId: d.variantId,
            quantity: d.quantity,
            notes: d.notes ?? 'Inter-branch stock transfer',
            createdByUserId: req.dbUser!.id,
          })
          .returning();

        return tr;
      });

      res.status(201).json({ transfer });
    } catch (err) {
      handleError(res, err, 'Failed to transfer stock.');
    }
  }
);

adminRouter.get('/inventory/branch-stock', async (_req, res) => {
  try {
    const rows = await db
      .select({
        id: branchStock.id,
        branchId: branchStock.branchId,
        branchName: branches.name,
        variantId: branchStock.variantId,
        sku: productVariants.sku,
        size: productVariants.size,
        color: productVariants.color,
        productName: products.name,
        stockQty: branchStock.stockQty,
      })
      .from(branchStock)
      .innerJoin(branches, eq(branchStock.branchId, branches.id))
      .innerJoin(productVariants, eq(branchStock.variantId, productVariants.id))
      .innerJoin(products, eq(productVariants.productId, products.id))
      .orderBy(asc(products.name));
    res.json({ branchStock: rows });
  } catch (err) {
    handleError(res, err, 'Failed to load branch stock.');
  }
});

// ================= 6. CUSTOMERS & CRM =================
adminRouter.get('/customers', async (_req, res) => {
  try {
    const rows = await db.select().from(customers).orderBy(desc(customers.totalSpent), desc(customers.createdAt));
    res.json({ customers: rows });
  } catch (err) {
    handleError(res, err, 'Failed to load customers.');
  }
});

adminRouter.post(
  '/customers',
  requireRole(['SUPER_ADMIN', 'STORE_ADMIN', 'MANAGER', 'CASHIER']),
  async (req, res) => {
    try {
      const parsed = z.object({
        name: z.string().trim().min(2).max(120),
        phone: z.string().trim().min(8).max(25),
        email: z.string().trim().email().optional().or(z.literal('')),
        gstin: z.string().trim().max(20).optional().or(z.literal('')),
        address: z.string().trim().max(250).optional(),
        city: z.string().trim().max(80).optional(),
        state: z.string().trim().max(80).default('Karnataka'),
        stateCode: z.string().trim().max(4).default('29'),
        birthday: z.string().trim().max(20).optional(),
        anniversary: z.string().trim().max(20).optional(),
        notes: z.string().trim().max(400).optional(),
      }).safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid customer details.' });
        return;
      }
      const [created] = await db
        .insert(customers)
        .values({ ...parsed.data, email: parsed.data.email || null, gstin: parsed.data.gstin || null })
        .returning();
      res.status(201).json({ customer: created });
    } catch (err) {
      handleError(res, err, 'Failed to create customer.');
    }
  }
);

adminRouter.patch('/customers/:id', requireRole(ADMIN_ROLES), async (req, res) => {
  try {
    const id = Number(req.params['id']);
    const parsed = z.object({
      segment: z.enum(['NEW', 'RETURNING', 'VIP', 'INACTIVE']).optional(),
      notes: z.string().max(500).optional(),
      loyaltyDelta: z.number().int().optional(),
    }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid update.' });
      return;
    }
    const patch: Record<string, unknown> = {};
    if (parsed.data.segment) patch['segment'] = parsed.data.segment;
    if (parsed.data.notes !== undefined) patch['notes'] = parsed.data.notes;
    if (parsed.data.loyaltyDelta) {
      patch['loyaltyPoints'] = sql`GREATEST(0, ${customers.loyaltyPoints} + ${parsed.data.loyaltyDelta})`;
    }
    const [updated] = await db.update(customers).set(patch).where(eq(customers.id, id)).returning();
    res.json({ customer: updated });
  } catch (err) {
    handleError(res, err, 'Failed to update customer.');
  }
});

// ================= 7. SUPPLIERS & PURCHASES =================
adminRouter.get('/suppliers', async (_req, res) => {
  try {
    const rows = await db.select().from(suppliers).where(eq(suppliers.isActive, true)).orderBy(asc(suppliers.name));
    res.json({ suppliers: rows });
  } catch (err) {
    handleError(res, err, 'Failed to load suppliers.');
  }
});

adminRouter.post(
  '/suppliers',
  requireRole(['SUPER_ADMIN', 'STORE_ADMIN', 'MANAGER', 'INVENTORY_STAFF']),
  async (req, res) => {
    try {
      const parsed = z.object({
        name: z.string().trim().min(2).max(140),
        contactPerson: z.string().trim().max(100).optional(),
        phone: z.string().trim().min(8).max(25),
        email: z.string().trim().email().optional().or(z.literal('')),
        gstin: z.string().trim().max(20).optional(),
        address: z.string().trim().max(250).optional(),
        stateCode: z.string().trim().max(4).default('29'),
      }).safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid supplier details.' });
        return;
      }
      const [created] = await db.insert(suppliers).values({ ...parsed.data, email: parsed.data.email || null }).returning();
      res.status(201).json({ supplier: created });
    } catch (err) {
      handleError(res, err, 'Failed to add supplier.');
    }
  }
);

adminRouter.get('/purchases', async (_req, res) => {
  try {
    const rows = await db
      .select({
        id: purchases.id,
        purchaseNumber: purchases.purchaseNumber,
        supplierId: purchases.supplierId,
        supplierName: suppliers.name,
        supplierInvoiceNo: purchases.supplierInvoiceNo,
        invoiceDate: purchases.invoiceDate,
        status: purchases.status,
        subtotal: purchases.subtotal,
        taxAmount: purchases.taxAmount,
        totalAmount: purchases.totalAmount,
        paidAmount: purchases.paidAmount,
        balanceDue: purchases.balanceDue,
        notes: purchases.notes,
        createdAt: purchases.createdAt,
      })
      .from(purchases)
      .innerJoin(suppliers, eq(purchases.supplierId, suppliers.id))
      .orderBy(desc(purchases.createdAt));
    res.json({ purchases: rows });
  } catch (err) {
    handleError(res, err, 'Failed to load purchases.');
  }
});

adminRouter.post(
  '/purchases',
  requireRole(['SUPER_ADMIN', 'STORE_ADMIN', 'MANAGER', 'INVENTORY_STAFF']),
  async (req: AuthRequest, res) => {
    try {
      const parsed = z.object({
        supplierId: z.number().int().positive(),
        branchId: z.number().int().positive().optional().nullable(),
        supplierInvoiceNo: z.string().trim().max(60).optional(),
        invoiceDate: z.string().trim().min(8).max(20),
        paidAmount: z.number().nonnegative().default(0),
        notes: z.string().trim().max(300).optional(),
        items: z.array(
          z.object({
            variantId: z.number().int().positive(),
            quantity: z.number().int().positive(),
            unitCost: z.number().positive(),
            taxRate: z.number().nonnegative().default(5),
          })
        ).min(1),
      }).safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid purchase order.' });
        return;
      }

      const d = parsed.data;
      const created = await db.transaction(async (tx) => {
        const seqNum = await reserveNamedSequence(tx, 'nextPurchaseSeq');
        let subtotal = 0;
        let taxTotal = 0;
        const lineData = [];

        for (const it of d.items) {
          const [variant] = await tx.select().from(productVariants).where(eq(productVariants.id, it.variantId)).limit(1);
          if (!variant) throw new Error('APP:Variant not found.');
          const lineSub = round2(it.unitCost * it.quantity);
          const lineTax = round2(lineSub * (it.taxRate / 100));
          subtotal = round2(subtotal + lineSub);
          taxTotal = round2(taxTotal + lineTax);
          lineData.push({ variant, ...it, lineSub, lineTax, lineTotal: round2(lineSub + lineTax) });
        }

        const totalAmount = round2(subtotal + taxTotal);
        const paid = round2(Math.min(d.paidAmount, totalAmount));
        const balance = round2(totalAmount - paid);

        const [po] = await tx
          .insert(purchases)
          .values({
            purchaseNumber: `PO-${seqNum}`,
            supplierId: d.supplierId,
            branchId: d.branchId ?? null,
            supplierInvoiceNo: d.supplierInvoiceNo ?? null,
            invoiceDate: d.invoiceDate,
            status: 'RECEIVED',
            subtotal: subtotal.toFixed(2),
            taxAmount: taxTotal.toFixed(2),
            totalAmount: totalAmount.toFixed(2),
            paidAmount: paid.toFixed(2),
            balanceDue: balance.toFixed(2),
            notes: d.notes ?? null,
            createdByUserId: req.dbUser!.id,
          })
          .returning();

        for (const l of lineData) {
          await tx.insert(purchaseItems).values({
            purchaseId: po.id,
            productId: l.variant.productId,
            variantId: l.variant.id,
            quantity: l.quantity,
            unitCost: l.unitCost.toFixed(2),
            taxRate: l.taxRate.toFixed(2),
            taxAmount: l.lineTax.toFixed(2),
            lineTotal: l.lineTotal.toFixed(2),
          });
          // Automatically increment stock on receiving purchase!
          const [updV] = await tx
            .update(productVariants)
            .set({ stockQty: sql`${productVariants.stockQty} + ${l.quantity}` })
            .where(eq(productVariants.id, l.variant.id))
            .returning();
          await tx.insert(stockMovements).values({
            variantId: l.variant.id,
            branchId: d.branchId ?? null,
            movementType: 'PURCHASE_IN',
            qtyDelta: l.quantity,
            balanceAfter: updV.stockQty,
            referenceType: 'PURCHASE',
            referenceId: po.purchaseNumber,
            notes: `Goods received via ${po.purchaseNumber}`,
            createdByUserId: req.dbUser!.id,
          });
        }

        if (balance > 0) {
          await tx
            .update(suppliers)
            .set({ currentBalance: sql`${suppliers.currentBalance} + ${balance}` })
            .where(eq(suppliers.id, d.supplierId));
        }

        return po;
      });

      res.status(201).json({ purchase: created });
    } catch (err) {
      handleError(res, err, 'Failed to save purchase.');
    }
  }
);

// ================= 8. EXPENSES =================
adminRouter.get('/expenses', async (_req, res) => {
  try {
    const rows = await db.select().from(expenses).orderBy(desc(expenses.expenseDate), desc(expenses.createdAt));
    res.json({ expenses: rows });
  } catch (err) {
    handleError(res, err, 'Failed to load expenses.');
  }
});

adminRouter.post(
  '/expenses',
  requireRole(['SUPER_ADMIN', 'STORE_ADMIN', 'MANAGER', 'ACCOUNTANT']),
  async (req: AuthRequest, res) => {
    try {
      const parsed = z.object({
        branchId: z.number().int().positive().optional().nullable(),
        category: z.enum([
          'RENT',
          'ELECTRICITY',
          'SALARIES',
          'TRANSPORTATION',
          'PACKAGING',
          'MARKETING',
          'INTERNET',
          'MAINTENANCE',
          'MISCELLANEOUS',
        ]),
        title: z.string().trim().min(2).max(160),
        amount: z.number().positive(),
        expenseDate: z.string().trim().min(8).max(20),
        paymentMethod: z.string().trim().max(40).default('BANK_TRANSFER'),
        vendorName: z.string().trim().max(120).optional(),
        isRecurring: z.boolean().optional(),
        notes: z.string().trim().max(300).optional(),
      }).safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid expense details.' });
        return;
      }
      const [created] = await db
        .insert(expenses)
        .values({
          ...parsed.data,
          amount: parsed.data.amount.toFixed(2),
          isRecurring: parsed.data.isRecurring ?? false,
          createdByUserId: req.dbUser!.id,
        })
        .returning();
      res.status(201).json({ expense: created });
    } catch (err) {
      handleError(res, err, 'Failed to record expense.');
    }
  }
);

// ================= 9. RETURNS, EXCHANGES & CREDIT NOTES =================
adminRouter.get('/returns', async (_req, res) => {
  try {
    const rows = await db
      .select({
        id: returns.id,
        returnNumber: returns.returnNumber,
        creditNoteNumber: returns.creditNoteNumber,
        orderId: returns.orderId,
        orderNumber: orders.orderNumber,
        invoiceNumber: orders.invoiceNumber,
        customerName: orders.customerNameSnapshot,
        orderItemId: returns.orderItemId,
        type: returns.type,
        reason: returns.reason,
        status: returns.status,
        restockAction: returns.restockAction,
        quantity: returns.quantity,
        refundAmount: returns.refundAmount,
        refundMethod: returns.refundMethod,
        notes: returns.notes,
        createdAt: returns.createdAt,
      })
      .from(returns)
      .innerJoin(orders, eq(returns.orderId, orders.id))
      .orderBy(desc(returns.createdAt));
    res.json({ returns: rows });
  } catch (err) {
    handleError(res, err, 'Failed to load returns.');
  }
});

adminRouter.post('/returns/:id/process', requireRole(ADMIN_ROLES), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params['id']);
    const parsed = z.object({
      status: z.enum(['APPROVED', 'REJECTED', 'COMPLETED']),
      restockAction: z.enum(['RESTOCK', 'DAMAGED', 'PENDING']).default('RESTOCK'),
      refundAmount: z.number().nonnegative().optional(),
      notes: z.string().max(300).optional(),
    }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid return action.' });
      return;
    }

    const updated = await db.transaction(async (tx) => {
      const [ret] = await tx.select().from(returns).where(eq(returns.id, id)).limit(1);
      if (!ret) throw new Error('APP:Return record not found.');
      const cn = parsed.data.status === 'COMPLETED' ? (ret.creditNoteNumber ?? `CN-${ret.returnNumber.replace('RET-', '')}`) : ret.creditNoteNumber;

      const [row] = await tx
        .update(returns)
        .set({
          status: parsed.data.status,
          restockAction: parsed.data.restockAction,
          creditNoteNumber: cn,
          refundAmount: parsed.data.refundAmount !== undefined ? parsed.data.refundAmount.toFixed(2) : ret.refundAmount,
          notes: parsed.data.notes ?? ret.notes,
          processedByUserId: req.dbUser!.id,
          updatedAt: new Date(),
        })
        .where(eq(returns.id, id))
        .returning();

      if (parsed.data.status === 'COMPLETED' && parsed.data.restockAction === 'RESTOCK') {
        const ordItems = await tx.select().from(orderItems).where(eq(orderItems.orderId, ret.orderId)).limit(1);
        if (ordItems[0]) {
          const [updV] = await tx
            .update(productVariants)
            .set({ stockQty: sql`${productVariants.stockQty} + ${ret.quantity}` })
            .where(eq(productVariants.id, ordItems[0].variantId))
            .returning();
          if (updV) {
            await tx.insert(stockMovements).values({
              variantId: ordItems[0].variantId,
              movementType: 'RETURN_RESTOCK',
              qtyDelta: ret.quantity,
              balanceAfter: updV.stockQty,
              referenceType: 'CREDIT_NOTE',
              referenceId: cn ?? ret.returnNumber,
              notes: `Restocked from return ${ret.returnNumber}`,
              createdByUserId: req.dbUser!.id,
            });
          }
        }
        await tx
          .update(orders)
          .set({ status: 'REFUNDED', paymentStatus: 'REFUNDED', updatedAt: new Date() })
          .where(eq(orders.id, ret.orderId));
      }
      return row;
    });

    await logAudit({
      actorUserId: req.dbUser!.id,
      actorEmail: req.dbUser!.email,
      action: 'RETURN_PROCESSED',
      entityType: 'RETURN',
      entityId: id,
      details: { status: parsed.data.status, creditNote: updated.creditNoteNumber },
    });

    res.json({ returnRecord: updated });
  } catch (err) {
    handleError(res, err, 'Failed to process return.');
  }
});

// ================= 10. COUPONS, EMPLOYEES, SETTINGS, BRANCHES, USERS, AUDIT =================
adminRouter.get('/coupons', async (_req, res) => {
  try {
    const rows = await db.select().from(coupons).orderBy(desc(coupons.createdAt));
    res.json({ coupons: rows });
  } catch (err) {
    handleError(res, err, 'Failed to load coupons.');
  }
});

adminRouter.post('/coupons', requireRole(ADMIN_ROLES), async (req, res) => {
  try {
    const parsed = z.object({
      code: z.string().trim().min(3).max(30),
      description: z.string().trim().min(3).max(200),
      discountType: z.enum(['PERCENT', 'FLAT']),
      discountValue: z.number().positive(),
      minOrderAmount: z.number().nonnegative().default(0),
      maxDiscount: z.number().positive().nullable().optional(),
      usageLimit: z.number().int().positive().default(500),
      validFrom: z.string().min(8),
      validUntil: z.string().min(8),
    }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid coupon.' });
      return;
    }
    const [created] = await db
      .insert(coupons)
      .values({
        ...parsed.data,
        code: parsed.data.code.toUpperCase(),
        discountValue: parsed.data.discountValue.toFixed(2),
        minOrderAmount: parsed.data.minOrderAmount.toFixed(2),
        maxDiscount: parsed.data.maxDiscount ? parsed.data.maxDiscount.toFixed(2) : null,
      })
      .returning();
    res.status(201).json({ coupon: created });
  } catch (err) {
    handleError(res, err, 'Failed to create coupon.');
  }
});

adminRouter.get('/employees', async (_req, res) => {
  try {
    const rows = await db.select().from(employees).orderBy(asc(employees.fullName));
    res.json({ employees: rows });
  } catch (err) {
    handleError(res, err, 'Failed to load employees.');
  }
});

adminRouter.post('/employees', requireRole(ADMIN_ROLES), async (req, res) => {
  try {
    const parsed = z.object({
      branchId: z.number().int().positive().nullable().optional(),
      fullName: z.string().trim().min(2).max(120),
      phone: z.string().trim().min(8).max(25),
      email: z.string().trim().email().optional().or(z.literal('')),
      roleTitle: z.string().trim().min(2).max(80),
      salaryMonthly: z.number().nonnegative(),
      joiningDate: z.string().min(8),
    }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid employee details.' });
      return;
    }
    const [created] = await db
      .insert(employees)
      .values({
        ...parsed.data,
        email: parsed.data.email || null,
        employeeCode: `EMP-${Date.now().toString().slice(-4)}`,
        salaryMonthly: parsed.data.salaryMonthly.toFixed(2),
      })
      .returning();
    res.status(201).json({ employee: created });
  } catch (err) {
    handleError(res, err, 'Failed to add employee.');
  }
});

adminRouter.patch('/employees/:id/attendance', requireRole(ADMIN_ROLES), async (req, res) => {
  try {
    const parsed = z.object({ attendanceStatus: z.enum(['PRESENT', 'ABSENT', 'ON_LEAVE']) }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid attendance status.' });
      return;
    }
    const [upd] = await db
      .update(employees)
      .set({ attendanceStatus: parsed.data.attendanceStatus })
      .where(eq(employees.id, Number(req.params['id'])))
      .returning();
    res.json({ employee: upd });
  } catch (err) {
    handleError(res, err, 'Failed to update attendance.');
  }
});

adminRouter.get('/settings', async (_req, res) => {
  try {
    const [settings, rates, branchList] = await Promise.all([
      getSettingsRow(),
      db.select().from(taxRates).orderBy(asc(taxRates.rate)),
      db.select().from(branches).orderBy(desc(branches.isPrimary), asc(branches.id)),
    ]);
    res.json({ settings, taxRates: rates, branches: branchList });
  } catch (err) {
    handleError(res, err, 'Failed to load settings.');
  }
});

adminRouter.patch('/settings', requireRole(['SUPER_ADMIN', 'STORE_ADMIN']), async (req: AuthRequest, res) => {
  try {
    const parsed = z.object({
      boutiqueName: z.string().trim().min(2).max(120).optional(),
      tagline: z.string().trim().max(200).optional(),
      address: z.string().trim().max(250).optional(),
      city: z.string().trim().max(80).optional(),
      state: z.string().trim().max(80).optional(),
      stateCode: z.string().trim().max(4).optional(),
      pincode: z.string().trim().max(12).optional(),
      phone: z.string().trim().max(30).optional(),
      email: z.string().trim().email().optional(),
      gstin: z.string().trim().max(25).optional(),
      invoicePrefix: z.string().trim().min(1).max(10).optional(),
      enableGstBilling: z.boolean().optional(),
      shippingCharge: z.number().nonnegative().optional(),
      freeShippingAbove: z.number().nonnegative().optional(),
      termsText: z.string().trim().max(1000).optional(),
      storeTimings: z.string().trim().max(120).optional(),
    }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid settings.' });
      return;
    }
    const existing = await getSettingsRow();
    const patch: Record<string, unknown> = { updatedAt: new Date() };
    for (const [k, v] of Object.entries(parsed.data)) {
      if (v === undefined) continue;
      if (k === 'shippingCharge' || k === 'freeShippingAbove') patch[k] = Number(v).toFixed(2);
      else patch[k] = v;
    }
    const [updated] = await db.update(storeSettings).set(patch).where(eq(storeSettings.id, existing.id)).returning();
    await logAudit({
      actorUserId: req.dbUser!.id,
      actorEmail: req.dbUser!.email,
      action: 'SETTINGS_UPDATED',
      entityType: 'SETTINGS',
      entityId: existing.id,
    });
    res.json({ settings: updated });
  } catch (err) {
    handleError(res, err, 'Failed to save settings.');
  }
});

adminRouter.post('/tax-rates', requireRole(['SUPER_ADMIN', 'STORE_ADMIN']), async (req, res) => {
  try {
    const parsed = z.object({
      name: z.string().trim().min(2).max(80),
      rate: z.number().min(0).max(50),
      hsnCode: z.string().trim().min(2).max(12),
      description: z.string().trim().max(200).optional(),
    }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid tax slab.' });
      return;
    }
    const [created] = await db
      .insert(taxRates)
      .values({ ...parsed.data, rate: parsed.data.rate.toFixed(2) })
      .returning();
    res.status(201).json({ taxRate: created });
  } catch (err) {
    handleError(res, err, 'Failed to add tax slab.');
  }
});

adminRouter.post('/branches', requireRole(['SUPER_ADMIN', 'STORE_ADMIN']), async (req, res) => {
  try {
    const parsed = z.object({
      code: z.string().trim().min(2).max(20),
      name: z.string().trim().min(2).max(120),
      address: z.string().trim().min(3).max(250),
      city: z.string().trim().min(2).max(80),
      state: z.string().trim().min(2).max(80),
      stateCode: z.string().trim().max(4).default('29'),
      pincode: z.string().trim().max(12).default('560038'),
      phone: z.string().trim().min(8).max(25),
      gstin: z.string().trim().max(25).optional(),
    }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid branch details.' });
      return;
    }
    const [created] = await db.insert(branches).values({ ...parsed.data, code: parsed.data.code.toUpperCase() }).returning();
    res.status(201).json({ branch: created });
  } catch (err) {
    handleError(res, err, 'Failed to add branch.');
  }
});

adminRouter.get('/users', requireRole(['SUPER_ADMIN', 'STORE_ADMIN']), async (_req, res) => {
  try {
    const rows = await db
      .select({
        id: users.id,
        email: users.email,
        fullName: users.fullName,
        phone: users.phone,
        role: users.role,
        branchId: users.branchId,
        isActive: users.isActive,
        createdAt: users.createdAt,
      })
      .from(users)
      .orderBy(desc(users.createdAt));
    res.json({ users: rows });
  } catch (err) {
    handleError(res, err, 'Failed to load users.');
  }
});

adminRouter.patch('/users/:id/role', requireRole(['SUPER_ADMIN']), async (req: AuthRequest, res) => {
  try {
    const parsed = z.object({
      role: z.enum([
        'SUPER_ADMIN',
        'STORE_ADMIN',
        'MANAGER',
        'CASHIER',
        'INVENTORY_STAFF',
        'ACCOUNTANT',
        'CUSTOMER',
      ]),
    }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid role.' });
      return;
    }
    const [updated] = await db
      .update(users)
      .set({ role: parsed.data.role, updatedAt: new Date() })
      .where(eq(users.id, Number(req.params['id'])))
      .returning();
    await logAudit({
      actorUserId: req.dbUser!.id,
      actorEmail: req.dbUser!.email,
      action: 'USER_ROLE_CHANGED',
      entityType: 'USER',
      entityId: updated.id,
      details: { role: parsed.data.role },
    });
    res.json({ user: updated });
  } catch (err) {
    handleError(res, err, 'Failed to update role.');
  }
});

adminRouter.get('/audit-logs', requireRole(['SUPER_ADMIN', 'STORE_ADMIN', 'ACCOUNTANT']), async (_req, res) => {
  try {
    const rows = await db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(150);
    res.json({ logs: rows });
  } catch (err) {
    handleError(res, err, 'Failed to load audit logs.');
  }
});
