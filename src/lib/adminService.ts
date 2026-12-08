import { supabase } from '@/lib/supabase';
import { FunctionsHttpError } from '@supabase/supabase-js';
import { toast } from '@/components/ui/use-toast';
import { CURRENCIES, normalizeCurrencyCode, convertMinorUnits } from '@/lib/currency';

export interface SubscriptionPlan {
  id: 'free' | 'pro' | 'enterprise';
  name: string;
  price: number;
  duration: number; // days
  features: string[];
  limits: {
    tvChannels?: number;
    videoStorage?: number; // GB
    interactiveServiceMinutes?: number;
    interactiveServiceParticipants?: number;
    customBranding?: boolean;
    apiAccess?: boolean;
  };
}

export type SubscriptionTier = 'free' | 'pro' | 'enterprise';

const SUBSCRIPTION_RANK: Record<SubscriptionTier, number> = {
  free: 0,
  pro: 1,
  enterprise: 2,
};

export const normalizeSubscriptionPlan = (plan?: string | null): SubscriptionTier => {
  if (!plan) return 'free';
  const normalized = plan.trim().toLowerCase();
  if (normalized === 'enterprise') return 'enterprise';
  if (normalized === 'pro' || normalized === 'premium') return 'pro';
  return 'free';
};

export const hasPlanAccess = (plan: string | null | undefined, requiredPlan: SubscriptionTier) => {
  const current = normalizeSubscriptionPlan(plan);
  return SUBSCRIPTION_RANK[current] >= SUBSCRIPTION_RANK[requiredPlan];
};

export const SUBSCRIPTION_PLANS: Record<string, SubscriptionPlan> = {
  free: {
    id: 'free',
    name: 'Free',
    price: 0,
    duration: 0,
    features: [
      'Limited live streaming',
      'Up to 3 TV channels',
      'Basic analytics',
      '50 minutes interactive service',
      '50 participants max',
      'Up to 500MB video storage',
    ],
    limits: {
      tvChannels: 3,
      videoStorage: 0.5,
      interactiveServiceMinutes: 50,
      interactiveServiceParticipants: 50,
      customBranding: false,
      apiAccess: false,
    },
  },
  pro: {
    id: 'pro',
    name: 'Pro',
    price: 750,
    duration: 30,
    features: [
      'Unlimited live streaming',
      'Unlimited TV channels',
      'Advanced analytics',
      'Unlimited interactive service',
      'Unlimited participants',
      'Up to 5GB video storage',
      'Custom branding',
      'Priority support',
    ],
    limits: {
      tvChannels: 999,
      videoStorage: 5,
      interactiveServiceMinutes: 999999,
      interactiveServiceParticipants: 999999,
      customBranding: true,
      apiAccess: false,
    },
  },
  enterprise: {
    id: 'enterprise',
    name: 'Enterprise',
    price: 2500,
    duration: 30,
    features: [
      'Everything in Pro',
      'Unlimited storage',
      'White-label solution',
      'API access',
      'Dedicated account manager',
      'Custom integrations',
      'SLA guarantee',
      '24/7 support',
    ],
    limits: {
      tvChannels: 999,
      videoStorage: 999,
      interactiveServiceMinutes: 999999,
      interactiveServiceParticipants: 999999,
      customBranding: true,
      apiAccess: true,
    },
  },
};

// Check if user is admin
export const isUserAdmin = async (userId: string, userEmail?: string | null): Promise<boolean> => {
  try {
    const { data, error } = await supabase
      .from('users')
      .select('is_admin, role')
      .eq('id', userId)
      .single();

    if (error) return false;
    const adminFlag = String(data?.is_admin ?? '').toLowerCase();
    return ['true', 't', '1'].includes(adminFlag)
      || ['admin', 'super_admin', 'super'].includes(String(data?.role ?? '').toLowerCase());
  } catch {
    return false;
  }
};

