import { z } from 'zod';

export type EventBookingMode = 'DISABLED' | 'GENERAL_TICKETS' | 'SEAT_STALL_MAP' | 'HYBRID';
export type EventTicketCategory = 'ENTRY_TICKET' | 'VIP_PASS' | 'STALL_BOOTH' | 'SEAT_ZONE' | 'SPONSOR_PASS';
export type EventVenueMapType = 'STALL_GRID' | 'SEATING_CHART' | 'CUSTOM_CANVAS';
export type EventVenueUnitType = 'SEAT' | 'STALL' | 'TABLE' | 'BOOTH';
export type EventVenueUnitStatus = 'AVAILABLE' | 'HELD' | 'BOOKED' | 'BLOCKED';
export type EventBookingStatus = 'PENDING_ADMIN' | 'CONFIRMED' | 'REJECTED' | 'EXPIRED' | 'CANCELLED';
export type EventPaymentStatus = 'NOT_REQUIRED' | 'UNPAID' | 'PENDING_PAYMENT' | 'PAID' | 'REFUND_PENDING' | 'REFUNDED';
export type EventPassStatus = 'PENDING_APPROVAL' | 'ISSUED' | 'REVOKED' | 'CHECKED_IN';

export interface EventTicketTierRecord {
  id: string;
  eventId: string;
  name: string;
  description: string;
  category: EventTicketCategory;
  priceCents: number;
  quantityTotal: number;
  quantitySold: number;
  remaining: number;
  minPerOrder: number;
  maxPerOrder: number;
  salesStartAt: string | null;
  salesEndAt: string | null;
  isActive: boolean;
  sortOrder: number;
  colorHex: string | null;
}

export interface EventVenueUnitRecord {
  id: string;
  venueMapId: string;
  tierId: string | null;
  code: string;
  label: string;
  unitType: EventVenueUnitType;
  posX: number;
  posY: number;
  width: number;
  height: number;
  status: EventVenueUnitStatus;
  heldUntil: string | null;
}

export interface VenueMapDecorItem {
  id: string;
  label: string;
  kind: 'STAGE' | 'ENTRANCE' | 'AISLE' | 'FOOD_COURT' | 'INFO';
  posX: number;
  posY: number;
  width: number;
  height: number;
}

export interface EventVenueMapRecord {
  id: string;
  eventId: string;
  name: string;
  mapType: EventVenueMapType;
  columns: number;
  rows: number;
  version: number;
  decor: VenueMapDecorItem[];
  units: EventVenueUnitRecord[];
}

export interface EventBookingItemRecord {
  id: string;
  tierId: string;
  venueUnitId: string | null;
  isActive: boolean;
  tierNameSnapshot: string;
  unitCodeSnapshot: string | null;
  unitLabelSnapshot: string | null;
  quantity: number;
  unitPriceCents: number;
  subtotalCents: number;
}

export interface EventTicketPassRecord {
  id: string;
  passCode: string;
  qrToken: string | null;
  passStatus: EventPassStatus;
  tierId: string;
  venueUnitId: string | null;
  checkedInAt: string | null;
}

export interface EventBookingRecord {
  id: string;
  bookingCode: string;
  eventId: string;
  fullName: string;
  email: string;
  phone: string;
  addressLine: string;
  zipCode: string;
  city: string;
  stateCode: string;
  stateName: string;
  country: string;
  notes: string;
  totalQuantity: number;
  totalCents: number;
  currency: string;
  bookingStatus: EventBookingStatus;
  pendingExpiresAt: string | null;
  paymentStatus: EventPaymentStatus;
  createdAt: string;
  items: EventBookingItemRecord[];
  passes: EventTicketPassRecord[];
}

export const bookingSubmissionSchema = z.object({
  idempotencyKey: z.string().trim().min(8).max(80).optional(),
  holdSessionId: z.string().trim().min(4).max(80).optional(),
  fullName: z.string().trim().min(2, 'Full name is required').max(160),
  email: z.string().trim().email('Valid email is required').max(180),
  phone: z.string().trim().min(7, 'Phone number is required').max(40),
  addressLine: z.string().trim().max(255).optional().default(''),
  zipCode: z.string().trim().regex(/^\d{5}(-\d{4})?$/, 'Valid 5-digit US ZIP code is required'),
  city: z.string().trim().min(1, 'City is required').max(120),
  stateCode: z.string().trim().min(2, 'State is required').max(16),
  stateName: z.string().trim().min(2, 'State name is required').max(80),
  notes: z.string().trim().max(1000).optional().default(''),
  generalItems: z.array(z.object({
    tierId: z.string().uuid(),
    quantity: z.number().int().min(1).max(50),
  })).optional().default([]),
  venueUnitIds: z.array(z.string().uuid()).max(50).optional().default([]),
}).refine(
  data => data.generalItems.length > 0 || data.venueUnitIds.length > 0,
  { message: 'Please select at least one ticket or seat/stall.' },
);

export const holdRequestSchema = z.object({
  holdSessionId: z.string().trim().min(4).max(80),
  venueUnitIds: z.array(z.string().uuid()).min(1).max(30),
});

export function remainingEventSpots(event: {
  totalCapacity: number | null;
  reservedTotal: number;
  tiers?: Array<{ quantityTotal: number; quantitySold: number; isActive: boolean }>;
}): number | null {
  const tierSum = (event.tiers ?? [])
    .filter(t => t.isActive)
    .reduce((acc, t) => acc + Math.max(0, t.quantityTotal - t.quantitySold), 0);
  if (event.totalCapacity !== null && event.totalCapacity !== undefined) {
    const capLeft = Math.max(0, event.totalCapacity - event.reservedTotal);
    return event.tiers?.length ? Math.min(capLeft, tierSum) : capLeft;
  }
  return event.tiers?.length ? tierSum : null;
}
