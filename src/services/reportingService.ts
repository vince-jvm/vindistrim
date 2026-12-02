import { supabase } from '@/lib/supabase';

export interface CurrencyDocumentSummary {
  currency: string;
  total: number;
  count: number;
  paid: number;
  paidAmount: number;
  unpaid: number;
  unpaidAmount: number;
  pending: number;
  pendingAmount: number;
  overdue: number;
  overdueAmount: number;
  partiallyPaid: number;
  partiallyPaidAmount: number;
}

export interface CurrencyPaymentSummary {
  currency: string;
  total: number;
  count: number;
}

export interface MonthlyReport {
  year: number;
  month: number;
  monthName: string;
  invoices: {
    total: number;
    count: number;
    paid: number;
    paidAmount: number;
    unpaid: number;
    unpaidAmount: number;
    pending: number;
    pendingAmount: number;
    overdue: number;
    overdueAmount: number;
    partiallyPaid: number;
    partiallyPaidAmount: number;
  };
  quotations: {
    total: number;
    count: number;
    paidAmount: number;
    unpaidAmount: number;
    pendingAmount: number;
    overdueAmount: number;
  };
  payments: {
    total: number;
    count: number;
  };
  currencies: CurrencyDocumentSummary[];
  invoicesByCurrency: CurrencyPaymentSummary[];
  paidInvoicesByCurrency: CurrencyPaymentSummary[];
  paymentsByCurrency: CurrencyPaymentSummary[];
  revenue: number;
}

export interface YearlyReport {
  year: number;
  invoices: {
    total: number;
    count: number;
    paid: number;
    paidAmount: number;
    unpaid: number;
    unpaidAmount: number;
    pending: number;
    pendingAmount: number;
    overdue: number;
    overdueAmount: number;
    partiallyPaid: number;
    partiallyPaidAmount: number;
  };
  quotations: {
    total: number;
    count: number;
    paidAmount: number;
    unpaidAmount: number;
    pendingAmount: number;
    overdueAmount: number;
  };
  payments: {
    total: number;
    count: number;
  };
  currencies: CurrencyDocumentSummary[];
  invoicesByCurrency: CurrencyPaymentSummary[];
  paidInvoicesByCurrency: CurrencyPaymentSummary[];
  paymentsByCurrency: CurrencyPaymentSummary[];
  revenue: number;
  months: MonthlyReport[];
}

export interface StatusSummary {
  status: string;
  count: number;
  totalAmount: number;
  overdueCount?: number;
}

export function summarizeDocumentsByCurrency(
  documents: Array<{
    document_type?: string;
    payment_status?: string;
    total_amount?: number | string | null;
    currency?: string | null;
  }>
): CurrencyDocumentSummary[] {
  const byCurrency = new Map<string, CurrencyDocumentSummary>();

  documents.forEach((document) => {
    const currency = (document.currency || 'USD').trim().toUpperCase() || 'USD';
    const existing = byCurrency.get(currency) || {
      currency,
      total: 0,
      count: 0,
      paid: 0,
      paidAmount: 0,
      unpaid: 0,
      unpaidAmount: 0,
      pending: 0,
      pendingAmount: 0,
      overdue: 0,
      overdueAmount: 0,
      partiallyPaid: 0,
      partiallyPaidAmount: 0,
    };

    const totalAmount = Number(document.total_amount || 0);
    existing.total += totalAmount;
    existing.count += 1;

    switch (document.payment_status) {
      case 'paid':
        existing.paid += 1;
        existing.paidAmount += totalAmount;
        break;
      case 'unpaid':
        existing.unpaid += 1;
        existing.unpaidAmount += totalAmount;
        break;
      case 'pending':
        existing.pending += 1;
        existing.pendingAmount += totalAmount;
        break;
      case 'overdue':
        existing.overdue += 1;
        existing.overdueAmount += totalAmount;
        break;
      case 'partially_paid':
        existing.partiallyPaid += 1;
        existing.partiallyPaidAmount += totalAmount;
        break;
      default:
        break;
    }

    byCurrency.set(currency, existing);
  });

  return Array.from(byCurrency.values()).sort((left, right) => left.currency.localeCompare(right.currency));
}

