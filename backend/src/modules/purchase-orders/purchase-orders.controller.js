
import { getRequestContext } from "../../middleware/auth.js";

import {
  acknowledgePurchaseOrder,
  approvePurchaseOrder,
  createPurchaseOrder,
  getPurchaseOrder,
  issuePurchaseOrder,
  listPurchaseOrders,
  newPurchaseOrderNumber,
} from "./purchase-orders.repository.js";

// --------------------------------------------------
// Shared helpers
// --------------------------------------------------

const sendSuccess = (res, data, statusCode = 200) => {
  return res.status(statusCode).json({
    success: true,
    data,
  });
};

const parsePagination = (query = {}) => {
  const parsedLimit = Number.parseInt(query.limit, 10);
  const parsedOffset = Number.parseInt(query.offset, 10);

  return {
    status: query.status || null,
    limit: Math.min(
      Math.max(Number.isNaN(parsedLimit) ? 20 : parsedLimit, 1),
      100
    ),
    offset: Math.max(
      Number.isNaN(parsedOffset) ? 0 : parsedOffset,
      0
    ),
  };
};

// --------------------------------------------------
// Create Purchase Order
// POST /purchase-orders
// --------------------------------------------------

export const create = async (req, res, next) => {
  try {
    const context = getRequestContext(req);

    const purchaseOrder = await createPurchaseOrder(
      context,
      req.body,
      newPurchaseOrderNumber()
    );

    return sendSuccess(res, purchaseOrder, 201);
  } catch (error) {
    return next(error);
  }
};

// --------------------------------------------------
// List Purchase Orders
// GET /purchase-orders
// --------------------------------------------------

export const list = async (req, res, next) => {
  try {
    const context = getRequestContext(req);
    const options = parsePagination(req.query);

    const result = await listPurchaseOrders(context, options);

    return res.status(200).json({
      success: true,
      data: result.data,
      pagination: result.pagination,
    });
  } catch (error) {
    return next(error);
  }
};

// --------------------------------------------------
// Get Purchase Order Details
// GET /purchase-orders/:id
// --------------------------------------------------

export const get = async (req, res, next) => {
  try {
    const purchaseOrder = await getPurchaseOrder(
      getRequestContext(req),
      req.params.id
    );

    return sendSuccess(res, purchaseOrder);
  } catch (error) {
    return next(error);
  }
};

// --------------------------------------------------
// Approve Purchase Order
// POST /purchase-orders/:id/approve
// --------------------------------------------------

export const approve = async (req, res, next) => {
  try {
    const purchaseOrder = await approvePurchaseOrder(
      getRequestContext(req),
      req.params.id
    );

    return sendSuccess(res, purchaseOrder);
  } catch (error) {
    return next(error);
  }
};

// --------------------------------------------------
// Issue Purchase Order
// POST /purchase-orders/:id/issue
// --------------------------------------------------

export const issue = async (req, res, next) => {
  try {
    const purchaseOrder = await issuePurchaseOrder(
      getRequestContext(req),
      req.params.id
    );

    return sendSuccess(res, purchaseOrder);
  } catch (error) {
    return next(error);
  }
};

// --------------------------------------------------
// Acknowledge Purchase Order
// POST /purchase-orders/:id/acknowledge
// --------------------------------------------------

export const acknowledge = async (req, res, next) => {
  try {
    const purchaseOrder = await acknowledgePurchaseOrder(
      getRequestContext(req),
      req.params.id
    );

    return sendSuccess(res, purchaseOrder);
  } catch (error) {
    return next(error);
  }
};