// Grant admin privileges
export const grantAdminPrivilege = async (userId: string, grantedBy: string): Promise<boolean> => {
  try {
    // Verify the person granting is admin
    const isAdmin = await isUserAdmin(grantedBy);
    if (!isAdmin) throw new Error('Only admins can grant privileges');

    const { error } = await supabase
      .from('users')
      .update({ is_admin: true, role: 'admin' })
      .eq('id', userId);

    if (error) throw error;
    return true;
  } catch (err) {
    console.error('Error granting admin privilege:', err);
    return false;
  }
};

// Remove admin privileges
export const removeAdminPrivilege = async (userId: string, revokedBy: string): Promise<boolean> => {
  try {
    const isAdmin = await isUserAdmin(revokedBy);
    if (!isAdmin) throw new Error('Only admins can revoke privileges');

    const { error } = await supabase
      .from('users')
      .update({ is_admin: false, role: 'viewer' })
      .eq('id', userId);

    if (error) throw error;
    return true;
  } catch (err) {
    console.error('Error removing admin privilege:', err);
    return false;
  }
};

// Approve subscription request
export const approveSubscription = async (
  requestId: string,
  adminId: string,
  durationDays: number = 30
): Promise<boolean> => {
  try {
    const isAdmin = await isUserAdmin(adminId);
    if (!isAdmin) throw new Error('Only admins can approve subscriptions');

    // Get subscription request
    const { data: request, error: reqError } = await supabase
      .from('subscription_requests')
      .select('*')
      .eq('id', requestId)
      .single();

    if (reqError || !request) throw new Error('Subscription request not found');

    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + durationDays);

    // Update user subscription
    const normalizedPlan = normalizeSubscriptionPlan(request.requested_plan);
    const { error: userError } = await supabase
      .from('users')
      .update({
        subscription: normalizedPlan,
        subscription_approved_at: new Date().toISOString(),
        subscription_ends_at: expiresAt.toISOString(),
        subscription_approved_by: adminId,
      })
      .eq('id', request.user_id);

    if (userError) throw userError;

    const approveNow = new Date().toISOString();
    const approvePayload = {
      user_id: request.user_id,
      plan: ['starter', 'pro', 'premium', 'enterprise'].includes(request.requested_plan)
        ? request.requested_plan
        : normalizedPlan,
      status: 'active',
      payment_method: 'admin_override',
      current_period_start: approveNow,
      current_period_end: expiresAt.toISOString(),
      updated_at: approveNow,
    };

    // Try upsert first (works when user_id has a unique constraint).
    const { error: upsertApproveError } = await supabase
      .from('app_subscriptions')
      .upsert(approvePayload, { onConflict: 'user_id' });

    // Fallback for schemas without a unique constraint on user_id.
    if (upsertApproveError) {
      const isMissingConflictTarget =
        (upsertApproveError as { code?: string })?.code === '42P10' ||
        /no unique|conflict/i.test(upsertApproveError.message || '');

      if (!isMissingConflictTarget) throw upsertApproveError;

      const { error: deactivateApproveError } = await supabase
        .from('app_subscriptions')
        .update({ status: 'inactive', updated_at: approveNow })
        .eq('user_id', request.user_id)
        .in('status', ['active', 'pending']);
      if (deactivateApproveError) throw deactivateApproveError;

      const { error: insertApproveError } = await supabase
        .from('app_subscriptions')
        .insert(approvePayload);
      if (insertApproveError) throw insertApproveError;
    }

    // Update request status
    const { error: reqUpdateError } = await supabase
      .from('subscription_requests')
      .update({
        status: 'approved',
        approved_by: adminId,
        approved_at: new Date().toISOString(),
        subscription_duration_days: durationDays,
      })
      .eq('id', requestId);

    if (reqUpdateError) throw reqUpdateError;

    return true;
  } catch (err) {
    console.error('Error approving subscription:', err);
    return false;
  }
};

