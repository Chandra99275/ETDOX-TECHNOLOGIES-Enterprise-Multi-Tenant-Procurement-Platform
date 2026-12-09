
import { z } from "zod";

// --------------------------------------------------
// Shared validation
// --------------------------------------------------

const uuidSchema = z.string().uuid();

const shippingAddressSchema = z
  .record(z.string(), z.unknown())
  .optional();

// --------------------------------------------------
// Create Purchase Order
// POST /purchase-orders
// --------------------------------------------------

export const createPurchaseOrderSchema = z
  .object({
    purchaseRequestId: uuidSchema,

    supplierId: uuidSchema,

    paymentTerms: z
      .string()
      .trim()
      .min(1)
      .max(500)
      .optional(),

    shippingAddress: shippingAddressSchema,
  })
  .strict();

// --------------------------------------------------
// List Purchase Orders
// GET /purchase-orders
// --------------------------------------------------

export const listPurchaseOrdersSchema = z
  .object({
    status: z
      .enum([
        "DRAFT",
        "PENDING_APPROVAL",
        "APPROVED",
        "ISSUED",
        "ACKNOWLEDGED",
        "PARTIALLY_RECEIVED",
        "RECEIVED",
        "COMPLETED",
        "CLOSED",
        "CANCELLED",
      ])
      .optional(),

    limit: z.coerce
      .number()
      .int()
      .min(1)
      .max(100)
      .default(20),

    offset: z.coerce
      .number()
      .int()
      .min(0)
      .max(100000)
      .default(0),
  })
  .strict();

// --------------------------------------------------
// Purchase Order ID
// GET /purchase-orders/:id
// POST /purchase-orders/:id/approve
// POST /purchase-orders/:id/issue
// POST /purchase-orders/:id/acknowledge
// --------------------------------------------------

export const purchaseOrderIdSchema = z
  .object({
    id: uuidSchema,
  })
  .strict();

// --------------------------------------------------
// Empty Request Body
// --------------------------------------------------

export const emptyBodySchema = z
  .object({})
  .strict();
