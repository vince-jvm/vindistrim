import React, { useState, useEffect, useMemo } from 'react';
import { supabase } from '@/lib/supabase';
import { useCart } from '@/contexts/CartContext';
import { useAuth } from '@/contexts/AuthContext';
import { useAppContext } from '@/contexts/AppContext';
import { ArrowLeft, ShoppingBag, Truck, Shield, Loader2, Check, CreditCard, Package, Phone, Banknote, Copy, ExternalLink, Clock, AlertCircle, Smartphone, Globe, Wallet } from 'lucide-react';
import { toast } from '@/components/ui/use-toast';
import { formatMinorUnits, normalizeCurrencyCode } from '@/lib/currency';
import { getMarketingAttribution } from '@/lib/marketingAttribution';

type PaymentMethod = 'mtn-momo' | 'airtel-money' | 'zamtel-kwacha' | 'mukuru' | 'card';

interface StoreOrder {
  store_id: string;
  store_name: string;
  currency: string;
  banking_details: Record<string, any> | null;
  items: any[];
  subtotal: number;
  tax: number;
  total: number;
  paymentMethod: PaymentMethod;
  paymentRef: string;
}

const ZAMBIAN_PROVINCES = [
  'Lusaka Province',
  'Copperbelt Province',
  'Central Province',
  'Eastern Province',
  'Luapula Province',
  'Muchinga Province',
  'Northern Province',
  'North-Western Province',
  'Southern Province',
  'Western Province',
];

const ZAMBIAN_CITIES: Record<string, string[]> = {
  'Lusaka Province': ['Lusaka', 'Kafue', 'Chongwe', 'Chilanga', 'Luangwa'],
  'Copperbelt Province': ['Ndola', 'Kitwe', 'Mufulira', 'Luanshya', 'Chingola', 'Kalulushi'],
  'Central Province': ['Kabwe', 'Kapiri Mposhi', 'Mkushi', 'Serenje', 'Mumbwa'],
  'Eastern Province': ['Chipata', 'Petauke', 'Katete', 'Lundazi', 'Mambwe'],
  'Luapula Province': ['Mansa', 'Nchelenge', 'Samfya', 'Kawambwa'],
  'Muchinga Province': ['Chinsali', 'Mpika', 'Nakonde', 'Isoka'],
  'Northern Province': ['Kasama', 'Mbala', 'Mpulungu', 'Luwingu'],
  'North-Western Province': ['Solwezi', 'Kasempa', 'Mwinilunga', 'Zambezi'],
  'Southern Province': ['Livingstone', 'Choma', 'Mazabuka', 'Monze', 'Namanga', 'Kalomo'],
  'Western Province': ['Mongu', 'Senanga', 'Kaoma', 'Sesheke'],
};

