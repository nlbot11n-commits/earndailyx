/* =========================================================
   EARNDAILYX ADMIN
   VIP MANAGEMENT MODULE
   ---------------------------------------------------------
   Handles:
   1. VIP Payment Management
   2. Payment Method Management

   Uses existing dashboard containers:
   #vipPaymentsAdminBox
   #vipPaymentsAdminBody
   #refreshVipPaymentsBtn

   #paymentMethodsAdminBox
   #paymentMethodsAdminBody
   #refreshPaymentMethodsBtn

   Does NOT modify admin.js
========================================================= */

(function () {
  "use strict";

  const $ = (id) => document.getElementById(id);

  /* =======================================================
     HELPERS
  ======================================================= */

  function escapeHtml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  function money(value) {
    const n = Number(value || 0);
    return "৳" + n.toFixed(2).replace(/\.00$/, "");
  }

  async function api(url, options = {}) {
    const opts = {
      credentials: "include",
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...(options.headers || {})
      }
    };

    const response = await fetch(url, opts);

    let data = {};

    try {
      data = await response.json();
    } catch {
      data = {};
    }

    if (!response.ok || data.success === false) {
      throw new Error(
        data.error ||
        data.message ||
        `Request failed (${response.status})`
      );
    }

    return data;
  }

  function showMessage(container, message, type = "") {
    if (!container) return;

    container.innerHTML = `
      <div class="panel-message ${type ? " " + escapeHtml(type) : ""}">
        ${escapeHtml(message)}
      </div>
    `;
  }

  /* =======================================================
     VIP PAYMENT MANAGEMENT
  ======================================================= */

  async function loadVipPayments() {
    const body = $("vipPaymentsAdminBody");

    if (!body) return;

    showMessage(body, "Loading VIP payments...");

    try {
      const data = await api(
        "/api/admin/vip-payments?t=" + Date.now()
      );

      const payments = Array.isArray(data.payments)
        ? data.payments
        : [];

      if (!payments.length) {
        showMessage(body, "No VIP payments found.");
        return;
      }

      body.innerHTML = `
        <div class="table-wrap">
          <table class="admin-table">
            <thead>
              <tr>
                <th>ID</th>
                <th>User</th>
                <th>Plan</th>
                <th>Amount</th>
                <th>Method</th>
                <th>Transaction</th>
                <th>Status</th>
                <th>Date</th>
                <th>Action</th>
              </tr>
            </thead>

            <tbody>
              ${payments.map((payment) => {
                const id = Number(payment.id || 0);

                const username =
                  payment.username ||
                  payment.user_username ||
                  payment.user ||
                  ("User #" + (payment.user_id || "-"));

                const plan =
                  payment.plan_name ||
                  payment.vip_plan_name ||
                  payment.plan ||
                  ("VIP #" + (payment.vip_plan_id || "-"));

                const amount = money(payment.amount);

                const method =
                  payment.payment_method ||
                  payment.method ||
                  "-";

                const transaction =
                  payment.transaction_id ||
                  payment.transaction ||
                  "-";

                const status =
                  String(payment.status || "pending").toLowerCase();

                const created =
                  payment.created_at ||
                  payment.created ||
                  "-";

                let statusClass = "";

                if (status === "approved") {
                  statusClass = "status-active";
                } else if (
                  status === "rejected" ||
                  status === "cancelled"
                ) {
                  statusClass = "status-suspended";
                }

                const action =
                  status === "pending"
                    ? `
                      <div class="action-buttons">
                        <button
                          type="button"
                          class="small-btn"
                          onclick="window.vipPayments.approve(${id})"
                        >
                          Approve
                        </button>

                        <button
                          type="button"
                          class="small-btn"
                          onclick="window.vipPayments.reject(${id})"
                        >
                          Reject
                        </button>
                      </div>
                    `
                    : `
                      <button
                        type="button"
                        class="small-btn"
                        onclick="window.vipPayments.view(${id})"
                      >
                        View
                      </button>
                    `;

                return `
                  <tr>
                    <td>#${id}</td>

                    <td>
                      <strong>
                        ${escapeHtml(username)}
                      </strong>
                    </td>

                    <td>
                      ${escapeHtml(plan)}
                    </td>

                    <td>
                      <strong>
                        ${escapeHtml(amount)}
                      </strong>
                    </td>

                    <td>
                      ${escapeHtml(method)}
                    </td>

                    <td>
                      ${escapeHtml(transaction)}
                    </td>

                    <td>
                      <span class="status-badge ${statusClass}">
                        ${escapeHtml(status)}
                      </span>
                    </td>

                    <td>
                      ${escapeHtml(created)}
                    </td>

                    <td>
                      ${action}
                    </td>
                  </tr>
                `;
              }).join("")}
            </tbody>
          </table>
        </div>
      `;

    } catch (error) {
      console.error(
        "VIP payment loading error:",
        error
      );

      showMessage(
        body,
        error.message || "Failed to load VIP payments."
      );
    }
  }

  async function reviewVipPayment(id, action) {
    if (!id) return;

    const actionName =
      action === "approve"
        ? "approve"
        : "reject";

    const confirmed = confirm(
      `Are you sure you want to ${actionName} VIP payment #${id}?`
    );

    if (!confirmed) return;

    try {
      const result = await api(
        `/api/admin/vip-payments/${id}/${actionName}`,
        {
          method: "POST"
        }
      );

      alert(
        result.message ||
        `VIP payment #${id} ${actionName}d successfully.`
      );

      await loadVipPayments();

    } catch (error) {
      console.error(
        "VIP payment review error:",
        error
      );

      alert(
        error.message ||
        `Failed to ${actionName} VIP payment.`
      );
    }
  }

  function viewVipPayment(id) {
    alert(`VIP payment #${id}`);
  }

  /* =======================================================
     PAYMENT METHODS
  ======================================================= */

  async function loadPaymentMethods() {
    const body = $("paymentMethodsAdminBody");

    if (!body) return;

    showMessage(body, "Loading payment methods...");

    try {
      const data = await api(
        "/api/admin/payment-methods?t=" + Date.now()
      );

      const methods = Array.isArray(data.methods)
        ? data.methods
        : [];

      if (!methods.length) {
        body.innerHTML = `
          <div class="panel-message">
            No payment methods added yet.

            <div style="margin-top:14px;">
              <button
                type="button"
                class="primary-btn"
                onclick="window.edxVipManagement.addPaymentMethod()"
              >
                + Add Payment Method
              </button>
            </div>
          </div>
        `;
        return;
      }

      body.innerHTML = `
        <div style="margin-bottom:16px;">
          <button
            type="button"
            class="primary-btn"
            onclick="window.edxVipManagement.addPaymentMethod()"
          >
            + Add Payment Method
          </button>
        </div>

        <div class="table-wrap">
          <table class="admin-table">
            <thead>
              <tr>
                <th>ID</th>
                <th>Name</th>
                <th>Type</th>
                <th>Account</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>

            <tbody>
              ${methods.map((method) => {
                const id = Number(method.id || 0);

                const name =
                  method.name ||
                  method.title ||
                  "-";

                const type =
                  method.type ||
                  "-";

                const account =
                  method.account ||
                  method.number ||
                  method.mobile ||
                  method.account_number ||
                  "-";

                const active =
                  Number(method.active) === 1 ||
                  method.active === true ||
                  String(method.status || "").toLowerCase() === "active";

                return `
                  <tr>
                    <td>#${id}</td>

                    <td>
                      <strong>
                        ${escapeHtml(name)}
                      </strong>
                    </td>

                    <td>
                      ${escapeHtml(type)}
                    </td>

                    <td>
                      ${escapeHtml(account)}
                    </td>

                    <td>
                      <span class="status-badge ${
                        active ? "status-active" : "status-suspended"
                      }">
                        ${active ? "Active" : "Inactive"}
                      </span>
                    </td>

                    <td>
                      <div class="action-buttons">

                        <button
                          type="button"
                          class="small-btn"
                          onclick="window.edxVipManagement.editPaymentMethod(${id})"
                        >
                          Edit
                        </button>

                        <button
                          type="button"
                          class="small-btn"
                          onclick="window.edxVipManagement.deletePaymentMethod(${id})"
                        >
                          Delete
                        </button>

                      </div>
                    </td>
                  </tr>
                `;
              }).join("")}
            </tbody>
          </table>
        </div>
      `;

    } catch (error) {
      console.error(
        "Payment method loading error:",
        error
      );

      showMessage(
        body,
        error.message ||
        "Failed to load payment methods."
      );
    }
  }

  /* =======================================================
     ADD PAYMENT METHOD
  ======================================================= */

  async function addPaymentMethod() {
    const name = prompt(
      "Payment method name:\nExample: Bkash"
    );

    if (name === null) return;

    const cleanName = name.trim();

    if (!cleanName) {
      alert("Payment method name is required.");
      return;
    }

    const typeInput = prompt(
      "Payment type:\nExample: mobile / bank"
    );

    if (typeInput === null) return;

    const type = typeInput.trim();

    if (!type) {
      alert("Payment type is required.");
      return;
    }

    const accountInput = prompt(
      "Account / Mobile Number:"
    );

    if (accountInput === null) return;

    const account = accountInput.trim();

    if (!account) {
      alert("Account number is required.");
      return;
    }

    try {
      await api(
        "/api/admin/payment-methods",
        {
          method: "POST",
          body: JSON.stringify({
            name: cleanName,
            type: type,
            account: account,
            active: 1
          })
        }
      );

      alert(
        "Payment method added successfully."
      );

      await loadPaymentMethods();

    } catch (error) {
      console.error(
        "Add payment method error:",
        error
      );

      alert(
        error.message ||
        "Failed to add payment method."
      );
    }
  }

  /* =======================================================
     EDIT PAYMENT METHOD
  ======================================================= */

  async function editPaymentMethod(id) {
    if (!id) return;

    try {
      const data = await api(
        `/api/admin/payment-methods/${id}?t=${Date.now()}`
      );

      const method =
        data.method ||
        data.payment_method ||
        (Array.isArray(data.methods)
          ? data.methods[0]
          : null);

      if (!method) {
        alert("Payment method not found.");
        return;
      }

      const currentName =
        method.name ||
        method.title ||
        "";

      const currentType =
        method.type ||
        "";

      const currentAccount =
        method.account ||
        method.number ||
        method.mobile ||
        method.account_number ||
        "";

      const name = prompt(
        "Payment method name:",
        currentName
      );

      if (name === null) return;

      const type = prompt(
        "Payment type:",
        currentType
      );

      if (type === null) return;

      const account = prompt(
        "Account / Mobile Number:",
        currentAccount
      );

      if (account === null) return;

      const active = confirm(
        "Press OK for Active.\nPress Cancel for Inactive."
      );

      await api(
        `/api/admin/payment-methods/${id}`,
        {
          method: "PUT",
          body: JSON.stringify({
            name: name.trim(),
            type: type.trim(),
            account: account.trim(),
            active: active ? 1 : 0
          })
        }
      );

      alert(
        "Payment method updated successfully."
      );

      await loadPaymentMethods();

    } catch (error) {
      console.error(
        "Edit payment method error:",
        error
      );

      alert(
        error.message ||
        "Failed to update payment method."
      );
    }
  }

  /* =======================================================
     DELETE PAYMENT METHOD
  ======================================================= */

  async function deletePaymentMethod(id) {
    if (!id) return;

    const confirmed = confirm(
      `Delete payment method #${id}?\n\nThis cannot be undone.`
    );

    if (!confirmed) return;

    try {
      await api(
        `/api/admin/payment-methods/${id}`,
        {
          method: "DELETE"
        }
      );

      alert(
        "Payment method deleted successfully."
      );

      await loadPaymentMethods();

    } catch (error) {
      console.error(
        "Delete payment method error:",
        error
      );

      alert(
        error.message ||
        "Failed to delete payment method."
      );
    }
  }

  /* =======================================================
     REFRESH BUTTONS
  ======================================================= */

  function setupRefreshButtons() {
    const vipRefresh =
      $("refreshVipPaymentsBtn");

    if (vipRefresh && !vipRefresh.dataset.edxBound) {
      vipRefresh.dataset.edxBound = "1";

      vipRefresh.addEventListener(
        "click",
        function () {
          loadVipPayments();
        }
      );
    }

    const methodsRefresh =
      $("refreshPaymentMethodsBtn");

    if (
      methodsRefresh &&
      !methodsRefresh.dataset.edxBound
    ) {
      methodsRefresh.dataset.edxBound = "1";

      methodsRefresh.addEventListener(
        "click",
        function () {
          loadPaymentMethods();
        }
      );
    }
  }

  /* =======================================================
     INITIALIZE
  ======================================================= */

  async function init() {
    setupRefreshButtons();

    await Promise.all([
      loadVipPayments(),
      loadPaymentMethods()
    ]);
  }

  /* =======================================================
     PUBLIC API
  ======================================================= */

  window.vipPayments = {
    approve: function (id) {
      return reviewVipPayment(id, "approve");
    },

    reject: function (id) {
      return reviewVipPayment(id, "reject");
    },

    view: function (id) {
      return viewVipPayment(id);
    },

    load: function () {
      return loadVipPayments();
    }
  };

  window.edxVipManagement = {
    init: init,

    loadVipPayments: loadVipPayments,

    loadPaymentMethods: loadPaymentMethods,

    reviewVipPayment: reviewVipPayment,

    addPaymentMethod: addPaymentMethod,

    editPaymentMethod: editPaymentMethod,

    deletePaymentMethod: deletePaymentMethod
  };

  /* =======================================================
     START
  ======================================================= */

  if (
    document.readyState === "loading"
  ) {
    document.addEventListener(
      "DOMContentLoaded",
      init
    );
  } else {
    init();
  }

})();
