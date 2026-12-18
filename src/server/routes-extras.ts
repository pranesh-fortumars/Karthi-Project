import { Router } from 'express';
import { desc, eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.ts';
import {
  abandonedCarts,
  branches,
  customerNotes,
  customers,
  giftCards,
  loyaltyTransactions,
  newsletterSubscribers,
  notifications,
  orders,
  payments,
  products,
  productVariants,
  purchases,
  supplierPayments,
  suppliers,
  supportTickets,
  websiteBanners,
} from '../db/schema.ts';
import { ADMIN_ROLES, optionalAuth, requireAuth, requireRole, STAFF_ROLES, type AuthRequest } from '../middleware/auth.ts';
import { handleError, logAudit, round2 } from './helpers.ts';

export const extrasRouter = Router();

// ===== PUBLIC STOREFRONT BANNERS, GIFT CARD CHECK & CART HEARTBEAT =====
extrasRouter.get('/banners', async (_req, res) => {
  try {
    const rows = await db.select().from(websiteBanners);
    res.json({ banners: rows });
  } catch (err) {
    handleError(res, err, 'Failed to load banners.');
  }
});

extrasRouter.post('/gift-cards/validate', async (req, res) => {
  try {
    const parsed = z.object({ code: z.string().trim().min(4).max(40) }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Enter a valid gift card code.' });
      return;
    }
    const [card] = await db
      .select()
      .from(giftCards)
      .where(eq(giftCards.code, parsed.data.code.toUpperCase()))
      .limit(1);
    if (!card || !card.isActive || Number(card.balance) <= 0) {
      res.status(404).json({ error: 'Gift card is invalid or has zero balance.' });
      return;
    }
    if (card.expiresOn && new Date().toISOString().slice(0, 10) > card.expiresOn) {
      res.status(400).json({ error: 'This gift card has expired.' });
      return;
    }
    res.json({
      giftCard: {
        code: card.code,
        balance: Number(card.balance),
        expiresOn: card.expiresOn,
      },
    });
  } catch (err) {
    handleError(res, err, 'Unable to validate gift card.');
  }
});

extrasRouter.post('/carts/heartbeat', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = z.object({
      sessionKey: z.string().trim().min(4).max(80),
      items: z.array(z.object({ name: z.string(), qty: z.number().int().positive(), price: z.number().nonnegative() })).max(30),
    }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid cart payload.' });
      return;
    }
    const itemCount = parsed.data.items.reduce((a, b) => a + b.qty, 0);
    const cartValue = round2(parsed.data.items.reduce((a, b) => a + b.qty * b.price, 0));
    await db
      .insert(abandonedCarts)
      .values({
        sessionKey: parsed.data.sessionKey,
        userId: req.dbUser?.id ?? null,
        customerEmail: req.dbUser?.email ?? null,
        itemCount,
        cartValue: cartValue.toFixed(2),
        itemsJson: parsed.data.items,
        recovered: itemCount === 0,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: abandonedCarts.sessionKey,
        set: {
          userId: req.dbUser?.id ?? null,
          customerEmail: req.dbUser?.email ?? null,
          itemCount,
          cartValue: cartValue.toFixed(2),
          itemsJson: parsed.data.items,
          recovered: itemCount === 0,
          updatedAt: new Date(),
        },
      });
    res.json({ ok: true });
  } catch (err) {
    handleError(res, err, 'Could not sync cart.');
  }
});

// ===== CUSTOMER PORTAL: PAYMENTS, LOYALTY HISTORY, SUPPORT TICKETS =====
extrasRouter.get('/customer/payments', requireAuth, async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select({
        id: payments.id,
        orderNumber: orders.orderNumber,
        invoiceNumber: orders.invoiceNumber,
        method: payments.method,
        amount: payments.amount,
        referenceNo: payments.referenceNo,
        status: payments.status,
        paidAt: payments.paidAt,
      })
      .from(payments)
      .innerJoin(orders, eq(payments.orderId, orders.id))
      .where(eq(orders.userId, req.dbUser!.id))
      .orderBy(desc(payments.paidAt));
    res.json({ payments: rows });
  } catch (err) {
    handleError(res, err, 'Failed to load payment history.');
  }
});

