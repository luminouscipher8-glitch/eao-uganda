import { prisma } from '../utils/prismaClient.js';
import { sendEmail } from './emailService.js';

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

/** The lease limits concurrent sends; Resend's idempotency key protects retries. */
export async function deliverDonationReceipt(paymentId: string): Promise<void> {
  if (process.env.ENABLE_EMAIL?.toLowerCase() !== 'true') return;
  const payment = await prisma.payment.findUnique({ where: { id: paymentId } });
  if (!payment || payment.type !== 'DONATION' || payment.status !== 'COMPLETED' || !payment.receipt_pending || payment.receipt_sent_at) return;
  const metadata = (payment.metadata && typeof payment.metadata === 'object' && !Array.isArray(payment.metadata))
    ? payment.metadata as Record<string, unknown> : {};
  if (typeof metadata.donorEmail !== 'string' || !metadata.donorEmail) return;
  const now = new Date();
  const lease = new Date(now.getTime() + 120_000);
  const claimed = await prisma.payment.updateMany({
    where: { id: paymentId, receipt_pending: true, receipt_sent_at: null, OR: [{ receipt_claimed_until: null }, { receipt_claimed_until: { lt: now } }] },
    data: { receipt_claimed_until: lease },
  });
  if (!claimed.count) return;
  try {
    const name = typeof metadata.donorName === 'string' ? metadata.donorName : 'Donor';
    const html = `<p>Dear ${escapeHtml(name)},</p><p>Thank you for your donation of ${payment.amount} ${escapeHtml(payment.currency)}. Your reference is ${escapeHtml(payment.merchant_reference)}.</p><p>Sincerely,<br/>EAO</p>`;
    await sendEmail({ to: metadata.donorEmail, subject: `Donation receipt - ${payment.merchant_reference}`, html, idempotencyKey: `donation-receipt/${payment.id}` });
    await prisma.payment.updateMany({ where: { id: paymentId, receipt_claimed_until: lease }, data: { receipt_sent_at: new Date(), receipt_claimed_until: null, receipt_pending: false } });
  } catch (error) {
    await prisma.payment.updateMany({ where: { id: paymentId, receipt_claimed_until: lease }, data: { receipt_claimed_until: null } });
    throw error;
  }
}

export async function retryDonationReceipts(): Promise<void> {
  if (process.env.ENABLE_EMAIL?.toLowerCase() !== 'true') return;
  let cursor: string | undefined;
  do {
    const page = await prisma.payment.findMany({
      where: { type: 'DONATION', status: 'COMPLETED', receipt_pending: true, receipt_sent_at: null },
      orderBy: { id: 'asc' }, take: 100,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      select: { id: true },
    });
    for (const payment of page) {
      try { await deliverDonationReceipt(payment.id); }
      catch (error) { console.error('Donation receipt retry failed:', error instanceof Error ? error.message : 'Unknown error'); }
    }
    cursor = page.length === 100 ? page[page.length - 1]?.id : undefined;
  } while (cursor);
}
