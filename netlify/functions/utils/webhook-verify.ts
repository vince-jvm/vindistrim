/**
 * Server-side webhook verification utilities
 * For use in Netlify functions and backend APIs only
 */

import { createHmac } from 'crypto';

/**
 * Verify VindiPay webhook signature
 * @param payload - The webhook payload as a string
 * @param signature - The signature to verify
 * @param secret - The webhook secret key
 * @returns true if signature is valid, false otherwise
 */
export function verifyVindiPayWebhookSignature(
  payload: string,
  signature: string,
  secret: string
): boolean {
  try {
    const hash = createHmac('sha256', secret)
      .update(payload)
      .digest('hex');
    
    // Use timing-safe comparison to prevent timing attacks
    return constantTimeCompare(hash, signature);
  } catch (error) {
    console.error('Webhook verification error:', error);
    return false;
  }
}

/**
 * Timing-safe string comparison to prevent timing attacks
 */
function constantTimeCompare(a: string, b: string): boolean {
  if (a.length !== b.length) {
    return false;
  }

  let result = 0;
  for (let i = 0; i < a.length; i++) {
    result |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }

  return result === 0;
}

/**
 * Verify OpenAI webhook signature
 * @param payload - The webhook payload as a string
 * @param signature - The X-Signature-Ed25519 header from OpenAI
 * @param timestamp - The X-Signature-Timestamp header from OpenAI
 * @param secret - The OpenAI webhook secret
 * @returns true if signature is valid, false otherwise
 */
export function verifyOpenAIWebhookSignature(
  payload: string,
  signature: string,
  timestamp: string,
  secret: string
): boolean {
  try {
    const signedContent = `${timestamp}.${payload}`;
    const hash = createHmac('sha256', secret)
      .update(signedContent)
      .digest('hex');
    
    return constantTimeCompare(hash, signature);
  } catch (error) {
    console.error('OpenAI webhook verification error:', error);
    return false;
  }
}

/**
 * Verify generic HMAC-SHA256 webhook signature
 * @param payload - The webhook payload as a string
 * @param signature - The signature to verify (hex or base64)
 * @param secret - The webhook secret
 * @param encoding - The signature encoding format ('hex' or 'base64')
 * @returns true if signature is valid, false otherwise
 */
export function verifyHmacWebhookSignature(
  payload: string,
  signature: string,
  secret: string,
  encoding: 'hex' | 'base64' = 'hex'
): boolean {
  try {
    const hash = createHmac('sha256', secret)
      .update(payload)
      .digest(encoding);
    
    return constantTimeCompare(hash, signature);
  } catch (error) {
    console.error('HMAC webhook verification error:', error);
    return false;
  }
}