extrasRouter.get('/customer/loyalty', requireAuth, async (req: AuthRequest, res) => {
  try {
    const custRows = await db.select().from(customers).where(eq(customers.userId, req.dbUser!.id)).limit(1);
    if (custRows.length === 0) {
      res.json({ transactions: [], balance: req.dbUser!.loyaltyPoints });
      return;
    }
    const txs = await db
      .select()
      .from(loyaltyTransactions)
      .where(eq(loyaltyTransactions.customerId, custRows[0].id))
      .orderBy(desc(loyaltyTransactions.createdAt))
      .limit(50);
    res.json({ transactions: txs, balance: custRows[0].loyaltyPoints });
  } catch (err) {
    handleError(res, err, 'Failed to load loyalty history.');
  }
});

extrasRouter.get('/customer/support', requireAuth, async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(supportTickets)
      .where(eq(supportTickets.userId, req.dbUser!.id))
      .orderBy(desc(supportTickets.createdAt));
    res.json({ tickets: rows });
  } catch (err) {
    handleError(res, err, 'Failed to load support tickets.');
  }
});

extrasRouter.post('/customer/support', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = z.object({
      subject: z.string().trim().min(3).max(160),
      message: z.string().trim().min(8).max(1200),
    }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Enter a subject and detailed message.' });
      return;
    }
    const [ticket] = await db
      .insert(supportTickets)
      .values({
        ticketNumber: `TKT-${Date.now().toString().slice(-6)}`,
        userId: req.dbUser!.id,
        customerEmail: req.dbUser!.email,
        customerName: req.dbUser!.fullName,
        subject: parsed.data.subject,
        message: parsed.data.message,
      })
      .returning();
    res.status(201).json({ ticket });
  } catch (err) {
    handleError(res, err, 'Failed to submit support request.');
  }
});

// ===== ADMIN PROTECTED EXTRA MODULES =====
extrasRouter.post(
  '/admin/products/:id/variants',
  requireAuth,
  requireRole(['SUPER_ADMIN', 'STORE_ADMIN', 'MANAGER', 'INVENTORY_STAFF']),
  async (req: AuthRequest, res) => {
    try {
      const productId = Number(req.params['id']);
      const parsed = z.object({
        size: z.string().trim().min(1).max(20),
        color: z.string().trim().min(1).max(40),
        colorHex: z.string().trim().max(16).default('#D9C5A0'),
        stockQty: z.number().int().nonnegative().default(0),
        minStockLevel: z.number().int().nonnegative().default(3),
        priceOverride: z.number().positive().nullable().optional(),
      }).safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Enter valid variant details.' });
        return;
      }
      const [prod] = await db.select().from(products).where(eq(products.id, productId)).limit(1);
      if (!prod) {
        res.status(404).json({ error: 'Product not found.' });
        return;
      }
      const suffix = `${parsed.data.size.toUpperCase().replace(/\s+/g, '')}-${parsed.data.color.slice(0, 3).toUpperCase()}-${Date.now().toString().slice(-3)}`;
      const [variant] = await db
        .insert(productVariants)
        .values({
          productId,
          size: parsed.data.size,
          color: parsed.data.color,
          colorHex: parsed.data.colorHex,
          sku: `${prod.sku}-${suffix}`,
          barcode: `8901${Date.now().toString().slice(-9)}`,
          stockQty: parsed.data.stockQty,
          minStockLevel: parsed.data.minStockLevel,
          priceOverride: parsed.data.priceOverride ? parsed.data.priceOverride.toFixed(2) : null,
        })
        .returning();
      res.status(201).json({ variant });
    } catch (err) {
      handleError(res, err, 'Failed to add product variant.');
    }
  }
);

extrasRouter.get('/admin/customers/:id/details', requireAuth, requireRole(STAFF_ROLES), async (req, res) => {
  try {
    const id = Number(req.params['id']);
    const [custRows, custOrders, noteRows, loyaltyRows] = await Promise.all([
      db.select().from(customers).where(eq(customers.id, id)).limit(1),
      db.select().from(orders).where(eq(orders.customerId, id)).orderBy(desc(orders.createdAt)),
      db.select().from(customerNotes).where(eq(customerNotes.customerId, id)).orderBy(desc(customerNotes.createdAt)),
      db.select().from(loyaltyTransactions).where(eq(loyaltyTransactions.customerId, id)).orderBy(desc(loyaltyTransactions.createdAt)),
    ]);
    if (custRows.length === 0) {
      res.status(404).json({ error: 'Customer not found.' });
      return;
    }
    const spent = Number(custRows[0].totalSpent);
    const count = Math.max(1, Number(custRows[0].totalOrders));
    res.json({
      customer: custRows[0],
      avgOrderValue: round2(spent / count),
      orders: custOrders,
      notes: noteRows,
      loyaltyHistory: loyaltyRows,
    });
  } catch (err) {
    handleError(res, err, 'Failed to load customer CRM profile.');
  }
});

