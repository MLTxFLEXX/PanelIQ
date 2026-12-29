import { Router } from 'express';
import { z } from 'zod';
import {
  createOrder,
  getPackages,
  verifyPayment,
  verifyWebhook,
} from '../controllers/payment.controller.js';
import { requireAuth } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';

const router = Router();

const createOrderSchema = z.object({
  packageId: z.string().trim().min(1, 'Please choose a credit package.'),
});

const verifyPaymentSchema = z.object({
  razorpay_order_id: z.string().trim().min(1, 'Missing Razorpay order ID.'),
  razorpay_payment_id: z.string().trim().optional().default(''),
  razorpay_signature: z.string().trim().optional().default(''),
});

router.get('/packages', getPackages);
router.post('/verify-webhook', verifyWebhook);
router.post('/create-order', requireAuth, validateBody(createOrderSchema), createOrder);
router.post('/verify-payment', requireAuth, validateBody(verifyPaymentSchema), verifyPayment);

export default router;
