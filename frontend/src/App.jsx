import React, { useMemo } from "react";
import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
  useLocation,
} from "react-router-dom";

import LandingPage from "./pages/LandingPage";
import LoginPage from "./pages/LoginPage";

import EmployeePage from "./pages/employeepage";
import ManagerPage from "./pages/ManagerPage";
import FinancePage from "./pages/FinancePage";
import AdminPage from "./pages/AdminPage";

import ProcurementManagerPage from "./pages/ProcurementManagerPage";
import ProcurementSpecialistPage from "./pages/ProcurementSpecialistPage";

import PlatformAdminPage from "./pages/PlatformAdminPage";
import SupplierPage from "./pages/SupplierPage";
import AuditorPage from "./pages/AuditorPage";

// ============================================================
// AUTH STORAGE HELPERS
// ============================================================

const getToken = () =>
  localStorage.getItem("accessToken") ||
  localStorage.getItem("token") ||
  localStorage.getItem("authToken") ||
  "";

const readStoredObject = (key) => {
  try {
    const value = localStorage.getItem(key);
    if (!value) return null;
    return JSON.parse(value);
  } catch {
    return null;
  }
};

const getStoredUser = () => {
  const candidates = [
    readStoredObject("user"),
    readStoredObject("currentUser"),
    readStoredObject("authUser"),
    readStoredObject("profile"),
  ];

  for (const candidate of candidates) {
    if (candidate && typeof candidate === "object") return candidate;
  }

  return {};
};

// ============================================================
// JWT FALLBACK
// Used only to recover role information on a browser refresh
// when the app has stored the token but not the user object.
// ============================================================

const getTokenPayload = () => {
  try {
    const token = getToken();
    const parts = token.split(".");
    if (parts.length !== 3) return {};

    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64.padEnd(
      base64.length + ((4 - (base64.length % 4)) % 4),
      "="
    );

    return JSON.parse(atob(padded));
  } catch {
    return {};
  }
};

// ============================================================
// ROLE NORMALIZATION
// ============================================================

const normalizeRole = (value) => {
  if (!value) return "";

  if (typeof value === "object") {
    value =
      value.name ||
      value.slug ||
      value.code ||
      value.role ||
      value.role_name ||
      value.roleName ||
      value.key ||
      "";
  }

  return String(value)
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");
};

const addRoleValue = (value, output) => {
  if (!value) return;

  if (Array.isArray(value)) {
    value.forEach((item) => addRoleValue(item, output));
    return;
  }

  if (typeof value === "object") {
    const normalized = normalizeRole(value);
    if (normalized) output.add(normalized);

    // Common nested role structures returned by auth APIs.
    [
      "name",
      "slug",
      "code",
      "role",
      "role_name",
      "roleName",
      "key",
    ].forEach((key) => {
      if (value[key] && typeof value[key] !== "object") {
        addRoleValue(value[key], output);
      }
    });
    return;
  }

  const normalized = normalizeRole(value);
  if (normalized) output.add(normalized);
};

// ============================================================
// GET USER ROLES
// Supports common API response shapes and JWT role claims.
// ============================================================

const getUserRoles = () => {
  const user = getStoredUser();
  const tokenPayload = getTokenPayload();
  const roles = new Set();

  const sources = [
    user,
    user?.user,
    user?.data,
    user?.data?.user,
    user?.profile,
    user?.account,
    tokenPayload,
    tokenPayload?.user,
    tokenPayload?.data,
  ].filter(Boolean);

  sources.forEach((source) => {
    if (typeof source !== "object") return;

    [
      "role",
      "userRole",
      "user_role",
      "user_type",
      "userType",
      "role_name",
      "roleName",
      "primaryRole",
      "primary_role",
      "roles",
      "permissions?.role",
      "account?.role",
    ].forEach((key) => {
      // Explicitly handle nested keys rather than evaluating a path string.
      if (key === "permissions?.role") {
        addRoleValue(source.permissions?.role, roles);
      } else if (key === "account?.role") {
        addRoleValue(source.account?.role, roles);
      } else {
        addRoleValue(source[key], roles);
      }
    });

    // Some JWTs/auth APIs use these claim names.
    addRoleValue(source.authorities, roles);
    addRoleValue(source.realm_access?.roles, roles);
    addRoleValue(source.resource_access?.roles, roles);
  });

  return [...roles];
};

// ============================================================
// ROLE DASHBOARD ROUTES
// ============================================================

const roleRoutes = {
  platform_admin: "/platform-admin/dashboard",

  admin: "/admin/dashboard",
  organization_admin: "/admin/dashboard",

  procurement_manager: "/procurement-manager/dashboard",
  procurement_specialist: "/procurement-specialist/dashboard",

  auditor: "/auditor/dashboard",

  supplier: "/supplier/dashboard",
  supplier_user: "/supplier/dashboard",

  finance: "/finance/dashboard",
  finance_manager: "/finance/dashboard",

  manager: "/manager/dashboard",
  department_manager: "/manager/dashboard",

  employee: "/employee/dashboard",
  requester: "/employee/dashboard",
};

// Higher priority is used only for generic /dashboard redirects.
// It does not override a dashboard route the user is already allowed to view.
const rolePriority = [
  "platform_admin",
  "organization_admin",
  "admin",
  "procurement_manager",
  "procurement_specialist",
  "auditor",
  "supplier_user",
  "supplier",
  "finance_manager",
  "finance",
  "department_manager",
  "manager",
  "requester",
  "employee",
];

