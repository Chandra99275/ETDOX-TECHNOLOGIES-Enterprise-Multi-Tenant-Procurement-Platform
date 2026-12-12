
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  LayoutDashboard,
  ClipboardList,
  FileText,
  Users,
  Wallet,
  LogOut,
  Menu,
  X,
  Search,
  RefreshCw,
  Bell,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ArrowUpRight,
  CheckCircle2,
  XCircle,
  Clock3,
  IndianRupee,
  CalendarDays,
  UserRound,
  ShieldCheck,
  AlertCircle,
  LoaderCircle,
  MessageSquare,
  Building2,
  Filter,
  MoreHorizontal,
  Inbox,
  Activity,
  PanelLeftClose,
  PanelLeftOpen,
} from "lucide-react";
import "./ProcurementManagerPage.css";

const configuredApi = (
  import.meta.env.VITE_API_BASE_URL || "http://localhost:5000/api/v1"
)
  .trim()
  .replace(/\/+$/, "");

const API_BASE = configuredApi.endsWith("/api/v1")
  ? configuredApi
  : `${configuredApi}/api/v1`;

const PAGE_SIZE = 10;
const REFRESH_INTERVAL = 20000;

const getToken = () =>
  localStorage.getItem("token") ||
  localStorage.getItem("accessToken") ||
  localStorage.getItem("authToken");

const getStoredUser = () => {
  try {
    return JSON.parse(localStorage.getItem("user") || "{}");
  } catch {
    return {};
  }
};

function unwrapPayload(value) {
  let result = value;

  for (let i = 0; i < 6; i += 1) {
    if (!result || typeof result !== "object" || Array.isArray(result)) {
      break;
    }

    const next =
      result.data && typeof result.data === "object"
        ? result.data
        : result.result && typeof result.result === "object"
          ? result.result
          : result.payload && typeof result.payload === "object"
            ? result.payload
            : null;

    if (!next || next === result) break;
    result = next;
  }

  return result;
}

function extractTasks(response) {
  if (Array.isArray(response)) return response;

  const arrayKeys = [
    "tasks",
    "records",
    "items",
    "rows",
    "results",
    "approvals",
    "approvalTasks",
    "approval_tasks",
  ];

  const visited = new Set();

  function findArray(value, depth = 0) {
    if (!value || typeof value !== "object" || depth > 6) {
      return null;
    }

    if (Array.isArray(value)) return value;
    if (visited.has(value)) return null;

    visited.add(value);

    for (const key of arrayKeys) {
      if (Array.isArray(value[key])) return value[key];
    }

    for (const key of ["data", "result", "payload"]) {
      const found = findArray(value[key], depth + 1);
      if (found) return found;
    }

    return null;
  }

  return findArray(response) || [];
}

function getTotal(response, fallback) {
  const payload = unwrapPayload(response);

  const values = [
    response?.total,
    response?.totalCount,
    response?.total_count,
    response?.pagination?.total,
    response?.meta?.total,
    response?.data?.total,
    payload?.total,
    payload?.totalCount,
    payload?.total_count,
    payload?.pagination?.total,
    payload?.meta?.total,
  ];

  const total = values.find(
    (value) =>
      value !== undefined &&
      value !== null &&
      Number.isFinite(Number(value))
  );

  return total === undefined ? fallback : Number(total);
}

function getTaskId(task) {
  return (
    task?.id ||
    task?.task_id ||
    task?.taskId ||
    task?.approval_task_id ||
    ""
  );
}

function getRequestNumber(task) {
  return (
    task?.request_number ||
    task?.requestNumber ||
    task?.resource_number ||
    task?.request_no ||
    task?.resource?.request_number ||
    task?.purchase_request?.request_number ||
    task?.purchaseRequest?.request_number ||
    "Purchase request"
  );
}

function getAmount(task) {
  const raw =
    task?.total_amount ??
    task?.totalAmount ??
    task?.amount ??
    task?.resource?.total_amount ??
    task?.purchase_request?.total_amount ??
    task?.purchaseRequest?.total_amount ??
    0;

  const amount = Number(raw);
  return Number.isFinite(amount) ? amount : 0;
}

