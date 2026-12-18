import { Resend } from 'resend';

export interface EmailOptions {
  to: string;
  subject: string;
  html: string;
  idempotencyKey?: string;
}

/** Send a real email or report the configuration/provider failure to the caller. */
export async function sendEmail({ to, subject, html, idempotencyKey }: EmailOptions) {
  if (process.env.ENABLE_EMAIL?.toLowerCase() !== 'true') {
    throw new Error('Email delivery is disabled');
  }
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.FROM_EMAIL;
  if (!apiKey || !from) throw new Error('Email delivery is not configured');

  const resend = new Resend(apiKey);
  const response = await resend.emails.send(
    { from, to: [to], subject, html },
    idempotencyKey ? { idempotencyKey } : undefined,
  );
  if (response.error || !response.data?.id) {
    throw new Error(response.error?.message || 'Email provider did not accept the message');
  }
  return response.data;
}

export default sendEmail;
