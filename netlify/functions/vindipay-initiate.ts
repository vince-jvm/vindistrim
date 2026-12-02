import { Handler } from '@netlify/functions';
import { getVindiPayService } from './utils/vindipay';

/**
 * VindiPay Payment Initiation Endpoint
 * Initiates a payment through VindiPay
 * Frontend sends payment details, backend processes securely
 */

interface InitiatePaymentRequest {
  amount: number;
  currency: string;
  description: string;
  customer_email: string;
  customer_name: string;
  customer_phone?: string;
  reference: string;
  plan_id?: string;
  user_id: string;
  subscription_type?: 'app' | 'product';
}

const handler: Handler = async (event, context) => {
  // Handle CORS
  if (event.httpMethod === 'OPTIONS') {
    return {
      statusCode: 200,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      },
    };
  }

  if (event.httpMethod !== 'POST') {
    return {
      statusCode: 405,
      body: JSON.stringify({ error: 'Method not allowed' }),
    };
  }

  try {
    const requestBody: InitiatePaymentRequest = JSON.parse(event.body || '{}');

    // Validate required fields
    const requiredFields = [
      'amount',
      'currency',
      'description',
      'customer_email',
      'customer_name',
      'reference',
      'user_id',
    ];
    for (const field of requiredFields) {
      if (!requestBody[field as keyof InitiatePaymentRequest]) {
        return {
          statusCode: 400,
          body: JSON.stringify({
            error: `Missing required field: ${field}`,
          }),
        };
      }
    }

    // Validate amount
    if (requestBody.amount <= 0) {
      return {
        statusCode: 400,
        body: JSON.stringify({ error: 'Amount must be greater than 0' }),
      };
    }

    // Initialize VindiPay service
    const vindipayService = getVindiPayService();

    // Prepare payment metadata
    const metadata = {
      user_id: requestBody.user_id,
      plan_id: requestBody.plan_id,
      subscription_type: requestBody.subscription_type || 'app',
      timestamp: new Date().toISOString(),
    };

    // Initiate payment
    const paymentResponse = await vindipayService.initiatePayment({
      amount: requestBody.amount,
      currency: requestBody.currency,
      description: requestBody.description,
      customer_email: requestBody.customer_email,
      customer_name: requestBody.customer_name,
      customer_phone: requestBody.customer_phone,
      reference: requestBody.reference,
      metadata,
      return_url: `${process.env.VITE_APP_URL || 'http://localhost:5173'}/payment-success?ref=${requestBody.reference}`,
      webhook_url: `${process.env.VITE_APP_URL || 'http://localhost:5173'}/.netlify/functions/vindipay-webhook`,
    });

    return {
      statusCode: 200,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
      },
      body: JSON.stringify(paymentResponse),
    };
  } catch (error) {
    console.error('Payment initiation error:', error);
    return {
      statusCode: 500,
      body: JSON.stringify({
        error: 'Failed to initiate payment',
        details: error instanceof Error ? error.message : 'Unknown error',
      }),
    };
  }
};

export { handler };
