/* =====================================================
   VIP PAYMENTS ADMIN MODULE
===================================================== */

const vipPayments = {

  async load() {

    const body =
      document.getElementById(
        "vipPaymentsBody"
      );

    if (!body) {
      return;
    }

    body.innerHTML = `
      <tr>
        <td colspan="9" class="empty">
          Loading VIP payments...
        </td>
      </tr>
    `;

    try {

      const filter =
        document.getElementById(
          "vipPaymentStatusFilter"
        );

      const status =
        filter
          ? filter.value
          : "";

      const url =
        status
          ? `/api/admin/vip-payments?status=${encodeURIComponent(status)}`
          : "/api/admin/vip-payments";

      const response =
        await fetch(
          url,
          {
            credentials: "include",
            headers: {
              "Content-Type":
                "application/json"
            }
          }
        );

      let data = null;

      try {
        data = await response.json();
      } catch {}

      if (!response.ok) {

        throw new Error(
          data?.error ||
          `Request failed (${response.status})`
        );

      }

      const payments =
        data?.payments || [];

      if (!payments.length) {

        body.innerHTML = `
          <tr>
            <td colspan="9" class="empty">
              No VIP payments found.
            </td>
          </tr>
        `;

        return;

      }

      body.innerHTML =
        payments
          .map(
            payment =>
              this.renderRow(payment)
          )
          .join("");

    }

    catch (error) {

      body.innerHTML = `
        <tr>
          <td colspan="9" class="empty">
            ${this.escape(
              error.message
            )}
          </td>
        </tr>
      `;

    }

  },


  renderRow(payment) {

    const status =
      String(
        payment.status || "pending"
      ).toLowerCase();

    let badge =
      "pending-badge";

    if (status === "approved") {
      badge = "active-badge";
    }

    if (status === "rejected") {
      badge = "inactive-badge";
    }

    const action =
      status === "pending"
        ? `
          <button
            class="small-btn"
            onclick="vipPayments.approve(${Number(payment.id)})"
          >
            Approve
          </button>

          <button
            class="small-btn"
            onclick="vipPayments.reject(${Number(payment.id)})"
          >
            Reject
          </button>
        `
        : `
          <button
            class="small-btn"
            onclick="vipPayments.view(${Number(payment.id)})"
          >
            View
          </button>
        `;

    return `

      <tr>

        <td>
          #${this.escape(payment.id)}
        </td>

        <td>

          <span class="user-name">
            ${this.escape(
              payment.username ||
              `User #${payment.user_id || "—"}`
            )}
          </span>

          <div style="
            color:#87938f;
            font-size:10px;
            margin-top:4px;
          ">
            ID: ${this.escape(
              payment.user_id || "—"
            )}
          </div>

        </td>

        <td>
          ${this.escape(
            payment.vip_plan || "—"
          )}
        </td>

        <td>
          ৳${Number(
            payment.amount || 0
          ).toFixed(2)}
        </td>

        <td>
          ${this.escape(
            payment.payment_method || "—"
          )}
        </td>

        <td>
          <strong>
            ${this.escape(
              payment.transaction_id || "—"
            )}
          </strong>
        </td>

        <td>

          <span class="badge ${badge}">
            ${this.escape(status)}
          </span>

        </td>

        <td>
          ${this.escape(
            payment.created_at || "—"
          )}
        </td>

        <td>
          ${action}
        </td>

      </tr>

    `;

  },


  async approve(id) {

    if (
      !confirm(
        "Approve this VIP payment?"
      )
    ) {
      return;
    }

    try {

      const response =
        await fetch(
          `/api/admin/vip-payments/${id}/approve`,
          {
            method: "POST",
            credentials: "include",
            headers: {
              "Content-Type":
                "application/json"
            },
            body: JSON.stringify({})
          }
        );

      const data =
        await response.json();

      if (!response.ok) {

        throw new Error(
          data?.error ||
          `Request failed (${response.status})`
        );

      }

      if (!data.success) {

        throw new Error(
          data.error ||
          "Failed to approve VIP payment."
        );

      }

      alert(
        data.message ||
        "VIP payment approved successfully."
      );

      await this.load();

    }

    catch (error) {

      alert(
        error.message ||
        "Failed to approve VIP payment."
      );

    }

  },


  async reject(id) {

    const adminNote =
      prompt(
        "Reason for rejecting this VIP payment (optional):"
      );

    if (adminNote === null) {
      return;
    }

    try {

      const response =
        await fetch(
          `/api/admin/vip-payments/${id}/reject`,
          {
            method: "POST",
            credentials: "include",
            headers: {
              "Content-Type":
                "application/json"
            },
            body: JSON.stringify({
              admin_note:
                adminNote.trim()
            })
          }
        );

      const data =
        await response.json();

      if (!response.ok) {

        throw new Error(
          data?.error ||
          `Request failed (${response.status})`
        );

      }

      if (!data.success) {

        throw new Error(
          data.error ||
          "Failed to reject VIP payment."
        );

      }

      alert(
        data.message ||
        "VIP payment rejected successfully."
      );

      await this.load();

    }

    catch (error) {

      alert(
        error.message ||
        "Failed to reject VIP payment."
      );

    }

  },


  view(id) {

    const rows =
      document.querySelectorAll(
        "#vipPaymentsBody tr"
      );

    for (const row of rows) {

      const firstCell =
        row.querySelector("td");

      if (!firstCell) {
        continue;
      }

      if (
        firstCell.textContent
          .trim()
          .replace("#", "") ===
        String(id)
      ) {

        alert(
          row.innerText
        );

        return;

      }

    }

  },


  escape(value) {

    return String(value ?? "")
      .replace(
        /&/g,
        "&amp;"
      )
      .replace(
        /</g,
        "&lt;"
      )
      .replace(
        />/g,
        "&gt;"
      )
      .replace(
        /"/g,
        "&quot;"
      )
      .replace(
        /'/g,
        "&#039;"
      );

  }

};


/* =====================================================
   EVENTS
===================================================== */

document.addEventListener(
  "DOMContentLoaded",
  () => {

    const refresh =
      document.getElementById(
        "vipPaymentsRefreshBtn"
      );

    if (refresh) {

      refresh.addEventListener(
        "click",
        () => {
          vipPayments.load();
        }
      );

    }


    const filter =
      document.getElementById(
        "vipPaymentStatusFilter"
      );

    if (filter) {

      filter.addEventListener(
        "change",
        () => {
          vipPayments.load();
        }
      );

    }

  }
);


/* =====================================================
   INITIAL LOAD
===================================================== */

vipPayments.load();
