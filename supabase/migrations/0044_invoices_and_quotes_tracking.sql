-- Migration: Add comprehensive invoices and quotations tracking system
-- This enables persistent storage of invoices and quotes with status tracking,
-- payment history, and financial reporting.

-- 1. CLIENTS TABLE
-- Store client/customer information for invoicing
CREATE TABLE IF NOT EXISTS public.billing_clients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  contact_person TEXT,
  email TEXT NOT NULL,
  phone TEXT,
  address TEXT,
  tax_id TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(user_id, email)
);

-- 2. INVOICES/QUOTATIONS TABLE
-- Main table for invoices and quotations
CREATE TABLE IF NOT EXISTS public.billing_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  client_id uuid NOT NULL REFERENCES public.billing_clients(id) ON DELETE RESTRICT,
  document_type TEXT NOT NULL CHECK (document_type IN ('invoice', 'quotation')),
  document_number TEXT NOT NULL,
  issue_date DATE NOT NULL,
  due_date DATE,
  currency TEXT DEFAULT 'USD',
  subtotal NUMERIC(15, 2) NOT NULL DEFAULT 0,
  discount NUMERIC(15, 2) DEFAULT 0,
  tax_rate NUMERIC(5, 2) DEFAULT 0,
  tax_amount NUMERIC(15, 2) DEFAULT 0,
  total_amount NUMERIC(15, 2) NOT NULL DEFAULT 0,
  payment_status TEXT NOT NULL DEFAULT 'unpaid' CHECK (payment_status IN ('unpaid', 'paid', 'pending', 'overdue', 'partially_paid', 'not_applicable')),
  notes TEXT,
  issuer_name TEXT,
  issuer_email TEXT,
  issuer_phone TEXT,
  issuer_address TEXT,
  issuer_tax_id TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(user_id, document_number)
);

-- 3. LINE ITEMS TABLE
-- Store individual line items for each invoice/quotation
CREATE TABLE IF NOT EXISTS public.billing_line_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id uuid NOT NULL REFERENCES public.billing_documents(id) ON DELETE CASCADE,
  description TEXT NOT NULL,
  quantity NUMERIC(10, 2) NOT NULL,
  unit_price NUMERIC(15, 2) NOT NULL,
  line_total NUMERIC(15, 2) NOT NULL,
  sort_order INTEGER,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 4. PAYMENT RECORDS TABLE
-- Track payments against invoices
CREATE TABLE IF NOT EXISTS public.billing_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id uuid NOT NULL REFERENCES public.billing_documents(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  amount NUMERIC(15, 2) NOT NULL,
  payment_date TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  payment_method TEXT,
  reference TEXT,
  notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  CONSTRAINT positive_amount CHECK (amount > 0)
);

