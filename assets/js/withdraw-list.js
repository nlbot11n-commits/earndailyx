(function () {
"use strict";

function escapeHtml(value) {
return String(value ?? "").replace(/[&<>"']/g, function (char) {
return {
"&": "&",
"<": "<",
">": ">",
'"': """,
"'": "'"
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

function getDate(item) {
return (
item.requested_at ||
item.created_at ||
item.updated_at ||
item.date ||
""
);
}

function isWithinThreeMonths(item) {
const value = getDate(item);

if (!value) return false;

const raw = String(value);

const date = new Date(
  raw.includes("T")
    ? raw
    : raw.replace(" ", "T") + "Z"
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

function getWithdrawalId(item) {
return (
item.withdrawal_id ||
item.id ||
item.transaction_id ||
item.reference_id ||
"N/A"
);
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

  const status =
    String(item.status || "pending").toLowerCase();

  const withdrawalId = getWithdrawalId(item);

  const method =
    item.payment_method ||
    item.method ||
    "Not available";

  const account =
    item.account_number ||
    item.account ||
    "Account not available";

  return `
    <div class="withdraw-item">

      <div class="withdraw-row">
        <span class="withdraw-label">
          Withdrawal ID
        </span>

        <span class="withdraw-value">
          #${escapeHtml(withdrawalId)}
        </span>
      </div>

      <div class="withdraw-row">
        <span class="withdraw-label">
          Method
        </span>

        <span class="withdraw-value">
          ${escapeHtml(method)}
        </span>
      </div>

      <div class="withdraw-row">
        <span class="withdraw-label">
          Amount
        </span>

        <span class="withdraw-value amount">
          ${money(item.amount)}
        </span>
      </div>

      <div class="withdraw-row">
        <span class="withdraw-label">
          Position
        </span>

        <span class="withdraw-status ${statusClass(status)}">
          ${escapeHtml(status)}
        </span>
      </div>

      <div class="withdraw-account">
        Account: ${escapeHtml(account)}
      </div>

      <div class="withdraw-date">
        ${formatDate(getDate(item))}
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

  const response = await fetch(
    "/api/withdrawals",
    {
      credentials: "include"
    }
  );

  let data;

  try {
    data = await response.json();
  } catch {
    throw new Error(
      "Invalid server response."
    );
  }

  if (response.status === 401) {
    location.href = "/login.html";
    return;
  }

  if (
    !response.ok ||
    data.success === false
  ) {
    throw new Error(
      data.error ||
      "Unable to load withdrawal transactions."
    );
  }

  const withdrawals =
    Array.isArray(data.withdrawals)
      ? data.withdrawals
      : [];

  const recentWithdrawals =
    withdrawals
      .filter(isWithinThreeMonths)
      .sort(function (a, b) {

        const dateA =
          new Date(
            String(getDate(a))
              .replace(" ", "T") + "Z"
          ).getTime();

        const dateB =
          new Date(
            String(getDate(b))
              .replace(" ", "T") + "Z"
          ).getTime();

        return dateB - dateA;
      });

  renderWithdrawList(
    recentWithdrawals
  );

} catch (error) {

  box.innerHTML = `
    <div class="empty">
      ${escapeHtml(
        error.message ||
        "Unable to load withdrawal transactions."
      )}
    </div>
  `;
}

}

window.loadWithdrawList =
loadWithdrawList;

document.addEventListener(
"DOMContentLoaded",
function () {
loadWithdrawList();
}
);

})();
