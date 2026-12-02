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

class VindiPayService {
  private config: VindiPayConfig;
  private baseUrl: string;

  constructor(config: VindiPayConfig) {
    this.config = config;
    this.baseUrl = config.environment === 'production'
      ? 'https://api.vindipay.com/v1'
      : 'https://sandbox.vindipay.com/v1';
  }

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
          amount: Math.round(paymentRequest.amount * 100),
          currency: paymentRequest.currency || 'USD',
          description: paymentRequest.description,
          email: paymentRequest.customer_email,
          name: paymentRequest.customer_name,
          phone: paymentRequest.customer_phone,
          reference: paymentRequest.reference,
          metadata: paymentRequest.metadata,
          redirect_url: paymentRequest.return_url,
          webhook_url: paymentRequest.webhook_url,
        }),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.message || `Payment initiation failed with status ${response.status}`);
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
}

export const getVindiPayService = (config?: Partial<VindiPayConfig>): VindiPayService => {
  const defaultConfig: VindiPayConfig = {
    apiKey: process.env.VITE_VINDIPAY_API_KEY || process.env.VINDIPAY_API_KEY || '',
    apiSecret: process.env.VITE_VINDIPAY_API_SECRET || process.env.VINDIPAY_API_SECRET || '',
    webhookSecret: process.env.VITE_VINDIPAY_WEBHOOK_SECRET || process.env.VINDIPAY_WEBHOOK_SECRET || 'webhook_secret',
    environment: (process.env.VITE_VINDIPAY_ENVIRONMENT || process.env.VINDIPAY_ENVIRONMENT || 'production') as 'sandbox' | 'production',
    ...config,
  };

  return new VindiPayService(defaultConfig);
};

export default VindiPayService;