-- 5. INDEXES FOR PERFORMANCE
CREATE INDEX IF NOT EXISTS idx_billing_clients_user_id ON public.billing_clients(user_id);
CREATE INDEX IF NOT EXISTS idx_billing_documents_user_id ON public.billing_documents(user_id);
CREATE INDEX IF NOT EXISTS idx_billing_documents_client_id ON public.billing_documents(client_id);
CREATE INDEX IF NOT EXISTS idx_billing_documents_type ON public.billing_documents(document_type);
CREATE INDEX IF NOT EXISTS idx_billing_documents_status ON public.billing_documents(payment_status);
CREATE INDEX IF NOT EXISTS idx_billing_documents_date ON public.billing_documents(issue_date DESC);
CREATE INDEX IF NOT EXISTS idx_billing_documents_created ON public.billing_documents(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_billing_line_items_doc_id ON public.billing_line_items(document_id);
CREATE INDEX IF NOT EXISTS idx_billing_payments_doc_id ON public.billing_payments(document_id);
CREATE INDEX IF NOT EXISTS idx_billing_payments_user_id ON public.billing_payments(user_id);
CREATE INDEX IF NOT EXISTS idx_billing_payments_date ON public.billing_payments(payment_date DESC);

-- 6. UPDATE TRIGGERS
-- Auto-update updated_at timestamp
CREATE OR REPLACE TRIGGER set_billing_clients_updated_at
BEFORE UPDATE ON public.billing_clients
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE TRIGGER set_billing_documents_updated_at
BEFORE UPDATE ON public.billing_documents
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();

-- 7. ENABLE RLS
ALTER TABLE public.billing_clients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.billing_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.billing_line_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.billing_payments ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE
  existing_policy record;
BEGIN
  FOR existing_policy IN
    SELECT policyname, tablename
    FROM pg_policies
    WHERE schemaname = 'public'
      AND (tablename, policyname) IN (
        ('billing_clients', 'Users can view own clients'),
        ('billing_clients', 'Users can insert own clients'),
        ('billing_clients', 'Users can update own clients'),
        ('billing_clients', 'Users can delete own clients'),
        ('billing_documents', 'Users can view own documents'),
        ('billing_documents', 'Users can insert own documents'),
        ('billing_documents', 'Users can update own documents'),
        ('billing_documents', 'Users can delete own documents'),
        ('billing_line_items', 'Users can view own document items'),
        ('billing_line_items', 'Users can insert own document items'),
        ('billing_line_items', 'Users can update own document items'),
        ('billing_line_items', 'Users can delete own document items'),
        ('billing_payments', 'Users can view own payments'),
        ('billing_payments', 'Users can insert own payments'),
        ('billing_payments', 'Users can update own payments'),
        ('billing_payments', 'Users can delete own payments')
      )
  LOOP
    EXECUTE format(
      'DROP POLICY IF EXISTS %I ON public.%I',
      existing_policy.policyname,
      existing_policy.tablename
    );
  END LOOP;
END $$;

-- 8. RLS POLICIES - billing_clients
-- Users can view their own clients
CREATE POLICY "Users can view own clients"
  ON public.billing_clients FOR SELECT
  USING (auth.uid() = user_id);

-- Users can insert their own clients
CREATE POLICY "Users can insert own clients"
  ON public.billing_clients FOR INSERT
  WITH CHECK (auth.uid() = user_id);

-- Users can update their own clients
CREATE POLICY "Users can update own clients"
  ON public.billing_clients FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Users can delete their own clients
CREATE POLICY "Users can delete own clients"
  ON public.billing_clients FOR DELETE
  USING (auth.uid() = user_id);

-- 9. RLS POLICIES - billing_documents
-- Users can view their own documents
CREATE POLICY "Users can view own documents"
  ON public.billing_documents FOR SELECT
  USING (auth.uid() = user_id);

-- Users can insert their own documents
CREATE POLICY "Users can insert own documents"
  ON public.billing_documents FOR INSERT
  WITH CHECK (auth.uid() = user_id);

-- Users can update their own documents
CREATE POLICY "Users can update own documents"
  ON public.billing_documents FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Users can delete their own documents
CREATE POLICY "Users can delete own documents"
  ON public.billing_documents FOR DELETE
  USING (auth.uid() = user_id);

-- 10. RLS POLICIES - billing_line_items
-- Users can view line items for their documents
CREATE POLICY "Users can view own document items"
  ON public.billing_line_items FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.billing_documents
      WHERE billing_documents.id = billing_line_items.document_id
      AND billing_documents.user_id = auth.uid()
    )
  );

-- Users can insert items for their documents
CREATE POLICY "Users can insert own document items"
  ON public.billing_line_items FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.billing_documents
      WHERE billing_documents.id = billing_line_items.document_id
      AND billing_documents.user_id = auth.uid()
    )
  );

-- Users can update items for their documents
CREATE POLICY "Users can update own document items"
  ON public.billing_line_items FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM public.billing_documents
      WHERE billing_documents.id = billing_line_items.document_id
      AND billing_documents.user_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.billing_documents
      WHERE billing_documents.id = billing_line_items.document_id
      AND billing_documents.user_id = auth.uid()
    )
  );

-- Users can delete items for their documents
CREATE POLICY "Users can delete own document items"
  ON public.billing_line_items FOR DELETE
  USING (
    EXISTS (
      SELECT 1 FROM public.billing_documents
      WHERE billing_documents.id = billing_line_items.document_id
      AND billing_documents.user_id = auth.uid()
    )
  );

-- 11. RLS POLICIES - billing_payments
-- Users can view payments for their documents
CREATE POLICY "Users can view own payments"
  ON public.billing_payments FOR SELECT
  USING (auth.uid() = user_id);

-- Users can insert payments
CREATE POLICY "Users can insert own payments"
  ON public.billing_payments FOR INSERT
  WITH CHECK (auth.uid() = user_id);

-- Users can update payments
CREATE POLICY "Users can update own payments"
  ON public.billing_payments FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Users can delete payments
CREATE POLICY "Users can delete own payments"
  ON public.billing_payments FOR DELETE
  USING (auth.uid() = user_id);
