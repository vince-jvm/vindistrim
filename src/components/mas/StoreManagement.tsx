import React, { useState, useEffect } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import {
  getStoreDetails,
  updateStoreCurrency,
  isUserAdmin,
} from '@/lib/adminService';
import { CURRENCIES, normalizeCurrencyCode } from '@/lib/currency';
import PolicyManagement from './PolicyManagement';
import {
  ChevronDown, ChevronUp, TrendingUp, Package, Truck,
  ShoppingBag, DollarSign, Edit2, Check, X, Trash2,
} from 'lucide-react';
import { toast } from '@/components/ui/use-toast';

interface StoreManagementProps {
  stores: any[];
  isAdmin: boolean;
  canDelete: boolean;
  onDeleteStore: (storeId: string, storeName: string) => void;
  deletingStoreFor: string | null;
}

export const StoreManagement: React.FC<StoreManagementProps> = ({ stores, isAdmin, canDelete, onDeleteStore, deletingStoreFor }) => {
  const { user } = useAuth();
  const [expandedStore, setExpandedStore] = useState<string | null>(null);
  const [storeDetails, setStoreDetails] = useState<Record<string, any>>({});
  const [loadingStore, setLoadingStore] = useState<string | null>(null);
  const [editingCurrency, setEditingCurrency] = useState<string | null>(null);
  const [selectedCurrency, setSelectedCurrency] = useState('USD');

  const handleExpandStore = async (storeId: string) => {
    if (expandedStore === storeId) {
      setExpandedStore(null);
      return;
    }

    setExpandedStore(storeId);
    if (storeDetails[storeId]) return; // Already loaded

    setLoadingStore(storeId);
    try {
      const details = await getStoreDetails(storeId);
      if (details) {
        setStoreDetails((prev) => ({
          ...prev,
          [storeId]: details,
        }));
        setSelectedCurrency(normalizeCurrencyCode(details.store.currency || 'USD'));
      }
    } catch (err) {
      console.error('Error loading store details:', err);
      toast({ title: 'Error', description: 'Failed to load store details', variant: 'destructive' });
    } finally {
      setLoadingStore(null);
    }
  };

  const handleUpdateCurrency = async (storeId: string) => {
    if (!user?.id || !isAdmin) return;

    try {
      const normalizedCurrency = normalizeCurrencyCode(selectedCurrency);
      const result = await updateStoreCurrency(storeId, normalizedCurrency, user.id);
      if (result.success) {
        toast({ title: 'Success', description: 'Currency updated successfully' });
        setEditingCurrency(null);
        // Update local state
        setStoreDetails((prev) => ({
          ...prev,
          [storeId]: {
            ...prev[storeId],
            store: { ...prev[storeId].store, currency: normalizedCurrency },
          },
        }));
      } else {
        toast({ title: 'Error', description: result.message, variant: 'destructive' });
      }
    } catch (err: any) {
      toast({ title: 'Error', description: err?.message || 'Failed to update currency', variant: 'destructive' });
    }
  };

  return (
    <div className="space-y-4">
      {stores.map((store) => {
        const details = storeDetails[store.id];
        const isExpanded = expandedStore === store.id;

        return (
          <div key={store.id} className="bg-gray-800/30 border border-gray-700 rounded-lg overflow-hidden">
            {/* Store Header */}
            <div className="flex items-center gap-3 px-4 py-3 hover:bg-gray-700/30 sm:px-6">
              <button
                type="button"
                aria-expanded={isExpanded}
                onClick={() => handleExpandStore(store.id)}
                className="flex min-w-0 flex-1 items-center justify-between gap-3 text-left"
              >
                <div className="flex min-w-0 flex-1 items-center gap-4">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-white">{store.name}</p>
                    <p className="truncate text-sm text-gray-400">{store.email || 'No email'}</p>
                  </div>
                  <span className={`ml-auto shrink-0 rounded px-3 py-1 text-xs font-semibold ${
                    store.is_active ? 'bg-green-500/20 text-green-400' : 'bg-gray-700/50 text-gray-400'
                  }`}>
                    {store.is_active ? 'Active' : 'Inactive'}
                  </span>
                </div>
                {isExpanded ? (
                  <ChevronUp className="h-5 w-5 shrink-0 text-gray-400" />
                ) : (
                  <ChevronDown className="h-5 w-5 shrink-0 text-gray-400" />
                )}
              </button>
              {canDelete && (
                <button
                  type="button"
                  onClick={() => onDeleteStore(store.id, store.name)}
                  disabled={deletingStoreFor === store.id}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded bg-red-500/15 px-2.5 py-2 text-xs font-medium text-red-300 transition-colors hover:bg-red-500/25 disabled:opacity-50 sm:px-3"
                >
                  <Trash2 className="h-4 w-4" />
                  <span className="hidden sm:inline">{deletingStoreFor === store.id ? 'Deleting...' : 'Delete'}</span>
                </button>
              )}
            </div>

            {/* Store Details */}
            {isExpanded && (
              <div className="border-t border-gray-700 px-6 py-4 space-y-6">
                {loadingStore === store.id ? (
                  <div className="text-center py-8">
                    <p className="text-gray-400">Loading store details...</p>
                  </div>
                ) : details ? (
                  <>
                    {/* Statistics */}
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                      <div className="bg-gray-700/50 rounded-lg p-4">
                        <div className="flex items-center gap-2 mb-2">
                          <DollarSign className="w-4 h-4 text-amber-400" />
                          <p className="text-xs text-gray-400">Total Revenue</p>
                        </div>
                        <p className="text-2xl font-bold text-white">
                          {store.currency || 'USD'} {details.statistics.totalRevenue.toFixed(2)}
                        </p>
                      </div>

                      <div className="bg-gray-700/50 rounded-lg p-4">
                        <div className="flex items-center gap-2 mb-2">
                          <ShoppingBag className="w-4 h-4 text-blue-400" />
                          <p className="text-xs text-gray-400">Total Orders</p>
                        </div>
                        <p className="text-2xl font-bold text-white">{details.statistics.totalOrders}</p>
                      </div>

                      <div className="bg-gray-700/50 rounded-lg p-4">
                        <div className="flex items-center gap-2 mb-2">
                          <Truck className="w-4 h-4 text-orange-400" />
                          <p className="text-xs text-gray-400">Pending Deliveries</p>
                        </div>
                        <p className="text-2xl font-bold text-white">{details.statistics.pendingOrders}</p>
                      </div>

                      <div className="bg-gray-700/50 rounded-lg p-4">
                        <div className="flex items-center gap-2 mb-2">
                          <Package className="w-4 h-4 text-purple-400" />
                          <p className="text-xs text-gray-400">Inventory Items</p>
                        </div>
                        <p className="text-2xl font-bold text-white">{details.statistics.totalInventory}</p>
                      </div>
                    </div>

                    {/* Currency Setting */}
                    <div className="bg-gray-700/30 border border-gray-600 rounded-lg p-4">
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="text-white font-semibold mb-1">Store Currency</p>
                          <p className="text-sm text-gray-400">Current: {details.store.currency || 'USD'}</p>
                        </div>
                        {editingCurrency === store.id ? (
                          <div className="flex items-center gap-2">
                            <select
                              value={selectedCurrency}
                              onChange={(e) => setSelectedCurrency(normalizeCurrencyCode(e.target.value))}
                              className="px-3 py-2 bg-gray-700 border border-gray-600 rounded text-white text-sm"
                            >
                              {CURRENCIES.map((curr) => (
                                <option key={curr.code} value={curr.code}>
                                  {curr.code}
                                </option>
                              ))}
                            </select>
                            <button
                              onClick={() => handleUpdateCurrency(store.id)}
                              className="p-2 rounded bg-green-500/20 text-green-400 hover:bg-green-500/30 transition-colors"
                            >
                              <Check className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => setEditingCurrency(null)}
                              className="p-2 rounded bg-gray-600 text-gray-300 hover:bg-gray-500 transition-colors"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        ) : (
                          <button
                            onClick={() => setEditingCurrency(store.id)}
                            className="flex items-center gap-2 px-3 py-2 rounded bg-blue-500/20 text-blue-400 hover:bg-blue-500/30 transition-colors"
                          >
                            <Edit2 className="w-4 h-4" /> Edit
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Recent Orders */}
                    <div>
                      <h4 className="text-white font-semibold mb-3">Recent Orders</h4>
                      {details.orders.length > 0 ? (
                        <div className="space-y-2 max-h-48 overflow-y-auto">
                          {details.orders.slice(0, 5).map((order) => (
                            <div key={order.id} className="flex items-center justify-between p-3 bg-gray-700/30 rounded">
                              <div>
                                <p className="text-white text-sm font-mono">{order.id.slice(0, 8)}</p>
                                <p className="text-xs text-gray-400">{new Date(order.created_at).toLocaleDateString()}</p>
                              </div>
                              <div className="text-right">
                                <p className="text-white font-semibold">{store.currency || 'USD'} {order.total_amount?.toFixed(2)}</p>
                                <span className={`text-xs ${
                                  order.status === 'completed' ? 'text-green-400' :
                                  order.status === 'pending' ? 'text-yellow-400' : 'text-gray-400'
                                }`}>
                                  {order.status}
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-gray-400 text-sm">No orders yet</p>
                      )}
                    </div>

                    {/* Inventory */}
                    <div>
                      <h4 className="text-white font-semibold mb-3">Inventory</h4>
                      {details.products.length > 0 ? (
                        <div className="space-y-2 max-h-48 overflow-y-auto">
                          {details.products.slice(0, 5).map((product) => (
                            <div key={product.id} className="flex items-center justify-between p-3 bg-gray-700/30 rounded">
                              <div className="flex-1">
                                <p className="text-white text-sm font-medium">{product.name || 'Unnamed Product'}</p>
                                <p className="text-xs text-gray-400">SKU: {product.sku || 'N/A'}</p>
                              </div>
                              <div className="text-right">
                                <p className="text-white font-semibold">{product.quantity || 0} units</p>
                                <p className="text-xs text-gray-400">{store.currency || 'USD'} {product.price?.toFixed(2)}</p>
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-gray-400 text-sm">No products in inventory</p>
                      )}
                    </div>

                    {/* Policies */}
                    <div>
                      <h4 className="text-white font-semibold mb-3">Store Policies</h4>
                      {isAdmin && (
                        <PolicyManagement storeId={store.id} storeName={store.name} isAdmin={isAdmin} />
                      )}
                    </div>
                  </>
                ) : (
                  <div className="text-center py-8">
                    <p className="text-gray-400">Failed to load store details</p>
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })}

      {stores.length === 0 && (
        <div className="text-center py-12">
          <ShoppingBag className="w-16 h-16 text-gray-600 mx-auto mb-4" />
          <p className="text-gray-400">No stores found</p>
        </div>
      )}
    </div>
  );
};

export default StoreManagement;
