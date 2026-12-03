BEGIN;
-- AlterTable
ALTER TABLE "Post" ADD COLUMN     "metadata" JSONB NOT NULL DEFAULT '{}';

-- AlterTable
ALTER TABLE "Profile" ADD COLUMN     "address" VARCHAR(300),
ADD COLUMN     "phone" VARCHAR(50);

-- AlterTable
ALTER TABLE "TaxonomyTerm" ADD COLUMN     "color" VARCHAR(16) NOT NULL DEFAULT '#f97316',
ADD COLUMN     "description" TEXT NOT NULL DEFAULT '';

-- CreateTable
CREATE TABLE "MembershipPlan" (
    "id" UUID NOT NULL,
    "name" VARCHAR(160) NOT NULL,
    "price" DECIMAL(10,2) NOT NULL,
    "billingCycle" VARCHAR(20) NOT NULL,
    "maxEvents" INTEGER NOT NULL,
    "features" TEXT[],
    "colorTheme" VARCHAR(24) NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "MembershipPlan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Membership" (
    "accountId" UUID NOT NULL,
    "number" VARCHAR(32) NOT NULL,
    "planId" UUID NOT NULL,
    "startedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMPTZ(3),

    CONSTRAINT "Membership_pkey" PRIMARY KEY ("accountId")
);

-- CreateTable
CREATE TABLE "MembershipRequest" (
    "id" UUID NOT NULL,
    "accountId" UUID NOT NULL,
    "planId" UUID NOT NULL,
    "kind" VARCHAR(20) NOT NULL,
    "status" "ApplicationStatus" NOT NULL DEFAULT 'SUBMITTED',
    "submittedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewedAt" TIMESTAMPTZ(3),

    CONSTRAINT "MembershipRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MemberDocument" (
    "id" UUID NOT NULL,
    "accountId" UUID NOT NULL,
    "name" VARCHAR(240) NOT NULL,
    "contentType" VARCHAR(80) NOT NULL,
    "byteSize" INTEGER NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MemberDocument_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CmsEntry" (
    "key" VARCHAR(180) NOT NULL,
    "kind" VARCHAR(40) NOT NULL,
    "draft" JSONB NOT NULL,
    "published" JSONB,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "CmsEntry_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "CmsAsset" (
    "entryKey" VARCHAR(180) NOT NULL,
    "assetId" UUID NOT NULL,

    CONSTRAINT "CmsAsset_pkey" PRIMARY KEY ("entryKey","assetId")
);

-- CreateIndex
CREATE UNIQUE INDEX "MembershipPlan_name_key" ON "MembershipPlan"("name");

-- CreateIndex
CREATE UNIQUE INDEX "Membership_number_key" ON "Membership"("number");

-- CreateIndex
CREATE INDEX "Membership_planId_idx" ON "Membership"("planId");

-- CreateIndex
CREATE INDEX "MembershipRequest_status_submittedAt_id_idx" ON "MembershipRequest"("status", "submittedAt", "id");

-- CreateIndex
CREATE INDEX "MembershipRequest_accountId_submittedAt_idx" ON "MembershipRequest"("accountId", "submittedAt");

-- CreateIndex
CREATE INDEX "MembershipRequest_planId_idx" ON "MembershipRequest"("planId");

-- CreateIndex
CREATE INDEX "MemberDocument_accountId_createdAt_idx" ON "MemberDocument"("accountId", "createdAt");

-- CreateIndex
CREATE INDEX "CmsEntry_kind_key_idx" ON "CmsEntry"("kind", "key");

-- CreateIndex
CREATE INDEX "CmsAsset_assetId_idx" ON "CmsAsset"("assetId");

-- AddForeignKey
ALTER TABLE "Membership" ADD CONSTRAINT "Membership_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "Account"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Membership" ADD CONSTRAINT "Membership_planId_fkey" FOREIGN KEY ("planId") REFERENCES "MembershipPlan"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MembershipRequest" ADD CONSTRAINT "MembershipRequest_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "Account"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MembershipRequest" ADD CONSTRAINT "MembershipRequest_planId_fkey" FOREIGN KEY ("planId") REFERENCES "MembershipPlan"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MemberDocument" ADD CONSTRAINT "MemberDocument_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "Account"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CmsAsset" ADD CONSTRAINT "CmsAsset_entryKey_fkey" FOREIGN KEY ("entryKey") REFERENCES "CmsEntry"("key") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CmsAsset" ADD CONSTRAINT "CmsAsset_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "MediaAsset"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE UNIQUE INDEX "MembershipRequest_one_open" ON "MembershipRequest"("accountId") WHERE status IN ('SUBMITTED', 'IN_REVIEW');
COMMIT;