// Reject subscription request
export const rejectSubscription = async (
  requestId: string,
  adminId: string,
  reason: string
): Promise<boolean> => {
  try {
    const isAdmin = await isUserAdmin(adminId);
    if (!isAdmin) throw new Error('Only admins can reject subscriptions');

    const { error } = await supabase
      .from('subscription_requests')
      .update({
        status: 'rejected',
        approved_by: adminId,
        approved_at: new Date().toISOString(),
        notes: reason,
      })
      .eq('id', requestId);

    if (error) throw error;
    return true;
  } catch (err) {
    console.error('Error rejecting subscription:', err);
    return false;
  }
};

// Check and revert expired subscriptions
export const checkAndRevertExpiredSubscriptions = async (): Promise<void> => {
  try {
    const now = new Date().toISOString();

    // Find expired subscriptions
    const { data: expiredUsers, error: fetchError } = await supabase
      .from('users')
      .select('id, subscription')
      .neq('subscription', 'free')
      .lte('subscription_ends_at', now);

    if (fetchError) throw fetchError;

    if (expiredUsers && expiredUsers.length > 0) {
      // Revert to free
      const { error: updateError } = await supabase
        .from('users')
        .update({
          subscription: 'free',
          subscription_ends_at: null,
          subscription_approved_at: null,
        })
        .in(
          'id',
          expiredUsers.map(u => u.id)
        );

      if (updateError) throw updateError;
    }
  } catch (err) {
    console.error('Error checking expired subscriptions:', err);
  }
};

// Get subscription info
export const getUserSubscriptionInfo = async (userId: string) => {
  try {
    const { data, error } = await supabase
      .from('users')
      .select('subscription, subscription_ends_at, subscription_approved_at')
      .eq('id', userId)
      .single();

    if (error) return null;

    const now = new Date();
    const endsAt = data?.subscription_ends_at ? new Date(data.subscription_ends_at) : null;
    const normalizedPlan = normalizeSubscriptionPlan(data?.subscription);
    const isExpired = endsAt && endsAt < now;

    return {
      plan: normalizedPlan,
      endsAt,
      isExpired: isExpired || false,
      approvedAt: data?.subscription_approved_at,
      limits: SUBSCRIPTION_PLANS[normalizedPlan]?.limits || {},
    };
  } catch (err) {
    console.error('Error getting subscription info:', err);
    return null;
  }
};

// Check if feature is available based on subscription
export const canUseFeature = async (userId: string, feature: keyof SubscriptionPlan['limits']): Promise<boolean> => {
  try {
    const subInfo = await getUserSubscriptionInfo(userId);
    if (!subInfo) return false;

    // Check if subscription is expired
    if (subInfo.isExpired) {
      return feature in SUBSCRIPTION_PLANS['free'].limits;
    }

    const limits = subInfo.limits as Record<string, unknown>;
    const limit = limits[feature];

    // If limit is undefined or 0, feature is not available
    if (limit === undefined || limit === 0) return false;
    if (limit === false) return false;

    return true;
  } catch (err) {
    console.error('Error checking feature availability:', err);
    return false;
  }
};