extrasRouter.post('/admin/customers/:id/notes', requireAuth, requireRole(STAFF_ROLES), async (req: AuthRequest, res) => {
  try {
    const customerId = Number(req.params['id']);
    const parsed = z.object({
      channel: z.enum(['NOTE', 'CALL', 'EMAIL', 'WHATSAPP', 'IN_STORE']).default('NOTE'),
      note: z.string().trim().min(2).max(600),
    }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Enter a valid note.' });
      return;
    }
    const [created] = await db
      .insert(customerNotes)
      .values({
        customerId,
        channel: parsed.data.channel,
        note: parsed.data.note,
        createdByUserId: req.dbUser!.id,
        createdByEmail: req.dbUser!.email,
      })
      .returning();
    res.status(201).json({ note: created });
  } catch (err) {
    handleError(res, err, 'Failed to add CRM note.');
  }
});

extrasRouter.post(
  '/admin/suppliers/:id/payments',
  requireAuth,
  requireRole(['SUPER_ADMIN', 'STORE_ADMIN', 'MANAGER', 'ACCOUNTANT']),
  async (req: AuthRequest, res) => {
    try {
      const supplierId = Number(req.params['id']);
      const parsed = z.object({
        purchaseId: z.number().int().positive().nullable().optional(),
        method: z.enum(['BANK_TRANSFER', 'UPI', 'CASH', 'CHEQUE']).default('BANK_TRANSFER'),
        amount: z.number().positive(),
        referenceNo: z.string().max(80).optional(),
        notes: z.string().max(300).optional(),
      }).safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Enter a valid supplier payment.' });
        return;
      }
      const result = await db.transaction(async (tx) => {
        const [sup] = await tx.select().from(suppliers).where(eq(suppliers.id, supplierId)).limit(1);
        if (!sup) throw new Error('APP:Supplier not found.');
        const amt = round2(parsed.data.amount);
        const [pay] = await tx
          .insert(supplierPayments)
          .values({
            supplierId,
            purchaseId: parsed.data.purchaseId ?? null,
            method: parsed.data.method,
            amount: amt.toFixed(2),
            referenceNo: parsed.data.referenceNo ?? null,
            notes: parsed.data.notes ?? 'Supplier payable settlement',
            paidByUserId: req.dbUser!.id,
          })
          .returning();
        const [updSup] = await tx
          .update(suppliers)
          .set({ currentBalance: sql`GREATEST(0, ${suppliers.currentBalance} - ${amt})` })
          .where(eq(suppliers.id, supplierId))
          .returning();
        if (parsed.data.purchaseId) {
          await tx
            .update(purchases)
            .set({
              paidAmount: sql`${purchases.paidAmount} + ${amt}`,
              balanceDue: sql`GREATEST(0, ${purchases.balanceDue} - ${amt})`,
            })
            .where(eq(purchases.id, parsed.data.purchaseId));
        }
        return { payment: pay, supplier: updSup };
      });
      await logAudit({
        actorUserId: req.dbUser!.id,
        actorEmail: req.dbUser!.email,
        action: 'SUPPLIER_PAYMENT_RECORDED',
        entityType: 'SUPPLIER',
        entityId: supplierId,
        details: { amount: result.payment.amount },
      });
      res.status(201).json(result);
    } catch (err) {
      handleError(res, err, 'Failed to record supplier payment.');
    }
  }
);

extrasRouter.get('/admin/gift-cards', requireAuth, requireRole(STAFF_ROLES), async (_req, res) => {
  try {
    const rows = await db.select().from(giftCards).orderBy(desc(giftCards.createdAt));
    res.json({ giftCards: rows });
  } catch (err) {
    handleError(res, err, 'Failed to load gift cards.');
  }
});