export function summarizePaidInvoicesByCurrency(
  documents: Array<{
    document_type?: string;
    payment_status?: string;
    total_amount?: number | string | null;
    currency?: string | null;
  }>
): CurrencyPaymentSummary[] {
  return summarizeDocumentsByCurrency(documents.filter((document) =>
    document.document_type === 'invoice' && document.payment_status === 'paid'
  )).map(({ currency, total, count }) => ({ currency, total, count }));
}

export function summarizePaymentsByCurrency(
  payments: Array<{ amount?: number | string | null; document_id?: string | null }>,
  documentCurrenciesById: Map<string, string>
): CurrencyPaymentSummary[] {
  const byCurrency = new Map<string, CurrencyPaymentSummary>();

  payments.forEach((payment) => {
    const documentId = payment.document_id || '';
    const currency = documentCurrenciesById.get(documentId) || 'USD';
    const existing = byCurrency.get(currency) || { currency, total: 0, count: 0 };

    existing.total += Number(payment.amount || 0);
    existing.count += 1;
    byCurrency.set(currency, existing);
  });

  return Array.from(byCurrency.values()).sort((left, right) => left.currency.localeCompare(right.currency));
}

export function mergePaymentTotalsIntoCurrencies(
  currencies: CurrencyDocumentSummary[],
  payments: CurrencyPaymentSummary[]
): CurrencyDocumentSummary[] {
  const byCurrency = new Map(currencies.map((summary) => [summary.currency, { ...summary, paidAmount: 0 }]));

  payments.forEach((payment) => {
    const summary = byCurrency.get(payment.currency) || {
      currency: payment.currency,
      total: 0,
      count: 0,
      paid: 0,
      paidAmount: 0,
      unpaid: 0,
      unpaidAmount: 0,
      pending: 0,
      pendingAmount: 0,
      overdue: 0,
      overdueAmount: 0,
      partiallyPaid: 0,
      partiallyPaidAmount: 0,
    };
    summary.paidAmount = payment.total;
    byCurrency.set(payment.currency, summary);
  });

  return Array.from(byCurrency.values()).sort((left, right) => left.currency.localeCompare(right.currency));
}