export const setUserSubscriptionByAdmin = async (
  targetUserId: string,
  plan: SubscriptionTier,
  adminId: string,
  durationDays?: number
): Promise<boolean> => {
  try {
    const admin = await isUserAdmin(adminId);
    if (!admin) throw new Error('Only admins can change subscriptions');

    const normalizedPlan = normalizeSubscriptionPlan(plan);
    const now = new Date();
    const endsAt = normalizedPlan === 'free'
      ? null
      : new Date(now.getTime() + (durationDays ?? SUBSCRIPTION_PLANS[normalizedPlan].duration) * 24 * 60 * 60 * 1000);

    const { error: userUpdateError } = await supabase
      .from('users')
      .update({
        subscription: normalizedPlan,
        subscription_approved_at: now.toISOString(),
        subscription_approved_by: adminId,
        subscription_ends_at: endsAt?.toISOString() ?? null,
      })
      .eq('id', targetUserId);

    if (userUpdateError) throw userUpdateError;

    const appSubPayload = normalizedPlan === 'free'
      ? {
          user_id: targetUserId,
          plan: 'free' as const,
          status: 'active' as const,
          payment_method: 'admin_override',
          current_period_start: now.toISOString(),
          current_period_end: null,
          updated_at: now.toISOString(),
        }
      : {
          user_id: targetUserId,
          plan: normalizedPlan,
          status: 'active' as const,
          payment_method: 'admin_override',
          current_period_start: now.toISOString(),
          current_period_end: endsAt?.toISOString() ?? null,
          updated_at: now.toISOString(),
        };

    // Try upsert first (works when user_id has a unique constraint).
    const { error: upsertError } = await supabase
      .from('app_subscriptions')
      .upsert(appSubPayload, { onConflict: 'user_id' });

    // Fallback for schemas without a unique constraint on user_id.
    if (upsertError) {
      const isMissingConflictTarget =
        (upsertError as { code?: string })?.code === '42P10' ||
        /no unique|conflict/i.test(upsertError.message || '');

      if (!isMissingConflictTarget) throw upsertError;

      const { error: deactivateError } = await supabase
        .from('app_subscriptions')
        .update({ status: 'inactive', updated_at: now.toISOString() })
        .eq('user_id', targetUserId)
        .in('status', ['active', 'pending']);
      if (deactivateError) throw deactivateError;

      const { error: insertError } = await supabase
        .from('app_subscriptions')
        .insert(appSubPayload);
      if (insertError) throw insertError;
    }

    return true;
  } catch (err) {
    console.error('Error setting user subscription:', err);
    return false;
  }
};

// Manage payment
export const recordPayment = async (
  userId: string,
  amount: number,
  method: 'card' | 'mobile_money' | 'mukuru',
  description: string
): Promise<string | null> => {
  try {
    const { data, error } = await supabase
      .from('payments')
      .insert([
        {
          user_id: userId,
          amount,
          payment_method: method,
          description,
          status: 'pending',
        },
      ])
      .select('id');

    if (error) throw error;
    return data?.[0]?.id || null;
  } catch (err) {
    console.error('Error recording payment:', err);
    return null;
  }
};

// Get all pending subscription requests
export const getPendingSubscriptionRequests = async () => {
  try {
    const { data, error } = await supabase
      .from('subscription_requests')
      .select('*, users:user_id(*)')
      .eq('status', 'pending')
      .order('created_at', { ascending: false });

    if (error) throw error;
    return data || [];
  } catch (err) {
    console.error('Error getting pending requests:', err);
    return [];
  }
};

// Get all users
export const getAllUsers = async () => {
  try {
    const { data, error } = await supabase
      .from('users')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) throw error;
    return data || [];
  } catch (err) {
    console.error('Error getting users:', err);
    return [];
  }
};

// Get all stores
export const getAllStores = async () => {
  try {
    const { data, error } = await supabase
      .from('stores')
      .select('*, users:user_id(*)')
      .order('created_at', { ascending: false });

    if (error) throw error;
    return data || [];
  } catch (err) {
    console.error('Error getting stores:', err);
    return [];
  }
};

// Get all tv channels
export const getAllTVChannels = async () => {
  try {
    const { data, error } = await supabase
      .from('tv_channels')
      .select('*, users:user_id(*)')
      .order('created_at', { ascending: false });

    if (error) throw error;
    return data || [];
  } catch (err) {
    console.error('Error getting TV channels:', err);
    return [];
  }
};

export const getAllInteractiveServiceRooms = async (adminId: string) => {
  try {
    const admin = await isUserAdmin(adminId);
    if (!admin) throw new Error('Only platform admins can view rooms.');

    const { data, error } = await supabase
      .from('interactive_service_rooms')
      .select('id, room_code, title, host_name, host_email, is_active, is_permanent, participant_count, created_at')
      .order('created_at', { ascending: false });

    if (error) throw error;
    return data || [];
  } catch (err) {
    console.error('Error getting interactive service rooms:', err);
    throw err;
  }
};

