-- A key reserves exactly one checkout; existing payments remain untouched.
ALTER TABLE "payments"
  ADD COLUMN "checkout_key_hash" TEXT,
  ADD COLUMN "checkout_request_hash" TEXT,
  ADD COLUMN "checkout_state" TEXT,
  ADD COLUMN "checkout_redirect_url" TEXT;
CREATE UNIQUE INDEX "payments_checkout_key_hash_key" ON "payments"("checkout_key_hash");
