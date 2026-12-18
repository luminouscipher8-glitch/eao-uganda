BEGIN;

-- Payment and order records must only be managed by the trusted backend.
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.donations ENABLE ROW LEVEL SECURITY;

-- Remove any public Data API write access if it exists in a deployed database.
REVOKE SELECT, INSERT, UPDATE, DELETE ON public.payments FROM anon, authenticated;
REVOKE SELECT, INSERT, UPDATE, DELETE ON public.orders FROM anon, authenticated;
REVOKE INSERT ON public.donations FROM anon, authenticated;

-- The backend service-role credential needs the operations used by the
-- payment and order reconciliation flows. No DELETE privileges are granted.
GRANT SELECT, INSERT, UPDATE ON public.payments TO service_role;
GRANT SELECT, INSERT, UPDATE ON public.orders TO service_role;

-- Donations are reconciled only after the backend verifies PesaPal status.
-- Direct public inserts through the Data API must not create ledger records.
DROP POLICY IF EXISTS "Public can create donations"
ON public.donations;

COMMIT;
