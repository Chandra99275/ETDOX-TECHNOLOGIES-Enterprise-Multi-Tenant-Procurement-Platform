
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Search,
  RefreshCw,
  CheckCircle2,
  XCircle,
  Clock,
  FileText,
  IndianRupee,
  User,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Eye,
  X,
  AlertCircle,
  LoaderCircle,
  ClipboardList,
  ShieldCheck,
  MessageSquare,
  ArrowRight,
} from "lucide-react";

// ============================================================
// API CONFIGURATION
// ============================================================

const configuredApi = (
  import.meta.env.VITE_API_BASE_URL ||
  "http://localhost:5000/api/v1"
).replace(/\/+$/, "");

const API_BASE = configuredApi.endsWith("/api/v1")
  ? configuredApi
  : `${configuredApi}/api/v1`;

const getToken = () =>
  localStorage.getItem("token") ||
  localStorage.getItem("accessToken") ||
  localStorage.getItem("authToken");

// ============================================================
// HELPERS
// ============================================================

const getTaskId = (task) =>
  task?.id ||
  task?.task_id ||
  task?.taskId ||
  task?.approval_task_id ||
  "";

const getRequestNumber = (task) =>
  task?.request_number ||
  task?.requestNumber ||
  task?.resource_id ||
  "Request";

const getAmount = (task) => {
  const amount =
    task?.total_amount ??
    task?.totalAmount ??
    task?.amount ??
    0;

  const currency = task?.currency || "INR";

  const numericAmount = Number(amount);

  if (!Number.isFinite(numericAmount)) return `${currency} ${amount}`;

  try {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency,
      maximumFractionDigits: 2,
    }).format(numericAmount);
  } catch {
    return `${currency} ${numericAmount.toLocaleString("en-IN")}`;
  }
};

