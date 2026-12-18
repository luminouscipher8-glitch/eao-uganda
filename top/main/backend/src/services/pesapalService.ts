import crypto from 'crypto';
import axios, { AxiosError } from "axios";
import { normalizePesapalStatus, PesapalTransactionStatus } from './pesapalStatus.js';

export interface PesapalPaymentRequest {
  amount: number;
  currency: string;
  email: string;
  phone_number?: string;
  first_name?: string;
  last_name?: string;
  callback_url: string;
  description: string;
  reference: string;
  billing_address?: string;
  billing_city?: string;
  billing_state?: string;
  billing_post_code?: string;
  billing_country?: string;
}

export interface PesapalTransactionResponse {
  order_tracking_id: string;
  redirect_url: string;
  payment_method: string;
  currency: string;
  amount: number;
  status: string;
  created_at: string;
}

// Only thrown before the order submission request is sent. A network or
// provider error after that point must be treated as an unknown outcome.
export class PesapalPreSubmissionError extends Error {
  constructor() { super('Unable to prepare the Pesapal checkout'); }
}

class PesapalService {
  private baseUrl: string;
  private accessToken: string | null = null;
  private tokenExpiry: number | null = null;
  private consumerKey: string;
  private consumerSecret: string;

  constructor() {
    const env = process.env.PESAPAL_ENV ?? "sandbox";
    this.baseUrl = env === "production" 
      ? "https://pay.pesapal.com/v3" 
      : "https://cybqa.pesapal.com/pesapalv3";

    this.consumerKey = process.env.PESAPAL_CONSUMER_KEY || '';
    this.consumerSecret = process.env.PESAPAL_CONSUMER_SECRET || '';
  }

/**
   * Get OAuth access token from Pesapal
   */
  private async getAccessToken(): Promise<string> {
    if (process.env.ENABLE_PESAPAL?.toLowerCase() === 'false' || !this.consumerKey || !this.consumerSecret) {
      throw new Error('Pesapal is disabled or not configured');
    }
    // Check if we have a valid cached token
    if (this.accessToken && this.tokenExpiry && Date.now() < this.tokenExpiry) {
      return this.accessToken;
    }
    
    const response = await axios.post(
      `${this.baseUrl}/api/Auth/RequestToken`,
      {
        consumer_key: this.consumerKey,
        consumer_secret: this.consumerSecret
      },
      {
        timeout: 15000,
        headers: {
          'Accept': 'application/json',
          'Content-Type': 'application/json',
        },
      }
    );

    const token = response.data.token;
    if (!token) {
      throw new Error('Failed to obtain access token from Pesapal');
    }

    // Cache token (expires in 4 minutes)
    this.accessToken = token;
    this.tokenExpiry = Date.now() + (4 * 60 * 1000) - 30000; // 30 seconds buffer

    return token;
  }

  /**
   * Submit payment request to Pesapal
   */
async submitPayment(paymentData: PesapalPaymentRequest): Promise<PesapalTransactionResponse> {
    let token: string;
    const notificationId = process.env.PESAPAL_NOTIFICATION_ID;
    try {
      if (!notificationId) throw new Error('Missing notification ID');
      token = await this.getAccessToken();
    } catch {
      throw new PesapalPreSubmissionError();
    }
    try {
      const payload = {
        id: paymentData.reference,
        currency: paymentData.currency,
        amount: Number(paymentData.amount),
        description: paymentData.description,
        callback_url: paymentData.callback_url,
        notification_id: notificationId,
        billing_address: {
          email_address: paymentData.email,
          phone_number: paymentData.phone_number || '',
          first_name: paymentData.first_name,
          last_name: paymentData.last_name,
          country_code: paymentData.billing_country || 'UG',
          city: paymentData.billing_city || '',
          line_1: paymentData.billing_address || '',
          state: paymentData.billing_state || '',
          postal_code: paymentData.billing_post_code || ''
        }
      };

      const response = await axios.post(`${this.baseUrl}/api/Transactions/SubmitOrderRequest`, payload, {
        timeout: 15000,
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        },
      });

      if (response.data && response.data.error) {
        const msg = response.data.error.message || JSON.stringify(response.data.error);
        const e: any = new Error(msg || 'Pesapal reported an error in response');
        e.details = response.data;
        e.status = response.data.status || 502;
        throw e;
      }

      if (typeof response.data?.order_tracking_id !== 'string' || !response.data.order_tracking_id.trim() ||
          typeof response.data?.redirect_url !== 'string' || !response.data.redirect_url.trim()) {
        throw new Error('Pesapal returned an incomplete payment response');
      }
      return response.data;
    } catch (error) {
      const err = error as AxiosError<any>;

      console.error('Pesapal SubmitOrderRequest failed:', { message: err.message, status: err.response?.status });

      const e: any = new Error(
        err.response?.data?.message || err.response?.data?.error?.message || "Failed to create payment with Pesapal"
      );
      e.status = err.response?.status || 502;
      e.details = err.response?.data;
      throw e;
    }
  }

  /**
   * Register an IPN (callback) with Pesapal and return the notification id.
   * If Pesapal does not support programmatic registration in your account,
   * this method may fail — in which case configure PESAPAL_NOTIFICATION_ID in the environment.
   */
  async registerIPN(callbackUrl: string): Promise<string | null> {
    try {
      const token = await this.getAccessToken();

      const response = await axios.post(
        `${this.baseUrl}/api/URLSetup/RegisterIPN`,
        {
          url: callbackUrl,
          ipn_notification_type: 'GET',
        },
        {
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
        }
      );

      const data = response.data;
      return data?.ipn_id || data?.notification_id || data?.id || null;
    } catch (error) {
      const err = error as AxiosError<any>;
      console.error('Pesapal RegisterIPN failed:', { message: err.message, status: err.response?.status });
      throw error;
    }
  }

  /**
   * Get transaction status
   */
  async getTransactionStatus(orderTrackingId: string): Promise<PesapalTransactionStatus> {
    try {
      const token = await this.getAccessToken();

      const response = await axios.get(
        `${this.baseUrl}/api/Transactions/GetTransactionStatus`,
        {
          timeout: 15000,
          params: {
            orderTrackingId: orderTrackingId,
          },
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
        }
      );

      if (response.data?.error?.message || (response.data?.status && String(response.data.status) !== '200')) {
        throw new Error('Pesapal returned a transaction status error');
      }
      return normalizePesapalStatus(response.data);
    } catch (error) {
      console.error('Failed to get transaction status from Pesapal:', error);
      throw new Error('Failed to get transaction status');
    }
  }

  /**
   * Public helper to check access token validity (used for diagnostics).
   * Returns the raw token string when successful.
   */
  async checkAccessToken(): Promise<string> {
    return await this.getAccessToken();
  }

  /**
   * Generate unique transaction reference
   */
  generateReference(): string {
    return `EOU-${Date.now()}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
  }
}

export const pesapalService = new PesapalService();