function getRequester(task) {
  return (
    task?.requester_name ||
    task?.requesterName ||
    task?.created_by_name ||
    task?.user_name ||
    task?.requester?.name ||
    task?.requester?.full_name ||
    task?.requester?.email ||
    task?.requester_email ||
    task?.created_by ||
    task?.requester_id ||
    "Not provided"
  );
}

function getStage(task) {
  return (
    task?.stage_name ||
    task?.stage ||
    task?.active_node_name ||
    task?.node_name ||
    task?.node_id ||
    task?.current_node ||
    "Procurement Manager Approval"
  );
}

function getDescription(task) {
  return (
    task?.description ||
    task?.title ||
    task?.subject ||
    task?.resource?.description ||
    task?.purchase_request?.description ||
    task?.purchaseRequest?.description ||
    "No description provided."
  );
}

function getDate(task) {
  const value =
    task?.submitted_at ||
    task?.created_at ||
    task?.createdAt ||
    task?.created_on ||
    task?.task_created_at;

  if (!value) return null;

  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function formatDate(value) {
  if (!value) return "—";

  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(value);
}

function formatCurrency(value) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(value || 0);
}

function getInitials(value) {
  return (
    String(value || "U")
      .split(/[\s@._-]+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join("") || "U"
  );
}

function getResponseMessage(response) {
  const payload = unwrapPayload(response);

  return (
    response?.message ||
    response?.data?.message ||
    response?.result?.message ||
    payload?.message ||
    ""
  );
}

async function apiRequest(endpoint, options = {}) {
  const token = getToken();

  if (!token) {
    throw new Error("Your session has expired. Please sign in again.");
  }

  const response = await fetch(`${API_BASE}${endpoint}`, {
    ...options,
    credentials: "include",
    cache: "no-store",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      ...(options.headers || {}),
    },
  });

  const raw = await response.text();
  let result = {};

  if (raw) {
    try {
      result = JSON.parse(raw);
    } catch {
      result = { message: raw };
    }
  }

  if (!response.ok) {
    if (response.status === 401) {
      throw new Error("Your session has expired. Please sign in again.");
    }

    if (response.status === 403) {
      throw new Error(
        "You do not have permission to view or action these approval tasks."
      );
    }

    throw new Error(
      result?.message ||
        result?.error?.message ||
        `Request failed with status ${response.status}.`
    );
  }

  return result;
}

