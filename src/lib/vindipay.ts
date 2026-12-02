/**
 * VindiPay Payment Gateway Integration
 * Handles all payment processing through VindiPay
 */

export interface VindiPayConfig {
  apiKey: string;
  apiSecret: string;
  webhookSecret: string;
  environment: 'sandbox' | 'production';
}

export interface VindiPayPaymentRequest {
  amount: number;
  currency: string;
  description: string;
  customer_email: string;
  customer_name: string;
  customer_phone?: string;
  reference: string;
  metadata?: Record<string, any>;
  return_url?: string;
  webhook_url?: string;
}

export interface VindiPayPaymentResponse {
  status: 'success' | 'pending' | 'failed';
  reference: string;
  transaction_id: string;
  authorization_url?: string;
  amount: number;
  currency: string;
  created_at: string;
  metadata?: Record<string, any>;
}

export interface VindiPayTransactionStatus {
  status: 'pending' | 'completed' | 'failed' | 'cancelled' | 'refunded';
  reference: string;
  transaction_id: string;
  amount: number;
  currency: string;
  timestamp: string;
  message?: string;
}

export interface VindiPayWebhookPayload {
  event: 'payment.success' | 'payment.failed' | 'payment.pending' | 'refund.completed';
  transaction_id: string;
  reference: string;
  amount: number;
  currency: string;
  status: string;
  timestamp: string;
  metadata?: Record<string, any>;
}

class VindiPayService {
  private config: VindiPayConfig;
  private baseUrl: string;

  constructor(config: VindiPayConfig) {
    this.config = config;
    this.baseUrl =
      config.environment === 'production'
        ? 'https://api.vindipay.com/v1'
        : 'https://sandbox.vindipay.com/v1';
  }

  /**
   * Initialize a payment with VindiPay
   */
  async initiatePayment(paymentRequest: VindiPayPaymentRequest): Promise<VindiPayPaymentResponse> {
    try {
      const response = await fetch(`${this.baseUrl}/charges`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.config.apiKey}`,
          'X-API-Key': this.config.apiKey,
        },
        body: JSON.stringify({
          amount: Math.round(paymentRequest.amount * 100), // Convert to cents
          currency: paymentRequest.currency || 'USD',
          description: paymentRequest.description,
          email: paymentRequest.customer_email,
          name: paymentRequest.customer_name,
          phone: paymentRequest.customer_phone,
          reference: paymentRequest.reference,
          metadata: paymentRequest.metadata,
          redirect_url: paymentRequest.return_url || `${window.location.origin}/payment-success`,
          webhook_url:
            paymentRequest.webhook_url || `${window.location.origin}/api/vindipay/webhook`,
        }),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || `Payment initiation failed with status ${response.status}`);
      }

      const data = await response.json();
      return {
        status: data.status || 'pending',
        reference: data.reference,
        transaction_id: data.id,
        authorization_url: data.authorization_url || data.redirect_url,
        amount: paymentRequest.amount,
        currency: paymentRequest.currency || 'USD',
        created_at: new Date().toISOString(),
        metadata: paymentRequest.metadata,
      };
    } catch (error) {
      console.error('VindiPay initiation error:', error);
      throw error;
    }
  }

  /**
   * Check payment status
   */
  async checkPaymentStatus(reference: string): Promise<VindiPayTransactionStatus> {
    try {
      const response = await fetch(`${this.baseUrl}/charges/${reference}`, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${this.config.apiKey}`,
          'X-API-Key': this.config.apiKey,
        },
      });

      if (!response.ok) {
        throw new Error(`Failed to check payment status: ${response.status}`);
      }

      const data = await response.json();
      return {
        status: this.mapVindiPayStatus(data.status),
        reference: data.reference,
        transaction_id: data.id,
        amount: data.amount / 100, // Convert from cents
        currency: data.currency,
        timestamp: data.created_at,
        message: data.message,
      };
    } catch (error) {
      console.error('VindiPay status check error:', error);
      throw error;
    }
  }

  /**
   * Process a refund
   */
  async processRefund(reference: string, amount?: number): Promise<{
    status: string;
    refund_id: string;
    amount: number;
  }> {
    try {
      const response = await fetch(`${this.baseUrl}/charges/${reference}/refund`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.config.apiKey}`,
          'X-API-Key': this.config.apiKey,
        },
        body: JSON.stringify({
          amount: amount ? Math.round(amount * 100) : undefined,
        }),
      });

      if (!response.ok) {
        throw new Error(`Refund failed with status ${response.status}`);
      }

      const data = await response.json();
      return {
        status: data.status,
        refund_id: data.id,
        amount: data.amount / 100,
      };
    } catch (error) {
      console.error('VindiPay refund error:', error);
      throw error;
    }
  }

  /**
   * Verify webhook signature
   * NOTE: This method is server-side only and should not be called from browser code
   * Use a Netlify function or backend API endpoint to verify webhooks instead
   */
  verifyWebhookSignature(payload: string, signature: string): boolean {
    // This is a placeholder for server-side verification
    // In production, this should be handled by a Netlify function or backend API
    console.warn('verifyWebhookSignature called in browser context - this should only run on server');
    
    // For now, we'll always return false to prevent security issues
    // The actual verification happens on the server-side webhook handler
    return false;
  }

  /**
   * Map VindiPay status to standard status
   */
  private mapVindiPayStatus(
    status: string
  ): 'pending' | 'completed' | 'failed' | 'cancelled' | 'refunded' {
    const statusMap: Record<string, 'pending' | 'completed' | 'failed' | 'cancelled' | 'refunded'> = {
      pending: 'pending',
      processing: 'pending',
      success: 'completed',
      completed: 'completed',
      failed: 'failed',
      cancelled: 'cancelled',
      refunded: 'refunded',
    };
    return statusMap[status.toLowerCase()] || 'pending';
  }
}

// Initialize VindiPay service
export const getVindiPayService = (config?: Partial<VindiPayConfig>): VindiPayService => {
  const defaultConfig: VindiPayConfig = {
    apiKey: import.meta.env.VITE_VINDIPAY_API_KEY || '',
    apiSecret: import.meta.env.VITE_VINDIPAY_API_SECRET || '',
    webhookSecret: import.meta.env.VITE_VINDIPAY_WEBHOOK_SECRET || 'webhook_secret',
    environment: (import.meta.env.VITE_VINDIPAY_ENVIRONMENT as 'sandbox' | 'production') || 'production',
    ...config,
  };

  return new VindiPayService(defaultConfig);
};

export default VindiPayService;
