import { supabase } from '@/lib/supabase';
import type { Database } from '@/types/supabase';

export interface BillingClient {
  id: string;
  user_id: string;
  name: string;
  contact_person?: string;
  email: string;
  phone?: string;
  address?: string;
  tax_id?: string;
  created_at: string;
  updated_at: string;
}

export interface BillingCompanyProfile {
  user_id: string;
  name: string;
  email: string;
  phone: string;
  address: string;
  tax_id: string;
  logo_url: string;
}

export interface BillingLineItem {
  id: string;
  document_id: string;
  description: string;
  quantity: number;
  unit_price: number;
  line_total: number;
  sort_order?: number;
  created_at: string;
}

export interface BillingDocument {
  id: string;
  user_id: string;
  client_id: string;
  document_type: 'invoice' | 'quotation';
  document_number: string;
  issue_date: string;
  due_date?: string;
  currency: string;
  subtotal: number;
  discount: number;
  tax_rate: number;
  tax_amount: number;
  total_amount: number;
  payment_status: 'unpaid' | 'paid' | 'pending' | 'overdue' | 'partially_paid' | 'not_applicable';
  notes?: string;
  issuer_name: string;
  issuer_email: string;
  issuer_phone: string;
  issuer_address: string;
  issuer_tax_id: string;
  created_at: string;
  updated_at: string;
}

export interface BillingPayment {
  id: string;
  document_id: string;
  user_id: string;
  amount: number;
  payment_date: string;
  payment_method?: string;
  reference?: string;
  notes?: string;
  created_at: string;
}

export function getInvoiceErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (error && typeof error === 'object') {
    const details = error as Record<string, unknown>;
    const parts = ['message', 'details', 'hint', 'code']
      .map((key) => details[key])
      .filter((value): value is string => typeof value === 'string' && value.length > 0);

    if (parts.length > 0) return parts.join(' — ');
  }
  return 'An unexpected error occurred while saving the document.';
}

export function createDocumentNumber(type: 'invoice' | 'quotation', issueDate: string): string {
  const prefix = type === 'invoice' ? 'INV' : 'QUO';
  const uniqueSuffix = crypto.randomUUID().replace(/-/g, '').slice(0, 8).toUpperCase();
  return `${prefix}-${issueDate.replace(/-/g, '')}-${uniqueSuffix}`;
}

