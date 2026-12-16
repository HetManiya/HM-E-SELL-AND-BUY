import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { GoogleGenAI } from '@google/genai';

const PORT = Number(process.env.PORT || 3000);
const isProd = process.env.NODE_ENV === 'production';

const app = express();
app.set('trust proxy', 1);

// Preserve raw body for Razorpay webhook signature verification
app.use(
  express.json({
    limit: '8mb',
    verify: (req, _res, buf) => {
      (req as express.Request & { rawBody?: Buffer }).rawBody = buf;
    },
  })
);

// Baseline security headers compatible with iframe preview
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// Simple sliding-window rate limiter in memory
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
function rateLimit(keyPrefix: string, maxRequests: number, windowMs: number) {
  return (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const ip = req.ip || 'unknown';
    const key = `${keyPrefix}:${ip}`;
    const now = Date.now();
    const bucket = rateBuckets.get(key);
    if (!bucket || now > bucket.resetAt) {
      rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }
    if (bucket.count >= maxRequests) {
      return res.status(429).json({ error: 'Too many requests. Please try again shortly.' });
    }
    bucket.count += 1;
    return next();
  };
}

// Gemini client (server-only)
function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY is not configured in environment secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

// In-memory OTP challenge store (stores only salted HMAC hash, never plaintext)
const otpSecret = process.env.OTP_SIGNING_SECRET || crypto.randomBytes(32).toString('hex');
const otpStore = new Map<string, { hash: string; expiresAt: number; attempts: number; lockedUntil: number }>();

function hashOtp(target: string, code: string): string {
  return crypto.createHmac('sha256', otpSecret).update(`${target}:${code}`).digest('hex');
}

// -----------------------------------------------------------------------------
// Health & Capability Discovery
// -----------------------------------------------------------------------------
app.get('/api/health', (_req, res) => {
  const geminiReady = Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY');
  const razorpayReady = Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);
  const smsReady = Boolean(process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_FROM_NUMBER);
  res.json({
    ok: true,
    capabilities: {
      ai: geminiReady,
      razorpay: razorpayReady,
      sms: smsReady,
    },
  });
});

// -----------------------------------------------------------------------------
// Mobile OTP Verification (Real Twilio Dispatch When Configured)
// -----------------------------------------------------------------------------
app.post('/api/auth/otp/send', rateLimit('otp-send', 5, 60_000), async (req, res) => {
  const mobile = typeof req.body?.mobile === 'string' ? req.body.mobile.trim() : '';
  if (!/^\+?[0-9]{10,14}$/.test(mobile)) {
    return res.status(400).json({ error: 'Enter a valid 10-to-14 digit mobile number.' });
  }

  const existing = otpStore.get(mobile);
  if (existing && Date.now() < existing.lockedUntil) {
    return res.status(429).json({ error: 'Too many failed attempts. Try again in 15 minutes.' });
  }

  const sid = process.env.TWILIO_ACCOUNT_SID;
  const token = process.env.TWILIO_AUTH_TOKEN;
  const from = process.env.TWILIO_FROM_NUMBER;

  if (!sid || !token || !from) {
    return res.status(503).json({
      configured: false,
      error: 'SMS OTP gateway requires TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, and TWILIO_FROM_NUMBER in environment secrets.',
    });
  }

  const otp = String(crypto.randomInt(100000, 999999));
  const normalized = mobile.startsWith('+') ? mobile : `+91${mobile}`;

  try {
    const authHeader = Buffer.from(`${sid}:${token}`).toString('base64');
    const body = new URLSearchParams({
      To: normalized,
      From: from,
      Body: `Your HM Marketplace verification code is ${otp}. Valid for 5 minutes.`,
    });

    const twilioRes = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${authHeader}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: body.toString(),
    });

    if (!twilioRes.ok) {
      const errText = await twilioRes.text();
      return res.status(502).json({ error: `SMS dispatch failed: ${errText.slice(0, 140)}` });
    }

    otpStore.set(mobile, {
      hash: hashOtp(mobile, otp),
      expiresAt: Date.now() + 5 * 60_000,
      attempts: 0,
      lockedUntil: 0,
    });

    return res.json({ sent: true, message: 'Verification OTP sent to your mobile number.' });
  } catch (err) {
    return res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to send OTP.' });
  }
});

