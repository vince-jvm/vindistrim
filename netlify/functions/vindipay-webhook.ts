import { Handler } from '@netlify/functions';
import { verifyVindiPayWebhookSignature } from './utils/webhook-verify';
import { createClient } from '@supabase/supabase-js';

/**
 * VindiPay Webhook Handler
 * Processes webhook events from VindiPay payment gateway
 * - Verifies webhook signature
 * - Updates payment status in database
 * - Triggers subscription creation/update
 */

// Initialize Supabase client
const supabase = createClient(
  process.env.VITE_SUPABASE_URL || '',
  process.env.VITE_SUPABASE_ANON_KEY || ''
);

const handler: Handler = async (event, context) => {
  // Handle CORS preflight
  if (event.httpMethod === 'OPTIONS') {
    return {
      statusCode: 200,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, X-VindiPay-Signature',
      },
    };
  }

  // Only accept POST requests
  if (event.httpMethod !== 'POST') {
    return {
      statusCode: 405,
      body: JSON.stringify({ error: 'Method not allowed' }),
    };
  }

  try {
    const payload = event.body || '';
    const signature = event.headers['x-vindipay-signature'] || '';
    const secret = process.env.VITE_VINDIPAY_WEBHOOK_SECRET || '';

    if (!payload || !signature) {
      return {
        statusCode: 400,
        body: JSON.stringify({ error: 'Missing payload or signature' }),
      };
    }

    // Verify webhook signature
    const isValid = verifyVindiPayWebhookSignature(payload, signature, secret);

    if (!isValid) {
      console.error('Invalid VindiPay webhook signature');
      return {
        statusCode: 401,
        body: JSON.stringify({ error: 'Invalid signature' }),
      };
    }

    const webhookData = JSON.parse(payload);

    // Log webhook event
    console.log('VindiPay Webhook Event:', {
      event: webhookData.event,
      reference: webhookData.reference,
      status: webhookData.status,
    });

    // Handle payment success event
    if (webhookData.event === 'payment.success') {
      await handlePaymentSuccess(webhookData);
    }

    // Handle payment failure event
    if (webhookData.event === 'payment.failed') {
      await handlePaymentFailure(webhookData);
    }

    // Handle refund completion event
    if (webhookData.event === 'refund.completed') {
      await handleRefundCompleted(webhookData);
    }

    return {
      statusCode: 200,
      body: JSON.stringify({
        success: true,
        message: 'Webhook processed successfully',
      }),
    };
  } catch (error) {
    console.error('Webhook processing error:', error);
    return {
      statusCode: 500,
      body: JSON.stringify({
        error: 'Webhook processing failed',
        details: error instanceof Error ? error.message : 'Unknown error',
      }),
    };
  }
};

/**
 * Handle successful payment
 */
async function handlePaymentSuccess(webhookData: any) {
  const { reference, transaction_id, amount, metadata } = webhookData;

  try {
    // Extract metadata
    const userId = metadata?.user_id;
    const planId = metadata?.plan_id;
    const subscriptionType = metadata?.subscription_type || 'app'; // app or product

    if (!userId) {
      console.error('Payment success: Missing user_id in metadata');
      return;
    }

    // Record payment transaction
    const { error: transactionError } = await supabase.from('vindipay_transactions').insert({
      user_id: userId,
      reference,
      transaction_id,
      amount: amount / 100, // Convert from cents
      status: 'completed',
      type: subscriptionType,
      metadata,
      created_at: new Date().toISOString(),
    });

    if (transactionError) {
      console.error('Error recording transaction:', transactionError);
    }

    // Handle app subscription
    if (subscriptionType === 'app' && planId) {
      const { error: subscriptionError } = await supabase.from('app_subscriptions').insert({
        user_id: userId,
        plan: planId,
        status: 'active',
        payment_method: 'vindipay',
        transaction_reference: reference,
        current_period_start: new Date().toISOString(),
        current_period_end: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(), // 30 days
        created_at: new Date().toISOString(),
      });

      if (subscriptionError) {
        console.error('Error creating subscription:', subscriptionError);
      }
    }

    // Handle product order
    if (subscriptionType === 'product') {
      const { error: orderError } = await supabase.from('orders').insert({
        user_id: userId,
        status: 'completed',
        payment_method: 'vindipay',
        transaction_reference: reference,
        amount: amount / 100,
        created_at: new Date().toISOString(),
      });

      if (orderError) {
        console.error('Error creating order:', orderError);
      }
    }

    console.log(`Payment processed successfully for user ${userId}`);
  } catch (error) {
    console.error('Error handling payment success:', error);
  }
}

/**
 * Handle failed payment
 */
async function handlePaymentFailure(webhookData: any) {
  const { reference, transaction_id, metadata } = webhookData;

  try {
    const userId = metadata?.user_id;

    if (!userId) {
      console.error('Payment failure: Missing user_id in metadata');
      return;
    }

    // Record failed transaction
    const { error: transactionError } = await supabase.from('vindipay_transactions').insert({
      user_id: userId,
      reference,
      transaction_id,
      status: 'failed',
      metadata,
      created_at: new Date().toISOString(),
    });

    if (transactionError) {
      console.error('Error recording failed transaction:', transactionError);
    }

    console.log(`Payment failed for user ${userId}`);
  } catch (error) {
    console.error('Error handling payment failure:', error);
  }
}

/**
 * Handle completed refund
 */
async function handleRefundCompleted(webhookData: any) {
  const { reference, transaction_id, metadata } = webhookData;

  try {
    const userId = metadata?.user_id;

    if (!userId) {
      console.error('Refund completed: Missing user_id in metadata');
      return;
    }

    // Update transaction status to refunded
    const { error: updateError } = await supabase
      .from('vindipay_transactions')
      .update({ status: 'refunded' })
      .eq('transaction_id', transaction_id);

    if (updateError) {
      console.error('Error updating refunded transaction:', updateError);
    }

    // Cancel active subscription if it exists
    const { error: subscriptionError } = await supabase
      .from('app_subscriptions')
      .update({ status: 'cancelled' })
      .eq('transaction_reference', reference)
      .eq('user_id', userId);

    if (subscriptionError) {
      console.error('Error cancelling subscription:', subscriptionError);
    }

    console.log(`Refund completed for user ${userId}`);
  } catch (error) {
    console.error('Error handling refund completion:', error);
  }
}

export { handler };
