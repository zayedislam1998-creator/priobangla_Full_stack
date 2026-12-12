BEGIN;

CREATE TYPE "EventBookingMode" AS ENUM ('DISABLED', 'GENERAL_TICKETS', 'SEAT_STALL_MAP', 'HYBRID');
CREATE TYPE "EventTicketCategory" AS ENUM ('ENTRY_TICKET', 'VIP_PASS', 'STALL_BOOTH', 'SEAT_ZONE', 'SPONSOR_PASS');
CREATE TYPE "EventVenueMapType" AS ENUM ('STALL_GRID', 'SEATING_CHART', 'CUSTOM_CANVAS');
CREATE TYPE "EventVenueUnitType" AS ENUM ('SEAT', 'STALL', 'TABLE', 'BOOTH');
CREATE TYPE "EventVenueUnitStatus" AS ENUM ('AVAILABLE', 'HELD', 'BOOKED', 'BLOCKED');
CREATE TYPE "EventBookingStatus" AS ENUM ('PENDING_ADMIN', 'CONFIRMED', 'REJECTED', 'EXPIRED', 'CANCELLED');
CREATE TYPE "EventPaymentStatus" AS ENUM ('NOT_REQUIRED', 'UNPAID', 'PENDING_PAYMENT', 'PAID', 'REFUND_PENDING', 'REFUNDED');
CREATE TYPE "EventPassStatus" AS ENUM ('PENDING_APPROVAL', 'ISSUED', 'REVOKED', 'CHECKED_IN');

ALTER TABLE "Event"
  ADD COLUMN "hostedBy" VARCHAR(180),
  ADD COLUMN "organizerEmail" VARCHAR(180),
  ADD COLUMN "organizerPhone" VARCHAR(40),
  ADD COLUMN "venueName" VARCHAR(200),
  ADD COLUMN "venueAddress" VARCHAR(300),
  ADD COLUMN "bookingMode" "EventBookingMode" NOT NULL DEFAULT 'DISABLED',
  ADD COLUMN "totalCapacity" INTEGER,
  ADD COLUMN "reservedTotal" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "requireApproval" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "pendingHoldHours" INTEGER NOT NULL DEFAULT 48,
  ADD COLUMN "salesStartAt" TIMESTAMPTZ(3),
  ADD COLUMN "salesEndAt" TIMESTAMPTZ(3),
  ADD COLUMN "isPaid" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "currency" VARCHAR(8) NOT NULL DEFAULT 'USD',
  ADD COLUMN "showRemainingCount" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "qrPublicUrl" VARCHAR(300);

