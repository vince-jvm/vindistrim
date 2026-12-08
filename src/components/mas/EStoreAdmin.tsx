import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { supabase, invokeSupabaseFunction } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { useAppContext } from '@/contexts/AppContext';
import {
  Package, Search, Filter, X, Plus, Minus, Edit3, Trash2,
  ShoppingBag, Loader2, Check, ArrowLeft, Eye, Clock,
  DollarSign, Truck, RefreshCw, ChevronDown, Save, Image, Upload,
  Tag, BarChart3, Users, AlertCircle, CheckCircle, XCircle,
  RotateCcw, MapPin, Mail, Copy, Layers, Grid3X3, Sparkles
} from 'lucide-react';
import { toast } from '@/components/ui/use-toast';
import { buildMarketingPrompt, parseMarketingResponse } from '@/lib/marketingAssistant';
import { CURRENCIES, formatMinorUnits } from '@/lib/currency';
import { parsePriceToMinorUnits } from '@/lib/marketplace';
import { marketingSocial } from '@/services/marketingSocial';

type OrderStatus = 'all' | 'pending' | 'paid' | 'shipped' | 'delivered' | 'cancelled' | 'refunded';
type AdminTab = 'orders' | 'products' | 'add-product' | 'marketing';

interface Order {
  id: string;
  status: string;
  subtotal: number;
  tax: number;
  shipping: number;
  total: number;
  shipping_address: any;
  stripe_payment_intent_id: string;
  created_at: string;
  customer?: { id: string; name: string; email: string; phone: string };
  items?: any[];
}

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
  variants?: any[];
}

interface Variant {
  id?: string;
  product_id?: string;
  title: string;
  sku: string;
  price: number;
  inventory_qty: number;
  option1: string;
  option2: string;
  option3: string;
  position: number;
  isNew?: boolean;
}

const statusConfig: Record<string, { bg: string; text: string; border: string; icon: React.ReactNode }> = {
  pending: { bg: 'bg-amber-500/15', text: 'text-amber-400', border: 'border-amber-500/30', icon: <Clock className="w-3.5 h-3.5" /> },
  paid: { bg: 'bg-emerald-500/15', text: 'text-emerald-400', border: 'border-emerald-500/30', icon: <CheckCircle className="w-3.5 h-3.5" /> },
  shipped: { bg: 'bg-blue-500/15', text: 'text-blue-400', border: 'border-blue-500/30', icon: <Truck className="w-3.5 h-3.5" /> },
  delivered: { bg: 'bg-purple-500/15', text: 'text-purple-400', border: 'border-purple-500/30', icon: <Check className="w-3.5 h-3.5" /> },
  cancelled: { bg: 'bg-red-500/15', text: 'text-red-400', border: 'border-red-500/30', icon: <XCircle className="w-3.5 h-3.5" /> },
  refunded: { bg: 'bg-gray-500/15', text: 'text-gray-400', border: 'border-gray-500/30', icon: <RotateCcw className="w-3.5 h-3.5" /> },
};

const COMPANY_SHARE_RATE = 0.3;
const STORE_OWNER_SHARE_RATE = 0.7;

