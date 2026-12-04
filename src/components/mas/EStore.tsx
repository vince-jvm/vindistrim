import React, { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/lib/supabase';
import { useCart } from '@/contexts/CartContext';
import { useAuth } from '@/contexts/AuthContext';
import { useAppContext } from '@/contexts/AppContext';
import { useNetwork } from '@/hooks/useNetwork';
import { getCachedValue, setCachedValue } from '@/lib/offline/offlineStore';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { useBrandingSettings } from '@/lib/branding';
import {
  ShoppingBag, Search, Filter, X, Plus, Minus, ShoppingCart,
  Star, ChevronLeft, ChevronRight, Loader2, Package, Tag,
  Truck, Shield, ArrowLeft, Check, Heart, Grid3X3, List, Trash2, LogIn,
  Share2, Copy, ExternalLink, Link2, Home, LayoutGrid, ClipboardList,
  UserRound, Settings, Store, LogOut, ArrowRight, Sparkles
} from 'lucide-react';
import { toast } from '@/components/ui/use-toast';
import { getSiteOrigin } from '@/lib/site';
import { formatMinorUnits, normalizeCurrencyCode } from '@/lib/currency';
import { STORE_CATEGORIES, STORE_COUNTRIES } from '@/lib/marketplace';


interface Product {
  id: string;
  name: string;
  handle: string;
  description: string;
  price: number;
  sku: string;
  inventory_qty: number;
  images: string[];
  status: string;
  has_variants: boolean;
  product_type: string;
  tags: string[];
  metadata: any;
  store_id?: string;
  store?: { id: string; name: string; currency?: string | null; category?: string | null; country?: string | null } | null;
  variants?: any[];
}

interface Collection {
  id: string;
  title: string;
  handle: string;
  description: string;
}

type StoreSubscriptionPreferences = {
  subscribed: boolean;
  new_arrivals: boolean;
  special_offers: boolean;
  flash_sales: boolean;
  combos: boolean;
  back_in_stock: boolean;
  price_drops: boolean;
  announcements: boolean;
};

const readMarketplaceCache = async <T,>(namespace: string, key: string): Promise<T | null> => {
  try {
    return await getCachedValue<T>(namespace, key);
  } catch (error) {
    console.error(`Could not read cached Marketplace ${namespace}:`, error);
    return null;
  }
};

const writeMarketplaceCache = async <T,>(namespace: string, key: string, value: T): Promise<void> => {
  try {
    await setCachedValue(namespace, key, value, { ttlMs: 24 * 60 * 60 * 1000 });
  } catch (error) {
    console.error(`Could not cache Marketplace ${namespace}:`, error);
  }
};

const emptyStoreSubscriptionPreferences: StoreSubscriptionPreferences = {
  subscribed: false,
  new_arrivals: false,
  special_offers: false,
  flash_sales: false,
  combos: false,
  back_in_stock: false,
  price_drops: false,
  announcements: false,
};

const storeAlertOptions: Array<{ key: keyof StoreSubscriptionPreferences; label: string }> = [
  { key: 'new_arrivals', label: 'New arrivals' },
  { key: 'special_offers', label: 'Special offers' },
  { key: 'flash_sales', label: 'Flash sales' },
  { key: 'combos', label: 'Product combos' },
  { key: 'back_in_stock', label: 'Back in stock' },
  { key: 'price_drops', label: 'Price drops' },
  { key: 'announcements', label: 'Store announcements' },
];

const EStore: React.FC = () => {

  const { setCurrentView, setShowAuthModal } = useAppContext();
  const { user, isAuthenticated, signOut } = useAuth();
  const { network, preferences: dataUsagePreferences } = useNetwork();
  const { branding } = useBrandingSettings();
  const { cart, addToCart, removeFromCart, updateQuantity, cartCount, cartTotal, clearCart } = useCart();
  const { productHandle } = useParams<{ productHandle?: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const requestedProductHandle = productHandle || new URLSearchParams(location.search).get('product');

  const [products, setProducts] = useState<Product[]>([]);
  const [collections, setCollections] = useState<Collection[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedCollection, setSelectedCollection] = useState<string>('all-products');
  const [selectedStoreCategory, setSelectedStoreCategory] = useState('');
  const [selectedStoreCountry, setSelectedStoreCountry] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [selectedVariant, setSelectedVariant] = useState<any>(null);
  const [selectedSize, setSelectedSize] = useState('');
  const [selectedColor, setSelectedColor] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [showCart, setShowCart] = useState(false);
  const [hoveredImage, setHoveredImage] = useState<string | null>(null);
  const [imageZoomPos, setImageZoomPos] = useState({ x: 0, y: 0 });
  const [showShareModal, setShowShareModal] = useState(false);
  const [shareProduct, setShareProduct] = useState<Product | null>(null);
  const [activeMarketplaceTab, setActiveMarketplaceTab] = useState<'home' | 'wishlist'>('home');
  const [wishlistIds, setWishlistIds] = useState<Set<string>>(() => new Set());
  const [showAllCategories, setShowAllCategories] = useState(false);
  const [storeSubscription, setStoreSubscription] = useState<StoreSubscriptionPreferences | null>(null);
  const [storeAlertPreferences, setStoreAlertPreferences] = useState(emptyStoreSubscriptionPreferences);
  const [productAlertPreferences, setProductAlertPreferences] = useState({ back_in_stock: false, price_drops: false });
  const [storeAlertPanelOpen, setStoreAlertPanelOpen] = useState(false);
  const [savingStoreAlerts, setSavingStoreAlerts] = useState(false);
  const [savingProductAlerts, setSavingProductAlerts] = useState(false);
  const variantSizes = [...new Set((selectedProduct?.variants || []).map((variant: any) => String(variant.option1 || '').trim()).filter(Boolean))];
  const variantColors = [...new Set((selectedProduct?.variants || []).map((variant: any) => String(variant.option2 || '').trim()).filter(Boolean))];
  const sizes = variantSizes.length > 0
    ? variantSizes
    : (selectedProduct?.has_variants && !selectedProduct.variants?.length ? ['S', 'M', 'L', 'XL', '2XL', '3XL'] : []);
  const isVariantInStock = (variant: any) => variant.inventory_qty == null || Number(variant.inventory_qty) > 0;

  // Share product to social media
  const getShareUrl = (product: Product) => `${getSiteOrigin()}/products/${encodeURIComponent(product.handle || product.id)}`;
  const getShareText = (product: Product) => `Check out ${product.name} - ${formatMinorUnits(product.price, product.metadata?.currency || product.store?.currency)} at ${branding.appName} Marketplace. Free delivery nationwide.`;
  const getShareImage = (product: Product) => product.images?.[0] || '';

  const handleShare = (product: Product, platform: string) => {
    const url = getShareUrl(product);
    const text = getShareText(product);
    const image = getShareImage(product);
    let shareUrl = '';
    switch (platform) {
      case 'facebook':
        shareUrl = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}&quote=${encodeURIComponent(text)}`;
        break;
      case 'twitter':
        shareUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`;
        break;
      case 'whatsapp':
        shareUrl = `https://wa.me/?text=${encodeURIComponent(text + '\n\n' + url + (image ? '\n' + image : ''))}`;
        break;
      case 'telegram':
        shareUrl = `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`;
        break;
      case 'linkedin':
        shareUrl = `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}`;
        break;
      case 'copy':
        navigator.clipboard.writeText(url).then(() => {
          toast({ title: 'Link Copied!', description: 'Product link copied to clipboard.' });
        });
        return;
    }
    if (shareUrl) window.open(shareUrl, '_blank', 'width=600,height=400,noopener,noreferrer');
  };

  const openShareModal = (e: React.MouseEvent, product: Product) => {
    e.stopPropagation();
    setShareProduct(product);
    setShowShareModal(true);
  };



  const fetchCollections = useCallback(async () => {
    try {
      if (network.internetAvailable === false) {
        setCollections(await readMarketplaceCache<Collection[]>('marketplace-collections', 'visible') || []);
        return;
      }
      const { data, error } = await supabase.from('ecom_collections').select('*').eq('is_visible', true);
      if (error) throw error;
      const fetchedCollections = data || [];
      setCollections(fetchedCollections);
      await writeMarketplaceCache('marketplace-collections', 'visible', fetchedCollections);
    } catch (error) {
      console.error('Could not load Marketplace collections:', error);
      setCollections(await readMarketplaceCache<Collection[]>('marketplace-collections', 'visible') || []);
    }
  }, [network.internetAvailable]);

  const fetchProducts = useCallback(async (collectionHandle?: string) => {
    setLoading(true);
    const cacheKey = collectionHandle || 'all-products';
    try {
      if (network.internetAvailable === false) {
        setProducts(await readMarketplaceCache<Product[]>('marketplace-products', cacheKey) || []);
        return;
      }
      let fetchedProducts: Product[] = [];
      if (collectionHandle && collectionHandle !== 'all-products') {
        const { data: col, error: collectionError } = await supabase.from('ecom_collections').select('*').eq('handle', collectionHandle).single();
        if (collectionError) throw collectionError;
        if (!col) { setProducts([]); setLoading(false); return; }
        const { data: links, error: linksError } = await supabase.from('ecom_product_collections').select('product_id, position').eq('collection_id', col.id).order('position');
        if (linksError) throw linksError;
        if (!links || links.length === 0) { setProducts([]); setLoading(false); return; }
        const ids = links.map(l => l.product_id);
        const { data: prods, error: productsError } = await supabase.from('ecom_products').select('*').in('id', ids).eq('status', 'active');
        if (productsError) throw productsError;
        fetchedProducts = ids.map(id => prods?.find(p => p.id === id)).filter(Boolean) as Product[];
      } else {
        const { data, error } = await supabase.from('ecom_products').select('*').eq('status', 'active').order('created_at', { ascending: false });
        if (error) throw error;
        fetchedProducts = (data || []) as Product[];
      }

      const storeIds = [...new Set(fetchedProducts.map(product => product.store_id).filter(Boolean))] as string[];
      if (storeIds.length > 0) {
        const { data: stores, error } = await supabase
          .from('stores')
          .select('id, name, currency, category, country')
          .in('id', storeIds);
        if (error) throw error;
        const storesById = new Map((stores || []).map(store => [store.id, store]));
        fetchedProducts = fetchedProducts.map(product => ({
          ...product,
          store: product.store_id ? storesById.get(product.store_id) || null : null,
        }));
      }
      setProducts(fetchedProducts);
      await writeMarketplaceCache('marketplace-products', cacheKey, fetchedProducts);
    } catch (error) {
      console.error('Could not load Marketplace products:', error);
      setProducts(await readMarketplaceCache<Product[]>('marketplace-products', cacheKey) || []);
    } finally {
      setLoading(false);
    }
  }, [network.internetAvailable]);

  useEffect(() => { fetchCollections(); }, [fetchCollections]);
  useEffect(() => { fetchProducts(selectedCollection); }, [selectedCollection, fetchProducts]);

  const alertProductId = selectedProduct?.id;
  const alertStoreId = selectedProduct?.store_id;
  useEffect(() => {
    let active = true;
    setStoreSubscription(null);
    setStoreAlertPreferences(emptyStoreSubscriptionPreferences);
    setProductAlertPreferences({ back_in_stock: false, price_drops: false });
    setStoreAlertPanelOpen(false);

    if (!user?.id || !alertProductId) return () => { active = false; };

    const loadAlertPreferences = async () => {
      try {
        const [storeResult, productResult] = await Promise.all([
          alertStoreId
            ? supabase.from('store_customer_subscriptions')
              .select('subscribed,new_arrivals,special_offers,flash_sales,combos,back_in_stock,price_drops,announcements')
              .eq('store_id', alertStoreId)
              .eq('user_id', user.id)
              .maybeSingle()
            : Promise.resolve({ data: null, error: null }),
          supabase.from('product_notification_subscriptions')
            .select('back_in_stock,price_drops')
            .eq('product_id', alertProductId)
            .eq('user_id', user.id)
            .maybeSingle(),
        ]);
        if (storeResult.error) throw storeResult.error;
        if (productResult.error) throw productResult.error;
        if (!active) return;
        const storePreferences = storeResult.data as StoreSubscriptionPreferences | null;
        setStoreSubscription(storePreferences);
        setStoreAlertPreferences(storePreferences || emptyStoreSubscriptionPreferences);
        setProductAlertPreferences({
          back_in_stock: Boolean(productResult.data?.back_in_stock),
          price_drops: Boolean(productResult.data?.price_drops),
        });
      } catch (error) {
        console.error('Could not load Marketplace notification preferences:', error);
        toast({
          title: 'Could not load alert preferences',
          description: error instanceof Error ? error.message : 'Please try again.',
          variant: 'destructive',
        });
      }
    };

    void loadAlertPreferences();
    return () => { active = false; };
  }, [alertProductId, alertStoreId, user?.id]);

  const saveStoreAlertPreferences = async () => {
    if (!user?.id || !selectedProduct?.store_id) {
      setShowAuthModal(true);
      return;
    }
    setSavingStoreAlerts(true);
    const preferences = { ...storeAlertPreferences, subscribed: true };
    const query = storeSubscription
      ? supabase.from('store_customer_subscriptions')
        .update({ ...preferences, opted_out_at: null, updated_at: new Date().toISOString() })
        .eq('store_id', selectedProduct.store_id)
        .eq('user_id', user.id)
      : supabase.from('store_customer_subscriptions')
        .insert({ ...preferences, store_id: selectedProduct.store_id, user_id: user.id });
    const { error } = await query;
    if (error) {
      toast({ title: 'Could not save store alerts', description: error.message, variant: 'destructive' });
    } else {
      setStoreSubscription(preferences);
      setStoreAlertPreferences(preferences);
      setStoreAlertPanelOpen(false);
      toast({ title: 'Store alerts saved', description: 'You can change these preferences at any time.' });
    }
    setSavingStoreAlerts(false);
  };

  const unfollowStore = async () => {
    if (!user?.id || !selectedProduct?.store_id) return;
    const { error } = await supabase.from('store_customer_subscriptions')
      .update({ subscribed: false, opted_out_at: new Date().toISOString(), updated_at: new Date().toISOString() })
      .eq('store_id', selectedProduct.store_id)
      .eq('user_id', user.id);
    if (error) {
      toast({ title: 'Could not unfollow store', description: error.message, variant: 'destructive' });
    } else {
      setStoreSubscription((current) => current ? { ...current, subscribed: false } : current);
      setStoreAlertPreferences((current) => ({ ...current, subscribed: false }));
      setStoreAlertPanelOpen(false);
      toast({ title: 'Store unfollowed' });
    }
  };

  const saveProductAlertPreferences = async () => {
    if (!user?.id || !selectedProduct) {
      setShowAuthModal(true);
      return;
    }
    setSavingProductAlerts(true);
    const { data: existing, error: lookupError } = await supabase.from('product_notification_subscriptions')
      .select('id')
      .eq('product_id', selectedProduct.id)
      .eq('user_id', user.id)
      .maybeSingle();
    if (lookupError) {
      toast({ title: 'Could not save product alerts', description: lookupError.message, variant: 'destructive' });
      setSavingProductAlerts(false);
      return;
    }
    if (!productAlertPreferences.back_in_stock && !productAlertPreferences.price_drops) {
      if (existing) {
        const { error } = await supabase.from('product_notification_subscriptions')
          .delete()
          .eq('product_id', selectedProduct.id)
          .eq('user_id', user.id);
        if (error) {
          toast({ title: 'Could not remove product alerts', description: error.message, variant: 'destructive' });
          setSavingProductAlerts(false);
          return;
        }
      }
      toast({ title: 'Product alerts turned off' });
      setSavingProductAlerts(false);
      return;
    }
    const query = existing
      ? supabase.from('product_notification_subscriptions')
        .update({ ...productAlertPreferences, updated_at: new Date().toISOString() })
        .eq('product_id', selectedProduct.id)
        .eq('user_id', user.id)
      : supabase.from('product_notification_subscriptions')
        .insert({ ...productAlertPreferences, product_id: selectedProduct.id, user_id: user.id });
    const { error } = await query;
    if (error) {
      toast({ title: 'Could not save product alerts', description: error.message, variant: 'destructive' });
    } else {
      toast({ title: 'Product alerts saved' });
    }
    setSavingProductAlerts(false);
  };

  const filteredProducts = products.filter(p => {
    if (!searchQuery) return true;
    const q = searchQuery.toLowerCase();
    return p.name.toLowerCase().includes(q) || p.description?.toLowerCase().includes(q) || p.product_type?.toLowerCase().includes(q)
      || p.store?.name?.toLowerCase().includes(q) || p.store?.country?.toLowerCase().includes(q);
  });
  const visibleProducts = filteredProducts.filter(product =>
    (!selectedStoreCategory || product.store?.category === selectedStoreCategory)
    && (!selectedStoreCountry || product.store?.country === selectedStoreCountry));
  const marketplaceProducts = activeMarketplaceTab === 'wishlist'
    ? visibleProducts.filter(product => wishlistIds.has(product.id))
    : visibleProducts;
  const heroProduct = products.find(product => product.images?.[0]);

  const toggleWishlist = (productId: string) => {
    setWishlistIds(current => {
      const next = new Set(current);
      if (next.has(productId)) next.delete(productId);
      else next.add(productId);
      return next;
    });
  };

  const handleQuickAdd = (event: React.MouseEvent, product: Product) => {
    event.stopPropagation();
    if (product.has_variants) {
      void openProduct(product);
      return;
    }
    addToCart({
      product_id: product.id,
      name: product.name,
      sku: product.sku || product.handle,
      price: product.price,
      image: product.images?.[0],
      currency: normalizeCurrencyCode(product.metadata?.currency || product.store?.currency),
      store_id: product.store_id,
      store_name: product.store?.name,
    }, 1);
    toast({ title: 'Added to cart', description: `${product.name} added to your cart.` });
  };

  const openProduct = useCallback(async (product: Product) => {
    const p = { ...product };
    if (p.has_variants && (!p.variants || p.variants.length === 0)) {
      const { data } = await supabase.from('ecom_product_variants').select('*').eq('product_id', p.id).order('position');
      p.variants = data || [];
    }
    setSelectedProduct(p);
    setQuantity(1);
    if (p.variants && p.variants.length > 0) {
      const sorted = [...p.variants].sort((a, b) => (a.position || 0) - (b.position || 0));
      const first = sorted.find(v => v.inventory_qty == null || v.inventory_qty > 0) || sorted[0];
      setSelectedVariant(first);
      setSelectedSize(first?.option1 || '');
      setSelectedColor(first?.option2 || '');
    } else {
      setSelectedVariant(null);
      setSelectedSize('');
      setSelectedColor('');
    }
    navigate(`/products/${encodeURIComponent(p.handle || p.id)}`);
  }, [navigate]);

  useEffect(() => {
    if (!requestedProductHandle) {
      if (selectedProduct) setSelectedProduct(null);
      return;
    }
    if (loading) return;
    const sharedProduct = products.find((product) =>
      product.handle === requestedProductHandle || product.id === requestedProductHandle
    );
    if (sharedProduct && selectedProduct?.id !== sharedProduct.id) void openProduct(sharedProduct);
  }, [requestedProductHandle, products, loading, openProduct, selectedProduct]);

  const handleSizeSelect = (size: string) => {
    setSelectedSize(size);
    const variantsForSize = (selectedProduct?.variants || []).filter((variant: any) => variant.option1 === size);
    const variant = variantsForSize.find((entry: any) => entry.option2 === selectedColor && isVariantInStock(entry))
      || variantsForSize.find(isVariantInStock)
      || variantsForSize[0];
    setSelectedVariant(variant || null);
    setSelectedColor(variant?.option2 || '');
  };

  const handleColorSelect = (color: string) => {
    setSelectedColor(color);
    const variantsForColor = (selectedProduct?.variants || []).filter((variant: any) =>
      variant.option2 === color && (!variantSizes.length || variant.option1 === selectedSize)
    );
    const variant = variantsForColor.find(isVariantInStock) || variantsForColor[0];
    setSelectedVariant(variant || null);
  };

  const getInStock = (): boolean => {
    if (selectedProduct?.variants?.length) return Boolean(selectedVariant && isVariantInStock(selectedVariant));
    if (selectedProduct?.has_variants) return true;
    if (selectedProduct?.inventory_qty == null) return true;
    return selectedProduct.inventory_qty > 0;
  };

  const handleAddToCart = () => {
    if (!selectedProduct) return;
    if (sizes.length > 0 && !selectedSize) { toast({ title: 'Select a size', description: 'Please select a size before adding to cart.' }); return; }
    if (variantColors.length > 0 && !selectedColor) { toast({ title: 'Select a color', description: 'Please select a color before adding to cart.' }); return; }
    if (selectedProduct.variants?.length && !selectedVariant) { toast({ title: 'Select an available variant', description: 'Please choose an available size and color combination.' }); return; }
    addToCart({
      product_id: selectedProduct.id,
      variant_id: selectedVariant?.id || undefined,
      name: selectedProduct.name,
      variant_title: [selectedSize, selectedColor].filter(Boolean).join(' / ') || selectedVariant?.title || undefined,
      sku: selectedVariant?.sku || selectedProduct.sku || selectedProduct.handle,
      price: selectedVariant?.price || selectedProduct.price,
      image: selectedProduct.images?.[0],
      currency: normalizeCurrencyCode(selectedProduct.metadata?.currency || selectedProduct.store?.currency),
      store_id: selectedProduct.store_id,
      store_name: selectedProduct.store?.name,
    }, quantity);
    toast({
      title: getInStock() ? 'Added to cart' : 'Added to cart — out of stock',
      description: getInStock()
        ? `${selectedProduct.name}${selectedSize ? ` (${selectedSize})` : ''} x${quantity}`
        : `${selectedProduct.name} can still be ordered, but fulfillment may be delayed while it is restocked.`,
    });
  };

  const handleImageMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    setImageZoomPos({ x: ((e.clientX - rect.left) / rect.width) * 100, y: ((e.clientY - rect.top) / rect.height) * 100 });
  };

  const currentPrice = selectedVariant?.price || selectedProduct?.price || 0;

  // Product Detail View
  if (selectedProduct) {
    return (
      <div className="min-h-screen bg-gray-950 pt-20 pb-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <button onClick={() => { setCurrentView('estore'); navigate('/'); }} className="flex items-center gap-2 text-sm text-gray-400 hover:text-white mb-6 transition-colors group">
            <ArrowLeft className="w-4 h-4 group-hover:-translate-x-1 transition-transform" /> Back to Store
          </button>
          <div className="grid lg:grid-cols-2 gap-10">
            {/* Image with zoom */}
            <div className="relative rounded-2xl overflow-hidden bg-gray-900 border border-gray-800/50 aspect-square cursor-crosshair"
              onMouseMove={handleImageMouseMove}
              onMouseEnter={() => setHoveredImage(selectedProduct.images?.[0])}
              onMouseLeave={() => setHoveredImage(null)}>
              <img src={selectedProduct.images?.[0] || '/placeholder.svg'} alt={selectedProduct.name}
                className="w-full h-full object-contain p-8 transition-transform duration-200"
                style={hoveredImage ? { transform: 'scale(2)', transformOrigin: `${imageZoomPos.x}% ${imageZoomPos.y}%` } : {}} />
              {!getInStock() && (
                <div className="absolute inset-0 bg-black/60 flex flex-col items-center justify-center gap-2">
                  <span className="px-6 py-3 bg-red-500/90 text-white font-bold rounded-xl text-lg">OUT OF STOCK</span>
                  <span className="text-sm font-medium text-white">Available to order</span>
                </div>
              )}
              <div className="absolute top-4 left-4">
                <span className="px-3 py-1.5 rounded-lg text-xs font-bold bg-purple-500/20 text-purple-400 border border-purple-500/30 backdrop-blur-sm">
                  {selectedProduct.product_type}
                </span>
              </div>
            </div>

            {/* Product Info */}
            <div className="space-y-6">
              <div>
                <span className="text-sm text-purple-400 font-medium">{selectedProduct.product_type}</span>
                <h1 className="text-3xl font-bold text-white mt-1">{selectedProduct.name}</h1>
                <p className="text-3xl font-bold text-purple-400 mt-3">{formatMinorUnits(currentPrice, selectedProduct.metadata?.currency || selectedProduct.store?.currency)}</p>
                {!getInStock() && (
                  <p role="status" className="mt-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-200">
                    Out of stock — you can still add this item to your order. Fulfillment may be delayed while it is restocked.
                  </p>
                )}
                {selectedProduct.store && (
                  <>
                    <p className="mt-2 text-sm text-gray-400">
                      Sold by <span className="font-medium text-gray-200">{selectedProduct.store.name}</span>
                      {selectedProduct.store.category && ` · ${STORE_CATEGORIES.find(category => category.value === selectedProduct.store?.category)?.label || selectedProduct.store.category}`}
                      {selectedProduct.store.country && ` · ${selectedProduct.store.country}`}
                    </p>
                    <div className="mt-4 rounded-xl border border-gray-800 bg-gray-900/70 p-4">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <p className="text-sm font-semibold text-white">Store updates</p>
                          <p className="mt-1 text-xs text-gray-400">Choose which updates you want from {selectedProduct.store.name}.</p>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              if (!user?.id) {
                                setShowAuthModal(true);
                                return;
                              }
                              setStoreAlertPanelOpen((open) => !open);
                            }}
                            className="rounded-lg border border-purple-500/40 px-3 py-2 text-xs font-semibold text-purple-200 hover:bg-purple-500/10"
                          >
                            {storeSubscription?.subscribed ? 'Manage alerts' : 'Follow store'}
                          </button>
                          {storeSubscription?.subscribed && (
                            <button
                              type="button"
                              onClick={() => void unfollowStore()}
                              className="rounded-lg px-2 py-2 text-xs font-semibold text-gray-400 hover:text-white"
                            >
                              Unfollow
                            </button>
                          )}
                        </div>
                      </div>
                      {storeAlertPanelOpen && (
                        <div className="mt-4 border-t border-gray-800 pt-4">
                          <div className="grid sm:grid-cols-2 gap-3">
                            {storeAlertOptions.map((option) => (
                              <label key={option.key} className="flex items-center gap-2 text-sm text-gray-300">
                                <input
                                  type="checkbox"
                                  checked={storeAlertPreferences[option.key]}
                                  onChange={(event) => setStoreAlertPreferences((current) => ({
                                    ...current,
                                    [option.key]: event.target.checked,
                                  }))}
                                  className="accent-purple-500"
                                />
                                {option.label}
                              </label>
                            ))}
                          </div>
                          <button
                            type="button"
                            onClick={() => void saveStoreAlertPreferences()}
                            disabled={savingStoreAlerts}
                            className="mt-4 rounded-lg bg-purple-600 px-4 py-2 text-sm font-semibold text-white hover:bg-purple-500 disabled:opacity-60"
                          >
                            {savingStoreAlerts ? 'Saving...' : 'Save store alerts'}
                          </button>
                        </div>
                      )}
                    </div>
                  </>
                )}
                <div className="mt-4 rounded-xl border border-gray-800 bg-gray-900/70 p-4">
                  <p className="text-sm font-semibold text-white">Product alerts</p>
                  <p className="mt-1 text-xs text-gray-400">Get an alert when availability or pricing changes.</p>
                  <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2">
                    <label className="flex items-center gap-2 text-sm text-gray-300">
                      <input
                        type="checkbox"
                        checked={productAlertPreferences.back_in_stock}
                        onChange={(event) => setProductAlertPreferences((current) => ({
                          ...current,
                          back_in_stock: event.target.checked,
                        }))}
                        className="accent-purple-500"
                      />
                      Back in stock
                    </label>
                    <label className="flex items-center gap-2 text-sm text-gray-300">
                      <input
                        type="checkbox"
                        checked={productAlertPreferences.price_drops}
                        onChange={(event) => setProductAlertPreferences((current) => ({
                          ...current,
                          price_drops: event.target.checked,
                        }))}
                        className="accent-purple-500"
                      />
                      Price drops
                    </label>
                  </div>
                  <button
                    type="button"
                    onClick={() => void saveProductAlertPreferences()}
                    disabled={savingProductAlerts}
                    className="mt-4 rounded-lg border border-gray-700 px-4 py-2 text-sm font-semibold text-gray-200 hover:bg-gray-800 disabled:opacity-60"
                  >
                    {savingProductAlerts ? 'Saving...' : 'Save product alerts'}
                  </button>
                </div>
                <div className="flex items-center gap-2 mt-2">
                  <Truck className="w-4 h-4 text-emerald-400" />
                  <span className="text-sm text-emerald-400 font-medium">Free Delivery Nationwide</span>
                </div>
              </div>

              <p className="text-gray-400 leading-relaxed">{selectedProduct.description}</p>

              {/* Metadata */}
              {selectedProduct.metadata && Object.keys(selectedProduct.metadata).filter(k => k !== 'currency').length > 0 && (
                <div className="grid grid-cols-2 gap-3">
                  {Object.entries(selectedProduct.metadata).filter(([key]) => key !== 'currency').map(([key, val]) => (
                    <div key={key} className="p-3 rounded-xl bg-gray-900/80 border border-gray-800/50">
                      <span className="text-xs text-gray-500 capitalize">{key.replace(/_/g, ' ')}</span>
                      <p className="text-sm text-white font-medium mt-0.5">{String(val)}</p>
                    </div>
                  ))}
                </div>
              )}

              {/* Size Selector */}
              {sizes.length > 0 && (
                <div>
                  <label className="block text-sm font-semibold text-white mb-3">Select Size</label>
                  <div className="flex flex-wrap gap-2">
                    {sizes.map((size: string) => {
                      const variantsForSize = (selectedProduct.variants || []).filter((variant: any) => variant.option1 === size);
                      const sizeInStock = variantsForSize.length
                        ? variantsForSize.some(isVariantInStock)
                        : !selectedProduct.variants?.length;
                      return (
                        <button
                          key={size}
                          type="button"
                          onClick={() => handleSizeSelect(size)}
                          title={sizeInStock ? undefined : 'Out of stock, but still available to order'}
                          aria-label={`Size ${size}${sizeInStock ? '' : ', out of stock but available to order'}`}
                          aria-pressed={selectedSize === size}
                          className={`px-5 py-2.5 rounded-xl font-medium text-sm transition-all ${
                            selectedSize === size ? 'bg-purple-500 text-white shadow-lg shadow-purple-500/25' :
                            sizeInStock ? 'bg-gray-800 text-gray-300 border border-gray-700 hover:border-purple-500/50' :
                            'bg-amber-500/10 text-amber-200 border border-amber-500/30 hover:bg-amber-500/20'
                          }`}>
                          {size}
                          {!sizeInStock && <span className="ml-1.5 text-[10px] text-amber-200">Out of stock</span>}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {variantColors.length > 0 && (
                <div>
                  <label className="block text-sm font-semibold text-white mb-3">Select Color</label>
                  <div className="flex flex-wrap gap-2">
                    {variantColors.map((color: string) => {
                      const variantsForColor = (selectedProduct.variants || []).filter((variant: any) =>
                        variant.option2 === color && (!variantSizes.length || variant.option1 === selectedSize)
                      );
                      const colorInStock = variantsForColor.some(isVariantInStock);
                      const colorCombinationExists = variantsForColor.length > 0;
                      return (
                        <button
                          key={color}
                          type="button"
                          onClick={() => colorCombinationExists && handleColorSelect(color)}
                          disabled={!colorCombinationExists}
                          title={!colorCombinationExists ? 'Unavailable for the selected size' : colorInStock ? undefined : 'Out of stock, but still available to order'}
                          aria-label={`Color ${color}${!colorCombinationExists ? ', unavailable for the selected size' : colorInStock ? '' : ', out of stock but available to order'}`}
                          aria-pressed={selectedColor === color}
                          className={`px-4 py-2.5 rounded-xl font-medium text-sm capitalize transition-all ${
                            selectedColor === color
                              ? 'bg-purple-500 text-white shadow-lg shadow-purple-500/25'
                              : colorInStock
                                ? 'bg-gray-800 text-gray-300 border border-gray-700 hover:border-purple-500/50'
                                : colorCombinationExists
                                  ? 'bg-amber-500/10 text-amber-200 border border-amber-500/30 hover:bg-amber-500/20'
                                  : 'bg-gray-900/50 text-gray-600 border border-gray-800/30 cursor-not-allowed'
                          }`}
                        >
                          {color}
                          {!colorInStock && colorCombinationExists && <span className="ml-1.5 text-[10px] text-amber-200">Out of stock</span>}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Quantity */}
              <div>
                <label className="block text-sm font-semibold text-white mb-3">Quantity</label>
                <div className="flex items-center gap-3">
                  <button onClick={() => setQuantity(Math.max(1, quantity - 1))} className="w-10 h-10 rounded-xl bg-gray-800 border border-gray-700 flex items-center justify-center text-white hover:bg-gray-700 transition-colors">
                    <Minus className="w-4 h-4" />
                  </button>
                  <span className="text-lg font-bold text-white w-12 text-center">{quantity}</span>
                  <button onClick={() => setQuantity(quantity + 1)} className="w-10 h-10 rounded-xl bg-gray-800 border border-gray-700 flex items-center justify-center text-white hover:bg-gray-700 transition-colors">
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Add to Cart */}
              <button onClick={handleAddToCart}
                disabled={(sizes.length > 0 && !selectedSize) || (variantColors.length > 0 && !selectedColor) || (Boolean(selectedProduct.variants?.length) && !selectedVariant)}
                className="w-full flex items-center justify-center gap-3 px-8 py-4 rounded-xl bg-gradient-to-r from-purple-500 to-indigo-600 text-white font-bold text-lg hover:shadow-lg hover:shadow-purple-500/25 transition-all disabled:opacity-50 disabled:cursor-not-allowed">
                <ShoppingCart className="w-5 h-5" />
                {(sizes.length > 0 && !selectedSize) ? 'Select a Size' : (variantColors.length > 0 && !selectedColor) ? 'Select a Color' : `Add to Cart - ${formatMinorUnits(currentPrice * quantity, selectedProduct.metadata?.currency || selectedProduct.store?.currency)}`}
              </button>

              {/* Share Product */}
              <div className="p-4 rounded-xl bg-gray-900/60 border border-gray-800/50">
                <p className="text-sm font-semibold text-white mb-3 flex items-center gap-2"><Share2 className="w-4 h-4 text-purple-400" /> Share this Product</p>
                <div className="flex flex-wrap gap-2">
                  {[
                    { platform: 'facebook', label: 'Facebook', color: 'bg-blue-600/20 text-blue-400 border-blue-500/30 hover:bg-blue-600/30' },
                    { platform: 'whatsapp', label: 'WhatsApp', color: 'bg-emerald-600/20 text-emerald-400 border-emerald-500/30 hover:bg-emerald-600/30' },
                    { platform: 'twitter', label: 'X / Twitter', color: 'bg-gray-700/50 text-gray-300 border-gray-600/50 hover:bg-gray-700' },
                    { platform: 'telegram', label: 'Telegram', color: 'bg-cyan-600/20 text-cyan-400 border-cyan-500/30 hover:bg-cyan-600/30' },
                    { platform: 'linkedin', label: 'LinkedIn', color: 'bg-blue-700/20 text-blue-300 border-blue-600/30 hover:bg-blue-700/30' },
                    { platform: 'copy', label: 'Copy Link', color: 'bg-purple-500/15 text-purple-400 border-purple-500/30 hover:bg-purple-500/25' },
                  ].map(({ platform, label, color }) => (
                    <button key={platform} onClick={() => handleShare(selectedProduct, platform)}
                      className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border transition-all ${color}`}>
                      {platform === 'copy' ? <Copy className="w-3.5 h-3.5" /> : <ExternalLink className="w-3.5 h-3.5" />}
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Trust badges */}
              <div className="grid grid-cols-3 gap-3">
                {[
                  { icon: <Truck className="w-5 h-5" />, label: 'Free Delivery' },
                  { icon: <Shield className="w-5 h-5" />, label: 'Secure Payment' },
                  { icon: <Package className="w-5 h-5" />, label: 'Quality Assured' },
                ].map((badge, i) => (
                  <div key={i} className="flex flex-col items-center gap-2 p-3 rounded-xl bg-gray-900/60 border border-gray-800/50 text-center">
                    <span className="text-purple-400">{badge.icon}</span>
                    <span className="text-xs text-gray-400 font-medium">{badge.label}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Store Listing View
  const scrollToCategories = () => {
    setActiveMarketplaceTab('home');
    document.getElementById('marketplace-categories')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };
  const goToHome = () => {
    setActiveMarketplaceTab('home');
    setSelectedStoreCategory('');
    setSelectedStoreCountry('');
  };
  const navItems = [
    { label: 'Home', icon: Home, action: goToHome, active: activeMarketplaceTab === 'home' },
    { label: 'Categories', icon: LayoutGrid, action: scrollToCategories, active: false },
    { label: 'Wishlist', icon: Heart, action: () => setActiveMarketplaceTab('wishlist'), active: activeMarketplaceTab === 'wishlist', count: wishlistIds.size },
  ];
  const topCategories = showAllCategories ? STORE_CATEGORIES : STORE_CATEGORIES.slice(0, 5);

  return (
    <div className="min-h-screen bg-slate-50 pb-24 pt-16 font-sans text-slate-900 lg:pb-0">
      <aside className="fixed bottom-0 left-0 top-16 z-40 hidden w-56 flex-col border-r border-slate-200 bg-white px-4 py-5 lg:flex">
        <button type="button" onClick={goToHome} className="mb-9 flex items-center gap-3 px-2 text-left">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-lg shadow-indigo-200"><ShoppingBag className="h-5 w-5" /></span>
          <span className="min-w-0">
            <span className="block truncate text-base font-bold text-slate-900">{branding.appName}</span>
            <span className="block text-xs text-slate-500">Marketplace</span>
          </span>
        </button>

        <nav className="space-y-1" aria-label="Marketplace navigation">
          {navItems.map(({ label, icon: Icon, action, active, count }) => (
            <button key={label} type="button" onClick={action} aria-current={active ? 'page' : undefined}
              className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                active ? 'bg-indigo-50 text-indigo-700' : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}>
              <Icon className="h-[18px] w-[18px]" />
              <span>{label}</span>
              {count ? <span className="ml-auto rounded-full bg-indigo-100 px-2 py-0.5 text-xs text-indigo-700">{count}</span> : null}
            </button>
          ))}
          <button type="button" onClick={() => setCurrentView('my-orders')} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900">
            <ClipboardList className="h-[18px] w-[18px]" /><span>Orders</span>
          </button>
          {isAuthenticated && (
            <button type="button" onClick={() => setCurrentView('store-office')} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900">
              <Store className="h-[18px] w-[18px]" /><span>My Store</span>
            </button>
          )}
        </nav>

        <div className="mt-auto border-t border-slate-100 pt-4">
          {isAuthenticated ? (
            <>
              <button type="button" onClick={() => setCurrentView('account-settings')} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900">
                <Settings className="h-[18px] w-[18px]" /><span>Settings</span>
              </button>
              <button type="button" onClick={() => { void signOut(); }} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-50 hover:text-rose-600">
                <LogOut className="h-[18px] w-[18px]" /><span>Log out</span>
              </button>
            </>
          ) : (
            <button type="button" onClick={() => setShowAuthModal(true)} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-indigo-700 hover:bg-indigo-50">
              <UserRound className="h-[18px] w-[18px]" /><span>Sign in</span>
            </button>
          )}
        </div>
      </aside>

      <div className="lg:pl-56">
        <header className="sticky top-16 z-30 border-b border-slate-200/80 bg-white/95 backdrop-blur">
          <div className="mx-auto flex h-[68px] max-w-[1440px] items-center gap-3 px-4 sm:px-6 lg:px-8">
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white lg:hidden"><ShoppingBag className="h-4 w-4" /></span>
              <div className="relative w-full max-w-2xl">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input type="search" value={searchQuery} onChange={event => setSearchQuery(event.target.value)}
                  placeholder="Search for products..." aria-label="Search marketplace products"
                  className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-4 text-sm text-slate-900 outline-none transition focus:border-indigo-400 focus:bg-white focus:ring-4 focus:ring-indigo-100" />
              </div>
            </div>
            <button type="button" onClick={() => setShowCart(true)} aria-label={`Open shopping cart, ${cartCount} items`}
              className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 transition hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-700">
              <ShoppingCart className="h-[18px] w-[18px]" />
              {cartCount > 0 && <span className="absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-indigo-600 px-1 text-[10px] font-bold text-white">{cartCount}</span>}
            </button>
            <button type="button" onClick={() => isAuthenticated ? setCurrentView('account-settings') : setShowAuthModal(true)}
              className="hidden h-10 items-center gap-2 rounded-xl px-2 text-sm font-medium text-slate-600 transition hover:bg-slate-50 sm:flex">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-indigo-100 text-indigo-700"><UserRound className="h-4 w-4" /></span>
              <span>{isAuthenticated ? 'My account' : 'Sign in'}</span>
            </button>
          </div>
        </header>

        <div className="mx-auto max-w-[1440px] space-y-7 px-4 py-5 sm:px-6 sm:py-7 lg:px-8">
          <section className="grid gap-5 lg:grid-cols-[minmax(0,1.8fr)_minmax(300px,0.9fr)]">
            <div className="relative flex min-h-[240px] overflow-hidden rounded-2xl bg-gradient-to-br from-slate-950 via-indigo-950 to-indigo-800 p-5 text-white shadow-xl shadow-indigo-100 sm:min-h-[250px] sm:p-8">
              <div className="absolute -right-12 -top-24 h-64 w-64 rounded-full border border-white/10" />
              <div className="absolute -right-2 -top-14 h-48 w-48 rounded-full border border-white/10" />
              <div className="relative z-10 flex w-full items-center">
                <div className="relative z-10 max-w-[62%] sm:max-w-[52%]">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-indigo-100">
                    <Sparkles className="h-3 w-3" /> Discover something new
                  </span>
                  <h1 className="mt-4 text-2xl font-bold leading-tight sm:text-4xl">Find your next favourite</h1>
                  <p className="mt-2 max-w-sm text-xs leading-relaxed text-indigo-100/80 sm:text-sm">Shop unique finds from independent sellers across the VindiStream marketplace.</p>
                  <button type="button" onClick={() => document.getElementById('marketplace-products')?.scrollIntoView({ behavior: 'smooth' })}
                    className="mt-5 inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2.5 text-xs font-bold text-indigo-950 shadow-lg transition hover:bg-indigo-50 sm:text-sm">
                    Explore products <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
                {heroProduct?.images?.[0] ? (
                  <div className="absolute bottom-2 right-1 z-0 flex h-[68%] w-[32%] items-center justify-center sm:bottom-3 sm:right-6 sm:h-[82%] sm:w-[42%]">
                    <div className="absolute right-0 top-4 h-32 w-32 rounded-full bg-indigo-400/20 blur-2xl sm:h-48 sm:w-48" />
                    <img src={heroProduct.images[0]} alt={heroProduct.name} className="relative z-10 max-h-full max-w-full object-contain drop-shadow-2xl" />
                    {products.find(product => product.id !== heroProduct.id && product.images?.[0])?.images?.[0] && (
                      <img src={products.find(product => product.id !== heroProduct.id && product.images?.[0])?.images?.[0]}
                        alt="" aria-hidden="true" className="absolute bottom-1 right-0 z-0 hidden h-20 w-20 rounded-2xl border border-white/20 bg-white/10 object-contain p-2 opacity-80 sm:block" />
                    )}
                  </div>
                ) : (
                  <div className="absolute bottom-5 right-5 flex h-32 w-32 items-center justify-center rounded-full bg-white/10 text-white/80 sm:right-10 sm:h-44 sm:w-44">
                    <ShoppingBag className="h-16 w-16 sm:h-20 sm:w-20" />
                  </div>
                )}
              </div>
            </div>

            <section id="marketplace-categories" className="scroll-mt-24 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
              <div className="mb-3 flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-bold text-slate-900 sm:text-base">Top Categories</h2>
                  <p className="mt-0.5 text-xs text-slate-500">Browse by what you need</p>
                </div>
                <button type="button" onClick={() => setShowAllCategories(value => !value)} className="shrink-0 text-xs font-semibold text-indigo-700 hover:text-indigo-900">
                  {showAllCategories ? 'Show less' : 'View all'}
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {topCategories.map(category => {
                  const categoryCount = products.filter(product => product.store?.category === category.value).length;
                  return (
                    <button key={category.value} type="button" onClick={() => { setActiveMarketplaceTab('home'); setSelectedStoreCategory(category.value); }}
                      aria-pressed={selectedStoreCategory === category.value}
                      className={`flex min-w-0 items-center gap-2 rounded-xl border px-2.5 py-2 text-left transition ${
                        selectedStoreCategory === category.value ? 'border-indigo-200 bg-indigo-50' : 'border-slate-100 bg-slate-50/80 hover:border-indigo-100 hover:bg-indigo-50/60'
                      }`}>
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-base shadow-sm" aria-hidden="true">{category.icon}</span>
                      <span className="min-w-0">
                        <span className="block truncate text-[11px] font-semibold text-slate-800">{category.label}</span>
                        <span className="block text-[10px] text-slate-500">{categoryCount} {categoryCount === 1 ? 'product' : 'products'}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          </section>

          {collections.length > 0 && (
            <section className="flex gap-2 overflow-x-auto pb-1" aria-label="Product collections">
              <button type="button" onClick={() => setSelectedCollection('all-products')}
                className={`shrink-0 rounded-full border px-3.5 py-2 text-xs font-semibold transition ${
                  selectedCollection === 'all-products' ? 'border-indigo-600 bg-indigo-600 text-white' : 'border-slate-200 bg-white text-slate-600 hover:border-indigo-200'
                }`}>All products</button>
              {collections.map(collection => (
                <button key={collection.id} type="button" onClick={() => setSelectedCollection(collection.handle)}
                  className={`shrink-0 rounded-full border px-3.5 py-2 text-xs font-semibold transition ${
                    selectedCollection === collection.handle ? 'border-indigo-600 bg-indigo-600 text-white' : 'border-slate-200 bg-white text-slate-600 hover:border-indigo-200'
                  }`}>{collection.title}</button>
              ))}
            </section>
          )}

          <section id="marketplace-products" className="scroll-mt-24">
            <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-lg font-bold text-slate-900 sm:text-xl">{activeMarketplaceTab === 'wishlist' ? 'Your Wishlist' : 'Marketplace Picks'}</h2>
                  {selectedStoreCategory && (
                    <button type="button" onClick={() => setSelectedStoreCategory('')} className="rounded-full bg-indigo-50 px-2.5 py-1 text-[10px] font-semibold text-indigo-700">
                      {STORE_CATEGORIES.find(category => category.value === selectedStoreCategory)?.label} <X className="ml-1 inline h-3 w-3" />
                    </button>
                  )}
                </div>
                <p className="mt-0.5 text-xs text-slate-500">{marketplaceProducts.length} {marketplaceProducts.length === 1 ? 'product' : 'products'} to explore</p>
              </div>
              <select value={selectedStoreCountry} onChange={event => setSelectedStoreCountry(event.target.value)} aria-label="Filter products by country"
                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-700 outline-none focus:border-indigo-400 sm:w-auto sm:max-w-44">
                <option value="">All countries</option>
                {STORE_COUNTRIES.map(country => <option key={country} value={country}>{country}</option>)}
              </select>
            </div>

            {loading ? (
              <div className="flex items-center justify-center rounded-2xl border border-slate-200 bg-white py-24"><Loader2 className="h-9 w-9 animate-spin text-indigo-600" /></div>
            ) : marketplaceProducts.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-white px-5 py-16 text-center">
                <ShoppingBag className="mx-auto mb-3 h-12 w-12 text-slate-300" />
                <h3 className="text-base font-bold text-slate-900">{activeMarketplaceTab === 'wishlist' ? 'Your wishlist is empty' : 'No products found'}</h3>
                <p className="mx-auto mt-1 max-w-sm text-sm text-slate-500">
                  {activeMarketplaceTab === 'wishlist' ? 'Save products with the heart button and they will show up here.' : 'Try a different search, collection, country, or category.'}
                </p>
                {activeMarketplaceTab === 'wishlist' && (
                  <button type="button" onClick={goToHome} className="mt-4 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700">Browse products</button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
                {marketplaceProducts.map(product => {
                  const category = STORE_CATEGORIES.find(item => item.value === product.store?.category);
                  const isWishlisted = wishlistIds.has(product.id);
                  return (
                    <article key={product.id} onClick={() => void openProduct(product)}
                      className="group relative flex cursor-pointer items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm transition hover:-translate-y-0.5 hover:border-indigo-200 hover:shadow-md sm:block sm:overflow-hidden sm:p-0">
                      <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-slate-50 sm:h-auto sm:w-full sm:rounded-none sm:aspect-[1.25]">
                        <img src={dataUsagePreferences.loadImages ? (product.images?.[0] || '/placeholder.svg') : '/placeholder.svg'} alt={product.name}
                          loading="lazy" decoding="async"
                          className="h-full w-full object-contain p-2 transition-transform duration-300 group-hover:scale-105 sm:p-5" />
                        {product.tags?.includes('featured') && (
                          <span className="absolute left-2 top-2 hidden rounded-full bg-amber-100 px-2 py-1 text-[9px] font-bold uppercase tracking-wide text-amber-800 sm:inline-flex">Featured</span>
                        )}
                      </div>
                      <div className="min-w-0 flex-1 sm:p-3.5 sm:pt-3">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-slate-900 transition group-hover:text-indigo-700">{product.name}</p>
                            <p className="mt-0.5 truncate text-[11px] text-slate-500">{product.store?.name || product.product_type}</p>
                          </div>
                          <button type="button" onClick={event => { event.stopPropagation(); toggleWishlist(product.id); }}
                            aria-label={isWishlisted ? `Remove ${product.name} from wishlist` : `Add ${product.name} to wishlist`}
                            aria-pressed={isWishlisted}
                            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition sm:absolute sm:right-2.5 sm:top-2.5 ${
                              isWishlisted ? 'bg-rose-50 text-rose-600' : 'bg-slate-50 text-slate-400 hover:bg-rose-50 hover:text-rose-500 sm:bg-white/90'
                            }`}>
                            <Heart className={`h-4 w-4 ${isWishlisted ? 'fill-current' : ''}`} />
                          </button>
                        </div>
                        <div className="mt-2 flex items-center justify-between gap-2">
                          <span className="truncate text-sm font-bold text-slate-900">{formatMinorUnits(product.price, product.metadata?.currency || product.store?.currency)}</span>
                          {product.has_variants && <span className="hidden text-[10px] text-slate-500 sm:inline">Options available</span>}
                        </div>
                        <div className="mt-2 flex items-center justify-between gap-2">
                          {category ? (
                            <span className="truncate text-[10px] text-slate-500">{category.icon} {category.label}</span>
                          ) : (
                            <span className="truncate text-[10px] text-slate-500">{product.product_type}</span>
                          )}
                          <button type="button" onClick={event => handleQuickAdd(event, product)} aria-label={`Add ${product.name} to cart`}
                            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-700 transition hover:bg-indigo-600 hover:text-white">
                            <ShoppingCart className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>

      {showCart && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <button type="button" aria-label="Close cart" className="absolute inset-0 bg-slate-950/40" onClick={() => setShowCart(false)} />
          <aside className="relative flex w-full max-w-md flex-col border-l border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <h3 className="flex items-center gap-2 text-lg font-bold text-slate-900"><ShoppingCart className="h-5 w-5 text-indigo-600" /> Cart ({cartCount})</h3>
              <button type="button" aria-label="Close cart" onClick={() => setShowCart(false)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900"><X className="h-5 w-5" /></button>
            </div>
            <div className="flex-1 space-y-3 overflow-y-auto p-5">
              {cart.length === 0 ? (
                <div className="py-12 text-center">
                  <ShoppingBag className="mx-auto mb-3 h-12 w-12 text-slate-300" />
                  <p className="text-sm text-slate-500">Your cart is empty</p>
                </div>
              ) : cart.map((item, index) => (
                <div key={`${item.product_id}-${item.variant_id || index}`} className="flex gap-3 rounded-xl border border-slate-100 p-3">
                  {item.image && <img src={item.image} alt={item.name} className="h-16 w-16 rounded-lg bg-slate-50 object-contain p-1" />}
                  <div className="min-w-0 flex-1">
                    <h4 className="truncate text-sm font-semibold text-slate-900">{item.name}</h4>
                    {item.variant_title && <p className="text-xs text-slate-500">{item.variant_title}</p>}
                    <p className="mt-1 text-sm font-bold text-indigo-700">{formatMinorUnits(item.price, item.currency)}</p>
                    <div className="mt-2 flex items-center gap-2">
                      <button type="button" aria-label={`Decrease ${item.name} quantity`} onClick={() => updateQuantity(item.product_id, item.variant_id, item.quantity - 1)} className="flex h-6 w-6 items-center justify-center rounded bg-slate-100 text-slate-700 hover:bg-slate-200"><Minus className="h-3 w-3" /></button>
                      <span className="text-sm font-medium text-slate-800">{item.quantity}</span>
                      <button type="button" aria-label={`Increase ${item.name} quantity`} onClick={() => updateQuantity(item.product_id, item.variant_id, item.quantity + 1)} className="flex h-6 w-6 items-center justify-center rounded bg-slate-100 text-slate-700 hover:bg-slate-200"><Plus className="h-3 w-3" /></button>
                      <button type="button" aria-label={`Remove ${item.name} from cart`} onClick={() => removeFromCart(item.product_id, item.variant_id)} className="ml-auto p-1 text-rose-500 hover:text-rose-700"><Trash2 className="h-4 w-4" /></button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
            {cart.length > 0 && (
              <div className="space-y-3 border-t border-slate-100 px-5 py-4">
                <div className="flex justify-between text-sm"><span className="text-slate-500">Subtotal</span><span className="font-bold text-slate-900">{formatMinorUnits(cartTotal, cart[0]?.currency)}</span></div>
                <div className="flex justify-between text-sm"><span className="text-slate-500">Delivery</span><span className="font-medium text-emerald-700">Free</span></div>
                {isAuthenticated ? (
                  <button type="button" onClick={() => { setShowCart(false); setCurrentView('checkout' as any); }}
                    className="w-full rounded-xl bg-indigo-600 py-3 font-bold text-white transition hover:bg-indigo-700">
                    Checkout · {formatMinorUnits(cartTotal, cart[0]?.currency)}
                  </button>
                ) : (
                  <button type="button" onClick={() => { setShowCart(false); setShowAuthModal(true); toast({ title: 'Sign in required', description: 'Please sign in to proceed to checkout.' }); }}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 py-3 font-bold text-white transition hover:bg-indigo-700">
                    <LogIn className="h-4 w-4" /> Sign in to checkout
                  </button>
                )}
                <button type="button" onClick={clearCart} className="w-full py-2 text-sm text-slate-500 transition hover:text-rose-600">Clear cart</button>
              </div>
            )}
          </aside>
        </div>
      )}

      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 px-2 pb-[max(env(safe-area-inset-bottom),0.5rem)] pt-2 shadow-[0_-8px_24px_rgba(15,23,42,0.06)] backdrop-blur lg:hidden" aria-label="Marketplace mobile navigation">
        <div className="mx-auto grid max-w-lg grid-cols-5">
          {[
            { label: 'Home', icon: Home, action: goToHome, active: activeMarketplaceTab === 'home' },
            { label: 'Categories', icon: LayoutGrid, action: scrollToCategories, active: false },
            { label: 'Wishlist', icon: Heart, action: () => setActiveMarketplaceTab('wishlist'), active: activeMarketplaceTab === 'wishlist' },
            { label: 'Orders', icon: ClipboardList, action: () => setCurrentView('my-orders'), active: false },
            { label: 'Profile', icon: UserRound, action: () => isAuthenticated ? setCurrentView('account-settings') : setShowAuthModal(true), active: false },
          ].map(({ label, icon: Icon, action, active }) => (
            <button key={label} type="button" onClick={action} aria-current={active ? 'page' : undefined}
              className={`flex flex-col items-center gap-1 rounded-lg py-1.5 text-[10px] font-medium transition-colors ${
                active ? 'text-indigo-700' : 'text-slate-500 hover:text-indigo-700'
              }`}>
              <Icon className="h-[18px] w-[18px]" />
              <span>{label}</span>
            </button>
          ))}
        </div>
      </nav>
    </div>
  );
};

export default EStore;