app.post('/api/auth/otp/verify', rateLimit('otp-verify', 10, 60_000), (req, res) => {
  const mobile = typeof req.body?.mobile === 'string' ? req.body.mobile.trim() : '';
  const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';

  const entry = otpStore.get(mobile);
  if (!entry) {
    return res.status(400).json({ error: 'No active OTP challenge found for this number.' });
  }
  if (Date.now() < entry.lockedUntil) {
    return res.status(429).json({ error: 'Verification temporarily locked due to repeated invalid codes.' });
  }
  if (Date.now() > entry.expiresAt) {
    otpStore.delete(mobile);
    return res.status(400).json({ error: 'OTP expired. Request a new code.' });
  }

  const candidateHash = hashOtp(mobile, code);
  const valid =
    candidateHash.length === entry.hash.length &&
    crypto.timingSafeEqual(Buffer.from(candidateHash), Buffer.from(entry.hash));

  if (!valid) {
    entry.attempts += 1;
    if (entry.attempts >= 5) {
      entry.lockedUntil = Date.now() + 15 * 60_000;
    }
    return res.status(400).json({ error: 'Incorrect verification code.' });
  }

  otpStore.delete(mobile);
  return res.json({ verified: true });
});

// -----------------------------------------------------------------------------
// Razorpay Payment Order Creation, HMAC Verification & Webhooks
// -----------------------------------------------------------------------------
app.post('/api/payments/create-order', rateLimit('pay-create', 20, 60_000), async (req, res) => {
  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  const amountInr = Number(req.body?.amountInr);
  const receipt = typeof req.body?.receipt === 'string' ? req.body.receipt.slice(0, 40) : `hm_${Date.now()}`;

  if (!Number.isFinite(amountInr) || amountInr <= 0) {
    return res.status(400).json({ error: 'Invalid order amount.' });
  }

  if (!keyId || !keySecret) {
    return res.status(503).json({
      configured: false,
      error: 'Online payment gateway requires RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in environment secrets. You may complete checkout with Cash on Delivery (COD) or configure Razorpay secrets.',
      missingEnv: ['RAZORPAY_KEY_ID', 'RAZORPAY_KEY_SECRET'],
    });
  }

  try {
    const auth = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
    const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${auth}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: Math.round(amountInr * 100),
        currency: 'INR',
        receipt,
        payment_capture: 1,
      }),
    });

    const data = (await rzpRes.json()) as Record<string, unknown>;
    if (!rzpRes.ok) {
      return res.status(rzpRes.status).json({ error: 'Razorpay order creation failed.', details: data });
    }

    return res.json({
      orderId: data.id,
      amount: data.amount,
      currency: data.currency,
      keyId,
    });
  } catch (err) {
    return res.status(500).json({ error: err instanceof Error ? err.message : 'Payment gateway error.' });
  }
});

app.post('/api/payments/verify', rateLimit('pay-verify', 20, 60_000), (req, res) => {
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (!keySecret) {
    return res.status(503).json({ error: 'RAZORPAY_KEY_SECRET is not configured.' });
  }

  const orderId = typeof req.body?.razorpay_order_id === 'string' ? req.body.razorpay_order_id : '';
  const paymentId = typeof req.body?.razorpay_payment_id === 'string' ? req.body.razorpay_payment_id : '';
  const signature = typeof req.body?.razorpay_signature === 'string' ? req.body.razorpay_signature : '';

  if (!orderId || !paymentId || !signature) {
    return res.status(400).json({ error: 'Missing Razorpay verification parameters.' });
  }

  const expected = crypto.createHmac('sha256', keySecret).update(`${orderId}|${paymentId}`).digest('hex');
  const verified =
    expected.length === signature.length &&
    crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(signature));

  if (!verified) {
    return res.status(400).json({ verified: false, error: 'Payment signature verification failed.' });
  }

  return res.json({ verified: true, paymentRef: paymentId });
});