export const invoiceService = {
  async getCompanyProfile(): Promise<BillingCompanyProfile | null> {
    const { data, error } = await supabase
      .from('billing_company_profiles')
      .select('*')
      .maybeSingle();

    if (error) throw error;
    return data;
  },

  async saveCompanyProfile(profile: Omit<BillingCompanyProfile, 'user_id'>): Promise<BillingCompanyProfile> {
    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError || !userData.user) throw userError || new Error('User not authenticated');

    const { data, error } = await supabase
      .from('billing_company_profiles')
      .upsert({ ...profile, user_id: userData.user.id }, { onConflict: 'user_id' })
      .select()
      .single();

    if (error) throw error;
    return data;
  },

  /**
   * Get all clients for the current user
   */
  async getClients(): Promise<BillingClient[]> {
    const { data, error } = await supabase
      .from('billing_clients')
      .select('*')
      .order('name');

    if (error) throw error;
    return data || [];
  },

  /**
   * Get a specific client
   */
  async getClient(clientId: string): Promise<BillingClient | null> {
    const { data, error } = await supabase
      .from('billing_clients')
      .select('*')
      .eq('id', clientId)
      .single();

    if (error && error.code !== 'PGRST116') throw error;
    return data || null;
  },

  /**
   * Create a new client
   */
  async createClient(clientData: Omit<BillingClient, 'id' | 'user_id' | 'created_at' | 'updated_at'>): Promise<BillingClient> {
    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError || !userData.user) throw userError || new Error('User not authenticated');

    const normalizedEmail = clientData.email.trim().toLowerCase();
    const { data, error } = await supabase
      .from('billing_clients')
      .insert([{ ...clientData, email: normalizedEmail, user_id: userData.user.id }])
      .select()
      .single();

    if (error?.code === '23505') {
      const { data: existingClient, error: lookupError } = await supabase
        .from('billing_clients')
        .select('*')
        .eq('user_id', userData.user.id)
        .eq('email', normalizedEmail)
        .maybeSingle();

      if (lookupError) throw lookupError;
      if (existingClient) return existingClient;
    }

    if (error) throw error;
    return data;
  },

  /**
   * Update an existing client
   */
  async updateClient(clientId: string, clientData: Partial<Omit<BillingClient, 'id' | 'user_id' | 'created_at' | 'updated_at'>>): Promise<BillingClient> {
    const { data, error } = await supabase
      .from('billing_clients')
      .update(clientData)
      .eq('id', clientId)
      .select()
      .single();

    if (error) throw error;
    return data;
  },

  /**
   * Delete a client
   */
  async deleteClient(clientId: string): Promise<void> {
    const { error } = await supabase
      .from('billing_clients')
      .delete()
      .eq('id', clientId);

    if (error) throw error;
  },

  /**
   * Get all documents for the current user
   */
  async getDocuments(filters?: {
    type?: 'invoice' | 'quotation';
    status?: string;
    clientId?: string;
    startDate?: string;
    endDate?: string;
  }): Promise<BillingDocument[]> {
    let query = supabase
      .from('billing_documents')
      .select('*')
      .order('issue_date', { ascending: false });

    if (filters?.type) {
      query = query.eq('document_type', filters.type);
    }
    if (filters?.status) {
      query = query.eq('payment_status', filters.status);
    }
    if (filters?.clientId) {
      query = query.eq('client_id', filters.clientId);
    }
    if (filters?.startDate) {
      query = query.gte('issue_date', filters.startDate);
    }
    if (filters?.endDate) {
      query = query.lte('issue_date', filters.endDate);
    }

    const { data, error } = await query;
    if (error) throw error;
    return data || [];
  },

  /**
   * Get a specific document with its line items
   */
  async getDocumentWithItems(documentId: string): Promise<{
    document: BillingDocument;
    lineItems: BillingLineItem[];
  } | null> {
    const { data: document, error: docError } = await supabase
      .from('billing_documents')
      .select('*')
      .eq('id', documentId)
      .single();

    if (docError) throw docError;
    if (!document) return null;

    const { data: lineItems, error: itemsError } = await supabase
      .from('billing_line_items')
      .select('*')
      .eq('document_id', documentId)
      .order('sort_order');

    if (itemsError) throw itemsError;

    return { document, lineItems: lineItems || [] };
  },

  /**
   * Create a new invoice or quotation
   */
  async createDocument(
    documentData: Omit<BillingDocument, 'id' | 'user_id' | 'created_at' | 'updated_at'>,
    lineItems: Omit<BillingLineItem, 'id' | 'document_id' | 'created_at'>[]
  ): Promise<string> {
    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError || !userData.user) throw userError || new Error('User not authenticated');

    // Create the document
    const { data: doc, error: docError } = await supabase
      .from('billing_documents')
      .insert([{ ...documentData, user_id: userData.user.id }])
      .select('id')
      .single();

    if (docError) throw docError;
    if (!doc) throw new Error('Failed to create document');

    // Insert line items
    if (lineItems.length > 0) {
      const itemsToInsert = lineItems.map((item, index) => ({
        ...item,
        id: crypto.randomUUID(),
        document_id: doc.id,
        sort_order: index,
      }));

      const { error: itemsError } = await supabase
        .from('billing_line_items')
        .insert(itemsToInsert);

      if (itemsError) {
        const { error: rollbackError } = await supabase
          .from('billing_documents')
          .delete()
          .eq('id', doc.id);
        if (rollbackError) {
          throw new Error(`Could not save invoice line items: ${itemsError.message}. Document cleanup also failed: ${rollbackError.message}`);
        }
        throw itemsError;
      }
    }

    return doc.id;
  },

  /**
   * Update an existing document
   */
  async updateDocument(
    documentId: string,
    documentData: Partial<Omit<BillingDocument, 'id' | 'user_id' | 'created_at' | 'updated_at'>>,
    lineItems?: Omit<BillingLineItem, 'document_id' | 'created_at'>[]
  ): Promise<void> {
    // Update the document
    const { error: docError } = await supabase
      .from('billing_documents')
      .update(documentData)
      .eq('id', documentId);

    if (docError) throw docError;

    // If line items provided, delete old ones and insert new ones
    if (lineItems) {
      await supabase
        .from('billing_line_items')
        .delete()
        .eq('document_id', documentId);

      if (lineItems.length > 0) {
        const itemsToInsert = lineItems.map((item, index) => ({
          ...item,
          id: item.id || crypto.randomUUID(),
          document_id: documentId,
          sort_order: index,
        }));

        const { error: itemsError } = await supabase
          .from('billing_line_items')
          .insert(itemsToInsert);

        if (itemsError) throw itemsError;
      }
    }
  },

  /**
   * Delete a document
   */
  async deleteDocument(documentId: string): Promise<void> {
    const { error } = await supabase
      .from('billing_documents')
      .delete()
      .eq('id', documentId);

    if (error) throw error;
  },

  /**
   * Update document payment status
   */
  async updatePaymentStatus(
    documentId: string,
    status: 'unpaid' | 'paid' | 'pending' | 'overdue' | 'partially_paid' | 'not_applicable'
  ): Promise<void> {
    if (status === 'paid') {
      const { data: document, error: documentError } = await supabase
        .from('billing_documents')
        .select('id, user_id, document_type, total_amount')
        .eq('id', documentId)
        .maybeSingle();

      if (documentError) throw documentError;
      if (document?.document_type === 'invoice') {
        const { data: payments, error: paymentsError } = await supabase
          .from('billing_payments')
          .select('amount')
          .eq('document_id', documentId);

        if (paymentsError) throw paymentsError;
        const amountPaid = (payments || []).reduce((sum, payment) => sum + Number(payment.amount || 0), 0);
        const outstanding = Math.round((Number(document.total_amount || 0) - amountPaid) * 100) / 100;

        if (outstanding > 0) {
          const { error: paymentError } = await supabase.from('billing_payments').insert({
            document_id: documentId,
            user_id: document.user_id,
            amount: outstanding,
            payment_method: 'manual',
            reference: 'Manual payment status update',
          });

          if (paymentError) throw paymentError;
        }
      }
    }

    const { error } = await supabase
      .from('billing_documents')
      .update({ payment_status: status })
      .eq('id', documentId);

    if (error) throw error;
  },

  /**
   * Record a payment against an invoice
   */
  async recordPayment(payment: Omit<BillingPayment, 'id' | 'created_at'>): Promise<BillingPayment> {
    const { data, error } = await supabase
      .from('billing_payments')
      .insert([payment])
      .select()
      .single();

    if (error) throw error;
    return data;
  },

  /**
   * Get all payments for a document
   */
  async getDocumentPayments(documentId: string): Promise<BillingPayment[]> {
    const { data, error } = await supabase
      .from('billing_payments')
      .select('*')
      .eq('document_id', documentId)
      .order('payment_date', { ascending: false });

    if (error) throw error;
    return data || [];
  },

  /**
   * Get total paid amount for a document
   */
  async getTotalPaid(documentId: string): Promise<number> {
    const { data, error } = await supabase
      .from('billing_payments')
      .select('amount')
      .eq('document_id', documentId);

    if (error) throw error;
    return (data || []).reduce((sum, payment) => sum + payment.amount, 0);
  },

  /**
   * Delete a payment
   */
  async deletePayment(paymentId: string): Promise<void> {
    const { error } = await supabase
      .from('billing_payments')
      .delete()
      .eq('id', paymentId);

    if (error) throw error;
  },
};
