import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useAppContext } from '@/contexts/AppContext';
import { supabase } from '@/lib/supabase';
import { toast } from '@/components/ui/use-toast';
import { ArrowLeft, Building2, DollarSign, Loader2, Plus, Save, Store, Trash2, Wallet, Package, CheckCircle, Truck, XCircle, Clock, ChevronRight, Upload, Image } from 'lucide-react';
import { CURRENCIES, convertMinorUnits, formatMinorUnits, normalizeCurrencyCode } from '@/lib/currency';
import { parsePriceToMinorUnits, STORE_CATEGORIES, STORE_COUNTRIES } from '@/lib/marketplace';

type StoreRow = {
  id: string;
  user_id: string;
  name: string;
  description: string | null;
  logo_url: string | null;
  email: string | null;
  phone: string | null;
  currency?: string | null;
  category: string | null;
  country: string | null;
  is_active: boolean;
  banking_details?: Record<string, any> | null;
};

type ProductRow = {
  id: string;
  owner_id: string | null;
  store_id: string | null;
  name: string;
  handle: string;
  description: string | null;
  price: number;
  inventory_qty: number;
  status: string;
  images: string[] | null;
  metadata?: Record<string, any> | null;
  created_at: string;
};

type WithdrawalRow = {
  id: string;
  amount_usd: number;
  status: 'pending' | 'approved' | 'rejected' | 'paid';
  created_at: string;
};

type StoreCampaign = {
  id: string;
  campaign_name: string;
  campaign_type: string;
  title: string;
  message: string;
  selected_channels: string[];
  scheduled_at: string | null;
  status: string;
  created_at: string;
};

type StoreCampaignAnalytics = {
  campaign_id: string;
  channel: string;
  attempted: number;
  delivered: number;
  failed: number;
  clicks: number;
};

const campaignChannelOptions = [
  { value: 'in_app', label: 'In-app' },
  { value: 'android_push', label: 'Mobile push' },
  { value: 'web_push', label: 'Browser push' },
  { value: 'whatsapp', label: 'WhatsApp (verified opt-in only)' },
];

const campaignTypeOptions = [
  { value: 'new_product', label: 'New product' },
  { value: 'special_offer', label: 'Special offer' },
  { value: 'flash_sale', label: 'Flash sale' },
  { value: 'combo', label: 'Product combo' },
  { value: 'back_in_stock', label: 'Back in stock' },
  { value: 'price_drop', label: 'Price drop' },
  { value: 'announcement', label: 'Store announcement' },
];

const COMPANY_SHARE_RATE = 0.3;
const STORE_OWNER_SHARE_RATE = 0.7;

const fromCents = (value: number) => (value / 100).toFixed(2);

