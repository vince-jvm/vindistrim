import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import { getVindiPayService } from '@/lib/vindipay';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/components/ui/use-toast';
import { Loader2, CheckCircle, AlertCircle } from 'lucide-react';

const PaymentSuccess: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user, refreshProfile } = useAuth();
  const { toast } = useToast();
  const [status, setStatus] = useState<'loading' | 'success' | 'error'>('loading');
  const [message, setMessage] = useState('Verifying your payment...');

  useEffect(() => {
    const verifyPayment = async () => {
      try {
        const reference = searchParams.get('ref');
        const transaction_id = searchParams.get('transaction_id');

        if (!reference) {
          setStatus('error');
          setMessage('No payment reference provided.');
          return;
        }

        // Verify payment with VindiPay
        const vindipayService = getVindiPayService();
        const paymentStatus = await vindipayService.checkPaymentStatus(reference);

        if (paymentStatus.status === 'completed') {
          // Payment successful - activate subscription
          if (user?.id) {
            const { data: subscription } = await supabase
              .from('app_subscriptions')
              .select('id, plan')
              .eq('transaction_reference', reference)
              .eq('user_id', user.id)
              .maybeSingle();

            if (subscription) {
              // Activate subscription
              const now = new Date().toISOString();
              const periodEnd = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();

              const { error: updateError } = await supabase
                .from('app_subscriptions')
                .update({
                  status: 'active',
                  current_period_start: now,
                  current_period_end: periodEnd,
                })
                .eq('id', subscription.id);

              if (updateError) {
                throw updateError;
              }

              // Update user subscription
              await supabase.from('users').update({
                subscription: subscription.plan,
                subscription_ends_at: periodEnd,
              }).eq('id', user.id);

              await refreshProfile();
            }
          }

          setStatus('success');
          setMessage(
            'Payment successful! Your subscription has been activated. Redirecting to dashboard...'
          );

          // Redirect to dashboard after 3 seconds
          setTimeout(() => {
            navigate('/');
          }, 3000);
        } else if (paymentStatus.status === 'pending') {
          setStatus('loading');
          setMessage(
            'Payment is pending. We will activate your subscription once the payment is confirmed. Please check your email for updates.'
          );

          // Redirect after 5 seconds
          setTimeout(() => {
            navigate('/');
          }, 5000);
        } else {
          setStatus('error');
          setMessage(
            paymentStatus.message || 'Payment verification failed. Please contact support.'
          );
        }
      } catch (error) {
        console.error('Payment verification error:', error);
        setStatus('error');
        setMessage(
          error instanceof Error
            ? error.message
            : 'An error occurred while verifying your payment. Please contact support.'
        );
      }
    };

    verifyPayment();
  }, [searchParams, user?.id, navigate, refreshProfile]);

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-950 via-gray-900 to-black flex items-center justify-center p-4">
      <div className="max-w-md w-full">
        <div className="bg-gray-900/80 border border-gray-800 rounded-3xl p-8 text-center space-y-6 shadow-2xl">
          {status === 'loading' && (
            <>
              <Loader2 className="w-16 h-16 text-blue-500 animate-spin mx-auto" />
              <h1 className="text-2xl font-bold text-white">Payment Processing</h1>
              <p className="text-gray-400">{message}</p>
            </>
          )}

          {status === 'success' && (
            <>
              <CheckCircle className="w-16 h-16 text-green-500 mx-auto" />
              <h1 className="text-2xl font-bold text-white">Payment Successful!</h1>
              <p className="text-gray-400">{message}</p>
              <div className="pt-4 border-t border-gray-800">
                <p className="text-sm text-gray-500">
                  You will be redirected to your dashboard shortly...
                </p>
              </div>
            </>
          )}

          {status === 'error' && (
            <>
              <AlertCircle className="w-16 h-16 text-red-500 mx-auto" />
              <h1 className="text-2xl font-bold text-white">Payment Failed</h1>
              <p className="text-gray-400">{message}</p>
              <button
                onClick={() => navigate('/')}
                className="mt-4 w-full px-6 py-2 bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-700 hover:to-purple-700 text-white font-semibold rounded-lg transition-all"
              >
                Return to Dashboard
              </button>
            </>
          )}
        </div>

        <div className="mt-6 text-center text-sm text-gray-500">
          <p>Payment powered by VindiPay</p>
        </div>
      </div>
    </div>
  );
};

export default PaymentSuccess;
