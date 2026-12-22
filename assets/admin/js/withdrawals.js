/* =========================================================
   EARNDAILYX ADMIN WITHDRAWALS
========================================================= */

const withdrawals = {

  items: [],

  currentStatus: "",


  /* =======================================================
     LOAD
  ======================================================= */

  async load(status = "") {

    this.currentStatus = status;

    const body =
      document.getElementById(
        "withdrawalsBody"
      );

    if (body) {

      body.innerHTML = `
        <tr>
          <td colspan="10" class="empty">
            Loading withdrawals...
          </td>
        </tr>
      `;

    }


    try {

      const query =
        status
          ? `?status=${encodeURIComponent(status)}`
          : "";


      const data =
        await api(
          `/api/admin/withdrawals${query}`
        );


      this.items =
        data.withdrawals || [];


      this.render();


    } catch (error) {

      console.error(
        "Failed to load withdrawals:",
        error
      );


      if (body) {

        body.innerHTML = `
          <tr>
            <td colspan="10" class="empty">
              ${this.escape(
                error.message ||
                "Failed to load withdrawals."
              )}
            </td>
          </tr>
        `;

      }

    }

  },


  /* =======================================================
     RENDER
  ======================================================= */

  render() {

    const body =
      document.getElementById(
        "withdrawalsBody"
      );


    if (!body) return;


    if (!this.items.length) {

      body.innerHTML = `
        <tr>
          <td colspan="10" class="empty">
            No withdrawal requests found.
          </td>
        </tr>
      `;

      return;

    }


    body.innerHTML =
      this.items.map(
        withdrawal =>
          this.row(withdrawal)
      ).join("");

  },


  /* =======================================================
     TABLE ROW
  ======================================================= */

  row(withdrawal) {

    const status =
      String(
        withdrawal.status || ""
      ).toLowerCase();


    const canReview =
      status === "pending";


    return `
      <tr>

        <td>
          #${this.escape(
            withdrawal.id
          )}
        </td>


        <td>

          <strong>
            ${this.escape(
              withdrawal.username ||
              "Unknown"
            )}
          </strong>

          <div class="muted">
            User ID:
            ${this.escape(
              withdrawal.user_id
            )}
          </div>

        </td>


        <td>
          <strong>
            ${this.formatAmount(
              withdrawal.amount
            )}
          </strong>
        </td>


        <td>

          <strong>
            ${this.escape(
              withdrawal.payment_method ||
              "-"
            )}
          </strong>

        </td>


        <td>

          <div>
            ${this.escape(
              withdrawal.account_number ||
              "-"
            )}
          </div>

          ${
            withdrawal.account_name
              ? `
                <div class="muted">
                  ${this.escape(
                    withdrawal.account_name
                  )}
                </div>
              `
              : ""
          }

        </td>


        <td>
          ${this.escape(
            withdrawal.requested_at ||
            withdrawal.created_at ||
            "-"
          )}
        </td>


        <td>
          ${this.statusBadge(
            status
          )}
        </td>


        <td>

          ${
            withdrawal.admin_note
              ? `
                <div class="muted">
                  ${this.escape(
                    withdrawal.admin_note
                  )}
                </div>
              `
              : `
                <span class="muted">
                  -
                </span>
              `
          }

        </td>


        <td>

          ${
            canReview
              ? `
                <div class="action-group">

                  <button
                    class="btn primary"
                    type="button"
                    onclick="withdrawals.approve(${Number(
                      withdrawal.id
                    )})"
                  >
                    Approve
                  </button>

                  <button
                    class="btn danger"
                    type="button"
                    onclick="withdrawals.reject(${Number(
                      withdrawal.id
                    )})"
                  >
                    Reject
                  </button>

                </div>
              `
              : `
                <span class="muted">
                  No action
                </span>
              `
          }

        </td>

      </tr>
    `;

  },


  /* =======================================================
     APPROVE
  ======================================================= */

  async approve(id) {

    const withdrawal =
      this.items.find(
        item =>
          Number(item.id) ===
          Number(id)
      );


    if (!withdrawal) {

      alert(
        "Withdrawal request not found."
      );

      return;

    }


    const amount =
      this.formatAmount(
        withdrawal.amount
      );


    const confirmed =
      confirm(
        `Approve withdrawal #${id} for ${amount}?`
      );


    if (!confirmed) return;


    const note =
      prompt(
        "Admin note (optional):",
        ""
      );


    if (note === null) {

      return;

    }


    try {

      const data =
        await api(
          `/api/admin/withdrawals/${id}/approve`,
          {
            method: "POST",

            body:
              JSON.stringify({
                admin_note:
                  note.trim()
              })
          }
        );


      if (!data.success) {

        throw new Error(
          data.error ||
          "Failed to approve withdrawal."
        );

      }


      alert(
        data.message ||
        "Withdrawal approved successfully."
      );


      await this.load(
        this.currentStatus
      );


    } catch (error) {

      alert(
        error.message ||
        "Failed to approve withdrawal."
      );

    }

  },


  /* =======================================================
     REJECT
  ======================================================= */

  async reject(id) {

    const withdrawal =
      this.items.find(
        item =>
          Number(item.id) ===
          Number(id)
      );


    if (!withdrawal) {

      alert(
        "Withdrawal request not found."
      );

      return;

    }


    const confirmed =
      confirm(
        `Reject withdrawal #${id}?`
      );


    if (!confirmed) return;


    const note =
      prompt(
        "Reason / admin note:",
        ""
      );


    if (note === null) {

      return;

    }


    try {

      const data =
        await api(
          `/api/admin/withdrawals/${id}/reject`,
          {
            method: "POST",

            body:
              JSON.stringify({
                admin_note:
                  note.trim()
              })
          }
        );


      if (!data.success) {

        throw new Error(
          data.error ||
          "Failed to reject withdrawal."
        );

      }


      alert(
        data.message ||
        "Withdrawal rejected successfully."
      );


      await this.load(
        this.currentStatus
      );


    } catch (error) {

      alert(
        error.message ||
        "Failed to reject withdrawal."
      );

    }

  },


  /* =======================================================
     STATUS BADGE
  ======================================================= */

  statusBadge(status) {

    const clean =
      String(
        status || ""
      )
        .toLowerCase();


    let className =
      "badge";


    if (
      clean === "approved"
    ) {

      className +=
        " success";

    }
    else if (
      clean === "rejected"
    ) {

      className +=
        " danger";

    }
    else if (
      clean === "cancelled"
    ) {

      className +=
        " warning";

    }
    else {

      className +=
        " pending";

    }


    return `
      <span class="${className}">
        ${this.escape(
          clean || "unknown"
        )}
      </span>
    `;

  },


  /* =======================================================
     FORMAT AMOUNT
  ======================================================= */

  formatAmount(amount) {

    const value =
      Number(amount || 0);


    return (
      "৳" +
      value.toLocaleString(
        "en-BD",
        {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2
        }
      )
    );

  },


  /* =======================================================
     ESCAPE HTML
  ======================================================= */

  escape(value) {

    return String(
      value ?? ""
    )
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