const deleteAdminRecord = async (
  functionName: string,
  parameterName: string,
  recordId: string,
  adminId: string,
  entityName: string
): Promise<{ success: boolean; message: string }> => {
  try {
    const admin = await isUserAdmin(adminId);
    if (!admin) return { success: false, message: 'Only platform admins can delete records.' };

    const { data, error } = await supabase.rpc(functionName, { [parameterName]: recordId });
    if (error) throw error;
    if (data !== true) return { success: false, message: `${entityName} was not found or was already deleted.` };
    return { success: true, message: `${entityName} deleted.` };
  } catch (err) {
    console.error(`Error deleting ${entityName.toLowerCase()}:`, err);
    const message = err && typeof err === 'object' && 'message' in err && typeof err.message === 'string'
      ? err.message
      : `Failed to delete ${entityName.toLowerCase()}.`;
    return { success: false, message };
  }
};

export const deleteStoreByAdmin = (storeId: string, adminId: string) =>
  deleteAdminRecord('admin_delete_store', 'p_store_id', storeId, adminId, 'Store');

export const deleteTVChannelByAdmin = (channelId: string, adminId: string) =>
  deleteAdminRecord('admin_delete_tv_channel', 'p_channel_id', channelId, adminId, 'TV channel');

export const deleteInteractiveServiceRoomByAdmin = (roomId: string, adminId: string) =>
  deleteAdminRecord('admin_delete_interactive_service_room', 'p_room_id', roomId, adminId, 'Room');

// Get all orders
export const getAllOrders = async () => {
  try {
    const { data, error } = await supabase
      .from('orders')
      .select('*, users:user_id(*), stores:store_id(*)')
      .order('created_at', { ascending: false });

    if (error) throw error;
    return data || [];
  } catch (err) {
    console.error('Error getting orders:', err);
    return [];
  }
};

// Get all payments
export const getAllPayments = async () => {
  try {
    const { data, error } = await supabase
      .from('payments')
      .select('*, users:user_id(*)')
      .order('created_at', { ascending: false });

    if (error) throw error;
    return data || [];
  } catch (err) {
    console.error('Error getting payments:', err);
    return [];
  }
};

export const adminResetUserPassword = async (
  targetUserId: string,
  newPassword: string,
  adminId: string
): Promise<{ success: boolean; message: string }> => {
  try {
    const admin = await isUserAdmin(adminId);
    if (!admin) {
      return { success: false, message: 'Only admins can reset passwords.' };
    }

    const { data, error } = await supabase.functions.invoke('admin-user-management', {
      body: {
        action: 'reset_password',
        admin_id: adminId,
        target_user_id: targetUserId,
        new_password: newPassword,
      },
    });

    if (error) {
      if (error instanceof FunctionsHttpError && error.context instanceof Response) {
        const response = error.context.clone();
        try {
          const body: unknown = await response.json();
          if (body && typeof body === 'object') {
            if ('error' in body && typeof body.error === 'string') {
              return { success: false, message: body.error };
            }
            if ('message' in body && typeof body.message === 'string') {
              return { success: false, message: body.message };
            }
          }
        } catch {
          // Some proxy and runtime errors are returned as plain text.
        }
        const responseText = await error.context.clone().text().catch(() => '');
        if (responseText.trim()) {
          return { success: false, message: responseText.trim().slice(0, 300) };
        }
        return {
          success: false,
          message: `Password reset failed (${response.status}${response.statusText ? ` ${response.statusText}` : ''}).`,
        };
      }
      return { success: false, message: error.message || 'Failed to reset password.' };
    }

    if (!data?.success) {
      return { success: false, message: data?.error || 'The password reset function did not confirm success.' };
    }

    return { success: true, message: 'Password reset successful.' };
  } catch (err: any) {
    console.error('Error resetting user password:', err);
    return { success: false, message: err?.message || 'Failed to reset password.' };
  }
};