const EStoreAdmin: React.FC = () => {
  const { profile, user } = useAuth();
  const { setCurrentView } = useAppContext();
  const [tab, setTab] = useState<AdminTab>('orders');
  const [orders, setOrders] = useState<Order[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [orderFilter, setOrderFilter] = useState<OrderStatus>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [currency, setCurrency] = useState('ZMW');


  // Product form state
  const [pName, setPName] = useState('');
  const [pHandle, setPHandle] = useState('');
  const [pDesc, setPDesc] = useState('');
  const [pPrice, setPPrice] = useState('');
  const [pSku, setPSku] = useState('');
  const [pInventory, setPInventory] = useState('100');
  const [pImages, setPImages] = useState('');
  const [pImageFile, setPImageFile] = useState<File | null>(null);
  const pImageInputRef = useRef<HTMLInputElement>(null);
  const [pType, setPType] = useState('General Product');
  const [pTags, setPTags] = useState('');
  const [pStatus, setPStatus] = useState('active');
  const [pHasVariants, setPHasVariants] = useState(false);
  const [saving, setSaving] = useState(false);

  // Marketing assistant state
  const [marketingTargetProduct, setMarketingTargetProduct] = useState<Product | null>(null);
  const [marketingGoal, setMarketingGoal] = useState('Boost sales and product awareness');
  const [marketingTone, setMarketingTone] = useState('Friendly and persuasive');
  const [marketingAudience, setMarketingAudience] = useState('Existing customers and followers');
  const [marketingNotes, setMarketingNotes] = useState('Highlight value, urgency, and benefits.');
  const [marketingLoading, setMarketingLoading] = useState(false);
  const [marketingOutput, setMarketingOutput] = useState<any>(null);
  const [marketingPlatform, setMarketingPlatform] = useState<'facebook' | 'instagram' | 'tiktok' | 'whatsapp' | 'email'>('facebook');
  const [marketingAdType, setMarketingAdType] = useState<'paid_ad' | 'social_post' | 'email' | 'whatsapp' | 'video_script'>('paid_ad');
  const [marketingFormat, setMarketingFormat] = useState<'image' | 'video'>('image');
  const [marketingAssets, setMarketingAssets] = useState<{ image_url?: string | null; video_url?: string | null; visual_error?: string; video_error?: string } | null>(null);
  const [marketingPublishing, setMarketingPublishing] = useState<string | null>(null);

  // Variant management
  const [variants, setVariants] = useState<Variant[]>([]);
  const [showVariantForm, setShowVariantForm] = useState(false);
  const [variantTitle, setVariantTitle] = useState('');
  const [variantSku, setVariantSku] = useState('');
  const [variantPrice, setVariantPrice] = useState('');
  const [variantInventory, setVariantInventory] = useState('50');
  const [variantOption1, setVariantOption1] = useState('');
  const [variantOption2, setVariantOption2] = useState('');
  const [editingVariantIdx, setEditingVariantIdx] = useState<number | null>(null);

  const fetchOrders = useCallback(async () => {
    const { data, error } = await supabase
      .from('ecom_orders')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) throw error;

    if (data) {
      const customerIds = Array.from(new Set(data.map((order: any) => order.customer_id).filter(Boolean)));
      const customersById = new Map<string, any>();
      if (customerIds.length > 0) {
        const { data: customers, error: customersError } = await supabase
          .from('ecom_customers')
          .select('id, name, email, phone')
          .in('id', customerIds);
        if (customersError) throw customersError;
        (customers || []).forEach((customer: any) => customersById.set(customer.id, customer));
      }

      const ordersWithItems = await Promise.all(data.map(async (order: any) => {
        const { data: items, error: itemsError } = await supabase
          .from('ecom_order_items')
          .select('*')
          .eq('order_id', order.id);
        if (itemsError) throw itemsError;
        return { ...order, customer: customersById.get(order.customer_id), items: items || [] };
      }));

      const productIds = Array.from(new Set(
        ordersWithItems
          .flatMap((order: any) => order.items || [])
          .map((item: any) => item.product_id)
          .filter(Boolean),
      ));

      let productStoreMap = new Map<string, string>();
      if (productIds.length > 0) {
        const { data: productRows } = await supabase
          .from('ecom_products')
          .select('id, stores(name)')
          .in('id', productIds);

        productStoreMap = new Map(
          (productRows || []).map((row: any) => [
            row.id,
            row.stores?.name || 'Unknown Store',
          ]),
        );
      }

      const enrichedOrders = ordersWithItems.map((order: any) => ({
        ...order,
        items: (order.items || []).map((item: any) => ({
          ...item,
          store_name: productStoreMap.get(item.product_id) || 'Unknown Store',
        })),
      }));

      setOrders(enrichedOrders);
    }
  }, []);

  const fetchProducts = useCallback(async () => {
    const { data } = await supabase
      .from('ecom_products')
      .select('*, variants:ecom_product_variants(*)')
      .order('created_at', { ascending: false });
    setProducts(data || []);
  }, []);

  const uploadProductImage = async (file: File): Promise<string> => {
    const ext = file.name.split('.').pop() || 'jpg';
    const fileName = `products/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;

    try {
      const { error } = await supabase.storage.from('products').upload(fileName, file, { cacheControl: '3600', upsert: true });
      if (error) {
        if (error.message?.toLowerCase().includes('bucket')) {
          console.warn('Product bucket unavailable, attempting fallback upload to public bucket.', error);
          const fallbackBucket = 'assets';
          const fallbackResult = await supabase.storage.from(fallbackBucket).upload(fileName, file, { cacheControl: '3600', upsert: true });
          if (fallbackResult.error) throw fallbackResult.error;
          const fallbackUrl = supabase.storage.from(fallbackBucket).getPublicUrl(fileName);
          return fallbackUrl.data.publicUrl;
        }
        throw error;
      }

      const { data } = supabase.storage.from('products').getPublicUrl(fileName);
      return data.publicUrl;
    } catch (error: any) {
      console.error('Product image upload failed:', error);
      if (error?.message?.toLowerCase().includes('bucket')) {
        throw new Error('Product image storage bucket is not available. Please create the products bucket in Supabase Storage or contact support.');
      }
      throw error;
    }
  };

  const handleProductImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast({ title: 'Invalid file', description: 'Please select an image file.', variant: 'destructive' });
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      toast({ title: 'File too large', description: 'Image must be under 10MB.', variant: 'destructive' });
      return;
    }
    setPImageFile(file);
  };

  useEffect(() => {
    setLoading(true);
    Promise.all([fetchOrders(), fetchProducts()])
      .catch((error: any) => {
        console.error('Failed to load store admin data:', error);
        toast({ title: 'Unable to load orders', description: error?.message || 'Please try again.', variant: 'destructive' });
      })
      .finally(() => setLoading(false));
  }, [fetchOrders, fetchProducts]);

  const updateOrderStatus = async (orderId: string, newStatus: string) => {
    const updateData: { status: string; updated_at: string; payment_confirmed_at?: string; payment_confirmed_by?: string | null } = {
      status: newStatus,
      updated_at: new Date().toISOString(),
    };
    if (newStatus === 'paid' && selectedOrder?.status === 'pending') {
      updateData.payment_confirmed_at = new Date().toISOString();
      updateData.payment_confirmed_by = user?.id ?? null;
    }
    const { error } = await supabase
      .from('ecom_orders')
      .update(updateData)
      .eq('id', orderId);
    if (!error) {
      setOrders(prev => prev.map(o => o.id === orderId ? { ...o, status: newStatus } : o));
      if (selectedOrder?.id === orderId) setSelectedOrder(prev => prev ? { ...prev, status: newStatus } : null);
      toast({ title: 'Order Updated', description: `Order status changed to ${newStatus}.` });
    } else {
      toast({ title: 'Error', description: error.message || 'Failed to update order status.', variant: 'destructive' });
    }
  };

  const runMarketingAssistant = async () => {
    if (!marketingTargetProduct) {
      toast({ title: 'Select a product', description: 'Choose a product to generate marketing content for.', variant: 'destructive' });
      return;
    }

    setMarketingLoading(true);
    setMarketingOutput(null);

    try {
      const session = await supabase.auth.getSession();
      const token = session.data.session?.access_token;
      if (!token) throw new Error('Authentication required');

      const promptPayload = {
        productName: marketingTargetProduct.name,
        productDescription: marketingTargetProduct.description || '',
        price: formatPrice(marketingTargetProduct.price, marketingTargetProduct.metadata),
        goal: marketingGoal,
        tone: marketingTone,
        audience: marketingAudience,
        notes: marketingNotes,
      };

      // process.env is undefined in the browser build, which made this call hit the SPA and return HTML.
      const result = await invokeSupabaseFunction('ai-marketing-assistant', {
        ...promptPayload,
        productName: marketingTargetProduct.name,
        productDescription: marketingTargetProduct.description || '',
        platform: marketingPlatform,
        adType: marketingAdType,
        format: marketingFormat,
      }, token);
      const parsed = parseMarketingResponse(JSON.stringify(result));
      setMarketingOutput(parsed);
      setMarketingAssets({
        image_url: result?.image_url ?? null,
        video_url: result?.video_url ?? null,
        visual_error: result?.visual_error,
        video_error: result?.video_error,
      });
      toast({ title: 'Marketing content ready', description: `Campaign copy for ${marketingTargetProduct.name} is ready.` });
    } catch (error: any) {
      console.error('Marketing assistant error:', error);
      toast({ title: 'Marketing assistant failed', description: error.message || 'Please try again.', variant: 'destructive' });
    } finally {
      setMarketingLoading(false);
    }
  };

  const copyMarketingText = async (value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      toast({ title: `${label} copied`, description: 'Paste it into your channel.' });
    } catch {
      toast({ title: 'Copy failed', description: 'Select and copy the text manually.', variant: 'destructive' });
    }
  };

  const publishMarketingAsset = async (platform: 'facebook' | 'instagram' | 'tiktok') => {
    if (!marketingOutput) return;
    const hashtags = (marketingOutput.hashtags || []).map((tag: string) => (tag.startsWith('#') ? tag : `#${tag}`)).join(' ');
    const textByPlatform: Record<string, string> = {
      facebook: marketingOutput.socialPost,
      instagram: `${marketingOutput.instagramCaption}${hashtags ? `\n\n${hashtags}` : ''}`,
      tiktok: marketingOutput.adCopy,
    };
    setMarketingPublishing(platform);
    try {
      const session = await supabase.auth.getSession();
      const token = session.data.session?.access_token;
      if (!token) throw new Error('Authentication required');
      await invokeSupabaseFunction('ai-marketing-assistant', {
        action: 'publish', platform, text: textByPlatform[platform] || '',
        image_url: marketingAssets?.image_url || null,
        video_url: marketingAssets?.video_url || null,
      }, token);
      toast({ title: `Published to ${platform}`, description: platform === 'tiktok' ? 'TikTok is processing the video upload.' : 'The post is live on the connected account.' });
    } catch (error: any) {
      toast({ title: `Publish to ${platform} failed`, description: error?.message || 'Please try again.', variant: 'destructive' });
    } finally {
      setMarketingPublishing(null);
    }
  };

  const handleDeleteProduct = async (productId: string) => {
    if (!confirm('Are you sure you want to delete this product? This will also delete all variants.')) return;
    await supabase.from('ecom_product_variants').delete().eq('product_id', productId);
    await supabase.from('ecom_product_collections').delete().eq('product_id', productId);
    const { error } = await supabase.from('ecom_products').delete().eq('id', productId);
    if (!error) {
      setProducts(prev => prev.filter(p => p.id !== productId));
      toast({ title: 'Product Deleted', description: 'Product has been removed from the store.' });
    }
  };

  const startEditProduct = (product: Product) => {
    setEditingProduct(product);
    setPName(product.name);
    setPHandle(product.handle);
    setPDesc(product.description || '');
    setPPrice(((product.price || 0) / 100).toFixed(2));
    setPSku(product.sku || '');
    setPInventory(String(product.inventory_qty || 0));
    setPImages((product.images || []).join('\n'));
    setPImageFile(null);
    setPType(product.product_type || 'General Product');
    setPTags((product.tags || []).join(', '));
    setPStatus(product.status || 'active');
    setPHasVariants(product.has_variants || false);
    setCurrency(product.metadata?.currency || 'USD');

    // Load existing variants
    const existingVariants = (product.variants || []).map((v: any, i: number) => ({
      id: v.id,
      product_id: v.product_id,
      title: v.title || '',
      sku: v.sku || '',
      price: v.price || 0,
      inventory_qty: v.inventory_qty || 0,
      option1: v.option1 || '',
      option2: v.option2 || '',
      option3: v.option3 || '',
      position: v.position || i,
    }));
    setVariants(existingVariants);
    setTab('add-product');
  };

  const resetProductForm = () => {
    setEditingProduct(null);
    setPName(''); setPHandle(''); setPDesc(''); setPPrice(''); setPSku('');
    setPInventory('100'); setPImages(''); setPImageFile(null); setPType('General Product'); setPTags(''); setPStatus('active');
    setPHasVariants(false); setVariants([]); setShowVariantForm(false);
    setVariantTitle(''); setVariantSku(''); setVariantPrice(''); setVariantInventory('50');
    setVariantOption1(''); setVariantOption2(''); setEditingVariantIdx(null);
  };

  // Add or update variant in local state
  const handleAddVariant = () => {
    if (!variantOption1.trim()) {
      toast({ title: 'Missing size', description: 'Enter a size before adding this variant.' }); return;
    }
    const inventoryQty = Number(variantInventory);
    if (!variantInventory.trim() || !Number.isInteger(inventoryQty) || inventoryQty < 0) {
      toast({ title: 'Invalid inventory', description: 'Enter a stock quantity of zero or more.' }); return;
    }
    const price = parsePriceToMinorUnits(variantPrice || pPrice || '0');
    if (price === null) {
      toast({ title: 'Invalid price', description: 'Enter a valid, non-negative variant price.' }); return;
    }
    const option1 = variantOption1.trim();
    const option2 = variantOption2.trim();
    const title = [option1, option2].filter(Boolean).join(' / ');
    const skuBase = pSku || pName.slice(0, 3).toUpperCase();
    const newVariant: Variant = {
      title,
      sku: variantSku.trim() || [skuBase, option1, option2].filter(Boolean).join('-').replace(/\s+/g, '-').toUpperCase(),
      price,
      inventory_qty: inventoryQty,
      option1,
      option2,
      option3: '',
      position: editingVariantIdx !== null ? variants[editingVariantIdx].position : variants.length,
      isNew: true,
    };

    if (editingVariantIdx !== null) {
      // Keep existing ID if editing
      newVariant.id = variants[editingVariantIdx].id;
      newVariant.product_id = variants[editingVariantIdx].product_id;
      newVariant.isNew = !variants[editingVariantIdx].id;
      setVariants(prev => prev.map((v, i) => i === editingVariantIdx ? newVariant : v));
    } else {
      setVariants(prev => [...prev, newVariant]);
    }

    // Reset variant form
    setVariantTitle(''); setVariantSku(''); setVariantPrice(''); setVariantInventory('50');
    setVariantOption1(''); setVariantOption2(''); setEditingVariantIdx(null);
    setShowVariantForm(false);
    toast({ title: editingVariantIdx !== null ? 'Variant Updated' : 'Variant Added' });
  };

  const startEditVariant = (idx: number) => {
    const v = variants[idx];
    setVariantOption1(v.option1);
    setVariantOption2(v.option2);
    setVariantSku(v.sku);
    setVariantPrice((v.price / 100).toFixed(2));
    setVariantInventory(String(v.inventory_qty));
    setEditingVariantIdx(idx);
    setShowVariantForm(true);
  };

  const removeVariant = async (idx: number) => {
    const v = variants[idx];
    if (v.id) {
      await supabase.from('ecom_product_variants').delete().eq('id', v.id);
    }
    setVariants(prev => prev.filter((_, i) => i !== idx));
    toast({ title: 'Variant Removed' });
  };

  const handleSaveProduct = async () => {
    const priceInCents = parsePriceToMinorUnits(pPrice);
    const inventoryQty = Number(pInventory);
    if (!pName.trim() || priceInCents === null || !pInventory.trim() || !Number.isInteger(inventoryQty) || inventoryQty < 0) {
      toast({ title: 'Check product details', description: 'Enter a product name, a valid non-negative price, and a whole-number inventory quantity of zero or more.' }); return;
    }
    setSaving(true);
    const handle = pHandle.trim() || pName.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const images = pImages.split('\n').map(s => s.trim()).filter(Boolean);
    if (pImageFile) {
      try {
        const uploadedImageUrl = await uploadProductImage(pImageFile);
        images.push(uploadedImageUrl);
      } catch (err: any) {
        toast({ title: 'Image upload failed', description: err.message || 'Could not upload product image.' });
        setSaving(false);
        return;
      }
    }
    const tags = pTags.split(',').map(s => s.trim()).filter(Boolean);

    const { data: ownerStore } = profile?.id
      ? await supabase.from('stores').select('id').eq('user_id', profile.id).limit(1).maybeSingle()
      : { data: null };

    const productData = {
      name: pName.trim(),
      handle,
      description: pDesc.trim(),
      price: priceInCents,
      sku: pSku.trim() || handle.toUpperCase(),
      inventory_qty: inventoryQty,
      images,
      status: pStatus,
      has_variants: pHasVariants && variants.length > 0,
      product_type: pType.trim(),
      tags,
      metadata: { currency },
      owner_id: profile?.id || null,
      store_id: ownerStore?.id || null,
    };

    try {
      let productId = editingProduct?.id;

      if (editingProduct) {
        const { error } = await supabase
          .from('ecom_products')
          .update({ ...productData, updated_at: new Date().toISOString() })
          .eq('id', editingProduct.id);
        if (error) throw error;
      } else {
        const { data, error } = await supabase.from('ecom_products').insert(productData).select('id').single();
        if (error) throw error;
        productId = data.id;
      }

      // Save variants
      if (pHasVariants && productId) {
        for (const v of variants) {
          const variantData = {
            product_id: productId,
            title: v.title,
            sku: v.sku,
            price: v.price,
            inventory_qty: v.inventory_qty,
            option1: v.option1,
            option2: v.option2,
            option3: v.option3,
            position: v.position,
          };

          if (v.id && !v.isNew) {
            // Update existing variant
            await supabase.from('ecom_product_variants').update(variantData).eq('id', v.id);
          } else {
            // Insert new variant
            await supabase.from('ecom_product_variants').insert(variantData);
          }
        }
      }

      if (!editingProduct && productId) {
        try {
          const { data: usersToNotify } = await supabase.from('users').select('id').limit(50);
          if (usersToNotify && usersToNotify.length > 0) {
            const newProductNotifs = usersToNotify
              .filter(u => u.id !== profile?.id)
              .map(u => ({
                user_id: u.id,
                title: `🛍️ New Arrival: ${pName.trim()}`,
                body: `A new product has arrived in the store: ${pName.trim()} (${formatMinorUnits(priceInCents, currency)})! Check it out now.`,
                type: 'product_new_arrival',
                event_type: 'product_new_arrival',
                resource_type: 'product',
                resource_id: productId,
                action_url: `/?view=estore&product=${encodeURIComponent(handle)}`,
                is_read: false,
              }));
            if (newProductNotifs.length > 0) {
              await supabase.from('notifications').insert(newProductNotifs);
            }
          }

          const accountsRes = await marketingSocial.listAccounts();
          const facebookAccounts = (accountsRes.accounts || []).filter(acc => acc.platform === 'facebook' && acc.status === 'connected');
          if (facebookAccounts.length > 0) {
            const accountIds = facebookAccounts.map(acc => acc.id);
            const caption = `🛍️ New Arrival in our Store!\n\n${pName.trim()}\n${pDesc.trim() ? pDesc.trim() + '\n\n' : ''}Price: ${formatMinorUnits(priceInCents, currency)}\n\nShop now on VindiStream!`;
            await marketingSocial.createJobs({
              project_id: productId,
              account_ids: accountIds,
              captions: { facebook: caption, instagram: caption },
              scheduled_at: new Date().toISOString(),
              idempotency_key: `product-arrival-${productId}-${Date.now()}`,
            });
          }
        } catch (arrivalErr) {
          console.warn('Could not dispatch new product arrival notifications/social posts:', arrivalErr);
        }
      }

      toast({ title: editingProduct ? 'Product Updated' : 'Product Added', description: `${pName} has been saved.` });
      resetProductForm();
      await fetchProducts();
      setTab('products');
    } catch (err: any) {
      toast({ title: 'Error', description: err.message || 'Failed to save product.' });
    }
    setSaving(false);
  };

  const duplicateProduct = async (product: Product) => {
    const newHandle = `${product.handle}-copy-${Date.now().toString(36)}`;
    const { data, error } = await supabase.from('ecom_products').insert({
      name: `${product.name} (Copy)`,
      handle: newHandle,
      description: product.description,
      price: product.price,
      sku: `${product.sku}-COPY`,
      inventory_qty: product.inventory_qty,
      images: product.images,
      status: 'draft',
      has_variants: false,
      product_type: product.product_type,
      tags: product.tags,
      metadata: product.metadata,
      owner_id: profile?.id || null,
    }).select('id').single();
    if (!error) {
      await fetchProducts();
      toast({ title: 'Product Duplicated', description: `${product.name} has been duplicated as draft.` });
    }
  };

  const filteredOrders = orders.filter(o => {
    if (orderFilter !== 'all' && o.status !== orderFilter) return false;
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      return o.id.toLowerCase().includes(q) ||
        o.customer?.name?.toLowerCase().includes(q) ||
        o.customer?.email?.toLowerCase().includes(q) ||
        o.items?.some((i: any) => i.product_name?.toLowerCase().includes(q));
    }
    return true;
  });

  const orderStats = {
    total: orders.length,
    pending: orders.filter(o => o.status === 'pending').length,
    paid: orders.filter(o => o.status === 'paid').length,
    shipped: orders.filter(o => o.status === 'shipped').length,
    delivered: orders.filter(o => o.status === 'delivered').length,
    revenue: orders.filter(o => ['paid', 'shipped', 'delivered'].includes(o.status)).reduce((s, o) => s + (o.total || 0), 0),
  };

  const companyRevenue = useMemo(() => Math.round(orderStats.revenue * COMPANY_SHARE_RATE), [orderStats.revenue]);
  const ownersRevenue = useMemo(() => Math.round(orderStats.revenue * STORE_OWNER_SHARE_RATE), [orderStats.revenue]);

  const storeSummaries = useMemo(() => {
    const byStore = new Map<string, { storeName: string; grossCents: number; deliveredCents: number; itemCount: number }>();

    orders.forEach((order) => {
      (order.items || []).forEach((item: any) => {
        const storeName = item.store_name || 'Unknown Store';
        const existing = byStore.get(storeName) || { storeName, grossCents: 0, deliveredCents: 0, itemCount: 0 };
        const itemTotal = Number(item.total || 0);

        if (['paid', 'shipped', 'delivered'].includes(order.status)) {
          existing.grossCents += itemTotal;
        }
        if (order.status === 'delivered') {
          existing.deliveredCents += itemTotal;
        }

        existing.itemCount += Number(item.quantity || 1);
        byStore.set(storeName, existing);
      });
    });

    return Array.from(byStore.values())
      .map((entry) => ({
        ...entry,
        companyShareCents: Math.round(entry.deliveredCents * COMPANY_SHARE_RATE),
        ownerDueCents: Math.round(entry.deliveredCents * STORE_OWNER_SHARE_RATE),
      }))
      .sort((a, b) => b.grossCents - a.grossCents);
  }, [orders]);

  const getCurrencySymbol = (meta?: any) => {
    const c = meta?.currency || currency;
    return CURRENCIES.find(cur => cur.code === c)?.symbol || '$';
  };

  const formatPrice = (cents: number, meta?: any) => {
    const sym = getCurrencySymbol(meta);
    return `${sym}${(cents / 100).toFixed(2)}`;
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-950 pt-20 flex items-center justify-center">
        <Loader2 className="w-10 h-10 text-purple-400 animate-spin" />
      </div>
    );
  }

  // Order Detail View
  if (selectedOrder) {
    const sc = statusConfig[selectedOrder.status] || statusConfig.pending;
    return (
      <div className="min-h-screen bg-gray-950 pt-20 pb-12">
        <div className="max-w-5xl mx-auto px-4 sm:px-6">
          <button onClick={() => setSelectedOrder(null)} className="flex items-center gap-2 text-sm text-gray-400 hover:text-white mb-6 transition-colors group">
            <ArrowLeft className="w-4 h-4 group-hover:-translate-x-1 transition-transform" /> Back to Orders
          </button>

          <div className="flex items-center justify-between mb-6">
            <div>
              <h1 className="text-2xl font-bold text-white">Order #{selectedOrder.id.slice(0, 8).toUpperCase()}</h1>
              <p className="text-sm text-gray-500">{new Date(selectedOrder.created_at).toLocaleString()}</p>
            </div>
            <div className={`flex items-center gap-2 px-4 py-2 rounded-xl ${sc.bg} border ${sc.border}`}>
              {sc.icon}
              <span className={`text-sm font-bold capitalize ${sc.text}`}>{selectedOrder.status}</span>
            </div>
          </div>

          <div className="grid lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 space-y-4">
              <div className="p-5 rounded-2xl bg-gray-900/80 border border-gray-800/50">
                <h3 className="text-sm font-bold text-white mb-4">Order Items</h3>
                <div className="space-y-3">
                  {selectedOrder.items?.map((item: any, i: number) => (
                    <div key={i} className="flex items-center gap-4 p-3 rounded-xl bg-gray-800/30">
                      <div className="flex-1">
                        <p className="text-sm font-medium text-white">{item.product_name}</p>
                        <p className="text-xs text-cyan-300">Store: {item.store_name || 'Unknown Store'}</p>
                        {item.variant_title && <p className="text-xs text-gray-500">{item.variant_title}</p>}
                        {item.sku && <p className="text-xs text-gray-600">SKU: {item.sku}</p>}
                      </div>
                      <span className="text-xs text-gray-400">x{item.quantity}</span>
                      <span className="text-sm font-medium text-white">{formatPrice(item.total)}</span>
                    </div>
                  ))}
                </div>
                <div className="border-t border-gray-800 mt-4 pt-4 space-y-2">
                  <div className="flex justify-between text-sm"><span className="text-gray-400">Subtotal</span><span className="text-white">{formatPrice(selectedOrder.subtotal)}</span></div>
                  <div className="flex justify-between text-sm"><span className="text-gray-400">Shipping</span><span className="text-emerald-400">{selectedOrder.shipping === 0 ? 'Free' : formatPrice(selectedOrder.shipping)}</span></div>
                  <div className="flex justify-between text-sm"><span className="text-gray-400">Tax</span><span className="text-white">{formatPrice(selectedOrder.tax)}</span></div>
                  <div className="flex justify-between text-lg font-bold border-t border-gray-800 pt-3"><span className="text-white">Total</span><span className="text-purple-400">{formatPrice(selectedOrder.total)}</span></div>
                </div>
              </div>

              <div className="p-5 rounded-2xl bg-gray-900/80 border border-gray-800/50">
                <h3 className="text-sm font-bold text-white mb-4">Update Order Status</h3>
                <div className="flex flex-wrap gap-2">
                  {(['pending', 'paid', 'shipped', 'delivered', 'cancelled', 'refunded'] as string[]).map(s => {
                    const cfg = statusConfig[s];
                    const isActive = selectedOrder.status === s;
                    return (
                      <button key={s} onClick={() => updateOrderStatus(selectedOrder.id, s)}
                        className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium transition-all border ${
                          isActive ? `${cfg.bg} ${cfg.text} ${cfg.border} ring-2 ring-offset-2 ring-offset-gray-900 ring-purple-500/30` :
                          'bg-gray-800/50 text-gray-400 border-gray-700/50 hover:bg-gray-800'
                        }`}>
                        {cfg.icon}
                        <span className="capitalize">{s}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="space-y-4">
              <div className="p-5 rounded-2xl bg-gray-900/80 border border-gray-800/50">
                <h3 className="text-sm font-bold text-white mb-3">Customer</h3>
                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-sm"><Users className="w-4 h-4 text-gray-500" /><span className="text-white">{selectedOrder.customer?.name || 'N/A'}</span></div>
                  <div className="flex items-center gap-2 text-sm"><Mail className="w-4 h-4 text-gray-500" /><span className="text-gray-400">{selectedOrder.customer?.email || 'N/A'}</span></div>
                </div>
              </div>

              <div className="p-5 rounded-2xl bg-gray-900/80 border border-gray-800/50">
                <h3 className="text-sm font-bold text-white mb-3">Shipping Address</h3>
                {selectedOrder.shipping_address ? (
                  <div className="text-sm text-gray-400 space-y-1">
                    <p className="text-white font-medium">{selectedOrder.shipping_address.name}</p>
                    <p>{selectedOrder.shipping_address.line1 || selectedOrder.shipping_address.address}</p>
                    <p>{selectedOrder.shipping_address.city}, {selectedOrder.shipping_address.state} {selectedOrder.shipping_address.zip}</p>
                    <p>{selectedOrder.shipping_address.country}</p>
                  </div>
                ) : <p className="text-sm text-gray-500">No shipping address</p>}
              </div>

              {selectedOrder.stripe_payment_intent_id && (
                <div className="p-5 rounded-2xl bg-gray-900/80 border border-gray-800/50">
                  <h3 className="text-sm font-bold text-white mb-3">Payment Reference</h3>
                  <p className="text-xs text-gray-500 font-mono break-all">{selectedOrder.stripe_payment_intent_id}</p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-950 pt-16 pb-12">
      {/* Header */}
      <div className="relative overflow-hidden">
        <div className="absolute inset-0">
          <div className="absolute top-0 left-1/4 w-[600px] h-[300px] bg-purple-500/8 rounded-full blur-[150px]" />
        </div>
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 pt-10 pb-6">
          <div className="flex items-center justify-between mb-6">
            <div>
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-purple-500/15 border border-purple-500/30 mb-3 w-fit">
                <Package className="w-4 h-4 text-purple-400" />
                <span className="text-sm font-bold text-purple-400 tracking-wide">STORE ADMIN</span>
              </div>
              <h1 className="text-3xl font-bold text-white">Marketplace Management</h1>
              <p className="text-gray-400 mt-1">Manage orders, products, variants, and inventory</p>
            </div>
            <button onClick={() => setCurrentView('estore' as any)} className="flex items-center gap-2 px-4 py-2 rounded-xl bg-gray-800 text-gray-300 hover:text-white transition-colors">
              <Eye className="w-4 h-4" /> View Store
            </button>
          </div>

          {/* Stats */}
          <div className="grid grid-cols-2 sm:grid-cols-7 gap-3 mb-6">
            {[
              { label: 'Total Orders', value: orderStats.total, color: 'text-white' },
              { label: 'Revenue', value: formatPrice(orderStats.revenue), color: 'text-emerald-400' },
              { label: 'Company 30%', value: formatPrice(companyRevenue), color: 'text-rose-300' },
              { label: 'Store Owners 70%', value: formatPrice(ownersRevenue), color: 'text-cyan-300' },
              { label: 'Pending', value: orderStats.pending, color: 'text-amber-400' },
              { label: 'Shipped', value: orderStats.shipped, color: 'text-blue-400' },
              { label: 'Products', value: products.length, color: 'text-purple-400' },
            ].map((stat, i) => (
              <div key={i} className="p-4 rounded-xl bg-gray-900/80 border border-gray-800/50">
                <p className="text-xs text-gray-500 mb-1">{stat.label}</p>
                <p className={`text-2xl font-bold ${stat.color}`}>{stat.value}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        {/* Tabs */}
        <div className="flex items-center gap-1 p-1 rounded-xl bg-gray-900/80 border border-gray-800/50 mb-6 w-fit">
          {[
            { key: 'orders' as AdminTab, label: 'Orders', icon: <Package className="w-4 h-4" />, count: orders.length },
            { key: 'products' as AdminTab, label: 'Products', icon: <ShoppingBag className="w-4 h-4" />, count: products.length },
            { key: 'marketing' as AdminTab, label: 'AI Marketing', icon: <Mail className="w-4 h-4" /> },
            { key: 'add-product' as AdminTab, label: editingProduct ? 'Edit Product' : 'Add Product', icon: editingProduct ? <Edit3 className="w-4 h-4" /> : <Plus className="w-4 h-4" /> },
          ].map(t => (
            <button key={t.key} onClick={() => { if (t.key === 'add-product' && !editingProduct) resetProductForm(); setTab(t.key); }}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium transition-all ${
                tab === t.key ? 'bg-purple-500/15 text-purple-400' : 'text-gray-400 hover:text-white'
              }`}>
              {t.icon} {t.label}
              {t.count !== undefined && <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-gray-800 text-gray-500">{t.count}</span>}
            </button>
          ))}
        </div>

        {/* ORDERS TAB */}
        {tab === 'orders' && (
          <div>
            <div className="flex flex-wrap items-center gap-3 mb-6">
              <div className="flex flex-wrap gap-1">
                {(['all', 'pending', 'paid', 'shipped', 'delivered', 'cancelled', 'refunded'] as OrderStatus[]).map(s => (
                  <button key={s} onClick={() => setOrderFilter(s)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize transition-all ${
                      orderFilter === s ? 'bg-purple-500/15 text-purple-400 border border-purple-500/30' : 'bg-gray-800/50 text-gray-400 border border-gray-700/50 hover:text-white'
                    }`}>
                    {s} {s !== 'all' && <span className="ml-1 opacity-60">({orders.filter(o => o.status === s).length})</span>}
                  </button>
                ))}
              </div>
              <div className="relative flex-1 min-w-[200px]">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
                <input type="text" value={searchQuery} onChange={e => setSearchQuery(e.target.value)}
                  placeholder="Search orders..." className="w-full pl-10 pr-4 py-2 rounded-xl bg-gray-900/80 border border-gray-800/50 text-white text-sm placeholder-gray-500 focus:outline-none focus:border-purple-500/50" />
              </div>
            </div>

            <div className="mb-6 rounded-xl bg-gray-900/70 border border-gray-800/60 overflow-hidden">
              <div className="px-4 py-3 border-b border-gray-800/60 flex items-center justify-between">
                <h3 className="text-sm font-bold text-white">Store Sales Breakdown</h3>
                <p className="text-xs text-gray-500">Due is calculated from customer-confirmed delivery only</p>
              </div>
              {storeSummaries.length === 0 ? (
                <p className="px-4 py-6 text-sm text-gray-500">No store-linked items found yet.</p>
              ) : (
                <div className="divide-y divide-gray-800/60">
                  {storeSummaries.slice(0, 8).map((store) => (
                    <div key={store.storeName} className="px-4 py-3 grid grid-cols-2 lg:grid-cols-5 gap-3 text-sm">
                      <div>
                        <p className="text-xs text-gray-500">Store</p>
                        <p className="text-white font-medium truncate">{store.storeName}</p>
                      </div>
                      <div>
                        <p className="text-xs text-gray-500">Gross Sales</p>
                        <p className="text-emerald-300 font-semibold">{formatPrice(store.grossCents)}</p>
                      </div>
                      <div>
                        <p className="text-xs text-gray-500">Company (30%)</p>
                        <p className="text-rose-300 font-semibold">{formatPrice(store.companyShareCents)}</p>
                      </div>
                      <div>
                        <p className="text-xs text-gray-500">Due Owner (70%)</p>
                        <p className="text-cyan-300 font-semibold">{formatPrice(store.ownerDueCents)}</p>
                      </div>
                      <div>
                        <p className="text-xs text-gray-500">Items Ordered</p>
                        <p className="text-white font-semibold">{store.itemCount}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {filteredOrders.length === 0 ? (
              <div className="text-center py-16">
                <Package className="w-12 h-12 text-gray-600 mx-auto mb-3" />
                <p className="text-gray-400">No orders found</p>
              </div>
            ) : (
              <div className="space-y-3">
                {filteredOrders.map(order => {
                  const sc = statusConfig[order.status] || statusConfig.pending;
                  return (
                    <button key={order.id} onClick={() => setSelectedOrder(order)}
                      className="w-full text-left p-4 rounded-xl bg-gray-900/60 border border-gray-800/50 hover:border-purple-500/30 transition-all group">
                      <div className="flex items-center gap-4">
                        <div className={`w-10 h-10 rounded-xl ${sc.bg} border ${sc.border} flex items-center justify-center ${sc.text}`}>
                          {sc.icon}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 mb-0.5">
                            <span className="text-sm font-bold text-white group-hover:text-purple-400 transition-colors">#{order.id.slice(0, 8).toUpperCase()}</span>
                            <span className={`px-2 py-0.5 rounded text-[10px] font-bold capitalize ${sc.bg} ${sc.text} border ${sc.border}`}>{order.status}</span>
                          </div>
                          <div className="flex items-center gap-3 text-xs text-gray-500">
                            <span>{order.customer?.name || 'Guest'}</span>
                            <span>{order.customer?.email}</span>
                            <span>{new Date(order.created_at).toLocaleDateString()}</span>
                            <span>{order.items?.length || 0} item(s)</span>
                          </div>
                        </div>
                        <div className="text-right">
                          <p className="text-lg font-bold text-white">{formatPrice(order.total)}</p>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* PRODUCTS TAB */}
        {tab === 'products' && (
          <div>
            <div className="flex items-center justify-between mb-6">
              <div className="flex items-center gap-3">
                <span className="text-sm text-gray-400">{products.length} products</span>
                <select value={currency} onChange={e => setCurrency(e.target.value)}
                  className="px-3 py-1.5 rounded-lg bg-gray-800 border border-gray-700 text-white text-xs focus:outline-none focus:border-purple-500">
                  {CURRENCIES.map(c => <option key={c.code} value={c.code}>{c.code} ({c.symbol})</option>)}
                </select>
              </div>
              <button onClick={() => { resetProductForm(); setTab('add-product'); }}
                className="flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-purple-500 to-indigo-600 text-white text-sm font-semibold hover:shadow-lg hover:shadow-purple-500/25 transition-all">
                <Plus className="w-4 h-4" /> Add Product
              </button>
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {products.map(product => (
                <div key={product.id} className="p-4 rounded-xl bg-gray-900/60 border border-gray-800/50 hover:border-purple-500/30 transition-all">
                  <div className="flex gap-3 mb-3">
                    {product.images?.[0] ? (
                      <img src={product.images[0]} alt={product.name} className="w-16 h-16 rounded-lg object-cover bg-gray-800" />
                    ) : (
                      <div className="w-16 h-16 rounded-lg bg-gray-800 flex items-center justify-center"><Image className="w-6 h-6 text-gray-600" /></div>
                    )}
                    <div className="flex-1 min-w-0">
                      <h4 className="text-sm font-bold text-white truncate">{product.name}</h4>
                      <p className="text-xs text-gray-500">{product.product_type}</p>
                      <p className="text-lg font-bold text-purple-400 mt-0.5">{formatPrice(product.price, product.metadata)}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 mb-3 text-xs text-gray-500 flex-wrap">
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold capitalize ${product.status === 'active' ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30' : product.status === 'draft' ? 'bg-amber-500/15 text-amber-400 border border-amber-500/30' : 'bg-gray-700/50 text-gray-400 border border-gray-600/50'}`}>
                      {product.status}
                    </span>
                    <span>SKU: {product.sku || '—'}</span>
                    <span>Stock: {product.inventory_qty ?? '—'}</span>
                    {product.has_variants && (
                      <span className="flex items-center gap-1 px-2 py-0.5 rounded bg-cyan-500/15 text-cyan-400 border border-cyan-500/30 text-[10px] font-bold">
                        <Layers className="w-3 h-3" /> {product.variants?.length || 0} variants
                      </span>
                    )}
                  </div>
                  <div className="flex gap-2">
                    <button onClick={() => startEditProduct(product)}
                      className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-gray-800 text-gray-300 text-xs font-medium hover:bg-gray-700 transition-colors">
                      <Edit3 className="w-3.5 h-3.5" /> Edit
                    </button>
                    <button onClick={() => duplicateProduct(product)}
                      className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-gray-800 text-gray-300 text-xs font-medium hover:bg-gray-700 transition-colors"
                      title="Duplicate">
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <button onClick={() => handleDeleteProduct(product.id)}
                      className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-red-500/10 text-red-400 text-xs font-medium hover:bg-red-500/20 transition-colors border border-red-500/20">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* AI MARKETING TAB */}
        {tab === 'marketing' && (
          <div className="max-w-5xl space-y-6">
            <div className="rounded-2xl bg-gray-900/80 border border-gray-800/50 p-6">
              <div className="flex items-center gap-2 mb-3">
                <Mail className="w-5 h-5 text-purple-400" />
                <h2 className="text-xl font-bold text-white">AI Marketing Assistant</h2>
              </div>
              <p className="text-sm text-gray-400">Create email campaigns, social posts, WhatsApp messages, and paid ad copy — with branded images, video creatives, and one-click publishing for every product in your e-store.</p>
            </div>

            <div className="grid lg:grid-cols-[1.1fr_0.9fr] gap-6">
              <div className="rounded-2xl bg-gray-900/80 border border-gray-800/50 p-6 space-y-4">
                <div>
                  <label className="block text-sm text-gray-400 mb-1">Choose product</label>
                  <select
                    value={marketingTargetProduct?.id || ''}
                    onChange={(e) => {
                      const selected = products.find((p) => p.id === e.target.value) || null;
                      setMarketingTargetProduct(selected);
                    }}
                    className="w-full px-4 py-3 rounded-xl bg-gray-800 border border-gray-700 text-white focus:outline-none focus:border-purple-500"
                  >
                    <option value="">Select a product</option>
                    {products.map((product) => (
                      <option key={product.id} value={product.id}>{product.name}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-sm text-gray-400 mb-1">Campaign goal</label>
                  <input value={marketingGoal} onChange={(e) => setMarketingGoal(e.target.value)} className="w-full px-4 py-3 rounded-xl bg-gray-800 border border-gray-700 text-white focus:outline-none focus:border-purple-500" />
                </div>

                <div>
                  <label className="block text-sm text-gray-400 mb-1">Tone</label>
                  <input value={marketingTone} onChange={(e) => setMarketingTone(e.target.value)} className="w-full px-4 py-3 rounded-xl bg-gray-800 border border-gray-700 text-white focus:outline-none focus:border-purple-500" />
                </div>

                <div>
                  <label className="block text-sm text-gray-400 mb-1">Audience</label>
                  <input value={marketingAudience} onChange={(e) => setMarketingAudience(e.target.value)} className="w-full px-4 py-3 rounded-xl bg-gray-800 border border-gray-700 text-white focus:outline-none focus:border-purple-500" />
                </div>

                <div>
                  <label className="block text-sm text-gray-400 mb-1">Extra notes</label>
                  <textarea value={marketingNotes} onChange={(e) => setMarketingNotes(e.target.value)} rows={4} className="w-full px-4 py-3 rounded-xl bg-gray-800 border border-gray-700 text-white focus:outline-none focus:border-purple-500 resize-none" />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-sm text-gray-400 mb-1">Ad type</label>
                    <select value={marketingAdType} onChange={(e) => setMarketingAdType(e.target.value as any)} className="w-full px-3 py-3 rounded-xl bg-gray-800 border border-gray-700 text-white focus:outline-none focus:border-purple-500">
                      <option value="paid_ad">Paid ad</option>
                      <option value="social_post">Social post</option>
                      <option value="email">Email campaign</option>
                      <option value="whatsapp">WhatsApp broadcast</option>
                      <option value="video_script">Video script</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm text-gray-400 mb-1">Platform</label>
                    <select value={marketingPlatform} onChange={(e) => setMarketingPlatform(e.target.value as any)} className="w-full px-3 py-3 rounded-xl bg-gray-800 border border-gray-700 text-white focus:outline-none focus:border-purple-500">
                      <option value="facebook">Facebook</option>
                      <option value="instagram">Instagram</option>
                      <option value="tiktok">TikTok</option>
                      <option value="whatsapp">WhatsApp</option>
                      <option value="email">Email</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm text-gray-400 mb-1">Creative format</label>
                    <select value={marketingFormat} onChange={(e) => setMarketingFormat(e.target.value as any)} className="w-full px-3 py-3 rounded-xl bg-gray-800 border border-gray-700 text-white focus:outline-none focus:border-purple-500">
                      <option value="image">Branded image</option>
                      <option value="video">Image + video (slower)</option>
                    </select>
                  </div>
                </div>

                <button onClick={runMarketingAssistant} disabled={marketingLoading || !marketingTargetProduct} className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-gradient-to-r from-purple-500 to-indigo-600 text-white font-semibold hover:shadow-lg hover:shadow-purple-500/25 transition-all disabled:opacity-50">
                  {marketingLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                  {marketingLoading ? 'Generating campaign & creative…' : 'Generate marketing content'}
                </button>
              </div>

              <div className="rounded-2xl bg-gray-900/80 border border-gray-800/50 p-6 space-y-4">
                <h3 className="text-lg font-bold text-white">Ready-to-use campaigns</h3>
                {!marketingOutput ? (
                  <div className="rounded-xl border border-dashed border-gray-700 p-6 text-sm text-gray-500">
                    Select a product and generate a full campaign package for email, social, WhatsApp, and ads.
                  </div>
                ) : (
                  <div className="space-y-4 text-sm">
                    <div className="flex justify-end">
                      <button onClick={() => void copyMarketingText([`Email subject: ${marketingOutput.emailSubject}`, `Email body:\n${marketingOutput.emailBody}`, `Social post:\n${marketingOutput.socialPost}`, `Instagram caption:\n${marketingOutput.instagramCaption}`, `WhatsApp:\n${marketingOutput.whatsappMessage}`, `Hashtags: ${(marketingOutput.hashtags || []).join(' ')}`, `Ad copy:\n${marketingOutput.adCopy}`].join('\n\n'), 'Campaign package')} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gray-800 text-gray-300 text-xs font-medium hover:bg-gray-700 transition-colors">
                        <Copy className="w-3.5 h-3.5" /> Copy all
                      </button>
                    </div>
                    <div>
                      <p className="text-xs uppercase tracking-wide text-purple-400 mb-1">Email subject</p>
                      <p className="text-white">{marketingOutput.emailSubject}</p>
                    </div>
                    <div>
                      <p className="text-xs uppercase tracking-wide text-purple-400 mb-1">Email body</p>
                      <p className="text-gray-300 whitespace-pre-wrap">{marketingOutput.emailBody}</p>
                    </div>
                    <div>
                      <p className="text-xs uppercase tracking-wide text-purple-400 mb-1">Social post</p>
                      <p className="text-gray-300 whitespace-pre-wrap">{marketingOutput.socialPost}</p>
                    </div>
                    <div>
                      <p className="text-xs uppercase tracking-wide text-purple-400 mb-1">Instagram caption</p>
                      <p className="text-gray-300 whitespace-pre-wrap">{marketingOutput.instagramCaption}</p>
                    </div>
                    <div>
                      <p className="text-xs uppercase tracking-wide text-purple-400 mb-1">WhatsApp message</p>
                      <p className="text-gray-300 whitespace-pre-wrap">{marketingOutput.whatsappMessage}</p>
                    </div>
                    <div>
                      <p className="text-xs uppercase tracking-wide text-purple-400 mb-1">Hashtags</p>
                      <p className="text-gray-300">{marketingOutput.hashtags?.join(' ')}</p>
                    </div>
                    <div>
                      <p className="text-xs uppercase tracking-wide text-purple-400 mb-1">Ad copy</p>
                      <p className="text-gray-300 whitespace-pre-wrap">{marketingOutput.adCopy}</p>
                    </div>
                    {marketingAssets?.image_url && (
                      <div>
                        <p className="text-xs uppercase tracking-wide text-purple-400 mb-1">Generated ad image</p>
                        <img src={marketingAssets.image_url} alt="Generated branded ad" className="max-h-64 rounded-xl border border-gray-700 object-contain" />
                      </div>
                    )}
                    {marketingAssets?.video_url && (
                      <div>
                        <p className="text-xs uppercase tracking-wide text-purple-400 mb-1">Generated ad video</p>
                        <video src={marketingAssets.video_url} controls preload="metadata" className="max-h-72 w-full rounded-xl border border-gray-700" />
                      </div>
                    )}
                    {marketingAssets?.visual_error && <p className="text-xs text-amber-400">Image not created: {marketingAssets.visual_error}</p>}
                    {marketingAssets?.video_error && <p className="text-xs text-amber-400">Video not created: {marketingAssets.video_error}</p>}
                    <div>
                      <p className="text-xs uppercase tracking-wide text-purple-400 mb-2">Publish</p>
                      <div className="flex flex-wrap gap-2">
                        {(['facebook', 'instagram', 'tiktok'] as const).map((platform) => (
                          <button key={platform} onClick={() => void publishMarketingAsset(platform)} disabled={marketingPublishing !== null || (platform === 'instagram' && !marketingAssets?.image_url) || (platform === 'tiktok' && !marketingAssets?.video_url)} className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-gradient-to-r from-purple-500 to-indigo-600 text-white text-xs font-semibold hover:shadow-lg hover:shadow-purple-500/25 transition-all disabled:opacity-40 capitalize">
                            {marketingPublishing === platform ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                            Publish to {platform}
                          </button>
                        ))}
                      </div>
                      <p className="mt-2 text-xs text-gray-500">Facebook publishes the social post{marketingAssets?.image_url ? ' with the generated image' : ''}. Instagram needs the generated image. TikTok publishes the generated video. WhatsApp and email are copy-and-send channels; email campaigns can also be delivered from the AI Marketing Agent dashboard.</p>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ADD/EDIT PRODUCT TAB */}
        {tab === 'add-product' && (
          <div className="max-w-3xl">
            <h2 className="text-xl font-bold text-white mb-6">{editingProduct ? `Edit: ${editingProduct.name}` : 'Add New Product'}</h2>
            <div className="space-y-6">
              {/* Basic Info */}
              <div className="p-5 rounded-2xl bg-gray-900/80 border border-gray-800/50 space-y-4">
                <h3 className="text-sm font-bold text-white flex items-center gap-2"><Package className="w-4 h-4 text-purple-400" /> Basic Information</h3>
                <div className="grid grid-cols-2 gap-4">
                  <div className="col-span-2">
                    <label className="block text-sm text-gray-400 mb-1">Product Name *</label>
                    <input type="text" value={pName} onChange={e => setPName(e.target.value)}
                      placeholder="e.g. Anointing Water" className="w-full px-4 py-3 rounded-xl bg-gray-800 border border-gray-700 text-white focus:outline-none focus:border-purple-500" />
                  </div>
                  <div>
                    <label className="block text-sm text-gray-400 mb-1">Handle (URL slug)</label>
                    <input type="text" value={pHandle} onChange={e => setPHandle(e.target.value)}
                      placeholder="auto-generated" className="w-full px-4 py-3 rounded-xl bg-gray-800 border border-gray-700 text-white focus:outline-none focus:border-purple-500" />
                  </div>
                  <div>
                    <label className="block text-sm text-gray-400 mb-1">Product Type</label>
                    <input type="text" value={pType} onChange={e => setPType(e.target.value)}
                      placeholder="e.g. Physical, Digital, Service" className="w-full px-4 py-3 rounded-xl bg-gray-800 border border-gray-700 text-white focus:outline-none focus:border-purple-500" />
                  </div>
                  <div className="col-span-2">
                    <label className="block text-sm text-gray-400 mb-1">Description</label>
                    <textarea value={pDesc} onChange={e => setPDesc(e.target.value)} rows={3}
                      placeholder="Describe the product..." className="w-full px-4 py-3 rounded-xl bg-gray-800 border border-gray-700 text-white focus:outline-none focus:border-purple-500 resize-none" />
                  </div>
                </div>
              </div>

              {/* Pricing & Inventory */}
              <div className="p-5 rounded-2xl bg-gray-900/80 border border-gray-800/50 space-y-4">
                <h3 className="text-sm font-bold text-white flex items-center gap-2"><DollarSign className="w-4 h-4 text-emerald-400" /> Pricing & Inventory</h3>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm text-gray-400 mb-1">Price *</label>
                    <div className="flex gap-2">
                      <select value={currency} onChange={e => setCurrency(e.target.value)}
                        className="px-3 py-3 rounded-xl bg-gray-800 border border-gray-700 text-white text-sm focus:outline-none focus:border-purple-500">
                        {CURRENCIES.map(c => <option key={c.code} value={c.code}>{c.code}</option>)}
                      </select>
                      <input type="number" step="0.01" value={pPrice} onChange={e => setPPrice(e.target.value)}
                        placeholder="0.00" className="flex-1 px-4 py-3 rounded-xl bg-gray-800 border border-gray-700 text-white focus:outline-none focus:border-purple-500" />
                    </div>
                  </div>
                  <div>
                    <label className="block text-sm text-gray-400 mb-1">SKU</label>
                    <input type="text" value={pSku} onChange={e => setPSku(e.target.value)}
                      placeholder="Auto-generated" className="w-full px-4 py-3 rounded-xl bg-gray-800 border border-gray-700 text-white focus:outline-none focus:border-purple-500" />
                  </div>
                  <div>
                    <label className="block text-sm text-gray-400 mb-1">Inventory</label>
                    <input type="number" min="0" step="1" value={pInventory} onChange={e => setPInventory(e.target.value)}
                      className="w-full px-4 py-3 rounded-xl bg-gray-800 border border-gray-700 text-white focus:outline-none focus:border-purple-500" />
                  </div>
                  <div>
                    <label className="block text-sm text-gray-400 mb-1">Status</label>
                    <select value={pStatus} onChange={e => setPStatus(e.target.value)}
                      className="w-full px-4 py-3 rounded-xl bg-gray-800 border border-gray-700 text-white focus:outline-none focus:border-purple-500">
                      <option value="active">Active</option>
                      <option value="draft">Draft</option>
                      <option value="archived">Archived</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Images */}
              <div className="p-5 rounded-2xl bg-gray-900/80 border border-gray-800/50 space-y-4">
                <h3 className="text-sm font-bold text-white flex items-center gap-2"><Image className="w-4 h-4 text-cyan-400" /> Images</h3>
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center gap-3">
                    <input ref={pImageInputRef} type="file" accept="image/*" className="hidden" onChange={handleProductImageSelect} />
                    <button type="button" onClick={() => pImageInputRef.current?.click()} className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gray-800 border border-gray-700 text-gray-300 hover:text-white hover:border-purple-500/50 transition-colors text-sm font-medium">
                      <Upload className="w-4 h-4" />
                      {pImageFile ? pImageFile.name : 'Choose image from computer'}
                    </button>
                    {pImageFile && <span className="text-sm text-gray-400">{(pImageFile.size / 1024 / 1024).toFixed(1)} MB</span>}
                  </div>
                  {pImageFile && (
                    <div className="relative w-24 h-24 rounded-xl overflow-hidden bg-gray-800 border border-gray-700">
                      <img src={URL.createObjectURL(pImageFile)} alt="Selected product preview" className="w-full h-full object-cover" />
                    </div>
                  )}
                  <p className="text-xs text-gray-500">Pick an image from your computer or paste image URLs below. Uploaded images are saved to the products storage bucket.</p>
                </div>
                <div>
                  <label className="block text-sm text-gray-400 mb-1">Image URLs (one per line)</label>
                  <textarea value={pImages} onChange={e => setPImages(e.target.value)} rows={3}
                    placeholder="https://example.com/image1.jpg&#10;https://example.com/image2.jpg"
                    className="w-full px-4 py-3 rounded-xl bg-gray-800 border border-gray-700 text-white focus:outline-none focus:border-purple-500 resize-none font-mono text-xs" />
                </div>
                {/* Image preview */}
                {pImages.trim() && (
                  <div className="flex gap-3 flex-wrap">
                    {pImages.split('\n').filter(Boolean).map((url, i) => (
                      <div key={i} className="relative w-20 h-20 rounded-lg overflow-hidden bg-gray-800 border border-gray-700">
                        <img src={url.trim()} alt={`Preview ${i + 1}`} className="w-full h-full object-cover"
                          onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }} />
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Tags */}
              <div className="p-5 rounded-2xl bg-gray-900/80 border border-gray-800/50 space-y-4">
                <h3 className="text-sm font-bold text-white flex items-center gap-2"><Tag className="w-4 h-4 text-amber-400" /> Tags</h3>
                <input type="text" value={pTags} onChange={e => setPTags(e.target.value)}
                  placeholder="featured, sale, new-arrival" className="w-full px-4 py-3 rounded-xl bg-gray-800 border border-gray-700 text-white focus:outline-none focus:border-purple-500" />
                {pTags && (
                  <div className="flex flex-wrap gap-2">
                    {pTags.split(',').map(t => t.trim()).filter(Boolean).map((tag, i) => (
                      <span key={i} className="px-2.5 py-1 rounded-lg text-xs font-medium bg-amber-500/15 text-amber-400 border border-amber-500/30">{tag}</span>
                    ))}
                  </div>
                )}
              </div>

              {/* Variants Section */}
              <div className="p-5 rounded-2xl bg-gray-900/80 border border-gray-800/50 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-white flex items-center gap-2"><Layers className="w-4 h-4 text-cyan-400" /> Product Variants</h3>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <span className="text-xs text-gray-400">Has Variants</span>
                    <button onClick={() => setPHasVariants(!pHasVariants)}
                      className={`w-10 h-5 rounded-full transition-colors relative ${pHasVariants ? 'bg-purple-500' : 'bg-gray-700'}`}>
                      <span className={`absolute top-0.5 w-4 h-4 rounded-full bg-white transition-transform ${pHasVariants ? 'left-5' : 'left-0.5'}`} />
                    </button>
                  </label>
                </div>

                {pHasVariants && (
                  <>
                    <p className="text-xs text-gray-500">Add each size and color combination as a variant. Each combination can have its own price, SKU, and inventory.</p>

                    {/* Existing variants list */}
                    {variants.length > 0 && (
                      <div className="space-y-2">
                        {variants.map((v, i) => (
                          <div key={i} className="flex items-center gap-3 p-3 rounded-xl bg-gray-800/50 border border-gray-700/50">
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="text-sm font-medium text-white">{v.title || v.option1}</span>
                                <span className="text-xs text-gray-500">SKU: {v.sku}</span>
                              </div>
                              <div className="flex items-center gap-3 mt-1 text-xs text-gray-400">
                                <span>{formatPrice(v.price)}</span>
                                <span>Stock: {v.inventory_qty}</span>
                                {v.option1 && <span className="px-1.5 py-0.5 rounded bg-gray-700 text-gray-300">Size: {v.option1}</span>}
                                {v.option2 && <span className="px-1.5 py-0.5 rounded bg-gray-700 text-gray-300">Color: {v.option2}</span>}
                              </div>
                            </div>
                            <button onClick={() => startEditVariant(i)} className="p-1.5 rounded-lg bg-gray-700 text-gray-300 hover:bg-gray-600 transition-colors">
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button onClick={() => removeVariant(i)} className="p-1.5 rounded-lg bg-red-500/10 text-red-400 hover:bg-red-500/20 transition-colors">
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Add variant form */}
                    {showVariantForm ? (
                      <div className="p-4 rounded-xl bg-gray-800/30 border border-gray-700/50 space-y-3">
                        <h4 className="text-xs font-bold text-gray-300">{editingVariantIdx !== null ? 'Edit Variant' : 'Add Variant'}</h4>
                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <label className="block text-xs text-gray-500 mb-1">Size *</label>
                            <input type="text" value={variantOption1} onChange={e => setVariantOption1(e.target.value)}
                              placeholder="e.g. Large" className="w-full px-3 py-2 rounded-lg bg-gray-800 border border-gray-700 text-white text-sm focus:outline-none focus:border-purple-500" />
                          </div>
                          <div>
                            <label className="block text-xs text-gray-500 mb-1">Color (optional)</label>
                            <input type="text" value={variantOption2} onChange={e => setVariantOption2(e.target.value)}
                              placeholder="e.g. Black" className="w-full px-3 py-2 rounded-lg bg-gray-800 border border-gray-700 text-white text-sm focus:outline-none focus:border-purple-500" />
                          </div>
                          <div>
                            <label className="block text-xs text-gray-500 mb-1">SKU</label>
                            <input type="text" value={variantSku} onChange={e => setVariantSku(e.target.value)}
                              placeholder="Auto-generated" className="w-full px-3 py-2 rounded-lg bg-gray-800 border border-gray-700 text-white text-sm focus:outline-none focus:border-purple-500" />
                          </div>
                          <div>
                            <label className="block text-xs text-gray-500 mb-1">Price ({getCurrencySymbol()})</label>
                            <input type="number" step="0.01" value={variantPrice} onChange={e => setVariantPrice(e.target.value)}
                              placeholder={pPrice || '0.00'} className="w-full px-3 py-2 rounded-lg bg-gray-800 border border-gray-700 text-white text-sm focus:outline-none focus:border-purple-500" />
                          </div>
                          <div>
                            <label className="block text-xs text-gray-500 mb-1">Inventory</label>
                            <input type="number" min="0" step="1" value={variantInventory} onChange={e => setVariantInventory(e.target.value)}
                              className="w-full px-3 py-2 rounded-lg bg-gray-800 border border-gray-700 text-white text-sm focus:outline-none focus:border-purple-500" />
                          </div>
                        </div>
                        <div className="flex gap-2">
                          <button onClick={() => { setShowVariantForm(false); setEditingVariantIdx(null); }}
                            className="px-4 py-2 rounded-lg bg-gray-700 text-gray-300 text-xs font-medium hover:bg-gray-600 transition-colors">Cancel</button>
                          <button onClick={handleAddVariant}
                            className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-purple-500/15 text-purple-400 text-xs font-semibold border border-purple-500/30 hover:bg-purple-500/25 transition-colors">
                            <Check className="w-3.5 h-3.5" /> {editingVariantIdx !== null ? 'Update' : 'Add'} Variant
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button onClick={() => { setShowVariantForm(true); setEditingVariantIdx(null); setVariantOption1(''); setVariantOption2(''); setVariantSku(''); setVariantPrice(''); setVariantInventory('50'); }}
                        className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gray-800 text-gray-300 text-sm font-medium border border-dashed border-gray-700 hover:border-purple-500/50 hover:text-purple-400 transition-all w-full justify-center">
                        <Plus className="w-4 h-4" /> Add Variant
                      </button>
                    )}

                    {/* Quick add common sizes */}
                    {variants.length === 0 && !showVariantForm && (
                      <div>
                        <p className="text-xs text-gray-500 mb-2">Quick add common sizes:</p>
                        <div className="flex flex-wrap gap-2">
                          {['S', 'M', 'L', 'XL', '2XL', '3XL'].map(size => (
                            <button key={size} onClick={() => {
                              const priceVal = Math.round(parseFloat(pPrice || '0') * 100);
                              setVariants(prev => [...prev, {
                                title: size,
                                sku: `${(pSku || pName.slice(0, 3)).toUpperCase()}-${size}`,
                                price: priceVal,
                                inventory_qty: 50,
                                option1: size,
                                option2: '',
                                option3: '',
                                position: prev.length,
                                isNew: true,
                              }]);
                            }}
                              className="px-3 py-1.5 rounded-lg bg-gray-800 text-gray-300 text-xs font-medium border border-gray-700 hover:border-purple-500/50 hover:text-purple-400 transition-all">
                              {size}
                            </button>
                          ))}
                          <button onClick={() => {
                            const priceVal = Math.round(parseFloat(pPrice || '0') * 100);
                            const allSizes = ['S', 'M', 'L', 'XL', '2XL', '3XL'];
                            setVariants(allSizes.map((size, i) => ({
                              title: size,
                              sku: `${(pSku || pName.slice(0, 3)).toUpperCase()}-${size}`,
                              price: priceVal,
                              inventory_qty: 50,
                              option1: size,
                              option2: '',
                              option3: '',
                              position: i,
                              isNew: true,
                            })));
                          }}
                            className="px-3 py-1.5 rounded-lg bg-purple-500/15 text-purple-400 text-xs font-semibold border border-purple-500/30 hover:bg-purple-500/25 transition-all">
                            Add All Sizes
                          </button>
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>

              {/* Save buttons */}
              <div className="flex gap-3 pt-2">
                <button onClick={() => { resetProductForm(); setTab('products'); }}
                  className="flex-1 px-4 py-3 rounded-xl bg-gray-800 text-gray-300 font-medium hover:bg-gray-700 transition-colors">
                  Cancel
                </button>
                <button onClick={handleSaveProduct} disabled={saving}
                  className="flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-gradient-to-r from-purple-500 to-indigo-600 text-white font-bold hover:shadow-lg hover:shadow-purple-500/25 transition-all disabled:opacity-50">
                  {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                  {editingProduct ? 'Update Product' : 'Add Product'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default EStoreAdmin;