export default function ProcurementManagerPage() {
  const navigate = useNavigate();
  const user = useMemo(getStoredUser, []);
  const requestSequence = useRef(0);

  const [tasks, setTasks] = useState([]);
  const [totalTasks, setTotalTasks] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [page, setPage] = useState(0);
  const [selectedTask, setSelectedTask] = useState(null);
  const [comment, setComment] = useState("");
  const [actionLoading, setActionLoading] = useState(false);
  const [toast, setToast] = useState(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [notificationOpen, setNotificationOpen] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(null);

  const displayName =
    user?.full_name ||
    user?.fullName ||
    user?.name ||
    user?.email?.split("@")[0] ||
    "Procurement Manager";

  const showToast = useCallback((message, type = "success") => {
    setToast({ message, type });

    window.setTimeout(() => {
      setToast((current) =>
        current?.message === message ? null : current
      );
    }, 4000);
  }, []);

  const loadTasks = useCallback(
    async (silent = false) => {
      const currentRequest = ++requestSequence.current;

      if (silent) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      setError("");

      try {
        const endpoint =
          `/workflows/tasks/pending?limit=${PAGE_SIZE}` +
          `&offset=${page * PAGE_SIZE}`;

        const response = await apiRequest(endpoint);

        if (currentRequest !== requestSequence.current) return;

        const records = extractTasks(response);

        console.info("[ETDOX PM] Pending approval tasks:", records);

        setTasks(records);
        setTotalTasks(getTotal(response, records.length));
        setLastUpdated(new Date());
      } catch (err) {
        if (currentRequest !== requestSequence.current) return;

        console.error("[ETDOX PM] Pending tasks request failed:", err);
        setError(err.message || "Unable to load approval tasks.");
      } finally {
        if (currentRequest === requestSequence.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [page]
  );

  useEffect(() => {
    loadTasks();

    const interval = window.setInterval(
      () => loadTasks(true),
      REFRESH_INTERVAL
    );

    return () => {
      window.clearInterval(interval);
      requestSequence.current += 1;
    };
  }, [loadTasks]);

  const filteredTasks = useMemo(() => {
    const query = search.trim().toLowerCase();

    return tasks.filter((task) => {
      const requestNumber = String(getRequestNumber(task)).toLowerCase();
      const requester = String(getRequester(task)).toLowerCase();
      const stage = String(getStage(task)).toLowerCase();
      const description = String(getDescription(task)).toLowerCase();
      const workflow = String(
        task?.workflow_name || task?.workflowName || ""
      ).toLowerCase();

      const matchesSearch =
        !query ||
        requestNumber.includes(query) ||
        requester.includes(query) ||
        stage.includes(query) ||
        description.includes(query) ||
        workflow.includes(query);

      const amount = getAmount(task);

      const matchesFilter =
        filter === "all" ||
        (filter === "high" && amount >= 100000) ||
        (filter === "standard" && amount < 100000);

      return matchesSearch && matchesFilter;
    });
  }, [tasks, search, filter]);

  const totalPages = Math.max(1, Math.ceil(totalTasks / PAGE_SIZE));

  const summary = useMemo(() => {
    const amounts = tasks.map(getAmount);

    return {
      count: totalTasks,
      value: amounts.reduce((sum, amount) => sum + amount, 0),
      highValue: tasks.filter((task) => getAmount(task) >= 100000).length,
      oldest: tasks
        .map(getDate)
        .filter(Boolean)
        .sort((a, b) => a - b)[0],
    };
  }, [tasks, totalTasks]);

  /**
   * Approve or reject the current Procurement Manager task.
   *
   * On approval, the backend workflow engine must:
   * 1. Mark this manager task APPROVED.
   * 2. Find the next approval node in the active workflow graph.
   * 3. Create a pending task for the Procurement Specialist.
   * 4. Send the assignment notification.
   *
   * This page does not manually create the Specialist task.
   */
  async function handleTaskAction(action) {
    if (!selectedTask || actionLoading) return;

    const taskId = getTaskId(selectedTask);

    if (!taskId) {
      showToast("This task is missing its task ID.", "error");
      return;
    }

    if (!["approve", "reject"].includes(action)) {
      showToast("Invalid approval action.", "error");
      return;
    }

    setActionLoading(true);

    try {
      const response = await apiRequest(
        `/workflows/tasks/${encodeURIComponent(taskId)}/actions`,
        {
          method: "POST",
          body: JSON.stringify({
            action,
            comment: comment.trim(),
          }),
        }
      );

      const backendMessage = getResponseMessage(response);

      setSelectedTask(null);
      setComment("");

      if (action === "approve") {
        showToast(
          backendMessage ||
            "Request approved and forwarded to the next workflow stage.",
          "success"
        );
      } else {
        showToast(
          backendMessage || "Purchase request rejected successfully.",
          "success"
        );
      }

      // Reload the manager queue after the backend completes the transition.
      await loadTasks(true);
    } catch (err) {
      console.error("[ETDOX PM] Approval action failed:", err);

      showToast(
        err.message || "Unable to process this approval.",
        "error"
      );
    } finally {
      setActionLoading(false);
    }
  }

  function handleLogout() {
    ["token", "accessToken", "authToken", "user"].forEach((key) => {
      localStorage.removeItem(key);
      sessionStorage.removeItem(key);
    });

    navigate("/login", { replace: true });
  }

  function openTask(task) {
    setSelectedTask(task);
    setComment("");
  }

  return (
    <div className={`pm-app ${collapsed ? "sidebar-collapsed" : ""}`}>
      {sidebarOpen && (
        <button
          className="pm-mobile-overlay"
          aria-label="Close navigation"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <aside className={`pm-sidebar ${sidebarOpen ? "mobile-open" : ""}`}>
        <div className="pm-brand">
          <div className="pm-brand-mark">
            <Building2 size={21} />
          </div>

          <div className="pm-brand-copy">
            <strong>ETDOX</strong>
            <span>PROCUREMENT CLOUD</span>
          </div>

          <button
            className="pm-sidebar-close"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close sidebar"
          >
            <X size={19} />
          </button>
        </div>

        <div className="pm-workspace-label">WORKSPACE</div>

        <nav className="pm-nav">
          <Link
            to="/procurement-manager/dashboard"
            className="pm-nav-link active"
          >
            <LayoutDashboard size={19} />
            <span>Overview</span>
          </Link>

          <button className="pm-nav-link selected" type="button">
            <ClipboardList size={19} />
            <span>Approval queue</span>
            {totalTasks > 0 && <b>{totalTasks}</b>}
          </button>

          <Link
            to="/procurement-specialist/dashboard"
            className="pm-nav-link"
          >
            <FileText size={19} />
            <span>Purchase orders</span>
          </Link>

          <Link to="/suppliers" className="pm-nav-link">
            <Users size={19} />
            <span>Suppliers</span>
          </Link>

          <Link to="/finance/dashboard" className="pm-nav-link">
            <Wallet size={19} />
            <span>Finance</span>
          </Link>
        </nav>

        <div className="pm-sidebar-bottom">
          <div className="pm-help-card">
            <div className="pm-help-icon">
              <ShieldCheck size={18} />
            </div>

            <strong>Secure workspace</strong>
            <p>
              Your organization data is protected by tenant-level access
              controls.
            </p>
          </div>

          <button
            className="pm-nav-link"
            onClick={handleLogout}
            type="button"
          >
            <LogOut size={19} />
            <span>Sign out</span>
          </button>

          <div className="pm-sidebar-foot">
            <span className="pm-avatar">{getInitials(displayName)}</span>

            <div className="pm-sidebar-user">
              <strong>{displayName}</strong>
              <small>Procurement Manager</small>
            </div>

            <MoreHorizontal size={18} />
          </div>
        </div>
      </aside>

      <main className="pm-main">
        <header className="pm-topbar">
          <div className="pm-topbar-left">
            <button
              className="pm-icon-button pm-menu-button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation"
              type="button"
            >
              <Menu size={21} />
            </button>

            <button
              className="pm-icon-button pm-collapse-button"
              onClick={() => setCollapsed((value) => !value)}
              aria-label="Toggle sidebar"
              type="button"
            >
              {collapsed ? (
                <PanelLeftOpen size={19} />
              ) : (
                <PanelLeftClose size={19} />
              )}
            </button>

            <div className="pm-breadcrumb">
              <span>Workspace</span>
              <ChevronRight size={14} />
              <strong>Procurement Manager</strong>
            </div>
          </div>

          <div className="pm-topbar-right">
            <div className="pm-live-indicator">
              <span />
              Live updates
            </div>

            <div className="pm-notification-wrap">
              <button
                className="pm-icon-button pm-notification-button"
                onClick={() => setNotificationOpen((value) => !value)}
                aria-label="Notifications"
                type="button"
              >
                <Bell size={19} />
                {totalTasks > 0 && <i />}
              </button>

              {notificationOpen && (
                <div className="pm-notification-popover">
                  <div className="pm-popover-heading">
                    <strong>Notifications</strong>
                    <span>{totalTasks} pending</span>
                  </div>

                  {totalTasks > 0 ? (
                    <div className="pm-notification-item">
                      <span className="pm-notification-symbol">
                        <ClipboardList size={17} />
                      </span>

                      <div>
                        <strong>Approval tasks waiting</strong>
                        <p>
                          You have {totalTasks} request(s) in your approval
                          queue.
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="pm-empty-notification">
                      <CheckCircle2 size={23} />
                      <span>You're all caught up.</span>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="pm-top-user">
              <span className="pm-avatar">{getInitials(displayName)}</span>

              <div>
                <strong>{displayName}</strong>
                <small>Procurement Manager</small>
              </div>

              <ChevronDown size={15} />
            </div>
          </div>
        </header>

        <div className="pm-content">
          <section className="pm-welcome">
            <div>
              <div className="pm-eyebrow">
                <span className="pm-eyebrow-dot" />
                PROCUREMENT OPERATIONS
              </div>

              <h1>Good to see you, {displayName.split(" ")[0]}.</h1>

              <p>
                Review requests, make informed decisions and keep purchasing
                moving.
              </p>
            </div>

            <div className="pm-welcome-actions">
              <span className="pm-last-updated">
                <Activity size={15} />
                {lastUpdated
                  ? `Updated ${lastUpdated.toLocaleTimeString("en-IN", {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}`
                  : "Waiting for data"}
              </span>

              <button
                className="pm-primary-button"
                onClick={() => loadTasks(true)}
                disabled={refreshing}
                type="button"
              >
                <RefreshCw
                  size={16}
                  className={refreshing ? "pm-spin" : ""}
                />
                Refresh queue
              </button>
            </div>
          </section>

          {error && (
            <div className="pm-error-banner" role="alert">
              <AlertCircle size={19} />

              <div>
                <strong>Unable to load approval queue</strong>
                <p>{error}</p>
              </div>

              <button
                onClick={() => loadTasks()}
                className="pm-error-retry"
                type="button"
              >
                Retry
              </button>
            </div>
          )}

          <section className="pm-metrics">
            <article className="pm-metric-card">
              <div className="pm-metric-top">
                <span className="pm-metric-icon blue">
                  <ClipboardList size={19} />
                </span>
                <span className="pm-metric-caption">PENDING APPROVALS</span>
              </div>

              <div className="pm-metric-value">
                {loading ? "—" : totalTasks}
              </div>

              <div className="pm-metric-foot">
                <span className="pm-metric-neutral">
                  <Clock3 size={14} /> Awaiting your review
                </span>
              </div>
            </article>

            <article className="pm-metric-card">
              <div className="pm-metric-top">
                <span className="pm-metric-icon cyan">
                  <IndianRupee size={19} />
                </span>
                <span className="pm-metric-caption">CURRENT PAGE VALUE</span>
              </div>

              <div className="pm-metric-value pm-currency">
                {loading ? "—" : formatCurrency(summary.value)}
              </div>

              <div className="pm-metric-foot">
                <span className="pm-metric-neutral">
                  <Activity size={14} /> Based on loaded tasks
                </span>
              </div>
            </article>

            <article className="pm-metric-card">
              <div className="pm-metric-top">
                <span className="pm-metric-icon violet">
                  <Wallet size={19} />
                </span>
                <span className="pm-metric-caption">HIGH-VALUE REQUESTS</span>
              </div>

              <div className="pm-metric-value">
                {loading ? "—" : summary.highValue}
              </div>

              <div className="pm-metric-foot">
                <span className="pm-metric-neutral">
                  <ArrowUpRight size={14} /> ₹1,00,000 and above
                </span>
              </div>
            </article>

            <article className="pm-metric-card">
              <div className="pm-metric-top">
                <span className="pm-metric-icon amber">
                  <CalendarDays size={19} />
                </span>
                <span className="pm-metric-caption">OLDEST REQUEST</span>
              </div>

              <div className="pm-metric-value pm-date-value">
                {loading ? "—" : formatDate(summary.oldest)}
              </div>

              <div className="pm-metric-foot">
                <span className="pm-metric-neutral">
                  <Clock3 size={14} /> Oldest task on this page
                </span>
              </div>
            </article>
          </section>

          <section className="pm-queue-section">
            <div className="pm-section-heading">
              <div>
                <div className="pm-section-overline">ACTION REQUIRED</div>
                <h2>Approval queue</h2>
                <p>Purchase requests assigned to your approval stage.</p>
              </div>

              <div className="pm-queue-count">
                <span className="pm-queue-count-dot" />
                {totalTasks} pending
              </div>
            </div>

            <div className="pm-toolbar">
              <div className="pm-search">
                <Search size={18} />

                <input
                  type="search"
                  placeholder="Search request, requester or description..."
                  value={search}
                  onChange={(event) => {
                    setSearch(event.target.value);
                    setPage(0);
                  }}
                />

                {search && (
                  <button
                    onClick={() => setSearch("")}
                    aria-label="Clear search"
                    type="button"
                  >
                    <X size={15} />
                  </button>
                )}
              </div>

              <div className="pm-filter-control">
                <Filter size={16} />

                <select
                  value={filter}
                  onChange={(event) => {
                    setFilter(event.target.value);
                    setPage(0);
                  }}
                  aria-label="Filter requests"
                >
                  <option value="all">All requests</option>
                  <option value="high">High value</option>
                  <option value="standard">Standard value</option>
                </select>

                <ChevronDown size={15} />
              </div>
            </div>

            <div className="pm-table-wrap">
              <table className="pm-table">
                <thead>
                  <tr>
                    <th>REQUEST</th>
                    <th>REQUESTER</th>
                    <th>AMOUNT</th>
                    <th>WORKFLOW STAGE</th>
                    <th>SUBMITTED</th>
                    <th>STATUS</th>
                    <th />
                  </tr>
                </thead>

                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan="7" className="pm-table-state">
                        <LoaderCircle className="pm-spin" size={25} />
                        <span>Loading approval requests...</span>
                      </td>
                    </tr>
                  ) : filteredTasks.length === 0 ? (
                    <tr>
                      <td colSpan="7" className="pm-table-state">
                        <div className="pm-empty-state">
                          <span className="pm-empty-icon">
                            <Inbox size={25} />
                          </span>

                          <strong>
                            {search || filter !== "all"
                              ? "No matching requests"
                              : "Your approval queue is clear"}
                          </strong>

                          <p>
                            {search || filter !== "all"
                              ? "Try changing your search or filter."
                              : "New requests will appear here when they reach your approval stage."}
                          </p>

                          {(search || filter !== "all") && (
                            <button
                              className="pm-text-button"
                              onClick={() => {
                                setSearch("");
                                setFilter("all");
                              }}
                              type="button"
                            >
                              Clear filters
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ) : (
                    filteredTasks.map((task, index) => {
                      const id = getTaskId(task);
                      const requester = getRequester(task);

                      return (
                        <tr
                          key={
                            id ||
                            `${getRequestNumber(task)}-${getDate(task) || index}`
                          }
                        >
                          <td>
                            <div className="pm-request-cell">
                              <span className="pm-request-icon">
                                <FileText size={17} />
                              </span>

                              <div>
                                <strong>{getRequestNumber(task)}</strong>
                                <small>{getDescription(task)}</small>
                              </div>
                            </div>
                          </td>

                          <td>
                            <div className="pm-requester-cell">
                              <span className="pm-requester-avatar">
                                {getInitials(requester)}
                              </span>
                              <span>{requester}</span>
                            </div>
                          </td>

                          <td className="pm-amount-cell">
                            {formatCurrency(getAmount(task))}
                          </td>

                          <td>
                            <span className="pm-stage-pill">
                              <span />
                              {String(getStage(task)).replaceAll("_", " ")}
                            </span>
                          </td>

                          <td className="pm-date-cell">
                            {formatDate(getDate(task))}
                          </td>

                          <td>
                            <span className="pm-status-pill">
                              <span />
                              Pending
                            </span>
                          </td>

                          <td>
                            <button
                              className="pm-view-button"
                              onClick={() => openTask(task)}
                              aria-label={`Review ${getRequestNumber(task)}`}
                              type="button"
                            >
                              Review <ArrowUpRight size={15} />
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            <div className="pm-table-footer">
              <span>
                Showing {filteredTasks.length} of {totalTasks} pending task(s)
              </span>

              <div className="pm-pagination">
                <button
                  disabled={page <= 0 || loading}
                  onClick={() =>
                    setPage((current) => Math.max(0, current - 1))
                  }
                  aria-label="Previous page"
                  type="button"
                >
                  <ChevronLeft size={17} />
                </button>

                <span>
                  Page <strong>{page + 1}</strong> of{" "}
                  <strong>{totalPages}</strong>
                </span>

                <button
                  disabled={page + 1 >= totalPages || loading}
                  onClick={() => setPage((current) => current + 1)}
                  aria-label="Next page"
                  type="button"
                >
                  <ChevronRight size={17} />
                </button>
              </div>
            </div>
          </section>

          <footer className="pm-page-footer">
            <span>ETDOX Enterprise Procurement Platform</span>

            <span>
              <ShieldCheck size={14} /> Secure organization workspace
            </span>
          </footer>
        </div>
      </main>

      {selectedTask && (
        <div
          className="pm-modal-backdrop"
          onMouseDown={(event) => {
            if (
              event.target === event.currentTarget &&
              !actionLoading
            ) {
              setSelectedTask(null);
            }
          }}
        >
          <section
            className="pm-detail-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="pm-detail-title"
          >
            <div className="pm-modal-header">
              <div>
                <span className="pm-section-overline">REQUEST REVIEW</span>

                <h2 id="pm-detail-title">
                  {getRequestNumber(selectedTask)}
                </h2>

                <p>
                  Review the request before making an approval decision.
                </p>
              </div>

              <button
                className="pm-icon-button"
                onClick={() => setSelectedTask(null)}
                disabled={actionLoading}
                aria-label="Close request details"
                type="button"
              >
                <X size={20} />
              </button>
            </div>

            <div className="pm-modal-status-row">
              <span className="pm-status-pill">
                <span /> Pending approval
              </span>

              <span className="pm-stage-pill">
                <span />
                {String(getStage(selectedTask)).replaceAll("_", " ")}
              </span>
            </div>

            <div className="pm-detail-amount">
              <span>REQUESTED AMOUNT</span>
              <strong>{formatCurrency(getAmount(selectedTask))}</strong>
            </div>

            <div className="pm-detail-grid">
              <div className="pm-detail-item">
                <span>
                  <UserRound size={15} /> Requester
                </span>
                <strong>{getRequester(selectedTask)}</strong>
              </div>

              <div className="pm-detail-item">
                <span>
                  <CalendarDays size={15} /> Submitted
                </span>
                <strong>{formatDate(getDate(selectedTask))}</strong>
              </div>

              <div className="pm-detail-item">
                <span>
                  <ClipboardList size={15} /> Workflow
                </span>
                <strong>
                  {selectedTask?.workflow_name ||
                    selectedTask?.workflowName ||
                    "Purchase Request Approval"}
                </strong>
              </div>

              <div className="pm-detail-item">
                <span>
                  <ShieldCheck size={15} /> Task ID
                </span>
                <strong className="pm-detail-id">
                  {getTaskId(selectedTask) || "Not available"}
                </strong>
              </div>
            </div>

            <div className="pm-detail-description">
              <span>REQUEST DESCRIPTION</span>
              <p>{getDescription(selectedTask)}</p>
            </div>

            <label
              className="pm-comment-label"
              htmlFor="pm-approval-comment"
            >
              <MessageSquare size={16} />
              Approval comment <small>Optional</small>
            </label>

            <textarea
              id="pm-approval-comment"
              value={comment}
              onChange={(event) => setComment(event.target.value)}
              placeholder="Add a note for the approval record..."
              rows={3}
              disabled={actionLoading}
            />

            <div className="pm-modal-actions">
              <button
                className="pm-reject-button"
                onClick={() => handleTaskAction("reject")}
                disabled={actionLoading}
                type="button"
              >
                {actionLoading ? (
                  <LoaderCircle size={17} className="pm-spin" />
                ) : (
                  <XCircle size={17} />
                )}
                Reject request
              </button>

              <button
                className="pm-approve-button"
                onClick={() => handleTaskAction("approve")}
                disabled={actionLoading}
                type="button"
              >
                {actionLoading ? (
                  <LoaderCircle size={17} className="pm-spin" />
                ) : (
                  <CheckCircle2 size={17} />
                )}

                {actionLoading ? "Processing..." : "Approve & forward"}
              </button>
            </div>

            <p className="pm-modal-footnote">
              Approving records your decision and advances the request to the
              next assigned workflow stage. The next assignee receives a
              pending approval task.
            </p>
          </section>
        </div>
      )}

      {toast && (
        <div className={`pm-toast ${toast.type}`} role="status">
          {toast.type === "success" ? (
            <CheckCircle2 size={18} />
          ) : (
            <AlertCircle size={18} />
          )}

          <span>{toast.message}</span>

          <button
            onClick={() => setToast(null)}
            aria-label="Dismiss notification"
            type="button"
          >
            <X size={15} />
          </button>
        </div>
      )}
    </div>
  );
}
