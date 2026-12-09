
import {
  listApprovals as repositoryListApprovals,
  findApprovalById,
  decideApproval as repositoryDecideApproval,
  getApprovalHistory,
} from "./approvals.repository.js";

/**
 * Normalize role names:
 * "Finance Manager" -> "finance_manager"
 * "Procurement Manager" -> "procurement_manager"
 */
function normalizeRole(role) {
  if (typeof role === "object" && role !== null) {
    role = role.name ?? role.role ?? role.role_name ?? "";
  }

  return String(role ?? "")
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");
}

/**
 * Collect all roles assigned to the authenticated user.
 */
function getRoles(user) {
  const roles = new Set();

  const directRoles = [
    user?.role,
    user?.roleName,
    user?.role_name,
  ];

  for (const role of directRoles) {
    const normalized = normalizeRole(role);
    if (normalized) roles.add(normalized);
  }

  if (Array.isArray(user?.roles)) {
    for (const role of user.roles) {
      const normalized = normalizeRole(role);
      if (normalized) roles.add(normalized);
    }
  }

  return roles;
}

function requireAuthenticatedUser(user) {
  const userId = user?.id ?? user?.userId ?? user?.user_id;

  if (!userId) {
    const error = new Error("Authentication is required.");
    error.statusCode = 401;
    throw error;
  }

  const tenantId = user?.tenantId ?? user?.tenant_id;

  if (!tenantId) {
    const error = new Error("Tenant context is missing for this user.");
    error.statusCode = 403;
    throw error;
  }
}

/**
 * Roles permitted to make decisions through the legacy approvals API.
 *
 * Finance: review and approve/reject requests.
 * Procurement Manager: review and approve/reject requests.
 * Admin/Manager: existing administrative approval access.
 */
function requireReviewer(user) {
  requireAuthenticatedUser(user);

  const roles = getRoles(user);

  const allowedRoles = [
    "admin",
    "organization_admin",
    "manager",
    "department_manager",
    "finance",
    "finance_manager",
    "procurement_manager",
  ];

  const authorized = allowedRoles.some((role) => roles.has(role));

  if (!authorized) {
    const error = new Error(
      `You do not have permission to approve or reject procurement requests. Your roles: ${
        [...roles].join(", ") || "none"
      }.`,
    );

    error.statusCode = 403;
    throw error;
  }
}

export async function listApprovals(user, filters = {}) {
  requireAuthenticatedUser(user);

  const normalizedFilters = {
    status: filters.status || undefined,
    search: filters.search?.trim() || undefined,
    page: filters.page,
    limit: filters.limit,
  };

  return repositoryListApprovals(user, normalizedFilters);
}

export async function getApproval(user, requestId) {
  requireAuthenticatedUser(user);

  const request = await findApprovalById(user, requestId);

  if (!request) {
    const error = new Error("Procurement request not found.");
    error.statusCode = 404;
    throw error;
  }

  return request;
}

export async function approveRequest(user, requestId, comments = "") {
  requireReviewer(user);

  return repositoryDecideApproval(
    user,
    requestId,
    "approve",
    comments,
  );
}

export async function rejectRequest(user, requestId, comments = "") {
  requireReviewer(user);

  const rejectionReason = String(comments ?? "").trim();

  if (!rejectionReason) {
    const error = new Error("A rejection reason is required.");
    error.statusCode = 400;
    throw error;
  }

  return repositoryDecideApproval(
    user,
    requestId,
    "reject",
    rejectionReason,
  );
}

export async function getHistory(user, requestId) {
  requireAuthenticatedUser(user);

  return getApprovalHistory(user, requestId);
}