export const adminDeleteUserAccount = async (
  targetUserId: string,
  adminId: string
): Promise<{ success: boolean; message: string }> => {
  try {
    const admin = await isUserAdmin(adminId);
    if (!admin) {
      return { success: false, message: 'Only admins can delete accounts.' };
    }

    const { data, error } = await supabase.functions.invoke('admin-user-management', {
      body: {
        action: 'delete_user',
        admin_id: adminId,
        target_user_id: targetUserId,
      },
    });

    if (error || !data?.success) {
      return { success: false, message: data?.error || error?.message || 'Failed to delete account.' };
    }

    return { success: true, message: 'Account deleted successfully.' };
  } catch (err: any) {
    console.error('Error deleting user account:', err);
    return { success: false, message: err?.message || 'Failed to delete account.' };
  }
};

// Policy Management Functions
export const getStorePolicies = async (storeId: string) => {
  try {
    const { data, error } = await supabase
      .from('store_policies')
      .select('*')
      .eq('store_id', storeId)
      .single();

    if (error && error.code !== 'PGRST116') throw error;
    return data || null;
  } catch (err) {
    console.error('Error fetching store policies:', err);
    return null;
  }
};

export const updateStorePolicies = async (
  storeId: string,
  termsOfService: string,
  refundPolicy: string,
  adminId: string
) => {
  try {
    const admin = await isUserAdmin(adminId);
    if (!admin) {
      return { success: false, message: 'Only admins can update policies.' };
    }

    const existingPolicies = await getStorePolicies(storeId);

    if (existingPolicies) {
      const { error } = await supabase
        .from('store_policies')
        .update({
          terms_of_service: termsOfService,
          refund_policy: refundPolicy,
          updated_by: adminId,
          updated_at: new Date().toISOString(),
        })
        .eq('id', existingPolicies.id);

      if (error) throw error;
    } else {
      const { error } = await supabase
        .from('store_policies')
        .insert({
          store_id: storeId,
          terms_of_service: termsOfService,
          refund_policy: refundPolicy,
          updated_by: adminId,
        });

      if (error) throw error;
    }

    return { success: true, message: 'Policies updated successfully.' };
  } catch (err: any) {
    console.error('Error updating policies:', err);
    return { success: false, message: err?.message || 'Failed to update policies.' };
  }
};

export const getSystemPolicies = async () => {
  try {
    const { data, error } = await supabase
      .from('system_policies')
      .select('*');

    if (error) throw error;

    const policies: Record<string, string> = {};
    data?.forEach((policy: any) => {
      policies[policy.policy_type] = policy.content;
    });

    return policies;
  } catch (err) {
    console.error('Error fetching system policies:', err);
    return {};
  }
};

export const getPrivacyPolicy = async () => {
  const policies = await getSystemPolicies();
  return policies.privacy_policy || null;
};

export const updatePrivacyPolicy = async (content: string, adminId: string) => {
  return updateSystemPolicy('privacy_policy', content, adminId);
};

export const updateSystemPolicy = async (
  policyType: string,
  content: string,
  adminId: string
) => {
  try {
    const admin = await isUserAdmin(adminId);
    if (!admin) {
      return { success: false, message: 'Only admins can update system policies.' };
    }

    const { data: existing } = await supabase
      .from('system_policies')
      .select('id')
      .eq('policy_type', policyType)
      .single();

    if (existing) {
      const { error } = await supabase
        .from('system_policies')
        .update({
          content,
          updated_by: adminId,
          updated_at: new Date().toISOString(),
        })
        .eq('id', existing.id);

      if (error) throw error;
    } else {
      const { error } = await supabase
        .from('system_policies')
        .insert({
          policy_type: policyType,
          content,
          updated_by: adminId,
        });

      if (error) throw error;
    }

    return { success: true, message: 'System policy updated successfully.' };
  } catch (err: any) {
    console.error('Error updating system policy:', err);
    return { success: false, message: err?.message || 'Failed to update policy.' };
  }
};