const StoreOffice: React.FC = () => {
  const { user } = useAuth();
  const { setCurrentView } = useAppContext();

  const [loading, setLoading] = useState(true);
  const [store, setStore] = useState<StoreRow | null>(null);
  const [products, setProducts] = useState<ProductRow[]>([]);
  const [withdrawals, setWithdrawals] = useState<WithdrawalRow[]>([]);
  const [orderItemsTotalCents, setOrderItemsTotalCents] = useState(0);
  const [storeOrders, setStoreOrders] = useState<any[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [selectedStoreOrder, setSelectedStoreOrder] = useState<any | null>(null);
  const [orderFilter, setOrderFilter] = useState<'all' | 'pending' | 'paid' | 'shipped' | 'delivered' | 'cancelled' | 'refunded'>('all');
  const [marketingEnabled, setMarketingEnabled] = useState(false);
  const [defaultMarketingChannels, setDefaultMarketingChannels] = useState<string[]>(['in_app']);
  const [savingMarketingSettings, setSavingMarketingSettings] = useState(false);
  const [storeCampaigns, setStoreCampaigns] = useState<StoreCampaign[]>([]);
  const [campaignAnalytics, setCampaignAnalytics] = useState<StoreCampaignAnalytics[]>([]);
  const [creatingCampaign, setCreatingCampaign] = useState(false);
  const [campaignForm, setCampaignForm] = useState({
    campaign_name: '',
    campaign_type: 'new_product',
    title: '',
    message: '',
    scheduled_at: '',
    selected_channels: ['in_app'],
  });

  const [savingStore, setSavingStore] = useState(false);
  const [savingProduct, setSavingProduct] = useState(false);
  const [requestingWithdrawal, setRequestingWithdrawal] = useState(false);
  const [storeLogoFile, setStoreLogoFile] = useState<File | null>(null);
  const [storeLogoPreview, setStoreLogoPreview] = useState('');
  const storeLogoInputRef = useRef<HTMLInputElement>(null);
  const uploadedStoreLogoPathRef = useRef<string | null>(null);

  const [storeForm, setStoreForm] = useState({
    name: '',
    description: '',
    logo_url: '',
    currency: 'USD',
    category: '',
    country: '',
  });

  const [bankingForm, setBankingForm] = useState({
    bank_name: '',
    account_holder_name: '',
    account_number: '',
    branch_name: '',
    swift_code: '',
    iban: '',
    payment_instruction: '',
  });

  const [productForm, setProductForm] = useState({
    id: '',
    name: '',
    description: '',
    price: '',
    inventory_qty: '50',
    image_url: '',
    image_file: null as File | null,
    status: 'active',
  });

  const [withdrawForm, setWithdrawForm] = useState({
    amountUsd: '',
    method: 'mobile_money',
  });

  const currencies = CURRENCIES;

  const loadAll = useCallback(async () => {
    if (!user?.id) return;
    setLoading(true);

    try {
      const { data: storeData } = await supabase
        .from('stores')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      setStore(storeData || null);
      if (storeData) {
        setStoreForm({
          name: storeData.name || '',
          description: storeData.description || '',
          logo_url: storeData.logo_url || '',
          currency: storeData.currency || 'USD',
          category: storeData.category || '',
          country: storeData.country || '',
        });
        setBankingForm({
          bank_name: storeData.banking_details?.bank_name || '',
          account_holder_name: storeData.banking_details?.account_holder_name || '',
          account_number: storeData.banking_details?.account_number || '',
          branch_name: storeData.banking_details?.branch_name || '',
          swift_code: storeData.banking_details?.swift_code || '',
          iban: storeData.banking_details?.iban || '',
          payment_instruction: storeData.banking_details?.payment_instruction || '',
        });

        const [settingsResponse, campaignsResponse] = await Promise.all([
          supabase.from('store_marketing_settings')
            .select('marketing_enabled,default_channels')
            .eq('store_id', storeData.id)
            .maybeSingle(),
          supabase.from('store_campaigns')
            .select('id,campaign_name,campaign_type,title,message,selected_channels,scheduled_at,status,created_at')
            .eq('store_id', storeData.id)
            .order('created_at', { ascending: false })
            .limit(20),
        ]);
        if (settingsResponse.error) throw settingsResponse.error;
        if (campaignsResponse.error) throw campaignsResponse.error;
        setMarketingEnabled(Boolean(settingsResponse.data?.marketing_enabled));
        setDefaultMarketingChannels(settingsResponse.data?.default_channels || ['in_app']);
        const loadedCampaigns = (campaignsResponse.data || []) as StoreCampaign[];
        setStoreCampaigns(loadedCampaigns);
        const campaignIds = loadedCampaigns.map((campaign) => campaign.id);
        if (campaignIds.length > 0) {
          const { data: analytics, error: analyticsError } = await supabase
            .from('store_campaign_analytics')
            .select('campaign_id,channel,attempted,delivered,failed,clicks')
            .in('campaign_id', campaignIds);
          if (analyticsError) throw analyticsError;
          setCampaignAnalytics((analytics || []) as StoreCampaignAnalytics[]);
        } else {
          setCampaignAnalytics([]);
        }
      } else {
        setMarketingEnabled(false);
        setDefaultMarketingChannels(['in_app']);
        setStoreCampaigns([]);
        setCampaignAnalytics([]);
        setBankingForm({
          bank_name: '',
          account_holder_name: '',
          account_number: '',
          branch_name: '',
          swift_code: '',
          iban: '',
          payment_instruction: '',
        });
      }

      setOrdersLoading(true);
      const { data: productData } = await supabase
        .from('ecom_products')
        .select('id, owner_id, store_id, name, handle, description, price, inventory_qty, status, images, metadata, created_at')
        .eq('owner_id', user.id)
        .order('created_at', { ascending: false });

      const ownProducts = (productData || []) as ProductRow[];
      setProducts(ownProducts);

      if (!storeData?.id) {
        setOrderItemsTotalCents(0);
        setStoreOrders([]);
      } else {
        const { data: directOrders, error: directOrdersError } = await supabase
          .from('ecom_orders')
          .select('*')
          .eq('store_id', storeData.id)
          .order('created_at', { ascending: false });
        if (directOrdersError) throw directOrdersError;

        const productIds = ownProducts.map((p) => p.id);
        const { data: orderItems, error: orderItemsError } = productIds.length > 0
          ? await supabase
            .from('ecom_order_items')
            .select('order_id, total, product_id, quantity, product_name, variant_title, sku')
            .in('product_id', productIds)
          : { data: [], error: null };
        if (orderItemsError) throw orderItemsError;

        const legacyOrderIds = Array.from(new Set((orderItems || []).map((item: any) => item.order_id).filter(Boolean)));
        const directOrderIds = new Set((directOrders || []).map((order: any) => order.id));
        const missingLegacyOrderIds = legacyOrderIds.filter((id) => !directOrderIds.has(id));
        let legacyOrders: any[] = [];
        if (missingLegacyOrderIds.length > 0) {
          const { data, error } = await supabase
            .from('ecom_orders')
            .select('*')
            .in('id', missingLegacyOrderIds)
            .order('created_at', { ascending: false });
          if (error) throw error;
          legacyOrders = data || [];
        }

        const ordersData = [...(directOrders || []), ...legacyOrders]
          .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
        const customerIds = Array.from(new Set(ordersData.map((order: any) => order.customer_id).filter(Boolean)));
        const customersById = new Map<string, any>();
        if (customerIds.length > 0) {
          const { data: customers, error } = await supabase
            .from('ecom_customers')
            .select('id, name, email, phone')
            .in('id', customerIds);
          if (error) throw error;
          (customers || []).forEach((customer: any) => customersById.set(customer.id, customer));
        }

        const allowedOrderIds = new Set(ordersData
          .filter((order: any) => order.status === 'delivered')
          .map((order: any) => order.id));
        const grossCents = (orderItems || []).reduce((sum: number, item: any) => (
          allowedOrderIds.has(item.order_id) ? sum + Number(item.total || 0) : sum
        ), 0);
        setOrderItemsTotalCents(grossCents);

        const itemsByOrder = (orderItems || []).reduce((acc: Record<string, any[]>, item: any) => {
          if (!item.order_id) return acc;
          acc[item.order_id] = acc[item.order_id] || [];
          acc[item.order_id].push(item);
          return acc;
        }, {} as Record<string, any[]>);

        setStoreOrders(ordersData.map((order: any) => ({
          ...order,
          customer: customersById.get(order.customer_id),
          items: itemsByOrder[order.id] || [],
        })));
      }

      const { data: withdrawalData } = await supabase
        .from('marketplace_withdrawals')
        .select('id, amount_usd, status, created_at')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false });
      setWithdrawals((withdrawalData || []) as WithdrawalRow[]);
    } catch (err: any) {
      toast({ title: 'Error', description: err.message || 'Failed to load store office data.', variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  const productImageInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!storeLogoFile) {
      setStoreLogoPreview('');
      return;
    }

    const previewUrl = URL.createObjectURL(storeLogoFile);
    setStoreLogoPreview(previewUrl);
    return () => URL.revokeObjectURL(previewUrl);
  }, [storeLogoFile]);

  const uploadProductImage = async (file: File): Promise<string> => {
    const ext = file.name.split('.').pop() || 'jpg';
    const fileName = `products/${user?.id || 'anonymous'}/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;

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

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const reservedUsd = useMemo(
    () => withdrawals
      .filter((w) => ['pending', 'approved', 'paid'].includes(w.status))
      .reduce((sum, w) => sum + Number(w.amount_usd || 0), 0),
    [withdrawals],
  );

  const grossUsdEstimate = useMemo(() => Number((orderItemsTotalCents / 100).toFixed(2)), [orderItemsTotalCents]);
  const companyShareUsd = useMemo(() => Number((grossUsdEstimate * COMPANY_SHARE_RATE).toFixed(2)), [grossUsdEstimate]);
  const ownerDueUsd = useMemo(() => Number((grossUsdEstimate * STORE_OWNER_SHARE_RATE).toFixed(2)), [grossUsdEstimate]);
  const availableUsd = useMemo(() => Math.max(0, Number((ownerDueUsd - reservedUsd).toFixed(2))), [ownerDueUsd, reservedUsd]);

  const saveStore = async () => {
    if (!user?.id) return;
    if (!storeForm.name.trim()) {
      toast({ title: 'Store name required', description: 'Enter your store name first.' });
      return;
    }
    if (!storeForm.category || !storeForm.country) {
      toast({ title: 'Store details required', description: 'Choose a store category and country so customers can find your store.' });
      return;
    }

    setSavingStore(true);
    uploadedStoreLogoPathRef.current = null;
    try {
      let logoUrl = storeForm.logo_url.trim() || null;
      if (storeLogoFile) {
        const extension = storeLogoFile.type === 'image/jpeg' ? 'jpg' : storeLogoFile.type.split('/')[1];
        const path = `stores/${user.id}/${Date.now()}-${crypto.randomUUID()}.${extension}`;
        const { data, error: uploadError } = await supabase.storage
          .from('store-logo')
          .upload(path, storeLogoFile, {
            cacheControl: '3600',
            contentType: storeLogoFile.type,
            upsert: false,
          });
        if (uploadError) throw uploadError;

        uploadedStoreLogoPathRef.current = data.path;
        logoUrl = supabase.storage.from('store-logo').getPublicUrl(data.path).data.publicUrl;
      }

      if (store?.id) {
        const { error } = await supabase
          .from('stores')
          .update({
            name: storeForm.name.trim(),
            description: storeForm.description.trim() || null,
            logo_url: logoUrl,
            currency: storeForm.currency,
            category: storeForm.category,
            country: storeForm.country,
            banking_details: {
              bank_name: bankingForm.bank_name.trim(),
              account_holder_name: bankingForm.account_holder_name.trim(),
              account_number: bankingForm.account_number.trim(),
              branch_name: bankingForm.branch_name.trim(),
              swift_code: bankingForm.swift_code.trim(),
              iban: bankingForm.iban.trim(),
              payment_instruction: bankingForm.payment_instruction.trim(),
            },
            // Store office does not collect personal contact details.
            email: null,
            phone: null,
          })
          .eq('id', store.id)
          .eq('user_id', user.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('stores').insert({
          user_id: user.id,
          name: storeForm.name.trim(),
          description: storeForm.description.trim() || null,
          logo_url: logoUrl,
          currency: storeForm.currency,
          category: storeForm.category,
          country: storeForm.country,
          banking_details: {
            bank_name: bankingForm.bank_name.trim(),
            account_holder_name: bankingForm.account_holder_name.trim(),
            account_number: bankingForm.account_number.trim(),
            branch_name: bankingForm.branch_name.trim(),
            swift_code: bankingForm.swift_code.trim(),
            iban: bankingForm.iban.trim(),
            payment_instruction: bankingForm.payment_instruction.trim(),
          },
          email: null,
          phone: null,
          is_active: true,
        });
        if (error) throw error;
      }

      uploadedStoreLogoPathRef.current = null;

      if (store?.id && normalizeCurrencyCode(store.currency) !== normalizeCurrencyCode(storeForm.currency)) {
        const previousCurrency = normalizeCurrencyCode(store.currency);
        const nextCurrency = normalizeCurrencyCode(storeForm.currency);
        const { data: existingProducts, error: productMetaError } = await supabase
          .from('ecom_products')
          .select('id, price, metadata')
          .eq('store_id', store.id);

        if (productMetaError) throw productMetaError;

        await Promise.all(
          (existingProducts || []).map((product: any) => {
            const metadata = { ...(product.metadata || {}), currency: nextCurrency };
            return supabase.from('ecom_products').update({
              price: convertMinorUnits(Number(product.price || 0), previousCurrency, nextCurrency),
              metadata,
            }).eq('id', product.id);
          }),
        );

        const { data: variants, error: variantsError } = await supabase
          .from('ecom_product_variants')
          .select('id, price')
          .in('product_id', (existingProducts || []).map((product: any) => product.id));
        if (variantsError) throw variantsError;
        await Promise.all((variants || []).map((variant: any) => supabase
          .from('ecom_product_variants')
          .update({ price: convertMinorUnits(Number(variant.price || 0), previousCurrency, nextCurrency) })
          .eq('id', variant.id)));
      }

      toast({ title: 'Store saved', description: 'Your store information has been updated.' });
      setStoreLogoFile(null);
      setStoreForm((form) => ({ ...form, logo_url: logoUrl || '' }));
      await loadAll();
    } catch (err: any) {
      if (uploadedStoreLogoPathRef.current) {
        try {
          const { error: cleanupError } = await supabase.storage
            .from('store-logo')
            .remove([uploadedStoreLogoPathRef.current]);
          if (cleanupError) {
            console.error('Could not remove the uploaded logo after saving the store failed:', cleanupError);
          }
        } catch (cleanupError) {
          console.error('Could not remove the uploaded logo after saving the store failed:', cleanupError);
        }
      }
      toast({ title: 'Error', description: err.message || 'Failed to save store', variant: 'destructive' });
    } finally {
      setSavingStore(false);
    }
  };

  const handleStoreLogoChange = (file?: File) => {
    if (!file) return;
    const allowedTypes = ['image/png', 'image/jpeg', 'image/webp'];
    if (!allowedTypes.includes(file.type)) {
      toast({ title: 'Unsupported logo format', description: 'Choose a PNG, JPEG, or WebP image.', variant: 'destructive' });
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      toast({ title: 'Logo is too large', description: 'Choose an image that is 2 MB or smaller.', variant: 'destructive' });
      return;
    }
    setStoreLogoFile(file);
  };

  const updateOrderStatus = async (orderId: string, newStatus: string) => {
    if (!orderId) return;
    try {
      const updateData: {
        status: string;
        updated_at: string;
        payment_confirmed_at?: string;
        payment_confirmed_by?: string | null;
      } = { status: newStatus, updated_at: new Date().toISOString() };
      
      // If transitioning to paid status from pending, record payment confirmation
      if (newStatus === 'paid' && selectedStoreOrder?.status === 'pending') {
        updateData.payment_confirmed_at = new Date().toISOString();
        updateData.payment_confirmed_by = user?.id ?? null;
      }
      
      const { data: updatedOrder, error } = await supabase
        .from('ecom_orders')
        .update(updateData)
        .eq('id', orderId)
        .select('id')
        .maybeSingle();

      if (error) throw error;
      if (!updatedOrder) throw new Error('This order could not be updated. Confirm that it belongs to your store and try again.');

      setStoreOrders((prev) => prev.map((order) => order.id === orderId ? { ...order, ...updateData } : order));
      if (selectedStoreOrder?.id === orderId) {
        setSelectedStoreOrder((prev) => prev ? { ...prev, ...updateData } : prev);
      }
      toast({ title: 'Order updated', description: `Order status changed to ${newStatus}.` });
    } catch (err: any) {
      toast({ title: 'Error', description: err.message || 'Failed to update order status', variant: 'destructive' });
    }
  };

  const persistMarketingSettings = async (showSuccessToast = true) => {
    if (!store?.id) return false;
    setSavingMarketingSettings(true);
    const { error } = await supabase.from('store_marketing_settings').upsert({
      store_id: store.id,
      marketing_enabled: marketingEnabled,
      default_channels: defaultMarketingChannels,
      updated_at: new Date().toISOString(),
    }, { onConflict: 'store_id' });
    if (error) {
      toast({ title: 'Could not save marketing settings', description: error.message, variant: 'destructive' });
    } else if (showSuccessToast) {
      toast({ title: 'Marketing settings saved' });
    }
    setSavingMarketingSettings(false);
    return !error;
  };

  const createStoreCampaign = async () => {
    if (!store?.id || !user?.id) return;
    if (!marketingEnabled) {
      toast({ title: 'Enable store marketing first', description: 'Save the marketing settings before creating a campaign.' });
      return;
    }
    if (!campaignForm.campaign_name.trim() || !campaignForm.title.trim() || !campaignForm.message.trim()) {
      toast({ title: 'Complete campaign details', description: 'Campaign name, title, and message are required.' });
      return;
    }
    if (campaignForm.selected_channels.length === 0) {
      toast({ title: 'Choose a delivery channel', description: 'Select at least one channel for this campaign.' });
      return;
    }

    const scheduledAt = campaignForm.scheduled_at
      ? new Date(campaignForm.scheduled_at)
      : new Date();
    if (!Number.isFinite(scheduledAt.getTime())) {
      toast({ title: 'Invalid schedule time', description: 'Choose a valid date and time for this campaign.' });
      return;
    }

    setCreatingCampaign(true);
    const settingsSaved = await persistMarketingSettings(false);
    if (!settingsSaved) {
      setCreatingCampaign(false);
      return;
    }
    const { data, error } = await supabase.from('store_campaigns').insert({
      store_id: store.id,
      campaign_name: campaignForm.campaign_name.trim(),
      campaign_type: campaignForm.campaign_type,
      title: campaignForm.title.trim(),
      message: campaignForm.message.trim(),
      selected_channels: campaignForm.selected_channels,
      scheduled_at: scheduledAt.toISOString(),
      status: 'scheduled',
      created_by: user.id,
    }).select('id,campaign_name,campaign_type,title,message,selected_channels,scheduled_at,status,created_at').single();

    if (error) {
      toast({ title: 'Could not schedule campaign', description: error.message, variant: 'destructive' });
    } else {
      setStoreCampaigns((current) => [data as StoreCampaign, ...current]);
      setCampaignForm({
        campaign_name: '',
        campaign_type: 'new_product',
        title: '',
        message: '',
        scheduled_at: '',
        selected_channels: ['in_app'],
      });
      toast({
        title: 'Campaign scheduled',
        description: scheduledAt.getTime() <= Date.now()
          ? 'The campaign will be sent by the notification scheduler.'
          : `Scheduled for ${scheduledAt.toLocaleString()}.`,
      });
    }
    setCreatingCampaign(false);
  };

  const saveProduct = async () => {
    if (!user?.id) return;
    if (!store?.id) {
      toast({ title: 'Create store first', description: 'Please create your store before adding products.' });
      return;
    }

    const priceCents = parsePriceToMinorUnits(productForm.price);
    if (!productForm.name.trim() || priceCents === null) {
      toast({ title: 'Check product details', description: 'Enter a product name and a valid, non-negative price.' });
      return;
    }

    setSavingProduct(true);
    try {
      let imageUrl = productForm.image_url.trim();
      if (productForm.image_file) {
        imageUrl = await uploadProductImage(productForm.image_file);
      }
      const handle = productForm.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') || `product-${Date.now()}`;
      const payload = {
        owner_id: user.id,
        store_id: store.id,
        name: productForm.name.trim(),
        handle: productForm.id ? undefined : `${handle}-${Date.now().toString(36).slice(-4)}`,
        description: productForm.description.trim() || null,
        price: priceCents,
        inventory_qty: Number(productForm.inventory_qty || '0'),
        status: productForm.status,
        images: imageUrl ? [imageUrl] : [],
      };

      if (productForm.id) {
        const { error } = await supabase
          .from('ecom_products')
          .update({
            name: payload.name,
            description: payload.description,
            price: payload.price,
            inventory_qty: payload.inventory_qty,
            status: payload.status,
            images: payload.images,
            metadata: { currency: storeForm.currency },
          })
          .eq('id', productForm.id)
          .eq('owner_id', user.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('ecom_products').insert({
          ...payload,
          metadata: { currency: storeForm.currency },
        });
        if (error) throw error;
      }

      toast({ title: 'Product saved', description: 'Product has been saved to your store.' });
      setProductForm({ id: '', name: '', description: '', price: '', inventory_qty: '50', image_url: '', image_file: null, status: 'active' });
      if (productImageInputRef.current) productImageInputRef.current.value = '';
      await loadAll();
    } catch (err: any) {
      toast({ title: 'Error', description: err.message || 'Failed to save product', variant: 'destructive' });
    } finally {
      setSavingProduct(false);
    }
  };

  const editProduct = (product: ProductRow) => {
    setProductForm({
      id: product.id,
      name: product.name,
      description: product.description || '',
      price: fromCents(Number(product.price || 0)),
      inventory_qty: String(product.inventory_qty || 0),
      image_url: product.images?.[0] || '',
      image_file: null,
      status: product.status || 'active',
    });
  };

  const handleProductImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    if (file) {
      if (!file.type.startsWith('image/')) {
        toast({ title: 'Invalid file', description: 'Please select an image file.', variant: 'destructive' });
        return;
      }
      if (file.size > 10 * 1024 * 1024) {
        toast({ title: 'File too large', description: 'Image must be under 10MB.', variant: 'destructive' });
        return;
      }
    }
    setProductForm(prev => ({ ...prev, image_file: file }));
  };

  const deleteProduct = async (productId: string) => {
    if (!user?.id) return;
    if (!confirm('Delete this product?')) return;

    const { error } = await supabase
      .from('ecom_products')
      .delete()
      .eq('id', productId)
      .eq('owner_id', user.id);

    if (error) {
      toast({ title: 'Error', description: 'Failed to delete product', variant: 'destructive' });
      return;
    }

    toast({ title: 'Product deleted' });
    await loadAll();
  };

  const requestWithdrawal = async () => {
    if (!user?.id) return;
    if (!store?.id) {
      toast({ title: 'Store required', description: 'Create your store first.' });
      return;
    }

    const amountUsd = Number(withdrawForm.amountUsd || '0');
    if (amountUsd < 20) {
      toast({ title: 'Minimum withdrawal', description: 'Minimum withdrawal amount is $20.' });
      return;
    }

    if (amountUsd > availableUsd) {
      toast({ title: 'Insufficient available balance', description: 'Requested amount exceeds your available balance.' });
      return;
    }

    setRequestingWithdrawal(true);
    try {
      const { error } = await supabase.from('marketplace_withdrawals').insert({
        user_id: user.id,
        store_id: store.id,
        amount_usd: amountUsd,
        payout_method: withdrawForm.method,
        payout_details: {
          source: 'store_office',
          policy: 'customer_confirmed_delivery_required',
          banking_details: {
            bank_name: bankingForm.bank_name.trim(),
            account_holder_name: bankingForm.account_holder_name.trim(),
            account_number: bankingForm.account_number.trim(),
            branch_name: bankingForm.branch_name.trim(),
            swift_code: bankingForm.swift_code.trim(),
            iban: bankingForm.iban.trim(),
            payment_instruction: bankingForm.payment_instruction.trim(),
          },
        },
        status: 'pending',
      });

      if (error) throw error;

      toast({ title: 'Withdrawal submitted', description: 'Sent for review. Only customer-confirmed delivered orders are eligible for cashout.' });
      setWithdrawForm({ amountUsd: '', method: 'mobile_money' });
      await loadAll();
    } catch (err: any) {
      toast({ title: 'Error', description: err.message || 'Failed to submit withdrawal request', variant: 'destructive' });
    } finally {
      setRequestingWithdrawal(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-950 pt-20 flex items-center justify-center">
        <Loader2 className="w-10 h-10 text-cyan-400 animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-hidden bg-gray-950 pt-20 pb-10 px-3 sm:px-4 lg:px-6">
      <div className="mx-auto w-full max-w-6xl min-w-0 space-y-6">
        <button onClick={() => setCurrentView('account-settings')} className="flex items-center gap-2 text-sm text-gray-400 hover:text-white transition-colors">
          <ArrowLeft className="w-4 h-4" /> Back to Account
        </button>

        <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="min-w-0 rounded-2xl border border-gray-800 bg-gray-900/70 p-4">
            <p className="text-xs text-gray-500">Delivered Sales (Customer Confirmed)</p>
            <p className="mt-1 break-words text-2xl font-bold text-white">${grossUsdEstimate.toFixed(2)}</p>
          </div>
          <div className="min-w-0 rounded-2xl border border-gray-800 bg-gray-900/70 p-4">
            <p className="text-xs text-gray-500">Company Share (30%)</p>
            <p className="mt-1 break-words text-2xl font-bold text-rose-300">${companyShareUsd.toFixed(2)}</p>
          </div>
          <div className="min-w-0 rounded-2xl border border-gray-800 bg-gray-900/70 p-4">
            <p className="text-xs text-gray-500">Store Owner Due (70%)</p>
            <p className="mt-1 break-words text-2xl font-bold text-cyan-300">${ownerDueUsd.toFixed(2)}</p>
          </div>
          <div className="min-w-0 rounded-2xl border border-gray-800 bg-gray-900/70 p-4">
            <p className="text-xs text-gray-500">Reserved (Pending/Approved/Paid)</p>
            <p className="mt-1 break-words text-2xl font-bold text-amber-300">${reservedUsd.toFixed(2)}</p>
          </div>
        </div>

        <div className="min-w-0 rounded-2xl border border-gray-800 bg-gray-900/70 p-4">
          <p className="text-xs text-gray-500">Available To Withdraw</p>
          <p className="text-2xl font-bold text-emerald-300 mt-1">${availableUsd.toFixed(2)}</p>
        </div>

        <div className="grid lg:grid-cols-2 gap-6">
          <section className="min-w-0 rounded-2xl border border-gray-800 bg-gray-900/70 p-4 sm:p-5 space-y-4">
            <h2 className="text-lg font-bold text-white flex items-center gap-2"><Store className="w-5 h-5 text-cyan-400" /> My Store</h2>
            <input value={storeForm.name} onChange={(e) => setStoreForm((s) => ({ ...s, name: e.target.value }))} placeholder="Store name" className="w-full px-3 py-2 rounded-lg bg-gray-800 border border-gray-700 text-white" />
            <textarea value={storeForm.description} onChange={(e) => setStoreForm((s) => ({ ...s, description: e.target.value }))} placeholder="Store description" className="w-full px-3 py-2 rounded-lg bg-gray-800 border border-gray-700 text-white min-h-[90px]" />
            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-gray-400 mb-2">Store category</label>
                <select value={storeForm.category} onChange={(e) => setStoreForm((s) => ({ ...s, category: e.target.value }))} className="w-full px-3 py-2 rounded-lg bg-gray-800 border border-gray-700 text-white">
                  <option value="">Choose a category</option>
                  {STORE_CATEGORIES.map((category) => <option key={category.value} value={category.value}>{category.icon} {category.label}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs text-gray-400 mb-2">Country / location</label>
                <select value={storeForm.country} onChange={(e) => setStoreForm((s) => ({ ...s, country: e.target.value }))} className="w-full px-3 py-2 rounded-lg bg-gray-800 border border-gray-700 text-white">
                  <option value="">Choose a country</option>
                  {STORE_COUNTRIES.map((country) => <option key={country} value={country}>{country}</option>)}
                </select>
              </div>
            </div>
            <div className="space-y-2">
              <label className="block text-xs text-gray-400">Store logo</label>
              <input
                ref={storeLogoInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(event) => {
                  handleStoreLogoChange(event.target.files?.[0]);
                  event.currentTarget.value = '';
                }}
              />
              <div className="flex min-w-0 flex-col items-start gap-3 sm:flex-row sm:items-center">
                {(storeLogoPreview || storeForm.logo_url) ? (
                  <img
                    src={storeLogoPreview || storeForm.logo_url}
                    alt="Store logo preview"
                    className="w-16 h-16 rounded-xl object-contain bg-gray-800 border border-gray-700 p-1"
                  />
                ) : (
                  <div className="w-16 h-16 rounded-xl flex items-center justify-center bg-gray-800 border border-gray-700 text-gray-500">
                    <Image className="w-6 h-6" />
                  </div>
                )}
                <div className="min-w-0 max-w-full space-y-1">
                  <button
                    type="button"
                    onClick={() => storeLogoInputRef.current?.click()}
                    className="inline-flex max-w-full items-center gap-2 rounded-lg border border-gray-700 bg-gray-800 px-3 py-2 text-left text-sm text-white hover:border-cyan-500/50"
                  >
                    <Upload className="w-4 h-4 text-cyan-400" />
                    {storeLogoFile ? 'Choose a different logo' : 'Choose logo from computer'}
                  </button>
                  <p className="text-[11px] text-gray-500">PNG, JPEG, or WebP · up to 2 MB. Uploaded to Supabase when you save.</p>
                  {storeLogoFile && <p className="text-xs text-cyan-400 truncate max-w-xs">{storeLogoFile.name}</p>}
                </div>
              </div>
            </div>
            <div>
              <label className="block text-xs text-gray-500 mb-2">Store Currency</label>
              <select value={storeForm.currency} onChange={(e) => setStoreForm((s) => ({ ...s, currency: e.target.value }))} className="w-full px-3 py-2 rounded-lg bg-gray-800 border border-gray-700 text-white">
                {currencies.map((curr) => (
                  <option key={curr.code} value={curr.code}>
                    {curr.code}
                  </option>
                ))}
              </select>
            </div>

            <div className="rounded-xl border border-gray-800 bg-gray-950/60 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-white">Banking details for payouts</h3>
                <span className="text-[10px] uppercase tracking-wide text-cyan-400">securely stored</span>
              </div>
              <p className="text-xs text-gray-500">Add your bank or mobile money payout details so withdrawals can be sent to your preferred account.</p>
              <div className="grid sm:grid-cols-2 gap-3">
                <input value={bankingForm.bank_name} onChange={(e) => setBankingForm((b) => ({ ...b, bank_name: e.target.value }))} placeholder="Bank / Mobile money provider" className="w-full px-3 py-2 rounded-lg bg-gray-800 border border-gray-700 text-white" />
                <input value={bankingForm.account_holder_name} onChange={(e) => setBankingForm((b) => ({ ...b, account_holder_name: e.target.value }))} placeholder="Account holder name" className="w-full px-3 py-2 rounded-lg bg-gray-800 border border-gray-700 text-white" />
                <input value={bankingForm.account_number} onChange={(e) => setBankingForm((b) => ({ ...b, account_number: e.target.value }))} placeholder="Account / wallet number" className="w-full px-3 py-2 rounded-lg bg-gray-800 border border-gray-700 text-white" />
                <input value={bankingForm.branch_name} onChange={(e) => setBankingForm((b) => ({ ...b, branch_name: e.target.value }))} placeholder="Branch / agent location" className="w-full px-3 py-2 rounded-lg bg-gray-800 border border-gray-700 text-white" />
                <input value={bankingForm.swift_code} onChange={(e) => setBankingForm((b) => ({ ...b, swift_code: e.target.value }))} placeholder="SWIFT / routing code" className="w-full px-3 py-2 rounded-lg bg-gray-800 border border-gray-700 text-white" />
                <input value={bankingForm.iban} onChange={(e) => setBankingForm((b) => ({ ...b, iban: e.target.value }))} placeholder="IBAN (optional)" className="w-full px-3 py-2 rounded-lg bg-gray-800 border border-gray-700 text-white" />
              </div>
              <textarea value={bankingForm.payment_instruction} onChange={(e) => setBankingForm((b) => ({ ...b, payment_instruction: e.target.value }))} placeholder="Payment instructions or notes" className="w-full px-3 py-2 rounded-lg bg-gray-800 border border-gray-700 text-white min-h-[80px]" />
            </div>

            <p className="text-xs text-gray-500">Personal contact details are not collected in Store Office. Customer communication is managed through the marketplace order workflow.</p>
            <button onClick={saveStore} disabled={savingStore} className="px-4 py-2 rounded-lg bg-cyan-600 text-white font-semibold hover:bg-cyan-500 disabled:opacity-60">
              {savingStore ? 'Saving...' : 'Save Store'}
            </button>
          </section>

          <section className="min-w-0 rounded-2xl border border-gray-800 bg-gray-900/70 p-4 sm:p-5 space-y-4">
            <h2 className="text-lg font-bold text-white flex items-center gap-2"><Wallet className="w-5 h-5 text-emerald-400" /> Request Withdrawal</h2>
            <p className="text-xs text-gray-400">Company collects all customer payments. Store owners can request withdrawals from their 70% share after customer-confirmed delivery. Minimum withdrawal is $20.</p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <input value={withdrawForm.amountUsd} onChange={(e) => setWithdrawForm((w) => ({ ...w, amountUsd: e.target.value }))} placeholder="Amount USD (min 20)" className="w-full px-3 py-2 rounded-lg bg-gray-800 border border-gray-700 text-white" />
              <select value={withdrawForm.method} onChange={(e) => setWithdrawForm((w) => ({ ...w, method: e.target.value }))} className="w-full px-3 py-2 rounded-lg bg-gray-800 border border-gray-700 text-white">
                <option value="mobile_money">Mobile Money</option>
                <option value="mukuru">Mukuru</option>
              </select>
            </div>
            <button onClick={requestWithdrawal} disabled={requestingWithdrawal} className="px-4 py-2 rounded-lg bg-emerald-600 text-white font-semibold hover:bg-emerald-500 disabled:opacity-60">
              {requestingWithdrawal ? 'Submitting...' : 'Submit Withdrawal'}
            </button>

            <div className="space-y-2">
              <p className="text-xs text-gray-500">Recent Requests</p>
              {withdrawals.slice(0, 5).map((w) => (
                <div key={w.id} className="flex items-center justify-between px-3 py-2 rounded-lg bg-gray-800/70 border border-gray-700">
                  <span className="text-sm text-gray-200">${Number(w.amount_usd).toFixed(2)}</span>
                  <span className="text-xs uppercase text-gray-400">{w.status}</span>
                </div>
              ))}
              {withdrawals.length === 0 && <p className="text-xs text-gray-600">No withdrawal requests yet.</p>}
            </div>
          </section>
        </div>

        <section className="min-w-0 rounded-2xl border border-gray-800 bg-gray-900/70 p-4 sm:p-5 space-y-4">
          <h2 className="text-lg font-bold text-white flex items-center gap-2"><Building2 className="w-5 h-5 text-purple-300" /> My Products</h2>
          <div className="grid lg:grid-cols-6 gap-3">
            <input value={productForm.name} onChange={(e) => setProductForm((p) => ({ ...p, name: e.target.value }))} placeholder="Product name" className="lg:col-span-2 px-3 py-2 rounded-lg bg-gray-800 border border-gray-700 text-white" />
            <input type="number" min="0" step="0.01" value={productForm.price} onChange={(e) => setProductForm((p) => ({ ...p, price: e.target.value }))} placeholder="Price (e.g. 49.99)" className="px-3 py-2 rounded-lg bg-gray-800 border border-gray-700 text-white" />
            <input value={productForm.inventory_qty} onChange={(e) => setProductForm((p) => ({ ...p, inventory_qty: e.target.value }))} placeholder="Inventory" className="px-3 py-2 rounded-lg bg-gray-800 border border-gray-700 text-white" />
            <select value={productForm.status} onChange={(e) => setProductForm((p) => ({ ...p, status: e.target.value }))} className="px-3 py-2 rounded-lg bg-gray-800 border border-gray-700 text-white">
              <option value="active">Active</option>
              <option value="draft">Draft</option>
              <option value="archived">Archived</option>
            </select>
            <button onClick={saveProduct} disabled={savingProduct} className="px-3 py-2 rounded-lg bg-purple-600 text-white font-semibold hover:bg-purple-500 disabled:opacity-60">
              {savingProduct ? 'Saving...' : productForm.id ? 'Update' : 'Add'}
            </button>
            <textarea value={productForm.description} onChange={(e) => setProductForm((p) => ({ ...p, description: e.target.value }))} placeholder="Description" className="lg:col-span-3 px-3 py-2 rounded-lg bg-gray-800 border border-gray-700 text-white min-h-[80px]" />
            <div className="lg:col-span-3 flex flex-col gap-2">
              <label className="text-sm text-gray-400">Product Image</label>
              <div className="flex min-w-0 flex-col items-start gap-2 sm:flex-row sm:items-center">
                <input
                  ref={productImageInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleProductImageChange}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => productImageInputRef.current?.click()}
                  className="max-w-full truncate rounded-lg border border-gray-700 bg-gray-800 px-4 py-2 text-left text-white hover:border-gray-600"
                >
                  {productForm.image_file ? productForm.image_file.name : 'Choose image'}
                </button>
                {productForm.image_file && (
                  <span className="text-sm text-gray-400">{(productForm.image_file.size / 1024 / 1024).toFixed(1)} MB</span>
                )}
              </div>
              <input value={productForm.image_url} onChange={(e) => setProductForm((p) => ({ ...p, image_url: e.target.value }))} placeholder="Or enter image URL" className="w-full px-3 py-2 rounded-lg bg-gray-800 border border-gray-700 text-white" />
            </div>
          </div>

          <div className="space-y-2">
            {products.map((p) => (
              <div key={p.id} className="flex min-w-0 flex-col items-start justify-between gap-3 rounded-lg border border-gray-700 bg-gray-800/70 px-3 py-2 sm:flex-row sm:items-center">
                <div className="min-w-0 max-w-full">
                  <p className="break-words text-sm text-white font-medium">{p.name}</p>
                  <p className="text-xs text-gray-500">{formatMinorUnits(Number(p.price || 0), store?.currency)} • Qty {p.inventory_qty} • {p.status}</p>
                </div>
                <div className="flex items-center gap-2">
                  <button onClick={() => editProduct(p)} className="px-2 py-1 rounded bg-gray-700 text-xs text-white hover:bg-gray-600">Edit</button>
                  <button onClick={() => deleteProduct(p.id)} className="px-2 py-1 rounded bg-red-600/80 text-xs text-white hover:bg-red-500">Delete</button>
                </div>
              </div>
            ))}
            {products.length === 0 && <p className="text-sm text-gray-500">No products yet. Add your first product above.</p>}
          </div>
        </section>

        <section className="min-w-0 rounded-2xl border border-gray-800 bg-gray-900/70 p-4 sm:p-5 space-y-4">
          <div className="flex min-w-0 flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
            <h2 className="text-lg font-bold text-white flex items-center gap-2"><Package className="w-5 h-5 text-cyan-400" /> Store Orders</h2>
            <div className="flex w-full flex-wrap items-center gap-2 text-sm sm:w-auto">
              {(['all', 'pending', 'paid', 'shipped', 'delivered', 'cancelled', 'refunded'] as const).map((status) => (
                <button key={status} onClick={() => setOrderFilter(status)}
                  className={`px-2 py-1 rounded-lg text-xs font-semibold transition ${orderFilter === status ? 'bg-purple-500 text-white' : 'bg-gray-800 text-gray-300 hover:bg-gray-700'}`}>
                  {status}
                </button>
              ))}
            </div>
          </div>

          {storeOrders.length === 0 ? (
            <p className="text-sm text-gray-500">No store orders yet.</p>
          ) : (
            <div className="space-y-3">
              {storeOrders.filter((order) => orderFilter === 'all' || order.status === orderFilter).map((order) => {
                const isSelected = selectedStoreOrder?.id === order.id;
                return (
                  <button key={order.id} type="button" onClick={() => setSelectedStoreOrder(order)}
                    className={`w-full text-left p-4 rounded-2xl border ${isSelected ? 'border-purple-500 bg-purple-500/10' : 'border-gray-800 bg-gray-900/80'} hover:border-purple-500 transition`}> 
                    <div className="flex items-center justify-between gap-4">
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-white truncate">Order #{order.id.slice(0, 8).toUpperCase()}</p>
                        <p className="text-xs text-gray-400 truncate">{order.customer?.name || 'Guest'} • {order.customer?.email || 'No email'}</p>
                      </div>
                      <div className="text-right">
                        <p className="text-sm font-semibold text-white">${((order.total || 0) / 100).toFixed(2)}</p>
                        <span className="text-xs text-gray-400">{new Date(order.created_at).toLocaleDateString()}</span>
                      </div>
                    </div>
                    <div className="mt-3 flex items-center gap-2 flex-wrap text-xs text-gray-400">
                      <span className="rounded-full px-2 py-1 bg-gray-800 text-gray-300">{order.status}</span>
                      <span>{order.items?.length || 0} item(s)</span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {selectedStoreOrder && (
            <div className="min-w-0 rounded-2xl border border-purple-500/30 bg-gray-950/90 p-3 sm:p-4">
              <div className="flex items-center justify-between gap-3 mb-4">
                <div>
                  <p className="text-sm text-gray-400">Selected Order</p>
                  <p className="text-lg font-bold text-white">#{selectedStoreOrder.id.slice(0, 8).toUpperCase()}</p>
                </div>
                <button onClick={() => setSelectedStoreOrder(null)} className="text-xs text-gray-400 hover:text-white">Close</button>
              </div>
              <div className="space-y-3">
                {/* Customer & Payment Info */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="rounded-2xl border border-gray-800 bg-gray-900/80 p-3">
                    <p className="text-xs text-gray-500">Customer</p>
                    <p className="break-words text-sm font-semibold text-white">{selectedStoreOrder.customer?.name || 'Guest'}</p>
                    <p className="break-all text-xs text-gray-400">{selectedStoreOrder.customer?.email || 'No email'}</p>
                  </div>
                  <div className="rounded-2xl border border-gray-800 bg-gray-900/80 p-3">
                    <p className="text-xs text-gray-500">Currency</p>
                    <p className="text-sm font-semibold text-white">{selectedStoreOrder.currency || 'USD'}</p>
                    <p className="break-words text-xs text-gray-400">Payment: {selectedStoreOrder.payment_method || 'N/A'}</p>
                  </div>
                </div>

                {/* Payment Reference & Confirmation */}
                {selectedStoreOrder.payment_reference && (
                  <div className="rounded-2xl border border-gray-800 bg-gray-900/80 p-3">
                    <p className="text-xs text-gray-500">Payment Reference</p>
                    <p className="break-all text-sm font-mono text-white">{selectedStoreOrder.payment_reference}</p>
                    {selectedStoreOrder.payment_confirmed_at && (
                      <p className="text-xs text-emerald-400 mt-1">✓ Confirmed {new Date(selectedStoreOrder.payment_confirmed_at).toLocaleDateString()}</p>
                    )}
                  </div>
                )}

                {/* Order Items */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {selectedStoreOrder.items?.map((item: any, idx: number) => (
                    <div key={idx} className="rounded-2xl border border-gray-800 bg-gray-900/80 p-3">
                      <p className="break-words text-sm font-semibold text-white">{item.product_name}</p>
                      <p className="text-xs text-gray-400">Qty {item.quantity} • {formatMinorUnits(item.total, selectedStoreOrder.currency)}</p>
                      {item.variant_title && <p className="text-xs text-gray-500">{item.variant_title}</p>}
                    </div>
                  ))}
                </div>

                {/* Totals */}
                <div className="grid grid-cols-1 gap-3 text-sm text-gray-300 sm:grid-cols-2">
                  <div className="rounded-2xl border border-gray-800 bg-gray-900/80 p-3">
                    <p className="text-xs text-gray-500">Subtotal</p>
                    <p className="font-semibold text-white">{formatMinorUnits(selectedStoreOrder.subtotal, selectedStoreOrder.currency)}</p>
                  </div>
                  <div className="rounded-2xl border border-gray-800 bg-gray-900/80 p-3">
                    <p className="text-xs text-gray-500">Total</p>
                    <p className="font-semibold text-white">{formatMinorUnits(selectedStoreOrder.total, selectedStoreOrder.currency)}</p>
                  </div>
                </div>

                {/* Status Transitions */}
                <div className="flex flex-wrap gap-2">
                  {selectedStoreOrder.status === 'pending' && (
                    <button onClick={() => updateOrderStatus(selectedStoreOrder.id, 'paid')}
                      className="px-3 py-2 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 text-xs font-semibold flex items-center gap-1">
                      <CheckCircle className="w-4 h-4" /> Confirm Payment
                    </button>
                  )}
                  {selectedStoreOrder.status === 'paid' && (
                    <button onClick={() => updateOrderStatus(selectedStoreOrder.id, 'shipped')}
                      className="px-3 py-2 rounded-lg bg-blue-600 text-white hover:bg-blue-700 text-xs font-semibold flex items-center gap-1">
                      <Truck className="w-4 h-4" /> Mark Shipped
                    </button>
                  )}
                  {(selectedStoreOrder.status === 'pending' || selectedStoreOrder.status === 'paid' || selectedStoreOrder.status === 'shipped') && (
                    <button onClick={() => updateOrderStatus(selectedStoreOrder.id, 'cancelled')}
                      className="px-3 py-2 rounded-lg bg-red-600 text-white hover:bg-red-700 text-xs font-semibold flex items-center gap-1">
                      <XCircle className="w-4 h-4" /> Cancel
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}
        </section>

        <section className="min-w-0 rounded-2xl border border-gray-800 bg-gray-900/70 p-4 sm:p-5 space-y-5">
          <div>
            <h2 className="text-lg font-bold text-white flex items-center gap-2"><Store className="w-5 h-5 text-purple-300" /> Store Marketing</h2>
            <p className="mt-1 text-sm text-gray-400">
              Campaigns go only to customers who follow your store and opted into the matching alert category.
            </p>
          </div>

          {!store && (
            <p className="rounded-xl border border-amber-500/20 bg-amber-500/10 p-3 text-sm text-amber-200">
              Create your store before enabling marketing or scheduling campaigns.
            </p>
          )}

          <div className="rounded-xl border border-gray-800 bg-gray-950/60 p-4 space-y-4">
            <label className="flex items-start gap-3 text-sm text-white">
              <input
                type="checkbox"
                checked={marketingEnabled}
                onChange={(event) => setMarketingEnabled(event.target.checked)}
                disabled={!store}
                className="mt-1 accent-purple-500"
              />
              <span>
                <span className="font-semibold">Enable store marketing</span>
                <span className="mt-1 block text-xs text-gray-400">This enables opted-in new-arrival announcements and scheduled campaigns.</span>
              </span>
            </label>
            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-400">Default channels for store updates</p>
              <div className="grid sm:grid-cols-2 gap-3">
                {campaignChannelOptions.map((option) => (
                  <label key={option.value} className="flex items-center gap-2 text-sm text-gray-300">
                    <input
                      type="checkbox"
                      checked={defaultMarketingChannels.includes(option.value)}
                      onChange={(event) => setDefaultMarketingChannels((current) => event.target.checked
                        ? [...new Set([...current, option.value])]
                        : current.filter((channel) => channel !== option.value))}
                      disabled={!store}
                      className="accent-purple-500"
                    />
                    {option.label}
                  </label>
                ))}
              </div>
            </div>
            <button
              type="button"
              onClick={() => void persistMarketingSettings()}
              disabled={!store || savingMarketingSettings}
              className="rounded-lg border border-purple-500/40 px-4 py-2 text-sm font-semibold text-purple-200 hover:bg-purple-500/10 disabled:opacity-50"
            >
              {savingMarketingSettings ? 'Saving...' : 'Save marketing settings'}
            </button>
          </div>

          <div className="grid lg:grid-cols-2 gap-5">
            <div className="rounded-xl border border-gray-800 bg-gray-950/60 p-4 space-y-3">
              <h3 className="font-semibold text-white">Create a campaign</h3>
              <input
                value={campaignForm.campaign_name}
                onChange={(event) => setCampaignForm((current) => ({ ...current, campaign_name: event.target.value }))}
                maxLength={160}
                placeholder="Internal campaign name"
                disabled={!store || !marketingEnabled}
                className="w-full rounded-lg border border-gray-700 bg-gray-800 px-3 py-2 text-sm text-white disabled:opacity-50"
              />
              <select
                value={campaignForm.campaign_type}
                onChange={(event) => setCampaignForm((current) => ({ ...current, campaign_type: event.target.value }))}
                disabled={!store || !marketingEnabled}
                className="w-full rounded-lg border border-gray-700 bg-gray-800 px-3 py-2 text-sm text-white disabled:opacity-50"
              >
                {campaignTypeOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
              </select>
              <input
                value={campaignForm.title}
                onChange={(event) => setCampaignForm((current) => ({ ...current, title: event.target.value }))}
                maxLength={255}
                placeholder="Customer-facing title"
                disabled={!store || !marketingEnabled}
                className="w-full rounded-lg border border-gray-700 bg-gray-800 px-3 py-2 text-sm text-white disabled:opacity-50"
              />
              <textarea
                value={campaignForm.message}
                onChange={(event) => setCampaignForm((current) => ({ ...current, message: event.target.value }))}
                maxLength={4000}
                placeholder="Write an accurate campaign message"
                disabled={!store || !marketingEnabled}
                className="min-h-24 w-full rounded-lg border border-gray-700 bg-gray-800 px-3 py-2 text-sm text-white disabled:opacity-50"
              />
              <label className="block text-xs text-gray-400">
                Schedule time (leave blank to send as soon as the scheduler runs)
                <input
                  type="datetime-local"
                  value={campaignForm.scheduled_at}
                  onChange={(event) => setCampaignForm((current) => ({ ...current, scheduled_at: event.target.value }))}
                  disabled={!store || !marketingEnabled}
                  className="mt-1 w-full rounded-lg border border-gray-700 bg-gray-800 px-3 py-2 text-sm text-white disabled:opacity-50"
                />
              </label>
              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-400">Campaign channels</p>
                <div className="grid sm:grid-cols-2 gap-3">
                  {campaignChannelOptions.map((option) => (
                    <label key={option.value} className="flex items-center gap-2 text-sm text-gray-300">
                      <input
                        type="checkbox"
                        checked={campaignForm.selected_channels.includes(option.value)}
                        onChange={(event) => setCampaignForm((current) => ({
                          ...current,
                          selected_channels: event.target.checked
                            ? [...new Set([...current.selected_channels, option.value])]
                            : current.selected_channels.filter((channel) => channel !== option.value),
                        }))}
                        disabled={!store || !marketingEnabled}
                        className="accent-purple-500"
                      />
                      {option.label}
                    </label>
                  ))}
                </div>
              </div>
              <button
                type="button"
                onClick={() => void createStoreCampaign()}
                disabled={!store || !marketingEnabled || creatingCampaign}
                className="rounded-lg bg-purple-600 px-4 py-2 text-sm font-semibold text-white hover:bg-purple-500 disabled:opacity-50"
              >
                {creatingCampaign ? 'Scheduling...' : 'Schedule campaign'}
              </button>
            </div>

            <div className="rounded-xl border border-gray-800 bg-gray-950/60 p-4">
              <h3 className="mb-3 font-semibold text-white">Recent campaigns</h3>
              {storeCampaigns.length === 0 ? (
                <p className="text-sm text-gray-500">No campaigns scheduled yet.</p>
              ) : (
                <div className="space-y-3">
                  {storeCampaigns.map((campaign) => {
                    const stats = campaignAnalytics
                      .filter((row) => row.campaign_id === campaign.id)
                      .reduce((total, row) => ({
                        attempted: total.attempted + Number(row.attempted || 0),
                        delivered: total.delivered + Number(row.delivered || 0),
                        failed: total.failed + Number(row.failed || 0),
                        clicks: total.clicks + Number(row.clicks || 0),
                      }), { attempted: 0, delivered: 0, failed: 0, clicks: 0 });
                    return (
                      <div key={campaign.id} className="rounded-lg border border-gray-800 bg-gray-900 p-3">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="break-words text-sm font-semibold text-white">{campaign.campaign_name}</p>
                            <p className="mt-1 text-xs text-gray-400">{campaign.title}</p>
                          </div>
                          <span className="shrink-0 rounded-full bg-gray-800 px-2 py-1 text-xs text-gray-300">{campaign.status}</span>
                        </div>
                        <p className="mt-2 text-xs text-gray-500">
                          {campaign.scheduled_at ? new Date(campaign.scheduled_at).toLocaleString() : 'No schedule'}
                        </p>
                        <div className="mt-3 grid grid-cols-2 gap-2 text-xs text-gray-400 sm:grid-cols-4">
                          <span>Attempts {stats.attempted}</span>
                          <span>Delivered {stats.delivered}</span>
                          <span>Failed {stats.failed}</span>
                          <span>Clicks {stats.clicks}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};

export default StoreOffice;
