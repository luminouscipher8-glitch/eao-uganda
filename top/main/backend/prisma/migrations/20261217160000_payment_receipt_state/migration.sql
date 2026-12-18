-- A durable receipt state lets the backend retry after an interrupted send.
ALTER TABLE "payments"
  ADD COLUMN "receipt_pending" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "receipt_sent_at" TIMESTAMP(3),
  ADD COLUMN "receipt_claimed_until" TIMESTAMP(3);

CREATE INDEX "payments_receipt_retry_idx"
  ON "payments" ("created_at")
  WHERE "receipt_pending" = true AND "receipt_sent_at" IS NULL;
