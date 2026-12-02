# VindiPay Quick Reference

## Environment Variables
```env
VITE_VINDIPAY_API_KEY=pk_live_e2804218b76f448c8af52fffb04447c2d58fea88a3de0be2
VITE_VINDIPAY_API_SECRET=12acaafe540c0e1f0c2665b2eac8ff9ebcf7c4ea72e28a7eb45dcdda670e2e403270af64d0b97ef99c168d0b80b1af0a4fc88cdc71d4d07a3a3cbeccd11537ef
VITE_VINDIPAY_WEBHOOK_SECRET=your-webhook-secret-here
VITE_VINDIPAY_ENVIRONMENT=production
```

## API Usage Examples

### Initiate Payment (Subscription)
```typescript
import { getVindiPayService } from '@/lib/vindipay';

const vindipay = getVindiPayService();
const response = await vindipay.initiatePayment({
  amount: 75.99,
  currency: 'USD',
  description: 'Pro Plan Subscription',
  customer_email: 'user@example.com',
  customer_name: 'John Doe',
  reference: 'VIND-SUB-userid-timestamp',
  metadata: {
    user_id: 'userid',
    plan: 'pro',
  },
});

// Redirect user to payment
window.location.href = response.authorization_url;
```

### Check Payment Status
```typescript
const status = await vindipay.checkPaymentStatus('VIND-SUB-userid-123');
console.log(status.status); // 'completed', 'pending', 'failed'
```

### Process Refund
```typescript
const refund = await vindipay.processRefund('VIND-SUB-userid-123', 50); // $50 partial refund
console.log(refund.refund_id);
```

## Component Usage

### VindiPayCheckout Component
```tsx
import VindiPayCheckout from '@/components/VindiPayCheckout';

<VindiPayCheckout
  amount={75.99}
  currency="USD"
  description="Pro Plan Subscription"
  customerEmail={user.email}
  customerName={user.name}
  customerPhone={user.phone}
  reference={`VIND-SUB-${user.id}-${Date.now()}`}
  metadata={{ plan: 'pro' }}
  onSuccess={(txnId, ref) => {
    console.log('Payment successful:', txnId);
  }}
  onError={(error) => {
    console.error('Payment failed:', error);
  }}
/>
```

## Backend Endpoints

### POST /.netlify/functions/vindipay-initiate
```javascript
// Request
{
  "amount": 75.99,
  "currency": "USD",
  "description": "Pro Plan Subscription",
  "customer_email": "user@example.com",
  "customer_name": "John Doe",
  "customer_phone": "+1234567890",
  "reference": "VIND-SUB-userid-timestamp",
  "plan_id": "pro",
  "user_id": "user-uuid",
  "subscription_type": "app"
}

// Response
{
  "status": "pending",
  "reference": "VIND-SUB-userid-timestamp",
  "transaction_id": "vp_xxxxx",
  "authorization_url": "https://vindipay.com/pay/...",
  "amount": 75.99,
  "currency": "USD"
}
```

## Database Queries

### Find Transaction
```sql
SELECT * FROM vindipay_transactions 
WHERE reference = 'VIND-SUB-userid-timestamp';
```

### Get User Transactions
```sql
SELECT * FROM vindipay_transactions 
WHERE user_id = 'user-uuid' 
ORDER BY created_at DESC;
```

### Transaction Status Summary
```sql
SELECT status, COUNT(*) as count, SUM(amount) as total
FROM vindipay_transactions 
WHERE DATE(created_at) = CURRENT_DATE
GROUP BY status;
```

## Error Handling

```typescript
try {
  const response = await vindipay.initiatePayment(paymentData);
} catch (error) {
  if (error.message.includes('API')) {
    // API configuration error
  } else if (error.message.includes('validation')) {
    // Invalid payment data
  } else {
    // Network or other error
  }
}
```

## Webhook Events

### payment.success
- Activates subscription
- Updates user plan
- Creates/updates transaction record

### payment.failed
- Marks transaction as failed
- Notifies user
- Logs failure reason

### refund.completed
- Cancels subscription
- Updates transaction status
- Notifies user

## Payment State Flow

```
User Initiates → Payment Pending → VindiPay Processing
  ↓                                  ↓
Webhook Received → Transaction Created/Updated → Subscription Activated
  ↓
Payment Success Page → Auto-redirect after 3s
```

## Testing Workflow

```bash
# 1. Setup
export VITE_VINDIPAY_ENVIRONMENT=sandbox
export VITE_VINDIPAY_API_KEY=pk_test_xxxxx

# 2. Start dev server
npm run dev

# 3. Navigate to subscription modal
# Click "Upgrade" → Select Plan → Choose VindiPay

# 4. Use VindiPay test card
# Card: 4242 4242 4242 4242
# Exp: Any future date
# CVC: Any 3 digits

# 5. Verify in database
SELECT * FROM vindipay_transactions ORDER BY created_at DESC LIMIT 1;
```

## Common Issues & Solutions

| Issue | Solution |
|-------|----------|
| 401 Unauthorized | Check API key in .env |
| Payment not activating | Check webhook URL and secret |
| Webhook not received | Verify webhook configuration in VindiPay dashboard |
| Amount mismatch | Ensure amount is in correct currency format |
| CORS errors | Check backend CORS headers |
| User not found | Verify user_id exists before payment |

## Resources

- **API Reference**: https://docs.vindipay.com/api
- **Dashboard**: https://dashboard.vindipay.com
- **Support**: support@vindipay.com
- **Status**: https://status.vindipay.com
- **Integration Guide**: `VINDIPAY_INTEGRATION_GUIDE.md`

## File Structure

```
src/
├── lib/
│   └── vindipay.ts                    # Service
├── components/
│   └── VindiPayCheckout.tsx           # Component
├── pages/
│   ├── PaymentSuccess.tsx             # Success page
│   └── api/vindipay/
│       ├── initiate.ts                # Payment init
│       └── webhook.ts                 # Webhook handler
└── contexts/
    └── CartContext.tsx                # Checkout integration
```

---
**Last Updated**: June 10, 2026
