import assert from 'node:assert/strict';
import { computeLineTax, round2 } from '../src/server/helpers.ts';
import { slugify } from '../src/lib/format.ts';

let passed = 0;

function test(name: string, fn: () => void | Promise<void>) {
  return Promise.resolve()
    .then(fn)
    .then(() => {
      passed += 1;
      console.log(`PASS: ${name}`);
    })
    .catch((err) => {
      console.error(`FAIL: ${name}`);
      throw err;
    });
}

async function run() {
  // Unit tests — billing, GST math & utilities
  await test('round2 rounds floating-point currency accurately', () => {
    assert.equal(round2(10.005), 10.01);
    assert.equal(round2(1234.567), 1234.57);
    assert.equal(round2(99.991), 99.99);
  });

  await test('slugify normalizes boutique product names', () => {
    assert.equal(slugify('Kashi Banarasi Silk Saree!'), 'kashi-banarasi-silk-saree');
    assert.equal(slugify('  Ivory & Gold Kurti  '), 'ivory-gold-kurti');
  });

  await test('computeLineTax calculates intra-state CGST + SGST split', () => {
    const res = computeLineTax({
      unitPrice: 1000,
      quantity: 2,
      discountAmount: 200,
      taxRate: 12,
      isGstInvoice: true,
      isInterstate: false,
    });
    assert.equal(res.gross, 2000);
    assert.equal(res.taxableValue, 1800);
    assert.equal(res.cgstAmount, 108);
    assert.equal(res.sgstAmount, 108);
    assert.equal(res.igstAmount, 0);
    assert.equal(res.taxTotal, 216);
    assert.equal(res.lineTotal, 2016);
  });

  await test('computeLineTax calculates inter-state IGST cleanly', () => {
    const res = computeLineTax({
      unitPrice: 5000,
      quantity: 1,
      discountAmount: 0,
      taxRate: 5,
      isGstInvoice: true,
      isInterstate: true,
    });
    assert.equal(res.cgstAmount, 0);
    assert.equal(res.sgstAmount, 0);
    assert.equal(res.igstAmount, 250);
    assert.equal(res.lineTotal, 5250);
  });

  await test('computeLineTax zeroes tax for non-GST retail bills', () => {
    const res = computeLineTax({
      unitPrice: 1500,
      quantity: 2,
      discountAmount: 500,
      taxRate: 12,
      isGstInvoice: false,
      isInterstate: false,
    });
    assert.equal(res.taxableValue, 2500);
    assert.equal(res.taxTotal, 0);
    assert.equal(res.effectiveRate, 0);
    assert.equal(res.lineTotal, 2500);
  });

  await test('computeLineTax caps discount at gross amount (never negative)', () => {
    const res = computeLineTax({
      unitPrice: 1000,
      quantity: 1,
      discountAmount: 2000,
      taxRate: 12,
      isGstInvoice: true,
      isInterstate: false,
    });
    assert.equal(res.discountAmount, 1000);
    assert.equal(res.taxableValue, 0);
    assert.equal(res.lineTotal, 0);
  });

  // Live API integration checks against running server on port 3000
  const baseUrl = process.env.TEST_BASE_URL ?? 'http://127.0.0.1:3000';

  await test('GET /api/health returns 200 ok', async () => {
    const res = await fetch(`${baseUrl}/api/health`);
    assert.equal(res.status, 200);
  });

  await test('GET /api/storefront/meta returns seeded categories and settings', async () => {
    const res = await fetch(`${baseUrl}/api/storefront/meta`);
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.ok(data.settings?.boutiqueName, 'Expected boutiqueName in settings');
    assert.ok(Array.isArray(data.categories) && data.categories.length > 0, 'Expected categories');
  });

  await test('GET /api/products returns active catalog with variants', async () => {
    const res = await fetch(`${baseUrl}/api/products`);
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.ok(Array.isArray(data.products) && data.products.length > 0, 'Expected seeded products');
    assert.ok(Array.isArray(data.products[0].variants), 'Expected variants array');
  });

  await test('GET /api/banners returns seeded website CMS banners', async () => {
    const res = await fetch(`${baseUrl}/api/banners`);
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.ok(Array.isArray(data.banners) && data.banners.length > 0, 'Expected seeded banners');
  });

  await test('POST /api/gift-cards/validate validates seeded GIFT5000 card', async () => {
    const res = await fetch(`${baseUrl}/api/gift-cards/validate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: 'GIFT5000' }),
    });
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.giftCard.code, 'GIFT5000');
    assert.ok(Number(data.giftCard.balance) >= 0);
  });

  await test('GET /api/admin/dashboard rejects unauthenticated requests with 401', async () => {
    const res = await fetch(`${baseUrl}/api/admin/dashboard`);
    assert.equal(res.status, 401);
  });

  console.log(`\nAll ${passed} automated tests passed.`);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
