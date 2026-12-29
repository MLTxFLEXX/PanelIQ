import crypto from 'node:crypto';
import { PaymentStatus } from '@prisma/client';
import { env } from '../config/env.js';
import { CREDIT_PACKAGES, getCreditPackageById } from '../config/payments.js';
import { prisma } from '../lib/prisma.js';
import {
  getRazorpayClient,
  isRazorpayConfigured,
  verifyCheckoutSignature,
  verifyWebhookSignature,
} from '../services/razorpayService.js';

/**
 * Atomically transitions a PaymentOrder from PENDING -> PAID and increments User.credits.
 * Safe against concurrent client callbacks and duplicate Razorpay webhooks.
 */
async function fulfillPaymentOrder({ orderId, paymentId }) {
  return prisma.$transaction(async (tx) => {
    const order = await tx.paymentOrder.findUnique({
      where: { orderId },
    });

    if (!order) {
      return { found: false, credited: false, order: null, credits: null };
    }

    if (order.status === PaymentStatus.PAID) {
      const user = await tx.user.findUnique({
        where: { id: order.userId },
        select: { credits: true },
      });
      return { found: true, credited: false, alreadyPaid: true, order, credits: user?.credits ?? null };
    }

    const updated = await tx.paymentOrder.updateMany({
      where: {
        id: order.id,
        status: PaymentStatus.PENDING,
      },
      data: {
        status: PaymentStatus.PAID,
        paymentId: paymentId || order.paymentId,
        paidAt: new Date(),
      },
    });

    if (updated.count === 0) {
      const user = await tx.user.findUnique({
        where: { id: order.userId },
        select: { credits: true },
      });
      return { found: true, credited: false, alreadyPaid: true, order, credits: user?.credits ?? null };
    }

    const user = await tx.user.update({
      where: { id: order.userId },
      data: {
        credits: { increment: order.credits },
      },
      select: { credits: true },
    });

    return {
      found: true,
      credited: true,
      alreadyPaid: false,
      order: { ...order, status: PaymentStatus.PAID, paymentId },
      credits: user.credits,
    };
  });
}

/**
 * GET /api/payments/packages
 * Returns server-authoritative credit packs and safe public Razorpay config.
 */
export function getPackages(_req, res) {
  return res.json({
    packages: CREDIT_PACKAGES,
    configured: isRazorpayConfigured(),
    testMode: env.razorpayTestMode,
    keyId: isRazorpayConfigured() ? env.razorpayKeyId : null,
  });
}

/**
 * POST /api/payments/create-order
 * Creates a real Razorpay UPI/Card order (or a local test-mode order when
 * RAZORPAY_TEST_MODE=true and keys are unset) and saves a PENDING PaymentOrder.
 */
