import { AppError, asyncHandler } from '../middleware/errorHandler.js';
import { ApiResponse, AuthenticatedRequest } from '../types/index.js';
import { pesapalService } from '../services/pesapalService.js';
import { reconcilePayment } from '../services/paymentReconciliation.js';
import { recoverCheckoutTracking } from '../services/checkoutRecovery.js';
import { deliverDonationReceipt } from '../services/receiptService.js';
import { DatabaseService } from '../services/database.js';
import { calculateShopCart } from '../services/shopCatalog.js';
import { Request, Response } from 'express';


const db = new DatabaseService();

export class PaymentController {

  /**
   * Create donation payment
   */
  createDonationPayment = asyncHandler(async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const { amount, donorName, donorEmail, donorPhone, message, currency = 'UGX', isRecurring, campaign } = req.body;

    // Validate input
    if (!amount || amount <= 0) {
      throw new AppError('Valid donation amount is required', 400);
    }

    if (!donorEmail && !donorPhone) {
      throw new AppError('An email address or phone number is required for payment', 400);
    }

    // Handle recurring donations - not currently supported
    if (isRecurring) {
      throw new AppError('Recurring donations are not currently supported. Please make a one-time donation.', 400);
    }

    // Generate unique references
    const merchantReference = pesapalService.generateReference();
    
    try {
      // Create payment record
      const payment = await db.createPayment({
        type: 'DONATION',
        merchant_reference: merchantReference,
        amount: amount as number,
        currency,
        status: 'PENDING',
        provider: 'pesapal',
        metadata: {
          donorName,
          donorEmail,
          donorPhone,
          message,
          campaign,
        },
      });




      // Submit to Pesapal
      const frontendBaseUrl =
        process.env.FRONTEND_URL || 'http://localhost:5173';

      const backendBaseUrl =
        process.env.BACKEND_URL ||
        process.env.API_BASE_URL ||
        'http://localhost:3001';

      const pesapalResponse = await pesapalService.submitPayment({
        amount: amount as number,
        currency,
        email: donorEmail || '',
        phone_number: donorPhone,
        first_name: donorName?.split(' ')[0] || '',
        last_name: donorName?.split(' ').slice(1).join(' ') || '',
        callback_url: `${backendBaseUrl}/api/payments/pesapal/callback`,
        description: (message || 'Support our mission to educate orphans in Uganda').slice(0, 100),
        reference: merchantReference,
      });

      // Update payment with tracking ID
      await db.updatePayment(payment.id, {
        tracking_id: pesapalResponse.order_tracking_id,
      });

      const response: ApiResponse = {
        success: true,
        data: {
          redirect_url: pesapalResponse.redirect_url,
          tracking_id: pesapalResponse.order_tracking_id,
          merchant_reference: merchantReference,
        },
      };

      res.status(200).json(response);
      return;
    } catch (err: any) {
      console.error('Failed to create donation payment:', err);

      const response: ApiResponse = {
        success: false,
        message: 'Failed to create donation payment',
      };
      res.status(502).json(response);
      return;
    }
  });

  /**
   * Create shop payment
   */
  createShopPayment = asyncHandler(async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const { cartItems, customerInfo, currency = 'UGX' } = req.body;

    // Validate input
    if (!cartItems || !Array.isArray(cartItems) || cartItems.length === 0) {
      throw new AppError('Cart items are required', 400);
    }

    let calculatedCart;
    try {
      calculatedCart = calculateShopCart(cartItems, currency);
    } catch (error) {
      throw new AppError(
        error instanceof Error ? error.message : 'Invalid cart',
        400
      );
    }

    const { totalAmount } = calculatedCart;

    // Generate unique references
    const merchantReference = pesapalService.generateReference();
    
    try {
      // Create payment record
      const payment = await db.createPayment({
        type: 'SHOP',
        merchant_reference: merchantReference,
        amount: totalAmount as number,
        currency,
        status: 'PENDING',
        provider: 'pesapal',
        metadata: {
          cartItems: calculatedCart.items,
          customerInfo,
        },
      });

      // Create order record (optional for now)
      const order = await db.createOrder({
        payment_id: payment.id,
        status: 'AWAITING_PAYMENT',
        total_amount: totalAmount as number,
        currency,
        customer_info: customerInfo,
        order_items: calculatedCart.items,
      });

      // Submit to Pesapal
      const frontendBaseUrl =
        process.env.FRONTEND_URL || 'http://localhost:5173';

      const backendBaseUrl =
        process.env.BACKEND_URL ||
        process.env.API_BASE_URL ||
        'http://localhost:3001';

      const pesapalResponse = await pesapalService.submitPayment({
        amount: totalAmount as number,
        currency,
        email: customerInfo.email,
        phone_number: customerInfo.phone,
        first_name: customerInfo.firstName,
        last_name: customerInfo.lastName,
        callback_url: `${backendBaseUrl}/api/payments/pesapal/callback`,
        description: `Order for ${cartItems.length} items from EAO Shop`,
        reference: merchantReference,
      });

      // Update payment with tracking ID
      await db.updatePayment(payment.id, {
        tracking_id: pesapalResponse.order_tracking_id,
      });

      const response: ApiResponse = {
        success: true,
        data: {
          redirect_url: pesapalResponse.redirect_url,
          tracking_id: pesapalResponse.order_tracking_id,
          merchant_reference: merchantReference,
          order_id: order.id,
        },
      };

      res.status(200).json(response);
      return;
    } catch (error) {
      console.error('Failed to create shop payment:', error);
      throw new AppError('Failed to create shop payment', 500);
    }
  });

  /** Redirect the donor or customer after Pesapal's browser callback. */
  handlePesapalCallback = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const trackingId = req.query.OrderTrackingId;
    const reference = req.query.OrderMerchantReference;
    if (typeof trackingId !== 'string' || typeof reference !== 'string') {
      throw new AppError('Missing payment callback parameters', 400);
    }
    let payment = await db.getPaymentByTrackingId(trackingId);
    if (!payment) {
      try { payment = (await recoverCheckoutTracking(reference, trackingId)).payment; }
      catch { throw new AppError('Payment could not be verified', 404); }
    }
    if (payment.merchant_reference !== reference) throw new AppError('Payment not found', 404);
    const base = process.env.FRONTEND_URL || 'http://localhost:5173';
    const path = payment.type === 'SHOP' ? '/shop/success' : '/donation/success';
    const target = new URL(path, base);
    target.searchParams.set('tracking_id', trackingId);
    res.redirect(303, target.toString());
  });

  /**
   * Get payment status
   */
  getPaymentStatus = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const { tracking_id } = req.query as { tracking_id?: string };

    if (!tracking_id || typeof tracking_id !== 'string') {
      throw new AppError('Tracking ID is required', 400);
    }

    try {
      // Get payment from database
      let payment = await db.getPaymentByTrackingId(tracking_id as string);
      
      if (!payment) {
        throw new AppError('Payment not found', 404);
      }

      // Terminal states are already persisted. Only pending payments need a
      // provider lookup and the verified reconciliation flow.
      if (payment.status === 'PENDING') {
        const pesapalStatus = await pesapalService.getTransactionStatus(tracking_id as string);
        
        payment = await reconcilePayment(payment.id, pesapalStatus);
        if (payment.status === 'COMPLETED' && payment.type === 'DONATION') {
          try { await deliverDonationReceipt(payment.id); }
          catch (error) { console.error('Receipt delivery queued for retry'); }
        }
      }

      const response: ApiResponse = {
        success: true,
        data: {
          status: payment.status,
          amount: payment.amount,
          currency: payment.currency,
          type: payment.type,
          merchant_reference: payment.merchant_reference,
          tracking_id: payment.tracking_id,
          payment_method: payment.payment_method,
          created_at: payment.created_at,
        },
      };

      res.status(200).json(response);
      return;
    } catch (error) {
      if (error instanceof AppError) throw error;
      console.error('Failed to get payment status:', error);
      throw new AppError('Failed to get payment status', 500);
    }
  });

  /**
   * Pesapal IPN/Webhook handler
   */
  handlePesapalIPN = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const { OrderTrackingId, OrderMerchantReference, OrderNotificationType } = { ...req.query, ...req.body } as {
      OrderTrackingId?: string; 
      OrderMerchantReference?: string; 
      OrderNotificationType?: string; 
    };

    if (typeof OrderTrackingId !== 'string' || typeof OrderMerchantReference !== 'string') {
      throw new AppError('Missing required IPN parameters', 400);
    }

    try {
      // A provider-verified callback can repair a tracking ID lost during setup.
      let payment = await db.getPaymentByTrackingId(OrderTrackingId);
      let pesapalStatus;
      if (!payment) {
        const recovered = await recoverCheckoutTracking(OrderMerchantReference, OrderTrackingId);
        payment = recovered.payment;
        pesapalStatus = recovered.status;
      }
      if (payment.merchant_reference !== OrderMerchantReference) {
        throw new AppError('Payment merchant reference mismatch', 400);
      }
      // Callback parameters are not proof of payment; use Pesapal's status.
      pesapalStatus ||= await pesapalService.getTransactionStatus(OrderTrackingId);

      const reconciled = await reconcilePayment(payment.id, pesapalStatus);
      if (reconciled.type === 'DONATION' && reconciled.status === 'COMPLETED') {
        try { await deliverDonationReceipt(reconciled.id); }
        catch (error) { console.error('Receipt delivery queued for retry'); }
      }

      console.log(`IPN processed: ${OrderTrackingId} -> ${reconciled.status}`);
      
      // Respond with Pesapal's expected JSON format
      res.status(200).json({
        orderNotificationType: OrderNotificationType || 'IPNCHANGE',
        orderTrackingId: OrderTrackingId,
        orderMerchantReference: OrderMerchantReference,
        status: 200
      });
      return;
    } catch (error) {
      console.error('Failed to handle Pesapal IPN:', error);
      // Return 500 status in JSON for processing failure
      res.status(200).json({
        orderNotificationType: OrderNotificationType || 'IPNCHANGE',
        orderTrackingId: OrderTrackingId || '',
        orderMerchantReference: OrderMerchantReference || '',
        status: 500
      });
      return;
    }
  });
}
