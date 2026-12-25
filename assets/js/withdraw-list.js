(function () {
  "use strict";

  const listEl = document.getElementById("withdrawList");

  function escapeHtml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  function money(value) {
    const amount = Number(value || 0);
    return "৳" + amount.toFixed(2);
  }

  function getDate(item) {
    return (
      item.created_at ||
      item.updated_at ||
      item.date ||
      item.createdAt ||
      ""
    );
  }

  function parseDate(value) {
    if (!value) return 0;

    const time = new Date(
      String(value).replace(" ", "T")
    ).getTime();

    return Number.isNaN(time) ? 0 : time;
  }

  function formatDate(value) {
    if (!value) return "N/A";

    const date = new Date(
      String(value).replace(" ", "T")
    );

    if (Number.isNaN(date.getTime())) {
      return escapeHtml(value);
    }

    return date.toLocaleString("en-BD", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit"
    });
  }

  function threeMonthsAgo() {
    const date = new Date();
    date.setMonth(date.getMonth() - 3);
    return date.getTime();
  }

  function isWithinThreeMonths(item) {
    const date = parseDate(getDate(item));

    if (!date) return true;

    return date >= threeMonthsAgo();
  }

  function statusClass(status) {
    const value = String(status || "pending").toLowerCase();

    if (
      value === "approved" ||
      value === "paid" ||
      value === "completed"
    ) {
      return "approved";
    }

    if (
      value === "rejected" ||
      value === "cancelled" ||
      value === "canceled"
    ) {
      return "rejected";
    }

    return "pending";
  }

  /*
   * Customer-facing unique withdrawal ID
   *
   * Examples:
   * EDX-WD-000001
   * EDX-WD-000002
   * EDX-WD-000015
   */
  function getWithdrawalId(item) {
    const id =
      item.withdrawal_id ||
      item.transaction_id ||
      item.reference_id ||
      item.id;

    if (!id) {
      return "EDX-WD-UNKNOWN";
    }

    if (String(id).startsWith("EDX-WD-")) {
      return String(id);
    }

    return "EDX-WD-" + String(id).padStart(6, "0");
  }

  function renderWithdrawList(items) {
    if (!listEl) return;

    if (!items.length) {
      listEl.innerHTML = `
        <div class="empty-state">
          <div class="empty-icon">💸</div>

          <h3>No withdrawals yet</h3>

          <p>
            Your withdrawal transactions from the last
            3 months will appear here.
          </p>
        </div>
      `;

      return;
    }

    listEl.innerHTML = items.map(function (item) {
      const status = item.status || "pending";

      const method =
        item.payment_method ||
        item.method ||
        "N/A";

      const account =
        item.account_number ||
        item.account ||
        item.number ||
        "N/A";

      const amount =
        item.amount ||
        item.withdrawal_amount ||
        0;

      return `
        <div class="withdraw-row">

          <div class="withdraw-top">

            <div>

              <div class="withdraw-id">
                ${escapeHtml(getWithdrawalId(item))}
              </div>

              <div class="withdraw-method">
                ${escapeHtml(method)}
              </div>

            </div>

            <div class="withdraw-amount">
              ${money(amount)}
            </div>

          </div>


          <div class="withdraw-middle">

            <div class="withdraw-info">

              <span>Position</span>

              <strong>
                ${escapeHtml(status)}
              </strong>

            </div>


            <div class="withdraw-info">

              <span>Account</span>

              <strong>
                ${escapeHtml(account)}
              </strong>

            </div>

          </div>


          <div class="withdraw-bottom">

            <span class="withdraw-date">
              ${formatDate(getDate(item))}
            </span>

            <span class="withdraw-status ${statusClass(status)}">
              ${escapeHtml(status)}
            </span>

          </div>

        </div>
      `;
    }).join("");
  }

  async function loadWithdrawList() {
    if (!listEl) return;

    listEl.innerHTML = `
      <div class="loading-state">
        Loading withdrawal history...
      </div>
    `;

    try {
      const response = await fetch(
        "/api/withdrawals",
        {
          method: "GET",
          credentials: "include",
          headers: {
            "Accept": "application/json"
          }
        }
      );

      if (response.status === 401) {
        window.location.href = "/login.html";
        return;
      }

      const data = await response.json();

      if (!data.success) {
        throw new Error(
          data.error ||
          "Failed to load withdrawals."
        );
      }

      let withdrawals = Array.isArray(
        data.withdrawals
      )
        ? data.withdrawals
        : [];

      /*
       * Only show withdrawals
       * from the last 3 months.
       */
      withdrawals = withdrawals.filter(
        isWithinThreeMonths
      );

      /*
       * Newest withdrawal first.
       */
      withdrawals.sort(function (a, b) {
        return (
          parseDate(getDate(b)) -
          parseDate(getDate(a))
        );
      });

      renderWithdrawList(withdrawals);

    } catch (error) {

      console.error(
        "Withdrawal list error:",
        error
      );

      listEl.innerHTML = `
        <div class="error-state">

          <div class="error-icon">
            ⚠️
          </div>

          <h3>
            Unable to load withdrawals
          </h3>

          <p>
            ${escapeHtml(error.message)}
          </p>

          <button
            type="button"
            onclick="loadWithdrawList()"
          >
            Try Again
          </button>

        </div>
      `;
    }
  }

  /*
   * Make the function available
   * to the Refresh button.
   */
  window.loadWithdrawList =
    loadWithdrawList;


  /*
   * Load automatically
   * when the page opens.
   */
  document.addEventListener(
    "DOMContentLoaded",
    loadWithdrawList
  );

})();
