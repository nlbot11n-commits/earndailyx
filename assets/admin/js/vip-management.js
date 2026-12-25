/* =========================================================
   EARNDAILYX — SEPARATE VIP MANAGEMENT
   Handles:
   1. VIP Payment Management
   2. Payment Method Management

   Does NOT modify admin.js
========================================================= */

(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);

  /* =========================================================
     API HELPER
  ========================================================= */

  async function request(url, options = {}) {
    const response = await fetch(url, {
      credentials: "include",
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...(options.headers || {})
      }
    });

    let data = {};

    try {
      data = await response.json();
    } catch {
      data = {};
    }

    if (!response.ok) {
      throw new Error(
        data?.error ||
        data?.message ||
        `Request failed (${response.status})`
      );
    }

    if (data?.success === false) {
      throw new Error(
        data?.error ||
        data?.message ||
        "Request failed."
      );
    }

    return data;
  }

  /* =========================================================
     ESCAPE HTML
  ========================================================= */

  function esc(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  /* =========================================================
     FORMAT
  ========================================================= */

  function money(value) {
    const n = Number(value || 0);

    return `৳${n.toFixed(2).replace(/\.00$/, "")}`;
  }

  function date(value) {
    if (!value) return "—";

    try {
      return new Date(value).toLocaleString();
    } catch {
      return String(value);
    }
  }

  /* =========================================================
     CREATE VIP MANAGEMENT UI
  ========================================================= */

  function ensureUI() {
    const vipSection = $("vipSection");

    if (!vipSection) return null;

    let root = $("edxVipManagementRoot");

    if (root) return root;

    root = document.createElement("div");
    root.id = "edxVipManagementRoot";

    root.style.marginTop = "24px";

    root.innerHTML = `
      <div
        id="vipPaymentsSection"
        class="module-card"
        style="
          margin-bottom:24px;
          overflow:hidden;
          border-radius:16px;
        "
      >
        <div
          style="
            display:flex;
            align-items:center;
            justify-content:space-between;
            gap:12px;
            flex-wrap:wrap;
            padding:18px 20px;
            background:#073b35;
            color:#fff;
          "
        >
          <div>
            <h3 style="margin:0;font-size:19px;">
              VIP Payment Management
            </h3>

            <div
              style="
                margin-top:5px;
                font-size:13px;
                opacity:.85;
              "
            >
              Review and approve customer VIP payments
            </div>
          </div>

          <button
            type="button"
            id="edxVipRefreshBtn"
            class="small-btn"
            style="
              background:#d8b45a;
              color:#073b35;
              border:0;
              font-weight:700;
              min-height:38px;
              padding:8px 15px;
              border-radius:8px;
              cursor:pointer;
            "
          >
            Refresh
          </button>
        </div>

        <div
          id="edxVipPaymentsBox"
          style="
            width:100%;
            overflow-x:auto;
          "
        >
          <div
            id="edxVipPaymentsMessage"
            style="
              padding:22px;
              text-align:center;
              color:#666;
            "
          >
            Loading VIP payments...
          </div>

          <table
            id="edxVipPaymentsTable"
            style="
              width:100%;
              min-width:1050px;
              border-collapse:collapse;
              display:none;
            "
          >
            <thead>
              <tr>
                <th>ID</th>
                <th>User</th>
                <th>Plan</th>
                <th>Amount</th>
                <th>Method</th>
                <th>Transaction</th>
                <th>Proof</th>
                <th>Status</th>
                <th>Created</th>
                <th>Action</th>
              </tr>
            </thead>

            <tbody id="edxVipPaymentsBody"></tbody>
          </table>
        </div>
      </div>

      <div
        id="paymentMethodsSection"
        class="module-card"
        style="
          overflow:hidden;
          border-radius:16px;
        "
      >
        <div
          style="
            display:flex;
            align-items:center;
            justify-content:space-between;
            gap:12px;
            flex-wrap:wrap;
            padding:18px 20px;
            background:#073b35;
            color:#fff;
          "
        >
          <div>
            <h3 style="margin:0;font-size:19px;">
              Payment Management
            </h3>

            <div
              style="
                margin-top:5px;
                font-size:13px;
                opacity:.85;
              "
            >
              Manage VIP payment methods
            </div>
          </div>

          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button
              type="button"
              id="edxAddPaymentMethodBtn"
              class="small-btn"
              style="
                background:#d8b45a;
                color:#073b35;
                border:0;
                font-weight:700;
                min-height:38px;
                padding:8px 15px;
                border-radius:8px;
                cursor:pointer;
              "
            >
              + Add Payment Method
            </button>

            <button
              type="button"
              id="edxPaymentRefreshBtn"
              class="small-btn"
              style="
                background:#fff;
                color:#073b35;
                border:0;
                font-weight:700;
                min-height:38px;
                padding:8px 15px;
                border-radius:8px;
                cursor:pointer;
              "
            >
              Refresh
            </button>
          </div>
        </div>

        <div
          id="edxPaymentMethodsBox"
          style="
            width:100%;
            overflow-x:auto;
          "
        >
          <div
            id="edxPaymentMethodsMessage"
            style="
              padding:22px;
              text-align:center;
              color:#666;
            "
          >
            Loading payment methods...
          </div>

          <table
            id="edxPaymentMethodsTable"
            style="
              width:100%;
              min-width:750px;
              border-collapse:collapse;
              display:none;
            "
          >
            <thead>
              <tr>
                <th>ID</th>
                <th>Method</th>
                <th>Type</th>
                <th>Account</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>

            <tbody id="edxPaymentMethodsBody"></tbody>
          </table>
        </div>
      </div>
    `;

    vipSection.appendChild(root);

    $("edxVipRefreshBtn")?.addEventListener(
      "click",
      loadVipPayments
    );

    $("edxPaymentRefreshBtn")?.addEventListener(
      "click",
      loadPaymentMethods
    );

    $("edxAddPaymentMethodBtn")?.addEventListener(
      "click",
      addPaymentMethod
    );

    return root;
  }

  /* =========================================================
     VIP PAYMENTS
  ========================================================= */

  async function loadVipPayments() {
    ensureUI();

    const message = $("edxVipPaymentsMessage");
    const table = $("edxVipPaymentsTable");
    const body = $("edxVipPaymentsBody");

    if (!message || !table || !body) return;

    message.style.display = "block";
    message.textContent = "Loading VIP payments...";

    table.style.display = "none";
    body.innerHTML = "";

    try {
      const data = await request(
        `/api/admin/vip-payments?t=${Date.now()}`
      );

      const payments = Array.isArray(data.payments)
        ? data.payments
        : [];

      if (!payments.length) {
        message.textContent =
          "No VIP payments found.";

        return;
      }

      body.innerHTML = payments.map((payment) => {
        const status = String(
          payment.status || "pending"
        ).toLowerCase();

        /*
          IMPORTANT:
          Backend approve/reject routes only accept
          pending payments.
        */

        let actionHTML = "";

        if (status === "pending") {
          actionHTML = `
            <div
              style="
                display:flex;
                gap:8px;
                flex-wrap:wrap;
                align-items:center;
                min-width:170px;
              "
            >
              <button
                type="button"
                class="small-btn"
                onclick="window.edxVipManagement.reviewVipPayment(${Number(payment.id)}, 'approve')"
                style="
                  display:inline-flex !important;
                  visibility:visible !important;
                  opacity:1 !important;
                  background:#198754 !important;
                  color:#fff !important;
                  border:0 !important;
                  padding:8px 13px !important;
                  min-height:36px !important;
                  border-radius:7px !important;
                  cursor:pointer !important;
                  font-weight:700 !important;
                "
              >
                Approve
              </button>

              <button
                type="button"
                class="small-btn"
                onclick="window.edxVipManagement.reviewVipPayment(${Number(payment.id)}, 'reject')"
                style="
                  display:inline-flex !important;
                  visibility:visible !important;
                  opacity:1 !important;
                  background:#dc3545 !important;
                  color:#fff !important;
                  border:0 !important;
                  padding:8px 13px !important;
                  min-height:36px !important;
                  border-radius:7px !important;
                  cursor:pointer !important;
                  font-weight:700 !important;
                "
              >
                Reject
              </button>
            </div>
          `;
        } else {
          actionHTML = `
            <span
              style="
                display:inline-block;
                padding:7px 11px;
                border-radius:7px;
                background:#f1f3f5;
                color:#555;
                font-size:12px;
                font-weight:700;
              "
            >
              ${esc(status)}
            </span>
          `;
        }

        return `
          <tr>
            <td>${esc(payment.id)}</td>

            <td>
              <strong>${esc(payment.username || "—")}</strong>

              ${
                payment.user_id
                  ? `
                    <div
                      style="
                        font-size:11px;
                        opacity:.65;
                        margin-top:3px;
                      "
                    >
                      ID: ${esc(payment.user_id)}
                    </div>
                  `
                  : ""
              }
            </td>

            <td>
              ${esc(payment.vip_plan || "—")}
            </td>

            <td>
              <strong>
                ${money(payment.amount)}
              </strong>
            </td>

            <td>
              ${esc(payment.payment_method || "—")}
            </td>

            <td>
              ${esc(payment.transaction_id || "—")}
            </td>

            <td>
              ${
                payment.proof
                  ? `
                    <span
                      style="
                        font-size:12px;
                        word-break:break-all;
                      "
                    >
                      ${esc(payment.proof)}
                    </span>
                  `
                  : "—"
              }
            </td>

            <td>
              <span
                style="
                  display:inline-block;
                  padding:6px 9px;
                  border-radius:7px;
                  font-size:12px;
                  font-weight:700;
                  background:${
                    status === "approved"
                      ? "#d1e7dd"
                      : status === "rejected"
                        ? "#f8d7da"
                        : "#fff3cd"
                  };
                  color:${
                    status === "approved"
                      ? "#0f5132"
                      : status === "rejected"
                        ? "#842029"
                        : "#664d03"
                  };
                "
              >
                ${esc(status)}
              </span>
            </td>

            <td>
              ${esc(date(payment.created_at))}
            </td>

            <td>
              ${actionHTML}
            </td>
          </tr>
        `;
      }).join("");

      message.style.display = "none";
      table.style.display = "table";

    } catch (error) {
      console.error(
        "VIP payment loading error:",
        error
      );

      message.style.display = "block";
      message.textContent =
        error?.message ||
        "Failed to load VIP payments.";
    }
  }

  /* =========================================================
     APPROVE / REJECT VIP PAYMENT
  ========================================================= */

  async function reviewVipPayment(id, action) {
    const paymentId = Number(id);

    if (!paymentId) {
      alert("Invalid VIP payment ID.");
      return;
    }

    if (
      action !== "approve" &&
      action !== "reject"
    ) {
      return;
    }

    const confirmText =
      action === "approve"
        ? "Approve this VIP payment?"
        : "Reject this VIP payment?";

    if (!confirm(confirmText)) {
      return;
    }

    try {
      const data = await request(
        `/api/admin/vip-payments/${paymentId}/${action}`,
        {
          method: "POST",
          body: JSON.stringify({})
        }
      );

      alert(
        data?.message ||
        `VIP payment ${action}d successfully.`
      );

      await loadVipPayments();

    } catch (error) {
      console.error(
        "VIP payment review error:",
        error
      );

      alert(
        error?.message ||
        `Failed to ${action} VIP payment.`
      );
    }
  }

  /* =========================================================
     PAYMENT METHODS
  ========================================================= */

  async function loadPaymentMethods() {
    ensureUI();

    const message = $("edxPaymentMethodsMessage");
    const table = $("edxPaymentMethodsTable");
    const body = $("edxPaymentMethodsBody");

    if (!message || !table || !body) return;

    message.style.display = "block";
    message.textContent =
      "Loading payment methods...";

    table.style.display = "none";
    body.innerHTML = "";

    try {
      const data = await request(
        `/api/admin/payment-methods?t=${Date.now()}`
      );

      const methods = Array.isArray(data.methods)
        ? data.methods
        : [];

      if (!methods.length) {
        message.textContent =
          "No payment methods added yet.";

        return;
      }

      body.innerHTML = methods.map((method) => {
        const active =
          Number(method.active ?? method.status === "active");

        return `
          <tr>
            <td>${esc(method.id)}</td>

            <td>
              <strong>
                ${esc(
                  method.name ||
                  method.method ||
                  "—"
                )}
              </strong>
            </td>

            <td>
              ${esc(
                method.type ||
                method.account_type ||
                "—"
              )}
            </td>

            <td>
              <strong>
                ${esc(
                  method.account ||
                  method.account_number ||
                  method.number ||
                  "—"
                )}
              </strong>
            </td>

            <td>
              <span
                style="
                  display:inline-block;
                  padding:6px 9px;
                  border-radius:7px;
                  font-size:12px;
                  font-weight:700;
                  background:${
                    active
                      ? "#d1e7dd"
                      : "#f8d7da"
                  };
                  color:${
                    active
                      ? "#0f5132"
                      : "#842029"
                  };
                "
              >
                ${active ? "Active" : "Inactive"}
              </span>
            </td>

            <td>
              <div
                style="
                  display:flex;
                  gap:7px;
                  flex-wrap:wrap;
                "
              >
                <button
                  type="button"
                  class="small-btn"
                  onclick="window.edxVipManagement.editPaymentMethod(${Number(method.id)})"
                  style="
                    background:#073b35;
                    color:#fff;
                    border:0;
                    padding:8px 12px;
                    border-radius:7px;
                    cursor:pointer;
                    font-weight:700;
                  "
                >
                  Edit
                </button>

                <button
                  type="button"
                  class="small-btn"
                  onclick="window.edxVipManagement.deletePaymentMethod(${Number(method.id)})"
                  style="
                    background:#dc3545;
                    color:#fff;
                    border:0;
                    padding:8px 12px;
                    border-radius:7px;
                    cursor:pointer;
                    font-weight:700;
                  "
                >
                  Delete
                </button>
              </div>
            </td>
          </tr>
        `;
      }).join("");

      message.style.display = "none";
      table.style.display = "table";

    } catch (error) {
      console.error(
        "Payment method loading error:",
        error
      );

      message.style.display = "block";
      message.textContent =
        error?.message ||
        "Failed to load payment methods.";
    }
  }

  /* =========================================================
     ADD PAYMENT METHOD
  ========================================================= */

  async function addPaymentMethod() {
    const name = prompt(
      "Payment method name:\nExample: Bkash"
    );

    if (!name) return;

    const type = prompt(
      "Account type:\nExample: Mobile"
    );

    if (!type) return;

    const account = prompt(
      "Account number:"
    );

    if (!account) return;

    try {
      await request(
        "/api/admin/payment-methods",
        {
          method: "POST",
          body: JSON.stringify({
            name: name.trim(),
            type: type.trim(),
            account: account.trim(),
            active: 1
          })
        }
      );

      alert(
        "Payment method added successfully."
      );

      await loadPaymentMethods();

    } catch (error) {
      alert(
        error?.message ||
        "Failed to add payment method."
      );
    }
  }

  /* =========================================================
     EDIT PAYMENT METHOD
  ========================================================= */

  async function editPaymentMethod(id) {
    const paymentId = Number(id);

    if (!paymentId) return;

    const name = prompt(
      "New payment method name:"
    );

    if (!name) return;

    const type = prompt(
      "New account type:"
    );

    if (!type) return;

    const account = prompt(
      "New account number:"
    );

    if (!account) return;

    try {
      await request(
        `/api/admin/payment-methods/${paymentId}`,
        {
          method: "PUT",
          body: JSON.stringify({
            name: name.trim(),
            type: type.trim(),
            account: account.trim()
          })
        }
      );

      alert(
        "Payment method updated successfully."
      );

      await loadPaymentMethods();

    } catch (error) {
      alert(
        error?.message ||
        "Failed to update payment method."
      );
    }
  }

  /* =========================================================
     DELETE PAYMENT METHOD
  ========================================================= */

  async function deletePaymentMethod(id) {
    const paymentId = Number(id);

    if (!paymentId) return;

    if (
      !confirm(
        "Delete this payment method?"
      )
    ) {
      return;
    }

    try {
      await request(
        `/api/admin/payment-methods/${paymentId}`,
        {
          method: "DELETE"
        }
      );

      alert(
        "Payment method deleted successfully."
      );

      await loadPaymentMethods();

    } catch (error) {
      alert(
        error?.message ||
        "Failed to delete payment method."
      );
    }
  }

  /* =========================================================
     COMPATIBILITY FOR OLD ADMIN.JS
  ========================================================= */

  window.vipPayments = {
    approve: (id) =>
      reviewVipPayment(id, "approve"),

    reject: (id) =>
      reviewVipPayment(id, "reject"),

    view: (id) => {
      alert(
        `VIP payment #${id}`
      );
    },

    load: loadVipPayments
  };

  /* =========================================================
     PUBLIC API
  ========================================================= */

  window.edxVipManagement = {
    init,
    loadVipPayments,
    loadPaymentMethods,
    reviewVipPayment,
    editPaymentMethod,
    deletePaymentMethod
  };

  /* =========================================================
     INIT
  ========================================================= */

  let initialized = false;

  function init() {
    if (initialized) return;

    const section = $("vipSection");

    if (!section) return;

    initialized = true;

    ensureUI();

    loadVipPayments();
    loadPaymentMethods();
  }

  /* =========================================================
     AUTO START
  ========================================================= */

  if (
    document.readyState === "loading"
  ) {
    document.addEventListener(
      "DOMContentLoaded",
      init,
      { once: true }
    );
  } else {
    init();
  }

})();
