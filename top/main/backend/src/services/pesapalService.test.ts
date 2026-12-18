import { describe, expect, it } from 'vitest';
import { normalizePesapalStatus } from './pesapalStatus.js';
import { pesapalService, PesapalPreSubmissionError } from './pesapalService.js';

describe('Pesapal setup', () => {
  it('classifies a missing notification ID before any order request', async () => {
    const previous = process.env.PESAPAL_NOTIFICATION_ID;
    delete process.env.PESAPAL_NOTIFICATION_ID;
    try {
      await expect(pesapalService.submitPayment({ amount: 1000, currency: 'UGX', email: 'test@example.invalid', callback_url: 'http://localhost/', description: 'test', reference: 'test-reference' })).rejects.toBeInstanceOf(PesapalPreSubmissionError);
    } finally {
      if (previous === undefined) delete process.env.PESAPAL_NOTIFICATION_ID;
      else process.env.PESAPAL_NOTIFICATION_ID = previous;
    }
  });
});

describe('Pesapal status normalization', () => {
  it('supports the documented numeric completed status', () => {
    expect(normalizePesapalStatus({ status: 1 }).status).toBe('COMPLETED');
  });

  it('supports the documented payment status description', () => {
    expect(
      normalizePesapalStatus({ payment_status_description: 'Completed' }).status
    ).toBe('COMPLETED');
  });

  it('maps failed and reversed statuses to failed', () => {
    expect(normalizePesapalStatus({ status: 2 }).status).toBe('FAILED');
    expect(normalizePesapalStatus({ status: 4 }).status).toBe('FAILED');
    expect(normalizePesapalStatus({ status: 'Failed' }).status).toBe('FAILED');
  });

  it('uses the documented status_code and keeps the merchant reference', () => {
    const result = normalizePesapalStatus({ status: '200', status_code: 1, merchant_reference: 'reference-1' });
    expect(result.status).toBe('COMPLETED');
    expect(result.merchant_reference).toBe('reference-1');
    expect(normalizePesapalStatus({ status_code: 3 }).status).toBe('FAILED');
  });

  it('defaults unknown statuses to pending', () => {
    expect(normalizePesapalStatus({ status: 0 }).status).toBe('PENDING');
    expect(normalizePesapalStatus({ status: 'Processing' }).status).toBe('PENDING');
  });
});