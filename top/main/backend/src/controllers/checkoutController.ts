import { Request, Response } from 'express';
import { AppError, asyncHandler } from '../middleware/errorHandler.js';
import { createIdempotentCheckout } from '../services/checkoutIdempotency.js';
import { calculateShopCart } from '../services/shopCatalog.js';

const callbackUrl = () => `${process.env.BACKEND_URL || process.env.API_BASE_URL || 'http://localhost:3001'}/api/payments/pesapal/callback`;

export const createDonationCheckout = asyncHandler(async (req: Request, res: Response) => {
  const { amount, donorName, donorEmail, donorPhone, message, currency = 'UGX', isRecurring, campaign } = req.body;
  if (!amount || amount <= 0) throw new AppError('Valid donation amount is required', 400);
  if (!donorEmail && !donorPhone) throw new AppError('An email address or phone number is required for payment', 400);
  if (isRecurring) throw new AppError('Recurring donations are not currently supported. Please make a one-time donation.', 400);
  const request = { amount, donorName, donorEmail, donorPhone, message, currency, isRecurring: Boolean(isRecurring), campaign };
  const data = await createIdempotentCheckout({
    key: req.get('Idempotency-Key'), type: 'DONATION', request, amount, currency,
    metadata: JSON.parse(JSON.stringify({ donorName, donorEmail, donorPhone, message, campaign })),
    providerRequest: { amount, currency, email: donorEmail || '', phone_number: donorPhone,
      first_name: donorName?.split(' ')[0] || '', last_name: donorName?.split(' ').slice(1).join(' ') || '',
      callback_url: callbackUrl(), description: (message || 'Support our mission to educate orphans in Uganda').slice(0, 100) },
  });
  res.status(200).json({ success: true, data });
});

export const createShopCheckout = asyncHandler(async (req: Request, res: Response) => {
  const { cartItems, customerInfo, currency = 'UGX' } = req.body;
  let cart;
  try { cart = calculateShopCart(cartItems, currency); }
  catch (error) { throw new AppError(error instanceof Error ? error.message : 'Invalid cart', 400); }
  const items = cart.items.map(item => ({ ...item }));
  const data = await createIdempotentCheckout({
    key: req.get('Idempotency-Key'), type: 'SHOP', request: { cartItems, customerInfo, currency },
    amount: cart.totalAmount, currency, metadata: { cartItems: items, customerInfo },
    order: { customerInfo, items },
    providerRequest: { amount: cart.totalAmount, currency, email: customerInfo.email,
      phone_number: customerInfo.phone, first_name: customerInfo.firstName, last_name: customerInfo.lastName,
      callback_url: callbackUrl(), description: `Order for ${cartItems.length} items from EAO Shop` },
  });
  res.status(200).json({ success: true, data });
});
