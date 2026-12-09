
import {
  acknowledgePurchaseOrder,
  approvePurchaseOrder,
  createPurchaseOrder,
  getPurchaseOrder,
  issuePurchaseOrder,
  listPurchaseOrders,
  newPurchaseOrderNumber,
} from "./purchase-orders.repository.js";

import { AppError } from "../../utils/errors.js";

// --------------------------------------------------
// Constants
// --------------------------------------------------

const ALLOWED_ROLES = {
  CREATE: [
    "admin",
    "procurement_manager",
    "procurement_specialist",
    "manager",
  ],
  READ: [
    "admin",
    "procurement_manager",
    "procurement_specialist",
    "manager",
    "finance",
    "employee",
  ],
  APPROVE: [
    "admin",
    "procurement_manager",
    "manager",
  ],
  ISSUE: [
    "admin",
    "procurement_manager",
    "procurement_specialist",
  ],
  ACKNOWLEDGE: [
    "admin",
    "procurement_manager",
    "procurement_specialist",
  ],
};

// --------------------------------------------------
// Shared helpers
// --------------------------------------------------

function getRole(context) {
  const role =
    context?.role ||
    context?.roleName ||
    context?.role_name ||
    context?.roles?.[0];

  return String(
    typeof role === "object"
      ? role.name || role.role_name || ""
      : role || ""
  )
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "_");
}

function requireContext(context) {
  if (!context?.tenantId || !context?.userId) {
    throw new AppError(
      401,
      "UNAUTHORIZED",
      "Authenticated tenant and user context are required"
    );
  }
}

function requireRole(context, allowedRoles) {
  requireContext(context);

  const role = getRole(context);

  if (!allowedRoles.includes(role)) {
    throw new AppError(
      403,
      "FORBIDDEN",
      "You do not have permission to perform this purchase-order action"
    );
  }
}

function validateId(id) {
  if (
    typeof id !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)
  ) {
    throw new AppError(
      400,
      "INVALID_PURCHASE_ORDER_ID",
      "A valid purchase-order ID is required"
    );
  }
}

// --------------------------------------------------
// Create Purchase Order
// --------------------------------------------------

export async function createOrder(context, input) {
  requireRole(context, ALLOWED_ROLES.CREATE);

  if (!input?.purchaseRequestId || !input?.supplierId) {
    throw new AppError(
      400,
      "INVALID_PURCHASE_ORDER",
      "Purchase request ID and supplier ID are required"
    );
  }

  return createPurchaseOrder(
    context,
    input,
    newPurchaseOrderNumber()
  );
}

// --------------------------------------------------
// List Purchase Orders
// --------------------------------------------------

export async function listOrders(context, options = {}) {
  requireRole(context, ALLOWED_ROLES.READ);

  const limit = Math.min(
    Math.max(Number.parseInt(options.limit, 10) || 20, 1),
    100
  );

  const offset = Math.max(
    Number.parseInt(options.offset, 10) || 0,
    0
  );

  return listPurchaseOrders(context, {
    status: options.status || null,
    limit,
    offset,
  });
}

// --------------------------------------------------
// Get Purchase Order
// --------------------------------------------------

export async function getOrder(context, id) {
  requireRole(context, ALLOWED_ROLES.READ);
  validateId(id);

  return getPurchaseOrder(context, id);
}

// --------------------------------------------------
// Approve Purchase Order
// --------------------------------------------------

export async function approveOrder(context, id) {
  requireRole(context, ALLOWED_ROLES.APPROVE);
  validateId(id);

  return approvePurchaseOrder(context, id);
}

// --------------------------------------------------
// Issue Purchase Order
// --------------------------------------------------

export async function issueOrder(context, id) {
  requireRole(context, ALLOWED_ROLES.ISSUE);
  validateId(id);

  return issuePurchaseOrder(context, id);
}

// --------------------------------------------------
// Acknowledge Purchase Order
// --------------------------------------------------

export async function acknowledgeOrder(context, id) {
  requireRole(context, ALLOWED_ROLES.ACKNOWLEDGE);
  validateId(id);

  return acknowledgePurchaseOrder(context, id);
}
