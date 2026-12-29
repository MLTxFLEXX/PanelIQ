import crypto from 'node:crypto';
import Razorpay from 'razorpay';
import { env } from '../config/env.js';

let razorpayInstance = null;

export function isRazorpayConfigured() {
  return Boolean(env.razorpayKeyId && env.razorpayKeySecret);
}

export function getRazorpayClient() {
  if (!isRazorpayConfigured()) {
    const error = new Error(
      'Razorpay keys are not configured. Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in server/.env.'
    );
    error.statusCode = 500;
    throw error;
  }

  if (!razorpayInstance) {
    razorpayInstance = new Razorpay({
      key_id: env.razorpayKeyId,
      key_secret: env.razorpayKeySecret,
    });
  }

  return razorpayInstance;
}

/**
 * Timing-safe HMAC SHA256 hex digest comparison.
 */
function safeCompareHex(expectedHex, providedHex) {
  if (!expectedHex || !providedHex || typeof providedHex !== 'string') {
    return false;
  }
  const a = Buffer.from(expectedHex, 'utf8');
  const b = Buffer.from(providedHex, 'utf8');
  if (a.length !== b.length) {
    return false;
  }
  return crypto.timingSafeEqual(a, b);
}

/**
 * Verifies Razorpay Checkout client callback signature:
 * HMAC_SHA256(orderId + "|" + paymentId, RAZORPAY_KEY_SECRET)
 */
export function verifyCheckoutSignature({ orderId, paymentId, signature, secret = env.razorpayKeySecret }) {
  if (!orderId || !paymentId || !signature || !secret) {
    return false;
  }
  const expected = crypto
    .createHmac('sha256', secret)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');
  return safeCompareHex(expected, signature);
}

/**
 * Verifies Razorpay Webhook signature:
 * HMAC_SHA256(rawBodyBuffer, RAZORPAY_WEBHOOK_SECRET)
 */
export function verifyWebhookSignature({ rawBody, signature, secret = env.razorpayWebhookSecret }) {
  if (!rawBody || !signature || !secret) {
    return false;
  }
  const payload = Buffer.isBuffer(rawBody) ? rawBody : Buffer.from(String(rawBody), 'utf8');
  const expected = crypto
    .createHmac('sha256', secret)
    .update(payload)
    .digest('hex');
  return safeCompareHex(expected, signature);
}