const formatDate = (value) => {
  if (!value) return "Not available";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "Not available";

  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

const getStageName = (task) => {
  const node = task?.active_node || task?.node_id || "";

  return String(node)
    .replace(/_/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase()) ||
    "Approval";
};

// ============================================================
// MAIN COMPONENT
// ============================================================

export default function ProcurementManagerPage() {
  const [tasks, setTasks] = useState([]);
  const [total, setTotal] = useState(0);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");

  const [page, setPage] = useState(0);
  const pageSize = 50;

  const [selectedTask, setSelectedTask] = useState(null);
  const [comment, setComment] = useState("");
  const [action, setAction] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [actionError, setActionError] = useState("");

  // ==========================================================
  // API REQUEST
  // ==========================================================

  const apiRequest = useCallback(async (endpoint, options = {}) => {
    const token = getToken();

    if (!token) {
      throw new Error(
        "Authentication token not found. Please log in again."
      );
    }

    const response = await fetch(`${API_BASE}${endpoint}`, {
      ...options,
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
        ...options.headers,
      },
    });

    if (response.status === 204) return null;

    const result = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(
        result?.message ||
        result?.error ||
        `Request failed with status ${response.status}`
      );
    }

    return result;
  }, []);

  // ==========================================================
  // LOAD PENDING APPROVALS
  // ==========================================================

  const loadTasks = useCallback(async (showRefresh = false) => {
    try {
      if (showRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      setError("");

      const result = await apiRequest(
        `/workflows/tasks/pending?limit=${pageSize}&offset=${page * pageSize}&_=${Date.now()}`,
        { method: "GET" }
      );

      // Controller returns { data, total, pagination }
      const records = Array.isArray(result?.data)
        ? result.data
        : [];

      setTasks(records);
      setTotal(Number(result?.total ?? records.length));
    } catch (err) {
      setError(err.message || "Unable to load pending approvals.");
      setTasks([]);
      setTotal(0);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [apiRequest, page]);

  useEffect(() => {
    loadTasks();
  }, [loadTasks]);

  // ==========================================================
  // FILTER TASKS
  // ==========================================================

  const filteredTasks = useMemo(() => {
    let result = [...tasks];

    if (search.trim()) {
      const query = search.toLowerCase();

      result = result.filter((task) => {
        const searchable = [
          getRequestNumber(task),
          task?.workflow_name,
          task?.requester_id,
          task?.resource_id,
          task?.active_node,
          task?.description,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();

        return searchable.includes(query);
      });
    }

    if (filter === "high-value") {
      result = result.filter(
        (task) => Number(task?.total_amount || 0) >= 100000
      );
    }

    return result;
  }, [tasks, search, filter]);

  // ==========================================================
  // APPROVE / REJECT MODAL
  // ==========================================================

  const openActionModal = (task, selectedAction) => {
    setSelectedTask(task);
    setAction(selectedAction);
    setComment("");
    setActionError("");
  };

  const closeActionModal = () => {
    if (submitting) return;

    setSelectedTask(null);
    setAction("");
    setComment("");
    setActionError("");
  };

  // ==========================================================
  // SUBMIT APPROVAL ACTION
  // ==========================================================

  const submitAction = async () => {
    const taskId = getTaskId(selectedTask);

    if (!taskId) {
      setActionError(
        "Task ID is missing from the API response. Check the repository response."
      );
      return;
    }

    if (!["approve", "reject"].includes(action)) {
      setActionError("Invalid approval action.");
      return;
    }

    try {
      setSubmitting(true);
      setActionError("");

      const result = await apiRequest(
        `/workflows/tasks/${encodeURIComponent(taskId)}/actions`,
        {
          method: "POST",
          body: JSON.stringify({
            action,
            comment: comment.trim(),
          }),
        }
      );

      const responseMessage =
        result?.data?.message ||
        result?.message ||
        (action === "approve"
          ? "Request approved successfully."
          : "Request rejected successfully.");

      setSelectedTask(null);
      setComment("");
      setAction("");

      await loadTasks(true);

      window.alert(responseMessage);
    } catch (err) {
      setActionError(
        err.message || "Unable to process this approval."
      );
    } finally {
      setSubmitting(false);
    }
  };

  // ==========================================================
  // SUMMARY
  // ==========================================================

  const pendingCount = total;

  const highValueCount = tasks.filter(
    (task) => Number(task?.total_amount || 0) >= 100000
  ).length;

  const currentPage = page + 1;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  // ==========================================================
  // RENDER
  // ==========================================================

  return (
    <div className="pm-page">
      <style>{`
        .pm-page {
          min-height: 100vh;
          background: #f6f8fb;
          color: #172033;
          padding: 28px;
          font-family: Inter, system-ui, -apple-system, sans-serif;
        }

        .pm-container {
          max-width: 1500px;
          margin: 0 auto;
        }

        .pm-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 20px;
          margin-bottom: 26px;
          flex-wrap: wrap;
        }

        .pm-title {
          font-size: 25px;
          font-weight: 750;
          margin: 0;
          color: #14213d;
        }

        .pm-subtitle {
          color: #758096;
          margin: 7px 0 0;
          font-size: 14px;
        }

        .pm-refresh {
          border: 1px solid #dce3ed;
          background: #fff;
          color: #34425c;
          padding: 10px 15px;
          border-radius: 8px;
          display: flex;
          align-items: center;
          gap: 9px;
          cursor: pointer;
          font-weight: 600;
        }

        .pm-refresh:hover {
          background: #f0f4fa;
        }

        .pm-refresh:disabled {
          opacity: .6;
          cursor: not-allowed;
        }

        .pm-summary {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 17px;
          margin-bottom: 25px;
        }

        .pm-stat {
          background: #fff;
          border: 1px solid #e6ebf2;
          border-radius: 11px;
          padding: 20px;
          display: flex;
          align-items: center;
          gap: 15px;
        }

        .pm-stat-icon {
          width: 45px;
          height: 45px;
          display: flex;
          align-items: center;
          justify-content: center;
          border-radius: 10px;
          background: #edf3ff;
          color: #315ca8;
          flex-shrink: 0;
        }

        .pm-stat-icon.orange {
          background: #fff4e8;
          color: #d77b20;
        }

        .pm-stat-icon.green {
          background: #e9f8f0;
          color: #218653;
        }

        .pm-stat-label {
          color: #7a8598;
          font-size: 13px;
          margin-bottom: 5px;
        }

        .pm-stat-value {
          font-size: 24px;
          font-weight: 750;
          color: #17233c;
        }

        .pm-panel {
          background: #fff;
          border: 1px solid #e5eaf1;
          border-radius: 11px;
          overflow: hidden;
        }

        .pm-panel-header {
          padding: 20px;
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 15px;
          flex-wrap: wrap;
          border-bottom: 1px solid #edf0f5;
        }

        .pm-panel-title {
          font-size: 17px;
          font-weight: 700;
          margin: 0;
          color: #17233c;
        }

        .pm-panel-description {
          color: #8993a5;
          font-size: 13px;
          margin: 5px 0 0;
        }

        .pm-controls {
          display: flex;
          gap: 10px;
          flex-wrap: wrap;
        }

        .pm-search {
          position: relative;
        }

        .pm-search svg {
          position: absolute;
          left: 11px;
          top: 50%;
          transform: translateY(-50%);
          color: #8993a5;
        }

        .pm-search input {
          height: 39px;
          width: 230px;
          padding: 0 12px 0 36px;
          border: 1px solid #dfe5ee;
          border-radius: 7px;
          outline: none;
          font-size: 13px;
        }

        .pm-search input:focus {
          border-color: #4778c7;
        }

        .pm-select {
          height: 39px;
          border: 1px solid #dfe5ee;
          border-radius: 7px;
          padding: 0 12px;
          background: white;
          color: #34425c;
          outline: none;
        }

        .pm-table-wrap {
          width: 100%;
          overflow-x: auto;
        }

        .pm-table {
          width: 100%;
          border-collapse: collapse;
          min-width: 850px;
        }

        .pm-table th {
          text-align: left;
          background: #f9fafc;
          color: #778297;
          font-size: 11px;
          text-transform: uppercase;
          letter-spacing: .5px;
          font-weight: 700;
          padding: 14px 18px;
          border-bottom: 1px solid #edf0f5;
        }

        .pm-table td {
          padding: 16px 18px;
          border-bottom: 1px solid #f0f2f6;
          font-size: 13px;
          color: #47546a;
        }

        .pm-table tbody tr:hover {
          background: #fafcff;
        }

        .pm-request-number {
          color: #285aab;
          font-weight: 700;
        }

        .pm-workflow {
          font-weight: 600;
          color: #34425c;
        }

        .pm-stage {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          background: #fff5e8;
          color: #b66a18;
          border-radius: 20px;
          padding: 5px 9px;
          font-size: 11px;
          font-weight: 650;
        }

        .pm-status {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          background: #fff6e9;
          color: #b97720;
          padding: 5px 9px;
          border-radius: 20px;
          font-size: 11px;
          font-weight: 650;
        }

        .pm-actions {
          display: flex;
          gap: 7px;
          align-items: center;
        }

        .pm-action-btn {
          border: 0;
          border-radius: 6px;
          padding: 8px 11px;
          display: inline-flex;
          align-items: center;
          gap: 5px;
          cursor: pointer;
          font-size: 12px;
          font-weight: 650;
        }

        .pm-view {
          background: #edf3ff;
          color: #315fae;
        }

        .pm-approve {
          background: #e8f7ef;
          color: #20824e;
        }

        .pm-reject {
          background: #fff0ef;
          color: #c04444;
        }

        .pm-action-btn:hover {
          filter: brightness(.96);
        }

        .pm-empty, .pm-loading {
          padding: 55px 20px;
          text-align: center;
          color: #8792a5;
        }

        .pm-empty svg {
          color: #aab5c5;
          margin-bottom: 12px;
        }

        .pm-empty h3 {
          color: #34425c;
          margin: 0 0 7px;
          font-size: 16px;
        }

        .pm-empty p {
          margin: 0;
          font-size: 13px;
        }

        .pm-error {
          margin: 18px;
          padding: 13px 15px;
          background: #fff1f0;
          color: #b63f3f;
          border: 1px solid #ffd8d5;
          border-radius: 8px;
          display: flex;
          align-items: center;
          gap: 9px;
          font-size: 13px;
        }

        .pm-pagination {
          padding: 15px 20px;
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 15px;
          color: #7d889b;
          font-size: 13px;
        }

        .pm-page-buttons {
          display: flex;
          gap: 8px;
        }

        .pm-page-buttons button {
          border: 1px solid #dfe5ee;
          border-radius: 6px;
          background: white;
          padding: 7px 10px;
          color: #34425c;
          cursor: pointer;
        }

        .pm-page-buttons button:disabled {
          opacity: .4;
          cursor: not-allowed;
        }

        .pm-overlay {
          position: fixed;
          inset: 0;
          background: rgba(16, 27, 46, .48);
          z-index: 1000;
          display: flex;
          justify-content: center;
          align-items: center;
          padding: 20px;
        }

        .pm-modal {
          width: 100%;
          max-width: 550px;
          max-height: 90vh;
          overflow-y: auto;
          background: white;
          border-radius: 12px;
          box-shadow: 0 20px 60px rgba(0,0,0,.18);
        }

        .pm-modal-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          padding: 20px;
          border-bottom: 1px solid #edf0f5;
        }

        .pm-modal-header h3 {
          margin: 0;
          font-size: 18px;
          color: #17233c;
        }

        .pm-close {
          border: 0;
          background: transparent;
          color: #7e899b;
          cursor: pointer;
        }

        .pm-modal-body {
          padding: 20px;
        }

        .pm-detail-grid {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 15px;
          margin-bottom: 20px;
        }

        .pm-detail {
          padding: 13px;
          background: #f8f9fc;
          border-radius: 8px;
        }

        .pm-detail-label {
          font-size: 11px;
          color: #8a94a6;
          margin-bottom: 6px;
        }

        .pm-detail-value {
          color: #263550;
          font-size: 13px;
          font-weight: 650;
          overflow-wrap: anywhere;
        }

        .pm-comment-label {
          display: block;
          font-size: 13px;
          font-weight: 650;
          color: #34425c;
          margin-bottom: 8px;
        }

        .pm-comment {
          width: 100%;
          min-height: 95px;
          resize: vertical;
          box-sizing: border-box;
          border: 1px solid #dfe5ee;
          border-radius: 7px;
          padding: 11px;
          font-family: inherit;
          font-size: 13px;
          outline: none;
        }

        .pm-comment:focus {
          border-color: #4778c7;
        }

        .pm-modal-error {
          background: #fff1f0;
          color: #b63f3f;
          padding: 10px;
          border-radius: 7px;
          margin-top: 12px;
          font-size: 12px;
        }

        .pm-modal-footer {
          display: flex;
          justify-content: flex-end;
          gap: 10px;
          padding: 17px 20px;
          border-top: 1px solid #edf0f5;
        }

        .pm-cancel {
          border: 1px solid #dfe5ee;
          background: white;
          color: #526077;
          border-radius: 7px;
          padding: 10px 15px;
          cursor: pointer;
        }

        .pm-confirm {
          border: 0;
          border-radius: 7px;
          padding: 10px 16px;
          display: inline-flex;
          align-items: center;
          gap: 7px;
          cursor: pointer;
          color: white;
          font-weight: 650;
        }

        .pm-confirm.approve {
          background: #208653;
        }

        .pm-confirm.reject {
          background: #c44747;
        }

        .pm-confirm:disabled {
          opacity: .6;
          cursor: not-allowed;
        }

        @media (max-width: 750px) {
          .pm-page {
            padding: 15px;
          }

          .pm-summary {
            grid-template-columns: 1fr;
          }

          .pm-search input {
            width: 180px;
          }

          .pm-pagination {
            flex-direction: column;
            align-items: flex-start;
          }
        }

        @media (max-width: 450px) {
          .pm-detail-grid {
            grid-template-columns: 1fr;
          }

          .pm-controls {
            width: 100%;
          }

          .pm-search, .pm-search input {
            width: 100%;
            box-sizing: border-box;
          }
        }
      `}</style>

      <div className="pm-container">

        {/* HEADER */}

        <div className="pm-header">
          <div>
            <h1 className="pm-title">
              Procurement Manager
            </h1>

            <p className="pm-subtitle">
              Review finance-approved requests and manage procurement approvals.
            </p>
          </div>

          <button
            className="pm-refresh"
            onClick={() => loadTasks(true)}
            disabled={refreshing || loading}
          >
            <RefreshCw
              size={16}
              className={refreshing ? "pm-spinning" : ""}
            />
            Refresh
          </button>
        </div>

        {/* SUMMARY CARDS */}

        <div className="pm-summary">

          <div className="pm-stat">
            <div className="pm-stat-icon">
              <ClipboardList size={22} />
            </div>

            <div>
              <div className="pm-stat-label">
                Pending Approvals
              </div>

              <div className="pm-stat-value">
                {pendingCount}
              </div>
            </div>
          </div>

          <div className="pm-stat">
            <div className="pm-stat-icon orange">
              <IndianRupee size={22} />
            </div>

            <div>
              <div className="pm-stat-label">
                High-Value Requests
              </div>

              <div className="pm-stat-value">
                {highValueCount}
              </div>
            </div>
          </div>

          <div className="pm-stat">
            <div className="pm-stat-icon green">
              <ShieldCheck size={22} />
            </div>

            <div>
              <div className="pm-stat-label">
                Current Approval Stage
              </div>

              <div className="pm-stat-value" style={{ fontSize: 17 }}>
                Manager Review
              </div>
            </div>
          </div>

        </div>

        {/* APPROVAL TABLE */}

        <div className="pm-panel">

          <div className="pm-panel-header">
            <div>
              <h2 className="pm-panel-title">
                Approval Requests
              </h2>

              <p className="pm-panel-description">
                Requests currently assigned to your account.
              </p>
            </div>

            <div className="pm-controls">

              <div className="pm-search">
                <Search size={16} />

                <input
                  type="text"
                  placeholder="Search requests..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>

              <select
                className="pm-select"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
              >
                <option value="all">All Requests</option>
                <option value="high-value">High Value</option>
              </select>

            </div>
          </div>

          {/* ERROR */}

          {error && (
            <div className="pm-error">
              <AlertCircle size={17} />
              <span>{error}</span>
            </div>
          )}

          {/* LOADING */}

          {loading ? (
            <div className="pm-loading">
              <LoaderCircle
                size={28}
                className="pm-loading-icon"
              />

              <p>Loading approval requests...</p>
            </div>
          ) : filteredTasks.length === 0 ? (

            <div className="pm-empty">
              <ClipboardList size={40} />

              <h3>
                {error
                  ? "Unable to display approvals"
                  : "No pending approvals"}
              </h3>

              <p>
                {search
                  ? "No requests match your search."
                  : "Finance-approved requests assigned to you will appear here."}
              </p>
            </div>

          ) : (

            <div className="pm-table-wrap">
              <table className="pm-table">

                <thead>
                  <tr>
                    <th>Request Number</th>
                    <th>Workflow</th>
                    <th>Amount</th>
                    <th>Requester ID</th>
                    <th>Stage</th>
                    <th>Created</th>
                    <th>Actions</th>
                  </tr>
                </thead>

                <tbody>
                  {filteredTasks.map((task, index) => {
                    const taskId = getTaskId(task);

                    return (
                      <tr key={taskId || index}>

                        <td>
                          <span className="pm-request-number">
                            {getRequestNumber(task)}
                          </span>
                        </td>

                        <td>
                          <span className="pm-workflow">
                            {task?.workflow_name || "Procurement Workflow"}
                          </span>
                        </td>

                        <td>
                          <strong>
                            {getAmount(task)}
                          </strong>
                        </td>

                        <td>
                          {task?.requester_id || "Not available"}
                        </td>

                        <td>
                          <span className="pm-stage">
                            <Clock size={12} />
                            {getStageName(task)}
                          </span>
                        </td>

                        <td>
                          {formatDate(
                            task?.created_at ||
                            task?.createdAt ||
                            task?.assigned_at
                          )}
                        </td>

                        <td>
                          <div className="pm-actions">

                            <button
                              className="pm-action-btn pm-view"
                              title="View request"
                              onClick={() =>
                                openActionModal(task, "view")
                              }
                            >
                              <Eye size={14} />
                              View
                            </button>

                            <button
                              className="pm-action-btn pm-approve"
                              title="Approve request"
                              onClick={() =>
                                openActionModal(task, "approve")
                              }
                              disabled={!taskId}
                            >
                              <CheckCircle2 size={14} />
                              Approve
                            </button>

                            <button
                              className="pm-action-btn pm-reject"
                              title="Reject request"
                              onClick={() =>
                                openActionModal(task, "reject")
                              }
                              disabled={!taskId}
                            >
                              <XCircle size={14} />
                              Reject
                            </button>

                          </div>
                        </td>

                      </tr>
                    );
                  })}
                </tbody>

              </table>
            </div>

          )}

          {/* PAGINATION */}

          <div className="pm-pagination">

            <span>
              Showing {filteredTasks.length} of {total} pending tasks
            </span>

            <div className="pm-page-buttons">

              <button
                disabled={page === 0 || loading}
                onClick={() => setPage((current) => Math.max(0, current - 1))}
              >
                <ChevronLeft size={16} />
              </button>

              <span style={{ padding: "7px 8px" }}>
                Page {currentPage} of {totalPages}
              </span>

              <button
                disabled={page + 1 >= totalPages || loading}
                onClick={() => setPage((current) => current + 1)}
              >
                <ChevronRight size={16} />
              </button>

            </div>

          </div>

        </div>

        {/* WORKFLOW INFORMATION */}

        <div
          style={{
            marginTop: 18,
            padding: "15px 18px",
            background: "#edf4ff",
            border: "1px solid #dce8fb",
            borderRadius: 9,
            display: "flex",
            alignItems: "center",
            gap: 12,
            color: "#365b91",
            fontSize: 13,
          }}
        >
          <ArrowRight size={19} />

          <span>
            After manager approval, the backend workflow automatically
            creates the next assigned approval task for the Procurement
            Specialist, according to your active workflow graph.
          </span>
        </div>

      </div>

      {/* ======================================================
          VIEW / APPROVAL MODAL
      ====================================================== */}

      {selectedTask && (
        <div
          className="pm-overlay"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) {
              closeActionModal();
            }
          }}
        >

          <div className="pm-modal">

            <div className="pm-modal-header">
              <h3>
                {action === "approve"
                  ? "Approve Request"
                  : action === "reject"
                    ? "Reject Request"
                    : "Request Details"}
              </h3>

              <button
                className="pm-close"
                onClick={closeActionModal}
                disabled={submitting}
              >
                <X size={21} />
              </button>
            </div>

            <div className="pm-modal-body">

              <div className="pm-detail-grid">

                <div className="pm-detail">
                  <div className="pm-detail-label">
                    Request Number
                  </div>

                  <div className="pm-detail-value">
                    {getRequestNumber(selectedTask)}
                  </div>
                </div>

                <div className="pm-detail">
                  <div className="pm-detail-label">
                    Total Amount
                  </div>

                  <div className="pm-detail-value">
                    {getAmount(selectedTask)}
                  </div>
                </div>

                <div className="pm-detail">
                  <div className="pm-detail-label">
                    Workflow
                  </div>

                  <div className="pm-detail-value">
                    {selectedTask?.workflow_name || "Procurement Workflow"}
                  </div>
                </div>

                <div className="pm-detail">
                  <div className="pm-detail-label">
                    Requester ID
                  </div>

                  <div className="pm-detail-value">
                    {selectedTask?.requester_id || "Not available"}
                  </div>
                </div>

                <div className="pm-detail">
                  <div className="pm-detail-label">
                    Current Stage
                  </div>

                  <div className="pm-detail-value">
                    {getStageName(selectedTask)}
                  </div>
                </div>

                <div className="pm-detail">
                  <div className="pm-detail-label">
                    Request ID
                  </div>

                  <div className="pm-detail-value">
                    {selectedTask?.resource_id || "Not available"}
                  </div>
                </div>

              </div>

              {action !== "view" && (
                <>
                  <label className="pm-comment-label">
                    <MessageSquare
                      size={14}
                      style={{
                        display: "inline",
                        marginRight: 6,
                        verticalAlign: "middle",
                      }}
                    />

                    Manager Comments
                  </label>

                  <textarea
                    className="pm-comment"
                    placeholder={
                      action === "approve"
                        ? "Enter approval comments (optional)..."
                        : "Enter the reason for rejection..."
                    }
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    maxLength={4000}
                    disabled={submitting}
                  />

                  <div
                    style={{
                      textAlign: "right",
                      color: "#929bad",
                      fontSize: 11,
                      marginTop: 5,
                    }}
                  >
                    {comment.length}/4000 characters
                  </div>
                </>
              )}

              {action === "view" && (
                <div className="pm-detail">
                  <div className="pm-detail-label">
                    Approval Status
                  </div>

                  <div className="pm-detail-value">
                    Pending Manager Review
                  </div>
                </div>
              )}

              {actionError && (
                <div className="pm-modal-error">
                  {actionError}
                </div>
              )}

            </div>

            <div className="pm-modal-footer">

              <button
                className="pm-cancel"
                onClick={closeActionModal}
                disabled={submitting}
              >
                {action === "view" ? "Close" : "Cancel"}
              </button>

              {action !== "view" && (
                <button
                  className={`pm-confirm ${
                    action === "approve" ? "approve" : "reject"
                  }`}
                  onClick={submitAction}
                  disabled={submitting}
                >
                  {submitting ? (
                    <>
                      <LoaderCircle size={15} />
                      Processing...
                    </>
                  ) : action === "approve" ? (
                    <>
                      <CheckCircle2 size={15} />
                      Confirm Approval
                    </>
                  ) : (
                    <>
                      <XCircle size={15} />
                      Confirm Rejection
                    </>
                  )}
                </button>
              )}

            </div>

          </div>

        </div>
      )}

    </div>
  );
}
