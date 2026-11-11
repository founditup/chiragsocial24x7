import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';

import { createAuthGuard } from '../../auth.js';
import type { Config } from '../../config.js';
import { AppError } from '../../errors.js';
import { createRequestSupabase } from '../../supabase.js';
import { activePremium, loadPremiumEntitlements, userPayments, type PaymentRow } from './premium.policy.js';

const plans = {
  monthly: { amount: 49_900, price: 499, label: 'Monthly', per: '/month' },
  lifetime: { amount: 299_900, price: 2999, label: 'Lifetime', per: 'one-time' }
} as const;
const orderSchema = z.object({ plan: z.enum(['monthly', 'lifetime']) }).strict();
const verifySchema = z.object({
  razorpay_order_id: z.string().regex(/^order_[A-Za-z0-9]{6,64}$/),
  razorpay_payment_id: z.string().regex(/^pay_[A-Za-z0-9]{6,64}$/),
  razorpay_signature: z.string().regex(/^[a-f0-9]{64}$/i)
}).strict();
const checkoutTokenSchema = z.string().min(80).max(1200).regex(/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/);
const checkoutQuerySchema = z.object({
  order_id: z.string().regex(/^order_[A-Za-z0-9]{6,64}$/),
  token: checkoutTokenSchema
}).strict();
const checkoutVerifySchema = verifySchema.extend({ checkout_token: checkoutTokenSchema }).strict();
const checkoutPayloadSchema = z.object({
  orderId: z.string().regex(/^order_[A-Za-z0-9]{6,64}$/),
  userId: z.uuid(),
  expiresAt: z.number().int().positive()
}).strict();

type Plan = keyof typeof plans;
function parse<T>(schema: z.ZodType<T>, value: unknown, message: string): T {
  const result = schema.safeParse(value);
  if (!result.success) throw new AppError(400, 'VALIDATION_ERROR', message);
  return result.data;
}

function secret(name: string): string | undefined {
  const value = process.env[name]?.trim();
  if (!value || /placeholder|change[-_ ]?me|example/i.test(value)) return undefined;
  return value;
}

function paymentConfig() {
  return { keyId: secret('RAZORPAY_KEY_ID'), keySecret: secret('RAZORPAY_KEY_SECRET'), serviceRoleKey: secret('SUPABASE_SERVICE_ROLE_KEY') };
}

function isConfigured(): boolean {
  const value = paymentConfig();
  return Boolean(value.keyId && value.keySecret && value.serviceRoleKey);
}

function adminDatabase(config: Config, serviceRoleKey: string): SupabaseClient {
  return createClient(config.supabaseUrl, serviceRoleKey, { auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false } });
}

function databaseError(error: { code?: string; message: string } | null, message: string): void {
  if (!error) return;
  if (error.code === '23505') throw new AppError(409, 'CONFLICT', message);
  if (error.code === '42501') throw new AppError(403, 'FORBIDDEN', 'Payment access was denied');
  throw new AppError(500, 'DATABASE_ERROR', message);
}

