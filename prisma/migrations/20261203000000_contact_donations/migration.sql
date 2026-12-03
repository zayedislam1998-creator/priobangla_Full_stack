BEGIN;

CREATE TYPE "ContactSubmissionStatus" AS ENUM ('NEW', 'REVIEWED', 'RESOLVED');
CREATE TYPE "DonationStatus" AS ENUM ('PENDING', 'PAID', 'CANCELLED', 'FAILED');

CREATE TABLE "ContactSubmission" (
    "id" UUID NOT NULL,
    "name" VARCHAR(160) NOT NULL,
    "email" VARCHAR(254) NOT NULL,
    "message" VARCHAR(5000) NOT NULL,
    "status" "ContactSubmissionStatus" NOT NULL DEFAULT 'NEW',
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewedAt" TIMESTAMPTZ(3),
    "reviewedBy" UUID,
    CONSTRAINT "ContactSubmission_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Donation" (
    "id" UUID NOT NULL,
    "amount" DECIMAL(10,2) NOT NULL,
    "currency" CHAR(3) NOT NULL DEFAULT 'USD',
    "status" "DonationStatus" NOT NULL DEFAULT 'PENDING',
    "paypalOrderId" VARCHAR(128),
    "paypalCaptureId" VARCHAR(128),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "paidAt" TIMESTAMPTZ(3),
    CONSTRAINT "Donation_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "Donation_paypalOrderId_key" ON "Donation"("paypalOrderId");
CREATE UNIQUE INDEX "Donation_paypalCaptureId_key" ON "Donation"("paypalCaptureId");
CREATE INDEX "ContactSubmission_status_createdAt_id_idx" ON "ContactSubmission"("status", "createdAt", "id");
CREATE INDEX "ContactSubmission_reviewedBy_reviewedAt_idx" ON "ContactSubmission"("reviewedBy", "reviewedAt");
CREATE INDEX "Donation_status_createdAt_id_idx" ON "Donation"("status", "createdAt", "id");

ALTER TABLE "ContactSubmission" ADD CONSTRAINT "ContactSubmission_reviewedBy_fkey" FOREIGN KEY ("reviewedBy") REFERENCES "Account"("id") ON DELETE SET NULL ON UPDATE CASCADE;

COMMIT;