const getDashboardForUser = (roles = getUserRoles()) => {
  const primaryRole = rolePriority.find((role) => roles.includes(role));
  return roleRoutes[primaryRole] || "/login";
};

// ============================================================
// ROLE PERMISSIONS
// ============================================================

const rolePermissions = {
  employee: ["employee", "requester"],

  manager: ["manager", "department_manager"],

  finance: ["finance", "finance_manager"],

  admin: ["admin", "organization_admin"],

  procurementManager: ["procurement_manager"],

  procurementSpecialist: ["procurement_specialist"],

  platformAdmin: ["platform_admin"],

  supplier: ["supplier", "supplier_user"],

  auditor: ["auditor"],
};

// ============================================================
// PROTECTED ROUTE
// Important: if a user is authorized for the current URL, keep them
// on that URL. Do not redirect them to a "primary" role dashboard.
// ============================================================

function ProtectedRoute({ children, allowedRoles = [] }) {
  const location = useLocation();

  const auth = useMemo(() => {
    const token = getToken();
    const roles = getUserRoles();

    return {
      token,
      roles,
      hasAccess: allowedRoles.some((role) => roles.includes(role)),
    };
  }, [allowedRoles]);

  if (!auth.token) {
    return (
      <Navigate
        to="/login"
        replace
        state={{ from: location }}
      />
    );
  }

  if (auth.roles.length === 0) {
    return (
      <Navigate
        to="/login"
        replace
        state={{ from: location, reason: "role_not_found" }}
      />
    );
  }

  if (!auth.hasAccess) {
    const dashboard = getDashboardForUser(auth.roles);

    return (
      <Navigate
        to={dashboard}
        replace
        state={{ reason: "role_not_authorized" }}
      />
    );
  }

  return children;
}

// ============================================================
// DASHBOARD REDIRECT
// ============================================================

function DashboardRedirect() {
  const token = getToken();
  const roles = getUserRoles();

  if (!token) {
    return <Navigate to="/login" replace />;
  }

  const dashboard = getDashboardForUser(roles);

  return <Navigate to={dashboard} replace />;
}

// ============================================================
// APP ROUTES
// ============================================================

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        {/* PUBLIC ROUTES */}

        <Route
          path="/"
          element={<Navigate to="/landingpage" replace />}
        />

        <Route
          path="/landingpage"
          element={<LandingPage />}
        />

        <Route
          path="/login"
          element={<LoginPage />}
        />

        {/* EMPLOYEE */}

        <Route
          path="/employee/dashboard"
          element={
            <ProtectedRoute allowedRoles={rolePermissions.employee}>
              <EmployeePage />
            </ProtectedRoute>
          }
        />

        {/* MANAGER */}

        <Route
          path="/manager/dashboard"
          element={
            <ProtectedRoute allowedRoles={rolePermissions.manager}>
              <ManagerPage />
            </ProtectedRoute>
          }
        />

        {/* FINANCE */}

        <Route
          path="/finance/dashboard"
          element={
            <ProtectedRoute allowedRoles={rolePermissions.finance}>
              <FinancePage />
            </ProtectedRoute>
          }
        />

        {/* ORGANIZATION ADMIN */}

        <Route
          path="/admin/dashboard"
          element={
            <ProtectedRoute allowedRoles={rolePermissions.admin}>
              <AdminPage />
            </ProtectedRoute>
          }
        />

        {/* PROCUREMENT MANAGER */}

        <Route
          path="/procurement-manager/dashboard"
          element={
            <ProtectedRoute allowedRoles={rolePermissions.procurementManager}>
              <ProcurementManagerPage />
            </ProtectedRoute>
          }
        />

        {/* PROCUREMENT SPECIALIST */}

        <Route
          path="/procurement-specialist/dashboard"
          element={
            <ProtectedRoute allowedRoles={rolePermissions.procurementSpecialist}>
              <ProcurementSpecialistPage />
            </ProtectedRoute>
          }
        />

        {/* PLATFORM ADMIN */}

        <Route
          path="/platform-admin/dashboard"
          element={
            <ProtectedRoute allowedRoles={rolePermissions.platformAdmin}>
              <PlatformAdminPage />
            </ProtectedRoute>
          }
        />

        {/* SUPPLIER */}

        <Route
          path="/supplier/dashboard"
          element={
            <ProtectedRoute allowedRoles={rolePermissions.supplier}>
              <SupplierPage />
            </ProtectedRoute>
          }
        />

        {/* AUDITOR */}

        <Route
          path="/auditor/dashboard"
          element={
            <ProtectedRoute allowedRoles={rolePermissions.auditor}>
              <AuditorPage />
            </ProtectedRoute>
          }
        />

        {/* LEGACY PROCUREMENT URLS */}

        <Route
          path="/procurement"
          element={<DashboardRedirect />}
        />

        <Route
          path="/procurement/dashboard"
          element={<DashboardRedirect />}
        />

        {/* GENERIC DASHBOARD REDIRECT */}

        <Route
          path="/dashboard"
          element={<DashboardRedirect />}
        />

        {/* UNKNOWN ROUTES */}

        <Route
          path="*"
          element={<Navigate to="/landingpage" replace />}
        />
      </Routes>
    </BrowserRouter>
  );
}
