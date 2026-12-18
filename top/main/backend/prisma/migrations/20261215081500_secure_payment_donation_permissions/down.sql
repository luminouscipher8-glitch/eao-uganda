BEGIN;

-- Reverse the least-privilege backend grants.
REVOKE SELECT, INSERT, UPDATE ON public.payments FROM service_role;
REVOKE SELECT, INSERT, UPDATE ON public.orders FROM service_role;

-- Restore the former public donation insert behavior only in a deliberate rollback.
GRANT INSERT ON public.donations TO anon, authenticated;
CREATE POLICY "Public can create donations"
ON public.donations FOR INSERT TO anon, authenticated
WITH CHECK ("amount" > 0);

COMMIT;