CREATE TABLE "EventTicketTier" (
  "id" UUID NOT NULL,
  "eventId" UUID NOT NULL,
  "name" VARCHAR(120) NOT NULL,
  "description" TEXT,
  "category" "EventTicketCategory" NOT NULL DEFAULT 'ENTRY_TICKET',
  "priceCents" INTEGER NOT NULL DEFAULT 0,
  "quantityTotal" INTEGER NOT NULL,
  "quantitySold" INTEGER NOT NULL DEFAULT 0,
  "minPerOrder" INTEGER NOT NULL DEFAULT 1,
  "maxPerOrder" INTEGER NOT NULL DEFAULT 10,
  "salesStartAt" TIMESTAMPTZ(3),
  "salesEndAt" TIMESTAMPTZ(3),
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "colorHex" VARCHAR(16),
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "EventTicketTier_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "EventTicketTier_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "EventTicketTier_eventId_isActive_sortOrder_idx" ON "EventTicketTier"("eventId", "isActive", "sortOrder");

CREATE TABLE "EventVenueMap" (
  "id" UUID NOT NULL,
  "eventId" UUID NOT NULL,
  "name" VARCHAR(160) NOT NULL,
  "mapType" "EventVenueMapType" NOT NULL DEFAULT 'STALL_GRID',
  "columns" INTEGER NOT NULL DEFAULT 10,
  "rows" INTEGER NOT NULL DEFAULT 6,
  "version" INTEGER NOT NULL DEFAULT 1,
  "layoutJson" JSONB NOT NULL DEFAULT '{}'::jsonb,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "EventVenueMap_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "EventVenueMap_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "EventVenueMap_eventId_idx" ON "EventVenueMap"("eventId");

CREATE TABLE "EventVenueUnit" (
  "id" UUID NOT NULL,
  "venueMapId" UUID NOT NULL,
  "tierId" UUID,
  "code" VARCHAR(32) NOT NULL,
  "label" VARCHAR(80) NOT NULL,
  "unitType" "EventVenueUnitType" NOT NULL DEFAULT 'STALL',
  "posX" INTEGER NOT NULL DEFAULT 0,
  "posY" INTEGER NOT NULL DEFAULT 0,
  "width" INTEGER NOT NULL DEFAULT 1,
  "height" INTEGER NOT NULL DEFAULT 1,
  "status" "EventVenueUnitStatus" NOT NULL DEFAULT 'AVAILABLE',
  "heldUntil" TIMESTAMPTZ(3),
  "heldSessionId" VARCHAR(80),
  CONSTRAINT "EventVenueUnit_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "EventVenueUnit_venueMapId_fkey" FOREIGN KEY ("venueMapId") REFERENCES "EventVenueMap"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "EventVenueUnit_tierId_fkey" FOREIGN KEY ("tierId") REFERENCES "EventTicketTier"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "EventVenueUnit_venueMapId_code_key" ON "EventVenueUnit"("venueMapId", "code");
CREATE INDEX "EventVenueUnit_venueMapId_status_idx" ON "EventVenueUnit"("venueMapId", "status");
CREATE INDEX "EventVenueUnit_tierId_idx" ON "EventVenueUnit"("tierId");

CREATE TABLE "EventBooking" (
  "id" UUID NOT NULL,
  "bookingCode" VARCHAR(24) NOT NULL,
  "lookupTokenHash" VARCHAR(64) NOT NULL,
  "idempotencyKey" VARCHAR(80),
  "eventId" UUID NOT NULL,
  "accountId" UUID,
  "fullName" VARCHAR(160) NOT NULL,
  "email" VARCHAR(180) NOT NULL,
  "phone" VARCHAR(40) NOT NULL,
  "addressLine" VARCHAR(255),
  "zipCode" VARCHAR(20) NOT NULL,
  "city" VARCHAR(120) NOT NULL,
  "stateCode" VARCHAR(16) NOT NULL,
  "stateName" VARCHAR(80) NOT NULL,
  "country" VARCHAR(4) NOT NULL DEFAULT 'US',
  "notes" TEXT,
  "totalQuantity" INTEGER NOT NULL,
  "totalCents" INTEGER NOT NULL DEFAULT 0,
  "currency" VARCHAR(8) NOT NULL DEFAULT 'USD',
  "bookingStatus" "EventBookingStatus" NOT NULL DEFAULT 'PENDING_ADMIN',
  "pendingExpiresAt" TIMESTAMPTZ(3),
  "paymentStatus" "EventPaymentStatus" NOT NULL DEFAULT 'NOT_REQUIRED',
  "paymentProvider" VARCHAR(40),
  "paymentRef" VARCHAR(160),
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "EventBooking_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "EventBooking_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "EventBooking_bookingCode_key" ON "EventBooking"("bookingCode");
CREATE UNIQUE INDEX "EventBooking_idempotencyKey_key" ON "EventBooking"("idempotencyKey");
CREATE INDEX "EventBooking_eventId_bookingStatus_createdAt_idx" ON "EventBooking"("eventId", "bookingStatus", "createdAt");
CREATE INDEX "EventBooking_email_idx" ON "EventBooking"("email");

CREATE TABLE "EventBookingItem" (
  "id" UUID NOT NULL,
  "bookingId" UUID NOT NULL,
  "tierId" UUID NOT NULL,
  "venueUnitId" UUID,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "tierNameSnapshot" VARCHAR(120) NOT NULL,
  "unitCodeSnapshot" VARCHAR(32),
  "unitLabelSnapshot" VARCHAR(80),
  "quantity" INTEGER NOT NULL,
  "unitPriceCents" INTEGER NOT NULL DEFAULT 0,
  "subtotalCents" INTEGER NOT NULL DEFAULT 0,
  CONSTRAINT "EventBookingItem_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "EventBookingItem_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "EventBooking"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "EventBookingItem_tierId_fkey" FOREIGN KEY ("tierId") REFERENCES "EventTicketTier"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "EventBookingItem_venueUnitId_fkey" FOREIGN KEY ("venueUnitId") REFERENCES "EventVenueUnit"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX "EventBookingItem_bookingId_idx" ON "EventBookingItem"("bookingId");
CREATE INDEX "EventBookingItem_tierId_isActive_idx" ON "EventBookingItem"("tierId", "isActive");
CREATE INDEX "EventBookingItem_venueUnitId_isActive_idx" ON "EventBookingItem"("venueUnitId", "isActive");
CREATE UNIQUE INDEX "EventBookingItem_active_unit_uidx" ON "EventBookingItem"("venueUnitId") WHERE "isActive" = true AND "venueUnitId" IS NOT NULL;

CREATE TABLE "EventTicketPass" (
  "id" UUID NOT NULL,
  "bookingId" UUID NOT NULL,
  "bookingItemId" UUID NOT NULL,
  "tierId" UUID NOT NULL,
  "venueUnitId" UUID,
  "passCode" VARCHAR(32) NOT NULL,
  "qrToken" VARCHAR(64),
  "passStatus" "EventPassStatus" NOT NULL DEFAULT 'PENDING_APPROVAL',
  "checkedInAt" TIMESTAMPTZ(3),
  "checkedInByAccountId" UUID,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "EventTicketPass_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "EventTicketPass_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "EventBooking"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "EventTicketPass_bookingItemId_fkey" FOREIGN KEY ("bookingItemId") REFERENCES "EventBookingItem"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "EventTicketPass_tierId_fkey" FOREIGN KEY ("tierId") REFERENCES "EventTicketTier"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "EventTicketPass_venueUnitId_fkey" FOREIGN KEY ("venueUnitId") REFERENCES "EventVenueUnit"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "EventTicketPass_passCode_key" ON "EventTicketPass"("passCode");
CREATE UNIQUE INDEX "EventTicketPass_qrToken_key" ON "EventTicketPass"("qrToken");
CREATE INDEX "EventTicketPass_bookingId_idx" ON "EventTicketPass"("bookingId");
CREATE INDEX "EventTicketPass_passStatus_idx" ON "EventTicketPass"("passStatus");

COMMIT;
