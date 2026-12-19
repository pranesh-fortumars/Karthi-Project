import type { Response } from 'express';
import { eq, sql } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { auditLogs, storeSettings } from '../db/schema.ts';

export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function handleError(res: Response, err: unknown, fallback = 'An unexpected error occurred.'): void {
  console.error('[API Error]', err);
  if (err && typeof err === 'object' && 'code' in err) {
    const code = String((err as { code?: unknown }).code);
    if (code === '23505') {
      res.status(409).json({ error: 'A record with this unique value already exists.' });
      return;
    }
    if (code === '23503') {
      res.status(400).json({ error: 'Referenced record was not found or is still in use.' });
      return;
    }
  }
  const msg = err instanceof Error && err.message.startsWith('APP:')
    ? err.message.slice(4)
    : fallback;
  const status = err instanceof Error && err.message.startsWith('APP:') ? 400 : 500;
  res.status(status).json({ error: msg });
}

export async function logAudit(params: {
  actorUserId?: number | null;
  actorEmail?: string | null;
  action: string;
  entityType: string;
  entityId?: string | number | null;
  details?: Record<string, unknown>;
}): Promise<void> {
  try {
    await db.insert(auditLogs).values({
      actorUserId: params.actorUserId ?? null,
      actorEmail: params.actorEmail ?? null,
      action: params.action,
      entityType: params.entityType,
      entityId: params.entityId != null ? String(params.entityId) : null,
      detailsJson: params.details ?? {},
    });
  } catch (err) {
    console.error('Failed to write audit log:', err);
  }
}

export async function getSettingsRow() {
  const rows = await db.select().from(storeSettings).limit(1);
  if (rows.length === 0) {
    const [created] = await db.insert(storeSettings).values({}).returning();
    return created;
  }
  return rows[0];
}

export async function reserveSequences(tx: typeof db | any) {
  const [updated] = await tx
    .update(storeSettings)
    .set({
      nextInvoiceSeq: sql`${storeSettings.nextInvoiceSeq} + 1`,
      nextOrderSeq: sql`${storeSettings.nextOrderSeq} + 1`,
    })
    .returning();
  if (!updated) {
    const [created] = await tx.insert(storeSettings).values({}).returning();
    return {
      prefix: created.invoicePrefix,
      invoiceNumber: `${created.invoicePrefix}-${created.nextInvoiceSeq}`,
      orderNumber: `ORD-${created.nextOrderSeq}`,
      storeStateCode: created.stateCode,
      shippingCharge: Number(created.shippingCharge),
      freeShippingAbove: Number(created.freeShippingAbove),
    };
  }
  return {
    prefix: updated.invoicePrefix,
    invoiceNumber: `${updated.invoicePrefix}-${updated.nextInvoiceSeq - 1}`,
    orderNumber: `ORD-${updated.nextOrderSeq - 1}`,
    storeStateCode: updated.stateCode,
    shippingCharge: Number(updated.shippingCharge),
    freeShippingAbove: Number(updated.freeShippingAbove),
  };
}

export async function reserveNamedSequence(
  tx: typeof db | any,
  field: 'nextPurchaseSeq' | 'nextReturnSeq'
): Promise<number> {
  if (field === 'nextPurchaseSeq') {
    const [updated] = await tx
      .update(storeSettings)
      .set({ nextPurchaseSeq: sql`${storeSettings.nextPurchaseSeq} + 1` })
      .returning();
    return (updated?.nextPurchaseSeq ?? 2002) - 1;
  }
  const [updated] = await tx
    .update(storeSettings)
    .set({ nextReturnSeq: sql`${storeSettings.nextReturnSeq} + 1` })
    .returning();
  return (updated?.nextReturnSeq ?? 3002) - 1;
}

export function computeLineTax(params: {
  unitPrice: number;
  quantity: number;
  discountAmount: number;
  taxRate: number;
  isGstInvoice: boolean;
  isInterstate: boolean;
}) {
  const gross = round2(params.unitPrice * params.quantity);
  const disc = round2(Math.min(Math.max(0, params.discountAmount), gross));
  const taxableValue = round2(gross - disc);
  const effectiveRate = params.isGstInvoice ? Math.max(0, params.taxRate) : 0;
  const taxTotal = round2(taxableValue * (effectiveRate / 100));
  const cgstAmount = params.isInterstate ? 0 : round2(taxTotal / 2);
  const sgstAmount = params.isInterstate ? 0 : round2(taxTotal - cgstAmount);
  const igstAmount = params.isInterstate ? taxTotal : 0;
  const lineTotal = round2(taxableValue + taxTotal);
  return {
    gross,
    discountAmount: disc,
    taxableValue,
    effectiveRate,
    taxTotal,
    cgstAmount,
    sgstAmount,
    igstAmount,
    lineTotal,
  };
}

export async function updateCustomerSegment(tx: typeof db | any, customerId: number) {
  const rows = await tx.select().from(await import('../db/schema.ts').then((m) => m.customers)).where(eq((await import('../db/schema.ts')).customers.id, customerId)).limit(1);
  if (rows.length === 0) return;
  const c = rows[0];
  const spent = Number(c.totalSpent);
  const ordersCount = Number(c.totalOrders);
  const segment = spent >= 50000 || ordersCount >= 4 ? 'VIP' : ordersCount >= 2 ? 'RETURNING' : 'NEW';
  const schema = await import('../db/schema.ts');
  await tx.update(schema.customers).set({ segment }).where(eq(schema.customers.id, customerId));
}
