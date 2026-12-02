import React, { useState, useCallback } from 'react';
import { getVindiPayService } from '@/lib/vindipay';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/use-toast';
import { Loader2, AlertCircle, CheckCircle, CreditCard } from 'lucide-react';

export interface VindiPayCheckoutProps {
  amount: number;
  currency?: string;
  description: string;
  customerEmail: string;
  customerName: string;
  customerPhone?: string;
  reference: string;
  metadata?: Record<string, any>;
  onSuccess?: (transactionId: string, reference: string) => void;
  onError?: (error: string) => void;
  onPending?: () => void;
}

export const VindiPayCheckout: React.FC<VindiPayCheckoutProps> = ({
  amount,
  currency = 'USD',
  description,
  customerEmail,
  customerName,
  customerPhone,
  reference,
  metadata,
  onSuccess,
  onError,
  onPending,
}) => {
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [paymentStatus, setPaymentStatus] = useState<'idle' | 'processing' | 'success' | 'error'>(
    'idle'
  );
  const [errorMessage, setErrorMessage] = useState<string>('');

  const handlePayment = useCallback(async () => {
    setLoading(true);
    setPaymentStatus('processing');
    setErrorMessage('');
    onPending?.();

    try {
      const vindipayService = getVindiPayService();

      // Validate API key
      if (!vindipayService) {
        throw new Error('VindiPay service not properly configured');
      }

      // Initiate payment
      const paymentResponse = await vindipayService.initiatePayment({
        amount,
        currency,
        description,
        customer_email: customerEmail,
        customer_name: customerName,
        customer_phone: customerPhone,
        reference,
        metadata,
        return_url: `${window.location.origin}/payment-success?ref=${reference}`,
        webhook_url: `${window.location.origin}/api/vindipay/webhook`,
      });

      if (paymentResponse.authorization_url) {
        // Redirect to payment authorization page
        window.location.href = paymentResponse.authorization_url;
      } else {
        // Payment pending - show success message
        setPaymentStatus('success');
        toast({
          title: 'Payment Initiated',
          description: `Transaction ID: ${paymentResponse.transaction_id}`,
        });
        onSuccess?.(paymentResponse.transaction_id, paymentResponse.reference);
      }
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : 'Payment failed. Please try again.';
      setErrorMessage(errorMsg);
      setPaymentStatus('error');
      toast({
        title: 'Payment Error',
        description: errorMsg,
        variant: 'destructive',
      });
      onError?.(errorMsg);
    } finally {
      setLoading(false);
    }
  }, [amount, currency, description, customerEmail, customerName, customerPhone, reference, metadata, onSuccess, onError, onPending, toast]);

  return (
    <div className="w-full space-y-4">
      {paymentStatus === 'error' && errorMessage && (
        <div className="flex items-start gap-2 p-4 bg-red-500/10 border border-red-500/30 rounded-lg">
          <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
          <div className="flex-1">
            <p className="text-sm font-medium text-red-600">Payment Error</p>
            <p className="text-sm text-red-500/80">{errorMessage}</p>
          </div>
        </div>
      )}

      {paymentStatus === 'success' && (
        <div className="flex items-start gap-2 p-4 bg-green-500/10 border border-green-500/30 rounded-lg">
          <CheckCircle className="w-5 h-5 text-green-600 flex-shrink-0 mt-0.5" />
          <div className="flex-1">
            <p className="text-sm font-medium text-green-600">Payment Successful</p>
            <p className="text-sm text-green-500/80">Your payment has been processed successfully.</p>
          </div>
        </div>
      )}

      <div className="space-y-2">
        <div className="flex justify-between text-sm">
          <span className="text-muted-foreground">Amount:</span>
          <span className="font-semibold">
            {currency} {amount.toFixed(2)}
          </span>
        </div>
        <div className="flex justify-between text-sm">
          <span className="text-muted-foreground">Reference:</span>
          <span className="font-mono text-xs">{reference}</span>
        </div>
        <div className="flex justify-between text-sm">
          <span className="text-muted-foreground">Customer:</span>
          <span>{customerName}</span>
        </div>
      </div>

      <Button
        onClick={handlePayment}
        disabled={loading || paymentStatus === 'success'}
        className="w-full h-11 bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-700 hover:to-purple-700"
        size="lg"
      >
        {loading ? (
          <>
            <Loader2 className="w-4 h-4 mr-2 animate-spin" />
            Processing Payment...
          </>
        ) : paymentStatus === 'success' ? (
          <>
            <CheckCircle className="w-4 h-4 mr-2" />
            Payment Complete
          </>
        ) : (
          <>
            <CreditCard className="w-4 h-4 mr-2" />
            Pay {currency} {amount.toFixed(2)}
          </>
        )}
      </Button>

      <p className="text-xs text-center text-muted-foreground">
        Secure payment powered by VindiPay. Your payment information is encrypted and secure.
      </p>
    </div>
  );
};

export default VindiPayCheckout;