app.post('/api/payments/webhook', (req, res) => {
  const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!webhookSecret) {
    return res.status(503).json({ error: 'RAZORPAY_WEBHOOK_SECRET is not configured.' });
  }
  const sig = req.headers['x-razorpay-signature'];
  const rawBody = (req as express.Request & { rawBody?: Buffer }).rawBody;
  if (typeof sig !== 'string' || !rawBody) {
    return res.status(400).json({ error: 'Missing webhook signature or payload.' });
  }
  const expected = crypto.createHmac('sha256', webhookSecret).update(rawBody).digest('hex');
  const ok = expected.length === sig.length && crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(sig));
  if (!ok) {
    return res.status(401).json({ error: 'Invalid webhook signature.' });
  }
  return res.json({ received: true, event: req.body?.event || 'unknown' });
});

app.post('/api/payments/cod-validate', rateLimit('cod-validate', 20, 60_000), (req, res) => {
  const amountInr = Number(req.body?.amountInr);
  const pincode = typeof req.body?.pincode === 'string' ? req.body.pincode.trim() : '';

  if (!Number.isFinite(amountInr) || amountInr <= 0 || amountInr > 50000) {
    return res.status(400).json({ eligible: false, error: 'Cash on Delivery is available for orders up to ₹50,000.' });
  }
  if (!/^[1-9][0-9]{5}$/.test(pincode)) {
    return res.status(400).json({ eligible: false, error: 'Enter a valid 6-digit Indian PIN code.' });
  }

  const codReference = `COD-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
  return res.json({ eligible: true, paymentRef: codReference });
});

// -----------------------------------------------------------------------------
// Pincode Serviceability & Delivery Estimator
// -----------------------------------------------------------------------------
const PIN_ZONE_MAP: Record<string, { region: string; standardDays: string; expressEligible: boolean; sameDayPrefixes: string[] }> = {
  '1': { region: 'Delhi NCR & North India', standardDays: '2-3 days', expressEligible: true, sameDayPrefixes: ['110', '122', '201'] },
  '2': { region: 'Uttar Pradesh & Uttarakhand', standardDays: '3-4 days', expressEligible: true, sameDayPrefixes: ['226', '201'] },
  '3': { region: 'Gujarat & Rajasthan', standardDays: '2-3 days', expressEligible: true, sameDayPrefixes: ['380', '395', '302'] },
  '4': { region: 'Maharashtra, Goa & MP', standardDays: '2-3 days', expressEligible: true, sameDayPrefixes: ['400', '411', '440'] },
  '5': { region: 'Karnataka, Telangana & AP', standardDays: '2-3 days', expressEligible: true, sameDayPrefixes: ['560', '500'] },
  '6': { region: 'Tamil Nadu & Kerala', standardDays: '3-4 days', expressEligible: true, sameDayPrefixes: ['600', '682'] },
  '7': { region: 'West Bengal, Odisha & Northeast', standardDays: '3-5 days', expressEligible: true, sameDayPrefixes: ['700'] },
  '8': { region: 'Bihar & Jharkhand', standardDays: '4-5 days', expressEligible: false, sameDayPrefixes: [] },
};

app.post('/api/shipping/pincode-check', (req, res) => {
  const pincode = typeof req.body?.pincode === 'string' ? req.body.pincode.trim() : '';
  if (!/^[1-9][0-9]{5}$/.test(pincode)) {
    return res.status(400).json({ serviceable: false, error: 'Please enter a valid 6-digit Indian PIN code.' });
  }
  const zone = PIN_ZONE_MAP[pincode[0]];
  if (!zone) {
    return res.status(404).json({ serviceable: false, error: 'PIN code outside active courier zones.' });
  }
  const prefix = pincode.slice(0, 3);
  const sameDay = zone.sameDayPrefixes.includes(prefix);
  return res.json({
    serviceable: true,
    pincode,
    region: zone.region,
    standardEta: zone.standardDays,
    expressEta: zone.expressEligible ? 'Next business day' : '2-3 days',
    sameDayAvailable: sameDay,
    codAvailable: true,
    courierPartner: sameDay ? 'HM Express Air' : 'HM Surface Logistics',
  });
});

// -----------------------------------------------------------------------------
// CSV Seller Bulk Import Parser & Validator
// -----------------------------------------------------------------------------
app.post('/api/seller/parse-csv', rateLimit('csv-parse', 15, 60_000), (req, res) => {
  const csvText = typeof req.body?.csvText === 'string' ? req.body.csvText : '';
  if (!csvText.trim()) {
    return res.status(400).json({ error: 'CSV content is empty.' });
  }
  const lines = csvText.split(/\r?\n/).filter((l: string) => l.trim().length > 0);
  if (lines.length < 2) {
    return res.status(400).json({ error: 'CSV must include a header row and at least one product row.' });
  }

  const splitCsvRow = (line: string): string[] => {
    const out: string[] = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        inQuotes = !inQuotes;
      } else if (ch === ',' && !inQuotes) {
        out.push(current.trim());
        current = '';
      } else {
        current += ch;
      }
    }
    out.push(current.trim());
    return out;
  };

  const headers = splitCsvRow(lines[0]).map((h) => h.toLowerCase());
  const required = ['title', 'sku', 'brand', 'categoryid', 'sellingprice', 'originalprice', 'stock'];
  const missingCols = required.filter((col) => !headers.includes(col));
  if (missingCols.length > 0) {
    return res.status(400).json({ error: `Missing required CSV columns: ${missingCols.join(', ')}` });
  }

  const parsed: Record<string, unknown>[] = [];
  const errors: string[] = [];

  for (let i = 1; i < Math.min(lines.length, 101); i++) {
    const vals = splitCsvRow(lines[i]);
    const row: Record<string, string> = {};
    headers.forEach((h, idx) => {
      row[h] = vals[idx] || '';
    });

    const sellingPrice = Number(row.sellingprice);
    const originalPrice = Number(row.originalprice);
    const stock = Number(row.stock);

    if (!row.title || !row.sku || !row.brand || !row.categoryid || !Number.isFinite(sellingPrice) || sellingPrice <= 0 || !Number.isFinite(originalPrice) || originalPrice < sellingPrice || !Number.isInteger(stock) || stock < 0) {
      errors.push(`Row ${i + 1}: Invalid required fields or pricing/stock values.`);
      continue;
    }

    const discountPercent = Math.round(((originalPrice - sellingPrice) / originalPrice) * 100);
    parsed.push({
      title: row.title.slice(0, 180),
      sku: row.sku.slice(0, 64),
      brand: row.brand.slice(0, 80),
      categoryId: row.categoryid.slice(0, 80),
      subcategory: (row.subcategory || '').slice(0, 80),
      description: (row.description || `${row.brand} ${row.title}`).slice(0, 2500),
      sellingPrice,
      originalPrice,
      discountPercent,
      stock,
      warranty: (row.warranty || '1 Year Manufacturer Warranty').slice(0, 140),
      returnPolicy: (row.returnpolicy || '7 Days Easy Replacement').slice(0, 140),
      hsnCode: (row.hsncode || '8517').slice(0, 16),
      gstRate: Number.isFinite(Number(row.gstrate)) ? Number(row.gstrate) : 18,
    });
  }

  return res.json({ products: parsed, errors });
});

// -----------------------------------------------------------------------------
// GST Tax Invoice Breakdown Calculator
// -----------------------------------------------------------------------------
app.post('/api/invoices/gst', (req, res) => {
  const items = Array.isArray(req.body?.items) ? req.body.items : [];
  const customerState = typeof req.body?.customerState === 'string' ? req.body.customerState.trim().toLowerCase() : '';
  const sellerState = typeof req.body?.sellerState === 'string' ? req.body.sellerState.trim().toLowerCase() : 'maharashtra';
  const intraState = customerState && customerState === sellerState;

  let taxableTotal = 0;
  let totalTax = 0;

  const lineBreakdowns = items.map((item: { title?: string; qty?: number; price?: number; gstRate?: number; hsnCode?: string }) => {
    const qty = Math.max(1, Number(item.qty || 1));
    const unitGross = Math.max(0, Number(item.price || 0));
    const gstRate = Math.min(28, Math.max(0, Number(item.gstRate ?? 18)));
    const gross = unitGross * qty;
    const taxable = Number((gross / (1 + gstRate / 100)).toFixed(2));
    const tax = Number((gross - taxable).toFixed(2));
    taxableTotal += taxable;
    totalTax += tax;

    return {
      title: item.title || 'Marketplace Item',
      hsnCode: item.hsnCode || '8517',
      qty,
      gstRate,
      taxableValue: taxable,
      cgst: intraState ? Number((tax / 2).toFixed(2)) : 0,
      sgst: intraState ? Number((tax / 2).toFixed(2)) : 0,
      igst: intraState ? 0 : tax,
      total: Number(gross.toFixed(2)),
    };
  });

  return res.json({
    taxRegime: intraState ? 'CGST + SGST (Intra-State)' : 'IGST (Inter-State)',
    taxableTotal: Number(taxableTotal.toFixed(2)),
    totalTax: Number(totalTax.toFixed(2)),
    lineBreakdowns,
  });
});

// -----------------------------------------------------------------------------
// Gemini AI Endpoints (Smart Search, Visual Search, Recommendations, Pricing)
// -----------------------------------------------------------------------------
app.post('/api/ai/smart-search', rateLimit('ai-search', 30, 60_000), async (req, res) => {
  const queryText = typeof req.body?.query === 'string' ? req.body.query.trim().slice(0, 200) : '';
  const catalog = Array.isArray(req.body?.catalog) ? req.body.catalog.slice(0, 60) : [];
  if (!queryText) {
    return res.status(400).json({ error: 'Search query is required.' });
  }

  try {
    const ai = getGeminiClient();
    const interaction = await ai.interactions.create({
      model: 'gemini-4-hydrogen',
      store: false,
      generation_config: { thinking_level: 'low' },
      system_instruction:
        'You are the HM Marketplace semantic search engine. Match user shopping intent (even with typos, price limits, or Hinglish/casual phrasing) against the provided catalog items.',
      input: `Query: "${queryText}"\nCatalog JSON: ${JSON.stringify(catalog)}`,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            correctedQuery: { type: 'string' },
            intentSummary: { type: 'string' },
            matchedProductIds: { type: 'array', items: { type: 'string' } },
            suggestedCategorySlug: { type: 'string' },
            relatedQueries: { type: 'array', items: { type: 'string' } },
          },
          required: ['correctedQuery', 'intentSummary', 'matchedProductIds', 'relatedQueries'],
        },
      },
    });

    const parsed = JSON.parse(interaction.output_text || '{}');
    return res.json(parsed);
  } catch (err) {
    return res.status(502).json({ error: err instanceof Error ? err.message : 'Smart search unavailable.' });
  }
});

app.post('/api/ai/visual-search', rateLimit('ai-visual', 15, 60_000), async (req, res) => {
  const imageBase64 = typeof req.body?.imageBase64 === 'string' ? req.body.imageBase64 : '';
  const mimeType = typeof req.body?.mimeType === 'string' ? req.body.mimeType : 'image/jpeg';
  const catalog = Array.isArray(req.body?.catalog) ? req.body.catalog.slice(0, 60) : [];

  if (!imageBase64 || !mimeType.startsWith('image/')) {
    return res.status(400).json({ error: 'Valid image data is required.' });
  }

  try {
    const ai = getGeminiClient();
    const interaction = await ai.interactions.create({
      model: 'gemini-4-hydrogen',
      store: false,
      generation_config: { thinking_level: 'low' },
      system_instruction:
        'You are the HM Marketplace visual shopping engine. Identify the product in the photo and match it to the closest items in the catalog.',
      input: [
        { type: 'image', mime_type: mimeType, data: imageBase64 },
        { type: 'text', text: `Identify this item and match against HM catalog: ${JSON.stringify(catalog)}` },
      ],
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            detectedItem: { type: 'string' },
            keywords: { type: 'array', items: { type: 'string' } },
            matchedProductIds: { type: 'array', items: { type: 'string' } },
          },
          required: ['detectedItem', 'keywords', 'matchedProductIds'],
        },
      },
    });

    return res.json(JSON.parse(interaction.output_text || '{}'));
  } catch (err) {
    return res.status(502).json({ error: err instanceof Error ? err.message : 'Visual search unavailable.' });
  }
});

app.post('/api/ai/recommendations', rateLimit('ai-rec', 25, 60_000), async (req, res) => {
  const recentIds = Array.isArray(req.body?.recentIds) ? req.body.recentIds.slice(0, 10) : [];
  const cartIds = Array.isArray(req.body?.cartIds) ? req.body.cartIds.slice(0, 10) : [];
  const catalog = Array.isArray(req.body?.catalog) ? req.body.catalog.slice(0, 60) : [];

  try {
    const ai = getGeminiClient();
    const interaction = await ai.interactions.create({
      model: 'gemini-4-hydrogen',
      store: false,
      generation_config: { thinking_level: 'low' },
      system_instruction:
        'Recommend complementary and personalized products from the HM catalog based on the shopper’s recently viewed and cart items.',
      input: `Recently viewed IDs: ${JSON.stringify(recentIds)}\nCart IDs: ${JSON.stringify(cartIds)}\nCatalog: ${JSON.stringify(catalog)}`,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            recommendedIds: { type: 'array', items: { type: 'string' } },
            bundleTitle: { type: 'string' },
            rationale: { type: 'string' },
          },
          required: ['recommendedIds', 'bundleTitle', 'rationale'],
        },
      },
    });

    return res.json(JSON.parse(interaction.output_text || '{}'));
  } catch (err) {
    return res.status(502).json({ error: err instanceof Error ? err.message : 'Recommendations unavailable.' });
  }
});

app.post('/api/ai/seller-pricing', rateLimit('ai-price', 20, 60_000), async (req, res) => {
  const title = typeof req.body?.title === 'string' ? req.body.title : '';
  const category = typeof req.body?.category === 'string' ? req.body.category : '';
  const currentPrice = Number(req.body?.currentPrice || 0);
  const mrp = Number(req.body?.mrp || 0);
  const peerPrices = Array.isArray(req.body?.peerPrices) ? req.body.peerPrices : [];

  if (!title || currentPrice <= 0) {
    return res.status(400).json({ error: 'Product title and current price are required.' });
  }

  try {
    const ai = getGeminiClient();
    const interaction = await ai.interactions.create({
      model: 'gemini-4-hydrogen',
      store: false,
      generation_config: { thinking_level: 'low' },
      system_instruction:
        'You are an Indian e-commerce pricing strategist for HM sellers. Suggest an optimal selling price in INR considering category competition and margin.',
      input: `Product: ${title}\nCategory: ${category}\nMRP: ₹${mrp}\nCurrent Price: ₹${currentPrice}\nPeer prices in category: ${JSON.stringify(peerPrices)}`,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            recommendedPrice: { type: 'number' },
            expectedConversionLift: { type: 'string' },
            strategyNote: { type: 'string' },
          },
          required: ['recommendedPrice', 'expectedConversionLift', 'strategyNote'],
        },
      },
    });

    return res.json(JSON.parse(interaction.output_text || '{}'));
  } catch (err) {
    return res.status(502).json({ error: err instanceof Error ? err.message : 'Pricing insights unavailable.' });
  }
});

// -----------------------------------------------------------------------------
// Vite Dev Middleware / Production Static Server
// -----------------------------------------------------------------------------
async function startServer() {
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`HM Marketplace server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