// Get store details with orders and inventory
export const getStoreDetails = async (storeId: string) => {
  try {
    // Fetch store info
    const { data: store, error: storeError } = await supabase
      .from('stores')
      .select('*')
      .eq('id', storeId)
      .single();

    if (storeError) throw storeError;

    // Fetch orders
    const { data: orders, error: ordersError } = await supabase
      .from('orders')
      .select('*')
      .eq('store_id', storeId);

    if (ordersError) throw ordersError;

    // Fetch products for inventory
    const { data: products, error: productsError } = await supabase
      .from('ecom_products')
      .select('*')
      .eq('store_id', storeId);

    if (productsError) throw productsError;

    // Calculate statistics
    const totalRevenue = orders?.reduce((sum, order) => sum + (order.total_amount || 0), 0) || 0;
    const pendingOrders = orders?.filter(o => o.status === 'pending').length || 0;
    const completedOrders = orders?.filter(o => o.status === 'completed').length || 0;
    const totalInventory = products?.reduce((sum, p) => sum + (p.quantity || 0), 0) || 0;

    return {
      store,
      orders: orders || [],
      products: products || [],
      statistics: {
        totalRevenue,
        pendingOrders,
        completedOrders,
        totalOrders: orders?.length || 0,
        totalInventory,
      },
    };
  } catch (err) {
    console.error('Error fetching store details:', err);
    return null;
  }
};

// Update store currency
export const updateStoreCurrency = async (storeId: string, currency: string, adminId: string) => {
  try {
    const admin = await isUserAdmin(adminId);
    if (!admin) {
      return { success: false, message: 'Only admins can update store settings.' };
    }

    // Normalize the currency code (handles legacy codes like ZR → ZAR, EURO → EUR)
    const normalizedCurrency = normalizeCurrencyCode(currency);
    
    // Validate against canonical currency list
    if (!CURRENCIES.find(c => c.code === normalizedCurrency)) {
      return { success: false, message: 'Invalid currency.' };
    }

    // Get current store currency to determine conversion path
    const { data: store } = await supabase
      .from('stores')
      .select('currency')
      .eq('id', storeId)
      .single();

    const currentCurrency = store?.currency || 'USD';
    const needsConversion = normalizedCurrency !== normalizeCurrencyCode(currentCurrency);

    // If currency is changing, convert all product prices
    if (needsConversion) {
      const { data: products } = await supabase
        .from('ecom_products')
        .select('id, price, variants:ecom_product_variants(id, price)')
        .eq('store_id', storeId);

      if (products && products.length > 0) {
        // Convert product prices
        for (const product of products) {
          const convertedPrice = convertMinorUnits(product.price, currentCurrency, normalizedCurrency);
          await supabase
            .from('ecom_products')
            .update({ price: convertedPrice })
            .eq('id', product.id);

          // Convert variant prices
          if (product.variants && product.variants.length > 0) {
            for (const variant of product.variants) {
              const convertedVariantPrice = convertMinorUnits(variant.price, currentCurrency, normalizedCurrency);
              await supabase
                .from('ecom_product_variants')
                .update({ price: convertedVariantPrice })
                .eq('id', variant.id);
            }
          }
        }
      }
    }

    // Update store currency
    const { error } = await supabase
      .from('stores')
      .update({ currency: normalizedCurrency })
      .eq('id', storeId);

    if (error) throw error;

    return { success: true, message: 'Currency updated successfully.' };
  } catch (err: any) {
    console.error('Error updating currency:', err);
    return { success: false, message: err?.message || 'Failed to update currency.' };
  }
};
