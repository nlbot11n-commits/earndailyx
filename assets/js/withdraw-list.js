(function () {
  "use strict";

  function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, function (char) {
      return {
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
      }[char];
    });
  }

  function money(value) {
    return "৳" + Number(value || 0).toFixed(2);
  }

  function formatDate(value) {
    if (!value) return "Date unavailable";

    const raw = String(value);
    const date = new Date(
      raw.includes("T") ? raw : raw.replace(" ", "T") + "Z"
    );

    if (Number.isNaN(date.getTime())) return raw;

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
    return date;
  }

  function isWithinThreeMonths(item) {
    const value =
      item.requested_at ||
      item.created_at ||
      item.updated_at ||
      item.date;

    if (!value) return false;

    const raw = String(value);
    const date = new Date(
      raw.includes("T") ? raw : raw.replace(" ", "T") + "Z"
    );

    if (Number.isNaN(date.getTime())) return false;

    return date >= threeMonthsAgo();
  }

  function statusClass(status) {
    const value = String(status || "pending").toLowerCase();

    if (value === "approved") return "approved";
    if (value === "rejected") return "rejected";
    if (value === "cancelled") return "cancelled";

    return "pending";
  }

  function renderWithdrawList(items) {
    const box = document.getElementById("withdrawList");

    if (!box) return;

    if (!items.length) {
      box.innerHTML = `
        <div class="empty">
          No withdrawal transactions found for the last 3 months.
        </div>
      `;
      return;
    }

    box.innerHTML = items.map(function (item) {
      const status = String(item.status || "pending").toLowerCase();

      return `
        <div class="withdraw-item">

          <div class="withdraw-top">

            <div>
              <div class="withdraw-method">
                ${escapeHtml(item.payment_method || "Withdrawal")}
              </div>

              <div class="withdraw-account">
                ${escapeHtml(item.account_number || "Account not available")}
              </div>
            </div>

            <div class="withdraw-amount">
              ${money(item.amount)}
            </div>

          </div>

          <div class="withdraw-meta">
            ${formatDate(
              item.requested_at ||
              item.created_at ||
              item.updated_at
            )}
          </div>

          <div class="withdraw-bottom">

            <span class="withdraw-status ${statusClass(status)}">
              ${escapeHtml(status)}
            </span>

            ${
              item.transaction_id || item.reference_id
                ? `
                  <span class="withdraw-reference">
                    Ref: ${escapeHtml(
                      item.transaction_id || item.reference_id
                    )}
                  </span>
                `
                : ""
            }

          </div>

        </div>
      `;
    }).join("");
  }

  async function loadWithdrawList() {
    const box = document.getElementById("withdrawList");

    if (!box) return;

    box.innerHTML = `
      <div class="empty">
        Loading withdrawal transactions...
      </div>
    `;

    try {
      const response = await fetch("/api/withdrawals", {
        credentials: "include"
      });

      let data;

      try {
        data = await response.json();
      } catch {
        throw new Error("Invalid server response.");
      }

      if (response.status === 401) {
        location.href = "/login.html";
        return;
      }

      if (!response.ok || data.success === false) {
        throw new Error(
          data.error || "Unable to load withdrawal transactions."
        );
      }

      const withdrawals = Array.isArray(data.withdrawals)
        ? data.withdrawals
        : [];

      const recentWithdrawals = withdrawals
        .filter(isWithinThreeMonths)
        .sort(function (a, b) {
          const dateA = new Date(
            String(
              a.requested_at ||
              a.created_at ||
              a.updated_at ||
              ""
            ).replace(" ", "T") + "Z"
          ).getTime();

          const dateB = new Date(
            String(
              b.requested_at ||
              b.created_at ||
              b.updated_at ||
              ""
            ).replace(" ", "T") + "Z"
          ).getTime();

          return dateB - dateA;
        });

      renderWithdrawList(recentWithdrawals);

    } catch (error) {
      box.innerHTML = `
        <div class="empty">
          ${escapeHtml(
            error.message || "Unable to load withdrawal transactions."
          )}
        </div>
      `;
    }
  }

  window.loadWithdrawList = loadWithdrawList;

  document.addEventListener("DOMContentLoaded", function () {
    loadWithdrawList();
  });

})();
