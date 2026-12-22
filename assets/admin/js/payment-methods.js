/* ===================================================
   EARNDAILYX PAYMENT METHODS
=================================================== */

const paymentMethods = {

  items: [],

  async load() {

    const data =
      await api(
        "/api/admin/payment-methods"
      );

    this.items =
      data.methods || [];

    this.render();
  },


  render() {

    const body =
      document.getElementById(
        "paymentMethodsBody"
      );

    if (!body) return;

    if (!this.items.length) {

      body.innerHTML = `
        <tr>
          <td
            colspan="7"
            class="empty"
          >
            No payment methods added yet.
          </td>
        </tr>
      `;

      return;
    }

    body.innerHTML =
      this.items.map(method => {

        const active =
          Number(method.active) === 1;

        return `
          <tr>

            <td>
              #${escapeHtml(method.id)}
            </td>

            <td>
              <strong>
                ${escapeHtml(method.name)}
              </strong>
            </td>

            <td>
              ${escapeHtml(method.type)}
            </td>

            <td>
              ${escapeHtml(
                method.account_number ||
                "-"
              )}
            </td>

            <td>

              <span class="badge ${
                active
                  ? "active-badge"
                  : "inactive-badge"
              }">

                ${
                  active
                    ? "Active"
                    : "Inactive"
                }

              </span>

            </td>

            <td>
              ${Number(
                method.display_order || 0
              )}
            </td>

            <td>

              <button
                class="small-btn"
                onclick="paymentMethods.edit(${Number(method.id)})"
              >
                Edit
              </button>

              <button
                class="small-btn danger"
                onclick="paymentMethods.remove(${Number(method.id)})"
              >
                Delete
              </button>

            </td>

          </tr>
        `;

      }).join("");

  },


  openCreate() {

    const form =
      document.getElementById(
        "paymentMethodForm"
      );

    form.reset();

    form.dataset.id = "";

    document.getElementById(
      "paymentMethodTitle"
    ).textContent =
      "Add Payment Method";

    document.getElementById(
      "paymentMethodActive"
    ).value = "1";

    document.getElementById(
      "paymentMethodOrder"
    ).value = "0";

    this.updateFieldVisibility();

    document.getElementById(
      "paymentMethodModal"
    ).classList.add("show");

  },


  edit(id) {

    const method =
      this.items.find(
        item =>
          Number(item.id) ===
          Number(id)
      );

    if (!method) {

      alert(
        "Payment method not found."
      );

      return;
    }

    const form =
      document.getElementById(
        "paymentMethodForm"
      );

    form.dataset.id =
      String(method.id);

    document.getElementById(
      "paymentMethodTitle"
    ).textContent =
      "Edit Payment Method";

    document.getElementById(
      "paymentMethodName"
    ).value =
      method.name || "";

    document.getElementById(
      "paymentMethodType"
    ).value =
      method.type || "other";

    document.getElementById(
      "paymentAccountName"
    ).value =
      method.account_name || "";

    document.getElementById(
      "paymentAccountNumber"
    ).value =
      method.account_number || "";

    document.getElementById(
      "paymentBankName"
    ).value =
      method.bank_name || "";

    document.getElementById(
      "paymentBranchName"
    ).value =
      method.branch_name || "";

    document.getElementById(
      "paymentRoutingNumber"
    ).value =
      method.routing_number || "";

    document.getElementById(
      "paymentQrImage"
    ).value =
      method.qr_image || "";

    document.getElementById(
      "paymentInstructions"
    ).value =
      method.instructions || "";

    document.getElementById(
      "paymentMethodActive"
    ).value =
      Number(method.active) === 1
        ? "1"
        : "0";

    document.getElementById(
      "paymentMethodOrder"
    ).value =
      method.display_order ?? 0;

    this.updateFieldVisibility();

    document.getElementById(
      "paymentMethodModal"
    ).classList.add("show");

  },


  close() {

    document.getElementById(
      "paymentMethodModal"
    ).classList.remove("show");

  },


  updateFieldVisibility() {

    const type =
      document.getElementById(
        "paymentMethodType"
      ).value;

    const bankFields = [
  document.getElementById(
    "paymentBankFields"
  ),
  document.getElementById(
    "paymentBankFields2"
  ),
  document.getElementById(
    "paymentBankFields3"
  )
];
    const qrField =
      document.getElementById(
        "paymentQrField"
      );

    bankFields.forEach(
  field => {

    if (!field) return;

    field.style.display =
      type === "bank"
        ? ""
        : "none";

  }
);

    }

    if (qrField) {

      qrField.style.display =
        type === "qr"
          ? ""
          : "none";

    }

  },


  async save(event) {

    event.preventDefault();

    const form =
      document.getElementById(
        "paymentMethodForm"
      );

    const id =
      form.dataset.id;

    const name =
      document.getElementById(
        "paymentMethodName"
      ).value.trim();

    const type =
      document.getElementById(
        "paymentMethodType"
      ).value;

    const accountName =
      document.getElementById(
        "paymentAccountName"
      ).value.trim();

    const accountNumber =
      document.getElementById(
        "paymentAccountNumber"
      ).value.trim();

    const bankName =
      document.getElementById(
        "paymentBankName"
      ).value.trim();

    const branchName =
      document.getElementById(
        "paymentBranchName"
      ).value.trim();

    const routingNumber =
      document.getElementById(
        "paymentRoutingNumber"
      ).value.trim();

    const qrImage =
      document.getElementById(
        "paymentQrImage"
      ).value.trim();

    const instructions =
      document.getElementById(
        "paymentInstructions"
      ).value.trim();

    const active =
      Number(
        document.getElementById(
          "paymentMethodActive"
        ).value
      );

    const displayOrder =
      Number(
        document.getElementById(
          "paymentMethodOrder"
        ).value || 0
      );

    if (!name) {

      alert(
        "Payment method name is required."
      );

      return;
    }

    if (
      !Number.isInteger(displayOrder) ||
      displayOrder < 0
    ) {

      alert(
        "Display order must be 0 or greater."
      );

      return;
    }

    const button =
      document.getElementById(
        "savePaymentMethodBtn"
      );

    button.disabled = true;

    button.textContent =
      "Saving...";

    try {

      const payload = {

        name,

        type,

        account_name:
          accountName,

        account_number:
          accountNumber,

        bank_name:
          bankName,

        branch_name:
          branchName,

        routing_number:
          routingNumber,

        qr_image:
          qrImage,

        instructions,

        active,

        display_order:
          displayOrder

      };

      if (id) {

        await api(
          `/api/admin/payment-methods/${id}`,
          {
            method: "POST",
            body:
              JSON.stringify(payload)
          }
        );

      } else {

        await api(
          "/api/admin/payment-methods",
          {
            method: "POST",
            body:
              JSON.stringify(payload)
          }
        );

      }

      this.close();

      await this.load();

      alert(
        id
          ? "Payment method updated successfully."
          : "Payment method added successfully."
      );

    }

    catch (error) {

      alert(
        error.message ||
        "Failed to save payment method."
      );

    }

    finally {

      button.disabled = false;

      button.textContent =
        "Save Payment Method";

    }

  },


  async remove(id) {

    const method =
      this.items.find(
        item =>
          Number(item.id) ===
          Number(id)
      );

    if (!method) return;

    const confirmed =
      confirm(
        `Delete "${method.name}" payment method?`
      );

    if (!confirmed) return;

    try {

      await api(
        `/api/admin/payment-methods/${id}`,
        {
          method: "DELETE"
        }
      );

      await this.load();

      alert(
        "Payment method deleted successfully."
      );

    }

    catch (error) {

      alert(
        error.message ||
        "Failed to delete payment method."
      );

    }

  }

};