export async function createOrder(req, res, next) {
  try {
    const { packageId } = req.validatedBody;
    const pkg = getCreditPackageById(packageId);

    if (!pkg) {
      return res.status(400).json({ error: 'Invalid credit package selected.' });
    }

    const amountPaise = pkg.amountInr * 100;

    // Local development test-mode toggle (never active unless RAZORPAY_TEST_MODE=true)
    if (!isRazorpayConfigured()) {
      if (!env.razorpayTestMode || env.isProduction) {
        return res.status(503).json({
          error: 'Razorpay is not configured on this server. Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET to server/.env.',
        });
      }

      const testOrderId = `order_test_${crypto.randomBytes(8).toString('hex')}`;
      const record = await prisma.paymentOrder.create({
        data: {
          userId: req.user.id,
          orderId: testOrderId,
          packageId: pkg.id,
          credits: pkg.credits,
          amountInr: pkg.amountInr,
          status: PaymentStatus.PENDING,
          isTest: true,
        },
      });

      return res.status(201).json({
        mode: 'local_test',
        keyId: null,
        order: {
          id: record.orderId,
          amount: amountPaise,
          currency: 'INR',
          packageId: pkg.id,
          packageName: pkg.name,
          credits: pkg.credits,
          amountInr: pkg.amountInr,
        },
      });
    }

    const razorpay = getRazorpayClient();
    const rzpOrder = await razorpay.orders.create({
      amount: amountPaise,
      currency: 'INR',
      receipt: `piq_${req.user.id.slice(-8)}_${Date.now()}`.slice(0, 40),
      notes: {
        userId: req.user.id,
        packageId: pkg.id,
        credits: String(pkg.credits),
      },
    });

    await prisma.paymentOrder.create({
      data: {
        userId: req.user.id,
        orderId: rzpOrder.id,
        packageId: pkg.id,
        credits: pkg.credits,
        amountInr: pkg.amountInr,
        status: PaymentStatus.PENDING,
        isTest: false,
      },
    });

    return res.status(201).json({
      mode: 'razorpay',
      keyId: env.razorpayKeyId,
      order: {
        id: rzpOrder.id,
        amount: rzpOrder.amount,
        currency: rzpOrder.currency,
        packageId: pkg.id,
        packageName: pkg.name,
        credits: pkg.credits,
        amountInr: pkg.amountInr,
      },
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /api/payments/verify-payment
 * Verifies the client Razorpay Checkout HMAC SHA256 signature (or explicit local
 * test order confirmation) and atomically credits User.credits.
 */
export async function verifyPayment(req, res, next) {
  try {
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.validatedBody;

    const order = await prisma.paymentOrder.findFirst({
      where: {
        orderId: razorpay_order_id,
        userId: req.user.id,
      },
    });

    if (!order) {
      return res.status(404).json({ error: 'Payment order not found.' });
    }

    if (order.isTest) {
      if (!env.razorpayTestMode || env.isProduction) {
        return res.status(403).json({ error: 'Test mode payments are disabled.' });
      }
    } else {
      const valid = verifyCheckoutSignature({
        orderId: razorpay_order_id,
        paymentId: razorpay_payment_id,
        signature: razorpay_signature,
      });

      if (!valid) {
        return res.status(400).json({ error: 'Invalid payment signature verification.' });
      }
    }

    const result = await fulfillPaymentOrder({
      orderId: razorpay_order_id,
      paymentId: razorpay_payment_id || `pay_test_${crypto.randomBytes(6).toString('hex')}`,
    });

    return res.json({
      message: result.alreadyPaid
        ? 'Payment already verified.'
        : `Added ${order.credits} interview credit${order.credits > 1 ? 's' : ''} to your account.`,
      credits: result.credits,
      orderId: razorpay_order_id,
      alreadyPaid: result.alreadyPaid,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /api/payments/verify-webhook
 * Server-to-server Razorpay webhook endpoint verifying `x-razorpay-signature`
 * via HMAC SHA256 against the raw request body. Idempotent against retries.
 */
export async function verifyWebhook(req, res, next) {
  try {
    const signature = req.get('x-razorpay-signature');

    if (!env.razorpayWebhookSecret) {
      return res.status(503).json({
        error: 'RAZORPAY_WEBHOOK_SECRET is not configured on this server.',
      });
    }

    const isValid = verifyWebhookSignature({
      rawBody: req.rawBody,
      signature,
    });

    if (!isValid) {
      return res.status(400).json({ error: 'Invalid Razorpay webhook signature.' });
    }

    const event = req.body?.event;
    if (event !== 'payment.captured' && event !== 'order.paid') {
      return res.json({ status: 'ignored', event });
    }

    const paymentEntity = req.body?.payload?.payment?.entity;
    const orderEntity = req.body?.payload?.order?.entity;
    const orderId = paymentEntity?.order_id || orderEntity?.id;
    const paymentId = paymentEntity?.id || null;

    if (!orderId) {
      return res.status(400).json({ error: 'Webhook payload missing order_id.' });
    }

    const result = await fulfillPaymentOrder({ orderId, paymentId });

    if (!result.found) {
      return res.status(404).json({ error: 'Payment order not found.' });
    }

    return res.json({
      status: result.alreadyPaid ? 'already_processed' : 'credited',
      orderId,
      creditsGranted: result.credited ? result.order.credits : 0,
    });
  } catch (error) {
    return next(error);
  }
}
