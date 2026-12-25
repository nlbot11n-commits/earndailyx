/* =========================================================
   EARNDAILYX
   SEPARATED VIP MANAGEMENT MODULE

   Handles:
   1. VIP Payment Management
   2. Payment Management

   Does NOT modify admin.js
========================================================= */

(function () {
  "use strict";

  const $ = (id) => document.getElementById(id);

  /* =======================================================
     API REQUEST
  ======================================================= */

  async function request(url, options = {}) {
    const response = await fetch(url, {
      credentials: "include",
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...(options.headers || {})
      }
    });

    let data = null;

    try {
      data = await response.json();
    } catch {
      data = null;
    }

    if (!response.ok) {
      throw new Error(
        data?.error ||
        data?.message ||
        `Request failed (${response.status})`
      );
    }

    if (data && data.success === false) {
      throw new Error(
        data.error ||
        data.message ||
        "Request failed."
      );
    }

    return data || {};
  }

  /* =======================================================
     HELPERS
  ======================================================= */

  function esc(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  /* =======================================================
     REMOVE OLD UI
  ======================================================= */

  function removeOldVipUI() {
    const oldVip = $("vipPaymentsAdminBox");
    const oldMethods = $("paymentMethodsAdminBox");

    if (oldVip) oldVip.remove();
    if (oldMethods) oldMethods.remove();
  }

  /* =======================================================
     CREATE UI
  ======================================================= */

  function createVipUI() {
    const vipSection = $("vipSection");

    if (!vipSection) {
      return false;
    }

    if ($("edxVipManagementRoot")) {
      return true;
    }

    removeOldVipUI();

    const wrapper = document.createElement("div");

    wrapper.id = "edxVipManagementRoot";

    wrapper.innerHTML = `
      <div
        id="edxVipPaymentsBox"
        class="module-card"
        style="margin-top:20px;"
      >
        <div class="module-head">

          <div>
            <h2>VIP Payment Management</h2>
            <p>Review and approve customer VIP payments.</p>
          </div>

          <button
            id="edxRefreshVipPayments"
            class="secondary-btn"
            type="button"
          >
            Refresh
          </button>

        </div>

        <div class="module-body">

          <div
            id="edxVipPaymentsBody"
            class="table-wrap"
          >
            <div class="panel-message">
              Loading VIP payments...
            </div>
          </div>

        </div>
      </div>


      <div
        id="edxPaymentMethodsBox"
        class="module-card"
        style="margin-top:20px;"
      >

        <div class="module-head">

          <div>
            <h2>Payment Management</h2>
            <p>Manage available VIP payment methods.</p>
          </div>

          <button
            id="edxRefreshPaymentMethods"
            class="secondary-btn"
            type="button"
          >
            Refresh
          </button>

        </div>

        <div class="module-body">

          <div
            id="edxPaymentMethodsBody"
            class="table-wrap"
          >
            <div class="panel-message">
              Loading payment methods...
            </div>
          </div>

        </div>

      </div>
    `;

    vipSection.appendChild(wrapper);

    $("edxRefreshVipPayments")?.addEventListener(
      "click",
      loadVipPayments
    );

    $("edxRefreshPaymentMethods")?.addEventListener(
      "click",
      loadPaymentMethods
    );

    return true;
  }

  /* =======================================================
     VIP PAYMENTS
  ======================================================= */

  async function loadVipPayments() {
    const body = $("edxVipPaymentsBody");

    if (!body) {
      return;
    }

    body.innerHTML = `
      <div class="panel-message">
        Loading VIP payments...
      </div>
    `;

    try {
      const data = await request(
        "/api/admin/vip-payments?t=" + Date.now()
      );

      const payments = Array.isArray(data.payments)
        ? data.payments
        : [];

      if (!payments.length) {
        body.innerHTML = `
          <div class="empty">
            No VIP payments found.
          </div>
        `;
        return;
      }

      body.innerHTML = `
        <div class="table-scroll">

          <table class="admin-data-table">

            <thead>
              <tr>
                <th>ID</th>
                <th>User</th>
                <th>Plan</th>
                <th>Amount</th>
                <th>Method</th>
                <th>Transaction</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>

            <tbody>

              ${payments.map((payment) => {

                const status = String(
                  payment.status || ""
                ).toLowerCase();

                const canReview =
  status === "pending" ||
  status === "awaiting" ||
  status === "submitted" ||
  status === "processing" ||
  !["approved", "rejected", "cancelled"].includes(status);
                return `
                  <tr>

                    <td>
                      #${esc(payment.id)}
                    </td>

                    <td>
                      ${esc(
                        payment.username ||
                        payment.user_id ||
                        "—"
                      )}
                    </td>

                    <td>
                      ${esc(
                        payment.vip_plan ||
                        payment.plan_name ||
                        "—"
                      )}
                    </td>

                    <td>
                      ৳${Number(
                        payment.amount || 0
                      ).toFixed(2)}
                    </td>

                    <td>
                      ${esc(
                        payment.payment_method ||
                        "—"
                      )}
                    </td>

                    <td>
                      ${esc(
                        payment.transaction_id ||
                        "—"
                      )}
                    </td>

                    <td>
                      <strong>
                        ${esc(
                          payment.status || "—"
                        )}
                      </strong>
                    </td>

                    <td>

                      ${
                        canReview
                          ? `
                            <div
                              style="
                                display:flex;
                                gap:8px;
                                flex-wrap:wrap;
                              "
                            >

                              <button
                                type="button"
                                class="small-btn vip-approve-btn"
                                data-vip-action="approve"
                                data-vip-id="${esc(payment.id)}"
                              >
                                Approve
                              </button>

                              <button
                                type="button"
                                class="small-btn vip-reject-btn"
                                data-vip-action="reject"
                                data-vip-id="${esc(payment.id)}"
                              >
                                Reject
                              </button>

                            </div>
                          `
                          : "—"
                      }

                    </td>

                  </tr>
                `;

              }).join("")}

            </tbody>

          </table>

        </div>
      `;

    } catch (error) {

      body.innerHTML = `
        <div class="empty">
          ${esc(
            error.message ||
            "Failed to load VIP payments."
          )}
        </div>
      `;

    }
  }

  /* =======================================================
     APPROVE / REJECT VIP PAYMENT
  ======================================================= */

  async function reviewVipPayment(id, action) {

    const actionName =
      action === "approve"
        ? "Approve"
        : "Reject";

    if (!confirm(
      `${actionName} VIP payment #${id}?`
    )) {
      return;
    }

    let note = "";

    if (action === "reject") {
      note =
        prompt(
          "Admin note (optional):"
        ) || "";
    }

    try {

      await request(
        `/api/admin/vip-payments/${id}/${action}`,
        {
          method: "POST",
          body: JSON.stringify({
            admin_note: note
          })
        }
      );

      alert(
        `VIP payment ${action}d successfully.`
      );

      await loadVipPayments();

    } catch (error) {

      alert(
        error.message ||
        "VIP payment action failed."
      );

    }
  }

  /* =======================================================
     PAYMENT METHODS
  ======================================================= */

  async function loadPaymentMethods() {

    const body = $("edxPaymentMethodsBody");

    if (!body) {
      return;
    }

    body.innerHTML = `
      <div class="panel-message">
        Loading payment methods...
      </div>
    `;

    try {

      const data = await request(
        "/api/admin/payment-methods?t=" + Date.now()
      );

      const methods = Array.isArray(data.methods)
        ? data.methods
        : [];

      body.innerHTML = `

        <div style="margin-bottom:12px;">

          <button
            type="button"
            id="edxAddPaymentMethod"
            class="btn primary"
          >
            + Add Payment Method
          </button>

        </div>

        ${
          methods.length
            ? `
              <div class="table-scroll">

                <table class="admin-data-table">

                  <thead>
                    <tr>
                      <th>Name</th>
                      <th>Type</th>
                      <th>Account</th>
                      <th>Status</th>
                      <th>Action</th>
                    </tr>
                  </thead>

                  <tbody>

                    ${methods.map((method) => `

                      <tr>

                        <td>
                          ${esc(method.name)}
                        </td>

                        <td>
                          ${esc(
                            method.type || "—"
                          )}
                        </td>

                        <td>
                          ${esc(
                            method.account_number ||
                            "—"
                          )}
                        </td>

                        <td>
                          ${
                            Number(method.active) === 1
                              ? "Active"
                              : "Inactive"
                          }
                        </td>

                        <td>

                          <div
                            style="
                              display:flex;
                              gap:8px;
                              flex-wrap:wrap;
                            "
                          >

                            <button
                              type="button"
                              class="small-btn"
                              data-pm-action="edit"
                              data-pm-id="${esc(method.id)}"
                            >
                              Edit
                            </button>

                            <button
                              type="button"
                              class="small-btn"
                              data-pm-action="delete"
                              data-pm-id="${esc(method.id)}"
                            >
                              Delete
                            </button>

                          </div>

                        </td>

                      </tr>

                    `).join("")}

                  </tbody>

                </table>

              </div>
            `
            : `
              <div class="empty">
                No payment methods added yet.
              </div>
            `
        }
      `;

      $("edxAddPaymentMethod")?.addEventListener(
        "click",
        () => openPaymentMethodForm()
      );

    } catch (error) {

      body.innerHTML = `
        <div class="empty">
          ${esc(
            error.message ||
            "Failed to load payment methods."
          )}
        </div>
      `;

    }
  }

  /* =======================================================
     PAYMENT METHOD FORM
  ======================================================= */

  function openPaymentMethodForm(existing = null) {

    const old = $("edxPaymentMethodModal");

    if (old) {
      old.remove();
    }

    const x = existing || {};

    const modal =
      document.createElement("div");

    modal.id =
      "edxPaymentMethodModal";

    modal.className = "modal";

    modal.innerHTML = `

      <div class="modal-card">

        <div class="modal-header">

          <h3>
            ${x.id ? "Edit" : "Add"}
            Payment Method
          </h3>

          <button
            type="button"
            id="edxPmClose"
          >
            ×
          </button>

        </div>

        <form id="edxPmForm">

          <div class="modal-body">

            <input
              id="edxPmName"
              placeholder="Name"
              value="${esc(x.name || "")}"
              required
            >

            <input
              id="edxPmType"
              placeholder="Type"
              value="${esc(x.type || "mobile")}"
            >

            <input
              id="edxPmAccountName"
              placeholder="Account name"
              value="${esc(x.account_name || "")}"
            >

            <input
              id="edxPmAccountNumber"
              placeholder="Account number"
              value="${esc(x.account_number || "")}"
            >

            <input
              id="edxPmBankName"
              placeholder="Bank name"
              value="${esc(x.bank_name || "")}"
            >

            <input
              id="edxPmBranchName"
              placeholder="Branch"
              value="${esc(x.branch_name || "")}"
            >

            <input
              id="edxPmRouting"
              placeholder="Routing number"
              value="${esc(x.routing_number || "")}"
            >

            <input
              id="edxPmQr"
              placeholder="QR image URL"
              value="${esc(x.qr_image || "")}"
            >

            <textarea
              id="edxPmInstructions"
              placeholder="Instructions"
            >${esc(x.instructions || "")}</textarea>

            <select id="edxPmActive">

              <option
                value="1"
                ${
                  Number(x.active) !== 0
                    ? "selected"
                    : ""
                }
              >
                Active
              </option>

              <option
                value="0"
                ${
                  Number(x.active) === 0
                    ? "selected"
                    : ""
                }
              >
                Inactive
              </option>

            </select>

            <input
              id="edxPmOrder"
              type="number"
              min="0"
              value="${Number(
                x.display_order || 0
              )}"
              placeholder="Display order"
            >

          </div>

          <div class="modal-footer">

            <button
              type="button"
              id="edxPmCancel"
            >
              Cancel
            </button>

            <button
              type="submit"
              class="btn primary"
            >
              Save
            </button>

          </div>

        </form>

      </div>
    `;

    document.body.appendChild(modal);

    const close = () => {
      modal.remove();
    };

    $("edxPmClose").onclick = close;
    $("edxPmCancel").onclick = close;

    $("edxPmForm").addEventListener(
      "submit",
      async (event) => {

        event.preventDefault();

        const payload = {
          name:
            $("edxPmName").value.trim(),

          type:
            $("edxPmType").value.trim(),

          account_name:
            $("edxPmAccountName").value.trim(),

          account_number:
            $("edxPmAccountNumber").value.trim(),

          bank_name:
            $("edxPmBankName").value.trim(),

          branch_name:
            $("edxPmBranchName").value.trim(),

          routing_number:
            $("edxPmRouting").value.trim(),

          qr_image:
            $("edxPmQr").value.trim(),

          instructions:
            $("edxPmInstructions").value.trim(),

          active:
            Number(
              $("edxPmActive").value
            ),

          display_order:
            Number(
              $("edxPmOrder").value || 0
            )
        };

        try {

          await request(
            x.id
              ? `/api/admin/payment-methods/${x.id}`
              : "/api/admin/payment-methods",
            {
              method: "POST",
              body: JSON.stringify(payload)
            }
          );

          close();

          await loadPaymentMethods();

          alert(
            x.id
              ? "Payment method updated successfully."
              : "Payment method added successfully."
          );

        } catch (error) {

          alert(
            error.message ||
            "Failed to save payment method."
          );

        }

      }
    );
  }

  /* =======================================================
     EDIT PAYMENT METHOD
  ======================================================= */

  async function editPaymentMethod(id) {

    try {

      const data = await request(
        "/api/admin/payment-methods?t=" + Date.now()
      );

      const method =
        (data.methods || []).find(
          (item) =>
            Number(item.id) === Number(id)
        );

      if (!method) {
        throw new Error(
          "Payment method not found."
        );
      }

      openPaymentMethodForm(method);

    } catch (error) {

      alert(
        error.message ||
        "Failed to load payment method."
      );

    }
  }

  /* =======================================================
     DELETE PAYMENT METHOD
  ======================================================= */

  async function deletePaymentMethod(id) {

    if (!confirm(
      "Delete this payment method?"
    )) {
      return;
    }

    try {

      await request(
        `/api/admin/payment-methods/${id}`,
        {
          method: "DELETE"
        }
      );

      await loadPaymentMethods();

      alert(
        "Payment method deleted successfully."
      );

    } catch (error) {

      alert(
        error.message ||
        "Delete failed."
      );

    }
  }

  /* =======================================================
     EVENT DELEGATION
  ======================================================= */

  function setupEvents() {

    document.addEventListener(
      "click",
      (event) => {

        const vipButton =
          event.target.closest(
            "[data-vip-action]"
          );

        if (vipButton) {

          reviewVipPayment(
            vipButton.dataset.vipId,
            vipButton.dataset.vipAction
          );

          return;
        }

        const pmButton =
          event.target.closest(
            "[data-pm-action]"
          );

        if (pmButton) {

          const id =
            pmButton.dataset.pmId;

          const action =
            pmButton.dataset.pmAction;

          if (action === "edit") {
            editPaymentMethod(id);
          }

          if (action === "delete") {
            deletePaymentMethod(id);
          }
        }

      }
    );
  }

  /* =======================================================
     INITIALIZE
  ======================================================= */

  async function init() {

    if (!createVipUI()) {
      return;
    }

    /*
      Do not block one section because
      the other section failed.
    */

    await loadVipPayments();

    await loadPaymentMethods();
  }

  /* =======================================================
     PUBLIC API
  ======================================================= */

  window.edxVipManagement = {
    init,
    loadVipPayments,
    loadPaymentMethods,
    reviewVipPayment,
    editPaymentMethod,
    deletePaymentMethod
  };

  setupEvents();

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
