-- Preserve the more specific availability selected on the volunteer form.
ALTER TABLE "volunteers" ADD COLUMN "availability_details" TEXT;
