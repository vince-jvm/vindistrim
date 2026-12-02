import React, { createContext, useContext, useState, useCallback, useEffect } from 'react';
import { getVindiPayService } from '@/lib/vindipay';

export interface CartItem {
  product_id: string;
  variant_id?: string;
  quantity: number;
  name: string;
  variant_title?: string;
  sku?: string;
  price: number;
  image?: string;
  currency: string;
  store_id?: string;
  store_name?: string;
  banking_details?: Record<string, any> | null;
}

interface CartContextType {
  cart: CartItem[];
  addToCart: (item: Omit<CartItem, 'quantity'>, quantity?: number) => void;
  removeFromCart: (productId: string, variantId?: string) => void;
  updateQuantity: (productId: string, variantId: string | undefined, quantity: number) => void;
  clearCart: () => void;
  cartCount: number;
  cartTotal: number;
  checkout: (userEmail: string, userName: string, userPhone?: string) => Promise<void>;
}

const CartContext = createContext<CartContextType>({} as CartContextType);

export const useCart = () => useContext(CartContext);

export const CartProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('ecom_cart') || '[]');
    } catch { return []; }
  });

  useEffect(() => {
    localStorage.setItem('ecom_cart', JSON.stringify(cart));
  }, [cart]);

  const addToCart = useCallback((item: Omit<CartItem, 'quantity'>, quantity = 1) => {
    setCart(prev => {
      const idx = prev.findIndex(i => i.product_id === item.product_id && i.variant_id === item.variant_id);
      if (idx >= 0) {
        const updated = [...prev];
        updated[idx] = { ...updated[idx], quantity: updated[idx].quantity + quantity };
        return updated;
      }
      return [...prev, { ...item, quantity }];
    });
  }, []);

  const removeFromCart = useCallback((productId: string, variantId?: string) => {
    setCart(prev => prev.filter(i => !(i.product_id === productId && i.variant_id === variantId)));
  }, []);

  const updateQuantity = useCallback((productId: string, variantId: string | undefined, quantity: number) => {
    if (quantity <= 0) {
      removeFromCart(productId, variantId);
      return;
    }
    setCart(prev => prev.map(i =>
      i.product_id === productId && i.variant_id === variantId ? { ...i, quantity } : i
    ));
  }, [removeFromCart]);

  const clearCart = useCallback(() => {
    setCart([]);
    localStorage.removeItem('ecom_cart');
  }, []);

  const cartCount = cart.reduce((s, i) => s + i.quantity, 0);
  const cartTotal = cart.reduce((s, i) => s + i.price * i.quantity, 0);

  /**
   * Checkout with VindiPay - processes payment through VindiPay gateway
   */
  const checkout = useCallback(async (userEmail: string, userName: string, userPhone?: string) => {
    if (cart.length === 0) {
      throw new Error('Cart is empty');
    }

    if (cartTotal <= 0) {
      throw new Error('Cart total must be greater than 0');
    }

    try {
      const reference = `ECOM-${Date.now()}`;
      const vindipayService = getVindiPayService();

      // Build line items description
      const lineItems = cart.map(item => `${item.quantity}x ${item.name}`).join(', ');
      const description = `Product Purchase: ${lineItems}`;
      const uniqueCurrencies = Array.from(new Set(cart.map(item => item.currency || 'USD')));
      const currency = uniqueCurrencies.length === 1 ? uniqueCurrencies[0] : uniqueCurrencies[0];
      if (uniqueCurrencies.length > 1) {
        console.warn('Multiple currencies found in cart; using first item currency for checkout.', uniqueCurrencies);
      }

      // Call backend to initiate payment
      const response = await fetch('/.netlify/functions/vindipay-initiate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount: cartTotal,
          currency,
          description,
          customer_email: userEmail,
          customer_name: userName,
          customer_phone: userPhone,
          reference,
          subscription_type: 'product',
          metadata: {
            currency,
            items: cart.map(item => ({
              product_id: item.product_id,
              variant_id: item.variant_id,
              quantity: item.quantity,
              price: item.price,
            })),
          },
        }),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Failed to initiate payment');
      }

      const paymentData = await response.json();

      // Redirect to VindiPay authorization
      if (paymentData.authorization_url) {
        // Store cart reference in session for order creation after payment
        sessionStorage.setItem('pending_order_ref', reference);
        window.location.href = paymentData.authorization_url;
      } else {
        throw new Error('No payment authorization URL received');
      }
    } catch (error) {
      console.error('Checkout error:', error);
      throw error;
    }
  }, [cart, cartTotal]);

  return (
    <CartContext.Provider value={{ cart, addToCart, removeFromCart, updateQuantity, clearCart, cartCount, cartTotal, checkout }}>
      {children}
    </CartContext.Provider>
  );
};
