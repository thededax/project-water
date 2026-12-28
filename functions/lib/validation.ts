import { z } from 'zod';
import { isValidDateStr } from './ids';

export const DAY_OF_WEEK_VALUES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;
export const JAR_STATUS_VALUES = [
  'AVAILABLE_AT_PLANT',
  'RESERVED_FOR_DELIVERY',
  'ASSIGNED_TO_DELIVERY_STAFF',
  'WITH_CUSTOMER',
  'EMPTY_AWAITING_COLLECTION',
  'RETURNED_TO_PLANT',
  'UNDER_INSPECTION',
  'DAMAGED',
  'MISSING',
  'RETIRED',
] as const;

export const ORDER_STATUS_VALUES = [
  'Pending',
  'Accepted',
  'Preparing',
  'Out for Delivery',
  'Delivered',
  'Failed',
  'Cancelled',
] as const;

export const SLOT_CODES = ['SLOT_MORNING', 'SLOT_AFTERNOON', 'SLOT_EVENING'] as const;

export const indianMobileSchema = z.string().trim().regex(/^[6-9]\d{9}$/, 'Must be a valid 10-digit Indian mobile number');
export const pincodeSchema = z.string().trim().regex(/^\d{6}$/, 'Pincode must be 6 digits');
export const utrSchema = z.string().trim().regex(/^[A-Za-z0-9]{8,22}$/, 'UPI UTR must be 8-22 alphanumeric characters');
export const dateStrSchema = z.string().trim().refine(isValidDateStr, 'Date must be valid YYYY-MM-DD');

// #3 POST /auth/register (strictly rejects role, supplierId, customerId!)
export const registerSchema = z
  .object({
    name: z.string().trim().min(2).max(80),
    mobile: indianMobileSchema,
    address: z.string().trim().min(5).max(200),
    serviceAreaId: z.string().trim().min(1).max(64),
    landmark: z.string().trim().max(100).optional(),
  })
  .strict();

// #5 PATCH /me
export const patchMeSchema = z
  .object({
    name: z.string().trim().min(2).max(80).optional(),
    phone: indianMobileSchema.optional(),
    address: z.string().trim().min(5).max(200).optional(),
    serviceAreaId: z.string().trim().min(1).max(64).optional(),
    landmark: z.string().trim().max(100).optional(),
  })
  .strict();

// #7 PATCH /admin/supplier
export const patchSupplierSchema = z
  .object({
    name: z.string().trim().min(2).max(120).optional(),
    phone: indianMobileSchema.optional(),
    address: z.string().trim().min(5).max(240).optional(),
    fssaiLicense: z.string().trim().max(64).nullable().optional(),
    pricePerCanPaise: z.number().int().positive().max(100_000).optional(),
    jarDepositPaise: z.number().int().min(0).max(500_000).optional(),
    upiVpa: z.string().trim().max(100).nullable().optional(),
    upiPayeeName: z.string().trim().max(100).nullable().optional(),
    maxOrderQty: z.number().int().min(1).max(100).optional(),
  })
  .strict();

// #8 POST /admin/service-areas
export const createServiceAreaSchema = z
  .object({
    locality: z.string().trim().min(2).max(80),
    pincode: pincodeSchema,
  })
  .strict();

// #9 PATCH /admin/service-areas/:id
export const patchServiceAreaSchema = z
  .object({
    locality: z.string().trim().min(2).max(80).optional(),
    pincode: pincodeSchema.optional(),
    status: z.enum(['Active', 'Inactive']).optional(),
  })
  .strict();

// #10 POST /admin/delivery-slots
export const createSlotSchema = z
  .object({
    code: z.enum(SLOT_CODES),
    label: z.string().trim().min(2).max(60),
    timeRange: z.string().trim().min(3).max(60),
    sortOrder: z.number().int().min(1).max(20).optional(),
  })
  .strict();

// #11 PATCH /admin/delivery-slots/:id
export const patchSlotSchema = z
  .object({
    label: z.string().trim().min(2).max(60).optional(),
    timeRange: z.string().trim().min(3).max(60).optional(),
    sortOrder: z.number().int().min(1).max(20).optional(),
    status: z.enum(['Active', 'Inactive']).optional(),
  })
  .strict();

