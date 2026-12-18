CREATE TABLE "financial_reports" (
  "id" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "period" TEXT NOT NULL,
  "summary" TEXT,
  "file_path" TEXT NOT NULL,
  "is_published" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "financial_reports_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "financial_reports_is_published_createdAt_idx" ON "financial_reports" ("is_published", "createdAt");
ALTER TABLE public.financial_reports ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.financial_reports FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.financial_reports TO service_role;