const CheckoutPage: React.FC = () => {
  const { setCurrentView, setShowAuthModal } = useAppContext();
  const { cart, clearCart } = useCart();
  const { isAuthenticated, profile, user } = useAuth();
  const [step, setStep] = useState<'shipping' | 'payment' | 'confirmation'>('shipping');
  const [tax, setTax] = useState(0);
  const [orderIds, setOrderIds] = useState<string[]>([]);
  const [placingOrder, setPlacingOrder] = useState(false);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [address, setAddress] = useState({
    name: '', email: '', phone: '+260 ', line1: '', city: '', state: '', zip: '', country: 'Zambia'
  });
  const [storePaymentRefs, setStorePaymentRefs] = useState<Record<string, { method: PaymentMethod; ref: string }>>({});

  // Group cart items by store
  const storeOrders = useMemo(() => {
    const grouped = new Map<string, any[]>();
    cart.forEach(item => {
      const storeId = item.store_id || 'default';
      if (!grouped.has(storeId)) grouped.set(storeId, []);
      grouped.get(storeId)!.push(item);
    });

    return Array.from(grouped.entries()).map(([storeId, items]) => {
      const subtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
      const currency = normalizeCurrencyCode(items[0]?.currency || 'USD');
      const taxPercentage = 0.16;
      const storeItems = items.map(item => ({
        product_id: item.product_id,
        variant_id: item.variant_id || null,
        product_name: item.name,
        variant_title: item.variant_title || null,
        sku: item.sku || null,
        quantity: item.quantity,
        unit_price: item.price,
        total: item.price * item.quantity,
        currency: normalizeCurrencyCode(item.currency),
      }));

      return {
        store_id: storeId,
        store_name: items[0]?.store_name || 'Store',
        currency,
        banking_details: items[0]?.banking_details || null,
        items: storeItems,
        subtotal,
        tax: Math.round(subtotal * taxPercentage),
        total: Math.round(subtotal * (1 + taxPercentage)),
        paymentMethod: (storePaymentRefs[storeId]?.method || 'mtn-momo') as PaymentMethod,
        paymentRef: storePaymentRefs[storeId]?.ref || '',
      } as StoreOrder;
    });
  }, [cart, storePaymentRefs]);

  const cartTotal = storeOrders.reduce((sum, order) => sum + order.total, 0);

  useEffect(() => {
    if (isAuthenticated && profile) {
      setAddress(a => ({
        ...a,
        name: profile.name || a.name,
        email: profile.email || a.email,
      }));
    }
  }, [isAuthenticated, profile]);

  const calculateTax = async (province: string) => {
    if (!province) return;
    try {
      const { data } = await supabase.functions.invoke('calculate-tax', {
        body: { state: province, subtotal: cartTotal, country: 'ZM' }
      });
      if (data?.success) setTax(data.taxCents);
    } catch (err) { console.error(err); }
  };

  const copyToClipboard = (text: string, field: string) => {
    navigator.clipboard.writeText(text).then(() => {
      setCopiedField(field);
      setTimeout(() => setCopiedField(null), 2000);
      toast({ title: 'Copied!', description: 'Copied to clipboard.' });
    });
  };

  const handleShippingSubmit = async () => {
    if (!address.name || !address.email || !address.line1 || !address.city || !address.state) {
      toast({ title: 'Missing info', description: 'Please fill in all required delivery fields.' });
      return;
    }
    if (!address.phone || address.phone.length < 10) {
      toast({ title: 'Phone required', description: 'Please enter a valid Zambian phone number.' });
      return;
    }
    await calculateTax(address.state);
    setStep('payment');
  };

  const getPaymentLabel = (method: PaymentMethod) => {
    switch (method) {
      case 'mtn-momo': return 'MTN Mobile Money';
      case 'airtel-money': return 'Airtel Money';
      case 'zamtel-kwacha': return 'Zamtel Kwacha';
      case 'mukuru': return 'Mukuru';
      case 'card': return 'Card Payment';
    }
  };

  const handlePlaceOrder = async () => {
    if (!user?.id) {
      toast({ title: 'Sign in required', description: 'Sign in or create an account to place and track your order.' });
      setShowAuthModal(true);
      return;
    }

    // Validate all payment references
    for (const order of storeOrders) {
      if (order.paymentMethod !== 'card' && !order.paymentRef.trim()) {
        toast({ title: 'Reference required', description: `Please enter ${order.store_name} payment reference for ${getPaymentLabel(order.paymentMethod)}.` });
        return;
      }
    }

    setPlacingOrder(true);
    try {
      const normalizedEmail = address.email.trim().toLowerCase();
      const customerPayload = {
        user_id: user?.id || null,
        email: normalizedEmail,
        name: address.name.trim(),
        phone: address.phone || null,
      };
      let { data: customer, error: customerError } = user?.id
        ? await supabase.from('ecom_customers').select('id').eq('user_id', user.id).maybeSingle()
        : await supabase.from('ecom_customers').select('id').eq('email', normalizedEmail).maybeSingle();

      if (customerError) throw customerError;
      if (customer) {
        const updateResult = await supabase.from('ecom_customers').update(customerPayload).eq('id', customer.id).select('id').single();
        customer = updateResult.data;
        customerError = updateResult.error;
      } else {
        const insertResult = await supabase.from('ecom_customers').insert(customerPayload).select('id').single();
        customer = insertResult.data;
        customerError = insertResult.error;
      }

      if (customerError || !customer) throw customerError || new Error('Unable to create the customer record.');

      const createdOrderIds: string[] = [];

      for (const storeOrder of storeOrders) {
        let resolvedStoreId = storeOrder.store_id === 'default' ? null : storeOrder.store_id;
        if (!resolvedStoreId && storeOrder.items[0]?.product_id) {
          const { data: product } = await supabase
            .from('ecom_products')
            .select('store_id')
            .eq('id', storeOrder.items[0].product_id)
            .maybeSingle();
          resolvedStoreId = product?.store_id || null;
        }
        if (!resolvedStoreId && storeOrder.store_name) {
          const { data: store } = await supabase
            .from('stores')
            .select('id')
            .eq('name', storeOrder.store_name)
            .limit(1)
            .maybeSingle();
          resolvedStoreId = store?.id || null;
        }

        const refPrefix = storeOrder.paymentMethod === 'mtn-momo' ? 'MTN' :
          storeOrder.paymentMethod === 'airtel-money' ? 'AIRTEL' :
          storeOrder.paymentMethod === 'zamtel-kwacha' ? 'ZAMTEL' :
          storeOrder.paymentMethod === 'mukuru' ? 'MUKURU' : 'CARD';

        const { data: order, error: orderError } = await supabase.from('ecom_orders').insert({
          customer_id: customer.id,
          store_id: resolvedStoreId,
          store_name: storeOrder.store_name,
          currency: storeOrder.currency,
          status: 'pending',
          subtotal: storeOrder.subtotal,
          tax: storeOrder.tax,
          shipping: 0,
          total: storeOrder.total,
          shipping_address: address,
          payment_method: storeOrder.paymentMethod,
          payment_reference: storeOrder.paymentRef.trim(),
          banking_details_snapshot: storeOrder.banking_details,
          stripe_payment_intent_id: `${refPrefix}:${storeOrder.paymentRef.trim()}`,
          marketing_attribution: getMarketingAttribution(),
          notes: `Payment via ${getPaymentLabel(storeOrder.paymentMethod)}. Ref: ${storeOrder.paymentRef.trim()}`,
        }).select('id').single();

        if (orderError || !order) {
          throw orderError || new Error(`Unable to create the ${storeOrder.store_name} order.`);
        }

        createdOrderIds.push(order.id);
        const orderItems = storeOrder.items.map(item => ({
          order_id: order.id,
          product_id: item.product_id,
          variant_id: item.variant_id,
          product_name: item.product_name,
          variant_title: item.variant_title,
          sku: item.sku,
          quantity: item.quantity,
          unit_price: item.unit_price,
          total: item.total,
          currency: item.currency,
        }));
        const { error: itemsError } = await supabase.from('ecom_order_items').insert(orderItems);
        if (itemsError) {
          throw itemsError;
        }

        try {
          await supabase.functions.invoke('send-order-confirmation', {
            body: {
              orderId: order.id,
              customerEmail: address.email,
              customerName: address.name,
              orderItems,
              subtotal: storeOrder.subtotal,
              shipping: 0,
              tax: storeOrder.tax,
              total: storeOrder.total,
              shippingAddress: address,
              storeName: storeOrder.store_name,
              currency: storeOrder.currency,
            }
          });
        } catch (emailErr) { console.error('Email error:', emailErr); }
      }

      let notificationsDelayed = false;
      try {
        const { error: dispatchError } = await supabase.functions.invoke('process-notification-queue', {
          body: { limit: 100 },
        });
        if (dispatchError) {
          console.error('Could not immediately process order notifications:', dispatchError);
          notificationsDelayed = true;
        }
      } catch (dispatchError) {
        console.error('Could not immediately process order notifications:', dispatchError);
        notificationsDelayed = true;
      }

      setOrderIds(createdOrderIds);
      clearCart();
      setStep('confirmation');
      toast({
        title: 'Order placed!',
        description: notificationsDelayed
          ? 'Your order was saved. Notifications may arrive shortly.'
          : 'Your order has been submitted successfully.',
      });
    } catch (err) {
      console.error(err);
      toast({ title: 'Error', description: 'Failed to place order. Please try again.' });
    }
    setPlacingOrder(false);
  };

  if (cart.length === 0 && step !== 'confirmation') {
    return (
      <div className="min-h-screen bg-slate-50 pt-20 flex flex-col items-center justify-center">
        <ShoppingBag className="w-16 h-16 text-slate-300 mb-4" />
        <h2 className="text-xl font-bold text-slate-900 mb-2">Your Cart is Empty</h2>
        <button onClick={() => setCurrentView('estore' as any)} className="mt-4 px-6 py-3 rounded-xl bg-indigo-50 text-indigo-700 font-medium hover:bg-indigo-100">Continue Shopping</button>
      </div>
    );
  }

  if (step === 'confirmation') {
    return (
      <div className="min-h-screen bg-slate-50 pt-20 flex flex-col items-center justify-center text-center px-4">
        <div className="w-20 h-20 rounded-full bg-emerald-500/20 border border-emerald-500/30 flex items-center justify-center mb-6"><Check className="w-10 h-10 text-emerald-400" /></div>
        <h1 className="text-3xl font-bold text-slate-900 mb-3">Order Submitted</h1>
        <p className="text-slate-600 max-w-md mb-2">Thank you for your order. Track payment and fulfilment updates in My Orders as the store confirms them.</p>
        {orderIds.length > 0 && (
          <div className="text-sm text-slate-500 mb-2 space-y-1">
            {orderIds.map(id => <p key={id}>Order #{id.slice(0, 8).toUpperCase()}</p>)}
          </div>
        )}
        <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/20 max-w-md mb-6">
          <div className="flex items-center gap-2 mb-2">
            <Clock className="w-4 h-4 text-amber-400" />
            <span className="text-sm font-semibold text-amber-400">Payment Pending Verification</span>
          </div>
          <p className="text-xs text-slate-600">Your orders are pending payment confirmation. Once we verify your payment, we'll update the status and begin processing delivery.</p>
        </div>
        <div className="flex gap-3">
          <button onClick={() => setCurrentView('estore' as any)} className="px-8 py-3 rounded-xl bg-indigo-600 text-white font-bold hover:bg-indigo-700 hover:shadow-lg hover:shadow-indigo-200 transition-all">Continue Shopping</button>
          {isAuthenticated && (
            <button onClick={() => setCurrentView('my-orders' as any)} className="px-8 py-3 rounded-xl bg-white border border-slate-200 text-slate-700 font-medium hover:bg-slate-50 transition-colors">Track Orders</button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 pt-20 pb-12">
      <div className="max-w-5xl mx-auto px-4 sm:px-6">
        <button onClick={() => step === 'shipping' ? setCurrentView('estore' as any) : setStep('shipping')}
          className="flex items-center gap-2 text-sm text-slate-600 hover:text-indigo-700 mb-6 transition-colors group">
          <ArrowLeft className="w-4 h-4 group-hover:-translate-x-1 transition-transform" /> {step === 'shipping' ? 'Back to Store' : 'Back to Delivery Info'}
        </button>

        {/* Steps */}
        <div className="flex items-center gap-4 mb-8">
          {['Delivery Info', 'Payment'].map((s, i) => (
            <React.Fragment key={s}>
              <div className={`flex items-center gap-2 ${i === 0 ? (step === 'shipping' ? 'text-indigo-700' : 'text-emerald-700') : (step === 'payment' ? 'text-indigo-700' : 'text-slate-400')}`}>
                <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold ${i === 0 ? (step === 'shipping' ? 'bg-indigo-50 border border-indigo-200' : 'bg-emerald-50 border border-emerald-200') : (step === 'payment' ? 'bg-indigo-50 border border-indigo-200' : 'bg-slate-100 border border-slate-200')}`}>
                  {step !== 'shipping' && i === 0 ? <Check className="w-4 h-4" /> : i + 1}
                </div>
                <span className="text-sm font-medium">{s}</span>
              </div>
              {i < 1 && <div className={`flex-1 h-0.5 ${step === 'payment' ? 'bg-indigo-300' : 'bg-slate-200'}`} />}
            </React.Fragment>
          ))}
        </div>

        <div className="grid lg:grid-cols-5 gap-8">
          <div className="lg:col-span-3">
            {step === 'shipping' && (
              <div className="space-y-6">
                <h2 className="text-xl font-bold text-slate-900">Delivery Information</h2>
                <div className="grid grid-cols-2 gap-4">
                  <div className="col-span-2">
                    <label className="block text-sm text-slate-600 mb-1">Full Name *</label>
                    <input type="text" value={address.name} onChange={e => setAddress(a => ({ ...a, name: e.target.value }))}
                      placeholder="e.g. Vincent Miyende" className="w-full px-4 py-3 rounded-xl bg-white border border-slate-200 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100" />
                  </div>
                  <div>
                    <label className="block text-sm text-slate-600 mb-1">Email *</label>
                    <input type="email" value={address.email} onChange={e => setAddress(a => ({ ...a, email: e.target.value }))}
                      placeholder="email@example.com" className="w-full px-4 py-3 rounded-xl bg-white border border-slate-200 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100" />
                  </div>
                  <div>
                    <label className="block text-sm text-slate-600 mb-1">Phone Number *</label>
                    <input type="tel" value={address.phone} onChange={e => setAddress(a => ({ ...a, phone: e.target.value }))}
                      placeholder="+260 7XX XXX XXX" className="w-full px-4 py-3 rounded-xl bg-white border border-slate-200 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100" />
                  </div>
                  <div className="col-span-2">
                    <label className="block text-sm text-slate-600 mb-1">Street Address / Plot Number *</label>
                    <input type="text" value={address.line1} onChange={e => setAddress(a => ({ ...a, line1: e.target.value }))}
                      placeholder="e.g. Plot 123, Cairo Road" className="w-full px-4 py-3 rounded-xl bg-white border border-slate-200 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100" />
                  </div>
                  <div>
                    <label className="block text-sm text-slate-600 mb-1">Province *</label>
                    <select value={address.state} onChange={e => {
                      const prov = e.target.value;
                      setAddress(a => ({ ...a, state: prov, city: '' }));
                      calculateTax(prov);
                    }}
                      className="w-full px-4 py-3 rounded-xl bg-white border border-slate-200 text-slate-900 focus:outline-none focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100 appearance-none">
                      <option value="">Select Province</option>
                      {ZAMBIAN_PROVINCES.map(p => <option key={p} value={p}>{p}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm text-slate-600 mb-1">City / Town *</label>
                    <select value={address.city} onChange={e => setAddress(a => ({ ...a, city: e.target.value }))}
                      className="w-full px-4 py-3 rounded-xl bg-white border border-slate-200 text-slate-900 focus:outline-none focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100 appearance-none disabled:bg-slate-100 disabled:text-slate-400"
                      disabled={!address.state}>
                      <option value="">{address.state ? 'Select City' : 'Select province first'}</option>
                      {(ZAMBIAN_CITIES[address.state] || []).map(c => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm text-slate-600 mb-1">Postal Code</label>
                    <input type="text" value={address.zip} onChange={e => setAddress(a => ({ ...a, zip: e.target.value }))}
                      placeholder="e.g. 10101" className="w-full px-4 py-3 rounded-xl bg-white border border-slate-200 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100" />
                  </div>
                  <div>
                    <label className="block text-sm text-slate-600 mb-1">Country</label>
                    <div className="flex items-center gap-2 px-4 py-3 rounded-xl bg-white border border-slate-200">
                      <span className="text-lg">🇿🇲</span>
                      <span className="text-slate-900 font-medium">Zambia</span>
                    </div>
                  </div>
                </div>
                <button onClick={handleShippingSubmit} className="w-full py-4 rounded-xl bg-indigo-600 text-white font-bold text-lg hover:bg-indigo-700 hover:shadow-lg hover:shadow-indigo-200 transition-all">
                  Continue to Payment
                </button>
              </div>
            )}

            {step === 'payment' && (
              <div className="space-y-6">
                <h2 className="text-xl font-bold text-slate-900">Payment Instructions</h2>
                <p className="text-sm text-slate-600">You have {storeOrders.length} store order(s). Enter a payment reference for each store below.</p>

                {!user?.id && (
                  <div className="flex flex-col gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 sm:flex-row sm:items-center sm:justify-between">
                    <p className="text-sm text-amber-200">Sign in or create an account to place this order and track its delivery.</p>
                    <button onClick={() => setShowAuthModal(true)} className="shrink-0 rounded-lg bg-amber-400 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-amber-300">
                      Sign In / Create Account
                    </button>
                  </div>
                )}

                {storeOrders.map((storeOrder) => (
                  <div key={storeOrder.store_id} className="border border-slate-200 rounded-2xl bg-white p-6 space-y-4 shadow-sm">
                    <h3 className="text-lg font-bold text-slate-900">{storeOrder.store_name}</h3>
                    <div className="text-sm text-slate-600 space-y-2">
                      <p>Amount: <span className="text-slate-900 font-semibold">{formatMinorUnits(storeOrder.total, storeOrder.currency)}</span></p>
                      {storeOrder.banking_details?.payment_instruction && (
                        <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                          <p className="text-xs text-slate-500 mb-1">Payment Instructions</p>
                          <p className="text-slate-800">{storeOrder.banking_details.payment_instruction}</p>
                        </div>
                      )}
                    </div>

                    <div className="space-y-3">
                      <label className="block text-sm text-slate-600">Payment Method</label>
                      <div className="grid sm:grid-cols-2 gap-3">
                        {(['mtn-momo', 'airtel-money', 'zamtel-kwacha', 'mukuru'] as const).map(method => (
                          <button key={method} onClick={() => setStorePaymentRefs(r => ({ ...r, [storeOrder.store_id]: { ...r[storeOrder.store_id], method } }))}
                            className={`p-3 rounded-lg border text-left ${storeOrder.paymentMethod === method ? 'bg-indigo-50 border-indigo-300' : 'bg-white border-slate-200 hover:border-indigo-200'}`}>
                            <p className="text-sm font-semibold text-slate-800">{getPaymentLabel(method)}</p>
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label className="block text-sm text-slate-600 mb-2">Payment Reference *</label>
                      <input type="text" value={storeOrder.paymentRef} onChange={e => setStorePaymentRefs(r => ({ ...r, [storeOrder.store_id]: { ...r[storeOrder.store_id], ref: e.target.value } }))}
                        placeholder={`Enter ${getPaymentLabel(storeOrder.paymentMethod)} reference`}
                        className="w-full px-4 py-3 rounded-xl bg-white border border-slate-200 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100" />
                    </div>
                  </div>
                ))}

                <button onClick={handlePlaceOrder} disabled={placingOrder}
                  className="w-full flex items-center justify-center gap-2 py-4 rounded-xl bg-indigo-600 text-white font-bold text-lg hover:bg-indigo-700 hover:shadow-lg hover:shadow-indigo-200 transition-all disabled:opacity-50 disabled:cursor-not-allowed">
                  {placingOrder ? <Loader2 className="w-5 h-5 animate-spin" /> : <Check className="w-5 h-5" />}
                  {placingOrder ? 'Placing Order...' : `Place Order - ${formatMinorUnits(cartTotal, storeOrders[0]?.currency)}`}
                </button>

                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <Shield className="w-4 h-4 text-emerald-400" /> Your payment information is secure. All transactions are verified manually.
                </div>
              </div>
            )}
          </div>

          {/* Order Summary */}
          <div className="lg:col-span-2">
            <div className="sticky top-24 p-6 rounded-2xl bg-white border border-slate-200 shadow-sm">
              <h3 className="text-lg font-bold text-slate-900 mb-4">Order Summary</h3>
              <div className="space-y-4 mb-4 max-h-96 overflow-y-auto">
                {storeOrders.map(storeOrder => (
                  <div key={storeOrder.store_id} className="border-t border-slate-200 pt-3 first:border-t-0 first:pt-0">
                    <p className="text-sm font-semibold text-slate-900 mb-2">{storeOrder.store_name}</p>
                    {storeOrder.items.map((item, i) => (
                      <div key={i} className="flex items-center justify-between text-xs text-slate-600 mb-1">
                        <span>{item.product_name} x{item.quantity}</span>
                        <span>{formatMinorUnits(item.total, storeOrder.currency)}</span>
                      </div>
                    ))}
                    <div className="flex justify-between text-sm font-semibold text-slate-900 mt-2">
                      <span>Store Total:</span>
                      <span>{formatMinorUnits(storeOrder.total, storeOrder.currency)}</span>
                    </div>
                  </div>
                ))}
              </div>
              <div className="border-t border-slate-200 pt-4 space-y-2">
                <div className="flex justify-between text-lg font-bold">
                  <span className="text-slate-900">Grand Total</span>
                  <span className="text-indigo-700">{formatMinorUnits(cartTotal, storeOrders[0]?.currency)}</span>
                </div>
              </div>

              {/* Zambia-specific info */}
              <div className="mt-4 p-3 rounded-xl bg-emerald-500/5 border border-emerald-500/20">
                <div className="flex items-center gap-2 mb-1">
                  <Truck className="w-4 h-4 text-emerald-400" />
                  <span className="text-xs font-semibold text-emerald-400">Free Delivery Nationwide</span>
                </div>
                <p className="text-[10px] text-slate-500">Lusaka: 1-2 days. Other provinces: 3-5 business days.</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default CheckoutPage;
