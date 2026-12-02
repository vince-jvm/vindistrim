import { describe, expect, it } from 'vitest';
import { createDocumentNumber, getInvoiceErrorMessage } from './invoiceService';

describe('invoice service helpers', () => {
  it('creates unique invoice and quotation numbers for the issue date', () => {
    const invoiceNumber = createDocumentNumber('invoice', '2026-10-27');
    const secondInvoiceNumber = createDocumentNumber('invoice', '2026-10-27');
    const quotationNumber = createDocumentNumber('quotation', '2026-10-27');

    expect(invoiceNumber).toMatch(/^INV-20261027-[A-F0-9]{8}$/);
    expect(quotationNumber).toMatch(/^QUO-20261027-[A-F0-9]{8}$/);
    expect(secondInvoiceNumber).not.toBe(invoiceNumber);
  });

  it('includes structured database error details for billing errors', () => {
    expect(getInvoiceErrorMessage({
      message: 'Invalid document status',
      details: 'The value violates a check constraint.',
      code: '23514',
    })).toBe('Invalid document status — The value violates a check constraint. — 23514');
  });
});
