-- Read-only operator report. Run with psql; see docs/checkout-recovery.md.
-- Prisma stores these timestamps as UTC timestamp without time zone.
SELECT p.id AS payment_id, p.type, p.merchant_reference, p.tracking_id,
       p.amount, p.currency, p.status AS payment_status, p.checkout_state,
       p.created_at, p.updated_at AS last_updated_at,
       o.id AS order_id, o.status AS order_status,
       'MANUAL_REVIEW' AS disposition
FROM public.payments AS p
LEFT JOIN public.orders AS o ON o.payment_id = p.id
WHERE p.provider = 'pesapal'
  AND p.type IN ('DONATION', 'SHOP')
  AND p.checkout_state IN ('SUBMITTING', 'UNKNOWN', 'RECOVERY_REQUIRED')
  AND p.updated_at <= (CURRENT_TIMESTAMP AT TIME ZONE 'UTC') - INTERVAL '30 minutes'
ORDER BY p.updated_at ASC, p.id ASC;
