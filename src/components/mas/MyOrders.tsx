import React, { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { useAppContext } from '@/contexts/AppContext';
import {
  Package, Clock, Check, Truck, XCircle, RotateCcw, CheckCircle,
  ArrowLeft, Loader2, ShoppingBag, ChevronRight, MapPin, Mail, Store
} from 'lucide-react';
import { toast } from '@/components/ui/use-toast';
import { formatMinorUnits } from '@/lib/currency';

interface Order {
  id: string;
  status: string;
  store_id?: string;
  store_name?: string;
  currency?: string;
  payment_method?: string;
  payment_reference?: string;
  payment_confirmed_at?: string;
  subtotal: number;
  tax: number;
  shipping: number;
  total: number;
  shipping_address: any;
  notes: string;
  created_at: string;
  items?: any[];
}

const formatKwacha = (cents: number) => `K${(cents / 100).toFixed(2)}`;

const statusConfig: Record<string, { bg: string; text: string; border: string; icon: React.ReactNode; label: string; step: number }> = {
  pending: { bg: 'bg-amber-500/15', text: 'text-amber-400', border: 'border-amber-500/30', icon: <Clock className="w-4 h-4" />, label: 'Pending Payment', step: 1 },
  paid: { bg: 'bg-emerald-500/15', text: 'text-emerald-400', border: 'border-emerald-500/30', icon: <CheckCircle className="w-4 h-4" />, label: 'Payment Confirmed', step: 2 },
  shipped: { bg: 'bg-blue-500/15', text: 'text-blue-400', border: 'border-blue-500/30', icon: <Truck className="w-4 h-4" />, label: 'Shipped', step: 3 },
  delivered: { bg: 'bg-purple-500/15', text: 'text-purple-400', border: 'border-purple-500/30', icon: <Check className="w-4 h-4" />, label: 'Delivered', step: 4 },
  cancelled: { bg: 'bg-red-500/15', text: 'text-red-400', border: 'border-red-500/30', icon: <XCircle className="w-4 h-4" />, label: 'Cancelled', step: 0 },
  refunded: { bg: 'bg-gray-500/15', text: 'text-gray-400', border: 'border-gray-500/30', icon: <RotateCcw className="w-4 h-4" />, label: 'Refunded', step: 0 },
};

const trackingSteps = [
  { key: 'pending', label: 'Order Placed', icon: <Package className="w-4 h-4" /> },
  { key: 'paid', label: 'Payment Confirmed', icon: <CheckCircle className="w-4 h-4" /> },
  { key: 'shipped', label: 'Shipped', icon: <Truck className="w-4 h-4" /> },
  { key: 'delivered', label: 'Delivered', icon: <Check className="w-4 h-4" /> },
];

const MyOrders: React.FC = () => {
  const { profile, user } = useAuth();
  const { setCurrentView } = useAppContext();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const confirmReceipt = async (orderId: string) => {
    const { error } = await supabase
      .from('ecom_orders')
      .update({ status: 'delivered', updated_at: new Date().toISOString() })
      .eq('id', orderId)
      .eq('status', 'shipped');

    if (error) {
      toast({ title: 'Unable to confirm receipt', description: error.message || 'Please try again.' });
      return;
    }

    setOrders((prev) => prev.map((order) => (order.id === orderId ? { ...order, status: 'delivered' } : order)));
    setSelectedOrder((prev) => (prev && prev.id === orderId ? { ...prev, status: 'delivered' } : prev));
    toast({ title: 'Receipt confirmed', description: 'Thanks. Your delivery has been confirmed.' });
  };

  useEffect(() => {
    let customerId: string | null = null;
    let orderChannel: typeof supabase.channel | null = null;

    const fetchOrders = async () => {
      try {
      if (!profile?.email && !user?.id) { setLoading(false); return; }
      setLoadError(null);

      let customerQuery = supabase.from('ecom_customers').select('id').limit(1);
      if (user?.id) {
        customerQuery = customerQuery.eq('user_id', user.id);
      } else {
        customerQuery = customerQuery.eq('email', profile!.email.trim().toLowerCase());
      }
      let { data: customer, error: customerError } = await customerQuery.maybeSingle();

      if (!customer && !customerError && profile?.email && user?.id) {
        const fallback = await supabase
          .from('ecom_customers')
          .select('id')
          .eq('email', profile.email.trim().toLowerCase())
          .maybeSingle();
        customer = fallback.data;
        customerError = fallback.error;
      }

      if (customerError) throw customerError;

      if (!customer) { setLoading(false); return; }
      customerId = customer.id;

      const { data: ordersData, error: ordersError } = await supabase
        .from('ecom_orders')
        .select('*')
        .eq('customer_id', customer.id)
        .order('created_at', { ascending: false });
      if (ordersError) throw ordersError;

      if (ordersData) {
        const withItems = await Promise.all(ordersData.map(async (order: any) => {
          const { data: items, error: itemsError } = await supabase.from('ecom_order_items').select('*').eq('order_id', order.id);
          if (itemsError) throw itemsError;
          return { ...order, items: items || [] };
        }));
        setOrders(withItems);
      }
      setLoading(false);
    } catch (error: any) {
      console.error('Failed to load orders:', error);
      setLoadError(error?.message || 'Failed to load your orders.');
      setOrders([]);
      setLoading(false);
    }
    };

    fetchOrders();

    const setupRealtime = () => {
      if (!customerId) return;
      orderChannel = supabase.channel(`customer-orders-${customerId}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'ecom_orders', filter: `customer_id=eq.${customerId}` }, () => {
          fetchOrders();
        })
        .subscribe();
    };

    const interval = setInterval(() => {
      if (customerId && !orderChannel) {
        setupRealtime();
      }
    }, 500);

    return () => {
      clearInterval(interval);
      if (orderChannel) {
        supabase.removeChannel(orderChannel);
      }
    };
  }, [profile, user]);

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-950 pt-20 flex items-center justify-center">
        <Loader2 className="w-10 h-10 text-purple-400 animate-spin" />
      </div>
    );
  }

  // Order Detail
  if (selectedOrder) {
    const sc = statusConfig[selectedOrder.status] || statusConfig.pending;
    const currentStep = sc.step;
    const isCancelled = selectedOrder.status === 'cancelled' || selectedOrder.status === 'refunded';

    return (
      <div className="min-h-screen bg-gray-950 pt-20 pb-12">
        <div className="max-w-4xl mx-auto px-4 sm:px-6">
          <button onClick={() => setSelectedOrder(null)} className="flex items-center gap-2 text-sm text-gray-400 hover:text-white mb-6 transition-colors group">
            <ArrowLeft className="w-4 h-4 group-hover:-translate-x-1 transition-transform" /> Back to Orders
          </button>

          <div className="flex items-center justify-between mb-8">
            <div>
              <h1 className="text-2xl font-bold text-white">Order #{selectedOrder.id.slice(0, 8).toUpperCase()}</h1>
              <p className="text-sm text-gray-500">{new Date(selectedOrder.created_at).toLocaleString()}</p>
              {selectedOrder.store_name && (
                <div className="flex items-center gap-1 mt-2 text-sm text-gray-400">
                  <Store className="w-4 h-4" /> {selectedOrder.store_name}
                </div>
              )}
            </div>
            <div className={`flex items-center gap-2 px-4 py-2 rounded-xl ${sc.bg} border ${sc.border}`}>
              {sc.icon}
              <span className={`text-sm font-bold ${sc.text}`}>{sc.label}</span>
            </div>
          </div>

          {/* Payment & Store Info */}
          <div className="grid grid-cols-2 gap-4 mb-6">
            <div className="p-4 rounded-xl bg-gray-900/80 border border-gray-800/50">
              <p className="text-xs text-gray-500 mb-1">Payment Method</p>
              <p className="text-sm font-semibold text-white">{selectedOrder.payment_method || 'N/A'}</p>
              {selectedOrder.payment_reference && (
                <p className="text-xs text-gray-400 mt-1 font-mono">{selectedOrder.payment_reference}</p>
              )}
              {selectedOrder.payment_confirmed_at && (
                <p className="text-xs text-emerald-400 mt-1">✓ Confirmed {new Date(selectedOrder.payment_confirmed_at).toLocaleDateString()}</p>
              )}
            </div>
            <div className="p-4 rounded-xl bg-gray-900/80 border border-gray-800/50">
              <p className="text-xs text-gray-500 mb-1">Currency</p>
              <p className="text-sm font-semibold text-white">{selectedOrder.currency || 'USD'}</p>
              <p className="text-xs text-gray-400 mt-1">Order total displayed in {selectedOrder.currency || 'USD'}</p>
            </div>
          </div>

          {/* Tracking Progress */}
          {!isCancelled && (
            <div className="p-6 rounded-2xl bg-gray-900/80 border border-gray-800/50 mb-6">
              <h3 className="text-sm font-bold text-white mb-6">Order Tracking</h3>
              <div className="flex items-center justify-between relative">
                <div className="absolute top-5 left-0 right-0 h-0.5 bg-gray-800">
                  <div className="h-full bg-gradient-to-r from-purple-500 to-indigo-600 transition-all duration-500"
                    style={{ width: `${Math.max(0, ((currentStep - 1) / (trackingSteps.length - 1)) * 100)}%` }} />
                </div>
                {trackingSteps.map((step, i) => {
                  const isComplete = currentStep > i + 1;
                  const isCurrent = currentStep === i + 1;
                  return (
                    <div key={step.key} className="relative flex flex-col items-center z-10">
                      <div className={`w-10 h-10 rounded-full flex items-center justify-center transition-all ${
                        isComplete ? 'bg-gradient-to-br from-purple-500 to-indigo-600 text-white' :
                        isCurrent ? 'bg-purple-500/20 border-2 border-purple-500 text-purple-400' :
                        'bg-gray-800 border border-gray-700 text-gray-500'
                      }`}>
                        {isComplete ? <Check className="w-4 h-4" /> : step.icon}
                      </div>
                      <span className={`text-xs mt-2 font-medium ${isComplete || isCurrent ? 'text-white' : 'text-gray-500'}`}>{step.label}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Order Items */}
          <div className="p-6 rounded-2xl bg-gray-900/80 border border-gray-800/50 mb-6">
            <h3 className="text-sm font-bold text-white mb-4">Items</h3>
            <div className="space-y-3">
              {selectedOrder.items?.map((item: any, i: number) => (
                <div key={i} className="flex items-center gap-4 p-3 rounded-xl bg-gray-800/30">
                  <div className="flex-1">
                    <p className="text-sm font-medium text-white">{item.product_name}</p>
                    {item.variant_title && <p className="text-xs text-gray-500">{item.variant_title}</p>}
                  </div>
                  <span className="text-xs text-gray-400">x{item.quantity}</span>
                  <span className="text-sm font-medium text-white">{formatMinorUnits(item.total, selectedOrder.currency)}</span>
                </div>
              ))}
            </div>
            <div className="border-t border-gray-800 mt-4 pt-4 space-y-2">
              <div className="flex justify-between text-sm"><span className="text-gray-400">Subtotal</span><span className="text-white">{formatMinorUnits(selectedOrder.subtotal, selectedOrder.currency)}</span></div>
              <div className="flex justify-between text-sm"><span className="text-gray-400">Delivery</span><span className="text-emerald-400">{selectedOrder.shipping === 0 ? 'Free' : formatMinorUnits(selectedOrder.shipping, selectedOrder.currency)}</span></div>
              <div className="flex justify-between text-sm"><span className="text-gray-400">VAT (16%)</span><span className="text-white">{formatMinorUnits(selectedOrder.tax, selectedOrder.currency)}</span></div>
              <div className="flex justify-between text-lg font-bold border-t border-gray-800 pt-3"><span className="text-white">Total</span><span className="text-purple-400">{formatMinorUnits(selectedOrder.total, selectedOrder.currency)}</span></div>
            </div>
          </div>

          {/* Delivery Address */}
          {selectedOrder.shipping_address && (
            <div className="p-6 rounded-2xl bg-gray-900/80 border border-gray-800/50">
              <h3 className="text-sm font-bold text-white mb-3">Delivery Address</h3>
              <div className="text-sm text-gray-400 space-y-1">
                <p className="text-white font-medium">{selectedOrder.shipping_address.name}</p>
                <p>{selectedOrder.shipping_address.line1 || selectedOrder.shipping_address.address}</p>
                <p>{selectedOrder.shipping_address.city}, {selectedOrder.shipping_address.state}</p>
                {selectedOrder.shipping_address.zip && <p>Postal Code: {selectedOrder.shipping_address.zip}</p>}
                <p>{selectedOrder.shipping_address.country || 'Zambia'}</p>
                {selectedOrder.shipping_address.phone && <p>Phone: {selectedOrder.shipping_address.phone}</p>}
              </div>
            </div>
          )}

          {selectedOrder.notes && (
            <div className="p-4 rounded-xl bg-gray-800/30 border border-gray-700/30 mt-4">
              <p className="text-xs text-gray-500">{selectedOrder.notes}</p>
            </div>
          )}

          {selectedOrder.status === 'shipped' && (
            <div className="mt-4 p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30">
              <p className="text-sm text-emerald-200 mb-3">Have you received your order? Confirming receipt helps protect you from fraud and unlocks seller cashout eligibility.</p>
              <button
                onClick={() => confirmReceipt(selectedOrder.id)}
                className="px-4 py-2 rounded-lg bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-500 transition-colors"
              >
                Confirm Receipt
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-950 pt-16 pb-12">
      <div className="relative overflow-hidden">
        <div className="absolute inset-0">
          <div className="absolute top-0 left-1/4 w-[600px] h-[300px] bg-purple-500/8 rounded-full blur-[150px]" />
        </div>
        <div className="relative max-w-5xl mx-auto px-4 sm:px-6 pt-10 pb-6">
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-purple-500/15 border border-purple-500/30 mb-3 w-fit">
            <Package className="w-4 h-4 text-purple-400" />
            <span className="text-sm font-bold text-purple-400 tracking-wide">MY ORDERS</span>
          </div>
          <h1 className="text-3xl font-bold text-white mb-2">Order History</h1>
          <p className="text-gray-400">Track your orders and view purchase history</p>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-4 sm:px-6">
        {loadError ? (
          <div className="text-center py-20">
            <XCircle className="w-16 h-16 text-red-400 mx-auto mb-4" />
            <h3 className="text-xl font-bold text-white mb-2">Unable to load orders</h3>
            <p className="text-gray-400 mb-6">{loadError}</p>
            <button onClick={() => window.location.reload()} className="px-6 py-3 rounded-xl bg-purple-600 text-white font-bold">Try Again</button>
          </div>
        ) : orders.length === 0 ? (
          <div className="text-center py-20">
            <ShoppingBag className="w-16 h-16 text-gray-600 mx-auto mb-4" />
            <h3 className="text-xl font-bold text-white mb-2">No Orders Yet</h3>
            <p className="text-gray-400 mb-6">You haven't placed any orders yet.</p>
            <button onClick={() => setCurrentView('estore' as any)}
              className="px-6 py-3 rounded-xl bg-gradient-to-r from-purple-500 to-indigo-600 text-white font-bold hover:shadow-lg hover:shadow-purple-500/25 transition-all">
              Browse Store
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {orders.map(order => {
              const sc = statusConfig[order.status] || statusConfig.pending;
              return (
                <button key={order.id} onClick={() => setSelectedOrder(order)}
                  className="w-full text-left p-5 rounded-xl bg-gray-900/60 border border-gray-800/50 hover:border-purple-500/30 transition-all group">
                  <div className="flex items-center gap-4">
                    <div className={`w-12 h-12 rounded-xl ${sc.bg} border ${sc.border} flex items-center justify-center ${sc.text}`}>
                      {sc.icon}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-sm font-bold text-white group-hover:text-purple-400 transition-colors">
                          Order #{order.id.slice(0, 8).toUpperCase()}
                        </span>
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${sc.bg} ${sc.text} border ${sc.border}`}>
                          {sc.label}
                        </span>
                      </div>
                      <div className="flex items-center gap-3 text-xs text-gray-500">
                        <span>{new Date(order.created_at).toLocaleDateString()}</span>
                        <span>{order.items?.length || 0} item(s)</span>
                        {order.notes && <span className="truncate max-w-[200px]">{order.notes}</span>}
                      </div>
                    </div>
                    <div className="text-right flex items-center gap-3">
                      <p className="text-lg font-bold text-white">{formatKwacha(order.total)}</p>
                      <ChevronRight className="w-5 h-5 text-gray-600 group-hover:text-purple-400 transition-colors" />
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

export default MyOrders;
