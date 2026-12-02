import { describe, expect, it } from 'vitest';
import { mergePaymentTotalsIntoCurrencies, summarizeDocumentsByCurrency, summarizePaidInvoicesByCurrency } from './reportingService';

describe('summarizeDocumentsByCurrency', () => {
  it('keeps USD and BWP totals separate instead of merging currencies together', () => {
    const docs = [
      { document_type: 'invoice', payment_status: 'paid', total_amount: 1250, currency: 'USD' },
      { document_type: 'invoice', payment_status: 'unpaid', total_amount: 300, currency: 'USD' },
      { document_type: 'invoice', payment_status: 'paid', total_amount: 2200, currency: 'BWP' },
      { document_type: 'quotation', payment_status: 'pending', total_amount: 500, currency: 'BWP' },
    ];

    const result = summarizeDocumentsByCurrency(docs);

    expect(result).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ currency: 'USD', total: 1550, paidAmount: 1250, unpaidAmount: 300 }),
        expect.objectContaining({ currency: 'BWP', total: 2700, paidAmount: 2200, pendingAmount: 500 }),
      ])
    );

    const totalAcrossCurrencies = result.reduce((sum, entry) => sum + entry.total, 0);
    expect(totalAcrossCurrencies).toBe(4250);
  });
});

describe('summarizePaidInvoicesByCurrency', () => {
  it('reports paid invoice totals by currency and excludes unpaid invoices and quotations', () => {
    const result = summarizePaidInvoicesByCurrency([
      { document_type: 'invoice', payment_status: 'paid', total_amount: 1500, currency: 'BWP' },
      { document_type: 'invoice', payment_status: 'paid', total_amount: 25, currency: 'USD' },
      { document_type: 'invoice', payment_status: 'unpaid', total_amount: 400, currency: 'BWP' },
      { document_type: 'quotation', payment_status: 'paid', total_amount: 900, currency: 'BWP' },
    ]);

    expect(result).toEqual([
      { currency: 'BWP', total: 1500, count: 1 },
      { currency: 'USD', total: 25, count: 1 },
    ]);
  });
});

describe('mergePaymentTotalsIntoCurrencies', () => {
  it('uses recorded payment totals as revenue, including payments on older documents', () => {
    const summaries = summarizeDocumentsByCurrency([
      { document_type: 'invoice', payment_status: 'unpaid', total_amount: 120, currency: 'BWP' },
    ]);

    const result = mergePaymentTotalsIntoCurrencies(summaries, [
      { currency: 'BWP', total: 45, count: 1 },
      { currency: 'USD', total: 12, count: 1 },
    ]);

    expect(result).toEqual([
      expect.objectContaining({ currency: 'BWP', total: 120, paidAmount: 45 }),
      expect.objectContaining({ currency: 'USD', total: 0, count: 0, paidAmount: 12 }),
    ]);
  });
});