async function createRazorpayOrder(keyId: string, keySecret: string, plan: Plan): Promise<string> {
  const selected = plans[plan];
  let response: Response;
  try {
    response = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: { Authorization: `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString('base64')}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ amount: selected.amount, currency: 'INR', receipt: `qb-${crypto.randomUUID().replaceAll('-', '').slice(0, 20)}`, notes: { plan } }),
      signal: AbortSignal.timeout(10_000)
    });
  } catch {
    throw new AppError(502, 'PAYMENT_PROVIDER_UNAVAILABLE', 'The payment provider is temporarily unavailable');
  }
  if (!response.ok) throw new AppError(502, 'PAYMENT_ORDER_FAILED', 'Could not create a payment order');
  const result = await response.json() as { id?: unknown; amount?: unknown; currency?: unknown };
  if (typeof result.id !== 'string' || !result.id.startsWith('order_') || result.amount !== selected.amount || result.currency !== 'INR') {
    throw new AppError(502, 'PAYMENT_PROVIDER_INVALID_RESPONSE', 'The payment provider returned an invalid order');
  }
  return result.id;
}

function validSignature(orderId: string, paymentId: string, supplied: string, keySecret: string): boolean {
  const expected = createHmac('sha256', keySecret).update(`${orderId}|${paymentId}`).digest();
  const received = Buffer.from(supplied, 'hex');
  return received.length === expected.length && timingSafeEqual(received, expected);
}

function checkoutToken(orderId: string, userId: string, keySecret: string): string {
  const payload = Buffer.from(JSON.stringify({ orderId, userId, expiresAt: Date.now() + 15 * 60_000 })).toString('base64url');
  const signature = createHmac('sha256', keySecret).update(`quitbuddy-checkout-v1:${payload}`).digest('base64url');
  return `${payload}.${signature}`;
}

function verifyCheckoutToken(token: string, keySecret: string) {
  const [payload, suppliedSignature] = token.split('.');
  if (!payload || !suppliedSignature) throw new AppError(403, 'INVALID_CHECKOUT_SESSION', 'Checkout session is invalid');
  const expected = createHmac('sha256', keySecret).update(`quitbuddy-checkout-v1:${payload}`).digest();
  const supplied = Buffer.from(suppliedSignature, 'base64url');
  if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) {
    throw new AppError(403, 'INVALID_CHECKOUT_SESSION', 'Checkout session is invalid');
  }
  let decoded: unknown;
  try {
    decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as unknown;
  } catch {
    throw new AppError(403, 'INVALID_CHECKOUT_SESSION', 'Checkout session is invalid');
  }
  const parsed = checkoutPayloadSchema.safeParse(decoded);
  if (!parsed.success || parsed.data.expiresAt < Date.now() || parsed.data.expiresAt > Date.now() + 16 * 60_000) {
    throw new AppError(403, 'CHECKOUT_SESSION_EXPIRED', 'Checkout session has expired');
  }
  return parsed.data;
}

async function adminPayment(db: SupabaseClient, orderId: string): Promise<PaymentRow> {
  const { data, error } = await db.from('qb_payment_transactions')
    .select('id,user_id,provider_order_id,provider_payment_id,plan,amount_minor,currency,status,paid_at')
    .eq('provider_order_id', orderId).maybeSingle();
  databaseError(error, 'Unable to load the payment order');
  if (!data) throw new AppError(404, 'PAYMENT_ORDER_NOT_FOUND', 'Payment order not found');
  return data as PaymentRow;
}

async function activatePayment(
  admin: SupabaseClient,
  transaction: PaymentRow,
  paymentId: string,
  signature: string,
  keySecret: string
) {
  if (transaction.status === 'paid') {
    if (transaction.provider_payment_id !== paymentId) throw new AppError(409, 'PAYMENT_ALREADY_PROCESSED', 'Payment order was already processed');
    return { ok: true, already_processed: true };
  }
  if (transaction.status !== 'created') throw new AppError(409, 'PAYMENT_STATE_CONFLICT', 'Payment order cannot be activated from its current state');
  if (!validSignature(transaction.provider_order_id, paymentId, signature, keySecret)) {
    throw new AppError(400, 'INVALID_PAYMENT_SIGNATURE', 'Payment signature verification failed');
  }
  const selected = plans[transaction.plan];
  if (!selected || transaction.amount_minor !== selected.amount || transaction.currency !== 'INR') {
    throw new AppError(409, 'PAYMENT_ORDER_MISMATCH', 'Payment order details do not match the selected plan');
  }
  const paidAt = new Date().toISOString();
  const { data, error } = await admin.from('qb_payment_transactions')
    .update({ status: 'paid', provider_payment_id: paymentId, paid_at: paidAt, updated_at: paidAt })
    .eq('id', transaction.id).eq('status', 'created').select('id').maybeSingle();
  databaseError(error, 'Unable to activate Premium');
  if (!data) {
    const current = await adminPayment(admin, transaction.provider_order_id);
    if (current.status === 'paid' && current.provider_payment_id === paymentId) return { ok: true, already_processed: true };
    throw new AppError(409, 'PAYMENT_STATE_CONFLICT', 'Payment order cannot be activated from its current state');
  }
  return { ok: true, already_processed: false };
}

function safeJson(value: unknown): string {
  return JSON.stringify(value).replaceAll('<', '\\u003c');
}

function checkoutHtml(keyId: string, transaction: PaymentRow, token: string): { html: string; nonce: string } {
  const nonce = randomBytes(18).toString('base64url');
  const options = {
    key: keyId,
    amount: transaction.amount_minor,
    currency: transaction.currency,
    name: 'QuitBuddy',
    description: plans[transaction.plan].label + ' Premium',
    order_id: transaction.provider_order_id,
    theme: { color: '#16A34A' }
  };
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>QuitBuddy secure checkout</title>
<style nonce="${nonce}">:root{color-scheme:light}*{box-sizing:border-box}body{margin:0;font-family:system-ui,-apple-system,sans-serif;background:#f6f8f7;color:#17211b;min-height:100vh;display:grid;place-items:center;padding:24px}.panel{width:min(440px,100%);background:#fff;border:1px solid #dce5df;border-radius:8px;padding:28px;box-shadow:0 14px 40px rgba(23,33,27,.1)}h1{font-size:24px;margin:0 0 8px}p{line-height:1.5;color:#526158}.price{font-size:32px;font-weight:800;color:#15803d;margin:22px 0}.status{min-height:48px;padding:12px;background:#f1f5f2;border-radius:6px;margin:18px 0}button{width:100%;height:48px;border:0;border-radius:6px;background:#16a34a;color:#fff;font-size:16px;font-weight:700;cursor:pointer}button:disabled{opacity:.55;cursor:default}.fine{font-size:12px;text-align:center;margin-top:16px}</style>
<script nonce="${nonce}" src="https://checkout.razorpay.com/v1/checkout.js"></script></head>
<body><main class="panel"><h1>QuitBuddy Premium</h1><p>${plans[transaction.plan].label} access</p><div class="price">INR ${(transaction.amount_minor / 100).toLocaleString('en-IN')}</div><div id="status" class="status" role="status">Preparing secure checkout...</div><button id="pay" type="button">Continue to Razorpay</button><p class="fine">Payment is processed securely by Razorpay. Premium activates only after signature verification.</p></main>
<script nonce="${nonce}">(() => { 'use strict'; const status = document.getElementById('status'); const button = document.getElementById('pay'); const options = ${safeJson(options)}; const token = ${safeJson(token)};
const setState = (text, disabled) => { status.textContent = text; button.disabled = disabled; };
const verify = async (payment) => { setState('Verifying payment...', true); try { const response = await fetch('/api/premium/checkout/verify', { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({ checkout_token:token, razorpay_order_id:payment.razorpay_order_id, razorpay_payment_id:payment.razorpay_payment_id, razorpay_signature:payment.razorpay_signature }) }); const body = await response.json(); if (!response.ok || body.ok !== true) throw new Error(body.error?.message || 'Verification failed'); setState('Payment confirmed. You can close this window and return to QuitBuddy.', true); } catch (error) { setState(error instanceof Error ? error.message : 'Payment verification failed. Please contact support before retrying.', false); } };
const openCheckout = () => { if (typeof Razorpay !== 'function') { setState('Razorpay could not be loaded. Check your connection and retry.', false); return; } const checkout = new Razorpay({ ...options, handler: verify, modal:{ ondismiss:() => setState('Checkout closed. No payment was activated.', false) } }); checkout.on('payment.failed', () => setState('Payment was not completed. No Premium access was activated.', false)); checkout.open(); };
button.addEventListener('click', openCheckout); setState('Ready for secure payment.', false); openCheckout(); })();</script></body></html>`;
  return { html, nonce };
}

export async function registerPremiumRoutes(app: FastifyInstance, config: Config): Promise<void> {
  const auth = createAuthGuard(config);

  app.get('/api/premium/status', { preHandler: auth }, async (request, reply) => {
    const status = await loadPremiumEntitlements(createRequestSupabase(config, request.headers.authorization), request.authUser);
    return reply.header('Cache-Control', 'no-store').send({ ...status, configured: isConfigured(), plans: Object.entries(plans).map(([key, value]) => ({ key, price: value.price, label: value.label, per: value.per })) });
  });

  app.post('/api/premium/order', { preHandler: auth, config: { rateLimit: { max: 5, timeWindow: '10 minutes' } } }, async (request) => {
    const { plan } = parse(orderSchema, request.body, 'Plan must be monthly or lifetime');
    const payment = paymentConfig();
    if (!payment.keyId || !payment.keySecret || !payment.serviceRoleKey) throw new AppError(503, 'PAYMENTS_NOT_CONFIGURED', 'Payments are not configured');
    const status = activePremium(await userPayments(createRequestSupabase(config, request.headers.authorization), request.authUser.id));
    if (status.plan === 'lifetime') throw new AppError(409, 'LIFETIME_ALREADY_ACTIVE', 'Lifetime Premium is already active');

    const providerOrderId = await createRazorpayOrder(payment.keyId, payment.keySecret, plan);
    const selected = plans[plan];
    const { error } = await adminDatabase(config, payment.serviceRoleKey).from('qb_payment_transactions').insert({
      user_id: request.authUser.id, provider: 'razorpay', provider_order_id: providerOrderId,
      plan, amount_minor: selected.amount, currency: 'INR', status: 'created'
    });
    databaseError(error, 'Unable to save the payment order');
    const token = checkoutToken(providerOrderId, request.authUser.id, payment.keySecret);
    return {
      order_id: providerOrderId,
      amount: selected.amount,
      currency: 'INR',
      checkout_path: `/api/premium/checkout?order_id=${encodeURIComponent(providerOrderId)}&token=${encodeURIComponent(token)}`
    };
  });

  app.get('/api/premium/checkout', {
    config: { rateLimit: { max: 30, timeWindow: '10 minutes' } },
    logLevel: 'warn'
  }, async (request, reply) => {
    const query = parse(checkoutQuerySchema, request.query, 'Invalid checkout link');
    const payment = paymentConfig();
    if (!payment.keyId || !payment.keySecret || !payment.serviceRoleKey) throw new AppError(503, 'PAYMENTS_NOT_CONFIGURED', 'Payments are not configured');
    const session = verifyCheckoutToken(query.token, payment.keySecret);
    if (session.orderId !== query.order_id) throw new AppError(403, 'INVALID_CHECKOUT_SESSION', 'Checkout session does not match this order');
    const transaction = await adminPayment(adminDatabase(config, payment.serviceRoleKey), query.order_id);
    if (transaction.user_id !== session.userId) throw new AppError(403, 'INVALID_CHECKOUT_SESSION', 'Checkout session does not match this order');
    reply.header('Referrer-Policy', 'no-referrer');
    reply.header('Cache-Control', 'no-store');
    if (transaction.status === 'paid') {
      reply.header('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'; base-uri 'none'");
      return reply.type('text/html; charset=utf-8').send('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Payment complete</title><body><main><h1>Payment already confirmed</h1><p>You can close this window and return to QuitBuddy.</p></main></body></html>');
    }
    if (transaction.status !== 'created') throw new AppError(409, 'PAYMENT_STATE_CONFLICT', 'This payment order is no longer available');
    const page = checkoutHtml(payment.keyId, transaction, query.token);
    reply.header('Content-Security-Policy', `default-src 'none'; script-src 'nonce-${page.nonce}' https://checkout.razorpay.com; style-src 'nonce-${page.nonce}'; img-src data: https://*.razorpay.com; connect-src 'self' https://api.razorpay.com https://*.razorpay.com; frame-src https://api.razorpay.com https://*.razorpay.com; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`);
    return reply.type('text/html; charset=utf-8').send(page.html);
  });

  app.post('/api/premium/checkout/verify', {
    config: { rateLimit: { max: 10, timeWindow: '10 minutes' } },
    logLevel: 'warn'
  }, async (request) => {
    const body = parse(checkoutVerifySchema, request.body, 'Invalid payment verification payload');
    const payment = paymentConfig();
    if (!payment.keySecret || !payment.serviceRoleKey) throw new AppError(503, 'PAYMENTS_NOT_CONFIGURED', 'Payments are not configured');
    const session = verifyCheckoutToken(body.checkout_token, payment.keySecret);
    if (session.orderId !== body.razorpay_order_id) throw new AppError(403, 'INVALID_CHECKOUT_SESSION', 'Checkout session does not match this order');
    const admin = adminDatabase(config, payment.serviceRoleKey);
    const transaction = await adminPayment(admin, body.razorpay_order_id);
    if (transaction.user_id !== session.userId) throw new AppError(403, 'INVALID_CHECKOUT_SESSION', 'Checkout session does not match this order');
    return activatePayment(admin, transaction, body.razorpay_payment_id, body.razorpay_signature, payment.keySecret);
  });

  app.post('/api/premium/verify', { preHandler: auth, config: { rateLimit: { max: 10, timeWindow: '10 minutes' } } }, async (request) => {
    const body = parse(verifySchema, request.body, 'Invalid payment verification payload');
    const payment = paymentConfig();
    if (!payment.keySecret || !payment.serviceRoleKey) throw new AppError(503, 'PAYMENTS_NOT_CONFIGURED', 'Payments are not configured');
    const userDb = createRequestSupabase(config, request.headers.authorization);
    const { data, error } = await userDb.from('qb_payment_transactions')
      .select('id,user_id,provider_order_id,provider_payment_id,plan,amount_minor,currency,status,paid_at')
      .eq('provider_order_id', body.razorpay_order_id).eq('user_id', request.authUser.id).maybeSingle();
    databaseError(error, 'Unable to load the payment order');
    if (!data) throw new AppError(404, 'PAYMENT_ORDER_NOT_FOUND', 'Payment order not found');
    return activatePayment(
      adminDatabase(config, payment.serviceRoleKey),
      data as PaymentRow,
      body.razorpay_payment_id,
      body.razorpay_signature,
      payment.keySecret
    );
  });
}