// #13 POST /admin/customers
export const createCustomerSchema = z
  .object({
    name: z.string().trim().min(2).max(80),
    mobile: indianMobileSchema,
    email: z.string().trim().email().max(120).optional(),
    address: z.string().trim().min(5).max(200),
    serviceAreaId: z.string().trim().min(1).max(64),
    landmark: z.string().trim().max(100).optional(),
  })
  .strict();

// #15 PATCH /admin/customers/:id
export const patchCustomerSchema = z
  .object({
    name: z.string().trim().min(2).max(80).optional(),
    mobile: indianMobileSchema.optional(),
    email: z.string().trim().email().max(120).nullable().optional(),
    address: z.string().trim().min(5).max(200).optional(),
    serviceAreaId: z.string().trim().min(1).max(64).optional(),
    landmark: z.string().trim().max(100).nullable().optional(),
    status: z.enum(['Active', 'Inactive']).optional(),
  })
  .strict();

// #16 POST /admin/customers/:id/deposits
export const createDepositEntrySchema = z
  .object({
    entryType: z.enum(['DEPOSIT_COLLECTED', 'DEPOSIT_REFUNDED', 'DAMAGE_DEDUCTION', 'DEPOSIT_ADJUSTMENT']),
    amountPaise: z.number().int().positive().max(10_000_000),
    signedNegative: z.boolean().optional(),
    method: z.enum(['Cash', 'UPI', 'Bank Transfer', 'Adjustment']),
    jarId: z.string().trim().max(64).optional(),
    reference: z.string().trim().max(80).optional(),
    note: z.string().trim().max(250).optional(),
  })
  .strict();

// #18 POST /admin/staff
export const createStaffSchema = z
  .object({
    name: z.string().trim().min(2).max(80),
    mobile: indianMobileSchema,
    email: z.string().trim().email().max(120),
    vehicleNumber: z.string().trim().max(32).optional(),
    serviceAreaIds: z.array(z.string().trim().min(1).max(64)).max(20).default([]),
  })
  .strict();

// #19 PATCH /admin/staff/:id
export const patchStaffSchema = z
  .object({
    name: z.string().trim().min(2).max(80).optional(),
    mobile: indianMobileSchema.optional(),
    vehicleNumber: z.string().trim().max(32).nullable().optional(),
    serviceAreaIds: z.array(z.string().trim().min(1).max(64)).max(20).optional(),
    status: z.enum(['Active', 'On Leave', 'Inactive']).optional(),
  })
  .strict();

// #22 POST /orders
export const createOrderSchema = z
  .object({
    customerId: z.string().trim().min(1).max(64).optional(),
    productId: z.string().trim().min(1).max(64).optional(),
    quantity: z.number().int().min(1).max(100),
    deliveryDate: dateStrSchema,
    slotId: z.string().trim().min(1).max(64),
    expectedEmptyJars: z.number().int().min(0).max(100).optional(),
    instructions: z.string().trim().max(300).optional(),
  })
  .strict();

// #24 POST /orders/:id/transition
export const orderTransitionSchema = z
  .object({
    toStatus: z.enum(['Accepted', 'Preparing', 'Cancelled', 'Failed']),
    reason: z.string().trim().max(300).optional(),
  })
  .strict();

// #25 POST /admin/orders/:id/assign
export const assignOrderSchema = z
  .object({
    staffId: z.string().trim().min(1).max(64),
    jarIds: z.array(z.string().trim().min(1).max(64)).max(100).optional(),
    startNow: z.boolean().optional(),
  })
  .strict();

// #28 POST /admin/orders/:id/complete-exception
export const completeExceptionSchema = z
  .object({
    reason: z.string().trim().min(10).max(300),
  })
  .strict();

// #29 POST /staff/orders/:id/report-issue
export const reportIssueSchema = z
  .object({
    reason: z.string().trim().min(5).max(300),
    markFailed: z.boolean().optional(),
  })
  .strict();

// #59 POST /staff/orders/:id/report-collection (DEC-06)
export const reportCollectionSchema = z
  .object({
    method: z.enum(['Cash', 'UPI']),
    amountPaise: z.number().int().positive().max(10_000_000),
    upiUtrRef: utrSchema.optional(),
    note: z.string().trim().max(250).optional(),
  })
  .strict()
  .refine((d) => (d.method === 'Cash' ? !d.upiUtrRef : true), {
    message: 'UPI reference is only allowed when method is UPI',
    path: ['upiUtrRef'],
  });

