import React, { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/lib/supabase';
import { useCart } from '@/contexts/CartContext';
import { useAuth } from '@/contexts/AuthContext';
import { useAppContext } from '@/contexts/AppContext';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { useBrandingSettings } from '@/lib/branding';
import {
  ShoppingBag, Search, Filter, X, Plus, Minus, ShoppingCart,
  Star, ChevronLeft, ChevronRight, Loader2, Package, Tag,
  Truck, Shield, ArrowLeft, Check, Heart, Grid3X3, List, Trash2, LogIn,
  Share2, Copy, ExternalLink, Link2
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
const EStore: React.FC = () => {

  const { setCurrentView, setShowAuthModal } = useAppContext();
  const { isAuthenticated } = useAuth();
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
    const { data } = await supabase.from('ecom_collections').select('*').eq('is_visible', true);
    setCollections(data || []);
  }, []);

  const fetchProducts = useCallback(async (collectionHandle?: string) => {
    setLoading(true);
    try {
      let fetchedProducts: Product[] = [];
      if (collectionHandle && collectionHandle !== 'all-products') {
        const { data: col } = await supabase.from('ecom_collections').select('*').eq('handle', collectionHandle).single();
        if (!col) { setProducts([]); setLoading(false); return; }
        const { data: links } = await supabase.from('ecom_product_collections').select('product_id, position').eq('collection_id', col.id).order('position');
        if (!links || links.length === 0) { setProducts([]); setLoading(false); return; }
        const ids = links.map(l => l.product_id);
        const { data: prods } = await supabase.from('ecom_products').select('*').in('id', ids).eq('status', 'active');
        fetchedProducts = ids.map(id => prods?.find(p => p.id === id)).filter(Boolean) as Product[];
      } else {
        const { data } = await supabase.from('ecom_products').select('*').eq('status', 'active').order('created_at', { ascending: false });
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
    } catch (err) { console.error(err); }
    setLoading(false);
  }, []);

  useEffect(() => { fetchCollections(); }, [fetchCollections]);
  useEffect(() => { fetchProducts(selectedCollection); }, [selectedCollection, fetchProducts]);

  const filteredProducts = products.filter(p => {
    if (!searchQuery) return true;
    const q = searchQuery.toLowerCase();
    return p.name.toLowerCase().includes(q) || p.description?.toLowerCase().includes(q) || p.product_type?.toLowerCase().includes(q)
      || p.store?.name?.toLowerCase().includes(q) || p.store?.country?.toLowerCase().includes(q);
  });
  const visibleProducts = filteredProducts.filter(product =>
    (!selectedStoreCategory || product.store?.category === selectedStoreCategory)
    && (!selectedStoreCountry || product.store?.country === selectedStoreCountry));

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
          <button onClick={() => { setSelectedProduct(null); navigate('/'); }} className="flex items-center gap-2 text-sm text-gray-400 hover:text-white mb-6 transition-colors group">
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
                  <p className="mt-2 text-sm text-gray-400">
                    Sold by <span className="font-medium text-gray-200">{selectedProduct.store.name}</span>
                    {selectedProduct.store.category && ` · ${STORE_CATEGORIES.find(category => category.value === selectedProduct.store?.category)?.label || selectedProduct.store.category}`}
                    {selectedProduct.store.country && ` · ${selectedProduct.store.country}`}
                  </p>
                )}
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
  return (

    <div className="min-h-screen bg-gray-950 pt-16 pb-12">
      {/* Hero */}
      <div className="relative overflow-hidden">
        <div className="absolute inset-0">
          <div className="absolute top-0 left-1/4 w-[600px] h-[300px] bg-purple-500/8 rounded-full blur-[150px]" />
          <div className="absolute bottom-0 right-1/4 w-[500px] h-[250px] bg-indigo-500/8 rounded-full blur-[120px]" />
        </div>
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 pt-10 pb-6">
          <div className="flex items-center justify-between mb-6">
            <div>
              <div className="flex items-center gap-3 mb-3">
                <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-purple-500/15 border border-purple-500/30">
                  <ShoppingBag className="w-4 h-4 text-purple-400" />
                  <span className="text-sm font-bold text-purple-400 tracking-wide">GLOBAL MARKETPLACE</span>
                </div>
              </div>
              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold text-white mb-2">Market Products</h1>
              <p className="text-gray-400 max-w-2xl">Discover products from different sellers across multiple countries, including both digital and physical items for every type of customer.</p>
            </div>
            <button onClick={() => setShowCart(!showCart)} className="relative flex items-center gap-2 px-5 py-3 rounded-xl bg-purple-500/15 border border-purple-500/30 text-purple-400 font-semibold hover:bg-purple-500/25 transition-colors">
              <ShoppingCart className="w-5 h-5" />
              <span className="hidden sm:inline">Cart</span>
              {cartCount > 0 && (
                <span className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-purple-500 text-white text-xs font-bold flex items-center justify-center">{cartCount}</span>
              )}
            </button>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        {showCart && (
          <div className="fixed inset-0 z-50 flex justify-end">
            <div className="absolute inset-0 bg-black/60" onClick={() => setShowCart(false)} />
            <div className="relative w-full max-w-md bg-gray-900 border-l border-gray-800 shadow-2xl flex flex-col">
              <div className="flex items-center justify-between px-6 py-4 border-b border-gray-800">
                <h3 className="text-lg font-bold text-white flex items-center gap-2"><ShoppingCart className="w-5 h-5 text-purple-400" /> Cart ({cartCount})</h3>
                <button onClick={() => setShowCart(false)} className="p-2 text-gray-400 hover:text-white"><X className="w-5 h-5" /></button>
              </div>
              <div className="flex-1 overflow-y-auto p-6 space-y-4">
                {cart.length === 0 ? (
                  <div className="text-center py-12">
                    <ShoppingBag className="w-12 h-12 text-gray-600 mx-auto mb-3" />
                    <p className="text-gray-400">Your cart is empty</p>
                  </div>
                ) : cart.map((item, i) => (
                  <div key={i} className="flex gap-4 p-3 rounded-xl bg-gray-800/50 border border-gray-700/50">
                    {item.image && <img src={item.image} alt={item.name} className="w-16 h-16 rounded-lg object-cover bg-gray-800" />}
                    <div className="flex-1 min-w-0">
                      <h4 className="text-sm font-semibold text-white truncate">{item.name}</h4>
                      {item.variant_title && <p className="text-xs text-gray-500">{item.variant_title}</p>}
                      <p className="text-sm font-bold text-purple-400 mt-1">{formatMinorUnits(item.price, item.currency)}</p>
                      <div className="flex items-center gap-2 mt-2">
                        <button onClick={() => updateQuantity(item.product_id, item.variant_id, item.quantity - 1)} className="w-6 h-6 rounded bg-gray-700 flex items-center justify-center text-white hover:bg-gray-600"><Minus className="w-3 h-3" /></button>
                        <span className="text-sm text-white font-medium">{item.quantity}</span>
                        <button onClick={() => updateQuantity(item.product_id, item.variant_id, item.quantity + 1)} className="w-6 h-6 rounded bg-gray-700 flex items-center justify-center text-white hover:bg-gray-600"><Plus className="w-3 h-3" /></button>
                        <button onClick={() => removeFromCart(item.product_id, item.variant_id)} className="ml-auto p-1 text-red-400 hover:text-red-300"><Trash2 className="w-4 h-4" /></button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
              {cart.length > 0 && (
                <div className="px-6 py-4 border-t border-gray-800 space-y-3">
                  <div className="flex justify-between text-sm"><span className="text-gray-400">Subtotal</span><span className="text-white font-bold">{formatMinorUnits(cartTotal, cart[0]?.currency)}</span></div>
                  <div className="flex justify-between text-sm"><span className="text-gray-400">Delivery</span><span className="text-emerald-400 font-medium">Free</span></div>
                  {isAuthenticated ? (
                    <button onClick={() => { setShowCart(false); setCurrentView('checkout' as any); }}
                      className="w-full py-3 rounded-xl bg-gradient-to-r from-purple-500 to-indigo-600 text-white font-bold hover:shadow-lg hover:shadow-purple-500/25 transition-all">
                      Checkout - {formatMinorUnits(cartTotal, cart[0]?.currency)}
                    </button>
                  ) : (
                    <button onClick={() => { setShowCart(false); setShowAuthModal(true); toast({ title: 'Sign in required', description: 'Please sign in to proceed to checkout.' }); }}
                      className="w-full py-3 rounded-xl bg-gradient-to-r from-purple-500 to-indigo-600 text-white font-bold hover:shadow-lg hover:shadow-purple-500/25 transition-all flex items-center justify-center gap-2">
                      <LogIn className="w-4 h-4" /> Sign In to Checkout
                    </button>
                  )}
                  <button onClick={clearCart} className="w-full py-2 text-sm text-gray-400 hover:text-red-400 transition-colors">Clear Cart</button>
                </div>
              )}
            </div>
          </div>
        )}


        {/* Collections */}
        <div className="flex flex-wrap gap-2 mb-6">
          {collections.map(col => (
            <button key={col.id} onClick={() => setSelectedCollection(col.handle)}
              className={`px-4 py-2 rounded-xl text-sm font-medium transition-all ${
                selectedCollection === col.handle ? 'bg-purple-500/15 text-purple-400 border border-purple-500/30' : 'bg-gray-900/60 text-gray-400 border border-gray-800/50 hover:text-white hover:border-gray-700'
              }`}>{col.title}</button>
          ))}
        </div>

        {/* Search */}
        <div className="grid sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_200px_200px] gap-3 mb-6">
          <div className="relative">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
            <input type="text" value={searchQuery} onChange={e => setSearchQuery(e.target.value)}
              placeholder="Search products, stores, or countries..." className="w-full pl-11 pr-4 py-3 rounded-xl bg-gray-900/80 border border-gray-800/50 text-white text-sm placeholder-gray-500 focus:outline-none focus:border-purple-500/50" />
          </div>
          <select value={selectedStoreCategory} onChange={e => setSelectedStoreCategory(e.target.value)} aria-label="Filter by store category"
            className="px-3 py-3 rounded-xl bg-gray-900/80 border border-gray-800/50 text-white text-sm">
            <option value="">All store categories</option>
            {STORE_CATEGORIES.map(category => <option key={category.value} value={category.value}>{category.label}</option>)}
          </select>
          <select value={selectedStoreCountry} onChange={e => setSelectedStoreCountry(e.target.value)} aria-label="Filter by store country"
            className="px-3 py-3 rounded-xl bg-gray-900/80 border border-gray-800/50 text-white text-sm">
            <option value="">All countries</option>
            {STORE_COUNTRIES.map(country => <option key={country} value={country}>{country}</option>)}
          </select>
        </div>

        {/* Products Grid */}
        {loading ? (
          <div className="flex items-center justify-center py-24"><Loader2 className="w-10 h-10 text-purple-400 animate-spin" /></div>
        ) : visibleProducts.length === 0 ? (
          <div className="text-center py-20">
            <ShoppingBag className="w-16 h-16 text-gray-600 mx-auto mb-4" />
            <h3 className="text-xl font-bold text-white mb-2">No Products Found</h3>
            <p className="text-gray-400">Try a different search or category.</p>
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
            {visibleProducts.map(product => (
              <div key={product.id} onClick={() => openProduct(product)}
                className="group cursor-pointer rounded-2xl overflow-hidden bg-gray-900/80 border border-gray-800/50 hover:border-purple-500/30 transition-all duration-300 hover:-translate-y-1 hover:shadow-xl hover:shadow-purple-500/10">
                <div className="relative aspect-square bg-gray-800/50 overflow-hidden">
                  <img src={product.images?.[0] || '/placeholder.svg'} alt={product.name}
                    className="w-full h-full object-contain p-6 group-hover:scale-110 transition-transform duration-500" />
                  <div className="absolute top-3 left-3">
                    <span className="px-2.5 py-1 rounded-lg text-[10px] font-bold bg-purple-500/20 text-purple-400 border border-purple-500/30 backdrop-blur-sm">
                      {product.product_type}
                    </span>
                  </div>
                  {product.tags?.includes('featured') && (
                    <div className="absolute top-3 right-3">
                      <span className="px-2 py-1 rounded-lg text-[10px] font-bold bg-amber-500/20 text-amber-400 border border-amber-500/30 backdrop-blur-sm">FEATURED</span>
                    </div>
                  )}
                  <div className="absolute bottom-3 right-3">
                    <span className="px-2 py-1 rounded-lg text-xs font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 backdrop-blur-sm flex items-center gap-1">
                      <Truck className="w-3 h-3" /> Free Delivery
                    </span>
                  </div>
                </div>
                <div className="p-4">
                  <h3 className="text-sm font-bold text-white group-hover:text-purple-400 transition-colors truncate">{product.name}</h3>
                  {!product.has_variants && Number(product.inventory_qty) === 0 && (
                    <p className="mt-1 text-xs font-medium text-amber-300">Out of stock — available to order</p>
                  )}
                  <p className="text-xs text-gray-500 mt-1 line-clamp-2">{product.description}</p>
                  <div className="flex items-center justify-between mt-3">
                    <span className="text-lg font-bold text-purple-400">{formatMinorUnits(product.price, product.metadata?.currency || product.store?.currency)}</span>
                    {product.has_variants && <span className="text-[10px] text-gray-500 bg-gray-800 px-2 py-0.5 rounded">Multiple sizes</span>}
                  </div>
                  {product.store && (
                    <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-400">
                      <span className="font-medium text-gray-300">{product.store.name}</span>
                      {product.store.category && <span>{STORE_CATEGORIES.find(category => category.value === product.store?.category)?.label || product.store.category}</span>}
                      {product.store.country && <span>{product.store.country}</span>}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default EStore;