export const reportingService = {
  /**
   * Get monthly report for all invoices and payments
   */
  async getMonthlyReport(year: number, month: number): Promise<MonthlyReport | null> {
    const startDate = `${year}-${String(month).padStart(2, '0')}-01`;
    const endDate = `${year}-${String(month).padStart(2, '0')}-${String(new Date(year, month, 0).getDate()).padStart(2, '0')}`;
    const nextMonthStart = month === 12 ? `${year + 1}-01-01` : `${year}-${String(month + 1).padStart(2, '0')}-01`;

    const { data: documents, error: docsError } = await supabase
      .from('billing_documents')
      .select('id, total_amount, payment_status, currency, document_type')
      .gte('issue_date', startDate)
      .lte('issue_date', endDate);

    if (docsError) throw docsError;

    const invoices = (documents || []).filter((doc) => doc.document_type === 'invoice');
    const quotations = (documents || []).filter((doc) => doc.document_type === 'quotation');

    const { data: payments, error: payError } = await supabase
      .from('billing_payments')
      .select('amount, document_id')
      .gte('payment_date', startDate)
      .lt('payment_date', nextMonthStart);

    if (payError) throw payError;

    const paidInvoiceIds = invoices.filter((invoice) => invoice.payment_status === 'paid').map((invoice) => invoice.id);
    const { data: paymentHistory, error: historyError } = paidInvoiceIds.length
      ? await supabase.from('billing_payments').select('document_id').in('document_id', paidInvoiceIds)
      : { data: [], error: null };
    if (historyError) throw historyError;

    const invoicesWithPayments = new Set((paymentHistory || []).map((payment) => payment.document_id));
    const legacyPaidInvoices = invoices
      .filter((invoice) => invoice.payment_status === 'paid' && !invoicesWithPayments.has(invoice.id))
      .map((invoice) => ({ amount: invoice.total_amount, document_id: invoice.id }));
    const reportPayments = [...(payments || []), ...legacyPaidInvoices];
    const paymentDocumentIds = [...new Set(reportPayments.map((payment) => payment.document_id))];
    const { data: paymentDocuments, error: paymentDocsError } = paymentDocumentIds.length
      ? await supabase.from('billing_documents').select('id, currency').in('id', paymentDocumentIds)
      : { data: [], error: null };
    if (paymentDocsError) throw paymentDocsError;

    const monthNames = ['January', 'February', 'March', 'April', 'May', 'June',
                       'July', 'August', 'September', 'October', 'November', 'December'];

    const amountForStatus = (status: string, docs = invoices || []) => docs
      .filter((invoice) => invoice.payment_status === status)
      .reduce((sum, invoice) => sum + Number(invoice.total_amount || 0), 0);
    const countForStatus = (status: string, docs = invoices || []) => docs
      .filter((invoice) => invoice.payment_status === status).length;

    const invoiceStats = {
      total: (invoices || []).reduce((sum, inv) => sum + Number(inv.total_amount || 0), 0),
      count: invoices?.length || 0,
      paid: countForStatus('paid', invoices),
      paidAmount: amountForStatus('paid', invoices),
      unpaid: countForStatus('unpaid', invoices),
      unpaidAmount: amountForStatus('unpaid', invoices),
      pending: countForStatus('pending', invoices),
      pendingAmount: amountForStatus('pending', invoices),
      overdue: countForStatus('overdue', invoices),
      overdueAmount: amountForStatus('overdue', invoices),
      partiallyPaid: countForStatus('partially_paid', invoices),
      partiallyPaidAmount: amountForStatus('partially_paid', invoices),
    };

    const quotationStats = {
      total: (quotations || []).reduce((sum, quo) => sum + Number(quo.total_amount || 0), 0),
      count: quotations?.length || 0,
      paidAmount: amountForStatus('paid', quotations),
      unpaidAmount: amountForStatus('unpaid', quotations),
      pendingAmount: amountForStatus('pending', quotations),
      overdueAmount: amountForStatus('overdue', quotations),
    };

    const documentCurrencyMap = new Map((paymentDocuments || []).map((document) => [document.id, document.currency || 'USD']));
    const paymentStats = {
      total: reportPayments.reduce((sum, pay) => sum + Number(pay.amount || 0), 0),
      count: reportPayments.length,
    };

    const paymentsByCurrency = summarizePaymentsByCurrency(reportPayments, documentCurrencyMap);
    const invoicesByCurrency = summarizeDocumentsByCurrency(invoices)
      .map(({ currency, total, count }) => ({ currency, total, count }));
    const paidInvoicesByCurrency = summarizePaidInvoicesByCurrency(invoices);
    const currencies = mergePaymentTotalsIntoCurrencies(summarizeDocumentsByCurrency(documents || []), paymentsByCurrency);

    return {
      year,
      month,
      monthName: monthNames[month - 1],
      invoices: invoiceStats,
      quotations: quotationStats,
      payments: paymentStats,
      currencies,
      invoicesByCurrency,
      paidInvoicesByCurrency,
      paymentsByCurrency,
      revenue: paymentStats.total,
    };
  },

  /**
   * Get yearly report with monthly breakdown
   */
  async getYearlyReport(year: number): Promise<YearlyReport> {
    const months: MonthlyReport[] = [];
    let yearlyInvoices = { total: 0, count: 0, paid: 0, paidAmount: 0, unpaid: 0, unpaidAmount: 0, pending: 0, pendingAmount: 0, overdue: 0, overdueAmount: 0, partiallyPaid: 0, partiallyPaidAmount: 0 };
    let yearlyQuotations = { total: 0, count: 0, paidAmount: 0, unpaidAmount: 0, pendingAmount: 0, overdueAmount: 0 };
    let yearlyPayments = { total: 0, count: 0 };
    const yearlyCurrencyMap = new Map<string, CurrencyDocumentSummary>();
    const yearlyInvoiceMap = new Map<string, CurrencyPaymentSummary>();
    const yearlyPaidInvoiceMap = new Map<string, CurrencyPaymentSummary>();
    const yearlyPaymentMap = new Map<string, CurrencyPaymentSummary>();

    for (let month = 1; month <= 12; month++) {
      const monthReport = await this.getMonthlyReport(year, month);
      if (monthReport) {
        months.push(monthReport);

        yearlyInvoices.total += monthReport.invoices.total;
        yearlyInvoices.count += monthReport.invoices.count;
        yearlyInvoices.paid += monthReport.invoices.paid;
        yearlyInvoices.paidAmount += monthReport.invoices.paidAmount;
        yearlyInvoices.unpaid += monthReport.invoices.unpaid;
        yearlyInvoices.unpaidAmount += monthReport.invoices.unpaidAmount;
        yearlyInvoices.pending += monthReport.invoices.pending;
        yearlyInvoices.pendingAmount += monthReport.invoices.pendingAmount;
        yearlyInvoices.overdue += monthReport.invoices.overdue;
        yearlyInvoices.overdueAmount += monthReport.invoices.overdueAmount;
        yearlyInvoices.partiallyPaid += monthReport.invoices.partiallyPaid;
        yearlyInvoices.partiallyPaidAmount += monthReport.invoices.partiallyPaidAmount;

        yearlyQuotations.total += monthReport.quotations.total;
        yearlyQuotations.count += monthReport.quotations.count;
        yearlyQuotations.paidAmount += monthReport.quotations.paidAmount;
        yearlyQuotations.unpaidAmount += monthReport.quotations.unpaidAmount;
        yearlyQuotations.pendingAmount += monthReport.quotations.pendingAmount;
        yearlyQuotations.overdueAmount += monthReport.quotations.overdueAmount;

        yearlyPayments.total += monthReport.payments.total;
        yearlyPayments.count += monthReport.payments.count;

        monthReport.currencies.forEach((entry) => {
          const existing = yearlyCurrencyMap.get(entry.currency) || { ...entry };
          existing.total += entry.total;
          existing.count += entry.count;
          existing.paid += entry.paid;
          existing.paidAmount += entry.paidAmount;
          existing.unpaid += entry.unpaid;
          existing.unpaidAmount += entry.unpaidAmount;
          existing.pending += entry.pending;
          existing.pendingAmount += entry.pendingAmount;
          existing.overdue += entry.overdue;
          existing.overdueAmount += entry.overdueAmount;
          existing.partiallyPaid += entry.partiallyPaid;
          existing.partiallyPaidAmount += entry.partiallyPaidAmount;
          yearlyCurrencyMap.set(entry.currency, existing);
        });

        monthReport.paymentsByCurrency.forEach((entry) => {
          const existing = yearlyPaymentMap.get(entry.currency) || { ...entry };
          existing.total += entry.total;
          existing.count += entry.count;
          yearlyPaymentMap.set(entry.currency, existing);
        });

        monthReport.invoicesByCurrency.forEach((entry) => {
          const existing = yearlyInvoiceMap.get(entry.currency) || { ...entry };
          existing.total += entry.total;
          existing.count += entry.count;
          yearlyInvoiceMap.set(entry.currency, existing);
        });

        monthReport.paidInvoicesByCurrency.forEach((entry) => {
          const existing = yearlyPaidInvoiceMap.get(entry.currency) || { ...entry };
          existing.total += entry.total;
          existing.count += entry.count;
          yearlyPaidInvoiceMap.set(entry.currency, existing);
        });
      }
    }

    return {
      year,
      invoices: yearlyInvoices,
      quotations: yearlyQuotations,
      payments: yearlyPayments,
      currencies: Array.from(yearlyCurrencyMap.values()).sort((left, right) => left.currency.localeCompare(right.currency)),
      invoicesByCurrency: Array.from(yearlyInvoiceMap.values()).sort((left, right) => left.currency.localeCompare(right.currency)),
      paidInvoicesByCurrency: Array.from(yearlyPaidInvoiceMap.values()).sort((left, right) => left.currency.localeCompare(right.currency)),
      paymentsByCurrency: Array.from(yearlyPaymentMap.values()).sort((left, right) => left.currency.localeCompare(right.currency)),
      revenue: Array.from(yearlyCurrencyMap.values()).reduce((sum, entry) => sum + entry.paidAmount, 0),
      months,
    };
  },

  /**
   * Get status summary for all documents
   */
  async getStatusSummary(): Promise<StatusSummary[]> {
    const statuses = ['paid', 'unpaid', 'pending', 'overdue', 'partially_paid', 'not_applicable'];
    const summaries: StatusSummary[] = [];

    for (const status of statuses) {
      const { data, error } = await supabase
        .from('billing_documents')
        .select('total_amount')
        .eq('payment_status', status)
        .eq('document_type', 'invoice');

      if (error) throw error;

      const count = data?.length || 0;
      const totalAmount = (data || []).reduce((sum, doc) => sum + doc.total_amount, 0);

      summaries.push({
        status,
        count,
        totalAmount,
      });
    }

    return summaries;
  },

  /**
   * Get overdue invoices
   */
  async getOverdueInvoices(): Promise<any[]> {
    const today = new Date().toISOString().split('T')[0];

    const { data, error } = await supabase
      .from('billing_documents')
      .select(`
        id,
        document_number,
        client_id,
        total_amount,
        due_date,
        payment_status,
        billing_clients(name, email)
      `)
      .eq('document_type', 'invoice')
      .lte('due_date', today)
      .in('payment_status', ['unpaid', 'partially_paid']);

    if (error) throw error;
    return data || [];
  },

  /**
   * Get total revenue for a date range
   */
  async getTotalRevenue(startDate: string, endDate: string): Promise<number> {
    const { data, error } = await supabase
      .from('billing_payments')
      .select('amount')
      .gte('payment_date', startDate)
      .lte('payment_date', endDate);

    if (error) throw error;
    return (data || []).reduce((sum, payment) => sum + payment.amount, 0);
  },

  /**
   * Get invoice breakdown by status
   */
  async getInvoiceBreakdown(): Promise<Record<string, { count: number; total: number }>> {
    const { data, error } = await supabase
      .from('billing_documents')
      .select('payment_status, total_amount')
      .eq('document_type', 'invoice');

    if (error) throw error;

    const breakdown: Record<string, { count: number; total: number }> = {
      paid: { count: 0, total: 0 },
      unpaid: { count: 0, total: 0 },
      pending: { count: 0, total: 0 },
      overdue: { count: 0, total: 0 },
      partially_paid: { count: 0, total: 0 },
      not_applicable: { count: 0, total: 0 },
    };

    (data || []).forEach(doc => {
      if (breakdown[doc.payment_status]) {
        breakdown[doc.payment_status].count += 1;
        breakdown[doc.payment_status].total += doc.total_amount;
      }
    });

    return breakdown;
  },

  /**
   * Get client payment statistics
   */
  async getClientStats(clientId: string): Promise<{
    totalInvoiced: number;
    totalPaid: number;
    totalOverdue: number;
    invoiceCount: number;
    paidCount: number;
    overdueCount: number;
  }> {
    const { data: invoices, error: invError } = await supabase
      .from('billing_documents')
      .select('id, total_amount, payment_status')
      .eq('client_id', clientId)
      .eq('document_type', 'invoice');

    if (invError) throw invError;

    const { data: payments, error: payError } = await supabase
      .from('billing_payments')
      .select('amount')
      .in('document_id', (invoices || []).map(inv => inv.id));

    if (payError) throw payError;

    const totalInvoiced = (invoices || []).reduce((sum, inv) => sum + inv.total_amount, 0);
    const totalPaid = (payments || []).reduce((sum, pay) => sum + pay.amount, 0);
    const paidInvoices = (invoices || []).filter(inv => inv.payment_status === 'paid');
    const overdueInvoices = (invoices || []).filter(inv => inv.payment_status === 'overdue');

    return {
      totalInvoiced,
      totalPaid,
      totalOverdue: overdueInvoices.reduce((sum, inv) => sum + inv.total_amount, 0),
      invoiceCount: invoices?.length || 0,
      paidCount: paidInvoices.length,
      overdueCount: overdueInvoices.length,
    };
  },
};