extrasRouter.post('/admin/gift-cards', requireAuth, requireRole(ADMIN_ROLES), async (req: AuthRequest, res) => {
  try {
    const parsed = z.object({
      code: z.string().trim().min(4).max(32),
      amount: z.number().positive(),
      issuedToName: z.string().trim().max(120).optional(),
      issuedToEmail: z.string().trim().email().optional().or(z.literal('')),
      expiresOn: z.string().trim().max(20).optional(),
    }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid gift card details.' });
      return;
    }
    const [card] = await db
      .insert(giftCards)
      .values({
        code: parsed.data.code.toUpperCase(),
        initialBalance: parsed.data.amount.toFixed(2),
        balance: parsed.data.amount.toFixed(2),
        issuedToName: parsed.data.issuedToName || null,
        issuedToEmail: parsed.data.issuedToEmail || null,
        expiresOn: parsed.data.expiresOn || null,
        createdByUserId: req.dbUser!.id,
      })
      .returning();
    res.status(201).json({ giftCard: card });
  } catch (err) {
    handleError(res, err, 'Failed to issue gift card.');
  }
});

extrasRouter.get('/admin/support-tickets', requireAuth, requireRole(STAFF_ROLES), async (_req, res) => {
  try {
    const rows = await db.select().from(supportTickets).orderBy(desc(supportTickets.createdAt));
    res.json({ tickets: rows });
  } catch (err) {
    handleError(res, err, 'Failed to load support tickets.');
  }
});

extrasRouter.patch('/admin/support-tickets/:id', requireAuth, requireRole(STAFF_ROLES), async (req, res) => {
  try {
    const parsed = z.object({
      status: z.enum(['OPEN', 'IN_PROGRESS', 'RESOLVED']),
      adminReply: z.string().trim().max(1000).optional(),
    }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid reply.' });
      return;
    }
    const [updated] = await db
      .update(supportTickets)
      .set({ status: parsed.data.status, adminReply: parsed.data.adminReply ?? null, updatedAt: new Date() })
      .where(eq(supportTickets.id, Number(req.params['id'])))
      .returning();
    res.json({ ticket: updated });
  } catch (err) {
    handleError(res, err, 'Failed to update ticket.');
  }
});

extrasRouter.get('/admin/website-banners', requireAuth, requireRole(ADMIN_ROLES), async (_req, res) => {
  try {
    const rows = await db.select().from(websiteBanners);
    res.json({ banners: rows });
  } catch (err) {
    handleError(res, err, 'Failed to load website banners.');
  }
});

extrasRouter.patch('/admin/website-banners', requireAuth, requireRole(ADMIN_ROLES), async (req, res) => {
  try {
    const parsed = z.object({
      slot: z.enum(['ANNOUNCEMENT', 'HERO', 'PROMO']),
      title: z.string().trim().min(2).max(200),
      subtitle: z.string().trim().max(400).optional().nullable(),
      ctaLabel: z.string().trim().max(60).optional().nullable(),
      isActive: z.boolean().default(true),
    }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid banner content.' });
      return;
    }
    const [row] = await db
      .insert(websiteBanners)
      .values({ ...parsed.data, updatedAt: new Date() })
      .onConflictDoUpdate({
        target: websiteBanners.slot,
        set: {
          title: parsed.data.title,
          subtitle: parsed.data.subtitle ?? null,
          ctaLabel: parsed.data.ctaLabel ?? null,
          isActive: parsed.data.isActive,
          updatedAt: new Date(),
        },
      })
      .returning();
    res.json({ banner: row });
  } catch (err) {
    handleError(res, err, 'Failed to update website banner.');
  }
});

extrasRouter.get('/admin/marketing/overview', requireAuth, requireRole(ADMIN_ROLES), async (_req, res) => {
  try {
    const [subs, carts, cards] = await Promise.all([
      db.select().from(newsletterSubscribers).orderBy(desc(newsletterSubscribers.createdAt)).limit(100),
      db.select().from(abandonedCarts).where(eq(abandonedCarts.recovered, false)).orderBy(desc(abandonedCarts.updatedAt)).limit(50),
      db.select().from(giftCards).orderBy(desc(giftCards.createdAt)),
    ]);
    res.json({ subscribers: subs, abandonedCarts: carts, giftCards: cards });
  } catch (err) {
    handleError(res, err, 'Failed to load marketing data.');
  }
});

extrasRouter.get('/admin/notifications', requireAuth, requireRole(STAFF_ROLES), async (_req, res) => {
  try {
    const rows = await db.select().from(notifications).orderBy(desc(notifications.createdAt)).limit(40);
    res.json({ notifications: rows });
  } catch (err) {
    handleError(res, err, 'Failed to load notifications.');
  }
});

extrasRouter.get('/admin/branches', requireAuth, requireRole(STAFF_ROLES), async (_req, res) => {
  try {
    const rows = await db.select().from(branches);
    res.json({ branches: rows });
  } catch (err) {
    handleError(res, err, 'Failed to load branches.');
  }
});
