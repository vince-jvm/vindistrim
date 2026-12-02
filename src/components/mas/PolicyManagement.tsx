import React, { useState, useEffect } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/lib/supabase';
import {
  updateStorePolicies,
  getStorePolicies,
  updateSystemPolicy,
  getSystemPolicies,
} from '@/lib/adminService';
import { ChevronDown, ChevronUp, Save, AlertCircle } from 'lucide-react';
import { toast } from '@/components/ui/use-toast';

interface PolicyManagementProps {
  storeId?: string;
  storeName?: string;
  isAdmin?: boolean;
}

export const PolicyManagement: React.FC<PolicyManagementProps> = ({ storeId, storeName, isAdmin }) => {
  const { user } = useAuth();
  const [policies, setPolicies] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [expandedPolicy, setExpandedPolicy] = useState<'terms' | 'refund' | null>(null);
  const [editMode, setEditMode] = useState(false);
  const [termsOfService, setTermsOfService] = useState('');
  const [refundPolicy, setRefundPolicy] = useState('');

  useEffect(() => {
    if (storeId) {
      loadPolicies();
    }
  }, [storeId]);

  const loadPolicies = async () => {
    if (!storeId) return;
    setLoading(true);
    try {
      const data = await getStorePolicies(storeId);
      setPolicies(data);
      if (data) {
        setTermsOfService(data.terms_of_service || '');
        setRefundPolicy(data.refund_policy || '');
      }
    } catch (err) {
      console.error('Error loading policies:', err);
      toast({ title: 'Error', description: 'Failed to load policies', variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    if (!storeId || !user?.id || !isAdmin) return;

    setLoading(true);
    try {
      const result = await updateStorePolicies(storeId, termsOfService, refundPolicy, user.id);
      if (result.success) {
        toast({ title: 'Success', description: 'Policies updated successfully' });
        setPolicies({ terms_of_service: termsOfService, refund_policy: refundPolicy });
        setEditMode(false);
      } else {
        toast({ title: 'Error', description: result.message, variant: 'destructive' });
      }
    } catch (err: any) {
      toast({ title: 'Error', description: err?.message || 'Failed to save policies', variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Terms of Service */}
      <div className="bg-gray-800/50 border border-gray-700 rounded-lg overflow-hidden">
        <button
          onClick={() => setExpandedPolicy(expandedPolicy === 'terms' ? null : 'terms')}
          className="w-full px-6 py-4 flex items-center justify-between hover:bg-gray-700/50 transition-colors"
        >
          <div className="flex items-center gap-3">
            <span className="text-white font-semibold">Terms of Service</span>
            {!expandedPolicy && policies?.terms_of_service && (
              <span className="text-xs bg-green-500/20 text-green-400 px-2 py-1 rounded">Configured</span>
            )}
          </div>
          {expandedPolicy === 'terms' ? (
            <ChevronUp className="w-5 h-5 text-gray-400" />
          ) : (
            <ChevronDown className="w-5 h-5 text-gray-400" />
          )}
        </button>

        {expandedPolicy === 'terms' && (
          <div className="border-t border-gray-700 px-6 py-4 space-y-3">
            {editMode ? (
              <>
                <textarea
                  value={termsOfService}
                  onChange={(e) => setTermsOfService(e.target.value)}
                  placeholder="Enter Terms of Service..."
                  className="w-full h-64 p-3 bg-gray-700 rounded border border-gray-600 text-white placeholder-gray-400 focus:border-cyan-500 focus:outline-none"
                />
                <div className="flex gap-2 justify-end">
                  <button
                    onClick={() => {
                      setEditMode(false);
                      setTermsOfService(policies?.terms_of_service || '');
                    }}
                    className="px-4 py-2 rounded bg-gray-700 text-gray-300 hover:bg-gray-600 transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleSave}
                    disabled={loading}
                    className="px-4 py-2 rounded bg-cyan-500 text-white hover:bg-cyan-600 disabled:opacity-50 transition-colors flex items-center gap-2"
                  >
                    <Save className="w-4 h-4" /> Save
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="max-h-64 overflow-y-auto p-3 bg-gray-700/30 rounded border border-gray-700 text-gray-300 text-sm whitespace-pre-wrap">
                  {termsOfService || 'No Terms of Service configured yet.'}
                </div>
                {isAdmin && (
                  <button
                    onClick={() => setEditMode(true)}
                    className="px-4 py-2 rounded bg-blue-500/20 text-blue-400 hover:bg-blue-500/30 transition-colors"
                  >
                    Edit
                  </button>
                )}
              </>
            )}
          </div>
        )}
      </div>

      {/* Refund Policy */}
      <div className="bg-gray-800/50 border border-gray-700 rounded-lg overflow-hidden">
        <button
          onClick={() => setExpandedPolicy(expandedPolicy === 'refund' ? null : 'refund')}
          className="w-full px-6 py-4 flex items-center justify-between hover:bg-gray-700/50 transition-colors"
        >
          <div className="flex items-center gap-3">
            <span className="text-white font-semibold">Refund Policy</span>
            {!expandedPolicy && policies?.refund_policy && (
              <span className="text-xs bg-green-500/20 text-green-400 px-2 py-1 rounded">Configured</span>
            )}
          </div>
          {expandedPolicy === 'refund' ? (
            <ChevronUp className="w-5 h-5 text-gray-400" />
          ) : (
            <ChevronDown className="w-5 h-5 text-gray-400" />
          )}
        </button>

        {expandedPolicy === 'refund' && (
          <div className="border-t border-gray-700 px-6 py-4 space-y-3">
            {editMode ? (
              <>
                <textarea
                  value={refundPolicy}
                  onChange={(e) => setRefundPolicy(e.target.value)}
                  placeholder="Enter Refund Policy..."
                  className="w-full h-64 p-3 bg-gray-700 rounded border border-gray-600 text-white placeholder-gray-400 focus:border-cyan-500 focus:outline-none"
                />
                <div className="flex gap-2 justify-end">
                  <button
                    onClick={() => {
                      setEditMode(false);
                      setRefundPolicy(policies?.refund_policy || '');
                    }}
                    className="px-4 py-2 rounded bg-gray-700 text-gray-300 hover:bg-gray-600 transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleSave}
                    disabled={loading}
                    className="px-4 py-2 rounded bg-cyan-500 text-white hover:bg-cyan-600 disabled:opacity-50 transition-colors flex items-center gap-2"
                  >
                    <Save className="w-4 h-4" /> Save
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="max-h-64 overflow-y-auto p-3 bg-gray-700/30 rounded border border-gray-700 text-gray-300 text-sm whitespace-pre-wrap">
                  {refundPolicy || 'No Refund Policy configured yet.'}
                </div>
                {isAdmin && (
                  <button
                    onClick={() => setEditMode(true)}
                    className="px-4 py-2 rounded bg-blue-500/20 text-blue-400 hover:bg-blue-500/30 transition-colors"
                  >
                    Edit
                  </button>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default PolicyManagement;
