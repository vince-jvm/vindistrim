import React, { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { DollarSign, Loader2, AlertCircle, CheckCircle2, Calendar, TrendingUp, CreditCard, History } from 'lucide-react';

interface SchoolFee {
  id: string;
  term: string;
  amount_due: number;
  due_date: string;
  academic_year: number;
}

interface ChildAssociation {
  child_id: string;
  child_name: string;
  school_name: string;
  balance: number;
}

interface FeePayment {
  id: string;
  amount_paid: number;
  payment_date: string;
  payment_method: string;
  status: string;
  transaction_id?: string;
  child_name: string;
  term: string;
}

interface SchoolPaymentDetails {
  bank_name: string;
  account_holder_name: string;
  account_number: string;
  payment_instruction: string;
  mobile_money_number: string;
}

export default function SchoolFeePayment() {
  const { profile, school } = useAuth();
  const [children, setChildren] = useState<ChildAssociation[]>([]);
  const [selectedChild, setSelectedChild] = useState<string | null>(null);
  const [fees, setFees] = useState<SchoolFee[]>([]);
  const [payments, setPayments] = useState<FeePayment[]>([]);
  const [loading, setLoading] = useState(true);
  const [paymentLoading, setPaymentLoading] = useState(false);
  const [showPaymentForm, setShowPaymentForm] = useState(false);
  const [activeTab, setActiveTab] = useState<'fees' | 'history'>('fees');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [schoolPaymentDetails, setSchoolPaymentDetails] = useState<SchoolPaymentDetails>({
    bank_name: '',
    account_holder_name: '',
    account_number: '',
    payment_instruction: '',
    mobile_money_number: '',
  });
  const [paymentDetailsForm, setPaymentDetailsForm] = useState<SchoolPaymentDetails>({
    bank_name: '',
    account_holder_name: '',
    account_number: '',
    payment_instruction: '',
    mobile_money_number: '',
  });
  const [paymentDetailsEditing, setPaymentDetailsEditing] = useState(false);
  const [paymentDetailsLoading, setPaymentDetailsLoading] = useState(false);
  const [pendingPayments, setPendingPayments] = useState<FeePayment[]>([]);
  const [pendingPaymentsLoading, setPendingPaymentsLoading] = useState(false);
  const [confirmingPaymentId, setConfirmingPaymentId] = useState<string | null>(null);

  const [formData, setFormData] = useState({
    selectedFee: '',
    amount: '',
    paymentMethod: 'bank_transfer',
    transactionId: '',
    reference: '',
  });

  const paymentMethods = ['bank_transfer', 'mobile_money', 'card', 'cash', 'cheque'];

  const loadSchoolPaymentDetails = async (schoolId?: string | null) => {
    if (!schoolId) return;

    try {
      setPaymentDetailsLoading(true);
      const { data, error } = await supabase
        .from('schools')
        .select('payment_details')
        .eq('id', schoolId)
        .maybeSingle();

      if (error) throw error;

      const paymentDetails = (data?.payment_details || {}) as Record<string, any>;
      const nextDetails: SchoolPaymentDetails = {
        bank_name: paymentDetails.bank_name || paymentDetails.bankName || '',
        account_holder_name: paymentDetails.account_holder_name || paymentDetails.accountHolderName || '',
        account_number: paymentDetails.account_number || paymentDetails.accountNumber || '',
        payment_instruction: paymentDetails.payment_instruction || paymentDetails.paymentInstruction || '',
        mobile_money_number: paymentDetails.mobile_money_number || paymentDetails.mobileMoneyNumber || '',
      };

      setSchoolPaymentDetails(nextDetails);
      setPaymentDetailsForm(nextDetails);
    } catch (err) {
      console.error('Error loading school payment details:', err);
    } finally {
      setPaymentDetailsLoading(false);
    }
  };

  const loadPendingPayments = async () => {
    const schoolId = school?.id || profile?.school_id;
    if (!schoolId || profile?.role !== 'admin') return;

    try {
      setPendingPaymentsLoading(true);
      const { data, error } = await supabase
        .from('student_fee_payments')
        .select('id, amount_paid, payment_date, payment_method, status, transaction_id, payment_reference, student_id, parent_id, school_fee_id, school_fees(term)')
        .eq('school_id', schoolId)
        .in('status', ['pending', 'completed'])
        .order('payment_date', { ascending: false });

      if (error) throw error;

      const formattedPending = (data || []).map((payment: any) => ({
        id: payment.id,
        amount_paid: payment.amount_paid,
        payment_date: payment.payment_date,
        payment_method: payment.payment_method,
        status: payment.status,
        transaction_id: payment.transaction_id,
        child_name: payment.student_id || 'Student',
        term: payment.school_fees?.term || 'Unknown',
      }));

      setPendingPayments(formattedPending);
    } catch (err) {
      console.error('Error loading pending payments:', err);
    } finally {
      setPendingPaymentsLoading(false);
    }
  };

  useEffect(() => {
    if (profile?.id && profile.role === 'parent') {
      loadChildren();
    }
  }, [profile?.id, profile?.role]);

  useEffect(() => {
    const schoolId = school?.id || profile?.school_id;
    if (selectedChild && schoolId) {
      loadFeesAndPayments();
    }
  }, [selectedChild, school?.id, profile?.school_id]);

  useEffect(() => {
    const schoolId = school?.id || profile?.school_id;
    if (schoolId) {
      loadSchoolPaymentDetails(schoolId);
    }
  }, [school?.id, profile?.school_id]);

  useEffect(() => {
    if (profile?.role === 'admin') {
      loadPendingPayments();
    }
  }, [profile?.role, school?.id, profile?.school_id]);

  useEffect(() => {
    if (!profile?.id || profile.role !== 'parent' || !selectedChild) return;

    const schoolId = school?.id || profile.school_id;
    if (!schoolId) return;

    const channel = supabase.channel(`school-fee-payments-${selectedChild}`);
    channel.on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'student_fee_payments' },
      (payload) => {
        const changedRow = payload.new as any;
        if (payload.eventType === 'DELETE') {
          return;
        }

        if (changedRow && (changedRow.student_id === selectedChild || changedRow.parent_id === profile.id)) {
          loadFeesAndPayments();
          loadPendingPayments();
        }
      }
    ).subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [profile?.id, profile?.role, selectedChild, school?.id, profile?.school_id]);

  const loadChildren = async () => {
    if (!profile?.id) return;

    try {
      setLoading(true);

      // Get child associations (you may need to adjust based on your schema)
      // This queries profiles where parent_id = current user
      const { data: childProfiles, error: childError } = await supabase
        .from('profiles')
        .select('id, full_name, school_name, school_id')
        .eq('parent_id', profile.id)
        .eq('role', 'student');

      if (childError) throw childError;

      // If no direct child associations, check if user can see their own children via another method
      if (!childProfiles || childProfiles.length === 0) {
        // Try alternative: get from class_enrollments if available
        const { data: enrolledClasses, error: enrollError } = await supabase
          .from('class_enrollments')
          .select('profile_id')
          .eq('parent_id', profile.id);

        if (!enrollError && enrolledClasses && enrolledClasses.length > 0) {
          const childIds = enrolledClasses.map((e) => e.profile_id);
          const { data: profiles, error: profileError } = await supabase
            .from('profiles')
            .select('id, full_name, school_name, school_id')
            .in('id', childIds);

          if (!profileError && profiles) {
            const childList: ChildAssociation[] = profiles.map((p) => ({
              child_id: p.id,
              child_name: p.full_name,
              school_name: p.school_name,
              balance: 0, // Will be calculated from fees
            }));
            setChildren(childList);
            if (childList.length > 0) {
              setSelectedChild(childList[0].child_id);
            }
          }
        }
      } else {
        const childList: ChildAssociation[] = (childProfiles || []).map((p) => ({
          child_id: p.id,
          child_name: p.full_name,
          school_name: p.school_name,
          balance: 0,
        }));
        setChildren(childList);
        if (childList.length > 0) {
          setSelectedChild(childList[0].child_id);
        }
      }
    } catch (err: any) {
      console.error('Error loading children:', err);
      setError('Failed to load children information');
    } finally {
      setLoading(false);
    }
  };

  const loadFeesAndPayments = async () => {
    const schoolId = school?.id || profile?.school_id;
    if (!selectedChild || !schoolId) return;

    try {
      // Load fees for school
      const { data: schoolFees, error: feeError } = await supabase
        .from('school_fees')
        .select('*')
        .eq('school_id', schoolId)
        .eq('status', 'active')
        .order('due_date', { ascending: true });

      if (feeError) throw feeError;
      setFees(schoolFees || []);

      // Load payment history
      const { data: paymentHistory, error: paymentError } = await supabase
        .from('student_fee_payments')
        .select('id, amount_paid, payment_date, payment_method, status, transaction_id, school_fees(term)')
        .eq('student_id', selectedChild)
        .eq('parent_id', profile?.id)
        .eq('school_id', schoolId)
        .order('payment_date', { ascending: false });

      if (paymentError) throw paymentError;

      const formattedPayments: FeePayment[] = (paymentHistory || []).map((p: any) => ({
        id: p.id,
        amount_paid: p.amount_paid,
        payment_date: p.payment_date,
        payment_method: p.payment_method,
        status: p.status,
        transaction_id: p.transaction_id,
        child_name: profile?.full_name || 'You',
        term: p.school_fees?.term || 'Unknown',
      }));

      setPayments(formattedPayments);
    } catch (err: any) {
      console.error('Error loading fees:', err);
      setError('Failed to load fee information');
    }
  };

  const handlePaymentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!formData.selectedFee || !formData.amount || !selectedChild) {
      setError('Please fill in all required fields');
      return;
    }

    const amount = parseFloat(formData.amount);
    if (amount <= 0) {
      setError('Amount must be greater than 0');
      return;
    }

    setPaymentLoading(true);
    setError('');
    setSuccess('');

    try {
      // In a real app, you'd integrate with a payment processor here
      // For now, create a pending payment record
      const { error: paymentError } = await supabase
        .from('student_fee_payments')
        .insert({
          school_id: school?.id || profile?.school_id,
          school_fee_id: formData.selectedFee,
          student_id: selectedChild,
          parent_id: profile?.id,
          amount_paid: amount,
          payment_method: formData.paymentMethod,
          transaction_id: formData.transactionId || `txn_${Date.now()}`,
          payment_reference: formData.reference,
          status: 'pending', // Set to pending until payment processor confirms
        });

      if (paymentError) throw paymentError;

      setSuccess('Payment submitted successfully! The school will review it and mark it paid once confirmed.');

      // Reset form
      setFormData({
        selectedFee: '',
        amount: '',
        paymentMethod: 'bank_transfer',
        transactionId: '',
        reference: '',
      });
      setShowPaymentForm(false);

      // Reload payments
      await loadFeesAndPayments();
    } catch (err: any) {
      setError(err.message || 'Failed to process payment');
    } finally {
      setPaymentLoading(false);
    }
  };

  const handleSchoolPaymentDetailsSave = async () => {
    const schoolId = school?.id || profile?.school_id;
    if (!schoolId) return;

    try {
      setPaymentDetailsLoading(true);
      const { error } = await supabase
        .from('schools')
        .update({ payment_details: paymentDetailsForm })
        .eq('id', schoolId);

      if (error) throw error;

      setSchoolPaymentDetails(paymentDetailsForm);
      setPaymentDetailsEditing(false);
      setSuccess('School payment details updated successfully.');
    } catch (err: any) {
      setError(err.message || 'Failed to update school payment details');
    } finally {
      setPaymentDetailsLoading(false);
    }
  };

  const handleConfirmPayment = async (paymentId: string, nextStatus: 'completed' | 'failed' = 'completed') => {
    try {
      setConfirmingPaymentId(paymentId);
      const { error } = await supabase
        .from('student_fee_payments')
        .update({ status: nextStatus, updated_at: new Date().toISOString() })
        .eq('id', paymentId);

      if (error) throw error;

      setSuccess(`Payment ${nextStatus === 'completed' ? 'confirmed' : 'marked as failed'}.`);
      await loadFeesAndPayments();
      await loadPendingPayments();
    } catch (err: any) {
      setError(err.message || 'Failed to update payment status');
    } finally {
      setConfirmingPaymentId(null);
    }
  };

  const calculateBalance = (fee: SchoolFee): number => {
    const paid = payments
      .filter((p) => p.term === fee.term && p.status === 'completed')
      .reduce((sum, p) => sum + p.amount_paid, 0);

    return Math.max(0, fee.amount_due - paid);
  };

  const getStatusBadge = (status: string) => {
    const statusConfig: Record<string, { bg: string; text: string; icon: React.ReactNode }> = {
      pending: { bg: 'bg-yellow-50', text: 'text-yellow-700', icon: '⏳' },
      completed: { bg: 'bg-green-50', text: 'text-green-700', icon: '✓' },
      failed: { bg: 'bg-red-50', text: 'text-red-700', icon: '✗' },
    };

    const config = statusConfig[status] || statusConfig.pending;
    return (
      <span className={`px-2 py-1 rounded text-xs font-medium ${config.bg} ${config.text}`}>
        {config.icon} {status.charAt(0).toUpperCase() + status.slice(1)}
      </span>
    );
  };

  if (!profile || (profile.role !== 'parent' && profile.role !== 'admin')) return null;

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="w-8 h-8 animate-spin text-purple-600" />
      </div>
    );
  }

  if (profile.role === 'parent' && children.length === 0) {
    return (
      <div className="p-8 bg-gray-50 rounded-lg text-center border border-gray-200">
        <DollarSign className="w-12 h-12 text-gray-300 mx-auto mb-3" />
        <p className="text-gray-600 font-medium">No children associated with your account</p>
        <p className="text-sm text-gray-500 mt-1">Please contact the school administrator</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h2 className="text-2xl font-bold text-gray-900 flex items-center gap-3">
          <DollarSign className="w-7 h-7 text-green-600" />
          School Fees & Payments
        </h2>
        <p className="text-gray-600 mt-1">Manage school fee payments for your children</p>
      </div>

      {profile.role === 'admin' && (
        <div className="bg-white p-5 rounded-lg border border-gray-200">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-lg font-semibold text-gray-900">School payment instructions</h3>
              <p className="text-sm text-gray-600 mt-1">Parents will use these details when making school fee payments.</p>
            </div>
            <button
              type="button"
              onClick={() => setPaymentDetailsEditing((value) => !value)}
              className="px-3 py-2 text-sm font-medium rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-50"
            >
              {paymentDetailsEditing ? 'Cancel' : 'Edit details'}
            </button>
          </div>

          {paymentDetailsEditing ? (
            <div className="mt-4 grid gap-3 md:grid-cols-2">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Bank / Mobile money provider</label>
                <input
                  value={paymentDetailsForm.bank_name}
                  onChange={(e) => setPaymentDetailsForm((prev) => ({ ...prev, bank_name: e.target.value }))}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                  placeholder="e.g. Zanaco / Airtel Money"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Account holder</label>
                <input
                  value={paymentDetailsForm.account_holder_name}
                  onChange={(e) => setPaymentDetailsForm((prev) => ({ ...prev, account_holder_name: e.target.value }))}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                  placeholder="School account holder"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Account / wallet number</label>
                <input
                  value={paymentDetailsForm.account_number}
                  onChange={(e) => setPaymentDetailsForm((prev) => ({ ...prev, account_number: e.target.value }))}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                  placeholder="Account number"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Mobile money number</label>
                <input
                  value={paymentDetailsForm.mobile_money_number}
                  onChange={(e) => setPaymentDetailsForm((prev) => ({ ...prev, mobile_money_number: e.target.value }))}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                  placeholder="Mobile money number"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-sm font-medium text-gray-700 mb-1">Payment instructions</label>
                <textarea
                  value={paymentDetailsForm.payment_instruction}
                  onChange={(e) => setPaymentDetailsForm((prev) => ({ ...prev, payment_instruction: e.target.value }))}
                  rows={3}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                  placeholder="Tell parents exactly how to pay and what reference to include"
                />
              </div>
              <div className="md:col-span-2 flex justify-end">
                <button
                  type="button"
                  onClick={handleSchoolPaymentDetailsSave}
                  disabled={paymentDetailsLoading}
                  className="px-4 py-2 bg-green-600 text-white rounded-lg font-medium disabled:opacity-60"
                >
                  {paymentDetailsLoading ? 'Saving...' : 'Save payment details'}
                </button>
              </div>
            </div>
          ) : (
            <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
              {schoolPaymentDetails.bank_name || schoolPaymentDetails.account_number || schoolPaymentDetails.mobile_money_number ? (
                <div className="space-y-2">
                  {schoolPaymentDetails.bank_name && <p><span className="font-semibold">Provider:</span> {schoolPaymentDetails.bank_name}</p>}
                  {schoolPaymentDetails.account_holder_name && <p><span className="font-semibold">Account holder:</span> {schoolPaymentDetails.account_holder_name}</p>}
                  {schoolPaymentDetails.account_number && <p><span className="font-semibold">Account number:</span> {schoolPaymentDetails.account_number}</p>}
                  {schoolPaymentDetails.mobile_money_number && <p><span className="font-semibold">Mobile money:</span> {schoolPaymentDetails.mobile_money_number}</p>}
                  {schoolPaymentDetails.payment_instruction && <p><span className="font-semibold">Instructions:</span> {schoolPaymentDetails.payment_instruction}</p>}
                </div>
              ) : (
                <p>No payment details have been saved yet. Add the school account details so parents can follow them.</p>
              )}
            </div>
          )}
        </div>
      )}

      {profile.role === 'parent' && (
        <div className="bg-gradient-to-r from-amber-50 to-yellow-50 border border-amber-200 rounded-lg p-4">
          <h3 className="text-lg font-semibold text-gray-900">School account details</h3>
          <p className="text-sm text-gray-600 mt-1">Make the transfer using the school account below, then submit the payment reference in the form.</p>
          <div className="mt-3 rounded-lg border border-amber-200 bg-white p-4 text-sm text-gray-700">
            {schoolPaymentDetails.bank_name || schoolPaymentDetails.account_number || schoolPaymentDetails.mobile_money_number ? (
              <div className="space-y-2">
                {schoolPaymentDetails.bank_name && <p><span className="font-semibold">Provider:</span> {schoolPaymentDetails.bank_name}</p>}
                {schoolPaymentDetails.account_holder_name && <p><span className="font-semibold">Account holder:</span> {schoolPaymentDetails.account_holder_name}</p>}
                {schoolPaymentDetails.account_number && <p><span className="font-semibold">Account number:</span> {schoolPaymentDetails.account_number}</p>}
                {schoolPaymentDetails.mobile_money_number && <p><span className="font-semibold">Mobile money:</span> {schoolPaymentDetails.mobile_money_number}</p>}
                {schoolPaymentDetails.payment_instruction && <p><span className="font-semibold">Instructions:</span> {schoolPaymentDetails.payment_instruction}</p>}
              </div>
            ) : (
              <p className="text-gray-600">The school has not added payment instructions yet. Please contact the school administrator.</p>
            )}
          </div>
        </div>
      )}

      {/* Child Selector */}
      {children.length > 1 && (
        <div className="bg-white p-4 rounded-lg border border-gray-200">
          <label className="block text-sm font-medium text-gray-700 mb-2">Select Child</label>
          <div className="flex gap-2 flex-wrap">
            {children.map((child) => (
              <button
                key={child.child_id}
                onClick={() => setSelectedChild(child.child_id)}
                className={`px-4 py-2 rounded-lg font-medium transition ${
                  selectedChild === child.child_id
                    ? 'bg-green-600 text-white'
                    : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                }`}
              >
                {child.child_name}
              </button>
            ))}
          </div>
        </div>
      )}

      {error && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-lg flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-red-600 mt-0.5 flex-shrink-0" />
          <p className="text-red-700">{error}</p>
        </div>
      )}

      {success && (
        <div className="p-4 bg-green-50 border border-green-200 rounded-lg flex items-center gap-3">
          <CheckCircle2 className="w-5 h-5 text-green-600 flex-shrink-0" />
          <p className="text-green-700">{success}</p>
        </div>
      )}

      {/* Tab Navigation */}
      <div className="flex gap-2 bg-white p-1.5 rounded-lg border border-gray-200 w-fit">
        {(['fees', 'history'] as const).map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`px-4 py-2 rounded font-medium transition ${
              activeTab === tab ? 'bg-green-600 text-white' : 'text-gray-600 hover:bg-gray-100'
            }`}
          >
            {tab === 'fees' ? 'Current Fees' : 'Payment History'}
          </button>
        ))}
      </div>

      {profile.role === 'admin' && (
        <div className="bg-white p-5 rounded-lg border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-lg font-semibold text-gray-900">Pending fee confirmations</h3>
              <p className="text-sm text-gray-600 mt-1">Review parent-submitted payments and confirm them when the money has arrived.</p>
            </div>
            <span className="rounded-full bg-amber-100 px-3 py-1 text-sm font-medium text-amber-700">
              {pendingPayments.length} pending
            </span>
          </div>

          {pendingPaymentsLoading ? (
            <div className="mt-4 flex items-center gap-2 text-sm text-gray-600">
              <Loader2 className="w-4 h-4 animate-spin" />
              Loading payments...
            </div>
          ) : pendingPayments.length === 0 ? (
            <p className="mt-4 text-sm text-gray-600">No pending payments to review.</p>
          ) : (
            <div className="mt-4 space-y-3">
              {pendingPayments.map((payment) => (
                <div key={payment.id} className="flex flex-col gap-3 rounded-lg border border-gray-200 p-4 md:flex-row md:items-center md:justify-between">
                  <div>
                    <p className="font-semibold text-gray-900">{payment.term}</p>
                    <p className="text-sm text-gray-600">K{payment.amount_paid.toFixed(2)} • {payment.payment_method.replace('_', ' ')} • {payment.transaction_id || 'No reference'}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleConfirmPayment(payment.id, 'completed')}
                      disabled={confirmingPaymentId === payment.id}
                      className="rounded-lg bg-green-600 px-3 py-2 text-sm font-medium text-white disabled:opacity-60"
                    >
                      {confirmingPaymentId === payment.id ? 'Working...' : 'Confirm payment'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleConfirmPayment(payment.id, 'failed')}
                      disabled={confirmingPaymentId === payment.id}
                      className="rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700"
                    >
                      Mark failed
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Current Fees Tab */}
      {activeTab === 'fees' && (
        <div className="space-y-4">
          {!showPaymentForm && (
            <button
              onClick={() => setShowPaymentForm(true)}
              className="px-6 py-2 bg-gradient-to-r from-green-600 to-green-500 text-white rounded-lg font-medium hover:shadow-lg transition flex items-center gap-2"
            >
              <CreditCard className="w-4 h-4" />
              Make Payment
            </button>
          )}

          {fees.length === 0 ? (
            <div className="p-8 bg-gray-50 rounded-lg text-center border border-gray-200">
              <Calendar className="w-12 h-12 text-gray-300 mx-auto mb-3" />
              <p className="text-gray-600 font-medium">No active fees</p>
              <p className="text-sm text-gray-500 mt-1">All fees are paid up</p>
            </div>
          ) : (
            <div className="grid gap-4">
              {fees.map((fee) => {
                const balance = calculateBalance(fee);
                const isOverdue = new Date(fee.due_date) < new Date() && balance > 0;

                return (
                  <div
                    key={fee.id}
                    className={`p-4 rounded-lg border-2 transition ${
                      balance === 0
                        ? 'bg-green-50 border-green-200'
                        : isOverdue
                          ? 'bg-red-50 border-red-200'
                          : 'bg-amber-50 border-amber-200'
                    }`}
                  >
                    <div className="flex items-start justify-between mb-3">
                      <div>
                        <h3 className="font-bold text-gray-900">{fee.term}</h3>
                        <p className={`text-sm ${isOverdue ? 'text-red-600' : 'text-gray-600'}`}>
                          {isOverdue ? '⚠️ Overdue - ' : ''}Due: {new Date(fee.due_date).toLocaleDateString()}
                        </p>
                      </div>
                      {balance === 0 && <CheckCircle2 className="w-6 h-6 text-green-600" />}
                    </div>

                    <div className="grid grid-cols-3 gap-2 mb-3">
                      <div className="bg-white p-2 rounded border border-gray-200">
                        <p className="text-xs text-gray-600">Due Amount</p>
                        <p className="font-bold text-gray-900">K{fee.amount_due.toFixed(2)}</p>
                      </div>
                      <div className="bg-white p-2 rounded border border-gray-200">
                        <p className="text-xs text-gray-600">Outstanding</p>
                        <p className={`font-bold ${balance > 0 ? 'text-red-600' : 'text-green-600'}`}>
                          K{balance.toFixed(2)}
                        </p>
                      </div>
                      <div className="bg-white p-2 rounded border border-gray-200">
                        <p className="text-xs text-gray-600">Status</p>
                        <p className="font-bold text-gray-900">{balance === 0 ? 'Paid' : 'Pending'}</p>
                      </div>
                    </div>

                    {balance > 0 && !showPaymentForm && (
                      <button
                        onClick={() => {
                          setFormData({
                            selectedFee: fee.id,
                            amount: balance.toFixed(2),
                            paymentMethod: 'bank_transfer',
                            transactionId: '',
                            reference: '',
                          });
                          setShowPaymentForm(true);
                        }}
                        className="w-full py-2 bg-gradient-to-r from-green-600 to-green-500 text-white rounded font-medium hover:shadow-md transition"
                      >
                        Pay K{balance.toFixed(2)}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Payment History Tab */}
      {activeTab === 'history' && (
        <div className="space-y-4">
          {payments.length === 0 ? (
            <div className="p-8 bg-gray-50 rounded-lg text-center border border-gray-200">
              <History className="w-12 h-12 text-gray-300 mx-auto mb-3" />
              <p className="text-gray-600 font-medium">No payment history</p>
              <p className="text-sm text-gray-500 mt-1">Your payments will appear here</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-gray-50 border-b-2 border-gray-200">
                  <tr>
                    <th className="px-4 py-3 text-left text-sm font-semibold text-gray-700">Date</th>
                    <th className="px-4 py-3 text-left text-sm font-semibold text-gray-700">Term</th>
                    <th className="px-4 py-3 text-left text-sm font-semibold text-gray-700">Amount</th>
                    <th className="px-4 py-3 text-left text-sm font-semibold text-gray-700">Method</th>
                    <th className="px-4 py-3 text-left text-sm font-semibold text-gray-700">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {payments.map((payment) => (
                    <tr key={payment.id} className="hover:bg-gray-50 transition">
                      <td className="px-4 py-3 text-sm text-gray-900">
                        {new Date(payment.payment_date).toLocaleDateString()}
                      </td>
                      <td className="px-4 py-3 text-sm text-gray-900 font-medium">{payment.term}</td>
                      <td className="px-4 py-3 text-sm font-bold text-green-600">K{payment.amount_paid.toFixed(2)}</td>
                      <td className="px-4 py-3 text-sm text-gray-700 capitalize">{payment.payment_method.replace('_', ' ')}</td>
                      <td className="px-4 py-3 text-sm">{getStatusBadge(payment.status)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Payment Form Modal */}
      {showPaymentForm && (
        <div className="bg-white p-6 rounded-lg border-2 border-green-200">
          <h3 className="text-xl font-bold text-gray-900 mb-4 flex items-center gap-2">
            <CreditCard className="w-5 h-5 text-green-600" />
            Process Payment
          </h3>

          <form onSubmit={handlePaymentSubmit} className="space-y-4">
            {/* Fee Selection */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Select Fee *</label>
              <select
                value={formData.selectedFee}
                onChange={(e) => {
                  const selected = fees.find((f) => f.id === e.target.value);
                  if (selected) {
                    const balance = calculateBalance(selected);
                    setFormData({
                      ...formData,
                      selectedFee: e.target.value,
                      amount: balance.toFixed(2),
                    });
                  }
                }}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 outline-none"
                required
              >
                <option value="">Choose a fee...</option>
                {fees
                  .filter((f) => calculateBalance(f) > 0)
                  .map((fee) => (
                    <option key={fee.id} value={fee.id}>
                      {fee.term} - K{calculateBalance(fee).toFixed(2)} outstanding
                    </option>
                  ))}
              </select>
            </div>

            {/* Amount */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Amount (K) *</label>
              <input
                type="number"
                value={formData.amount}
                onChange={(e) => setFormData({ ...formData, amount: e.target.value })}
                step="0.01"
                min="0"
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 outline-none"
                required
              />
            </div>

            {/* Payment Method */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Payment Method *</label>
              <select
                value={formData.paymentMethod}
                onChange={(e) => setFormData({ ...formData, paymentMethod: e.target.value })}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 outline-none"
                required
              >
                {paymentMethods.map((method) => (
                  <option key={method} value={method}>
                    {method.replace('_', ' ').toUpperCase()}
                  </option>
                ))}
              </select>
            </div>

            {/* Transaction ID (for bank/mobile money) */}
            {['bank_transfer', 'mobile_money'].includes(formData.paymentMethod) && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Transaction ID / Reference</label>
                <input
                  type="text"
                  value={formData.transactionId}
                  onChange={(e) => setFormData({ ...formData, transactionId: e.target.value })}
                  placeholder="e.g., TXN123456789"
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 outline-none"
                />
              </div>
            )}

            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
              Please transfer the amount to the school account above and include the transaction reference below so the school can confirm it.
            </div>

            {/* Notes */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Additional Notes</label>
              <textarea
                value={formData.reference}
                onChange={(e) => setFormData({ ...formData, reference: e.target.value })}
                placeholder="Any additional information..."
                rows={2}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 outline-none resize-none"
              />
            </div>

            {/* Action Buttons */}
            <div className="flex gap-3 justify-end pt-4 border-t border-gray-200">
              <button
                type="button"
                onClick={() => setShowPaymentForm(false)}
                className="px-6 py-2 text-gray-700 font-medium border border-gray-300 rounded-lg hover:bg-gray-50 transition"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={paymentLoading}
                className="px-6 py-2 bg-gradient-to-r from-green-600 to-green-500 text-white font-medium rounded-lg hover:shadow-lg transition disabled:opacity-60 flex items-center gap-2"
              >
                {paymentLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                Submit Payment
              </button>
            </div>

            <p className="text-xs text-gray-500 border-t border-gray-200 pt-4">
              💡 Your payment will be processed and confirmed shortly. You will receive a confirmation email with payment details.
            </p>
          </form>
        </div>
      )}
    </div>
  );
}