// #31 POST /subscriptions
export const createSubscriptionSchema = z
  .object({
    customerId: z.string().trim().min(1).max(64).optional(),
    productId: z.string().trim().min(1).max(64).optional(),
    cansPerDelivery: z.number().int().min(1).max(10),
    deliveryDays: z.array(z.enum(DAY_OF_WEEK_VALUES)).min(1).max(7),
    slotId: z.string().trim().min(1).max(64),
    startDate: dateStrSchema,
  })
  .strict();

// #33 PATCH /subscriptions/:id
export const patchSubscriptionSchema = z
  .object({
    cansPerDelivery: z.number().int().min(1).max(10).optional(),
    deliveryDays: z.array(z.enum(DAY_OF_WEEK_VALUES)).min(1).max(7).optional(),
    slotId: z.string().trim().min(1).max(64).optional(),
  })
  .strict();

// #34 POST /subscriptions/:id/status
export const subscriptionStatusSchema = z
  .object({
    status: z.enum(['Active', 'Paused', 'Cancelled']),
  })
  .strict();

// #36 POST /scheduled-deliveries/:id/skip
export const skipDeliverySchema = z
  .object({
    reason: z.string().trim().max(200).optional(),
  })
  .strict();

// #37 POST /admin/subscriptions/materialize
export const materializeSchema = z
  .object({
    targetDate: dateStrSchema.optional(),
    extendHorizon: z.boolean().optional(),
  })
  .strict();

// #40 POST /customer/payments/:id/submit-upi
export const submitUpiSchema = z
  .object({
    amountPaise: z.number().int().positive().max(10_000_000),
    upiUtrRef: utrSchema,
    note: z.string().trim().max(250).optional(),
  })
  .strict();

// #41 POST /admin/payments/:id/entries
export const createPaymentEntrySchema = z
  .object({
    entryType: z.enum(['PAYMENT', 'REFUND', 'CREDIT_ADJUSTMENT']),
    amountPaise: z.number().int().positive().max(10_000_000),
    method: z.enum(['Cash', 'UPI', 'Bank Transfer', 'Adjustment']),
    note: z.string().trim().max(250).optional(),
    upiUtrRef: utrSchema.optional(),
  })
  .strict();

// #42 POST /admin/payment-entries/:entryId/verify
export const verifyPaymentEntrySchema = z
  .object({
    decision: z.enum(['Verified', 'Rejected']),
    rejectionReason: z.string().trim().max(250).optional(),
  })
  .strict()
  .refine((d) => (d.decision === 'Rejected' ? Boolean(d.rejectionReason && d.rejectionReason.length >= 3) : true), {
    message: 'Rejection reason is required when rejecting an entry',
    path: ['rejectionReason'],
  });

// #45 POST /admin/jars
export const createJarsSchema = z
  .object({
    count: z.number().int().min(1).max(50),
    notes: z.string().trim().max(200).optional(),
  })
  .strict();

// #47 POST /admin/jars/:id/rotate-token
export const rotateJarTokenSchema = z
  .object({
    reason: z.string().trim().min(5).max(200),
  })
  .strict();

// #48 POST /admin/jars/:id/transition
export const jarTransitionSchema = z
  .object({
    toStatus: z.enum(JAR_STATUS_VALUES),
    notes: z.string().trim().max(250).optional(),
  })
  .strict();

// #49 POST /customer/jars/:id/request-pickup
export const requestPickupSchema = z
  .object({
    note: z.string().trim().max(250).optional(),
  })
  .strict();

// #50, #51 POST /staff/scans/{deliver,collect}
export const scanActionSchema = z
  .object({
    orderId: z.string().trim().min(1).max(64),
    code: z.string().trim().min(3).max(128),
    source: z.enum(['ONLINE', 'MANUAL_ENTRY']).optional(),
    clientScannedAt: z.string().trim().max(64).optional(),
  })
  .strict();

// #52 POST /scans/sync
export const syncScansSchema = z
  .object({
    items: z
      .array(
        z
          .object({
            idempotencyKey: z.string().trim().min(8).max(128),
            mode: z.enum(['DELIVER', 'COLLECT']),
            orderId: z.string().trim().min(1).max(64),
            code: z.string().trim().min(3).max(128),
            source: z.enum(['OFFLINE_SYNC', 'MANUAL_ENTRY']).optional(),
            clientScannedAt: z.string().trim().max(64).optional(),
          })
          .strict()
      )
      .min(1)
      .max(25),
  })
  .strict();
